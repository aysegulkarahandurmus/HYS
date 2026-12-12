using System.Buffers.Binary;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace HYS.Security;

public static class TotpAuthenticator
{
    private const string Base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private const int TimeStepSeconds = 30;
    private const int Digits = 6;

    public static string CreateSecret() => EncodeBase32(RandomNumberGenerator.GetBytes(20));

    public static string[] CreateRecoveryCodes() => Enumerable.Range(0, 10)
        .Select(_ => EncodeBase32(RandomNumberGenerator.GetBytes(10)))
        .Select(code => string.Join('-', Enumerable.Range(0, 4).Select(index => code.Substring(index * 4, 4))))
        .ToArray();

    public static string HashRecoveryCode(string code)
    {
        var normalized = new string((code ?? string.Empty).Where(char.IsLetterOrDigit).ToArray()).ToUpperInvariant();
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(normalized)));
    }

    public static string CreateProvisioningUri(string secret, string issuer, string accountName)
    {
        var label = Uri.EscapeDataString($"{issuer}:{accountName}");
        var query = $"secret={Uri.EscapeDataString(secret)}&issuer={Uri.EscapeDataString(issuer)}&algorithm=SHA1&digits={Digits}&period={TimeStepSeconds}";
        return $"otpauth://totp/{label}?{query}";
    }

    public static bool TryVerifyCode(string secret, string? code, DateTime utcNow, long? lastAcceptedStep, out long matchedStep)
    {
        matchedStep = -1;
        var normalizedCode = (code ?? string.Empty).Trim();
        if (normalizedCode.Length != Digits || normalizedCode.Any(character => character is < '0' or > '9'))
            return false;

        byte[] key;
        try
        {
            key = DecodeBase32(secret);
        }
        catch (FormatException)
        {
            return false;
        }

        var currentStep = new DateTimeOffset(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc)).ToUnixTimeSeconds() / TimeStepSeconds;
        var supplied = Encoding.ASCII.GetBytes(normalizedCode);
        for (var step = currentStep - 1; step <= currentStep + 1; step++)
        {
            if (step < 0 || (lastAcceptedStep.HasValue && step <= lastAcceptedStep.Value)) continue;
            var expected = Encoding.ASCII.GetBytes(GenerateCode(key, step));
            if (!CryptographicOperations.FixedTimeEquals(supplied, expected)) continue;
            matchedStep = step;
            return true;
        }

        return false;
    }

    private static string GenerateCode(byte[] key, long step)
    {
        Span<byte> counter = stackalloc byte[sizeof(long)];
        BinaryPrimitives.WriteInt64BigEndian(counter, step);
        var hash = HMACSHA1.HashData(key, counter);
        var offset = hash[^1] & 0x0f;
        var binary = ((hash[offset] & 0x7f) << 24)
            | ((hash[offset + 1] & 0xff) << 16)
            | ((hash[offset + 2] & 0xff) << 8)
            | (hash[offset + 3] & 0xff);
        return (binary % 1_000_000).ToString("D6", CultureInfo.InvariantCulture);
    }

    private static string EncodeBase32(ReadOnlySpan<byte> data)
    {
        var output = new StringBuilder((data.Length * 8 + 4) / 5);
        var buffer = 0;
        var bits = 0;
        foreach (var value in data)
        {
            buffer = (buffer << 8) | value;
            bits += 8;
            while (bits >= 5)
            {
                output.Append(Base32Alphabet[(buffer >> (bits - 5)) & 31]);
                bits -= 5;
            }
        }

        if (bits > 0)
            output.Append(Base32Alphabet[(buffer << (5 - bits)) & 31]);
        return output.ToString();
    }

    private static byte[] DecodeBase32(string value)
    {
        var output = new List<byte>();
        var buffer = 0;
        var bits = 0;
        foreach (var raw in value.Trim().ToUpperInvariant())
        {
            if (raw is '=' or ' ' or '-') continue;
            var index = Base32Alphabet.IndexOf(raw);
            if (index < 0) throw new FormatException("Invalid Base32 character.");
            buffer = ((buffer << 5) | index) & 0x7fffffff;
            bits += 5;
            if (bits < 8) continue;
            output.Add((byte)((buffer >> (bits - 8)) & 0xff));
            bits -= 8;
        }

        if (output.Count < 16) throw new FormatException("Authenticator secret is too short.");
        return output.ToArray();
    }
}
