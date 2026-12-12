namespace HYS.Models
{
    public class ShortcutSetting
    {
        public int Id { get; set; }
        public string ActionKey { get; set; } = string.Empty;    // Sistem anahtarı (Örn: NEW_RECORD)
        public string ActionName { get; set; } = string.Empty;   // Ekranda görünen ad (Örn: Yeni Kayıt Aç)
        public string KeyCombo { get; set; } = string.Empty;     // Kullanıcının seçtiği tuş (Örn: Ctrl+A)
        public string DefaultCombo { get; set; } = string.Empty; // Fabrika ayarı (Sıfırlama için)
        public int? UserId { get; set; }
    }
}
