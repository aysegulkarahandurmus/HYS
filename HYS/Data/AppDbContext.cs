using HYS.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Storage;
using System.Security.Claims;
using System.Text.Json;

namespace HYS.Data
{
    public class AppDbContext : DbContext
    {
        private readonly IHttpContextAccessor? _httpContextAccessor;

        public AppDbContext(DbContextOptions<AppDbContext> options, IHttpContextAccessor? httpContextAccessor = null) : base(options)
        {
            _httpContextAccessor = httpContextAccessor;
        }

        // Veritabanında oluşacak tablolarımız:
        public DbSet<Warehouse> Warehouses { get; set; }
        public DbSet<Item> Items { get; set; }
        public DbSet<ShortcutSetting> ShortcutSettings { get; set; }
        public DbSet<ItemMovement> ItemMovements { get; set; }
        public DbSet<UserPreference> UserPreferences { get; set; }
        public DbSet<FavoriteScreen> FavoriteScreens { get; set; }
        public DbSet<ExternalConnectionProfile> ExternalConnectionProfiles { get; set; }
        public DbSet<FixedAsset> FixedAssets { get; set; }
        public DbSet<CurrentAccount> CurrentAccounts { get; set; }
        public DbSet<CurrentDefinition> CurrentDefinitions { get; set; }
        public DbSet<AssetCustody> AssetCustodies { get; set; }
        public DbSet<SalesContract> SalesContracts { get; set; }
        public DbSet<ContractUnitPrice> ContractUnitPrices { get; set; }
        public DbSet<ProgressBilling> ProgressBillings { get; set; }
        public DbSet<ProgressBillingLine> ProgressBillingLines { get; set; }
        public DbSet<WorkOrderDefinition> WorkOrderDefinitions { get; set; }
        public DbSet<WorkOrder> WorkOrders { get; set; }
        public DbSet<FinanceDefinition> FinanceDefinitions { get; set; }
        public DbSet<FinanceExchangeRate> FinanceExchangeRates { get; set; }
        public DbSet<FinanceMovement> FinanceMovements { get; set; }
        public DbSet<FinanceMovementLine> FinanceMovementLines { get; set; }
        public DbSet<AppUser> AppUsers { get; set; }
        public DbSet<AppRole> AppRoles { get; set; }
        public DbSet<AppPermission> AppPermissions { get; set; }
        public DbSet<AppRolePermission> AppRolePermissions { get; set; }
        public DbSet<AppUserRole> AppUserRoles { get; set; }
        public DbSet<AppUserGroupRole> AppUserGroupRoles { get; set; }
        public DbSet<AppUserPermissionOverride> AppUserPermissionOverrides { get; set; }
        public DbSet<AppUserGroup> AppUserGroups { get; set; }
        public DbSet<AppUserGroupMember> AppUserGroupMembers { get; set; }
        public DbSet<AppUserGroupPermission> AppUserGroupPermissions { get; set; }
        public DbSet<AuditLog> AuditLogs { get; set; }

        public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default) =>
            SaveChangesAsync(true, cancellationToken);

