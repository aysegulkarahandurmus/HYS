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
    public async Task<IActionResult> GetAll(CancellationToken cancellationToken)
    {
        var assets = await _db.FixedAssets
            .Include(asset => asset.OwnerCurrent)
            .OrderBy(asset => asset.Code)
            .ToListAsync(cancellationToken);
        var activeCustodies = await _db.AssetCustodies
            .Where(record => record.ReturnedAt == null)
            .Select(record => new { record.AssetId, record.RecipientName, record.Department, record.AssignedAt })
            .ToListAsync(cancellationToken);
        var custodyByAsset = activeCustodies.ToDictionary(record => record.AssetId);

        return Ok(assets.Select(asset =>
        {
            custodyByAsset.TryGetValue(asset.Id, out var custody);
            return new
            {
                asset.Id,
                asset.Code,
                asset.Name,
                asset.Category,
                asset.Brand,
                asset.Model,
                asset.SerialNumber,
                asset.PlateNumber,
                asset.CurrentId,
                OwnerName = asset.OwnerCurrent?.Name ?? asset.OwnerName,
                asset.ChassisNumber,
                asset.EngineNumber,
                asset.Color,
                asset.ResponsibleName,
                asset.ResponsiblePhone,
                asset.RequiresMaintenance,
                asset.PurchaseDate,
                asset.PurchaseCost,
                asset.Description,
                asset.IsActive,
                asset.CreatedAt,
                CurrentRecipientName = custody?.RecipientName,
                CurrentDepartment = custody?.Department,
                CurrentCustodyAssignedAt = custody?.AssignedAt,
                CustodyStatus = custody is null ? "Boşta" : "Zimmetli",
            };
        }));
    }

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
        CleanAssetDetails(asset);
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
        asset.CurrentId = updated.CurrentId;
        asset.PlateNumber = Clean(updated.PlateNumber);
        asset.OwnerName = Clean(updated.OwnerName);
        asset.ChassisNumber = Clean(updated.ChassisNumber);
        asset.EngineNumber = Clean(updated.EngineNumber);
        asset.Color = Clean(updated.Color);
        asset.ResponsibleName = Clean(updated.ResponsibleName);
        asset.ResponsiblePhone = Clean(updated.ResponsiblePhone);
        asset.RequiresMaintenance = updated.RequiresMaintenance;
        asset.PurchaseDate = updated.PurchaseDate;
        asset.PurchaseCost = updated.PurchaseCost;
        asset.Description = Clean(updated.Description);
        asset.IsActive = updated.IsActive;
        await _db.SaveChangesAsync(cancellationToken);
        return Ok(asset);
    }

    private static void CleanAssetDetails(FixedAsset asset)
    {
        asset.PlateNumber = Clean(asset.PlateNumber);
        asset.OwnerName = Clean(asset.OwnerName);
        asset.ChassisNumber = Clean(asset.ChassisNumber);
        asset.EngineNumber = Clean(asset.EngineNumber);
        asset.Color = Clean(asset.Color);
        asset.ResponsibleName = Clean(asset.ResponsibleName);
        asset.ResponsiblePhone = Clean(asset.ResponsiblePhone);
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
        if (asset.CurrentId is not null &&
            !await _db.CurrentAccounts.AnyAsync(
                current => current.Id == asset.CurrentId && current.IsActive,
                cancellationToken) &&
            (excludedId is null ||
             !await _db.FixedAssets.AnyAsync(
                 existing => existing.Id == excludedId && existing.CurrentId == asset.CurrentId,
                 cancellationToken)))
            return "Seçilen cari bulunamadı veya kullanım dışı.";
        return null;
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
