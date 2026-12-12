namespace HYS.Security;

public sealed record PermissionDefinition(string Code, string Name, string Group);

public static class PermissionCatalog
{
    public static readonly IReadOnlyList<PermissionDefinition> All = new[]
    {
        new PermissionDefinition("warehouses.read", "Depoları görüntüle", "Malzeme"),
        new PermissionDefinition("warehouses.create", "Depo oluştur", "Malzeme"),
        new PermissionDefinition("warehouses.update", "Depo düzenle", "Malzeme"),
        new PermissionDefinition("warehouses.delete", "Depo sil", "Malzeme"),
        new PermissionDefinition("items.read", "Malzemeleri görüntüle", "Malzeme"),
        new PermissionDefinition("items.create", "Malzeme oluştur", "Malzeme"),
        new PermissionDefinition("items.update", "Malzeme düzenle", "Malzeme"),
        new PermissionDefinition("items.delete", "Malzeme sil", "Malzeme"),
        new PermissionDefinition("stock-movements.read", "Stok hareketlerini görüntüle", "Stok"),
        new PermissionDefinition("stock-movements.create", "Stok hareketi oluştur", "Stok"),
        new PermissionDefinition("stock-movements.update", "Stok hareketi düzenle", "Stok"),
        new PermissionDefinition("stock-movements.delete", "Stok hareketi sil", "Stok"),
        new PermissionDefinition("warehouse-transfers.read", "Depo transferlerini görüntüle", "Stok"),
        new PermissionDefinition("warehouse-transfers.create", "Depo transferi oluştur", "Stok"),
        new PermissionDefinition("warehouse-transfers.update", "Depo transferi düzenle", "Stok"),
        new PermissionDefinition("warehouse-transfers.delete", "Depo transferi sil", "Stok"),
        new PermissionDefinition("fixed-assets.read", "Demirbaşları görüntüle", "Demirbaş & Zimmet"),
        new PermissionDefinition("fixed-assets.create", "Demirbaş oluştur", "Demirbaş & Zimmet"),
        new PermissionDefinition("fixed-assets.update", "Demirbaş düzenle", "Demirbaş & Zimmet"),
        new PermissionDefinition("asset-custodies.read", "Zimmetleri görüntüle", "Demirbaş & Zimmet"),
        new PermissionDefinition("asset-custodies.create", "Zimmet oluştur", "Demirbaş & Zimmet"),
        new PermissionDefinition("asset-custodies.update", "Zimmet iade et", "Demirbaş & Zimmet"),
        new PermissionDefinition("contracts.read", "Sözleşmeleri görüntüle", "Satış & Hakediş"),
        new PermissionDefinition("contracts.create", "Sözleşme oluştur", "Satış & Hakediş"),
        new PermissionDefinition("contracts.update", "Sözleşme düzenle", "Satış & Hakediş"),
        new PermissionDefinition("progress-billings.read", "Hakedişleri görüntüle", "Satış & Hakediş"),
        new PermissionDefinition("progress-billings.create", "Hakediş oluştur", "Satış & Hakediş"),
        new PermissionDefinition("progress-billings.update", "Hakediş düzenle", "Satış & Hakediş"),
        new PermissionDefinition("progress-billings.approve", "Hakediş onayla", "Satış & Hakediş"),
        new PermissionDefinition("data-import.read", "Aktarım şablonu ve önizleme", "Aktarım"),
        new PermissionDefinition("data-import.execute", "Veri aktarımını uygula", "Aktarım"),
        new PermissionDefinition("integrations.read", "Dış bağlantıları görüntüle", "Aktarım"),
        new PermissionDefinition("integrations.manage", "Dış bağlantıları yönet ve test et", "Aktarım"),
        new PermissionDefinition("ai.stock.read", "AI stok özeti sorgula", "Yapay Zekâ"),
        new PermissionDefinition("settings.read", "Kişisel ayarları görüntüle", "Sistem"),
        new PermissionDefinition("settings.update", "Kişisel ayarları değiştir", "Sistem"),
        new PermissionDefinition("users.manage", "Kullanıcı ve rol yönetimi", "Yönetim"),
        new PermissionDefinition("audit-logs.read", "İşlem geçmişini görüntüle", "Yönetim"),
    };

    public static readonly string[] Codes = All.Select(permission => permission.Code).ToArray();

    public static string[] EnsureAdministratorPermissions(IEnumerable<string>? values)
    {
        var codes = (values ?? []).Distinct(StringComparer.Ordinal).ToArray();
        return codes.Contains("users.manage", StringComparer.Ordinal) ? Codes : codes;
    }
}
