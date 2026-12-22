using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/work-order-definitions")]
public sealed class WorkOrderDefinitionsController(AppDbContext db) : ControllerBase
{
    private static readonly HashSet<string> SupportedKinds = new(StringComparer.Ordinal)
    {
        "status",
        "priority",
        "type",
        "work-type",
        "waiting-reason",
    };

    [HttpGet("{kind}")]
    public async Task<ActionResult<IEnumerable<WorkOrderDefinition>>> GetAll(string kind, CancellationToken cancellationToken)
    {
        if (!TryNormalizeKind(kind, out var normalizedKind))
            return BadRequest("Geçersiz iş emri tanım türü.");

        return await db.WorkOrderDefinitions
            .Where(definition => definition.Kind == normalizedKind)
            .OrderBy(definition => definition.Code)
            .ToListAsync(cancellationToken);
    }

    [HttpPost("{kind}")]
    public async Task<ActionResult<WorkOrderDefinition>> Create(
        string kind,
        [FromBody] SaveWorkOrderDefinitionRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryNormalizeKind(kind, out var normalizedKind))
            return BadRequest("Geçersiz iş emri tanım türü.");

        var (code, name, error) = Validate(request);
        if (error is not null) return BadRequest(error);
        if (await db.WorkOrderDefinitions.AnyAsync(
                definition => definition.Kind == normalizedKind && definition.Code == code,
                cancellationToken))
            return Conflict("Bu tanım kodu bu listede zaten kullanılıyor.");

        var definition = new WorkOrderDefinition
        {
            Kind = normalizedKind,
            Code = code!,
            Name = name!,
            IsActive = request.IsActive,
            CreatedAtUtc = DateTime.UtcNow,
        };
        db.WorkOrderDefinitions.Add(definition);
        await db.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(nameof(GetAll), new { kind = normalizedKind }, definition);
    }

    [HttpPut("{kind}/{id:int}")]
    public async Task<IActionResult> Update(
        string kind,
        int id,
        [FromBody] SaveWorkOrderDefinitionRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryNormalizeKind(kind, out var normalizedKind))
            return BadRequest("Geçersiz iş emri tanım türü.");

        var definition = await db.WorkOrderDefinitions.FirstOrDefaultAsync(
            item => item.Id == id && item.Kind == normalizedKind,
            cancellationToken);
        if (definition is null) return NotFound("İş emri tanımı bulunamadı.");

        var (code, name, error) = Validate(request);
        if (error is not null) return BadRequest(error);
        if (await db.WorkOrderDefinitions.AnyAsync(
                item => item.Kind == normalizedKind && item.Code == code && item.Id != id,
                cancellationToken))
            return Conflict("Bu tanım kodu bu listede zaten kullanılıyor.");

        definition.Code = code!;
        definition.Name = name!;
        definition.IsActive = request.IsActive;
        await db.SaveChangesAsync(cancellationToken);

        return Ok(definition);
    }

    private static bool TryNormalizeKind(string kind, out string normalizedKind)
    {
        normalizedKind = kind.Trim().ToLowerInvariant();
        return SupportedKinds.Contains(normalizedKind);
    }

    private static (string? Code, string? Name, string? Error) Validate(SaveWorkOrderDefinitionRequest request)
    {
        var code = request.Code?.Trim();
        var name = request.Name?.Trim();
        if (string.IsNullOrWhiteSpace(code)) return (null, null, "Kod zorunludur.");
        if (code.Length > 40) return (null, null, "Kod en fazla 40 karakter olabilir.");
        if (string.IsNullOrWhiteSpace(name)) return (null, null, "Tanım adı zorunludur.");
        if (name.Length > 150) return (null, null, "Tanım adı en fazla 150 karakter olabilir.");
        return (code, name, null);
    }
}

public sealed record SaveWorkOrderDefinitionRequest(string? Code, string? Name, bool IsActive);