        public override async Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
        {
            ChangeTracker.DetectChanges();
            var snapshots = ChangeTracker.Entries()
                .Where(entry => entry.Entity is not AuditLog && entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
                .Select(CreateSnapshot)
                .Where(snapshot => snapshot is not null)
                .Cast<AuditSnapshot>()
                .ToList();

            if (snapshots.Count == 0)
                return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);

            IDbContextTransaction? transaction = null;
            if (Database.IsRelational() && Database.CurrentTransaction is null)
                transaction = await Database.BeginTransactionAsync(cancellationToken);

            try
            {
                var affectedRows = await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
                var user = _httpContextAccessor?.HttpContext?.User;
                var actorId = int.TryParse(user?.FindFirstValue(ClaimTypes.NameIdentifier), out var parsedActorId) ? parsedActorId : (int?)null;
                var actorName = user?.FindFirstValue("display_name") ?? user?.Identity?.Name ?? "system";

                foreach (var snapshot in snapshots)
                {
                    var primaryKey = snapshot.Entry.Metadata.FindPrimaryKey();
                    var entityId = primaryKey is null
                        ? ""
                        : string.Join(",", primaryKey.Properties.Select(property => $"{property.Name}={snapshot.Entry.Property(property.Name).CurrentValue}"));
                    var oldValues = snapshot.State == EntityState.Added ? null : snapshot.OldValues;
                    var newValues = snapshot.State == EntityState.Deleted ? null
                        : snapshot.State == EntityState.Added ? ReadValues(snapshot.Entry, snapshot.Entry.Properties.Select(property => property.Metadata.Name))
                        : snapshot.NewValues;
                    var changedFields = snapshot.State == EntityState.Added
                        ? (newValues?.Keys ?? Enumerable.Empty<string>())
                        : snapshot.State == EntityState.Deleted
                            ? (oldValues?.Keys ?? Enumerable.Empty<string>())
                            : (snapshot.NewValues?.Keys ?? Enumerable.Empty<string>());

                    AuditLogs.Add(new AuditLog
                    {
                        EntityName = snapshot.Entry.Metadata.ClrType.Name,
                        EntityId = entityId,
                        Action = snapshot.State switch
                        {
                            EntityState.Added => "Created",
                            EntityState.Modified => "Updated",
                            EntityState.Deleted => "Deleted",
                            _ => "Changed",
                        },
                        ChangedAtUtc = DateTime.UtcNow,
                        ChangedByUserId = actorId,
                        ChangedByUserName = actorName.Length > 160 ? actorName[..160] : actorName,
                        ChangedFieldsJson = JsonSerializer.Serialize(changedFields),
                        OldValuesJson = oldValues is null ? null : JsonSerializer.Serialize(oldValues),
                        NewValuesJson = newValues is null ? null : JsonSerializer.Serialize(newValues),
                    });
                }

                await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
                if (transaction is not null) await transaction.CommitAsync(cancellationToken);
                return affectedRows;
            }
            catch
            {
                if (transaction is not null) await transaction.RollbackAsync(cancellationToken);
                throw;
            }
            finally
            {
                if (transaction is not null) await transaction.DisposeAsync();
            }
        }

        private static AuditSnapshot? CreateSnapshot(EntityEntry entry)
        {
            var state = entry.State;
            if (state == EntityState.Modified)
            {
                var changed = entry.Properties
                    .Where(property => property.IsModified && !IsInternalAuditField(entry.Entity.GetType(), property.Metadata.Name) && !Equals(property.OriginalValue, property.CurrentValue))
                    .ToArray();
                if (changed.Length == 0) return null;
                return new AuditSnapshot(entry, state,
                    ReadValues(entry, changed.Select(property => property.Metadata.Name), useOriginalValues: true),
                    ReadValues(entry, changed.Select(property => property.Metadata.Name)));
            }

            var propertyNames = entry.Properties.Select(property => property.Metadata.Name);
            return new AuditSnapshot(entry, state,
                state == EntityState.Added ? null : ReadValues(entry, propertyNames),
                state == EntityState.Deleted ? null : ReadValues(entry, propertyNames));
        }

        private static Dictionary<string, object?> ReadValues(EntityEntry entry, IEnumerable<string> propertyNames, bool useOriginalValues = false)
        {
            var values = new Dictionary<string, object?>();
            foreach (var name in propertyNames)
            {
                if (IsInternalAuditField(entry.Entity.GetType(), name)) continue;
                var property = entry.Property(name);
                values[name] = IsSensitive(name) ? "[redacted]" : useOriginalValues ? property.OriginalValue : property.CurrentValue;
            }
            return values;
        }

