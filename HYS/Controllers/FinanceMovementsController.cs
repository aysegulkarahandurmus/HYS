using HYS.Data;
using HYS.Models;
using HYS.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;
using System.Globalization;

namespace HYS.Controllers;

[ApiController]
[Route("api/finance-movements")]
public sealed class FinanceMovementsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IEnumerable<FinanceMovementDto>>> GetAll(CancellationToken cancellationToken)
    {
        if (!User.HasClaim("permission", "currents.read"))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Cari bilgileri için currents.read izni gerekir.", requiredPermission = "currents.read" });
        var movements = await QueryMovements()
            .OrderByDescending(movement => movement.MovementDate)
            .ThenByDescending(movement => movement.Id)
            .ToListAsync(cancellationToken);
        var canReadInventory = User.HasClaim("permission", "stock-movements.read");
        return Ok(movements.Select(movement => ToDto(movement, canReadInventory)));
    }

    [HttpGet("lookups")]
    public async Task<ActionResult<FinanceMovementLookupsDto>> GetLookups(CancellationToken cancellationToken)
    {
        if (!User.HasClaim("permission", "currents.read"))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Cari listesi için currents.read izni gerekir.", requiredPermission = "currents.read" });

        var definitions = await db.FinanceDefinitions
            .AsNoTracking()
            .Where(definition => definition.IsActive)
            .OrderBy(definition => definition.Kind)
            .ThenBy(definition => definition.Code)
            .ToListAsync(cancellationToken);
        var currents = await db.CurrentAccounts
            .AsNoTracking()
            .Where(current => current.IsActive)
            .OrderBy(current => current.Code)
            .Select(current => new CurrentLookupDto(current.Id, current.Code, current.Name))
            .ToListAsync(cancellationToken);
        var latestRates = await GetRatesAsync(DateTime.UtcNow.Date, cancellationToken);
        var canReadInventory = User.HasClaim("permission", "stock-movements.read");
        var canCreateInventory = User.HasClaim("permission", "stock-movements.create");
        var items = canReadInventory
            ? await db.Items.AsNoTracking().Where(item => item.IsActive).OrderBy(item => item.Code)
                .Select(item => new FinanceItemLookupDto(item.Id, item.Code, item.Name, item.Unit)).ToListAsync(cancellationToken)
            : [];
        var warehouses = canReadInventory
            ? await db.Warehouses.AsNoTracking().Where(warehouse => warehouse.IsActive).OrderBy(warehouse => warehouse.Code)
                .Select(warehouse => new FinanceWarehouseLookupDto(warehouse.Id, warehouse.Code, warehouse.Name)).ToListAsync(cancellationToken)
            : [];

        return Ok(new FinanceMovementLookupsDto(
            currents,
            definitions.Select(ToDefinitionDto).ToArray(),
            latestRates.Values
                .OrderBy(rate => rate.CurrencyCode, StringComparer.Ordinal)
                .Select(ToRateDto)
                .ToArray(),
            items,
            warehouses,
            canReadInventory,
            canCreateInventory));
    }

    [HttpGet("balances/{currentAccountId:int}")]
    public async Task<ActionResult<FinanceBalanceSummary>> GetCurrentBalance(
        int currentAccountId,
        [FromQuery] int? excludeMovementId,
        [FromQuery] DateTime? asOfDate,
        CancellationToken cancellationToken)
    {
        if (!User.HasClaim("permission", "currents.read"))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Cari bakiyesi için currents.read izni gerekir.", requiredPermission = "currents.read" });
        if (!await db.CurrentAccounts.AnyAsync(current => current.Id == currentAccountId, cancellationToken))
            return NotFound("Cari kaydı bulunamadı.");

        var date = (asOfDate ?? DateTime.UtcNow).Date;
        var lines = await db.FinanceMovementLines
            .AsNoTracking()
            .Where(line => line.FinanceMovement.CurrentAccountId == currentAccountId &&
                line.FinanceMovement.IsActive &&
                line.FinanceMovement.MovementDate <= date &&
                line.FinanceMovementId != excludeMovementId)
            .ToListAsync(cancellationToken);
        try
        {
            return Ok(FinanceCalculationService.CalculateBalances(
                lines,
                (await GetRatesAsync(date, cancellationToken)).ToDictionary(
                    pair => pair.Key,
                    pair => pair.Value.BuyRate,
                    StringComparer.OrdinalIgnoreCase)));
        }
        catch (InvalidOperationException error)
        {
            return BadRequest(error.Message);
        }
    }

    [HttpPost]
    public async Task<ActionResult<FinanceMovementDto>> Create(
        [FromBody] SaveFinanceMovementRequest request,
        CancellationToken cancellationToken)
    {
        if (!User.HasClaim("permission", "currents.read"))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Cari seçimi için currents.read izni gerekir.", requiredPermission = "currents.read" });
        var error = await ValidateAsync(request, cancellationToken);
        if (error is not null) return BadRequest(error);
        var number = Clean(request.Number) ?? GenerateNumber();
        if (await db.FinanceMovements.AnyAsync(movement => movement.Number == number, cancellationToken))
            return Conflict("Bu finans hareket numarası zaten kullanılıyor.");

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var movement = new FinanceMovement { Number = number };
        ApplyHeader(movement, request);
        db.FinanceMovements.Add(movement);
        await db.SaveChangesAsync(cancellationToken);

        var lineEntities = request.Lines!.Select(ToEntity).ToList();
        var stockError = await ValidateStockEffectsAsync(lineEntities, cancellationToken);
        if (stockError is not null) return BadRequest(stockError);
        movement.Lines.AddRange(lineEntities);
        AddInventoryEffects(movement, lineEntities);
        await db.SaveChangesAsync(cancellationToken);
        await RecalculateBalancesAsync([movement.CurrentAccountId], cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var saved = await QueryMovements().SingleAsync(item => item.Id == movement.Id, cancellationToken);
        return CreatedAtAction(nameof(GetAll), new { id = movement.Id }, ToDto(saved, User.HasClaim("permission", "stock-movements.read")));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<FinanceMovementDto>> Update(
        int id,
        [FromBody] SaveFinanceMovementRequest request,
        CancellationToken cancellationToken)
    {
        if (!User.HasClaim("permission", "currents.read"))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Cari seçimi için currents.read izni gerekir.", requiredPermission = "currents.read" });
        var movement = await db.FinanceMovements.FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (movement is null) return NotFound("Finans hareketi bulunamadı.");
        var oldCurrentAccountId = movement.CurrentAccountId;
        if (await db.FinanceMovementLines.AnyAsync(
                line => line.FinanceMovementId == id &&
                    (line.AffectsInventory || line.StoneInventoryMovementId != null),
                cancellationToken) &&
            (!User.HasClaim("permission", "stock-movements.read") ||
                !User.HasClaim("permission", "stock-movements.create")))
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Stok etkili satırları düzenlemek için stok görüntüleme ve oluşturma izinleri gerekir.", requiredPermission = "stock-movements.read, stock-movements.create" });

        var error = await ValidateAsync(request, cancellationToken);
        if (error is not null) return BadRequest(error);
        var number = Clean(request.Number) ?? movement.Number;
        if (await db.FinanceMovements.AnyAsync(item => item.Number == number && item.Id != id, cancellationToken))
            return Conflict("Bu finans hareket numarası zaten kullanılıyor.");

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var existingLines = await db.FinanceMovementLines
            .Where(line => line.FinanceMovementId == id)
            .ToListAsync(cancellationToken);
        var oldInventoryIds = existingLines
            .SelectMany(line => new[] { line.InventoryMovementId, line.StoneInventoryMovementId })
            .Where(inventoryId => inventoryId.HasValue)
            .Select(inventoryId => inventoryId!.Value)
            .Distinct()
            .ToArray();
        var oldInventoryMovements = await db.ItemMovements
            .Where(itemMovement => oldInventoryIds.Contains(itemMovement.Id))
            .ToListAsync(cancellationToken);
        db.ItemMovements.RemoveRange(oldInventoryMovements);
        db.FinanceMovementLines.RemoveRange(existingLines);
        await db.SaveChangesAsync(cancellationToken);
        movement.Lines.Clear();

        movement.Number = number;
        ApplyHeader(movement, request);
        movement.UpdatedAtUtc = DateTime.UtcNow;
        var lineEntities = request.Lines!.Select(ToEntity).ToList();
        var stockError = await ValidateStockEffectsAsync(lineEntities, cancellationToken);
        if (stockError is not null) return BadRequest(stockError);
        movement.Lines.AddRange(lineEntities);
        AddInventoryEffects(movement, lineEntities);
        await db.SaveChangesAsync(cancellationToken);
        await RecalculateBalancesAsync([oldCurrentAccountId, movement.CurrentAccountId], cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var saved = await QueryMovements().SingleAsync(item => item.Id == id, cancellationToken);
        return Ok(ToDto(saved, User.HasClaim("permission", "stock-movements.read")));
    }

    private IQueryable<FinanceMovement> QueryMovements() =>
        db.FinanceMovements
            .AsNoTracking()
            .Include(movement => movement.CurrentAccount)
            .Include(movement => movement.CashDefinition)
            .Include(movement => movement.StatusDefinition)
            .Include(movement => movement.DocumentTypeDefinition)
            .Include(movement => movement.Lines)
                .ThenInclude(line => line.MovementTypeDefinition)
            .Include(movement => movement.Lines)
                .ThenInclude(line => line.Item)
            .Include(movement => movement.Lines)
                .ThenInclude(line => line.StoneItem)
            .Include(movement => movement.Lines)
                .ThenInclude(line => line.Warehouse);

    private async Task<string?> ValidateAsync(
        SaveFinanceMovementRequest request,
        CancellationToken cancellationToken)
    {
        if (request.CurrentAccountId <= 0 ||
            !await db.CurrentAccounts.AnyAsync(current => current.Id == request.CurrentAccountId && current.IsActive, cancellationToken))
            return "Etkin bir cari seçilmelidir.";
        if (!await db.FinanceDefinitions.AnyAsync(
                definition => definition.Id == request.CashDefinitionId &&
                    definition.Kind == FinanceDefinitionKinds.Cash && definition.IsActive,
                cancellationToken))
            return "Etkin bir kasa seçilmelidir.";
        if (request.StatusDefinitionId is not null &&
            !await db.FinanceDefinitions.AnyAsync(
                definition => definition.Id == request.StatusDefinitionId &&
                    definition.Kind == FinanceDefinitionKinds.Status && definition.IsActive,
                cancellationToken))
            return "Seçilen finans durumu bulunamadı veya kullanım dışı.";
        if (request.DocumentTypeDefinitionId is not null &&
            !await db.FinanceDefinitions.AnyAsync(
                definition => definition.Id == request.DocumentTypeDefinitionId &&
                    definition.Kind == FinanceDefinitionKinds.DocumentType && definition.IsActive,
                cancellationToken))
            return "Seçilen belge türü bulunamadı veya kullanım dışı.";
        if (request.MovementDate == default) return "İşlem tarihi zorunludur.";
        if (!TimeOnly.TryParseExact(request.MovementTime, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
            return "İşlem saati HH:mm biçiminde olmalıdır.";
        if (request.Description?.Length > 2000) return "Açıklama en fazla 2000 karakter olabilir.";
        if (request.DeliveredTo?.Length > 150) return "Teslim alan en fazla 150 karakter olabilir.";
        if (request.StoneWeight < 0) return "Taş ağırlığı negatif olamaz.";
        if (request.Lines is null) return "Hareket satırları zorunludur.";

        var allowedCurrencies = await db.FinanceDefinitions
            .Where(definition => definition.Kind == FinanceDefinitionKinds.Currency && definition.IsActive)
            .Select(definition => definition.Code)
            .ToListAsync(cancellationToken);
        var activeItems = await db.Items.Where(item => item.IsActive).Select(item => item.Id).ToListAsync(cancellationToken);
        var activeWarehouses = await db.Warehouses.Where(warehouse => warehouse.IsActive).Select(warehouse => warehouse.Id).ToListAsync(cancellationToken);
        var activeMovementTypes = await db.FinanceDefinitions
            .Where(definition => definition.Kind == FinanceDefinitionKinds.MovementType && definition.IsActive)
            .Select(definition => definition.Id)
            .ToListAsync(cancellationToken);
        var requiredCurrencyCodes = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "USD", "ALTIN" };

        for (var index = 0; index < request.Lines.Count; index++)
        {
            var line = request.Lines[index];
            var currencyCode = line.CurrencyCode?.Trim().ToUpperInvariant();
            if (string.IsNullOrWhiteSpace(currencyCode) || !allowedCurrencies.Contains(currencyCode, StringComparer.OrdinalIgnoreCase))
                return $"Satır {index + 1}: etkin bir para birimi seçilmelidir.";
            requiredCurrencyCodes.Add(FinanceCalculationService.NormalizeCurrencyCode(currencyCode));
            if (!line.IsCalculated &&
                (line.Debit < 0 || line.Credit < 0 || (line.Debit > 0 && line.Credit > 0)))
                return $"Satır {index + 1}: borç ve alacak aynı anda girilemez ve negatif olamaz.";
            if (line.Quantity < 0 || line.UnitPrice < 0 || line.Milyem < 0 || line.StoneWeight < 0)
                return $"Satır {index + 1}: miktar, fiyat, milyem ve taş ağırlığı negatif olamaz.";
            if (line.LineKind is not ("financial" or "stock" or "labor" or "stone-issue"))
                return $"Satır {index + 1}: geçersiz satır türü.";
            if (line.Description?.Length > 500) return $"Satır {index + 1}: açıklama en fazla 500 karakter olabilir.";
            if (line.ProjectCode?.Length > 100) return $"Satır {index + 1}: proje kodu en fazla 100 karakter olabilir.";
            if (line.Unit?.Length > 30) return $"Satır {index + 1}: birim en fazla 30 karakter olabilir.";

            if (line.IsCalculated)
            {
                if (line.LineKind == "financial" || line.Quantity <= 0 || line.UnitPrice <= 0)
                    return $"Satır {index + 1}: otomatik hesap için miktar ve birim fiyat girilmelidir.";
                try
                {
                    var amount = FinanceCalculationService.CalculateLineAmount(
                        line.LineKind,
                        line.IsCredit,
                        line.Quantity,
                        line.UnitPrice,
                        line.Milyem,
                        line.StoneWeight,
                        line.StoneItemId is not null);
                    if (amount <= 0) return $"Satır {index + 1}: hesaplanan tutar sıfırdan büyük olmalıdır.";
                }
                catch (ArgumentException error)
                {
                    return $"Satır {index + 1}: {error.Message}";
                }
            }

            if (!line.IsCalculated && line.Debit == 0 && line.Credit == 0)
                return $"Satır {index + 1}: borç veya alacak tutarı girilmelidir.";
            if (line.MovementTypeDefinitionId is not null && !activeMovementTypes.Contains(line.MovementTypeDefinitionId.Value))
                return $"Satır {index + 1}: etkin bir hareket türü seçilmelidir.";
            if (line.ItemId is not null && !activeItems.Contains(line.ItemId.Value))
                return $"Satır {index + 1}: malzeme veya işçilik kartı bulunamadı ya da kullanım dışı.";
            if (line.AffectsInventory)
            {
                if (!User.HasClaim("permission", "stock-movements.create"))
                    return "Stok hareketi oluşturmak için stock-movements.create izni gerekir.";
                if (line.ItemId is null || !activeItems.Contains(line.ItemId.Value))
                    return $"Satır {index + 1}: stok hareketi için etkin bir malzeme seçilmelidir.";
                if (line.WarehouseId is null || !activeWarehouses.Contains(line.WarehouseId.Value))
                    return $"Satır {index + 1}: stok hareketi için etkin bir depo seçilmelidir.";
                if (line.InventoryDirection is null)
                    return $"Satır {index + 1}: stok giriş veya çıkış yönü seçilmelidir.";
                if (line.Quantity <= 0)
                    return $"Satır {index + 1}: stok hareketi miktarı sıfırdan büyük olmalıdır.";
            }
            if (line.StoneItemId is not null)
            {
                if (!line.AffectsInventory || line.StoneWeight <= 0 || !activeItems.Contains(line.StoneItemId.Value))
                    return $"Satır {index + 1}: taş stok kartı için etkin bir malzeme ve pozitif taş ağırlığı gerekir.";
            }
            if (!line.AffectsInventory && (line.StoneItemId is not null || line.WarehouseId is not null))
                return $"Satır {index + 1}: stok alanları yalnızca stok etkili satırlarda kullanılabilir.";
            if (!line.AffectsInventory && line.InventoryDirection is not null)
                return $"Satır {index + 1}: stok yönü yalnızca stok etkili satırlarda seçilebilir.";
        }

        var rates = await GetRatesAsync(request.MovementDate, cancellationToken);
        foreach (var currencyCode in requiredCurrencyCodes)
        {
            if (currencyCode == "TRY") continue;
            if (!rates.ContainsKey(currencyCode))
                return $"{currencyCode} için işlem tarihinde veya öncesinde alış kuru bulunamadı.";
        }

        return null;
    }

    private async Task<string?> ValidateStockEffectsAsync(
        IReadOnlyList<FinanceMovementLine> lines,
        CancellationToken cancellationToken)
    {
        var effects = new List<(int WarehouseId, int ItemId, ItemMovementType Direction, decimal Quantity, string Label)>();
        foreach (var line in lines)
        {
            if (line.AffectsInventory)
            {
                effects.Add((
                    line.WarehouseId!.Value,
                    line.ItemId!.Value,
                    line.InventoryDirection!.Value,
                    line.Quantity,
                    line.Item?.Name ?? $"Malzeme #{line.ItemId}"));
            }
            if (line.StoneItemId is not null && line.StoneWeight > 0)
            {
                effects.Add((
                    line.WarehouseId!.Value,
                    line.StoneItemId.Value,
                    ItemMovementType.Out,
                    line.StoneWeight,
                    line.StoneItem?.Name ?? $"Taş #{line.StoneItemId}"));
            }
        }

        var balances = new Dictionary<(int WarehouseId, int ItemId), decimal>();
        foreach (var effect in effects)
        {
            var key = (effect.WarehouseId, effect.ItemId);
            if (!balances.TryGetValue(key, out var balance))
            {
                var matching = db.ItemMovements.Where(itemMovement =>
                    itemMovement.WarehouseId == key.WarehouseId && itemMovement.ItemId == key.ItemId);
                var totalIn = await matching.Where(itemMovement => itemMovement.MovementType == ItemMovementType.In)
                    .SumAsync(itemMovement => (decimal?)itemMovement.Quantity, cancellationToken) ?? 0;
                var totalOut = await matching.Where(itemMovement => itemMovement.MovementType == ItemMovementType.Out)
                    .SumAsync(itemMovement => (decimal?)itemMovement.Quantity, cancellationToken) ?? 0;
                balance = totalIn - totalOut;
            }

            balance += effect.Direction == ItemMovementType.In ? effect.Quantity : -effect.Quantity;
            if (balance < 0)
                return $"{effect.Label}: mevcut stok yetersiz; finans hareketi stok eksiye düşüremez.";
            balances[key] = balance;
        }

        return null;
    }

    private void AddInventoryEffects(FinanceMovement movement, IReadOnlyList<FinanceMovementLine> lines)
    {
        foreach (var line in lines)
        {
            if (line.AffectsInventory)
            {
                var itemMovement = CreateItemMovement(
                    movement,
                    line.WarehouseId!.Value,
                    line.ItemId!.Value,
                    line.InventoryDirection!.Value,
                    line.Quantity,
                    line.UnitPrice,
                    line.Description);
                line.InventoryMovement = itemMovement;
                db.ItemMovements.Add(itemMovement);
            }

            if (line.StoneItemId is not null && line.StoneWeight > 0)
            {
                var stoneMovement = CreateItemMovement(
                    movement,
                    line.WarehouseId!.Value,
                    line.StoneItemId.Value,
                    ItemMovementType.Out,
                    line.StoneWeight,
                    0,
                    "Finans hareketi taş tüketimi");
                line.StoneInventoryMovement = stoneMovement;
                db.ItemMovements.Add(stoneMovement);
            }
        }
    }

    private static ItemMovement CreateItemMovement(
        FinanceMovement movement,
        int warehouseId,
        int itemId,
        ItemMovementType direction,
        decimal quantity,
        decimal unitPrice,
        string? description) =>
        new()
        {
            DocumentNo = $"FIN-{movement.Number}",
            MovementDate = movement.MovementDate,
            MovementType = direction,
            WarehouseId = warehouseId,
            ItemId = itemId,
            Quantity = quantity,
            UnitPrice = unitPrice,
            Description = Clean(description) ?? $"Finans hareketi {movement.Number}",
            SourceType = DataSourceType.Manual,
        };

    private async Task<Dictionary<string, FinanceExchangeRate>> GetRatesAsync(
        DateTime date,
        CancellationToken cancellationToken)
    {
        var rates = await db.FinanceExchangeRates
            .AsNoTracking()
            .Where(rate => rate.RateDate <= date.Date)
            .OrderByDescending(rate => rate.RateDate)
            .ToListAsync(cancellationToken);
        return rates
            .GroupBy(rate => FinanceCalculationService.NormalizeCurrencyCode(rate.CurrencyCode), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.OrdinalIgnoreCase);
    }

    private async Task RecalculateBalancesAsync(
        IEnumerable<int> currentAccountIds,
        CancellationToken cancellationToken)
    {
        foreach (var currentAccountId in currentAccountIds.Distinct())
        {
            var movements = await db.FinanceMovements
                .Include(movement => movement.Lines)
                .Where(movement => movement.CurrentAccountId == currentAccountId)
                .OrderBy(movement => movement.MovementDate)
                .ThenBy(movement => movement.MovementTime)
                .ThenBy(movement => movement.Id)
                .ToListAsync(cancellationToken);
            var accountLines = new List<FinanceMovementLine>();
            DateTime? loadedRateDate = null;
            Dictionary<string, decimal>? rates = null;

            foreach (var movement in movements)
            {
                if (movement.IsActive) accountLines.AddRange(movement.Lines);
                var rateDate = movement.MovementDate.Date;
                if (loadedRateDate != rateDate)
                {
                    rates = (await GetRatesAsync(rateDate, cancellationToken))
                        .ToDictionary(pair => pair.Key, pair => pair.Value.BuyRate, StringComparer.OrdinalIgnoreCase);
                    loadedRateDate = rateDate;
                }

                var balance = FinanceCalculationService.CalculateBalances(accountLines, rates!);
                movement.BalanceUsd = balance.BalanceUsd;
                movement.BalanceHas = balance.BalanceHas;
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private static FinanceMovementLine ToEntity(SaveFinanceMovementLineRequest request)
    {
        var debit = request.Debit;
        var credit = request.Credit;
        if (request.IsCalculated)
        {
            var amount = FinanceCalculationService.CalculateLineAmount(
                request.LineKind,
                request.IsCredit,
                request.Quantity,
                request.UnitPrice,
                request.Milyem,
                request.StoneWeight,
                request.StoneItemId is not null);
            debit = request.IsCredit ? 0 : amount;
            credit = request.IsCredit ? amount : 0;
        }

        return new FinanceMovementLine
        {
            LineKind = request.LineKind.Trim().ToLowerInvariant(),
            MovementTypeDefinitionId = request.MovementTypeDefinitionId,
            ItemId = request.ItemId,
            StoneItemId = request.StoneItemId,
            WarehouseId = request.WarehouseId,
            InventoryDirection = request.InventoryDirection,
            Quantity = request.Quantity,
            Unit = Clean(request.Unit) ?? string.Empty,
            Milyem = request.Milyem,
            UnitPrice = request.UnitPrice,
            StoneWeight = request.StoneWeight,
            CurrencyCode = request.CurrencyCode.Trim().ToUpperInvariant(),
            Debit = debit,
            Credit = credit,
            IsCalculated = request.IsCalculated,
            IsCredit = request.IsCredit,
            ProjectCode = Clean(request.ProjectCode),
            Description = Clean(request.Description),
            IsMatched = request.IsMatched,
            AffectsInventory = request.AffectsInventory,
            SortOrder = request.SortOrder,
        };
    }

    private static void ApplyHeader(FinanceMovement movement, SaveFinanceMovementRequest request)
    {
        movement.MovementDate = DateTime.SpecifyKind(request.MovementDate.Date, DateTimeKind.Utc);
        movement.MovementTime = request.MovementTime.Trim();
        movement.CurrentAccountId = request.CurrentAccountId;
        movement.CashDefinitionId = request.CashDefinitionId;
        movement.StatusDefinitionId = request.StatusDefinitionId;
        movement.DocumentTypeDefinitionId = request.DocumentTypeDefinitionId;
        movement.Description = Clean(request.Description);
        movement.DeliveredTo = Clean(request.DeliveredTo);
        movement.DeliveredAt = request.DeliveredAt is null
            ? null
            : DateTime.SpecifyKind(request.DeliveredAt.Value.Date, DateTimeKind.Utc);
        movement.StoneWeight = request.StoneWeight;
        movement.IsActive = request.IsActive;
    }

    private static FinanceMovementDto ToDto(FinanceMovement movement, bool includeInventory) =>
        new(
            movement.Id,
            movement.Number,
            movement.MovementDate,
            movement.MovementTime,
            movement.CurrentAccountId,
            movement.CurrentAccount.Code,
            movement.CurrentAccount.Name,
            movement.CashDefinitionId,
            movement.CashDefinition.Code,
            movement.CashDefinition.Name,
            movement.StatusDefinitionId,
            movement.StatusDefinition?.Name,
            movement.DocumentTypeDefinitionId,
            movement.DocumentTypeDefinition?.Name,
            movement.Description,
            movement.DeliveredTo,
            movement.DeliveredAt,
            movement.StoneWeight,
            movement.BalanceUsd,
            movement.BalanceHas,
            movement.IsActive,
            movement.Lines
                .OrderBy(line => line.SortOrder)
                .ThenBy(line => line.Id)
                .Select(line => ToDto(line, includeInventory))
                .ToArray());

    private static FinanceMovementLineDto ToDto(FinanceMovementLine line, bool includeInventory)
    {
        var canSeeLineItem = includeInventory || !line.AffectsInventory;
        return new(
            line.Id,
            line.LineKind,
            line.MovementTypeDefinitionId,
            line.MovementTypeDefinition?.Name,
            canSeeLineItem ? line.ItemId : null,
            canSeeLineItem ? line.Item?.Code : null,
            canSeeLineItem ? line.Item?.Name : null,
            includeInventory ? line.StoneItemId : null,
            includeInventory ? line.StoneItem?.Name : null,
            includeInventory ? line.WarehouseId : null,
            includeInventory ? line.Warehouse?.Name : null,
            includeInventory ? line.InventoryDirection : null,
            line.AffectsInventory,
            line.AffectsInventory && !includeInventory,
            line.Quantity,
            line.Unit,
            line.Milyem,
            line.UnitPrice,
            line.StoneWeight,
            line.CurrencyCode,
            line.Debit,
            line.Credit,
            line.IsCalculated,
            line.IsCredit,
            line.ProjectCode,
            line.Description,
            line.IsMatched,
            line.SortOrder);
    }

    private static FinanceDefinitionDto ToDefinitionDto(FinanceDefinition definition) =>
        new(
            definition.Id,
            definition.Kind,
            definition.Code,
            definition.Name,
            definition.CurrencyCode,
            definition.WarehouseId,
            definition.InventoryDirection,
            definition.IsActive);

    private static FinanceRateDto ToRateDto(FinanceExchangeRate rate) =>
        new(rate.CurrencyCode, rate.RateDate, rate.BuyRate, rate.SellRate);

    private static string GenerateNumber() => $"FIN-{DateTime.UtcNow:yyyyMMddHHmmssfff}-{Guid.NewGuid():N}"[..32];

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}

public sealed record FinanceMovementLookupsDto(
    IReadOnlyList<CurrentLookupDto> Currents,
    IReadOnlyList<FinanceDefinitionDto> Definitions,
    IReadOnlyList<FinanceRateDto> Rates,
    IReadOnlyList<FinanceItemLookupDto> Items,
    IReadOnlyList<FinanceWarehouseLookupDto> Warehouses,
    bool CanReadInventory,
    bool CanCreateInventory);

public sealed record FinanceItemLookupDto(int Id, string Code, string Name, string Unit);
public sealed record FinanceWarehouseLookupDto(int Id, string Code, string Name);
public sealed record FinanceRateDto(string CurrencyCode, DateTime RateDate, decimal BuyRate, decimal SellRate);

public sealed record SaveFinanceMovementRequest(
    [property: MaxLength(40)] string? Number,
    int CurrentAccountId,
    int CashDefinitionId,
    int? StatusDefinitionId,
    int? DocumentTypeDefinitionId,
    DateTime MovementDate,
    [property: Required, RegularExpression(@"^\d{2}:\d{2}$")] string MovementTime,
    [property: MaxLength(2000)] string? Description,
    [property: MaxLength(150)] string? DeliveredTo,
    DateTime? DeliveredAt,
    decimal StoneWeight,
    bool IsActive,
    IReadOnlyList<SaveFinanceMovementLineRequest>? Lines);

public sealed record SaveFinanceMovementLineRequest(
    [property: Required, MaxLength(20)] string LineKind,
    int? MovementTypeDefinitionId,
    int? ItemId,
    int? StoneItemId,
    int? WarehouseId,
    ItemMovementType? InventoryDirection,
    decimal Quantity,
    [property: MaxLength(30)] string? Unit,
    decimal Milyem,
    decimal UnitPrice,
    decimal StoneWeight,
    [property: Required, StringLength(3, MinimumLength = 3)] string CurrencyCode,
    decimal Debit,
    decimal Credit,
    bool IsCalculated,
    bool IsCredit,
    [property: MaxLength(100)] string? ProjectCode,
    [property: MaxLength(500)] string? Description,
    bool IsMatched,
    bool AffectsInventory,
    int SortOrder);

public sealed record FinanceMovementDto(
    int Id,
    string Number,
    DateTime MovementDate,
    string MovementTime,
    int CurrentAccountId,
    string CurrentCode,
    string CurrentName,
    int CashDefinitionId,
    string CashCode,
    string CashName,
    int? StatusDefinitionId,
    string? StatusName,
    int? DocumentTypeDefinitionId,
    string? DocumentTypeName,
    string? Description,
    string? DeliveredTo,
    DateTime? DeliveredAt,
    decimal StoneWeight,
    decimal BalanceUsd,
    decimal BalanceHas,
    bool IsActive,
    IReadOnlyList<FinanceMovementLineDto> Lines);

public sealed record FinanceMovementLineDto(
    int Id,
    string LineKind,
    int? MovementTypeDefinitionId,
    string? MovementTypeName,
    int? ItemId,
    string? ItemCode,
    string? ItemName,
    int? StoneItemId,
    string? StoneItemName,
    int? WarehouseId,
    string? WarehouseName,
    ItemMovementType? InventoryDirection,
    bool AffectsInventory,
    bool InventoryDetailsRestricted,
    decimal Quantity,
    string Unit,
    decimal Milyem,
    decimal UnitPrice,
    decimal StoneWeight,
    string CurrencyCode,
    decimal Debit,
    decimal Credit,
    bool IsCalculated,
    bool IsCredit,
    string? ProjectCode,
    string? Description,
    bool IsMatched,
    int SortOrder);
