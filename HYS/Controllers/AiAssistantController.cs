using System.Net.Http.Json;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using HYS.Data;
using HYS.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace HYS.Controllers;

[ApiController]
[Route("api/aiassistant")]
public sealed class AiAssistantController : ControllerBase
{
    private const string DefaultModel = "gemini-3.8-flash";
    private readonly IConfiguration _configuration;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly AppDbContext _db;

    public AiAssistantController(
        IConfiguration configuration,
        IHttpClientFactory httpClientFactory,
        AppDbContext db)
    {
        _configuration = configuration;
        _httpClientFactory = httpClientFactory;
        _db = db;
    }

    [HttpGet("status")]
    [AllowAnonymous]
    public IActionResult GetStatus()
    {
        return Ok(new
        {
            configured = !string.IsNullOrWhiteSpace(_configuration["Gemini:ApiKey"]),
            model = _configuration["Gemini:Model"] ?? DefaultModel,
        });
    }

    [HttpPost("chat")]
    public async Task<IActionResult> Chat([FromBody] AiChatRequest request, CancellationToken cancellationToken)
    {
        var apiKey = _configuration["Gemini:ApiKey"];
        if (string.IsNullOrWhiteSpace(apiKey))
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = "Gemini API anahtarı henüz sunucuya tanımlanmamış." });

        if (string.IsNullOrWhiteSpace(request.Message) || request.Message.Length > 2000)
            return BadRequest(new { message = "Soru boş olamaz ve 2.000 karakteri geçemez." });
        if (request.Messages is null || request.Messages.Count == 0 || request.Messages.Count > 8 || request.Messages.Any(item => string.IsNullOrWhiteSpace(item.Content) || item.Content.Length > 2000))
            return BadRequest(new { message = "Sohbet geçmişi geçersiz." });

        var model = _configuration["Gemini:Model"] ?? DefaultModel;
        var canReadStock = User.HasClaim("permission", "ai.stock.read") &&
            User.HasClaim("permission", "items.read") &&
            User.HasClaim("permission", "stock-movements.read");
        var screenSteps = request.ScreenSteps is null ? string.Empty : string.Join("\n", request.ScreenSteps.Take(12).Select(step => $"- {step[..Math.Min(step.Length, 500)]}"));
        var systemInstruction = $"""
            Sen HYS ERP uygulamasının Türkçe kullanım asistanısın. Kullanıcıya kısa, açık ve adım adım cevap ver.
            Şu an açık ekran: {Limit(request.ScreenTitle, 120)} (ekran kodu: {Limit(request.ScreenId, 80)}).
            Bu ekranın kılavuz özeti: {Limit(request.ScreenSummary, 1200)}
            Kılavuz adımları:
            {screenSteps}
            {(canReadStock ? "Bu oturum get_stock_summary salt-okunur aracını kullanabilir. Stok sorularında çağır ve yalnızca dönen hesaplanmış veriye dayan; bakiye toplam giriş eksi çıkıştır." : "Bu oturumun HYS stok verisi sorgulama izni yoktur. Stok bilgisi istenirse erişim yetkisi olmadığını söyle ve veriye erişmeye çalışma.")}
            Araç yalnızca HYS içindeki aktif malzemelerin toplam stok özetini verir. Başka tablo/işlem/alanlara erişimin yoktur. Araç verisi boşsa bunu söyle; değer uydurma. Kılavuz sorularında ekran bağlamını kullan. Kayıt oluşturma, güncelleme, silme veya onaylama işlemi yapma.
            Kılavuz dışı teknik konularda belirsizliği belirt ve tahminleri gerçekmiş gibi sunma.
            """;

        var contents = request.Messages.Select(message => (object)new
        {
            role = string.Equals(message.Role, "assistant", StringComparison.OrdinalIgnoreCase) ? "model" : "user",
            parts = new[] { new { text = message.Content } },
        }).ToList();

        using var httpRequest = new HttpRequestMessage(
            HttpMethod.Post,
            $"https://generativelanguage.googleapis.com/v1beta/models/{Uri.EscapeDataString(model)}:generateContent");
        httpRequest.Headers.TryAddWithoutValidation("x-goog-api-key", apiKey);
        var requestBody = new Dictionary<string, object?>
        {
            ["systemInstruction"] = new { parts = new[] { new { text = systemInstruction } } },
            ["contents"] = contents,
            ["generationConfig"] = new { temperature = 0.2, maxOutputTokens = 800 },
        };

        if (canReadStock)
        {
            requestBody["tools"] = new object[]
            {
                new
                {
                    functionDeclarations = new object[]
                    {
                        new
                        {
                            name = "get_stock_summary",
                            description = "Reads calculated current stock totals for active HYS materials. Use for highest/lowest/critical stock questions.",
                            parameters = new
                            {
                                type = "OBJECT",
                                properties = new
                                {
                                    sortBy = new { type = "STRING", @enum = new[] { "highest", "lowest", "below_minimum" }, description = "How to select materials" },
                                    itemQuery = new { type = "STRING", description = "Optional material code or name search" },
                                    top = new { type = "INTEGER", description = "Number of results, 1 to 10" },
                                },
                                required = new[] { "sortBy" },
                            },
                        },
                    },
                },
            };
        }
        httpRequest.Content = JsonContent.Create(requestBody);

        try
        {
            var client = _httpClientFactory.CreateClient("Gemini");
            using var response = await client.SendAsync(httpRequest, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                var message = response.StatusCode == System.Net.HttpStatusCode.TooManyRequests
                    ? "Gemini ücretsiz kullanım sınırına ulaşıldı. Bir süre sonra yeniden deneyin."
                    : response.StatusCode is System.Net.HttpStatusCode.Unauthorized or System.Net.HttpStatusCode.Forbidden
                        ? "Gemini API anahtarı geçersiz veya bu model için yetkili değil."
                        : "Gemini yanıt veremedi. API anahtarı, model adı veya bağlantı ayarını kontrol edin.";
                return StatusCode(StatusCodes.Status502BadGateway, new { message });
            }

            await using var responseStream = await response.Content.ReadAsStreamAsync(cancellationToken);
            using var payload = await JsonDocument.ParseAsync(responseStream, cancellationToken: cancellationToken);
            var candidateContent = payload.RootElement
                .GetProperty("candidates")[0]
                .GetProperty("content");
            var parts = candidateContent
                .GetProperty("parts")
                .EnumerateArray()
                .ToArray();

            var functionCallPart = parts.FirstOrDefault(part =>
                part.TryGetProperty("functionCall", out var call) &&
                call.TryGetProperty("name", out var functionName) &&
                functionName.GetString() == "get_stock_summary");

            if (functionCallPart.ValueKind != JsonValueKind.Undefined)
            {
                if (!canReadStock) return Forbid();

                var functionCall = functionCallPart.GetProperty("functionCall");
                var stockSummary = await GetStockSummaryAsync(functionCall.GetProperty("args"), cancellationToken);
                var followUpContents = new List<object>(contents)
                {
                    candidateContent.Clone(),
                    new
                    {
                        role = "user",
                        parts = new[]
                        {
                            new
                            {
                                functionResponse = new
                                {
                                    name = "get_stock_summary",
                                    response = new { result = stockSummary },
                                },
                            },
                        },
                    },
                };

                using var followUpRequest = new HttpRequestMessage(HttpMethod.Post, httpRequest.RequestUri);
                followUpRequest.Headers.TryAddWithoutValidation("x-goog-api-key", apiKey);
                followUpRequest.Content = JsonContent.Create(new
                {
                    systemInstruction = new { parts = new[] { new { text = systemInstruction } } },
                    contents = followUpContents,
                    generationConfig = new { temperature = 0.2, maxOutputTokens = 800 },
                });
                using var followUpResponse = await client.SendAsync(followUpRequest, cancellationToken);
                if (!followUpResponse.IsSuccessStatusCode)
                    return StatusCode(StatusCodes.Status502BadGateway, new { message = "Stok özeti alındı ancak Gemini yanıtı tamamlayamadı." });

                await using var followUpStream = await followUpResponse.Content.ReadAsStreamAsync(cancellationToken);
                using var followUpPayload = await JsonDocument.ParseAsync(followUpStream, cancellationToken: cancellationToken);
                var toolAnswer = ExtractAnswer(followUpPayload.RootElement);
                if (string.IsNullOrWhiteSpace(toolAnswer))
                    return StatusCode(StatusCodes.Status502BadGateway, new { message = "Gemini stok özetini açıklayamadı. Yeniden deneyin." });

                return Ok(new
                {
                    answer = toolAnswer,
                    model,
                    source = "HYS Malzeme Kartları + Stok Hareketleri; bakiye = toplam giriş − toplam çıkış.",
                });
            }

            var answer = ExtractAnswer(payload.RootElement);

            if (string.IsNullOrWhiteSpace(answer))
                return StatusCode(StatusCodes.Status502BadGateway, new { message = "Gemini boş yanıt döndürdü. Soruyu farklı biçimde deneyin." });

            return Ok(new { answer, model });
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return StatusCode(StatusCodes.Status504GatewayTimeout, new { message = "AI yanıtı zaman aşımına uğradı. Yeniden deneyin." });
        }
        catch (HttpRequestException)
        {
            return StatusCode(StatusCodes.Status502BadGateway, new { message = "Gemini hizmetine ulaşılamadı. İnternet bağlantısını kontrol edin." });
        }
        catch (JsonException)
        {
            return StatusCode(StatusCodes.Status502BadGateway, new { message = "Gemini yanıtı okunamadı. Yeniden deneyin." });
        }
    }

    private static string Limit(string? value, int maxLength)
    {
        var text = value?.Trim() ?? string.Empty;
        return text.Length <= maxLength ? text : text[..maxLength];
    }

    private async Task<object> GetStockSummaryAsync(JsonElement args, CancellationToken cancellationToken)
    {
        var sortBy = GetArgumentString(args, "sortBy");
        if (sortBy is not ("highest" or "lowest" or "below_minimum")) sortBy = "highest";
        var search = GetArgumentString(args, "itemQuery").Trim().ToLower(CultureInfo.GetCultureInfo("tr-TR"));
        var top = args.TryGetProperty("top", out var topValue) && topValue.TryGetInt32(out var requestedTop)
            ? Math.Clamp(requestedTop, 1, 10)
            : 5;

        var items = await _db.Items
            .AsNoTracking()
            .Where(item => item.IsActive)
            .Select(item => new { item.Id, item.Code, item.Name, item.Unit, item.MinimumStockLevel })
            .ToListAsync(cancellationToken);

        var movementTotals = await _db.ItemMovements
            .AsNoTracking()
            .GroupBy(movement => movement.ItemId)
            .Select(group => new
            {
                ItemId = group.Key,
                TotalIn = group.Where(movement => movement.MovementType == ItemMovementType.In).Sum(movement => (decimal?)movement.Quantity) ?? 0m,
                TotalOut = group.Where(movement => movement.MovementType == ItemMovementType.Out).Sum(movement => (decimal?)movement.Quantity) ?? 0m,
            })
            .ToDictionaryAsync(totals => totals.ItemId, cancellationToken);

        var stock = items
            .Select(item =>
            {
                movementTotals.TryGetValue(item.Id, out var totals);
                var totalIn = totals?.TotalIn ?? 0m;
                var totalOut = totals?.TotalOut ?? 0m;
                return new StockMaterialBalance(
                    item.Code,
                    item.Name,
                    item.Unit,
                    totalIn,
                    totalOut,
                    totalIn - totalOut,
                    item.MinimumStockLevel);
            })
            .Where(item => string.IsNullOrEmpty(search) ||
                item.Code.ToLower(CultureInfo.GetCultureInfo("tr-TR")).Contains(search) ||
                item.Name.ToLower(CultureInfo.GetCultureInfo("tr-TR")).Contains(search))
            .ToList();

        if (sortBy == "below_minimum")
            stock = stock.Where(item => item.CurrentStock <= item.MinimumStockLevel).ToList();

        var ordered = sortBy == "lowest"
            ? stock.OrderBy(item => item.CurrentStock).ThenBy(item => item.Code)
            : stock.OrderByDescending(item => item.CurrentStock).ThenBy(item => item.Code);
        var results = ordered.Take(top).ToList();

        return new
        {
            sortBy,
            search = string.IsNullOrEmpty(search) ? null : search,
            matchedMaterialCount = stock.Count,
            positiveStockMaterialCount = stock.Count(item => item.CurrentStock > 0),
            results = results.Select(item => new
            {
                item.Code,
                item.Name,
                item.Unit,
                item.CurrentStock,
                item.MinimumStockLevel,
            }),
        };
    }

    private static string GetArgumentString(JsonElement args, string propertyName)
    {
        return args.TryGetProperty(propertyName, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString() ?? string.Empty
            : string.Empty;
    }

    private static string? ExtractAnswer(JsonElement payload)
    {
        if (!payload.TryGetProperty("candidates", out var candidates) || candidates.GetArrayLength() == 0)
            return null;
        if (!candidates[0].TryGetProperty("content", out var content) || !content.TryGetProperty("parts", out var parts))
            return null;
        return parts.EnumerateArray()
            .Select(part => part.TryGetProperty("text", out var text) ? text.GetString() : null)
            .FirstOrDefault(text => !string.IsNullOrWhiteSpace(text));
    }

    private sealed record StockMaterialBalance(
        string Code,
        string Name,
        string Unit,
        decimal TotalIn,
        decimal TotalOut,
        decimal CurrentStock,
        decimal MinimumStockLevel);

}

public sealed record AiChatRequest(
    [property: JsonPropertyName("screenId")] string? ScreenId,
    [property: JsonPropertyName("screenTitle")] string? ScreenTitle,
    [property: JsonPropertyName("screenSummary")] string? ScreenSummary,
    [property: JsonPropertyName("screenSteps")] List<string>? ScreenSteps,
    [property: JsonPropertyName("messages")] List<AiChatMessage>? Messages)
{
    [JsonIgnore]
    public string? Message => Messages?.LastOrDefault(item => string.Equals(item.Role, "user", StringComparison.OrdinalIgnoreCase))?.Content;
}

public sealed record AiChatMessage(
    [property: JsonPropertyName("role")] string Role,
    [property: JsonPropertyName("content")] string Content);
