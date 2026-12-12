using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/progress-billings")]
public sealed class ProgressBillingsController : ControllerBase
{
    private const string Draft = "Draft";
    private const string Approved = "Approved";
    private readonly AppDbContext _db;

    public ProgressBillingsController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IActionResult> GetAll(CancellationToken cancellationToken)
    {
        var documents = await _db.ProgressBillings
            .Include(document => document.Contract)
            .Include(document => document.Lines)
            .OrderByDescending(document => document.DocumentDate)
            .ToListAsync(cancellationToken);
        return Ok(documents.Select(ToResponse));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveProgressBillingRequest request, CancellationToken cancellationToken)
    {
        var (contract, lines, error) = await ValidateAndBuildLinesAsync(request, cancellationToken);
        if (error is not null) return BadRequest(error);
        if (string.IsNullOrWhiteSpace(request.DocumentNo) || request.DocumentNo.Trim().Length > 40) return BadRequest("Hakediş numarası zorunludur (en fazla 40 karakter)." );
        if (await _db.ProgressBillings.AnyAsync(document => document.DocumentNo == request.DocumentNo.Trim(), cancellationToken)) return BadRequest("Bu hakediş numarası zaten kullanılıyor.");

        var document = new ProgressBilling
        {
            DocumentNo = request.DocumentNo.Trim(),
            ContractId = contract!.Id,
            DocumentDate = request.DocumentDate.Date,
            PeriodStart = request.PeriodStart.Date,
            PeriodEnd = request.PeriodEnd.Date,
            Note = Clean(request.Note),
            Status = Draft,
            CreatedAt = DateTime.UtcNow,
            Lines = lines!,
            TotalAmount = lines!.Sum(line => line.LineAmount),
        };
        _db.ProgressBillings.Add(document);
        await _db.SaveChangesAsync(cancellationToken);
        document.Contract = contract;
        return StatusCode(StatusCodes.Status201Created, ToResponse(document));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateDraft(int id, [FromBody] SaveProgressBillingRequest request, CancellationToken cancellationToken)
    {
        var document = await _db.ProgressBillings.Include(item => item.Lines).FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (document is null) return NotFound("Hakediş bulunamadı.");
        if (document.Status != Draft) return Conflict("Onaylanmış hakediş değiştirilemez.");

        var (contract, lines, error) = await ValidateAndBuildLinesAsync(request, cancellationToken);
        if (error is not null) return BadRequest(error);
        if (string.IsNullOrWhiteSpace(request.DocumentNo) || request.DocumentNo.Trim().Length > 40) return BadRequest("Hakediş numarası zorunludur (en fazla 40 karakter).");
        if (await _db.ProgressBillings.AnyAsync(item => item.DocumentNo == request.DocumentNo.Trim() && item.Id != id, cancellationToken)) return BadRequest("Bu hakediş numarası zaten kullanılıyor.");

        _db.ProgressBillingLines.RemoveRange(document.Lines);
        document.DocumentNo = request.DocumentNo.Trim();
        document.ContractId = contract!.Id;
        document.DocumentDate = request.DocumentDate.Date;
        document.PeriodStart = request.PeriodStart.Date;
        document.PeriodEnd = request.PeriodEnd.Date;
        document.Note = Clean(request.Note);
        document.Lines = lines!;
        document.TotalAmount = lines!.Sum(line => line.LineAmount);
        await _db.SaveChangesAsync(cancellationToken);
        document.Contract = contract;
        return Ok(ToResponse(document));
    }

    [HttpPost("{id:int}/approve")]
    public async Task<IActionResult> Approve(int id, CancellationToken cancellationToken)
    {
        var document = await _db.ProgressBillings.Include(item => item.Contract).Include(item => item.Lines).FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (document is null) return NotFound("Hakediş bulunamadı.");
        if (document.Status != Draft) return Conflict("Yalnızca taslak hakediş onaylanabilir.");
        document.Status = Approved;
        document.ApprovedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return Ok(ToResponse(document));
    }

    private async Task<(SalesContract? Contract, List<ProgressBillingLine>? Lines, string? Error)> ValidateAndBuildLinesAsync(SaveProgressBillingRequest request, CancellationToken cancellationToken)
    {
        if (request.ContractId <= 0) return (null, null, "Sözleşme seçin.");
        if (request.PeriodStart.Date > request.PeriodEnd.Date) return (null, null, "Hakediş dönemi başlangıç tarihi bitiş tarihinden sonra olamaz.");
        if (request.DocumentDate.Date < request.PeriodStart.Date || request.DocumentDate.Date > request.PeriodEnd.Date) return (null, null, "Belge tarihi hakediş dönemi içinde olmalıdır.");
        if (request.Note?.Trim() is { Length: > 2000 }) return (null, null, "Not en fazla 2000 karakter olabilir.");
        if (request.Lines is null || request.Lines.Count == 0) return (null, null, "Hakedişe en az bir iş kalemi ekleyin.");
        if (request.Lines.Any(line => line.UnitPriceId <= 0 || line.Quantity <= 0)) return (null, null, "Kalemlerde birim fiyat ve sıfırdan büyük miktar seçin.");
        if (request.Lines.Select(line => line.UnitPriceId).Distinct().Count() != request.Lines.Count) return (null, null, "Aynı birim fiyatı bir belgede tek satırda girin.");

        var contract = await _db.SalesContracts.Include(item => item.UnitPrices).FirstOrDefaultAsync(item => item.Id == request.ContractId, cancellationToken);
        if (contract is null) return (null, null, "Sözleşme bulunamadı.");
        if (!contract.IsActive) return (null, null, "Pasif sözleşmeye hakediş oluşturulamaz.");
        if (request.PeriodStart.Date < contract.StartDate.Date || contract.EndDate.HasValue && request.PeriodEnd.Date > contract.EndDate.Value.Date)
            return (null, null, "Hakediş dönemi sözleşmenin geçerlilik tarihleri dışında.");

        var priceById = contract.UnitPrices.ToDictionary(price => price.Id);
        if (request.Lines.Any(line => !priceById.ContainsKey(line.UnitPriceId))) return (null, null, "Seçilen birim fiyat bu sözleşmeye ait değil.");

        var lines = request.Lines.Select(input =>
        {
            var price = priceById[input.UnitPriceId];
            var amount = decimal.Round(input.Quantity * price.UnitPrice, 2, MidpointRounding.AwayFromZero);
            return new ProgressBillingLine
            {
                PriceCode = price.Code,
                Description = price.Description,
                Unit = price.Unit,
                Quantity = decimal.Round(input.Quantity, 4),
                UnitPrice = price.UnitPrice,
                LineAmount = amount,
            };
        }).ToList();
        return (contract, lines, null);
    }

    private static object ToResponse(ProgressBilling document) => new
    {
        document.Id,
        document.DocumentNo,
        document.ContractId,
        ContractNumber = document.Contract.Number,
        ContractName = document.Contract.Name,
        CustomerName = document.Contract.CustomerName,
        CurrencyCode = document.Contract.CurrencyCode,
        document.DocumentDate,
        document.PeriodStart,
        document.PeriodEnd,
        document.Status,
        document.TotalAmount,
        document.Note,
        document.CreatedAt,
        document.ApprovedAt,
        Lines = document.Lines.Select(line => new { line.Id, line.PriceCode, line.Description, line.Unit, line.Quantity, line.UnitPrice, line.LineAmount }),
    };

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
