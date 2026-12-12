namespace HYS.Models
{
    // Verinin hangi kaynaktan geldiğini takip eden parametrik liste
    public enum DataSourceType
    {
        Manual = 1,      // Bizim ekrandan elle girildi
        Excel = 2,       // Excel / CSV dosyasından yüklendi
        ExternalDb = 3,  // Başka bir ERP veritabanından çekildi
        ExternalApi = 4, // Dış API üzerinden alındı
        AI = 5           // Yapay zekâ asistanı üzerinden oluşturuldu
    }

    public class Warehouse
    {
        public int Id { get; set; }
        public string Code { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string? Location { get; set; }
        public bool IsActive { get; set; } = true;

        // Parametrik takip alanları
        public DataSourceType SourceType { get; set; } = DataSourceType.Manual;
        public string? ExternalReferenceId { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
