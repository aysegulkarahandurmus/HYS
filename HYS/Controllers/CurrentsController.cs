using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;

namespace HYS.Controllers;

[ApiController]
[Route("api/currents")]
public sealed class CurrentsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IEnumerable<CurrentAccountDto>>> GetAll(CancellationToken cancellationToken)
    {
        var currents = await QueryCurrents()
            .OrderBy(current => current.Code)
            .ToListAsync(cancellationToken);
        return Ok(currents.Select(ToDto));
    }

    [HttpGet("lookups")]
    public async Task<ActionResult<IEnumerable<CurrentLookupDto>>> GetLookups(CancellationToken cancellationToken) =>
        Ok(await db.CurrentAccounts
            .AsNoTracking()
            .Where(current => current.IsActive)
            .OrderBy(current => current.Code)
            .Select(current => new CurrentLookupDto(current.Id, current.Code, current.Name))
            .ToListAsync(cancellationToken));

    [HttpPost]
    public async Task<ActionResult<CurrentAccountDto>> Create(
        [FromBody] SaveCurrentAccountRequest request,
        CancellationToken cancellationToken)
    {
        var error = await ValidateAsync(request, null, cancellationToken);
        if (error is not null) return BadRequest(error);

        var current = new CurrentAccount();
        Apply(current, request);
        current.CreatedAtUtc = DateTime.UtcNow;
        db.CurrentAccounts.Add(current);
        await db.SaveChangesAsync(cancellationToken);

        var saved = await QueryCurrents().SingleAsync(item => item.Id == current.Id, cancellationToken);
        return CreatedAtAction(nameof(GetAll), new { id = current.Id }, ToDto(saved));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<CurrentAccountDto>> Update(
        int id,
        [FromBody] SaveCurrentAccountRequest request,
        CancellationToken cancellationToken)
    {
        var current = await db.CurrentAccounts.FindAsync([id], cancellationToken);
        if (current is null) return NotFound("Cari kaydı bulunamadı.");

        var error = await ValidateAsync(request, id, cancellationToken);
        if (error is not null) return BadRequest(error);

        Apply(current, request);
        await db.SaveChangesAsync(cancellationToken);

        var saved = await QueryCurrents().SingleAsync(item => item.Id == id, cancellationToken);
        return Ok(ToDto(saved));
    }

    private IQueryable<CurrentAccount> QueryCurrents() =>
        db.CurrentAccounts
            .AsNoTracking()
            .Include(current => current.Type)
            .Include(current => current.Category)
            .Include(current => current.PaymentMethod)
            .Include(current => current.PaymentTerm);

    private async Task<string?> ValidateAsync(
        SaveCurrentAccountRequest request,
        int? excludedId,
        CancellationToken cancellationToken)
    {
        var code = request.Code?.Trim();
        var name = request.Name?.Trim();
        if (string.IsNullOrWhiteSpace(code)) return "Cari kodu zorunludur.";
        if (code.Length > 40) return "Cari kodu en fazla 40 karakter olabilir.";
        if (string.IsNullOrWhiteSpace(name)) return "Cari adı zorunludur.";
        if (name.Length > 150) return "Cari adı en fazla 150 karakter olabilir.";
        if (!string.IsNullOrWhiteSpace(request.Email) &&
            !System.Net.Mail.MailAddress.TryCreate(request.Email.Trim(), out _))
            return "E-posta adresi geçerli değil.";
        if (await db.CurrentAccounts.AnyAsync(
                current => current.Code == code && current.Id != excludedId,
                cancellationToken))
            return "Bu cari kodu zaten kullanılıyor.";

        if (!await IsActiveDefinitionAsync(request.TypeId, "type", cancellationToken))
            return "Seçilen cari tipi bulunamadı veya kullanım dışı.";
        if (!await IsActiveDefinitionAsync(request.CategoryId, "category", cancellationToken))
            return "Seçilen cari kategorisi bulunamadı veya kullanım dışı.";
        if (!await IsActiveDefinitionAsync(request.PaymentMethodId, "payment-method", cancellationToken))
            return "Seçilen ödeme şekli bulunamadı veya kullanım dışı.";
        if (!await IsActiveDefinitionAsync(request.PaymentTermId, "payment-term", cancellationToken))
            return "Seçilen ödeme vadesi bulunamadı veya kullanım dışı.";

        return null;
    }

    private async Task<bool> IsActiveDefinitionAsync(int? id, string kind, CancellationToken cancellationToken) =>
        id is null || await db.CurrentDefinitions.AnyAsync(
            definition => definition.Id == id && definition.Kind == kind && definition.IsActive,
            cancellationToken);

    private static void Apply(CurrentAccount current, SaveCurrentAccountRequest request)
    {
        current.Code = request.Code!.Trim();
        current.Name = request.Name!.Trim();
        current.TypeId = request.TypeId;
        current.CategoryId = request.CategoryId;
        current.PaymentMethodId = request.PaymentMethodId;
        current.PaymentTermId = request.PaymentTermId;
        current.TaxNumber = Clean(request.TaxNumber);
        current.TaxOffice = Clean(request.TaxOffice);
        current.Phone1 = Clean(request.Phone1);
        current.Phone2 = Clean(request.Phone2);
        current.FaxNumber = Clean(request.FaxNumber);
        current.Email = Clean(request.Email);
        current.Address = Clean(request.Address);
        current.Country = Clean(request.Country);
        current.City = Clean(request.City);
        current.District = Clean(request.District);
        current.ResponsibleName = Clean(request.ResponsibleName);
        current.Section = Clean(request.Section);
        current.IsActive = request.IsActive;
    }

    private static CurrentAccountDto ToDto(CurrentAccount current) =>
        new(
            current.Id,
            current.Code,
            current.Name,
            current.TypeId,
            ToDefinitionDto(current.Type),
            current.CategoryId,
            ToDefinitionDto(current.Category),
            current.PaymentMethodId,
            ToDefinitionDto(current.PaymentMethod),
            current.PaymentTermId,
            ToDefinitionDto(current.PaymentTerm),
            current.TaxNumber,
            current.TaxOffice,
            current.Phone1,
            current.Phone2,
            current.FaxNumber,
            current.Email,
            current.Address,
            current.Country,
            current.City,
            current.District,
            current.ResponsibleName,
            current.Section,
            current.IsActive,
            current.CreatedAtUtc);

    private static CurrentDefinitionDto? ToDefinitionDto(CurrentDefinition? definition) =>
        definition is null ? null : new CurrentDefinitionDto(definition.Id, definition.Kind, definition.Code, definition.Name);

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public sealed record SaveCurrentAccountRequest(
    [property: Required, MaxLength(40)]
    string? Code,
    [property: Required, MaxLength(150)]
    string? Name,
    int? TypeId,
    int? CategoryId,
    int? PaymentMethodId,
    int? PaymentTermId,
    [property: MaxLength(30)]
    string? TaxNumber,
    [property: MaxLength(100)]
    string? TaxOffice,
    [property: MaxLength(40)]
    string? Phone1,
    [property: MaxLength(40)]
    string? Phone2,
    [property: MaxLength(40)]
    string? FaxNumber,
    [property: EmailAddress, MaxLength(254)]
    string? Email,
    [property: MaxLength(500)]
    string? Address,
    [property: MaxLength(100)]
    string? Country,
    [property: MaxLength(100)]
    string? City,
    [property: MaxLength(100)]
    string? District,
    [property: MaxLength(150)]
    string? ResponsibleName,
    [property: MaxLength(100)]
    string? Section,
    bool IsActive);

public sealed record CurrentDefinitionDto(int Id, string Kind, string Code, string Name);
public sealed record CurrentLookupDto(int Id, string Code, string Name);
public sealed record CurrentAccountDto(
    int Id,
    string Code,
    string Name,
    int? TypeId,
    CurrentDefinitionDto? Type,
    int? CategoryId,
    CurrentDefinitionDto? Category,
    int? PaymentMethodId,
    CurrentDefinitionDto? PaymentMethod,
    int? PaymentTermId,
    CurrentDefinitionDto? PaymentTerm,
    string? TaxNumber,
    string? TaxOffice,
    string? Phone1,
    string? Phone2,
    string? FaxNumber,
    string? Email,
    string? Address,
    string? Country,
    string? City,
    string? District,
    string? ResponsibleName,
    string? Section,
    bool IsActive,
    DateTime CreatedAtUtc);
