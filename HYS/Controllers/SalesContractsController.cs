using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/sales-contracts")]
public sealed class SalesContractsController : ControllerBase
{
    private readonly AppDbContext _db;

    public SalesContractsController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IActionResult> GetAll(CancellationToken cancellationToken)
    {
        var contracts = await _db.SalesContracts.Include(contract => contract.UnitPrices)
            .OrderByDescending(contract => contract.StartDate)
            .ToListAsync(cancellationToken);
        return Ok(contracts.Select(ToResponse));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveSalesContractRequest request, CancellationToken cancellationToken)
    {
        var error = await ValidateAsync(request, null, cancellationToken);
        if (error is not null) return BadRequest(error);
        var contract = new SalesContract { CreatedAt = DateTime.UtcNow };
        Apply(contract, request);
        _db.SalesContracts.Add(contract);
        await _db.SaveChangesAsync(cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ToResponse(contract));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] SaveSalesContractRequest request, CancellationToken cancellationToken)
    {
        var contract = await _db.SalesContracts.Include(item => item.UnitPrices).FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (contract is null) return NotFound("Sözleşme bulunamadı.");
        var error = await ValidateAsync(request, id, cancellationToken);
        if (error is not null) return BadRequest(error);

        _db.ContractUnitPrices.RemoveRange(contract.UnitPrices);
        contract.UnitPrices.Clear();
        Apply(contract, request);
        await _db.SaveChangesAsync(cancellationToken);
        return Ok(ToResponse(contract));
    }

    private async Task<string?> ValidateAsync(SaveSalesContractRequest request, int? excludedId, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Number) || request.Number.Trim().Length > 40) return "Sözleşme numarası zorunludur (en fazla 40 karakter).";
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 150) return "Sözleşme adı zorunludur (en fazla 150 karakter).";
        if (string.IsNullOrWhiteSpace(request.CustomerName) || request.CustomerName.Trim().Length > 150) return "Müşteri adı zorunludur (en fazla 150 karakter).";
        if (request.EndDate.HasValue && request.EndDate.Value.Date < request.StartDate.Date) return "Bitiş tarihi başlangıç tarihinden önce olamaz.";
        if (string.IsNullOrWhiteSpace(request.CurrencyCode) || request.CurrencyCode.Trim().Length != 3) return "Para birimi üç harfli olmalıdır (TRY, USD, EUR).";
        if (await _db.SalesContracts.AnyAsync(item => item.Number == request.Number.Trim() && item.Id != excludedId, cancellationToken)) return "Bu sözleşme numarası zaten kullanılıyor.";
        if (request.UnitPrices is null || request.UnitPrices.Count == 0) return "Sözleşmeye en az bir birim fiyat ekleyin.";
        if (request.UnitPrices.Any(price => string.IsNullOrWhiteSpace(price.Code) || price.Code.Trim().Length > 40 || string.IsNullOrWhiteSpace(price.Description) || price.Description.Trim().Length > 200 || string.IsNullOrWhiteSpace(price.Unit) || price.Unit.Trim().Length > 30 || price.UnitPrice < 0))
            return "Birim fiyat satırlarının kod, açıklama, birim ve sıfırdan küçük olmayan fiyat içermesi gerekir.";
        if (request.UnitPrices.Select(price => price.Code.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).Count() != request.UnitPrices.Count)
            return "Aynı sözleşmede birim fiyat kodları benzersiz olmalıdır.";
        return null;
    }

    private static void Apply(SalesContract contract, SaveSalesContractRequest request)
    {
        contract.Number = request.Number.Trim();
        contract.Name = request.Name.Trim();
        contract.CustomerName = request.CustomerName.Trim();
        contract.StartDate = request.StartDate.Date;
        contract.EndDate = request.EndDate?.Date;
        contract.CurrencyCode = request.CurrencyCode.Trim().ToUpperInvariant();
        contract.IsActive = request.IsActive;
        contract.UnitPrices = request.UnitPrices.Select(price => new ContractUnitPrice
        {
            Code = price.Code.Trim(),
            Description = price.Description.Trim(),
            Unit = price.Unit.Trim(),
            UnitPrice = decimal.Round(price.UnitPrice, 2),
        }).ToList();
    }

    private static object ToResponse(SalesContract contract) => new
    {
        contract.Id,
        contract.Number,
        contract.Name,
        contract.CustomerName,
        contract.StartDate,
        contract.EndDate,
        contract.CurrencyCode,
        contract.IsActive,
        contract.CreatedAt,
        UnitPrices = contract.UnitPrices.OrderBy(price => price.Code).Select(price => new
        {
            price.Id,
            price.Code,
            price.Description,
            price.Unit,
            price.UnitPrice,
        }),
    };
}
