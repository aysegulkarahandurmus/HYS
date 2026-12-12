namespace HYS.Models;

public class ExternalConnectionProfile
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    public string ProtectedConfiguration { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastTestedAt { get; set; }
    public bool? LastTestSucceeded { get; set; }
    public string? LastTestMessage { get; set; }
}

public sealed class ExternalConnectionSettings
{
    public string? Server { get; set; }
    public string? Database { get; set; }
    public string? Username { get; set; }
    public string? Password { get; set; }
    public bool UseIntegratedSecurity { get; set; }
    public bool Encrypt { get; set; } = true;
    public bool TrustServerCertificate { get; set; }

    public string? BaseUrl { get; set; }
    public string AuthType { get; set; } = "None";
    public string AuthHeaderName { get; set; } = "X-API-Key";
    public string? Credential { get; set; }
}

public sealed class SaveExternalConnectionRequest
{
    public string Name { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public ExternalConnectionSettings Settings { get; set; } = new();
}
