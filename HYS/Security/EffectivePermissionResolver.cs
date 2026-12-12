using HYS.Models;

namespace HYS.Security;

public static class EffectivePermissionResolver
{
    public static string[] Resolve(
        string roleName,
        IEnumerable<string> rolePermissionCodes,
        IEnumerable<AppUserPermissionOverride> userOverrides,
        IEnumerable<string>? groupRolePermissionCodes = null,
        IEnumerable<AppUserGroupPermission>? groupPermissionOverrides = null)
    {
        if (string.Equals(roleName, "Sistem Yöneticisi", StringComparison.Ordinal))
            return PermissionCatalog.Codes;

        var permissions = PermissionCatalog.EnsureAdministratorPermissions(rolePermissionCodes)
            .ToHashSet(StringComparer.Ordinal);
        foreach (var code in groupRolePermissionCodes ?? []) permissions.Add(code);
        var groupOverrides = (groupPermissionOverrides ?? []).ToArray();
        foreach (var permission in groupOverrides.Where(item => item.IsGranted)) permissions.Add(permission.PermissionCode);
        foreach (var permission in groupOverrides.Where(item => !item.IsGranted)) permissions.Remove(permission.PermissionCode);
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
