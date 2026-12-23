using HYS.Data;
using HYS.Models;
using Microsoft.EntityFrameworkCore;

namespace HYS.Security;

public static class AuthorizationDefaults
{
    public static async Task EnsureAsync(AppDbContext db, CancellationToken cancellationToken = default)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);

        var existingPermissionCodes = await db.AppPermissions.Select(permission => permission.Code).ToListAsync(cancellationToken);
        foreach (var permission in PermissionCatalog.All.Where(permission => !existingPermissionCodes.Contains(permission.Code, StringComparer.Ordinal)))
            db.AppPermissions.Add(new AppPermission { Code = permission.Code, Name = permission.Name });
        await db.SaveChangesAsync(cancellationToken);

        var adminRole = await db.AppRoles
            .Include(role => role.Permissions)
            .FirstOrDefaultAsync(role => role.Name == PermissionCatalog.SystemAdministratorRoleName || role.Name == PermissionCatalog.LegacySystemAdministratorRoleName, cancellationToken);
        if (adminRole is null)
        {
            adminRole = new AppRole { Name = PermissionCatalog.SystemAdministratorRoleName };
            db.AppRoles.Add(adminRole);
            await db.SaveChangesAsync(cancellationToken);
        }
        else if (adminRole.Name != PermissionCatalog.SystemAdministratorRoleName)
        {
            adminRole.Name = PermissionCatalog.SystemAdministratorRoleName;
        }
        adminRole.IsActive = true;

        var allPermissionCodes = PermissionCatalog.Codes.ToHashSet(StringComparer.Ordinal);
        db.AppRolePermissions.RemoveRange(adminRole.Permissions.Where(permission => !allPermissionCodes.Contains(permission.PermissionCode)));
        var assignedPermissionCodes = adminRole.Permissions.Select(permission => permission.PermissionCode).ToHashSet(StringComparer.Ordinal);
        foreach (var permissionCode in PermissionCatalog.Codes.Where(code => !assignedPermissionCodes.Contains(code)))
            adminRole.Permissions.Add(new AppRolePermission { RoleId = adminRole.Id, PermissionCode = permissionCode });
        await db.SaveChangesAsync(cancellationToken);

        var defaultRole = await db.AppRoles
            .Include(role => role.Permissions)
            .FirstOrDefaultAsync(role => role.Name == PermissionCatalog.DefaultRoleName, cancellationToken);
        if (defaultRole is null)
        {
            defaultRole = new AppRole { Name = PermissionCatalog.DefaultRoleName, IsActive = true };
            db.AppRoles.Add(defaultRole);
            await db.SaveChangesAsync(cancellationToken);
            foreach (var permissionCode in PermissionCatalog.DefaultRolePermissionCodes())
                defaultRole.Permissions.Add(new AppRolePermission { RoleId = defaultRole.Id, PermissionCode = permissionCode });
            await db.SaveChangesAsync(cancellationToken);
        }
        else
        {
            defaultRole.IsActive = true;
            await db.SaveChangesAsync(cancellationToken);
        }

        var everyone = await db.AppUserGroups
            .Include(group => group.Members)
            .SingleOrDefaultAsync(group => group.Name == PermissionCatalog.EveryoneGroupName, cancellationToken);
        if (everyone is null)
        {
            everyone = new AppUserGroup { Name = PermissionCatalog.EveryoneGroupName };
            db.AppUserGroups.Add(everyone);
            await db.SaveChangesAsync(cancellationToken);
        }

        var memberIds = everyone.Members.Select(member => member.UserId).ToHashSet();
        var userIds = await db.AppUsers.Select(user => user.Id).ToListAsync(cancellationToken);
        foreach (var userId in userIds.Where(id => !memberIds.Contains(id)))
            db.AppUserGroupMembers.Add(new AppUserGroupMember { GroupId = everyone.Id, UserId = userId });
        await db.SaveChangesAsync(cancellationToken);

        await transaction.CommitAsync(cancellationToken);
    }

    public static async Task EnsureEveryoneMembershipAsync(AppDbContext db, int userId, CancellationToken cancellationToken = default)
    {
        var group = await db.AppUserGroups.SingleOrDefaultAsync(item => item.Name == PermissionCatalog.EveryoneGroupName, cancellationToken);
        if (group is null)
        {
            group = new AppUserGroup { Name = PermissionCatalog.EveryoneGroupName };
            db.AppUserGroups.Add(group);
            await db.SaveChangesAsync(cancellationToken);
        }

        var alreadyMember = await db.AppUserGroupMembers.AnyAsync(member => member.GroupId == group.Id && member.UserId == userId, cancellationToken);
        var pendingMembership = db.AppUserGroupMembers.Local.Any(member => member.GroupId == group.Id && member.UserId == userId);
        if (!alreadyMember && !pendingMembership)
            db.AppUserGroupMembers.Add(new AppUserGroupMember { GroupId = group.Id, UserId = userId });
    }
}
