using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ItemsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ItemsController(AppDbContext context)
        {
            _context = context;
        }

        // 1. Tüm malzemeleri Toplam Stok ve Depo Dağılımı ile listele (GET: api/items)
        [HttpGet]
        public async Task<ActionResult<IEnumerable<object>>> GetItems()
        {
            var items = await _context.Items
                .OrderByDescending(i => i.Id)
                .ToListAsync();

            var stockGroups = await _context.ItemMovements
                .GroupBy(m => new { m.ItemId, m.WarehouseId })
                .Select(g => new
                {
                    g.Key.ItemId,
                    g.Key.WarehouseId,
                    Stock = (g.Where(x => x.MovementType == ItemMovementType.In).Sum(x => (decimal?)x.Quantity) ?? 0)
                          - (g.Where(x => x.MovementType == ItemMovementType.Out).Sum(x => (decimal?)x.Quantity) ?? 0)
                })
                .ToListAsync();

            var warehouses = await _context.Warehouses.ToDictionaryAsync(w => w.Id);

            var result = items.Select(item =>
            {
                var whStocks = stockGroups
                    .Where(s => s.ItemId == item.Id && s.Stock != 0)
                    .Select(s =>
                    {
                        warehouses.TryGetValue(s.WarehouseId, out var wh);
                        return new
                        {
                            s.WarehouseId,
                            WarehouseCode = wh?.Code ?? "",
                            WarehouseName = wh?.Name ?? "",
                            s.Stock
                        };
                    })
                    .OrderBy(w => w.WarehouseCode)
                    .ToList();

                var totalStock = whStocks.Sum(w => w.Stock);

                return new
                {
                    item.Id,
                    item.Code,
                    item.Name,
                    item.Unit,
                    item.Category,
                    item.MinimumStockLevel,
                    TotalStock = totalStock,
                    WarehouseStocks = whStocks,
                    item.IsActive,
                    item.SourceType,
                    item.ExternalReferenceId,
                    item.CreatedAt
                };
            }).ToList();

            return Ok(result);
        }

        // 2. Yeni malzeme ekle (POST: api/items)
        [HttpPost]
        public async Task<ActionResult<Item>> CreateItem(Item item)
        {
            item.CreatedAt = DateTime.UtcNow;
            _context.Items.Add(item);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetItems), new { id = item.Id }, item);
        }

        // 3. Var olan malzemeyi güncelle (PUT: api/items/5)
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateItem(int id, Item updatedItem)
        {
            var existing = await _context.Items.FindAsync(id);
            if (existing == null)
            {
                return NotFound("Malzeme bulunamadı.");
            }

            existing.Code = updatedItem.Code;
            existing.Name = updatedItem.Name;
            existing.Unit = updatedItem.Unit;
            existing.Category = updatedItem.Category;
            existing.MinimumStockLevel = updatedItem.MinimumStockLevel;
            existing.IsActive = updatedItem.IsActive;
            existing.SourceType = updatedItem.SourceType;
            existing.ExternalReferenceId = updatedItem.ExternalReferenceId;

            await _context.SaveChangesAsync();
            return Ok(existing);
        }
    }
}