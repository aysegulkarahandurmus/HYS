using System.Data;
using System.Security.Claims;
using HYS.Data;
using HYS.Models;
using HYS.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(AppDbContext db, AccessTokenService tokens) : ControllerBase
{
    [AllowAnonymous]
    [HttpGet("status")]
    public async Task<IActionResult> Status(CancellationToken cancellationToken) =>
        Ok(new { requiresInitialSetup = !await db.AppUsers.AnyAsync(cancellationToken) });

    [AllowAnonymous]
    [HttpPost("setup")]
    public async Task<IActionResult> Setup([FromBody] InitialAdminRequest request, CancellationToken cancellationToken)
    {
        if (!IsValidAccount(request.UserName, request.Password, request.DisplayName, out var error)) return BadRequest(new { message = error });

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        if (await db.AppUsers.AnyAsync(cancellationToken)) return Conflict(new { message = "İlk kurulum daha önce tamamlanmış." });

        var permissions = await EnsurePermissionsAsync(cancellationToken);
        var role = new AppRole { Name = "Sistem Yöneticisi" };
        role.Permissions = permissions.Select(permission => new AppRolePermission { PermissionCode = permission.Code }).ToList();
        db.AppRoles.Add(role);
        await db.SaveChangesAsync(cancellationToken);

        var user = new AppUser
        {
            UserName = request.UserName.Trim().ToLowerInvariant(),
            DisplayName = request.DisplayName.Trim(),
            PasswordHash = PasswordHashing.Hash(request.Password),
            RoleId = role.Id,
        };
        db.AppUsers.Add(user);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(CreateSession(user, role.Name, PermissionCatalog.Codes));
    }

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
    {
        var username = (request.UserName ?? string.Empty).Trim().ToLowerInvariant();
        var user = await db.AppUsers.Include(item => item.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.PermissionOverrides)
            .SingleOrDefaultAsync(item => item.UserName == username, cancellationToken);
        if (user is null || !user.IsActive || user.LockoutUntilUtc > DateTime.UtcNow || !PasswordHashing.Verify(request.Password ?? string.Empty, user.PasswordHash))
        {
            if (user is { IsActive: true } && user.LockoutUntilUtc <= DateTime.UtcNow)
            {
                user.FailedLoginCount++;
                if (user.FailedLoginCount >= 5)
                {
                    user.LockoutUntilUtc = DateTime.UtcNow.AddMinutes(10);
                    user.FailedLoginCount = 0;
                }
                await db.SaveChangesAsync(cancellationToken);
            }
            return Unauthorized(new { message = "Kullanıcı adı veya parola hatalı ya da hesap devre dışı." });
        }

        user.FailedLoginCount = 0;
        user.LockoutUntilUtc = null;
        await db.SaveChangesAsync(cancellationToken);

        var codes = EffectivePermissionResolver.Resolve(
            user.Role.Name,
            user.Role.Permissions.Select(permission => permission.PermissionCode),
            user.PermissionOverrides);
        return Ok(CreateSession(user, user.Role.Name, codes));
    }

    [HttpGet("me")]
    public async Task<IActionResult> Me(CancellationToken cancellationToken)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        var user = await db.AppUsers.AsNoTracking().Include(item => item.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.PermissionOverrides)
            .SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, cancellationToken);
        if (user is null) return Unauthorized();
        return Ok(new
        {
            id = user.Id,
            userName = user.UserName,
            displayName = user.DisplayName,
            roleId = user.RoleId,
            roleName = user.Role.Name,
            permissions = EffectivePermissionResolver.Resolve(
                user.Role.Name,
                user.Role.Permissions.Select(permission => permission.PermissionCode),
                user.PermissionOverrides),
        });
    }

    private object CreateSession(AppUser user, string roleName, string[] permissionCodes)
    {
        var session = tokens.Create(user.Id);
        return new
        {
            token = session.Token,
            expiresAtUtc = session.ExpiresAtUtc,
            user = new { id = user.Id, userName = user.UserName, displayName = user.DisplayName, roleId = user.RoleId, roleName, permissions = permissionCodes },
        };
    }

    private async Task<List<AppPermission>> EnsurePermissionsAsync(CancellationToken cancellationToken)
    {
        var existing = await db.AppPermissions.ToDictionaryAsync(permission => permission.Code, cancellationToken);
        foreach (var definition in PermissionCatalog.All)
        {
            if (!existing.ContainsKey(definition.Code))
            {
                var permission = new AppPermission { Code = definition.Code, Name = definition.Name };
                db.AppPermissions.Add(permission);
                existing.Add(permission.Code, permission);
            }
        }
        await db.SaveChangesAsync(cancellationToken);
        return PermissionCatalog.Codes.Select(code => existing[code]).ToList();
    }

    internal static bool IsValidAccount(string userName, string password, string displayName, out string error)
    {
        if (string.IsNullOrWhiteSpace(userName) || userName.Trim().Length is < 3 or > 60)
        { error = "Kullanıcı adı 3 ile 60 karakter arasında olmalı."; return false; }
        if (string.IsNullOrWhiteSpace(displayName) || displayName.Trim().Length > 100)
        { error = "Ad soyad zorunludur ve 100 karakteri geçemez."; return false; }
        if (string.IsNullOrWhiteSpace(password) || password.Length < 10 || password.Length > 200)
        { error = "Parola en az 10, en fazla 200 karakter olmalı."; return false; }
        error = string.Empty;
        return true;
    }
}

public sealed record InitialAdminRequest(string UserName, string DisplayName, string Password);
public sealed record LoginRequest(string? UserName, string? Password);
