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

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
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
