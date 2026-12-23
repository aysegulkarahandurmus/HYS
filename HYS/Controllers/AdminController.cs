using HYS.Data;
using HYS.Models;
using HYS.Security;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/admin")]
public sealed class AdminController(AppDbContext db) : ControllerBase
{
    [HttpGet("permissions")]
    public IActionResult GetPermissions() => Ok(PermissionCatalog.All.GroupBy(item => item.Group)
        .Select(group => new { group = group.Key, permissions = group.ToArray() }));

    [HttpGet("roles")]
    public async Task<IActionResult> GetRoles(CancellationToken cancellationToken)
    {
        var roles = await db.AppRoles.AsNoTracking().Include(role => role.Permissions).OrderBy(role => role.Name).ToListAsync(cancellationToken);
        var orderedRoles = roles
            .OrderBy(role => role.Name == PermissionCatalog.SystemAdministratorRoleName ? 0 :
                             role.Name == PermissionCatalog.DefaultRoleName ? 1 : 2)
            .ThenBy(role => role.Name, StringComparer.OrdinalIgnoreCase)
            .ToArray();
        return Ok(orderedRoles.Select(role => new
        {
            role.Id,
            role.Name,
            role.IsActive,
            role.OpenAiAssistantOnStartup,
            isSystemAdmin = role.Name == PermissionCatalog.SystemAdministratorRoleName,
            isDefaultRole = role.Name == PermissionCatalog.DefaultRoleName,
            isBuiltIn = role.Name == PermissionCatalog.SystemAdministratorRoleName || role.Name == PermissionCatalog.DefaultRoleName,
            permissionCodes = PermissionCatalog.ResolveRolePermissions(role.Name, role.Permissions.Select(permission => permission.PermissionCode)),
        }));
    }

    [HttpGet("groups")]
    public async Task<IActionResult> GetGroups(CancellationToken cancellationToken)
    {
        var groups = await db.AppUserGroups.AsNoTracking()
            .Include(group => group.Role)
            .Include(group => group.Roles).ThenInclude(role => role.Role)
            .Include(group => group.Members).ThenInclude(member => member.User)
            .Include(group => group.Permissions)
            .OrderBy(group => group.Name).ToListAsync(cancellationToken);
        return Ok(groups.Select(group => new
        {
            group.Id,
            group.Name,
            group.IsActive,
            isEveryone = IsEveryoneGroup(group),
            group.RoleId,
            roleName = group.Role?.Name,
            roleIds = group.Roles.Select(item => item.RoleId).Concat(group.RoleId.HasValue ? [group.RoleId.Value] : []).Distinct().ToArray(),
            roleNames = group.Roles.Where(item => item.Role.IsActive).Select(item => item.Role.Name).Concat(group.Role != null && group.Role.IsActive ? [group.Role.Name] : []).Distinct().ToArray(),
            userIds = group.Members.Select(member => member.UserId).ToArray(),
            users = group.Members.Select(member => new { member.User.Id, member.User.UserName, member.User.DisplayName }).ToArray(),
            permissionCodes = group.Permissions.Where(permission => permission.IsGranted).Select(permission => permission.PermissionCode).ToArray(),
            permissionOverrides = group.Permissions.Select(permission => new { permission.PermissionCode, permission.IsGranted }).ToArray(),
        }));
    }

