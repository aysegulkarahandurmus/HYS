using System.Security.Claims;
using System.Text;
using HYS.Data;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using System.Text.Encodings.Web;

namespace HYS.Security;

public sealed class AccessTokenAuthenticationHandler : AuthenticationHandler<AuthenticationSchemeOptions>
{
    private readonly IDataProtector _protector;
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
            if (parts.Length != 2 || !int.TryParse(parts[0], out var userId) ||
                !long.TryParse(parts[1], out var expiry) || expiry <= DateTimeOffset.UtcNow.ToUnixTimeSeconds())
                return AuthenticateResult.Fail("Oturumun süresi dolmuş.");

            await using var scope = _scopeFactory.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await db.AppUsers
                .AsNoTracking()
                .Include(item => item.Role)
                    .ThenInclude(role => role.Permissions)
                .Include(item => item.PermissionOverrides)
                .SingleOrDefaultAsync(item => item.Id == userId && item.IsActive, Context.RequestAborted);
            if (user is null)
                return AuthenticateResult.Fail("Kullanıcı etkin değil.");

            var claims = new List<Claim>
            {
                new(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new(ClaimTypes.Name, user.UserName),
                new("display_name", user.DisplayName),
                new(ClaimTypes.Role, user.Role.Name),
            };
            var permissionCodes = EffectivePermissionResolver.Resolve(
                user.Role.Name,
                user.Role.Permissions.Select(permission => permission.PermissionCode),
                user.PermissionOverrides);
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

    public (string Token, DateTime ExpiresAtUtc) Create(int userId)
    {
        var expires = DateTime.UtcNow.AddHours(8);
        var payload = $"{userId}|{new DateTimeOffset(expires).ToUnixTimeSeconds()}";
        return (_protector.Protect(payload), expires);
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
