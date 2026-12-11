using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ItemMovementsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ItemMovementsController(AppDbContext context)
        {
            _context = context;
        }

        private async Task<decimal> GetStockExcludingIdsAsync(int warehouseId, int itemId, params int[] excludeIds)
        {
            var query = _context.ItemMovements
                .Where(m => m.WarehouseId == warehouseId && m.ItemId == itemId && !excludeIds.Contains(m.Id));

            var totalIn = await query
                .Where(m => m.MovementType == ItemMovementType.In)
                .SumAsync(m => (decimal?)m.Quantity) ?? 0;

            var totalOut = await query
                .Where(m => m.MovementType == ItemMovementType.Out)
                .SumAsync(m => (decimal?)m.Quantity) ?? 0;

            return totalIn - totalOut;
        }

        // 1. Tüm stok hareketlerini Depo ve Malzeme adlarıyla birlikte listele
        [HttpGet]
        public async Task<ActionResult<IEnumerable<object>>> GetMovements()
        {
            var movements = await _context.ItemMovements
                .Include(m => m.Warehouse)
                .Include(m => m.Item)
                .OrderByDescending(m => m.MovementDate)
                .ThenByDescending(m => m.Id)
                .Select(m => new
                {
                    m.Id,
                    m.DocumentNo,
                    m.MovementDate,
                    m.MovementType,
                    m.WarehouseId,
                    WarehouseCode = m.Warehouse != null ? m.Warehouse.Code : "",
                    WarehouseName = m.Warehouse != null ? m.Warehouse.Name : "",
                    m.ItemId,
                    ItemCode = m.Item != null ? m.Item.Code : "",
                    ItemName = m.Item != null ? m.Item.Name : "",
                    ItemUnit = m.Item != null ? m.Item.Unit : "",
                    m.Quantity,
                    m.UnitPrice,
                    TotalAmount = m.Quantity * m.UnitPrice,
                    m.Description,
                    m.SourceType,
                    m.ExternalReferenceId,
                    m.CreatedAt
                })
                .ToListAsync();

            return Ok(movements);
        }

        // 2. Depo + Malzeme bazlı Anlık Stok Bakiyelerini hesapla
        [HttpGet("balances")]
        public async Task<ActionResult<IEnumerable<object>>> GetBalances()
        {
            var grouped = await _context.ItemMovements
                .GroupBy(m => new { m.WarehouseId, m.ItemId })
                .Select(g => new
                {
                    g.Key.WarehouseId,
                    g.Key.ItemId,
                    TotalIn = g.Where(x => x.MovementType == ItemMovementType.In).Sum(x => (decimal?)x.Quantity) ?? 0,
                    TotalOut = g.Where(x => x.MovementType == ItemMovementType.Out).Sum(x => (decimal?)x.Quantity) ?? 0
                })
                .ToListAsync();

            var warehouses = await _context.Warehouses.ToDictionaryAsync(w => w.Id);
            var items = await _context.Items.ToDictionaryAsync(i => i.Id);

            var result = grouped
                .Select(g =>
                {
                    warehouses.TryGetValue(g.WarehouseId, out var wh);
                    items.TryGetValue(g.ItemId, out var item);
                    var currentStock = g.TotalIn - g.TotalOut;
                    var minLevel = item?.MinimumStockLevel ?? 0;

                    return new
                    {
                        g.WarehouseId,
                        WarehouseCode = wh?.Code ?? "",
                        WarehouseName = wh?.Name ?? "",
                        g.ItemId,
                        ItemCode = item?.Code ?? "",
                        ItemName = item?.Name ?? "",
                        ItemUnit = item?.Unit ?? "",
                        g.TotalIn,
                        g.TotalOut,
                        CurrentStock = currentStock,
                        MinimumStockLevel = minLevel,
                        IsBelowMinimum = currentStock <= minLevel
                    };
                })
                .OrderBy(x => x.WarehouseCode)
                .ThenBy(x => x.ItemCode)
                .ToList();

            return Ok(result);
        }

        // 3. Yeni stok giriş / çıkış hareketi ekle
        [HttpPost]
        public async Task<ActionResult<ItemMovement>> CreateMovement(ItemMovement movement)
        {
            if (movement.Quantity <= 0)
                return BadRequest("Miktar 0'dan büyük olmalıdır.");

            var warehouseExists = await _context.Warehouses.AnyAsync(w => w.Id == movement.WarehouseId);
            var itemExists = await _context.Items.AnyAsync(i => i.Id == movement.ItemId);
            if (!warehouseExists || !itemExists)
                return BadRequest("Geçerli bir Depo ve Malzeme seçilmelidir.");

            if (movement.MovementType == ItemMovementType.Out)
            {
                var currentStock = await GetStockExcludingIdsAsync(movement.WarehouseId, movement.ItemId);
                if (currentStock < movement.Quantity)
                    return BadRequest($"Yetersiz stok! Bu depodaki mevcut miktar: {currentStock}");
            }

            if (string.IsNullOrWhiteSpace(movement.DocumentNo))
                movement.DocumentNo = $"FIS-{DateTime.UtcNow:yyyyMMddHHmmss}";

            movement.CreatedAt = DateTime.UtcNow;
            _context.ItemMovements.Add(movement);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetMovements), new { id = movement.Id }, movement);
        }

        // 4. Var olan stok hareketini güncelle
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateMovement(int id, ItemMovement updated)
        {
            var existing = await _context.ItemMovements.FindAsync(id);
            if (existing == null)
                return NotFound("Stok hareketi bulunamadı.");

            if (updated.Quantity <= 0)
                return BadRequest("Miktar 0'dan büyük olmalıdır.");

            if (existing.WarehouseId != updated.WarehouseId || existing.ItemId != updated.ItemId)
            {
                var oldRemaining = await GetStockExcludingIdsAsync(existing.WarehouseId, existing.ItemId, id);
                if (oldRemaining < 0)
                    return BadRequest("Bu hareketin deposu/malzemesi değiştirilirse eski depodaki stok eksiye düşüyor.");
            }

            var netWithoutThis = await GetStockExcludingIdsAsync(updated.WarehouseId, updated.ItemId, id);
            var delta = updated.MovementType == ItemMovementType.In ? updated.Quantity : -updated.Quantity;

            if (netWithoutThis + delta < 0)
                return BadRequest($"Yetersiz stok! Bu değişiklik yapılırsa stok eksiye düşer (Mevcut: {netWithoutThis}).");

            existing.DocumentNo = string.IsNullOrWhiteSpace(updated.DocumentNo)
                ? existing.DocumentNo
                : updated.DocumentNo.Trim();
            existing.MovementDate = updated.MovementDate;
            existing.MovementType = updated.MovementType;
            existing.WarehouseId = updated.WarehouseId;
            existing.ItemId = updated.ItemId;
            existing.Quantity = updated.Quantity;
            existing.UnitPrice = updated.UnitPrice;
            existing.Description = updated.Description;
            existing.SourceType = updated.SourceType;
            existing.ExternalReferenceId = updated.ExternalReferenceId;

            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        // 5. Depo Transfer kayıtlarını listele (GET: api/itemmovements/transfers)
        [HttpGet("transfers")]
        public async Task<ActionResult<IEnumerable<object>>> GetTransfers()
        {
            var trfMovements = await _context.ItemMovements
                .Include(m => m.Warehouse)
                .Include(m => m.Item)
                .Where(m => m.DocumentNo.StartsWith("TRF-"))
                .OrderByDescending(m => m.MovementDate)
                .ThenByDescending(m => m.Id)
                .ToListAsync();

            var transfers = trfMovements
                .GroupBy(m => m.DocumentNo)
                .Select(g =>
                {
                    var outMov = g.FirstOrDefault(x => x.MovementType == ItemMovementType.Out);
                    var inMov = g.FirstOrDefault(x => x.MovementType == ItemMovementType.In);
                    var refMov = outMov ?? inMov!;

                    return new
                    {
                        DocumentNo = g.Key,
                        MovementDate = refMov.MovementDate,
                        FromWarehouseId = outMov?.WarehouseId ?? 0,
                        FromWarehouseCode = outMov?.Warehouse?.Code ?? "",
                        FromWarehouseName = outMov?.Warehouse?.Name ?? "",
                        ToWarehouseId = inMov?.WarehouseId ?? 0,
                        ToWarehouseCode = inMov?.Warehouse?.Code ?? "",
                        ToWarehouseName = inMov?.Warehouse?.Name ?? "",
                        ItemId = refMov.ItemId,
                        ItemCode = refMov.Item?.Code ?? "",
                        ItemName = refMov.Item?.Name ?? "",
                        ItemUnit = refMov.Item?.Unit ?? "",
                        Quantity = refMov.Quantity,
                        UnitPrice = refMov.UnitPrice,
                        Description = refMov.Description,
                        SourceType = refMov.SourceType,
                        ExternalReferenceId = refMov.ExternalReferenceId
                    };
                })
                .ToList();

            return Ok(transfers);
        }

        // 6. Yeni Depo Transferi yap (POST: api/itemmovements/transfer)
        [HttpPost("transfer")]
        public async Task<IActionResult> CreateTransfer(TransferRequest req)
        {
            if (req.Quantity <= 0)
                return BadRequest("Transfer miktarı 0'dan büyük olmalıdır.");

            if (req.FromWarehouseId == req.ToWarehouseId)
                return BadRequest("Kaynak depo ile hedef depo aynı olamaz.");

            var fromExists = await _context.Warehouses.AnyAsync(w => w.Id == req.FromWarehouseId);
            var toExists = await _context.Warehouses.AnyAsync(w => w.Id == req.ToWarehouseId);
            var itemExists = await _context.Items.AnyAsync(i => i.Id == req.ItemId);

            if (!fromExists || !toExists || !itemExists)
                return BadRequest("Geçerli Kaynak Depo, Hedef Depo ve Malzeme seçilmelidir.");

            var currentStock = await GetStockExcludingIdsAsync(req.FromWarehouseId, req.ItemId);
            if (currentStock < req.Quantity)
                return BadRequest($"Kaynak depoda yetersiz stok! Mevcut miktar: {currentStock}");

            var docNo = string.IsNullOrWhiteSpace(req.DocumentNo)
                ? $"TRF-{DateTime.UtcNow:yyyyMMddHHmmssfff}"
                : (req.DocumentNo.Trim().StartsWith("TRF-") ? req.DocumentNo.Trim() : $"TRF-{req.DocumentNo.Trim()}");

            if (await _context.ItemMovements.AnyAsync(m => m.DocumentNo == docNo))
                return BadRequest($"'{docNo}' belge numarası daha önce kullanılmış.");

            using var transaction = await _context.Database.BeginTransactionAsync();

            var outMovement = new ItemMovement
            {
                DocumentNo = docNo,
                MovementDate = req.MovementDate,
                MovementType = ItemMovementType.Out,
                WarehouseId = req.FromWarehouseId,
                ItemId = req.ItemId,
                Quantity = req.Quantity,
                UnitPrice = req.UnitPrice,
                Description = req.Description,
                SourceType = req.SourceType,
                ExternalReferenceId = req.ExternalReferenceId,
                CreatedAt = DateTime.UtcNow
            };

            var inMovement = new ItemMovement
            {
                DocumentNo = docNo,
                MovementDate = req.MovementDate,
                MovementType = ItemMovementType.In,
                WarehouseId = req.ToWarehouseId,
                ItemId = req.ItemId,
                Quantity = req.Quantity,
                UnitPrice = req.UnitPrice,
                Description = req.Description,
                SourceType = req.SourceType,
                ExternalReferenceId = req.ExternalReferenceId,
                CreatedAt = DateTime.UtcNow
            };

            _context.ItemMovements.AddRange(outMovement, inMovement);
            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(new { DocumentNo = docNo });
        }

        // 7. Var olan Depo Transferini güncelle (PUT: api/itemmovements/transfer/{documentNo})
        [HttpPut("transfer/{documentNo}")]
        public async Task<IActionResult> UpdateTransfer(string documentNo, TransferRequest req)
        {
            if (req.Quantity <= 0)
                return BadRequest("Transfer miktarı 0'dan büyük olmalıdır.");

            if (req.FromWarehouseId == req.ToWarehouseId)
                return BadRequest("Kaynak depo ile hedef depo aynı olamaz.");

            var outMov = await _context.ItemMovements
                .FirstOrDefaultAsync(m => m.DocumentNo == documentNo && m.MovementType == ItemMovementType.Out);
            var inMov = await _context.ItemMovements
                .FirstOrDefaultAsync(m => m.DocumentNo == documentNo && m.MovementType == ItemMovementType.In);

            if (outMov == null || inMov == null)
                return NotFound("Transfer kaydı bulunamadı.");

            var affectedPairs = new HashSet<(int WarehouseId, int ItemId)>
            {
                (outMov.WarehouseId, outMov.ItemId),
                (inMov.WarehouseId, inMov.ItemId),
                (req.FromWarehouseId, req.ItemId),
                (req.ToWarehouseId, req.ItemId)
            };

            foreach (var pair in affectedPairs)
            {
                var baseStock = await GetStockExcludingIdsAsync(pair.WarehouseId, pair.ItemId, outMov.Id, inMov.Id);
                decimal delta = 0;
                if (pair.WarehouseId == req.FromWarehouseId && pair.ItemId == req.ItemId) delta -= req.Quantity;
                if (pair.WarehouseId == req.ToWarehouseId && pair.ItemId == req.ItemId) delta += req.Quantity;

                if (baseStock + delta < 0)
                    return BadRequest($"Yetersiz stok! Bu değişiklik yapılırsa depodaki stok eksiye düşer (Mevcut: {baseStock}).");
            }

            using var transaction = await _context.Database.BeginTransactionAsync();

            outMov.MovementDate = req.MovementDate;
            outMov.WarehouseId = req.FromWarehouseId;
            outMov.ItemId = req.ItemId;
            outMov.Quantity = req.Quantity;
            outMov.UnitPrice = req.UnitPrice;
            outMov.Description = req.Description;
            outMov.SourceType = req.SourceType;
            outMov.ExternalReferenceId = req.ExternalReferenceId;

            inMov.MovementDate = req.MovementDate;
            inMov.WarehouseId = req.ToWarehouseId;
            inMov.ItemId = req.ItemId;
            inMov.Quantity = req.Quantity;
            inMov.UnitPrice = req.UnitPrice;
            inMov.Description = req.Description;
            inMov.SourceType = req.SourceType;
            inMov.ExternalReferenceId = req.ExternalReferenceId;

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(new { DocumentNo = documentNo });
        }
        // 8. Belirli bir malzemenin hareketlerini SAYFA SAYFA getir (Sunucu Taraflı Pagination)
        [HttpGet("by-item/{itemId}")]
        public async Task<ActionResult<object>> GetMovementsByItem(
            int itemId,
            [FromQuery] int? warehouseId = null,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 10)
        {
            if (page < 1) page = 1;
            if (pageSize < 1 || pageSize > 100) pageSize = 10;

            var query = _context.ItemMovements
                .Include(m => m.Warehouse)
                .Where(m => m.ItemId == itemId);

            if (warehouseId.HasValue)
            {
                query = query.Where(m => m.WarehouseId == warehouseId.Value);
            }

            var totalCount = await query.CountAsync();
            var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);

            var items = await query
                .OrderByDescending(m => m.MovementDate)
                .ThenByDescending(m => m.Id)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(m => new
                {
                    m.Id,
                    m.DocumentNo,
                    m.MovementDate,
                    m.MovementType,
                    m.WarehouseId,
                    WarehouseCode = m.Warehouse != null ? m.Warehouse.Code : "",
                    WarehouseName = m.Warehouse != null ? m.Warehouse.Name : "",
                    m.ItemId,
                    m.Quantity,
                    m.UnitPrice,
                    TotalAmount = m.Quantity * m.UnitPrice,
                    m.Description,
                    m.SourceType
                })
                .ToListAsync();

            return Ok(new
            {
                totalCount,
                page,
                pageSize,
                totalPages,
                items
            });
        }
    }

    public class TransferRequest
    {
        public string? DocumentNo { get; set; }
        public DateTime MovementDate { get; set; } = DateTime.UtcNow;
        public int FromWarehouseId { get; set; }
        public int ToWarehouseId { get; set; }
        public int ItemId { get; set; }
        public decimal Quantity { get; set; }
        public decimal UnitPrice { get; set; } = 0;
        public string? Description { get; set; }
        public DataSourceType SourceType { get; set; } = DataSourceType.Manual;
        public string? ExternalReferenceId { get; set; }
    }
}