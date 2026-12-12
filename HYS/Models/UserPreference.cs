namespace HYS.Models
{
    // Kullanıcının genel tercihlerini tutar (Örn: STARTUP_PAGE = "" veya "warehouses")
    public class UserPreference
    {
        public int Id { get; set; }
        public string PreferenceKey { get; set; } = string.Empty;
        public string PreferenceValue { get; set; } = string.Empty;
        public int? UserId { get; set; }
    }

    // Kullanıcının Sık Kullanılan ekranlarını ve özel kısayollarını tutar
    public class FavoriteScreen
    {
        public int Id { get; set; }
        public string ScreenId { get; set; } = string.Empty;    // Örn: "warehouses", "items"
        public string ScreenTitle { get; set; } = string.Empty; // Örn: "Depo Tanımları"
        public string? ShortcutKey { get; set; }                // Örn: "F4", "Alt+1"
        public int SortOrder { get; set; } = 0;
        public int? UserId { get; set; }
    }
}
