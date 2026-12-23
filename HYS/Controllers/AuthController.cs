using System.Data;
using System.Security.Claims;
using HYS.Data;
using HYS.Models;
using HYS.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using System.Security.Cryptography;
using System.Text.Json;

namespace HYS.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(AppDbContext db, AccessTokenService tokens, IDataProtectionProvider protectionProvider) : ControllerBase
{
    private readonly IDataProtector _totpProtector = protectionProvider.CreateProtector("HYS.AuthenticatorSecret.v1");
    [AllowAnonymous]
    [HttpGet("status")]
    public async Task<IActionResult> Status(CancellationToken cancellationToken) =>
        Ok(new { requiresInitialSetup = !await db.AppUsers.AnyAsync(cancellationToken) });

    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [HttpPost("setup")]
    public async Task<IActionResult> Setup([FromBody] InitialAdminRequest request, CancellationToken cancellationToken)
    {
        if (!IsValidAccount(request.UserName, request.Password, request.DisplayName, out var error)) return BadRequest(new { message = error });

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        if (await db.AppUsers.AnyAsync(cancellationToken)) return Conflict(new { message = "İlk kurulum daha önce tamamlanmış." });

        var permissions = await EnsurePermissionsAsync(cancellationToken);
        var role = await db.AppRoles.Include(item => item.Permissions)
            .SingleOrDefaultAsync(item => item.Name == PermissionCatalog.SystemAdministratorRoleName, cancellationToken);
        if (role is null)
        {
            role = new AppRole { Name = PermissionCatalog.SystemAdministratorRoleName };
            role.Permissions = permissions.Select(permission => new AppRolePermission { PermissionCode = permission.Code }).ToList();
            db.AppRoles.Add(role);
            await db.SaveChangesAsync(cancellationToken);
        }

        var user = new AppUser
        {
            UserName = request.UserName.Trim().ToLowerInvariant(),
            DisplayName = request.DisplayName.Trim(),
            PasswordHash = PasswordHashing.Hash(request.Password),
            RoleId = role.Id,
        };
        db.AppUsers.Add(user);
        await db.SaveChangesAsync(cancellationToken);
        await AuthorizationDefaults.EnsureEveryoneMembershipAsync(db, user.Id, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return Ok(CreateSession(user, role.Name, PermissionCatalog.Codes));
    }

    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
    {
        var username = (request.UserName ?? string.Empty).Trim().ToLowerInvariant();
        var user = await db.AppUsers.Include(item => item.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.PermissionOverrides)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group!.Role).ThenInclude(role => role!.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group!.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group!.Permissions)
            .AsSplitQuery()
            .SingleOrDefaultAsync(item => item.UserName == username, cancellationToken);
        if (user is null || !user.IsActive || !AssignedRoles(user).Any(role => role.IsActive) || user.LockoutUntilUtc > DateTime.UtcNow || !PasswordHashing.Verify(request.Password ?? string.Empty, user.PasswordHash))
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

        if (user.TwoFactorEnabled)
        {
            return Ok(new
            {
                requiresTwoFactor = true,
                challengeToken = tokens.CreateTwoFactorChallenge(user.Id, user.SecurityVersion),
            });
        }

        user.FailedLoginCount = 0;
        user.LockoutUntilUtc = null;
        await db.SaveChangesAsync(cancellationToken);

        var codes = EffectivePermissionResolver.Resolve(
            AssignedRoles(user),
            user.PermissionOverrides,
            GroupRolePermissions(user),
            GroupPermissionOverrides(user));
        return Ok(CreateSession(user, user.Role.Name, codes));
    }

    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [HttpPost("two-factor/verify-login")]
    public async Task<IActionResult> VerifyTwoFactorLogin([FromBody] TwoFactorLoginRequest request, CancellationToken cancellationToken)
    {
        if (!tokens.TryReadTwoFactorChallenge(request.ChallengeToken ?? string.Empty, out var userId, out var securityVersion))
            return Unauthorized(new { message = "İki faktörlü giriş isteğinin süresi dolmuş. Yeniden giriş yapın." });

        var user = await db.AppUsers
            .Include(item => item.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.PermissionOverrides)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group!.Role).ThenInclude(role => role!.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group!.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group!.Permissions)
            .AsSplitQuery()
            .SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, cancellationToken);
        if (user is null || !AssignedRoles(user).Any(role => role.IsActive) || user.SecurityVersion != securityVersion || !user.TwoFactorEnabled || user.LockoutUntilUtc > DateTime.UtcNow)
            return Unauthorized(new { message = "Kullanıcı adı/parola veya doğrulama kodu hatalı ya da hesap geçici olarak kilitli." });

        if (!TryVerifySecondFactor(user, request.Code))
        {
            RegisterFailedLogin(user);
            await db.SaveChangesAsync(cancellationToken);
            return Unauthorized(new { message = user.LockoutUntilUtc > DateTime.UtcNow
                ? "Çok sayıda hatalı doğrulama kodu girildi. 10 dakika sonra yeniden deneyin."
                : "Doğrulama kodu hatalı veya daha önce kullanılmış." });
        }

        user.FailedLoginCount = 0;
        user.LockoutUntilUtc = null;
        await db.SaveChangesAsync(cancellationToken);
        var codes = EffectivePermissionResolver.Resolve(
            AssignedRoles(user),
            user.PermissionOverrides,
            GroupRolePermissions(user),
            GroupPermissionOverrides(user));
        return Ok(CreateSession(user, user.Role.Name, codes));
    }

    [HttpGet("two-factor/status")]
    public async Task<IActionResult> GetTwoFactorStatus(CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId)) return Unauthorized();
        var user = await db.AppUsers.AsNoTracking().SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, cancellationToken);
        return user is null ? Unauthorized() : Ok(new { enabled = user.TwoFactorEnabled });
    }

    [HttpPost("two-factor/setup")]
    public async Task<IActionResult> StartTwoFactorSetup([FromBody] TwoFactorSetupRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId)) return Unauthorized();
        var user = await db.AppUsers.SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, cancellationToken);
        if (user is null) return Unauthorized();
        if (user.LockoutUntilUtc > DateTime.UtcNow) return Unauthorized(new { message = "Hesap geçici olarak kilitli. Bir süre sonra yeniden deneyin." });
        if (user.TwoFactorEnabled) return Conflict(new { message = "Authenticator doğrulaması zaten etkin." });
        if (string.IsNullOrWhiteSpace(request.CurrentPassword) || !PasswordHashing.Verify(request.CurrentPassword, user.PasswordHash))
            return Unauthorized(new { message = "Authenticator kurulumunu başlatmak için mevcut parolanızı doğrulayın." });

        string secret;
        if (!string.IsNullOrWhiteSpace(user.PendingTwoFactorSecretProtected))
        {
            try { secret = _totpProtector.Unprotect(user.PendingTwoFactorSecretProtected); }
            catch (CryptographicException) { secret = TotpAuthenticator.CreateSecret(); }
        }
        else
        {
            secret = TotpAuthenticator.CreateSecret();
        }

        user.PendingTwoFactorSecretProtected = _totpProtector.Protect(secret);
        await db.SaveChangesAsync(cancellationToken);
        const string issuer = "HYS ERP";
        return Ok(new
        {
            secret,
            issuer,
            accountName = user.UserName,
            otpauthUri = TotpAuthenticator.CreateProvisioningUri(secret, issuer, user.UserName),
        });
    }

    [HttpPost("two-factor/enable")]
    public async Task<IActionResult> EnableTwoFactor([FromBody] TwoFactorCodeRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId)) return Unauthorized();
        var user = await db.AppUsers.SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, cancellationToken);
        if (user is null) return Unauthorized();
        if (user.LockoutUntilUtc > DateTime.UtcNow) return Unauthorized(new { message = "Hesap geçici olarak kilitli. Bir süre sonra yeniden deneyin." });
        if (user.TwoFactorEnabled) return Conflict(new { message = "Authenticator doğrulaması zaten etkin." });
        if (string.IsNullOrWhiteSpace(user.PendingTwoFactorSecretProtected))
            return BadRequest(new { message = "Önce Authenticator kurulumunu başlatın." });

        string secret;
        try { secret = _totpProtector.Unprotect(user.PendingTwoFactorSecretProtected); }
        catch (CryptographicException) { return BadRequest(new { message = "Authenticator kurulum anahtarı geçersiz. Kurulumu yeniden başlatın." }); }
        if (!TotpAuthenticator.TryVerifyCode(secret, request.Code, DateTime.UtcNow, null, out var acceptedStep))
        {
            RegisterFailedLogin(user);
            await db.SaveChangesAsync(cancellationToken);
            return BadRequest(new { message = "Kod doğrulanamadı. Telefonunuzdaki en güncel 6 haneli kodu girin." });
        }

        user.TwoFactorSecretProtected = user.PendingTwoFactorSecretProtected;
        user.PendingTwoFactorSecretProtected = null;
        user.TwoFactorEnabled = true;
        user.LastTwoFactorStep = acceptedStep;
        var recoveryCodes = TotpAuthenticator.CreateRecoveryCodes();
        user.TwoFactorRecoveryCodesProtected = _totpProtector.Protect(JsonSerializer.Serialize(recoveryCodes.Select(TotpAuthenticator.HashRecoveryCode)));
        user.SecurityVersion++;
        user.FailedLoginCount = 0;
        user.LockoutUntilUtc = null;
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { token = tokens.Create(user.Id, user.SecurityVersion), expiresAtUtc = DateTime.UtcNow.AddHours(8), recoveryCodes });
    }

    [HttpPost("two-factor/disable")]
    public async Task<IActionResult> DisableTwoFactor([FromBody] DisableTwoFactorRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId)) return Unauthorized();
        var user = await db.AppUsers.SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, cancellationToken);
        if (user is null) return Unauthorized();
        if (user.LockoutUntilUtc > DateTime.UtcNow) return Unauthorized(new { message = "Hesap geçici olarak kilitli. Bir süre sonra yeniden deneyin." });
        if (!user.TwoFactorEnabled || string.IsNullOrWhiteSpace(user.TwoFactorSecretProtected))
            return BadRequest(new { message = "Authenticator doğrulaması etkin değil." });
        if (!PasswordHashing.Verify(request.CurrentPassword ?? string.Empty, user.PasswordHash))
            return Unauthorized(new { message = "Mevcut parola hatalı." });
        if (!TryVerifySecondFactor(user, request.Code))
        {
            RegisterFailedLogin(user);
            await db.SaveChangesAsync(cancellationToken);
            return Unauthorized(new { message = "Authenticator kodu hatalı veya daha önce kullanılmış." });
        }

        user.TwoFactorEnabled = false;
        user.TwoFactorSecretProtected = null;
        user.PendingTwoFactorSecretProtected = null;
        user.TwoFactorRecoveryCodesProtected = null;
        user.LastTwoFactorStep = null;
        user.SecurityVersion++;
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { token = tokens.Create(user.Id, user.SecurityVersion), expiresAtUtc = DateTime.UtcNow.AddHours(8) });
    }

    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId)) return Unauthorized();
        var user = await db.AppUsers.SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, cancellationToken);
        if (user is null) return Unauthorized();
        if (user.LockoutUntilUtc > DateTime.UtcNow) return Unauthorized(new { message = "Hesap geçici olarak kilitli. Bir süre sonra yeniden deneyin." });
        if (!PasswordHashing.Verify(request.CurrentPassword ?? string.Empty, user.PasswordHash))
            return Unauthorized(new { message = "Mevcut parola hatalı." });
        if (string.IsNullOrWhiteSpace(request.NewPassword) || request.NewPassword.Length is < 10 or > 200)
            return BadRequest(new { message = "Yeni parola en az 10, en fazla 200 karakter olmalı." });
        if (PasswordHashing.Verify(request.NewPassword, user.PasswordHash))
            return BadRequest(new { message = "Yeni parola mevcut paroladan farklı olmalı." });

        if (user.TwoFactorEnabled)
        {
            if (!TryVerifySecondFactor(user, request.Code))
            {
                RegisterFailedLogin(user);
                await db.SaveChangesAsync(cancellationToken);
                return Unauthorized(new { message = "Authenticator kodu hatalı veya daha önce kullanılmış." });
            }
        }

        user.PasswordHash = PasswordHashing.Hash(request.NewPassword);
        user.SecurityVersion++;
        user.FailedLoginCount = 0;
        user.LockoutUntilUtc = null;
        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { token = tokens.Create(user.Id, user.SecurityVersion), expiresAtUtc = DateTime.UtcNow.AddHours(8) });
    }

    [HttpGet("me")]
    public async Task<IActionResult> Me(CancellationToken cancellationToken)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        var user = await db.AppUsers.AsNoTracking().Include(item => item.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.PermissionOverrides)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group!.Role).ThenInclude(role => role!.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group!.Roles).ThenInclude(role => role.Role).ThenInclude(role => role.Permissions)
            .Include(item => item.GroupMemberships).ThenInclude(member => member.Group).ThenInclude(group => group!.Permissions)
            .AsSplitQuery()
            .SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, cancellationToken);
        if (user is null || !AssignedRoles(user).Any(role => role.IsActive)) return Unauthorized();
        return Ok(new
        {
            id = user.Id,
            userName = user.UserName,
            displayName = user.DisplayName,
            roleId = user.RoleId,
            roleName = user.Role.Name,
            openAiAssistantOnStartup = user.Role.OpenAiAssistantOnStartup,
            permissions = EffectivePermissionResolver.Resolve(
                AssignedRoles(user),
                user.PermissionOverrides,
                GroupRolePermissions(user),
                GroupPermissionOverrides(user)),
        });
    }

    private object CreateSession(AppUser user, string roleName, string[] permissionCodes)
    {
        var session = tokens.Create(user.Id, user.SecurityVersion);
        return new
        {
            token = session.Token,
            expiresAtUtc = session.ExpiresAtUtc,
            user = new { id = user.Id, userName = user.UserName, displayName = user.DisplayName, roleId = user.RoleId, roleName, openAiAssistantOnStartup = user.Role.OpenAiAssistantOnStartup, permissions = permissionCodes },
        };
    }

    private bool TryGetCurrentUserId(out int userId) =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out userId);

    private static IEnumerable<AppRole> AssignedRoles(AppUser user) =>
        user.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
            .Concat(user.Role.IsActive ? [user.Role] : [])
            .DistinctBy(role => role.Id);

    private static IEnumerable<string> GroupRolePermissions(AppUser user) => user.GroupMemberships
        .Where(member => member.Group.IsActive)
        .SelectMany(member =>
            member.Group.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
                .Concat(member.Group.Role?.IsActive == true ? new[] { member.Group.Role } : Array.Empty<AppRole>())
                .SelectMany(role => role.Permissions.Select(permission => permission.PermissionCode)));

    private static IEnumerable<AppUserGroupPermission> GroupPermissionOverrides(AppUser user) => user.GroupMemberships
        .Where(member => member.Group.IsActive)
        .SelectMany(member => member.Group.Permissions);

    private bool TryVerifyTotp(AppUser user, string? code, out long acceptedStep)
    {
        acceptedStep = -1;
        if (string.IsNullOrWhiteSpace(user.TwoFactorSecretProtected)) return false;
        try
        {
            var secret = _totpProtector.Unprotect(user.TwoFactorSecretProtected);
            return TotpAuthenticator.TryVerifyCode(secret, code, DateTime.UtcNow, user.LastTwoFactorStep, out acceptedStep);
        }
        catch (CryptographicException)
        {
            return false;
        }
    }

    private bool TryVerifySecondFactor(AppUser user, string? code)
    {
        if (TryVerifyTotp(user, code, out var acceptedStep))
        {
            user.LastTwoFactorStep = acceptedStep;
            return true;
        }

        return TryConsumeRecoveryCode(user, code);
    }

    private bool TryConsumeRecoveryCode(AppUser user, string? code)
    {
        if (string.IsNullOrWhiteSpace(user.TwoFactorRecoveryCodesProtected) || string.IsNullOrWhiteSpace(code)) return false;
        try
        {
            var hashes = JsonSerializer.Deserialize<List<string>>(_totpProtector.Unprotect(user.TwoFactorRecoveryCodesProtected));
            if (hashes is null) return false;
            var suppliedHash = Convert.FromHexString(TotpAuthenticator.HashRecoveryCode(code));
            var matchingIndex = hashes.FindIndex(hash =>
            {
                try { return CryptographicOperations.FixedTimeEquals(Convert.FromHexString(hash), suppliedHash); }
                catch (FormatException) { return false; }
            });
            if (matchingIndex < 0) return false;
            hashes.RemoveAt(matchingIndex);
            user.TwoFactorRecoveryCodesProtected = _totpProtector.Protect(JsonSerializer.Serialize(hashes));
            return true;
        }
        catch (Exception exception) when (exception is CryptographicException or JsonException or FormatException)
        {
            return false;
        }
    }

    private static void RegisterFailedLogin(AppUser user)
    {
        user.FailedLoginCount++;
        if (user.FailedLoginCount >= 5)
        {
            user.LockoutUntilUtc = DateTime.UtcNow.AddMinutes(10);
            user.FailedLoginCount = 0;
        }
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
public sealed record TwoFactorLoginRequest(string? ChallengeToken, string? Code);
public sealed record TwoFactorCodeRequest(string? Code);
public sealed record TwoFactorSetupRequest(string? CurrentPassword);
public sealed record DisableTwoFactorRequest(string? CurrentPassword, string? Code);
public sealed record ChangePasswordRequest(string? CurrentPassword, string? NewPassword, string? Code);
