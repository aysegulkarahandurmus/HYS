using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class WarehousesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public WarehousesController(AppDbContext context)
        {
            _context = context;
        }

        // 1. Tüm depoları veritabanından listele (GET: api/warehouses)
        [HttpGet]
        public async Task<ActionResult<IEnumerable<Warehouse>>> GetWarehouses()
        {
            return await _context.Warehouses
                .OrderByDescending(w => w.Id)
                .ToListAsync();
        }

        // 2. Yeni depo ekle (POST: api/warehouses)
        [HttpPost]
        public async Task<ActionResult<Warehouse>> CreateWarehouse(Warehouse warehouse)
        {
            var code = warehouse.Code?.Trim();
            var name = warehouse.Name?.Trim();
            if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(name))
            {
                return BadRequest("Depo kodu ve adı zorunludur.");
            }

            if (await _context.Warehouses.AnyAsync(existing => existing.Code == code))
            {
                return Conflict($"'{code}' depo kodu zaten kullanılıyor.");
            }

            warehouse.Code = code;
            warehouse.Name = name;
            warehouse.CreatedAt = DateTime.UtcNow;
            _context.Warehouses.Add(warehouse);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetWarehouses), new { id = warehouse.Id }, warehouse);
        }

        // 3. Var olan depoyu güncelle (PUT: api/warehouses/5)
        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateWarehouse(int id, Warehouse updatedWarehouse)
        {
            var existing = await _context.Warehouses.FindAsync(id);
            if (existing == null)
            {
                return NotFound("Depo bulunamadı.");
            }

            existing.Code = updatedWarehouse.Code;
            existing.Name = updatedWarehouse.Name;
            existing.Location = updatedWarehouse.Location;
            existing.IsActive = updatedWarehouse.IsActive;
            existing.SourceType = updatedWarehouse.SourceType;
            existing.ExternalReferenceId = updatedWarehouse.ExternalReferenceId;

            await _context.SaveChangesAsync();
            return Ok(existing);
        }
    }
}
