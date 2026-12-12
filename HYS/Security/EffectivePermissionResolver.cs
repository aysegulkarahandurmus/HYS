using HYS.Models;

namespace HYS.Security;

public static class EffectivePermissionResolver
{
    public static string[] Resolve(
        string roleName,
        IEnumerable<string> rolePermissionCodes,
        IEnumerable<AppUserPermissionOverride> userOverrides)
    {
        if (string.Equals(roleName, "Sistem Yöneticisi", StringComparison.Ordinal))
            return PermissionCatalog.Codes;

        var permissions = PermissionCatalog.EnsureAdministratorPermissions(rolePermissionCodes)
            .ToHashSet(StringComparer.Ordinal);
        foreach (var permissionOverride in userOverrides)
        {
            if (permissionOverride.IsGranted)
                permissions.Add(permissionOverride.PermissionCode);
            else
                permissions.Remove(permissionOverride.PermissionCode);
        }

        return PermissionCatalog.Codes.Where(permissions.Contains).ToArray();
    }
}
