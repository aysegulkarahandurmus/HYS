namespace HYS.Security;

public sealed record PermissionDefinition(string Code, string Name, string Group);

public static class PermissionCatalog
{
    public const string SystemAdministratorRoleName = "Admin";
    public const string LegacySystemAdministratorRoleName = "Sistem Yöneticisi";
    public const string DefaultRoleName = "Varsayilan";
    public const string DefaultRolePermissionReadCode = "settings.read";
    public const string DefaultRolePermissionUpdateCode = "settings.update";
    public const string EveryoneGroupName = "Everyone";
    public const string AccountSecurityPermissionCode = "account-security.read";
    public const string AccountSecurityUpdatePermissionCode = "account-security.update";

    private static readonly PermissionDefinition[] BasePermissions =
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
        new PermissionDefinition("currents.read", "Carileri görüntüle", "Cari Yönetimi"),
        new PermissionDefinition("currents.create", "Cari oluştur", "Cari Yönetimi"),
        new PermissionDefinition("currents.update", "Cari düzenle", "Cari Yönetimi"),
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
        new PermissionDefinition("finance.read", "Finans hareketlerini görüntüle", "Finans Yönetimi"),
        new PermissionDefinition("finance.create", "Finans hareketi oluştur", "Finans Yönetimi"),
        new PermissionDefinition("finance.update", "Finans hareketini düzenle", "Finans Yönetimi"),
        new PermissionDefinition("work-orders.read", "İş emirlerini ve tanımları görüntüle", "Bakım Yönetimi"),
        new PermissionDefinition("work-orders.create", "İş emri oluştur", "Bakım Yönetimi"),
        new PermissionDefinition("work-orders.update", "İş emrini düzenle", "Bakım Yönetimi"),
        new PermissionDefinition("work-orders.material-issue", "İş emrinden malzeme stok çıkışı yap", "Bakım Yönetimi"),
        new PermissionDefinition("work-orders.cost.read", "İş emri maliyetlerini görüntüle", "Bakım Yönetimi"),
        new PermissionDefinition("data-import.read", "Aktarım şablonu ve önizleme", "Aktarım"),
        new PermissionDefinition("data-import.execute", "Veri aktarımını uygula", "Aktarım"),
        new PermissionDefinition("integrations.read", "Dış bağlantıları görüntüle", "Aktarım"),
        new PermissionDefinition("integrations.create", "Dış bağlantı oluştur", "Aktarım"),
        new PermissionDefinition("integrations.update", "Dış bağlantıyı düzenle", "Aktarım"),
        new PermissionDefinition("integrations.delete", "Dış bağlantıyı sil", "Aktarım"),
        new PermissionDefinition("integrations.test", "Dış bağlantıyı test et", "Aktarım"),
        new PermissionDefinition("integrations.manage", "Dış bağlantıları yönet ve test et", "Aktarım"),
        new PermissionDefinition("ai.stock.read", "AI stok özeti sorgula", "Yapay Zekâ"),
        new PermissionDefinition("settings.read", "Kişisel ayarları görüntüle", "Sistem"),
        new PermissionDefinition("settings.update", "Kişisel ayarları değiştir", "Sistem"),
        new PermissionDefinition("account-security.read", "Hesap güvenliği durumunu görüntüle", "Sistem"),
        new PermissionDefinition("account-security.update", "Hesap güvenliği ayarlarını değiştir", "Sistem"),
        new PermissionDefinition("users.manage", "Kullanıcı ve rol yönetimi", "Yönetim"),
        new PermissionDefinition("audit-logs.read", "İşlem geçmişini görüntüle", "Yönetim"),
    };

    private static readonly (string Module, string Label, string Group)[] OperationalModules =
    [
        ("warehouses", "Depo tanımları", "Malzeme"),
        ("items", "Malzeme kartları", "Malzeme"),
        ("stock-movements", "Stok hareketleri", "Stok"),
        ("warehouse-transfers", "Depo transferleri", "Stok"),
        ("fixed-assets", "Demirbaş tanımları", "Demirbaş & Zimmet"),
        ("currents", "Cari kartları", "Cari Yönetimi"),
        ("asset-custodies", "Zimmet işlemleri", "Demirbaş & Zimmet"),
        ("contracts", "Sözleşme tanımları", "Satış & Hakediş"),
        ("progress-billings", "Hakediş işlemleri", "Satış & Hakediş"),
        ("finance", "Finans Hareketleri", "Finans Yönetimi"),
        ("work-orders", "İş Emirleri", "Bakım Yönetimi"),
        ("integrations", "Dış bağlantı tanımları", "Aktarım"),
    ];

    public static readonly IReadOnlyList<PermissionDefinition> All = BasePermissions
        .Concat(OperationalModules.SelectMany(module => new[]
        {
            new PermissionDefinition($"{module.Module}.menu", $"{module.Label} menüsünü görüntüle", module.Group),
            new PermissionDefinition($"{module.Module}.report", $"{module.Label} raporlarını görüntüle", module.Group),
            new PermissionDefinition($"{module.Module}.print", $"{module.Label} yazdır", module.Group),
            new PermissionDefinition($"{module.Module}.export-excel", $"{module.Label} Excel çıktısı al", module.Group),
            new PermissionDefinition($"{module.Module}.export-word", $"{module.Label} Word çıktısı al", module.Group),
            new PermissionDefinition($"{module.Module}.export-pdf", $"{module.Label} PDF çıktısı al", module.Group),
        }))
        .ToArray();

    public static readonly string[] Codes = All.Select(permission => permission.Code).ToArray();

    public static string[] EnsureAdministratorPermissions(IEnumerable<string>? values, bool isSystemAdministrator = false)
    {
        var codes = (values ?? []).Distinct(StringComparer.Ordinal).ToArray();
        return isSystemAdministrator ? Codes : codes;
    }

    public static string[] DefaultRolePermissionCodes() =>
        [DefaultRolePermissionReadCode, DefaultRolePermissionUpdateCode];

    public static string[] ResolveRolePermissions(string roleName, IEnumerable<string>? values)
    {
        if (string.Equals(roleName, SystemAdministratorRoleName, StringComparison.Ordinal)) return Codes;
        if (string.Equals(roleName, DefaultRoleName, StringComparison.Ordinal))
            return (values ?? []).Distinct(StringComparer.Ordinal).ToArray();

        var codes = (values ?? []).Distinct(StringComparer.Ordinal).ToArray();
        var containsLegacyFullRole = codes.Contains("users.manage", StringComparer.Ordinal) &&
            BasePermissions.All(permission => codes.Contains(permission.Code, StringComparer.Ordinal));
        return containsLegacyFullRole ? ["users.manage"] : codes;
    }
}
