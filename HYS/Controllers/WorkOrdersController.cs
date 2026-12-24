using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/work-orders")]
public sealed class WorkOrdersController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IEnumerable<WorkOrderDto>>> GetAll(CancellationToken cancellationToken)
    {
        var orders = await db.WorkOrders
            .AsNoTracking()
            .Include(order => order.Asset)
                .ThenInclude(asset => asset!.OwnerCurrent)
            .Include(order => order.Status)
            .Include(order => order.Priority)
            .Include(order => order.Type)
            .Include(order => order.WorkType)
            .Include(order => order.WaitingReason)
            .OrderByDescending(order => order.RequestedAtUtc)
            .ThenByDescending(order => order.Id)
            .ToListAsync(cancellationToken);

        return Ok(orders.Select(ToDto));
    }

    [HttpGet("lookups")]
    public async Task<ActionResult<WorkOrderLookupsDto>> GetLookups(CancellationToken cancellationToken)
    {
        var definitions = await db.WorkOrderDefinitions
            .AsNoTracking()
            .Where(definition => definition.IsActive)
            .OrderBy(definition => definition.Code)
            .Select(definition => new WorkOrderDefinitionDto(definition.Id, definition.Kind, definition.Code, definition.Name))
            .ToListAsync(cancellationToken);
        var assets = await db.FixedAssets
            .AsNoTracking()
            .Include(asset => asset.OwnerCurrent)
            .Where(asset => asset.IsActive && asset.RequiresMaintenance)
            .OrderBy(asset => asset.Code)
            .Select(asset => ToAssetDto(asset))
            .ToListAsync(cancellationToken);

        return Ok(new WorkOrderLookupsDto(definitions, assets));
    }

    [HttpPost]
    public async Task<ActionResult<WorkOrderDto>> Create(
        [FromBody] SaveWorkOrderRequest request,
        CancellationToken cancellationToken)
    {
        var error = await ValidateAsync(request, cancellationToken);
        if (error is not null) return BadRequest(error);

        var order = new WorkOrder();
        ApplyRequest(order, request);
        order.CreatedAtUtc = DateTime.UtcNow;
        order.UpdatedAtUtc = order.CreatedAtUtc;
        db.WorkOrders.Add(order);
        await db.SaveChangesAsync(cancellationToken);

        await LoadReferencesAsync(order, cancellationToken);
        return CreatedAtAction(nameof(GetAll), new { id = order.Id }, ToDto(order));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<WorkOrderDto>> Update(
        int id,
        [FromBody] SaveWorkOrderRequest request,
        CancellationToken cancellationToken)
    {
        var order = await db.WorkOrders.FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (order is null) return NotFound("İş emri bulunamadı.");

        var error = await ValidateAsync(request, cancellationToken);
        if (error is not null) return BadRequest(error);

        ApplyRequest(order, request);
        order.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);

        await LoadReferencesAsync(order, cancellationToken);
        return Ok(ToDto(order));
    }

    private async Task<string?> ValidateAsync(
        SaveWorkOrderRequest request,
        CancellationToken cancellationToken)
    {
        var title = request.Title?.Trim();
        if (string.IsNullOrWhiteSpace(title)) return "İş emri başlığı zorunludur.";
        if (title.Length > 150) return "İş emri başlığı en fazla 150 karakter olabilir.";
        if (request.Description?.Length > 2000) return "Açıklama en fazla 2000 karakter olabilir.";
        if (request.PlannedStartAtUtc is not null && request.PlannedEndAtUtc is not null &&
            request.PlannedEndAtUtc < request.PlannedStartAtUtc)
            return "Planlanan bitiş tarihi başlangıç tarihinden önce olamaz.";

        var status = await db.WorkOrderDefinitions.FirstOrDefaultAsync(
            definition => definition.Id == request.StatusId && definition.Kind == "status" && definition.IsActive,
            cancellationToken);
        if (status is null) return "Etkin bir iş emri durumu seçilmelidir.";

        if (request.AssetId is not null &&
            !await db.FixedAssets.AnyAsync(
                asset => asset.Id == request.AssetId && asset.IsActive && asset.RequiresMaintenance,
                cancellationToken))
            return "Seçilen varlık bulunamadı, kullanım dışı veya bakım gerektirmiyor.";

        if (!await IsActiveDefinitionAsync(request.PriorityId, "priority", cancellationToken))
            return "Seçilen öncelik bulunamadı veya kullanım dışı.";
        if (!await IsActiveDefinitionAsync(request.TypeId, "type", cancellationToken))
            return "Seçilen iş emri türü bulunamadı veya kullanım dışı.";
        if (!await IsActiveDefinitionAsync(request.WorkTypeId, "work-type", cancellationToken))
            return "Seçilen iş tipi bulunamadı veya kullanım dışı.";
        if (!await IsActiveDefinitionAsync(request.WaitingReasonId, "waiting-reason", cancellationToken))
            return "Seçilen bekleme nedeni bulunamadı veya kullanım dışı.";

        return null;
    }

    private async Task<bool> IsActiveDefinitionAsync(int? id, string kind, CancellationToken cancellationToken) =>
        id is null || await db.WorkOrderDefinitions.AnyAsync(
            definition => definition.Id == id && definition.Kind == kind && definition.IsActive,
            cancellationToken);

    private static void ApplyRequest(WorkOrder order, SaveWorkOrderRequest request)
    {
        order.Title = request.Title!.Trim();
        order.Description = Clean(request.Description);
        order.AssetId = request.AssetId;
        order.StatusId = request.StatusId;
        order.PriorityId = request.PriorityId;
        order.TypeId = request.TypeId;
        order.WorkTypeId = request.WorkTypeId;
        order.WaitingReasonId = request.WaitingReasonId;
        order.RequestedAtUtc = DateTime.SpecifyKind(request.RequestedAtUtc.Date, DateTimeKind.Utc);
        order.PlannedStartAtUtc = ToUtcDate(request.PlannedStartAtUtc);
        order.PlannedEndAtUtc = ToUtcDate(request.PlannedEndAtUtc);
    }

    private async Task LoadReferencesAsync(WorkOrder order, CancellationToken cancellationToken)
    {
        await db.Entry(order).Reference(item => item.Asset).LoadAsync(cancellationToken);
        if (order.Asset is not null)
            await db.Entry(order.Asset).Reference(asset => asset.OwnerCurrent).LoadAsync(cancellationToken);
        await db.Entry(order).Reference(item => item.Status).LoadAsync(cancellationToken);
        await db.Entry(order).Reference(item => item.Priority).LoadAsync(cancellationToken);
        await db.Entry(order).Reference(item => item.Type).LoadAsync(cancellationToken);
        await db.Entry(order).Reference(item => item.WorkType).LoadAsync(cancellationToken);
        await db.Entry(order).Reference(item => item.WaitingReason).LoadAsync(cancellationToken);
    }

    private static WorkOrderDto ToDto(WorkOrder order)
    {
        var status = ToDefinitionDto(order.Status)
            ?? throw new InvalidOperationException("İş emri durumu yüklenemedi.");

        return new WorkOrderDto(
            order.Id,
            order.Number,
            order.Title,
            order.Description,
            order.AssetId,
            order.Asset is null ? null : ToAssetDto(order.Asset),
            order.StatusId,
            status,
            order.PriorityId,
            ToDefinitionDto(order.Priority),
            order.TypeId,
            ToDefinitionDto(order.Type),
            order.WorkTypeId,
            ToDefinitionDto(order.WorkType),
            order.WaitingReasonId,
            ToDefinitionDto(order.WaitingReason),
            order.RequestedAtUtc,
            order.PlannedStartAtUtc,
            order.PlannedEndAtUtc,
            order.CreatedAtUtc,
            order.UpdatedAtUtc);
    }

    private static WorkOrderDefinitionDto? ToDefinitionDto(WorkOrderDefinition? definition) =>
        definition is null ? null : new WorkOrderDefinitionDto(definition.Id, definition.Kind, definition.Code, definition.Name);

    private static WorkOrderAssetDto ToAssetDto(FixedAsset asset) =>
        new(
            asset.Id,
            asset.Code,
            asset.Name,
            asset.Category,
            asset.Brand,
            asset.Model,
            asset.SerialNumber,
            asset.PlateNumber,
            asset.OwnerCurrent?.Name ?? asset.OwnerName,
            asset.ChassisNumber,
            asset.EngineNumber,
            asset.Color,
            asset.ResponsibleName,
            asset.ResponsiblePhone);

    private static DateTime? ToUtcDate(DateTime? value) =>
        value is null ? null : DateTime.SpecifyKind(value.Value.Date, DateTimeKind.Utc);

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public sealed record SaveWorkOrderRequest(
    string? Title,
    string? Description,
    int? AssetId,
    int StatusId,
    int? PriorityId,
    int? TypeId,
    int? WorkTypeId,
    int? WaitingReasonId,
    DateTime RequestedAtUtc,
    DateTime? PlannedStartAtUtc,
    DateTime? PlannedEndAtUtc);

