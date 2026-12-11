using System.ComponentModel.DataAnnotations.Schema;

namespace HYS.Models
{
    public enum ItemMovementType
    {
        In = 1,   // Stok Girişi (+)
        Out = 2   // Stok Çıkışı (-)
    }

    public class ItemMovement
    {
        public int Id { get; set; }
        public string DocumentNo { get; set; } = string.Empty;        // Fiş / İrsaliye No (Örn: FIS-001)
        public DateTime MovementDate { get; set; } = DateTime.UtcNow; // İşlem Tarihi
        public ItemMovementType MovementType { get; set; } = ItemMovementType.In;

        // Depo ve Malzeme tablolarına bağlanan kimlik numaraları
        public int WarehouseId { get; set; }
        public Warehouse? Warehouse { get; set; }

        public int ItemId { get; set; }
        public Item? Item { get; set; }

        [Column(TypeName = "decimal(18,2)")]
        public decimal Quantity { get; set; }                         // Miktar

        [Column(TypeName = "decimal(18,2)")]
        public decimal UnitPrice { get; set; } = 0;                   // Birim Maliyet / Fiyat

        public string? Description { get; set; }                      // Açıklama

        // Parametrik takip alanları (Kural 2)
        public DataSourceType SourceType { get; set; } = DataSourceType.Manual;
        public string? ExternalReferenceId { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}