    [HttpPost("groups")]
    public async Task<IActionResult> CreateGroup([FromBody] UserGroupRequest request, CancellationToken cancellationToken)
    {
        var name = request.Name?.Trim();
        if (string.IsNullOrWhiteSpace(name) || name.Length > 80) return BadRequest(new { message = "Grup adı zorunludur ve 80 karakteri geçemez." });
        if (await db.AppUserGroups.AnyAsync(group => group.Name == name, cancellationToken)) return Conflict(new { message = "Bu grup adı zaten kullanılıyor." });
        var permissionEntries = NormalizeGroupPermissions(request);
        if (permissionEntries is null) return BadRequest(new { message = "İzin listesinde tanımsız bir izin var." });
        var groupRoleIds = ResolveRequestedIds(request.RoleIds, request.RoleId);
        if (groupRoleIds.Length > 0)
        {
            var validGroupRoleIds = await db.AppRoles
                .Where(role => groupRoleIds.Contains(role.Id) && role.IsActive && role.Name != PermissionCatalog.SystemAdministratorRoleName)
                .Select(role => role.Id).ToListAsync(cancellationToken);
            if (validGroupRoleIds.Count != groupRoleIds.Length)
                return BadRequest(new { message = "Seçilen rollerden biri bulunamadı, etkin değil veya yönetici rolü gruba atanamaz." });
        }
        await EnsurePermissionRowsAsync(cancellationToken);
        var group = new AppUserGroup
        {
            Name = name,
            RoleId = groupRoleIds.FirstOrDefault(),
            Roles = groupRoleIds.Select(roleId => new AppUserGroupRole { RoleId = roleId }).ToList(),
            IsActive = request.IsActive,
            Permissions = permissionEntries.Select(entry => new AppUserGroupPermission { PermissionCode = entry.Code, IsGranted = entry.IsGranted }).ToList(),
        };
        db.AppUserGroups.Add(group);
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { group.Id, group.Name, isEveryone = IsEveryoneGroup(group), group.RoleId, permissionCodes = permissionEntries.Where(entry => entry.IsGranted).Select(entry => entry.Code), permissionOverrides = permissionEntries, userIds = Array.Empty<int>(), users = Array.Empty<object>() });
    }

    [HttpPut("groups/{id:int}")]
    public async Task<IActionResult> UpdateGroup(int id, [FromBody] UserGroupRequest request, CancellationToken cancellationToken)
    {
        var group = await db.AppUserGroups.Include(item => item.Members).ThenInclude(member => member.User).Include(item => item.Permissions).Include(item => item.Roles)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (group is null) return NotFound(new { message = "Grup bulunamadı." });
        var name = request.Name?.Trim();
        var groupRoleIds = ResolveRequestedIds(request.RoleIds, request.RoleId);
        if (IsEveryoneGroup(group) && (name != group.Name || groupRoleIds.Length > 0))
            return Conflict(new { message = "Everyone grubunun adı ve grup rolü sabittir; yalnızca izinleri düzenlenebilir." });
        if (string.IsNullOrWhiteSpace(name) || name.Length > 80) return BadRequest(new { message = "Grup adı zorunludur ve 80 karakteri geçemez." });
        if (await db.AppUserGroups.AnyAsync(item => item.Id != id && item.Name == name, cancellationToken)) return Conflict(new { message = "Bu grup adı zaten kullanılıyor." });
        var permissionEntries = NormalizeGroupPermissions(request);
        if (permissionEntries is null) return BadRequest(new { message = "İzin listesinde tanımsız bir izin var." });
        if (groupRoleIds.Length > 0)
        {
            var validGroupRoleIds = await db.AppRoles
                .Where(role => groupRoleIds.Contains(role.Id) && role.IsActive && role.Name != PermissionCatalog.SystemAdministratorRoleName)
                .Select(role => role.Id).ToListAsync(cancellationToken);
            if (validGroupRoleIds.Count != groupRoleIds.Length)
                return BadRequest(new { message = "Seçilen rollerden biri bulunamadı, etkin değil veya yönetici rolü gruba atanamaz." });
        }
        await EnsurePermissionRowsAsync(cancellationToken);
        group.Name = name;
        group.RoleId = groupRoleIds.FirstOrDefault();
        if (!IsEveryoneGroup(group))
            group.IsActive = request.IsActive;
        db.AppUserGroupRoles.RemoveRange(group.Roles);
        group.Roles = groupRoleIds.Select(roleId => new AppUserGroupRole { GroupId = group.Id, RoleId = roleId }).ToList();
        db.AppUserGroupPermissions.RemoveRange(group.Permissions);
        group.Permissions = permissionEntries.Select(entry => new AppUserGroupPermission { GroupId = group.Id, PermissionCode = entry.Code, IsGranted = entry.IsGranted }).ToList();
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { group.Id, group.Name, isEveryone = IsEveryoneGroup(group), group.RoleId, permissionCodes = permissionEntries.Where(entry => entry.IsGranted).Select(entry => entry.Code), permissionOverrides = permissionEntries, userIds = group.Members.Select(member => member.UserId).ToArray(), users = group.Members.Select(member => new { member.User.Id, member.User.UserName, member.User.DisplayName }).ToArray() });
    }

    [HttpPost("groups/{groupId:int}/users/{userId:int}")]
    public async Task<IActionResult> AddUserToGroup(int groupId, int userId, CancellationToken cancellationToken)
    {
        var group = await db.AppUserGroups.Include(item => item.Members).SingleOrDefaultAsync(item => item.Id == groupId, cancellationToken);
        var user = await db.AppUsers.SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, cancellationToken);
        if (group is null) return NotFound(new { message = "Grup bulunamadı." });
        if (IsEveryoneGroup(group)) return Conflict(new { message = "Everyone üyeliği tüm kullanıcılar için otomatiktir." });
        if (user is null) return NotFound(new { message = "Etkin kullanıcı bulunamadı." });
        if (group.Members.Any(member => member.UserId == userId)) return Conflict(new { message = "Kullanıcı bu grupta zaten var." });
        group.Members.Add(new AppUserGroupMember { GroupId = groupId, UserId = userId });
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { groupId, userId, message = "Kullanıcı gruba eklendi." });
    }

    [HttpDelete("groups/{groupId:int}/users/{userId:int}")]
    public async Task<IActionResult> RemoveUserFromGroup(int groupId, int userId, CancellationToken cancellationToken)
    {
        var member = await db.AppUserGroupMembers.SingleOrDefaultAsync(item => item.GroupId == groupId && item.UserId == userId, cancellationToken);
        if (member is null) return NotFound(new { message = "Kullanıcı bu grupta bulunamadı." });
        if (await db.AppUserGroups.AnyAsync(group => group.Id == groupId && group.Name == PermissionCatalog.EveryoneGroupName, cancellationToken))
            return Conflict(new { message = "Everyone üyeliği kaldırılamaz; tüm kullanıcılar bu grupta kalır." });
        db.AppUserGroupMembers.Remove(member);
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpPost("roles")]
    public async Task<IActionResult> CreateRole([FromBody] RoleRequest request, CancellationToken cancellationToken)
    {
        var name = request.Name?.Trim();
        if (string.IsNullOrWhiteSpace(name) || name.Length > 80) return BadRequest(new { message = "Rol adı zorunludur ve 80 karakteri geçemez." });
        if (await db.AppRoles.AnyAsync(role => role.Name == name, cancellationToken)) return Conflict(new { message = "Bu rol adı zaten kullanılıyor." });
        if (string.Equals(name, PermissionCatalog.SystemAdministratorRoleName, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(name, PermissionCatalog.DefaultRoleName, StringComparison.OrdinalIgnoreCase))
            return Conflict(new { message = "Yerleşik roller yeniden oluşturulamaz." });
        var codes = NormalizeRoleCreationPermissions(request.PermissionCodes);
        if (codes is null) return BadRequest(new { message = "İzin listesinde tanımsız bir izin var." });
        await EnsurePermissionRowsAsync(cancellationToken);
        AppRole role;
        await using (var transaction = await db.Database.BeginTransactionAsync(cancellationToken))
        {
            role = new AppRole
            {
                Name = name,
                IsActive = request.IsActive,
                OpenAiAssistantOnStartup = request.OpenAiAssistantOnStartup,
                Permissions = codes.Select(code => new AppRolePermission { PermissionCode = code }).ToList(),
            };
            db.AppRoles.Add(role);
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        return Ok(new { role.Id, role.Name, role.IsActive, role.OpenAiAssistantOnStartup, isSystemAdmin = false, isDefaultRole = false, isBuiltIn = false, permissionCodes = codes });
    }

    [HttpPost("roles/{id:int}/copy")]
    public async Task<IActionResult> CopyRole(int id, [FromBody] CopyRoleRequest request, CancellationToken cancellationToken)
    {
        var name = request.Name?.Trim();
        if (string.IsNullOrWhiteSpace(name) || name.Length > 80)
            return BadRequest(new { message = "Rol adı zorunludur ve 80 karakteri geçemez." });

        var source = await db.AppRoles
            .Include(role => role.Permissions)
            .SingleOrDefaultAsync(role => role.Id == id, cancellationToken);
        if (source is null) return NotFound(new { message = "Kopyalanacak rol bulunamadı." });
        if (string.Equals(source.Name, PermissionCatalog.SystemAdministratorRoleName, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(source.Name, PermissionCatalog.LegacySystemAdministratorRoleName, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(source.Name, PermissionCatalog.DefaultRoleName, StringComparison.OrdinalIgnoreCase))
            return Conflict(new { message = "Yerleşik roller kopyalanamaz." });

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        if (await db.AppRoles.AnyAsync(role => role.Name == name, cancellationToken))
            return Conflict(new { message = "Bu rol adı zaten kullanılıyor." });

        await EnsurePermissionRowsAsync(cancellationToken);
        var copiedCodes = source.Permissions
            .Select(permission => permission.PermissionCode)
            .Distinct(StringComparer.Ordinal)
            .ToArray();
        var copiedRole = new AppRole
        {
            Name = name,
            IsActive = true,
            OpenAiAssistantOnStartup = source.OpenAiAssistantOnStartup,
            Permissions = copiedCodes.Select(code => new AppRolePermission { PermissionCode = code }).ToList(),
        };
        db.AppRoles.Add(copiedRole);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return Ok(new
        {
            copiedRole.Id,
            copiedRole.Name,
            isSystemAdmin = false,
            permissionCodes = copiedCodes,
        });
    }

    [HttpPut("roles/{id:int}")]
    public async Task<IActionResult> UpdateRole(int id, [FromBody] RoleRequest request, CancellationToken cancellationToken)
    {
        var role = await db.AppRoles.Include(item => item.Permissions).SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (role is null) return NotFound(new { message = "Rol bulunamadı." });
        var isSystemAdmin = role.Name == PermissionCatalog.SystemAdministratorRoleName;
        var isDefaultRole = role.Name == PermissionCatalog.DefaultRoleName;
        if (isSystemAdmin) return Conflict(new { message = "Admin rolü değiştirilemez." });
        var name = request.Name?.Trim();
        if (string.IsNullOrWhiteSpace(name) || name.Length > 80) return BadRequest(new { message = "Rol adı zorunludur ve 80 karakteri geçemez." });
        if (isDefaultRole && (name != role.Name || !request.IsActive))
            return Conflict(new { message = "Varsayilan yerleşik rolü yeniden adlandırılamaz veya devre dışı bırakılamaz." });
        if (await db.AppRoles.AnyAsync(item => item.Id != id && item.Name == name, cancellationToken)) return Conflict(new { message = "Bu rol adı zaten kullanılıyor." });
        var codes = NormalizePermissions(request.PermissionCodes);
        if (codes is null) return BadRequest(new { message = "İzin listesinde tanımsız bir izin var." });
        var activeUsers = await db.AppUsers.Where(user => user.IsActive)
            .Include(user => user.Role).ThenInclude(userRole => userRole.Permissions)
            .Include(user => user.PermissionOverrides)
            .ToListAsync(cancellationToken);
        var hasActiveAdministrator = activeUsers.Any(user =>
        {
            var effectiveCodes = user.RoleId == id
                ? EffectivePermissionResolver.Resolve(role.Name, codes, user.PermissionOverrides)
                : EffectivePermissionResolver.Resolve(user.Role.Name, user.Role.Permissions.Select(permission => permission.PermissionCode), user.PermissionOverrides);
            return effectiveCodes.Contains("users.manage", StringComparer.Ordinal);
        });
        if (!hasActiveAdministrator)
            return Conflict(new { message = "En az bir etkin yönetici hesabında kullanıcı yönetimi izni kalmalıdır." });

        await EnsurePermissionRowsAsync(cancellationToken);
        role.Name = name;
        role.IsActive = isDefaultRole ? true : request.IsActive;
        role.OpenAiAssistantOnStartup = request.OpenAiAssistantOnStartup;
        db.AppRolePermissions.RemoveRange(role.Permissions);
        role.Permissions = codes.Select(code => new AppRolePermission { RoleId = role.Id, PermissionCode = code }).ToList();
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { role.Id, role.Name, role.IsActive, role.OpenAiAssistantOnStartup, isSystemAdmin, isDefaultRole, isBuiltIn = isSystemAdmin || isDefaultRole, permissionCodes = codes });
    }

    [HttpDelete("roles/{id:int}")]
    public async Task<IActionResult> DeleteRole(int id, CancellationToken cancellationToken)
    {
        var role = await db.AppRoles
            .Include(item => item.Permissions)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (role is null) return NotFound(new { message = "Rol bulunamadı." });
        if (string.Equals(role.Name, PermissionCatalog.SystemAdministratorRoleName, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(role.Name, PermissionCatalog.LegacySystemAdministratorRoleName, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(role.Name, PermissionCatalog.DefaultRoleName, StringComparison.OrdinalIgnoreCase))
            return Conflict(new { message = "Admin ve Varsayilan yerleşik roller silinemez." });
        if (await db.AppUsers.AnyAsync(user => user.RoleId == id, cancellationToken) ||
            await db.AppUserRoles.AnyAsync(item => item.RoleId == id, cancellationToken))
            return Conflict(new { message = "Kullanıcılara atanmış rol silinemez." });
        if (await db.AppUserGroups.AnyAsync(group => group.RoleId == id, cancellationToken) ||
            await db.AppUserGroupRoles.AnyAsync(item => item.RoleId == id, cancellationToken))
            return Conflict(new { message = "Gruplara atanmış rol silinemez." });

        db.AppRolePermissions.RemoveRange(role.Permissions);
        db.AppRoles.Remove(role);
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpPut("roles/{id:int}/status")]
    public async Task<IActionResult> SetRoleStatus(int id, [FromBody] StatusRequest request, CancellationToken cancellationToken)
    {
        var role = await db.AppRoles.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (role is null) return NotFound(new { message = "Rol bulunamadı." });
        if (!request.IsActive && (string.Equals(role.Name, PermissionCatalog.SystemAdministratorRoleName, StringComparison.OrdinalIgnoreCase) ||
                                  string.Equals(role.Name, PermissionCatalog.DefaultRoleName, StringComparison.OrdinalIgnoreCase)))
            return Conflict(new { message = "Admin ve Varsayilan yerleşik roller devre dışı bırakılamaz." });
        if (!request.IsActive)
        {
            var activeUsers = await db.AppUsers.Where(user => user.IsActive)
                .Include(user => user.Role).ThenInclude(userRole => userRole.Permissions)
                .Include(user => user.PermissionOverrides)
                .Include(user => user.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Role).ThenInclude(groupRole => groupRole.Permissions)
                .Include(user => user.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Permissions)
                .ToListAsync(cancellationToken);
            var hasActiveAdministrator = activeUsers.Any(user =>
                EffectivePermissionResolver.Resolve(
                    user.Role.Name,
                    user.Role.Permissions.Select(permission => permission.PermissionCode),
                    user.PermissionOverrides,
                    user.GroupMemberships.Where(member => member.Group.IsActive).SelectMany(member =>
                        member.Group.Role != null && member.Group.Role.IsActive
                            ? member.Group.Role.Permissions.Select(permission => permission.PermissionCode)
                            : []),
                    user.GroupMemberships.Where(member => member.Group.IsActive).SelectMany(member => member.Group.Permissions),
                    user.RoleId != id && user.Role.IsActive).Contains("users.manage", StringComparer.Ordinal));
            if (!hasActiveAdministrator)
                return Conflict(new { message = "Son etkin yönetici hesabının rolü devre dışı bırakılamaz." });
        }

        role.IsActive = request.IsActive;
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { role.Id, role.Name, role.IsActive });
    }

    [HttpPut("groups/{id:int}/status")]
    public async Task<IActionResult> SetGroupStatus(int id, [FromBody] StatusRequest request, CancellationToken cancellationToken)
    {
        var group = await db.AppUserGroups.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (group is null) return NotFound(new { message = "Grup bulunamadı." });
        if (IsEveryoneGroup(group)) return Conflict(new { message = "Everyone grubu devre dışı bırakılamaz." });
        if (!request.IsActive)
        {
            var activeUsers = await db.AppUsers.Where(user => user.IsActive)
                .Include(user => user.Role).ThenInclude(userRole => userRole.Permissions)
                .Include(user => user.PermissionOverrides)
                .Include(user => user.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(groupItem => groupItem.Role).ThenInclude(groupRole => groupRole.Permissions)
                .Include(user => user.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(groupItem => groupItem.Permissions)
                .ToListAsync(cancellationToken);
            var hasActiveAdministrator = activeUsers.Any(user =>
                EffectivePermissionResolver.Resolve(
                    user.Role.Name,
                    user.Role.Permissions.Select(permission => permission.PermissionCode),
                    user.PermissionOverrides,
                    user.GroupMemberships.Where(member => member.Group.IsActive && member.GroupId != id).SelectMany(member =>
                        member.Group.Role != null && member.Group.Role.IsActive
                            ? member.Group.Role.Permissions.Select(permission => permission.PermissionCode)
                            : []),
                    user.GroupMemberships.Where(member => member.Group.IsActive && member.GroupId != id).SelectMany(member => member.Group.Permissions),
                    user.Role.IsActive).Contains("users.manage", StringComparer.Ordinal));
            if (!hasActiveAdministrator)
                return Conflict(new { message = "Son etkin yönetici hesabının grup yetkileri devre dışı bırakılamaz." });
        }

        group.IsActive = request.IsActive;
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { group.Id, group.Name, group.IsActive });
    }

    [HttpGet("users")]
    public async Task<IActionResult> GetUsers(CancellationToken cancellationToken)
    {
        var users = await db.AppUsers.AsNoTracking()
            .Include(user => user.Role)
            .Include(user => user.Roles).ThenInclude(role => role.Role)
            .Include(user => user.GroupMemberships).ThenInclude(member => member.Group)
            .OrderBy(user => user.UserName).ToListAsync(cancellationToken);
        return Ok(users.Select(user =>
        {
            var roleIds = user.Roles.Select(item => item.RoleId).Concat([user.RoleId]).Distinct().ToArray();
            var roleNames = user.Roles.Where(item => item.Role.IsActive).Select(item => item.Role.Name)
                .Concat(user.Role.IsActive ? [user.Role.Name] : []).Distinct().ToArray();
            return new
            {
                user.Id,
                user.UserName,
                user.DisplayName,
                user.IsActive,
                user.RoleId,
                roleName = roleNames.FirstOrDefault() ?? user.Role.Name,
                roleIds,
                roleNames,
                isSystemAdmin = roleNames.Contains(PermissionCatalog.SystemAdministratorRoleName, StringComparer.Ordinal),
                groupNames = user.GroupMemberships.Select(member => member.Group.Name),
                user.CreatedAt,
            };
        }));
    }

    [HttpGet("users/{id:int}/permissions")]
    public async Task<IActionResult> GetUserPermissions(int id, CancellationToken cancellationToken)
    {
        var user = await db.AppUsers.AsNoTracking()
            .Include(item => item.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.PermissionOverrides)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Permissions)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (user is null) return NotFound(new { message = "Kullanıcı bulunamadı." });

        var assignedRoles = user.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
            .Concat(user.Role.IsActive ? [user.Role] : [])
            .DistinctBy(role => role.Id).ToArray();
        var rolePermissionSources = assignedRoles.SelectMany(role =>
            PermissionCatalog.ResolveRolePermissions(role.Name, role.Permissions.Select(permission => permission.PermissionCode))
                .Select(code => new EffectivePermissionResolver.PermissionSource("role", role.Name, code, true))).ToList();
        var groupRolePermissionCodes = new List<string>();
        var groupDirectPermissions = new List<AppUserGroupPermission>();
        foreach (var membership in user.GroupMemberships.Where(member => member.Group.IsActive))
        {
            var groupRoles = membership.Group.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
                .Concat(membership.Group.Role?.IsActive == true ? [membership.Group.Role] : [])
                .DistinctBy(role => role.Id);
            foreach (var role in groupRoles)
            {
                var codes = PermissionCatalog.ResolveRolePermissions(role.Name, role.Permissions.Select(permission => permission.PermissionCode));
                groupRolePermissionCodes.AddRange(codes);
                rolePermissionSources.AddRange(codes.Select(code =>
                    new EffectivePermissionResolver.PermissionSource("group-role", $"{membership.Group.Name}: {role.Name}", code, true)));
            }
            foreach (var permission in membership.Group.Permissions)
            {
                groupDirectPermissions.Add(permission);
                rolePermissionSources.Add(new EffectivePermissionResolver.PermissionSource(
                    permission.IsGranted ? "group-direct-grant" : "group-direct-deny",
                    membership.Group.Name,
                    permission.PermissionCode,
                    permission.IsGranted));
            }
        }
        foreach (var overridePermission in user.PermissionOverrides)
        {
            rolePermissionSources.Add(new EffectivePermissionResolver.PermissionSource(
                "direct-user-override",
                "Kullanıcı geçersiz kılma",
                overridePermission.PermissionCode,
                overridePermission.IsGranted));
        }
        var effectivePermissionCodes = EffectivePermissionResolver.Resolve(
            assignedRoles,
            user.PermissionOverrides,
            groupRolePermissionCodes,
            groupDirectPermissions);
        var roleNames = assignedRoles.Select(role => role.Name).Distinct(StringComparer.Ordinal).ToArray();
        var conflicts = EffectivePermissionResolver.BuildConflictDiagnostics(
            rolePermissionSources,
            assignedRoles.Length > 0,
            assignedRoles.Any(role => role.Name == PermissionCatalog.SystemAdministratorRoleName));
        var diagnostics = EffectivePermissionResolver.BuildPermissionDiagnostics(
            rolePermissionSources,
            effectivePermissionCodes,
            assignedRoles.Length > 0,
            assignedRoles.Any(role => role.Name == PermissionCatalog.SystemAdministratorRoleName));
        return Ok(new
        {
            user.Id,
            user.UserName,
            user.DisplayName,
            user.IsActive,
            roleName = roleNames.FirstOrDefault() ?? user.Role.Name,
            roleNames,
            isSystemAdmin = assignedRoles.Any(role => role.Name == PermissionCatalog.SystemAdministratorRoleName),
            rolePermissionCodes = assignedRoles.SelectMany(role => PermissionCatalog.ResolveRolePermissions(role.Name, role.Permissions.Select(permission => permission.PermissionCode))).Distinct().ToArray(),
            effectivePermissionCodes,
            conflicts,
            diagnostics,
            overrides = user.PermissionOverrides.Select(item => new { item.PermissionCode, item.IsGranted }),
        });
    }

    [HttpPut("users/{id:int}/permissions/{permissionCode}")]
    public async Task<IActionResult> SetUserPermission(int id, string permissionCode, [FromBody] UserPermissionOverrideRequest request, CancellationToken cancellationToken)
    {
        if (!PermissionCatalog.Codes.Contains(permissionCode, StringComparer.Ordinal))
            return BadRequest(new { message = "Bilinmeyen izin kodu." });

        var user = await db.AppUsers
            .Include(item => item.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.PermissionOverrides)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Permissions)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (user is null) return NotFound(new { message = "Kullanıcı bulunamadı." });
        if (user.Role.Name == PermissionCatalog.SystemAdministratorRoleName)
            return Conflict(new { message = "Sistem yöneticisinin tam yetkileri değiştirilemez." });

        var proposedOverrides = user.PermissionOverrides
            .Where(item => item.PermissionCode != permissionCode)
            .Append(new AppUserPermissionOverride { UserId = user.Id, PermissionCode = permissionCode, IsGranted = request.IsGranted })
            .ToArray();
        var assignedRoles = user.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
            .Concat(user.Role.IsActive ? [user.Role] : [])
            .DistinctBy(role => role.Id).ToArray();
        var groupRolePermissionCodes = user.GroupMemberships
            .Where(member => member.Group.IsActive)
            .SelectMany(member => member.Group.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
                .Concat(member.Group.Role?.IsActive == true ? [member.Group.Role] : [])
                .DistinctBy(role => role.Id)
                .SelectMany(role => PermissionCatalog.ResolveRolePermissions(role.Name, role.Permissions.Select(permission => permission.PermissionCode))))
            .Distinct(StringComparer.Ordinal);
        var groupDirectPermissions = user.GroupMemberships
            .Where(member => member.Group.IsActive)
            .SelectMany(member => member.Group.Permissions);
        var currentEffective = EffectivePermissionResolver.Resolve(
            assignedRoles,
            proposedOverrides,
            groupRolePermissionCodes,
            groupDirectPermissions);
        var retainsAdmin = currentEffective.Contains("users.manage", StringComparer.Ordinal);
        if (user.IsActive && !retainsAdmin)
        {
            var otherActiveUsers = await db.AppUsers.AsNoTracking()
                .Include(item => item.Role).ThenInclude(role => role.Permissions)
                .Include(item => item.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
                .Include(item => item.PermissionOverrides)
                .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Role).ThenInclude(role => role.Permissions)
                .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
                .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Permissions)
                .Where(item => item.Id != id && item.IsActive)
                .ToListAsync(cancellationToken);
            var anotherAdminExists = otherActiveUsers.Any(item =>
                ResolveEffectiveForUser(item).Contains("users.manage", StringComparer.Ordinal));

            if (!anotherAdminExists)
                return Conflict(new { message = "Son etkin yönetici kullanıcısından yönetim izni kaldırılamaz." });
        }

        var currentOverride = user.PermissionOverrides.SingleOrDefault(item => item.PermissionCode == permissionCode);
        await EnsurePermissionRowsAsync(cancellationToken);
        if (currentOverride is null)
            user.PermissionOverrides.Add(new AppUserPermissionOverride { UserId = user.Id, PermissionCode = permissionCode, IsGranted = request.IsGranted });
        else
            currentOverride.IsGranted = request.IsGranted;

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new
        {
            user.Id,
            user.UserName,
            user.DisplayName,
            permissionCode,
            request.IsGranted,
            effectivePermissionCodes = currentEffective,
        });
    }

    [HttpDelete("users/{id:int}/permissions/{permissionCode}")]
    public async Task<IActionResult> InheritUserPermission(int id, string permissionCode, CancellationToken cancellationToken)
    {
        if (!PermissionCatalog.Codes.Contains(permissionCode, StringComparer.Ordinal))
            return BadRequest(new { message = "Bilinmeyen izin kodu." });

        var user = await db.AppUsers
            .Include(item => item.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.PermissionOverrides)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group.Permissions)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (user is null) return NotFound(new { message = "Kullanıcı bulunamadı." });
        if (user.Role.Name == PermissionCatalog.SystemAdministratorRoleName ||
            user.Roles.Any(item => item.Role.Name == PermissionCatalog.SystemAdministratorRoleName))
            return Conflict(new { message = "Sistem yöneticisinin tam yetkileri değiştirilemez." });

        var currentOverride = user.PermissionOverrides.SingleOrDefault(item => item.PermissionCode == permissionCode);
        if (currentOverride is not null)
            db.AppUserPermissionOverrides.Remove(currentOverride);

        await db.SaveChangesAsync(cancellationToken);

        var assignedRoles = user.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
            .Concat(user.Role.IsActive ? [user.Role] : [])
            .DistinctBy(role => role.Id).ToArray();
        var groupRolePermissionCodes = user.GroupMemberships
            .Where(member => member.Group.IsActive)
            .SelectMany(member => member.Group.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
                .Concat(member.Group.Role?.IsActive == true ? [member.Group.Role] : [])
                .DistinctBy(role => role.Id)
                .SelectMany(role => PermissionCatalog.ResolveRolePermissions(role.Name, role.Permissions.Select(permission => permission.PermissionCode))))
            .Distinct(StringComparer.Ordinal);
        var groupDirectPermissions = user.GroupMemberships
            .Where(member => member.Group.IsActive)
            .SelectMany(member => member.Group.Permissions);
        var effectivePermissionCodes = EffectivePermissionResolver.Resolve(
            assignedRoles,
            user.PermissionOverrides.Where(item => item.PermissionCode != permissionCode),
            groupRolePermissionCodes,
            groupDirectPermissions);
        return Ok(new
        {
            user.Id,
            user.UserName,
            user.DisplayName,
            permissionCode,
            isInherited = true,
            effectivePermissionCodes,
        });
    }

    [HttpPut("users/{id:int}/status")]
    public async Task<IActionResult> SetUserStatus(int id, [FromBody] StatusRequest request, CancellationToken cancellationToken)
    {
        var user = await db.AppUsers.Include(item => item.Role).Include(item => item.Roles).ThenInclude(role => role.Role)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (user is null) return NotFound(new { message = "Kullanıcı bulunamadı." });
        if (!request.IsActive && (user.Role.Name == PermissionCatalog.SystemAdministratorRoleName ||
                                  user.Roles.Any(item => item.Role.Name == PermissionCatalog.SystemAdministratorRoleName)))
            return Conflict(new { message = "Admin hesabı devre dışı bırakılamaz." });

        user.IsActive = request.IsActive;
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { user.Id, user.UserName, user.DisplayName, user.IsActive });
    }

    [HttpPost("users")]
    public async Task<IActionResult> CreateUser([FromBody] UserRequest request, CancellationToken cancellationToken)
    {
        var username = (request.UserName ?? string.Empty).Trim().ToLowerInvariant();
        var displayName = request.DisplayName ?? string.Empty;
        var password = request.Password ?? string.Empty;
        if (!AuthController.IsValidAccount(username, password, displayName, out var error)) return BadRequest(new { message = error });
        var roleIds = ResolveRequestedIds(request.RoleIds, request.RoleId);
        if (roleIds.Length == 0 || roleIds.Length != await db.AppRoles.CountAsync(role => roleIds.Contains(role.Id) && role.IsActive, cancellationToken))
            return BadRequest(new { message = "Seçilen rollerden biri bulunamadı veya etkin değil." });
        if (await db.AppUsers.AnyAsync(user => user.UserName == username, cancellationToken)) return Conflict(new { message = "Bu kullanıcı adı zaten kullanılıyor." });

        var user = new AppUser
        {
            UserName = username,
            DisplayName = displayName.Trim(),
            PasswordHash = PasswordHashing.Hash(password),
            RoleId = roleIds.First(),
            IsActive = request.IsActive,
        };
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        db.AppUsers.Add(user);
        await db.SaveChangesAsync(cancellationToken);
        db.AppUserRoles.AddRange(roleIds.Select(roleId => new AppUserRole { UserId = user.Id, RoleId = roleId }));
        await db.SaveChangesAsync(cancellationToken);
        await AuthorizationDefaults.EnsureEveryoneMembershipAsync(db, user.Id, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(new { user.Id, user.UserName, user.DisplayName, user.IsActive, user.RoleId, groupNames = new[] { PermissionCatalog.EveryoneGroupName } });
    }

    [HttpPut("users/{id:int}")]
    public async Task<IActionResult> UpdateUser(int id, [FromBody] UserRequest request, CancellationToken cancellationToken)
    {
        var user = await db.AppUsers
            .Include(item => item.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.PermissionOverrides)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (user is null) return NotFound(new { message = "Kullanıcı bulunamadı." });
        var username = (request.UserName ?? string.Empty).Trim().ToLowerInvariant();
        var displayName = request.DisplayName ?? string.Empty;
        if (string.IsNullOrWhiteSpace(username) || username.Length is < 3 or > 60 || string.IsNullOrWhiteSpace(displayName) || displayName.Trim().Length > 100)
            return BadRequest(new { message = "Kullanıcı adı veya ad soyad geçersiz." });
        if (await db.AppUsers.AnyAsync(item => item.Id != id && item.UserName == username, cancellationToken)) return Conflict(new { message = "Bu kullanıcı adı zaten kullanılıyor." });
        var roleIds = ResolveRequestedIds(request.RoleIds, request.RoleId);
        var nextRoles = await db.AppRoles.AsNoTracking().Include(role => role.Permissions)
            .Where(role => roleIds.Contains(role.Id) && role.IsActive).ToListAsync(cancellationToken);
        if (roleIds.Length == 0 || nextRoles.Count != roleIds.Length)
            return BadRequest(new { message = "Seçilen rollerden biri bulunamadı veya etkin değil." });

        var assignedRoleIds = user.Roles.Select(item => item.RoleId).Append(user.RoleId).Distinct().ToArray();
        var hadAdminRole = await db.AppRoles.AnyAsync(role => assignedRoleIds.Contains(role.Id) && role.Name == PermissionCatalog.SystemAdministratorRoleName, cancellationToken);
        var keepsAdminRole = nextRoles.Any(role => role.Name == PermissionCatalog.SystemAdministratorRoleName);
        if (hadAdminRole && (!request.IsActive || !keepsAdminRole))
            return Conflict(new { message = "Sistem yöneticisi hesabı devre dışı bırakılamaz veya başka bir role aktarılamaz." });

        var wasAdmin = EffectivePermissionResolver.Resolve(
            user.Roles.Select(item => item.Role).Append(user.Role).DistinctBy(role => role.Id),
            user.PermissionOverrides).Contains("users.manage", StringComparer.Ordinal);
        var remainsAdmin = EffectivePermissionResolver.Resolve(nextRoles, user.PermissionOverrides).Contains("users.manage", StringComparer.Ordinal);
        if (user.IsActive && wasAdmin && (!request.IsActive || !remainsAdmin))
        {
            var otherActiveUsers = await db.AppUsers.AsNoTracking()
                .Include(item => item.Role).ThenInclude(role => role.Permissions)
                .Include(item => item.PermissionOverrides)
                .Where(item => item.Id != id && item.IsActive)
                .ToListAsync(cancellationToken);
            var anotherAdminExists = otherActiveUsers.Any(item => EffectivePermissionResolver.Resolve(
                item.Role.Name,
                item.Role.Permissions.Select(permission => permission.PermissionCode),
                item.PermissionOverrides).Contains("users.manage", StringComparer.Ordinal));
            if (!anotherAdminExists)
                return Conflict(new { message = "Son etkin yönetici hesabını devre dışı bırakamaz veya yönetici iznini alamazsınız." });
        }

        user.UserName = username;
        user.DisplayName = displayName.Trim();
        user.IsActive = request.IsActive;
        user.RoleId = roleIds.First();
        db.AppUserRoles.RemoveRange(user.Roles);
        user.Roles = roleIds.Select(roleId => new AppUserRole { UserId = user.Id, RoleId = roleId }).ToList();
        if (!string.IsNullOrWhiteSpace(request.Password))
        {
            if (request.Password.Length < 10 || request.Password.Length > 200) return BadRequest(new { message = "Yeni parola en az 10, en fazla 200 karakter olmalı." });
            user.PasswordHash = PasswordHashing.Hash(request.Password);
        }
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { user.Id, user.UserName, user.DisplayName, user.IsActive, user.RoleId });
    }

    private static string[] ResolveEffectiveForUser(AppUser user)
    {
        var assignedRoles = user.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
            .Concat(user.Role.IsActive ? [user.Role] : [])
            .DistinctBy(role => role.Id).ToArray();
        var groupRolePermissionCodes = user.GroupMemberships
            .Where(member => member.Group.IsActive)
            .SelectMany(member => member.Group.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
                .Concat(member.Group.Role?.IsActive == true ? [member.Group.Role] : [])
                .DistinctBy(role => role.Id)
                .SelectMany(role => PermissionCatalog.ResolveRolePermissions(role.Name, role.Permissions.Select(permission => permission.PermissionCode))))
            .Distinct(StringComparer.Ordinal);
        var groupDirectPermissions = user.GroupMemberships
            .Where(member => member.Group.IsActive)
            .SelectMany(member => member.Group.Permissions);
        return EffectivePermissionResolver.Resolve(
            assignedRoles,
            user.PermissionOverrides,
            groupRolePermissionCodes,
            groupDirectPermissions);
    }

    private async Task EnsurePermissionRowsAsync(CancellationToken cancellationToken)
    {
        var existing = await db.AppPermissions.Select(item => item.Code).ToListAsync(cancellationToken);
        foreach (var permission in PermissionCatalog.All.Where(item => !existing.Contains(item.Code)))
            db.AppPermissions.Add(new AppPermission { Code = permission.Code, Name = permission.Name });
        await db.SaveChangesAsync(cancellationToken);
    }

    private static bool IsEveryoneGroup(AppUserGroup group) =>
        string.Equals(group.Name, PermissionCatalog.EveryoneGroupName, StringComparison.OrdinalIgnoreCase);

    private static int[] ResolveRequestedIds(int[]? roleIds, int? legacyRoleId)
    {
        var ids = roleIds is { Length: > 0 }
            ? roleIds
            : legacyRoleId.HasValue ? [legacyRoleId.Value] : [];
        return ids.Distinct().Where(id => id > 0).ToArray();
    }

    private static string[]? NormalizePermissions(IEnumerable<string>? values)
    {
        var codes = (values ?? []).Distinct(StringComparer.Ordinal).ToArray();
        if (!codes.All(code => PermissionCatalog.Codes.Contains(code, StringComparer.Ordinal))) return null;
        return PermissionCatalog.EnsureAdministratorPermissions(codes);
    }

    private static string[]? NormalizeRoleCreationPermissions(IEnumerable<string>? values)
    {
        if (values is null)
            return PermissionCatalog.DefaultRolePermissionCodes();

        var codes = values.Distinct(StringComparer.Ordinal).ToArray();
        if (codes.Length == 0)
            return PermissionCatalog.DefaultRolePermissionCodes();
        if (!codes.All(code => PermissionCatalog.Codes.Contains(code, StringComparer.Ordinal)))
            return null;
        return codes;
    }

    private static GroupPermissionEntry[]? NormalizeGroupPermissions(UserGroupRequest request)
    {
        if (request.PermissionOverrides is { } overrides)
        {
            if (overrides.Any(item => !PermissionCatalog.Codes.Contains(item.PermissionCode, StringComparer.Ordinal))) return null;
            return overrides.GroupBy(item => item.PermissionCode, StringComparer.Ordinal)
                .Select(group => new GroupPermissionEntry(group.Key, group.Last().IsGranted)).ToArray();
        }
        var codes = NormalizePermissions(request.PermissionCodes);
        return codes?.Select(code => new GroupPermissionEntry(code, true)).ToArray();
    }
}

public sealed record RoleRequest(string? Name, string[]? PermissionCodes, bool IsActive = true, bool OpenAiAssistantOnStartup = false);
public sealed record CopyRoleRequest(string? Name);
public sealed record UserRequest(string? UserName, string? DisplayName, string? Password, int RoleId, bool IsActive = true, int[]? RoleIds = null);
public sealed record UserPermissionOverrideRequest(bool IsGranted);
public sealed record StatusRequest(bool IsActive);
public sealed record UserGroupRequest(string? Name, int? RoleId, string[]? PermissionCodes, GroupPermissionRequest[]? PermissionOverrides = null, bool IsActive = true, int[]? RoleIds = null);
public sealed record GroupPermissionRequest(string PermissionCode, bool IsGranted);
internal sealed record GroupPermissionEntry(string Code, bool IsGranted);
