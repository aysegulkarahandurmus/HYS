using HYS.Models;

namespace HYS.Security;

public static class EffectivePermissionResolver
{
    public static string[] Resolve(
        IEnumerable<AppRole> assignedRoles,
        IEnumerable<AppUserPermissionOverride> userOverrides,
        IEnumerable<string>? groupRolePermissionCodes = null,
        IEnumerable<AppUserGroupPermission>? groupPermissionOverrides = null)
    {
        var activeRoles = assignedRoles.Where(role => role.IsActive).ToArray();
        if (activeRoles.Length == 0) return [];
        if (activeRoles.Any(role => role.Name == PermissionCatalog.SystemAdministratorRoleName))
            return PermissionCatalog.Codes;

        var permissions = activeRoles
            .SelectMany(role => PermissionCatalog.ResolveRolePermissions(role.Name, role.Permissions.Select(permission => permission.PermissionCode)))
            .Distinct(StringComparer.Ordinal)
            .ToHashSet(StringComparer.Ordinal);
        foreach (var code in PermissionCatalog.ResolveRolePermissions("Grup", groupRolePermissionCodes)) permissions.Add(code);
        var groupOverrides = (groupPermissionOverrides ?? []).ToArray();
        foreach (var permission in groupOverrides.Where(item => item.IsGranted)) permissions.Add(permission.PermissionCode);
        foreach (var permission in groupOverrides.Where(item => !item.IsGranted)) permissions.Remove(permission.PermissionCode);
        foreach (var permissionOverride in userOverrides)
        {
            if (permissionOverride.IsGranted) permissions.Add(permissionOverride.PermissionCode);
            else permissions.Remove(permissionOverride.PermissionCode);
        }
        return PermissionCatalog.Codes.Where(permissions.Contains).ToArray();
    }

    public sealed record PermissionSource(string Kind, string Name, string PermissionCode, bool IsGranted);
    public sealed record PermissionConflict(string PermissionCode, string PermissionLabel, PermissionSource[] Sources, bool EffectiveGranted, string EffectiveSource);
    public sealed record PermissionDiagnostic(string PermissionCode, string PermissionLabel, PermissionSource[] Sources, bool EffectiveGranted, string EffectiveSource);

    public static PermissionDiagnostic[] BuildPermissionDiagnostics(
        IEnumerable<PermissionSource> sources,
        IEnumerable<string> effectivePermissionCodes,
        bool roleIsActive,
        bool isSystemAdministrator)
    {
        var activeSources = sources.Where(source =>
            source.Kind != "inactive-role" &&
            source.Kind != "inactive-group" &&
            source.Kind != "inactive-group-role").ToArray();
        var effectiveCodes = effectivePermissionCodes.ToHashSet(StringComparer.Ordinal);

        return PermissionCatalog.All.Select(permission =>
        {
            var permissionSources = activeSources
                .Where(source => source.PermissionCode == permission.Code)
                .ToArray();
            var directOverride = permissionSources.LastOrDefault(source => source.Kind == "direct-user-override");
            var effectiveGranted = effectiveCodes.Contains(permission.Code);

            var effectiveSource = directOverride is not null
                ? directOverride.Name
                : isSystemAdministrator && roleIsActive
                    ? "Admin"
                    : effectiveGranted
                        ? permissionSources.FirstOrDefault(source => source.Kind == "group-direct-grant")?.Name
                            ?? permissionSources.FirstOrDefault(source => source.Kind == "group-role")?.Name
                            ?? permissionSources.FirstOrDefault(source => source.Kind == "role")?.Name
                            ?? "Atanmayan izin"
                        : permissionSources.FirstOrDefault(source => source.Kind == "group-direct-deny")?.Name
                            ?? "Atanmayan izin";

            return new PermissionDiagnostic(
                permission.Code,
                permission.Name,
                permissionSources,
                effectiveGranted,
                effectiveSource);
        }).ToArray();
    }

    public static PermissionConflict[] BuildConflictDiagnostics(
        IEnumerable<PermissionSource> sources,
        bool roleIsActive,
        bool isSystemAdministrator)
    {
        var activeSources = sources.Where(source =>
            source.Kind != "inactive-role" &&
            source.Kind != "inactive-group" &&
            source.Kind != "inactive-group-role").ToArray();

        var conflictCodes = activeSources
            .GroupBy(source => source.PermissionCode, StringComparer.Ordinal)
            .Where(group => group.Select(source => source.IsGranted).Distinct().Count() > 1)
            .Select(group => group.Key)
            .ToHashSet(StringComparer.Ordinal);

        return PermissionCatalog.All
            .Where(permission => conflictCodes.Contains(permission.Code))
            .Select(permission =>
            {
                var permissionSources = activeSources
                    .Where(source => source.PermissionCode == permission.Code)
                    .ToArray();

                var directOverride = permissionSources
                    .LastOrDefault(source => source.Kind == "direct-user-override");
                var effectiveGranted = directOverride is not null
                    ? directOverride.IsGranted
                    : roleIsActive && (
                        isSystemAdministrator ||
                        permissionSources.Any(source => source.Kind is "role" or "group-role" or "group-direct-grant"));
                if (effectiveGranted)
                {
                    var deniedGroup = permissionSources
                        .FirstOrDefault(source => source.Kind == "group-direct-deny");
                    if (deniedGroup is not null && directOverride is null)
                        effectiveGranted = false;
                }

                string effectiveSource;
                if (directOverride is not null)
                    effectiveSource = directOverride.Name;
                else if (!effectiveGranted)
                {
                    effectiveSource = permissionSources
                        .FirstOrDefault(source => source.Kind == "group-direct-deny")?.Name
                        ?? "Atanmayan izin";
                }
                else
                {
                    effectiveSource = permissionSources
                        .FirstOrDefault(source => source.Kind == "group-direct-grant")?.Name
                        ?? permissionSources.FirstOrDefault(source => source.Kind == "group-role")?.Name
                        ?? permissionSources.FirstOrDefault(source => source.Kind == "role")?.Name
                        ?? (isSystemAdministrator ? "Admin" : "Atanmayan izin");
                }

                return new PermissionConflict(
                    permission.Code,
                    permission.Name,
                    permissionSources,
                    effectiveGranted,
                    effectiveSource);
            })
            .ToArray();
    }

    public static string[] Resolve(
        string roleName,
        IEnumerable<string> rolePermissionCodes,
        IEnumerable<AppUserPermissionOverride> userOverrides,
        IEnumerable<string>? groupRolePermissionCodes = null,
        IEnumerable<AppUserGroupPermission>? groupPermissionOverrides = null,
        bool roleIsActive = true)
    {
        if (!roleIsActive) return [];
        if (string.Equals(roleName, PermissionCatalog.SystemAdministratorRoleName, StringComparison.Ordinal))
            return PermissionCatalog.Codes;

        var permissions = PermissionCatalog.ResolveRolePermissions(roleName, rolePermissionCodes)
            .ToHashSet(StringComparer.Ordinal);
        foreach (var code in PermissionCatalog.ResolveRolePermissions("Grup", groupRolePermissionCodes)) permissions.Add(code);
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