        private static bool IsSensitive(string name) =>
            name.Contains("Password", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Secret", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Token", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Recovery", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Protected", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("Credential", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("ConnectionString", StringComparison.OrdinalIgnoreCase) ||
            name.Contains("ApiKey", StringComparison.OrdinalIgnoreCase);

        private static bool IsInternalAuditField(Type entityType, string name) =>
            entityType == typeof(AppUser) && name is nameof(AppUser.FailedLoginCount) or nameof(AppUser.LockoutUntilUtc) or nameof(AppUser.SecurityVersion) or nameof(AppUser.LastTwoFactorStep);

        private sealed record AuditSnapshot(EntityEntry Entry, EntityState State, Dictionary<string, object?>? OldValues, Dictionary<string, object?>? NewValues);

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<AuditLog>().HasIndex(log => log.ChangedAtUtc);
            modelBuilder.Entity<AuditLog>().HasIndex(log => new { log.EntityName, log.EntityId });
            modelBuilder.Entity<AppPermission>().HasKey(permission => permission.Code);

            modelBuilder.Entity<AppUser>()
                .HasIndex(user => user.UserName)
                .IsUnique();

            modelBuilder.Entity<AppRole>()
                .HasIndex(role => role.Name)
                .IsUnique();

            modelBuilder.Entity<AppUser>()
                .HasOne(user => user.Role)
                .WithMany()
                .HasForeignKey(user => user.RoleId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<AppRolePermission>()
                .HasKey(permission => new { permission.RoleId, permission.PermissionCode });

            modelBuilder.Entity<AppRolePermission>()
                .HasOne(permission => permission.Role)
                .WithMany(role => role.Permissions)
                .HasForeignKey(permission => permission.RoleId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<AppRolePermission>()
                .HasOne(permission => permission.Permission)
                .WithMany()
                .HasForeignKey(permission => permission.PermissionCode)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<AppUserRole>()
                .HasKey(item => new { item.UserId, item.RoleId });
            modelBuilder.Entity<AppUserRole>()
                .HasOne(item => item.User)
                .WithMany(item => item.Roles)
                .HasForeignKey(item => item.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            modelBuilder.Entity<AppUserRole>()
                .HasOne(item => item.Role)
                .WithMany()
                .HasForeignKey(item => item.RoleId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<AppUserGroupRole>()
                .HasKey(item => new { item.GroupId, item.RoleId });
            modelBuilder.Entity<AppUserGroupRole>()
                .HasOne(item => item.Group)
                .WithMany(item => item.Roles)
                .HasForeignKey(item => item.GroupId)
                .OnDelete(DeleteBehavior.Cascade);
            modelBuilder.Entity<AppUserGroupRole>()
                .HasOne(item => item.Role)
                .WithMany()
                .HasForeignKey(item => item.RoleId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<AppUserPermissionOverride>()
                .HasKey(permission => new { permission.UserId, permission.PermissionCode });

            modelBuilder.Entity<AppUserPermissionOverride>()
                .HasOne(permission => permission.User)
                .WithMany(user => user.PermissionOverrides)
                .HasForeignKey(permission => permission.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<AppUserPermissionOverride>()
                .HasOne(permission => permission.Permission)
                .WithMany()
                .HasForeignKey(permission => permission.PermissionCode)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<AppUserGroup>()
                .HasIndex(group => group.Name)
                .IsUnique();

            modelBuilder.Entity<AppUserGroup>()
                .HasOne(group => group.Role)
                .WithMany()
                .HasForeignKey(group => group.RoleId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<AppUserGroupMember>()
                .HasKey(member => new { member.GroupId, member.UserId });

            modelBuilder.Entity<AppUserGroupMember>()
                .HasOne(member => member.Group)
                .WithMany(group => group.Members)
                .HasForeignKey(member => member.GroupId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<AppUserGroupMember>()
                .HasOne(member => member.User)
                .WithMany(user => user.GroupMemberships)
                .HasForeignKey(member => member.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<AppUserGroupPermission>()
                .HasKey(permission => new { permission.GroupId, permission.PermissionCode });

            modelBuilder.Entity<AppUserGroupPermission>()
                .HasOne(permission => permission.Group)
                .WithMany(group => group.Permissions)
                .HasForeignKey(permission => permission.GroupId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<AppUserGroupPermission>()
                .HasOne(permission => permission.Permission)
                .WithMany()
                .HasForeignKey(permission => permission.PermissionCode)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FixedAsset>()
                .HasIndex(asset => asset.Code)
                .IsUnique();

            modelBuilder.Entity<CurrentAccount>()
                .HasIndex(current => current.Code)
                .IsUnique();

            modelBuilder.Entity<CurrentAccount>()
                .HasOne(current => current.Type)
                .WithMany()
                .HasForeignKey(current => current.TypeId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<CurrentAccount>()
                .HasOne(current => current.Category)
                .WithMany()
                .HasForeignKey(current => current.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<CurrentAccount>()
                .HasOne(current => current.PaymentMethod)
                .WithMany()
                .HasForeignKey(current => current.PaymentMethodId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<CurrentAccount>()
                .HasOne(current => current.PaymentTerm)
                .WithMany()
                .HasForeignKey(current => current.PaymentTermId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<CurrentDefinition>()
                .HasIndex(definition => new { definition.Kind, definition.Code })
                .IsUnique();

            modelBuilder.Entity<FixedAsset>()
                .HasOne(asset => asset.OwnerCurrent)
                .WithMany()
                .HasForeignKey(asset => asset.CurrentId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<AssetCustody>()
                .HasIndex(record => record.AssetId)
                .IsUnique()
                .HasFilter("[ReturnedAt] IS NULL");

            modelBuilder.Entity<AssetCustody>()
                .HasOne(record => record.Asset)
                .WithMany()
                .HasForeignKey(record => record.AssetId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<SalesContract>()
                .HasIndex(contract => contract.Number)
                .IsUnique();

            modelBuilder.Entity<ContractUnitPrice>()
                .HasIndex(price => new { price.ContractId, price.Code })
                .IsUnique();

            modelBuilder.Entity<ContractUnitPrice>()
                .HasOne(price => price.Contract)
                .WithMany(contract => contract.UnitPrices)
                .HasForeignKey(price => price.ContractId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<ProgressBilling>()
                .HasIndex(document => document.DocumentNo)
                .IsUnique();

            modelBuilder.Entity<ProgressBilling>()
                .HasOne(document => document.Contract)
                .WithMany()
                .HasForeignKey(document => document.ContractId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<ProgressBillingLine>()
                .HasOne(line => line.ProgressBilling)
                .WithMany(document => document.Lines)
                .HasForeignKey(line => line.ProgressBillingId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<WorkOrderDefinition>()
                .HasIndex(definition => new { definition.Kind, definition.Code })
                .IsUnique();

            modelBuilder.Entity<WorkOrder>()
                .HasIndex(order => order.RequestedAtUtc);

            modelBuilder.Entity<WorkOrder>()
                .HasOne(order => order.Asset)
                .WithMany()
                .HasForeignKey(order => order.AssetId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<WorkOrder>()
                .HasOne(order => order.Status)
                .WithMany()
                .HasForeignKey(order => order.StatusId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<WorkOrder>()
                .HasOne(order => order.Priority)
                .WithMany()
                .HasForeignKey(order => order.PriorityId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<WorkOrder>()
                .HasOne(order => order.Type)
                .WithMany()
                .HasForeignKey(order => order.TypeId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<WorkOrder>()
                .HasOne(order => order.WorkType)
                .WithMany()
                .HasForeignKey(order => order.WorkTypeId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<WorkOrder>()
                .HasOne(order => order.WaitingReason)
                .WithMany()
                .HasForeignKey(order => order.WaitingReasonId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<ItemMovement>()
                .ToTable("StockMovements");

            modelBuilder.Entity<FinanceDefinition>()
                .HasIndex(definition => new { definition.Kind, definition.Code })
                .IsUnique();

            modelBuilder.Entity<FinanceDefinition>()
                .HasIndex(definition => definition.Kind)
                .IsUnique()
                .HasFilter("[Kind] = 'status' AND [IsDefault] = 1");

            modelBuilder.Entity<FinanceDefinition>()
                .HasOne(definition => definition.Warehouse)
                .WithMany()
                .HasForeignKey(definition => definition.WarehouseId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FinanceExchangeRate>()
                .HasIndex(rate => new { rate.CurrencyCode, rate.RateDate })
                .IsUnique();

            modelBuilder.Entity<FinanceMovement>()
                .HasIndex(movement => movement.Number)
                .IsUnique();

            modelBuilder.Entity<FinanceMovement>()
                .HasOne(movement => movement.CurrentAccount)
                .WithMany()
                .HasForeignKey(movement => movement.CurrentAccountId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FinanceMovement>()
                .HasOne(movement => movement.CashDefinition)
                .WithMany()
                .HasForeignKey(movement => movement.CashDefinitionId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FinanceMovement>()
                .HasOne(movement => movement.StatusDefinition)
                .WithMany()
                .HasForeignKey(movement => movement.StatusDefinitionId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FinanceMovement>()
                .HasOne(movement => movement.DocumentTypeDefinition)
                .WithMany()
                .HasForeignKey(movement => movement.DocumentTypeDefinitionId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FinanceMovementLine>()
                .HasOne(line => line.FinanceMovement)
                .WithMany(movement => movement.Lines)
                .HasForeignKey(line => line.FinanceMovementId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<FinanceMovementLine>()
                .HasOne(line => line.MovementTypeDefinition)
                .WithMany()
                .HasForeignKey(line => line.MovementTypeDefinitionId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FinanceMovementLine>()
                .HasOne(line => line.Item)
                .WithMany()
                .HasForeignKey(line => line.ItemId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FinanceMovementLine>()
                .HasOne(line => line.StoneItem)
                .WithMany()
                .HasForeignKey(line => line.StoneItemId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FinanceMovementLine>()
                .HasOne(line => line.Warehouse)
                .WithMany()
                .HasForeignKey(line => line.WarehouseId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FinanceMovementLine>()
                .HasOne(line => line.InventoryMovement)
                .WithMany()
                .HasForeignKey(line => line.InventoryMovementId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<FinanceMovementLine>()
                .HasOne(line => line.StoneInventoryMovement)
                .WithMany()
                .HasForeignKey(line => line.StoneInventoryMovementId)
                .OnDelete(DeleteBehavior.Restrict);

            base.OnModelCreating(modelBuilder);
        }

    }
}