public sealed record WorkOrderDefinitionDto(int Id, string Kind, string Code, string Name);
public sealed record WorkOrderAssetDto(
    int Id,
    string Code,
    string Name,
    string Category,
    string? Brand,
    string? Model,
    string? SerialNumber,
    string? PlateNumber,
    string? OwnerName,
    string? ChassisNumber,
    string? EngineNumber,
    string? Color,
    string? ResponsibleName,
    string? ResponsiblePhone);
public sealed record WorkOrderLookupsDto(
    IReadOnlyList<WorkOrderDefinitionDto> Definitions,
    IReadOnlyList<WorkOrderAssetDto> Assets);
public sealed record WorkOrderDto(
    int Id,
    string Number,
    string Title,
    string? Description,
    int? AssetId,
    WorkOrderAssetDto? Asset,
    int StatusId,
    WorkOrderDefinitionDto Status,
    int? PriorityId,
    WorkOrderDefinitionDto? Priority,
    int? TypeId,
    WorkOrderDefinitionDto? Type,
    int? WorkTypeId,
    WorkOrderDefinitionDto? WorkType,
    int? WaitingReasonId,
    WorkOrderDefinitionDto? WaitingReason,
    DateTime RequestedAtUtc,
    DateTime? PlannedStartAtUtc,
    DateTime? PlannedEndAtUtc,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);
