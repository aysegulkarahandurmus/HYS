using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/fixedassets")]
public sealed class FixedAssetsController : ControllerBase
{
    private readonly AppDbContext _db;

    public FixedAssetsController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<ActionResult<IEnumerable<FixedAsset>>> GetAll(CancellationToken cancellationToken) =>
        await _db.FixedAssets.OrderBy(asset => asset.Code).ToListAsync(cancellationToken);

    [HttpPost]
    public async Task<ActionResult<FixedAsset>> Create([FromBody] FixedAsset asset, CancellationToken cancellationToken)
    {
        var error = await ValidateAssetAsync(asset, null, cancellationToken);
        if (error is not null) return BadRequest(error);

        asset.Code = asset.Code.Trim();
        asset.Name = asset.Name.Trim();
        asset.Category = asset.Category.Trim();
        asset.Brand = Clean(asset.Brand);
        asset.Model = Clean(asset.Model);
        asset.SerialNumber = Clean(asset.SerialNumber);
        asset.Description = Clean(asset.Description);
        asset.CreatedAt = DateTime.UtcNow;
        _db.FixedAssets.Add(asset);
        await _db.SaveChangesAsync(cancellationToken);
        return CreatedAtAction(nameof(GetAll), new { id = asset.Id }, asset);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] FixedAsset updated, CancellationToken cancellationToken)
    {
        var asset = await _db.FixedAssets.FindAsync([id], cancellationToken);
        if (asset is null) return NotFound("Demirbaş kaydı bulunamadı.");

        var error = await ValidateAssetAsync(updated, id, cancellationToken);
        if (error is not null) return BadRequest(error);

        asset.Code = updated.Code.Trim();
        asset.Name = updated.Name.Trim();
        asset.Category = updated.Category.Trim();
        asset.Brand = Clean(updated.Brand);
        asset.Model = Clean(updated.Model);
        asset.SerialNumber = Clean(updated.SerialNumber);
        asset.PurchaseDate = updated.PurchaseDate;
        asset.PurchaseCost = updated.PurchaseCost;
        asset.Description = Clean(updated.Description);
        asset.IsActive = updated.IsActive;
        await _db.SaveChangesAsync(cancellationToken);
        return Ok(asset);
    }

    private async Task<string?> ValidateAssetAsync(FixedAsset asset, int? excludedId, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(asset.Code)) return "Demirbaş kodu zorunludur.";
        if (asset.Code.Trim().Length > 40) return "Demirbaş kodu en fazla 40 karakter olabilir.";
        if (string.IsNullOrWhiteSpace(asset.Name)) return "Demirbaş adı zorunludur.";
        if (string.IsNullOrWhiteSpace(asset.Category)) return "Kategori zorunludur.";
        if (asset.PurchaseCost < 0) return "Alış bedeli negatif olamaz.";
        if (await _db.FixedAssets.AnyAsync(item => item.Code == asset.Code.Trim() && item.Id != excludedId, cancellationToken))
            return "Bu demirbaş kodu zaten kullanılıyor.";
        return null;
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
