using System.Security.Claims;
using System.Text;
using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using System.Text.Encodings.Web;

namespace HYS.Security;

public sealed class AccessTokenAuthenticationHandler : AuthenticationHandler<AuthenticationSchemeOptions>
{
    private readonly IDataProtector _protector;
    private readonly IDataProtector _challengeProtector;
    private readonly IServiceScopeFactory _scopeFactory;

    public AccessTokenAuthenticationHandler(
        IOptionsMonitor<AuthenticationSchemeOptions> options,
        ILoggerFactory logger,
        UrlEncoder encoder,
        IDataProtectionProvider dataProtectionProvider,
        IServiceScopeFactory scopeFactory)
        : base(options, logger, encoder)
    {
        _protector = dataProtectionProvider.CreateProtector("HYS.AccessToken.v1");
        _challengeProtector = dataProtectionProvider.CreateProtector("HYS.TwoFactorChallenge.v1");
        _scopeFactory = scopeFactory;
    }

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!Request.Headers.Authorization.ToString().StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return AuthenticateResult.NoResult();

        try
        {
            var protectedValue = Request.Headers.Authorization.ToString()[7..].Trim();
            var token = _protector.Unprotect(protectedValue);
            var parts = token.Split('|');
            var isLegacyToken = parts.Length == 2;
            var securityVersion = 0;
            var validVersion = isLegacyToken || (parts.Length == 3 && int.TryParse(parts[1], out securityVersion));
            var expiryPart = isLegacyToken ? 1 : 2;
            if ((parts.Length != 2 && parts.Length != 3) || !int.TryParse(parts[0], out var userId) ||
                !validVersion || !long.TryParse(parts[expiryPart], out var expiry) || expiry <= DateTimeOffset.UtcNow.ToUnixTimeSeconds())
                return AuthenticateResult.Fail("Oturumun süresi dolmuş.");

            await using var scope = _scopeFactory.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await db.AppUsers
                .AsNoTracking()
                .Include(item => item.Role)
                    .ThenInclude(role => role.Permissions)
                .Include(item => item.Roles)
                    .ThenInclude(role => role.Role)
                        .ThenInclude(role => role.Permissions)
                .Include(item => item.PermissionOverrides)
                .Include(item => item.GroupMemberships)
                    .ThenInclude(member => member.Group)
                        .ThenInclude(group => group!.Role)
                            .ThenInclude(role => role!.Permissions)
                .Include(item => item.GroupMemberships)
                    .ThenInclude(member => member.Group)
                        .ThenInclude(group => group!.Roles)
                            .ThenInclude(role => role.Role)
                                .ThenInclude(role => role.Permissions)
                .Include(item => item.GroupMemberships)
                    .ThenInclude(member => member.Group)
                        .ThenInclude(group => group!.Permissions)
                .AsSplitQuery()
                .SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, Context.RequestAborted);
            if (user is null)
                return AuthenticateResult.Fail("Kullanıcı etkin değil.");
            var assignedRoles = user.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
                .Concat(user.Role.IsActive ? new[] { user.Role } : Array.Empty<AppRole>())
                .DistinctBy(role => role.Id)
                .ToArray();
            if (assignedRoles.Length == 0)
                return AuthenticateResult.Fail("Kullanıcının rolü etkin değil.");
            if (user.SecurityVersion != securityVersion)
                return AuthenticateResult.Fail("Oturum güvenlik nedeniyle yenilenmeli.");

            var claims = new List<Claim>
            {
                new(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new(ClaimTypes.Name, user.UserName),
                new("display_name", user.DisplayName),
                new(ClaimTypes.Role, assignedRoles.FirstOrDefault()?.Name ?? user.Role.Name),
            };
            var permissionCodes = EffectivePermissionResolver.Resolve(
                assignedRoles,
                user.PermissionOverrides,
                user.GroupMemberships.Where(member => member.Group.IsActive).SelectMany(member =>
                    member.Group.Roles.Where(item => item.Role.IsActive).Select(item => item.Role)
                        .Concat(member.Group.Role?.IsActive == true ? new[] { member.Group.Role } : Array.Empty<AppRole>())
                        .SelectMany(role => role.Permissions.Select(permission => permission.PermissionCode))),
                user.GroupMemberships.Where(member => member.Group.IsActive).SelectMany(member => member.Group.Permissions));
            claims.AddRange(permissionCodes.Select(code => new Claim("permission", code)));

            var identity = new ClaimsIdentity(claims, Scheme.Name);
            return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name));
        }
        catch (Exception exception) when (exception is System.Security.Cryptography.CryptographicException or FormatException or ArgumentException)
        {
            return AuthenticateResult.Fail("Oturum geçersiz.");
        }
    }
}

public sealed class AccessTokenService(IDataProtectionProvider protectionProvider)
{
    private readonly IDataProtector _protector = protectionProvider.CreateProtector("HYS.AccessToken.v1");
    private readonly IDataProtector _challengeProtector = protectionProvider.CreateProtector("HYS.TwoFactorChallenge.v1");

    public (string Token, DateTime ExpiresAtUtc) Create(int userId, int securityVersion = 0)
    {
        var expires = DateTime.UtcNow.AddHours(8);
        var payload = $"{userId}|{securityVersion}|{new DateTimeOffset(expires).ToUnixTimeSeconds()}";
        return (_protector.Protect(payload), expires);
    }

    public string CreateTwoFactorChallenge(int userId, int securityVersion)
    {
        var expires = DateTimeOffset.UtcNow.AddMinutes(5).ToUnixTimeSeconds();
        return _challengeProtector.Protect($"{userId}|{securityVersion}|{expires}|{Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(16))}");
    }

    public bool TryReadTwoFactorChallenge(string challenge, out int userId, out int securityVersion)
    {
        userId = 0;
        securityVersion = 0;
        try
        {
            var parts = _challengeProtector.Unprotect(challenge).Split('|');
            return parts.Length == 4 && int.TryParse(parts[0], out userId) &&
                int.TryParse(parts[1], out securityVersion) && long.TryParse(parts[2], out var expires) &&
                expires > DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        }
        catch (System.Security.Cryptography.CryptographicException)
        {
            return false;
        }
    }
}

public static class PasswordHashing
{
    private const int Iterations = 310_000;
    private const int SaltSize = 16;
    private const int HashSize = 32;

    public static string Hash(string password)
    {
        var salt = System.Security.Cryptography.RandomNumberGenerator.GetBytes(SaltSize);
        var hash = System.Security.Cryptography.Rfc2898DeriveBytes.Pbkdf2(password, salt, Iterations, System.Security.Cryptography.HashAlgorithmName.SHA256, HashSize);
        return $"{Iterations}.{Convert.ToBase64String(salt)}.{Convert.ToBase64String(hash)}";
    }

    public static bool Verify(string password, string encoded)
    {
        var parts = encoded.Split('.');
        if (parts.Length != 3 || !int.TryParse(parts[0], out var iterations)) return false;
        try
        {
            var salt = Convert.FromBase64String(parts[1]);
            var expected = Convert.FromBase64String(parts[2]);
            var actual = System.Security.Cryptography.Rfc2898DeriveBytes.Pbkdf2(password, salt, iterations, System.Security.Cryptography.HashAlgorithmName.SHA256, expected.Length);
            return System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(actual, expected);
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
