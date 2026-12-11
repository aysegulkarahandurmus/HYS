using System.ComponentModel.DataAnnotations.Schema;

namespace HYS.Models
{
    public class Item
    {
        public int Id { get; set; }
        public string Code { get; set; } = string.Empty;        // Malzeme Kodu (Örn: MLZ-001)
        public string Name { get; set; } = string.Empty;        // Malzeme Adı
        public string Unit { get; set; } = "Adet";              // Birim (Adet, Kg, Metre, Kutu...)
        public string Category { get; set; } = "Genel";         // Tür (Sarf Malzeme, Demirbaş, Hizmet...)

        [Column(TypeName = "decimal(18,2)")]
        public decimal MinimumStockLevel { get; set; } = 0;     // Kritik stok sınırı (İleride AI uyarısı için)

        public bool IsActive { get; set; } = true;

        // Parametrik takip alanları (Kural 2)
        public DataSourceType SourceType { get; set; } = DataSourceType.Manual;
        public string? ExternalReferenceId { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}