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
        return Ok(roles.Select(role => new { role.Id, role.Name, permissionCodes = role.Permissions.Select(permission => permission.PermissionCode).ToArray() }));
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
        return Ok(new { role.Id, role.Name, permissionCodes = codes });
    }

    [HttpPut("roles/{id:int}")]
    public async Task<IActionResult> UpdateRole(int id, [FromBody] RoleRequest request, CancellationToken cancellationToken)
    {
        var role = await db.AppRoles.Include(item => item.Permissions).SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (role is null) return NotFound(new { message = "Rol bulunamadı." });
        var name = request.Name?.Trim();
        if (string.IsNullOrWhiteSpace(name) || name.Length > 80) return BadRequest(new { message = "Rol adı zorunludur ve 80 karakteri geçemez." });
        if (await db.AppRoles.AnyAsync(item => item.Id != id && item.Name == name, cancellationToken)) return Conflict(new { message = "Bu rol adı zaten kullanılıyor." });
        var codes = NormalizePermissions(request.PermissionCodes);
        if (codes is null) return BadRequest(new { message = "İzin listesinde tanımsız bir izin var." });

        var assignedUsers = await db.AppUsers.Where(user => user.RoleId == id && user.IsActive).Select(user => user.Id).ToListAsync(cancellationToken);
        if (assignedUsers.Count > 0 && !codes.Contains("users.manage") &&
            !await db.AppUsers.AnyAsync(user => user.IsActive && user.RoleId != id && user.Role.Permissions.Any(permission => permission.PermissionCode == "users.manage"), cancellationToken))
            return Conflict(new { message = "En az bir etkin yönetici hesabında kullanıcı yönetimi izni kalmalıdır." });

        await EnsurePermissionRowsAsync(cancellationToken);
        role.Name = name;
        db.AppRolePermissions.RemoveRange(role.Permissions);
        role.Permissions = codes.Select(code => new AppRolePermission { RoleId = role.Id, PermissionCode = code }).ToList();
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { role.Id, role.Name, permissionCodes = codes });
    }

    [HttpGet("users")]
    public async Task<IActionResult> GetUsers(CancellationToken cancellationToken)
    {
        var users = await db.AppUsers.AsNoTracking().Include(user => user.Role).OrderBy(user => user.UserName).ToListAsync(cancellationToken);
        return Ok(users.Select(user => new { user.Id, user.UserName, user.DisplayName, user.IsActive, user.RoleId, roleName = user.Role.Name, user.CreatedAt }));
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
        db.AppUsers.Add(user);
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { user.Id, user.UserName, user.DisplayName, user.IsActive, user.RoleId });
    }

    [HttpPut("users/{id:int}")]
    public async Task<IActionResult> UpdateUser(int id, [FromBody] UserRequest request, CancellationToken cancellationToken)
    {
        var user = await db.AppUsers.Include(item => item.Role).ThenInclude(role => role.Permissions).SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (user is null) return NotFound(new { message = "Kullanıcı bulunamadı." });
        var username = (request.UserName ?? string.Empty).Trim().ToLowerInvariant();
        var displayName = request.DisplayName ?? string.Empty;
        if (string.IsNullOrWhiteSpace(username) || username.Length is < 3 or > 60 || string.IsNullOrWhiteSpace(displayName) || displayName.Trim().Length > 100)
            return BadRequest(new { message = "Kullanıcı adı veya ad soyad geçersiz." });
        if (await db.AppUsers.AnyAsync(item => item.Id != id && item.UserName == username, cancellationToken)) return Conflict(new { message = "Bu kullanıcı adı zaten kullanılıyor." });
        if (!await db.AppRoles.AnyAsync(role => role.Id == request.RoleId, cancellationToken)) return BadRequest(new { message = "Seçilen rol bulunamadı." });

        var changesAdminAccess = user.IsActive && user.Role.Permissions.Any(permission => permission.PermissionCode == "users.manage") &&
            (!request.IsActive || !await db.AppRoles.Where(role => role.Id == request.RoleId).AnyAsync(role => role.Permissions.Any(permission => permission.PermissionCode == "users.manage"), cancellationToken));
        if (changesAdminAccess && !await db.AppUsers.AnyAsync(item => item.Id != id && item.IsActive && item.Role.Permissions.Any(permission => permission.PermissionCode == "users.manage"), cancellationToken))
            return Conflict(new { message = "Son etkin yönetici hesabını devre dışı bırakamaz veya yönetici iznini alamazsınız." });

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

    private static string[]? NormalizePermissions(IEnumerable<string>? values)
    {
        var codes = (values ?? []).Distinct(StringComparer.Ordinal).ToArray();
        return codes.All(code => PermissionCatalog.Codes.Contains(code, StringComparer.Ordinal)) ? codes : null;
    }
}

public sealed record RoleRequest(string? Name, string[]? PermissionCodes);
public sealed record UserRequest(string? UserName, string? DisplayName, string? Password, int RoleId, bool IsActive = true);
