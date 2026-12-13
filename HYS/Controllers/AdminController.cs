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
        return Ok(roles.Select(role => new { role.Id, role.Name, isSystemAdmin = role.Name == PermissionCatalog.SystemAdministratorRoleName, permissionCodes = PermissionCatalog.ResolveRolePermissions(role.Name, role.Permissions.Select(permission => permission.PermissionCode)) }));
    }

    [HttpGet("groups")]
    public async Task<IActionResult> GetGroups(CancellationToken cancellationToken)
    {
        var groups = await db.AppUserGroups.AsNoTracking()
            .Include(group => group.Role)
            .Include(group => group.Members).ThenInclude(member => member.User)
            .Include(group => group.Permissions)
            .OrderBy(group => group.Name).ToListAsync(cancellationToken);
        return Ok(groups.Select(group => new
        {
            group.Id,
            group.Name,
            isEveryone = IsEveryoneGroup(group),
            group.RoleId,
            roleName = group.Role?.Name,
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
        if (request.RoleId.HasValue && !await db.AppRoles.AnyAsync(role => role.Id == request.RoleId && role.Name != PermissionCatalog.SystemAdministratorRoleName, cancellationToken))
            return BadRequest(new { message = "Seçilen rol bulunamadı veya yönetici rolü gruba atanamaz." });
        await EnsurePermissionRowsAsync(cancellationToken);
        var group = new AppUserGroup
        {
            Name = name,
            RoleId = request.RoleId,
            Permissions = permissionEntries.Select(entry => new AppUserGroupPermission { PermissionCode = entry.Code, IsGranted = entry.IsGranted }).ToList(),
        };
        db.AppUserGroups.Add(group);
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { group.Id, group.Name, isEveryone = IsEveryoneGroup(group), group.RoleId, permissionCodes = permissionEntries.Where(entry => entry.IsGranted).Select(entry => entry.Code), permissionOverrides = permissionEntries, userIds = Array.Empty<int>(), users = Array.Empty<object>() });
    }

    [HttpPut("groups/{id:int}")]
    public async Task<IActionResult> UpdateGroup(int id, [FromBody] UserGroupRequest request, CancellationToken cancellationToken)
    {
        var group = await db.AppUserGroups.Include(item => item.Members).ThenInclude(member => member.User).Include(item => item.Permissions)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (group is null) return NotFound(new { message = "Grup bulunamadı." });
        var name = request.Name?.Trim();
        if (IsEveryoneGroup(group) && (name != group.Name || request.RoleId.HasValue))
            return Conflict(new { message = "Everyone grubunun adı ve grup rolü sabittir; yalnızca izinleri düzenlenebilir." });
        if (string.IsNullOrWhiteSpace(name) || name.Length > 80) return BadRequest(new { message = "Grup adı zorunludur ve 80 karakteri geçemez." });
        if (await db.AppUserGroups.AnyAsync(item => item.Id != id && item.Name == name, cancellationToken)) return Conflict(new { message = "Bu grup adı zaten kullanılıyor." });
        var permissionEntries = NormalizeGroupPermissions(request);
        if (permissionEntries is null) return BadRequest(new { message = "İzin listesinde tanımsız bir izin var." });
        if (request.RoleId.HasValue && !await db.AppRoles.AnyAsync(role => role.Id == request.RoleId && role.Name != PermissionCatalog.SystemAdministratorRoleName, cancellationToken))
            return BadRequest(new { message = "Seçilen rol bulunamadı veya yönetici rolü gruba atanamaz." });
        await EnsurePermissionRowsAsync(cancellationToken);
        group.Name = name;
        group.RoleId = request.RoleId;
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
        var codes = NormalizePermissions(request.PermissionCodes);
        if (codes is null) return BadRequest(new { message = "İzin listesinde tanımsız bir izin var." });
        await EnsurePermissionRowsAsync(cancellationToken);
        var role = new AppRole { Name = name, Permissions = codes.Select(code => new AppRolePermission { PermissionCode = code }).ToList() };
        db.AppRoles.Add(role);
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { role.Id, role.Name, isSystemAdmin = false, permissionCodes = codes });
    }

    [HttpPut("roles/{id:int}")]
    public async Task<IActionResult> UpdateRole(int id, [FromBody] RoleRequest request, CancellationToken cancellationToken)
    {
        var role = await db.AppRoles.Include(item => item.Permissions).SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (role is null) return NotFound(new { message = "Rol bulunamadı." });
        var isSystemAdmin = role.Name == PermissionCatalog.SystemAdministratorRoleName;
        if (isSystemAdmin) return Conflict(new { message = "Admin rolü değiştirilemez." });
        var name = request.Name?.Trim();
        if (string.IsNullOrWhiteSpace(name) || name.Length > 80) return BadRequest(new { message = "Rol adı zorunludur ve 80 karakteri geçemez." });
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
        db.AppRolePermissions.RemoveRange(role.Permissions);
        role.Permissions = codes.Select(code => new AppRolePermission { RoleId = role.Id, PermissionCode = code }).ToList();
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { role.Id, role.Name, isSystemAdmin, permissionCodes = codes });
    }

    [HttpGet("users")]
    public async Task<IActionResult> GetUsers(CancellationToken cancellationToken)
    {
        var users = await db.AppUsers.AsNoTracking().Include(user => user.Role).Include(user => user.GroupMemberships).ThenInclude(member => member.Group).OrderBy(user => user.UserName).ToListAsync(cancellationToken);
        return Ok(users.Select(user => new { user.Id, user.UserName, user.DisplayName, user.IsActive, user.RoleId, roleName = user.Role.Name, isSystemAdmin = user.Role.Name == PermissionCatalog.SystemAdministratorRoleName, groupNames = user.GroupMemberships.Select(member => member.Group.Name), user.CreatedAt }));
    }

    [HttpGet("users/{id:int}/permissions")]
    public async Task<IActionResult> GetUserPermissions(int id, CancellationToken cancellationToken)
    {
        var user = await db.AppUsers.AsNoTracking()
            .Include(item => item.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.PermissionOverrides)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (user is null) return NotFound(new { message = "Kullanıcı bulunamadı." });

        var roleCodes = PermissionCatalog.ResolveRolePermissions(user.Role.Name, user.Role.Permissions.Select(permission => permission.PermissionCode));
        return Ok(new
        {
            user.Id,
            user.UserName,
            user.DisplayName,
            user.IsActive,
            roleName = user.Role.Name,
            isSystemAdmin = user.Role.Name == PermissionCatalog.SystemAdministratorRoleName,
            rolePermissionCodes = roleCodes,
            effectivePermissionCodes = EffectivePermissionResolver.Resolve(user.Role.Name, roleCodes, user.PermissionOverrides),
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
            .Include(item => item.PermissionOverrides)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (user is null) return NotFound(new { message = "Kullanıcı bulunamadı." });
        if (user.Role.Name == PermissionCatalog.SystemAdministratorRoleName)
            return Conflict(new { message = "Sistem yöneticisinin tam yetkileri değiştirilemez." });

        var proposedOverrides = user.PermissionOverrides
            .Where(item => item.PermissionCode != permissionCode)
            .Append(new AppUserPermissionOverride { UserId = user.Id, PermissionCode = permissionCode, IsGranted = request.IsGranted })
            .ToArray();
        var currentEffective = EffectivePermissionResolver.Resolve(
            user.Role.Name,
            user.Role.Permissions.Select(item => item.PermissionCode),
            proposedOverrides);
        var retainsAdmin = currentEffective.Contains("users.manage", StringComparer.Ordinal);
        if (user.IsActive && !retainsAdmin)
        {
            var otherActiveUsers = await db.AppUsers.AsNoTracking()
                .Include(item => item.Role).ThenInclude(role => role.Permissions)
                .Include(item => item.PermissionOverrides)
                .Where(item => item.Id != id && item.IsActive)
                .ToListAsync(cancellationToken);
            var anotherAdminExists = otherActiveUsers.Any(item =>
                EffectivePermissionResolver.Resolve(
                    item.Role.Name,
                    item.Role.Permissions.Select(permission => permission.PermissionCode),
                    item.PermissionOverrides).Contains("users.manage", StringComparer.Ordinal));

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

    [HttpPost("users")]
    public async Task<IActionResult> CreateUser([FromBody] UserRequest request, CancellationToken cancellationToken)
    {
        var username = (request.UserName ?? string.Empty).Trim().ToLowerInvariant();
        var displayName = request.DisplayName ?? string.Empty;
        var password = request.Password ?? string.Empty;
        if (!AuthController.IsValidAccount(username, password, displayName, out var error)) return BadRequest(new { message = error });
        if (!await db.AppRoles.AnyAsync(role => role.Id == request.RoleId, cancellationToken)) return BadRequest(new { message = "Seçilen rol bulunamadı." });
        if (await db.AppUsers.AnyAsync(user => user.UserName == username, cancellationToken)) return Conflict(new { message = "Bu kullanıcı adı zaten kullanılıyor." });

        var user = new AppUser { UserName = username, DisplayName = displayName.Trim(), PasswordHash = PasswordHashing.Hash(password), RoleId = request.RoleId, IsActive = request.IsActive };
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        db.AppUsers.Add(user);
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
            .Include(item => item.PermissionOverrides)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (user is null) return NotFound(new { message = "Kullanıcı bulunamadı." });
        if (user.Role.Name == PermissionCatalog.SystemAdministratorRoleName && (!request.IsActive || request.RoleId != user.RoleId))
            return Conflict(new { message = "Sistem yöneticisi hesabı devre dışı bırakılamaz veya başka bir role aktarılamaz." });
        var username = (request.UserName ?? string.Empty).Trim().ToLowerInvariant();
        var displayName = request.DisplayName ?? string.Empty;
        if (string.IsNullOrWhiteSpace(username) || username.Length is < 3 or > 60 || string.IsNullOrWhiteSpace(displayName) || displayName.Trim().Length > 100)
            return BadRequest(new { message = "Kullanıcı adı veya ad soyad geçersiz." });
        if (await db.AppUsers.AnyAsync(item => item.Id != id && item.UserName == username, cancellationToken)) return Conflict(new { message = "Bu kullanıcı adı zaten kullanılıyor." });
        var nextRole = await db.AppRoles.AsNoTracking().Include(role => role.Permissions)
            .SingleOrDefaultAsync(role => role.Id == request.RoleId, cancellationToken);
        if (nextRole is null) return BadRequest(new { message = "Seçilen rol bulunamadı." });

        var wasAdmin = EffectivePermissionResolver.Resolve(
            user.Role.Name,
            user.Role.Permissions.Select(permission => permission.PermissionCode),
            user.PermissionOverrides).Contains("users.manage", StringComparer.Ordinal);
        var remainsAdmin = EffectivePermissionResolver.Resolve(
            nextRole.Name,
            nextRole.Permissions.Select(permission => permission.PermissionCode),
            user.PermissionOverrides).Contains("users.manage", StringComparer.Ordinal);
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
        user.RoleId = request.RoleId;
        if (!string.IsNullOrWhiteSpace(request.Password))
        {
            if (request.Password.Length < 10 || request.Password.Length > 200) return BadRequest(new { message = "Yeni parola en az 10, en fazla 200 karakter olmalı." });
            user.PasswordHash = PasswordHashing.Hash(request.Password);
        }
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { user.Id, user.UserName, user.DisplayName, user.IsActive, user.RoleId });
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

    private static string[]? NormalizePermissions(IEnumerable<string>? values)
    {
        var codes = (values ?? []).Distinct(StringComparer.Ordinal).ToArray();
        if (!codes.All(code => PermissionCatalog.Codes.Contains(code, StringComparer.Ordinal))) return null;
        return PermissionCatalog.EnsureAdministratorPermissions(codes);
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

public sealed record RoleRequest(string? Name, string[]? PermissionCodes);
public sealed record UserRequest(string? UserName, string? DisplayName, string? Password, int RoleId, bool IsActive = true);
public sealed record UserPermissionOverrideRequest(bool IsGranted);
public sealed record UserGroupRequest(string? Name, int? RoleId, string[]? PermissionCodes, GroupPermissionRequest[]? PermissionOverrides = null);
public sealed record GroupPermissionRequest(string PermissionCode, bool IsGranted);
internal sealed record GroupPermissionEntry(string Code, bool IsGranted);
