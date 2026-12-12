using HYS.Models;
using Microsoft.EntityFrameworkCore;

namespace HYS.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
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
        public DbSet<AssetCustody> AssetCustodies { get; set; }
        public DbSet<SalesContract> SalesContracts { get; set; }
        public DbSet<ContractUnitPrice> ContractUnitPrices { get; set; }
        public DbSet<ProgressBilling> ProgressBillings { get; set; }
        public DbSet<ProgressBillingLine> ProgressBillingLines { get; set; }
        public DbSet<AppUser> AppUsers { get; set; }
        public DbSet<AppRole> AppRoles { get; set; }
        public DbSet<AppPermission> AppPermissions { get; set; }
        public DbSet<AppRolePermission> AppRolePermissions { get; set; }
        public DbSet<AppUserPermissionOverride> AppUserPermissionOverrides { get; set; }
        public DbSet<AppUserGroup> AppUserGroups { get; set; }
        public DbSet<AppUserGroupMember> AppUserGroupMembers { get; set; }
        public DbSet<AppUserGroupPermission> AppUserGroupPermissions { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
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

            base.OnModelCreating(modelBuilder);
        }

    }
}
