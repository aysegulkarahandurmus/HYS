using System.Data;
using System.Data.Common;
using System.Security.Cryptography;
using System.Text.Json;
using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/externalconnections")]
public sealed class ExternalConnectionsController : ControllerBase
{
    private const string SqlServerType = "SqlServer";
    private const string RestApiType = "RestApi";
    private readonly AppDbContext _db;
    private readonly IDataProtector _protector;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<ExternalConnectionsController> _logger;

    public ExternalConnectionsController(
        AppDbContext db,
        IDataProtectionProvider protectionProvider,
        IHttpClientFactory httpClientFactory,
        ILogger<ExternalConnectionsController> logger)
    {
        _db = db;
        _protector = protectionProvider.CreateProtector("HYS.ExternalConnections.Configuration.v1");
        _httpClientFactory = httpClientFactory;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> GetAll(CancellationToken cancellationToken)
    {
        var profiles = await _db.ExternalConnectionProfiles
            .OrderBy(profile => profile.Name)
            .ToListAsync(cancellationToken);

        return Ok(profiles.Select(ToSafeResponse));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveExternalConnectionRequest request, CancellationToken cancellationToken)
    {
        var validationError = Validate(request);
        if (validationError is not null) return BadRequest(validationError);

        var profile = new ExternalConnectionProfile
        {
            Name = request.Name.Trim(),
            Type = request.Type,
            ProtectedConfiguration = Protect(request.Settings),
            IsActive = request.IsActive,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow,
        };

        _db.ExternalConnectionProfiles.Add(profile);
        await _db.SaveChangesAsync(cancellationToken);
        return CreatedAtAction(nameof(GetAll), new { id = profile.Id }, ToSafeResponse(profile));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] SaveExternalConnectionRequest request, CancellationToken cancellationToken)
    {
        var profile = await _db.ExternalConnectionProfiles.FindAsync([id], cancellationToken);
        if (profile is null) return NotFound("Bağlantı tanımı bulunamadı.");

        var settings = request.Settings;
        if (profile.Type == request.Type)
        {
            var existingSettings = Unprotect(profile.ProtectedConfiguration);
            if (request.Type == SqlServerType && !settings.UseIntegratedSecurity && string.IsNullOrWhiteSpace(settings.Password))
                settings.Password = existingSettings.Password;
            if (request.Type == RestApiType && settings.AuthType != "None" && string.IsNullOrWhiteSpace(settings.Credential))
                settings.Credential = existingSettings.Credential;
        }

        var validationError = Validate(request);
        if (validationError is not null) return BadRequest(validationError);

        profile.Name = request.Name.Trim();
        profile.Type = request.Type;
        profile.ProtectedConfiguration = Protect(settings);
        profile.IsActive = request.IsActive;
        profile.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(ToSafeResponse(profile));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        var profile = await _db.ExternalConnectionProfiles.FindAsync([id], cancellationToken);
        if (profile is null) return NotFound("Bağlantı tanımı bulunamadı.");

        _db.ExternalConnectionProfiles.Remove(profile);
        await _db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:int}/test")]
    public async Task<IActionResult> Test(int id, CancellationToken cancellationToken)
    {
        var profile = await _db.ExternalConnectionProfiles.FindAsync([id], cancellationToken);
        if (profile is null) return NotFound("Bağlantı tanımı bulunamadı.");

        var testedAt = DateTime.UtcNow;
        bool succeeded;
        string message;

        try
        {
            var settings = Unprotect(profile.ProtectedConfiguration);
            (succeeded, message) = profile.Type switch
            {
                SqlServerType => await TestSqlServerAsync(settings, cancellationToken),
                RestApiType => await TestRestApiAsync(settings, cancellationToken),
                _ => (false, "Desteklenmeyen bağlantı türü."),
            };
        }
        catch (Exception exception) when (exception is SqlException or HttpRequestException or TaskCanceledException or CryptographicException or ArgumentException)
        {
            succeeded = false;
            message = "Bağlantı başarısız: " + exception.Message;
            _logger.LogWarning(exception, "External connection test failed for profile {ProfileId}", profile.Id);
        }

        profile.LastTestedAt = testedAt;
        profile.LastTestSucceeded = succeeded;
        profile.LastTestMessage = message;
        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new { succeeded, message, testedAt });
    }

    [HttpGet("{id:int}/objects")]
    public async Task<IActionResult> GetObjects(int id, CancellationToken cancellationToken)
    {
        var profile = await _db.ExternalConnectionProfiles.FindAsync([id], cancellationToken);
        if (profile is null) return NotFound("Bağlantı tanımı bulunamadı.");
        if (profile.Type != SqlServerType) return BadRequest("Nesne listesi şu anda SQL Server bağlantıları için kullanılabilir.");

        try
        {
            var settings = Unprotect(profile.ProtectedConfiguration);
            await using var connection = CreateSqlConnection(settings);
            await connection.OpenAsync(cancellationToken);
            await using var command = connection.CreateCommand();
            command.CommandText = """
                SELECT s.name AS [schema], t.name AS [table], c.name AS [column], ty.name AS [dataType], c.column_id AS [ordinal]
                FROM sys.tables AS t
                INNER JOIN sys.schemas AS s ON s.schema_id = t.schema_id
                INNER JOIN sys.columns AS c ON c.object_id = t.object_id
                INNER JOIN sys.types AS ty ON ty.user_type_id = c.user_type_id
                WHERE t.is_ms_shipped = 0
                ORDER BY s.name, t.name, c.column_id;
                """;

            var tables = new Dictionary<string, (string Schema, string Name, List<object> Columns)>();
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                var schema = reader.GetString(0);
                var table = reader.GetString(1);
                var key = $"{schema}.{table}";
                if (!tables.TryGetValue(key, out var entry))
                    entry = (schema, table, []);
                entry.Columns.Add(new { name = reader.GetString(2), dataType = reader.GetString(3) });
                tables[key] = entry;
            }

            return Ok(tables.Values.Select(item => new { schema = item.Schema, name = item.Name, columns = item.Columns }));
        }
        catch (Exception exception) when (exception is SqlException or HttpRequestException or TaskCanceledException or CryptographicException or ArgumentException)
        {
            _logger.LogWarning(exception, "Could not inspect external connection profile {ProfileId}", profile.Id);
            return BadRequest("Kaynak tabloları okunamadı. Bağlantıyı ve kullanıcının metadata okuma yetkisini kontrol edin.");
        }
    }

    [HttpGet("{id:int}/preview")]
    public async Task<IActionResult> Preview(int id, [FromQuery] string? schema, [FromQuery] string? table, [FromQuery] string? path, CancellationToken cancellationToken)
    {
        var profile = await _db.ExternalConnectionProfiles.FindAsync([id], cancellationToken);
        if (profile is null) return NotFound("Bağlantı tanımı bulunamadı.");

        try
        {
            var settings = Unprotect(profile.ProtectedConfiguration);
            if (profile.Type == SqlServerType)
            {
                if (string.IsNullOrWhiteSpace(schema) || string.IsNullOrWhiteSpace(table))
                    return BadRequest("Önizleme için şema ve tablo seçin.");

                var rows = await ReadSqlPreviewAsync(settings, schema, table, cancellationToken);
                return Ok(rows);
            }

            if (profile.Type == RestApiType)
            {
                var result = await ReadApiPreviewAsync(settings, path, cancellationToken);
                return Ok(result);
            }

            return BadRequest("Desteklenmeyen bağlantı türü.");
        }
        catch (Exception exception) when (exception is SqlException or HttpRequestException or TaskCanceledException or CryptographicException or ArgumentException or InvalidOperationException)
        {
            _logger.LogWarning(exception, "External connection preview failed for profile {ProfileId}", profile.Id);
            return BadRequest("Kaynak verisi alınamadı. Bağlantıyı, adresi ve erişim yetkilerini kontrol edin.");
        }
    }

    private static SqlConnection CreateSqlConnection(ExternalConnectionSettings settings)
    {
        var builder = new SqlConnectionStringBuilder
        {
            DataSource = settings.Server,
            InitialCatalog = settings.Database,
            IntegratedSecurity = settings.UseIntegratedSecurity,
            ConnectTimeout = 10,
            ApplicationName = "HYS External Connection",
            PersistSecurityInfo = false,
        };
        builder["Encrypt"] = settings.Encrypt;
        builder["TrustServerCertificate"] = settings.TrustServerCertificate;
        if (!settings.UseIntegratedSecurity)
        {
            builder.UserID = settings.Username;
            builder.Password = settings.Password;
        }
        return new SqlConnection(builder.ConnectionString);
    }

    private static async Task<object> ReadSqlPreviewAsync(ExternalConnectionSettings settings, string schema, string table, CancellationToken cancellationToken)
    {
        await using var connection = CreateSqlConnection(settings);
        await connection.OpenAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        var quoteBuilder = new SqlCommandBuilder();
        command.CommandText = $"SELECT TOP (50) * FROM {quoteBuilder.QuoteIdentifier(schema)}.{quoteBuilder.QuoteIdentifier(table)}";
        await using var reader = await command.ExecuteReaderAsync(CommandBehavior.SequentialAccess, cancellationToken);

        var columns = Enumerable.Range(0, reader.FieldCount).Select(reader.GetName).ToArray();
        var rows = new List<Dictionary<string, object?>>();
        while (await reader.ReadAsync(cancellationToken))
        {
            var row = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase);
            for (var index = 0; index < reader.FieldCount; index++)
            {
                var value = await reader.IsDBNullAsync(index, cancellationToken) ? null : reader.GetValue(index);
                row[columns[index]] = value is null || value is string or bool or byte or short or int or long or float or double or decimal or DateTime or DateTimeOffset or Guid or byte[]
                    ? value
                    : Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture);
            }
            rows.Add(row);
        }
        return new { columns, rows, limit = 50 };
    }

    private async Task<object> ReadApiPreviewAsync(ExternalConnectionSettings settings, string? path, CancellationToken cancellationToken)
    {
        if (!Uri.TryCreate(settings.BaseUrl, UriKind.Absolute, out var baseUri))
            throw new ArgumentException("Invalid API base URL.");
        var relativePath = string.IsNullOrWhiteSpace(path) ? "" : path.Trim();
        if (Uri.TryCreate(relativePath, UriKind.Absolute, out _) || relativePath.StartsWith("//", StringComparison.Ordinal) || relativePath.Contains('\\'))
            throw new ArgumentException("Only a relative API path is allowed.");

        var requestUri = new Uri(baseUri, relativePath);
        if (requestUri.Scheme != baseUri.Scheme || requestUri.Host != baseUri.Host || requestUri.Port != baseUri.Port)
            throw new ArgumentException("API preview path must use the configured API host.");

        using var request = new HttpRequestMessage(HttpMethod.Get, requestUri);
        ApplyApiAuthentication(request, settings);
        var client = _httpClientFactory.CreateClient("ExternalApiTest");
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        if (response.Content.Headers.ContentLength is > 1_048_576)
            throw new InvalidOperationException("API preview response exceeds 1 MB.");
        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var buffer = new MemoryStream();
        var chunk = new byte[16 * 1024];
        while (true)
        {
            var read = await stream.ReadAsync(chunk, cancellationToken);
            if (read == 0) break;
            if (buffer.Length + read > 1_048_576) throw new InvalidOperationException("API preview response exceeds 1 MB.");
            buffer.Write(chunk, 0, read);
        }
        var body = System.Text.Encoding.UTF8.GetString(buffer.ToArray());
        object? data;
        try { data = JsonSerializer.Deserialize<JsonElement>(body); }
        catch (JsonException) { data = body; }
        return new { succeeded = response.IsSuccessStatusCode, statusCode = (int)response.StatusCode, contentType = response.Content.Headers.ContentType?.MediaType, data };
    }

    private static void ApplyApiAuthentication(HttpRequestMessage request, ExternalConnectionSettings settings)
    {
        if (settings.AuthType == "Bearer")
            request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", settings.Credential);
        else if (settings.AuthType == "ApiKey")
            request.Headers.TryAddWithoutValidation(settings.AuthHeaderName, settings.Credential);
    }

    private static string? Validate(SaveExternalConnectionRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name)) return "Bağlantı adı zorunludur.";
        if (request.Name.Trim().Length > 100) return "Bağlantı adı en fazla 100 karakter olabilir.";
        if (request.Type is not (SqlServerType or RestApiType)) return "Bağlantı türü SqlServer veya RestApi olmalıdır.";

        if (request.Type == SqlServerType)
        {
            if (string.IsNullOrWhiteSpace(request.Settings.Server)) return "SQL Server adresi zorunludur.";
            if (string.IsNullOrWhiteSpace(request.Settings.Database)) return "Veritabanı adı zorunludur.";
            if (!request.Settings.UseIntegratedSecurity && string.IsNullOrWhiteSpace(request.Settings.Username)) return "SQL kullanıcı adı zorunludur.";
        }
        else
        {
            if (!Uri.TryCreate(request.Settings.BaseUrl, UriKind.Absolute, out var uri) || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
                return "Geçerli bir http veya https API adresi girin.";
            if (request.Settings.AuthType is not ("None" or "Bearer" or "ApiKey")) return "Kimlik doğrulama türü None, Bearer veya ApiKey olmalıdır.";
            if (request.Settings.AuthType != "None" && string.IsNullOrWhiteSpace(request.Settings.Credential))
                return "Seçilen kimlik doğrulama türü için anahtar/token zorunludur.";
            if (request.Settings.AuthType == "ApiKey" && string.IsNullOrWhiteSpace(request.Settings.AuthHeaderName))
                return "API anahtarı için header adı zorunludur.";
        }

        return null;
    }

    private string Protect(ExternalConnectionSettings settings) =>
        _protector.Protect(JsonSerializer.Serialize(settings));

    private ExternalConnectionSettings Unprotect(string protectedConfiguration) =>
        JsonSerializer.Deserialize<ExternalConnectionSettings>(_protector.Unprotect(protectedConfiguration))
        ?? new ExternalConnectionSettings();

    private object ToSafeResponse(ExternalConnectionProfile profile)
    {
        ExternalConnectionSettings settings;
        try
        {
            settings = Unprotect(profile.ProtectedConfiguration);
        }
        catch (CryptographicException exception)
        {
            _logger.LogError(exception, "Could not decrypt external connection profile {ProfileId}", profile.Id);
            settings = new ExternalConnectionSettings();
        }

        return new
        {
            profile.Id,
            profile.Name,
            profile.Type,
            profile.IsActive,
            profile.CreatedAt,
            profile.UpdatedAt,
            profile.LastTestedAt,
            profile.LastTestSucceeded,
            profile.LastTestMessage,
            Settings = profile.Type == SqlServerType
                ? (object)new
                {
                    settings.Server,
                    settings.Database,
                    settings.Username,
                    settings.UseIntegratedSecurity,
                    settings.Encrypt,
                    settings.TrustServerCertificate,
                    HasPassword = !string.IsNullOrEmpty(settings.Password),
                }
                : new
                {
                    settings.BaseUrl,
                    settings.AuthType,
                    settings.AuthHeaderName,
                    HasCredential = !string.IsNullOrEmpty(settings.Credential),
                },
        };
    }

    private static async Task<(bool Succeeded, string Message)> TestSqlServerAsync(ExternalConnectionSettings settings, CancellationToken cancellationToken)
    {
        await using var connection = CreateSqlConnection(settings);
        await connection.OpenAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText = "SELECT 1";
        command.CommandType = CommandType.Text;
        await command.ExecuteScalarAsync(cancellationToken);

        return (true, "SQL Server bağlantısı başarılı.");
    }

    private async Task<(bool Succeeded, string Message)> TestRestApiAsync(ExternalConnectionSettings settings, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, settings.BaseUrl);
        ApplyApiAuthentication(request, settings);

        var client = _httpClientFactory.CreateClient("ExternalApiTest");
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        var status = (int)response.StatusCode;
        return response.IsSuccessStatusCode
            ? (true, $"API adresine erişildi (HTTP {status}).")
            : (false, $"API yanıt verdi ancak başarılı durum kodu döndürmedi (HTTP {status}).");
    }
}
