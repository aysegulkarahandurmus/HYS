using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/asset-custodies")]
public sealed class AssetCustodiesController : ControllerBase
{
    private readonly AppDbContext _db;

    public AssetCustodiesController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IActionResult> GetAll([FromQuery] bool activeOnly = false, CancellationToken cancellationToken = default)
    {
        var query = _db.AssetCustodies.AsNoTracking().Include(record => record.Asset).AsQueryable();
        if (activeOnly) query = query.Where(record => record.ReturnedAt == null);

        var records = await query
            .OrderByDescending(record => record.ReturnedAt == null)
            .ThenByDescending(record => record.AssignedAt)
            .ToListAsync(cancellationToken);
        return Ok(records.Select(ToResponse));
    }

    [HttpPost]
    public async Task<IActionResult> Assign([FromBody] AssignAssetRequest request, CancellationToken cancellationToken)
    {
        if (request.AssetId <= 0) return BadRequest("Demirbaş seçin.");
        if (string.IsNullOrWhiteSpace(request.RecipientName)) return BadRequest("Teslim alan kişi adı zorunludur.");
        if (request.RecipientName.Trim().Length > 150) return BadRequest("Kişi adı en fazla 150 karakter olabilir.");
        if (request.Department?.Trim() is { Length: > 120 }) return BadRequest("Birim en fazla 120 karakter olabilir.");

        var asset = await _db.FixedAssets.FirstOrDefaultAsync(item => item.Id == request.AssetId, cancellationToken);
        if (asset is null) return NotFound("Demirbaş bulunamadı.");
        if (!asset.IsActive) return BadRequest("Pasif demirbaşa zimmet verilemez.");
        if (await _db.AssetCustodies.AnyAsync(record => record.AssetId == asset.Id && record.ReturnedAt == null, cancellationToken))
            return Conflict("Bu demirbaş hâlihazırda zimmetli.");

        var record = new AssetCustody
        {
            AssetId = asset.Id,
            RecipientName = request.RecipientName.Trim(),
            Department = Clean(request.Department),
            AssignmentNote = Clean(request.AssignmentNote),
            AssignedAt = DateTime.UtcNow,
        };
        _db.AssetCustodies.Add(record);
        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            return Conflict("Bu demirbaş için başka bir zimmet kaydı aynı anda oluşturulmuş. Listeyi yenileyin.");
        }

        await _db.Entry(record).Reference(item => item.Asset).LoadAsync(cancellationToken);
        return StatusCode(StatusCodes.Status201Created, ToResponse(record));
    }

    [HttpPost("{id:int}/return")]
    public async Task<IActionResult> Return(int id, [FromBody] ReturnAssetRequest request, CancellationToken cancellationToken)
    {
        if (request.ReturnNote?.Trim() is { Length: > 2000 }) return BadRequest("İade notu en fazla 2000 karakter olabilir.");
        var record = await _db.AssetCustodies.Include(item => item.Asset).FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (record is null) return NotFound("Zimmet kaydı bulunamadı.");
        if (record.ReturnedAt.HasValue) return Conflict("Bu demirbaş için iade daha önce kaydedilmiş.");

        record.ReturnedAt = DateTime.UtcNow;
        record.ReturnNote = Clean(request.ReturnNote);
        await _db.SaveChangesAsync(cancellationToken);
        return Ok(ToResponse(record));
    }

    private static object ToResponse(AssetCustody record) => new
    {
        record.Id,
        record.AssetId,
        AssetCode = record.Asset.Code,
        AssetName = record.Asset.Name,
        record.RecipientName,
        record.Department,
        record.AssignedAt,
        record.ReturnedAt,
        record.AssignmentNote,
        record.ReturnNote,
    };

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
