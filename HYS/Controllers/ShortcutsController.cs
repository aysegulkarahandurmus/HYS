using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace HYS.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ShortcutsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ShortcutsController(AppDbContext context)
        {
            _context = context;
        }

        private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

        private List<ShortcutSetting> GetDefaultShortcuts() => new()
        {
            new ShortcutSetting
            {
                ActionKey = "NEW_RECORD",
                ActionName = "Yeni Kayıt Aç",
                KeyCombo = "Ctrl+A",
                DefaultCombo = "Ctrl+A", UserId = CurrentUserId
            },
            new ShortcutSetting
            {
                ActionKey = "EDIT_RECORD",
                ActionName = "Seçili Kaydı Düzenle",
                KeyCombo = "Ctrl+D",
                DefaultCombo = "Ctrl+D", UserId = CurrentUserId
            },
            new ShortcutSetting
            {
                ActionKey = "SAVE_RECORD",
                ActionName = "Kaydet (Form Açıkken)",
                KeyCombo = "Ctrl+S",
                DefaultCombo = "Ctrl+S", UserId = CurrentUserId
            },
            new ShortcutSetting
            {
                ActionKey = "CLOSE_MODAL",
                ActionName = "Pencereyi Kapat / İptal",
                KeyCombo = "Escape",
                DefaultCombo = "Escape", UserId = CurrentUserId
            }
        };

        // 1. Kısayolları getir (Boşsa varsayılanları otomatik oluştur)
        [HttpGet]
        public async Task<ActionResult<IEnumerable<ShortcutSetting>>> GetShortcuts()
        {
            var list = await _context.ShortcutSettings.Where(s => s.UserId == CurrentUserId).OrderBy(s => s.Id).ToListAsync();
            if (list.Count == 0)
            {
                var savedDefaults = await _context.ShortcutSettings.Where(s => s.UserId == null).OrderBy(s => s.Id).ToListAsync();
                list = savedDefaults.Count > 0
                    ? savedDefaults.Select(s => new ShortcutSetting { ActionKey = s.ActionKey, ActionName = s.ActionName, KeyCombo = s.KeyCombo, DefaultCombo = s.DefaultCombo, UserId = CurrentUserId }).ToList()
                    : GetDefaultShortcuts();
                _context.ShortcutSettings.AddRange(list);
                await _context.SaveChangesAsync();
            }

            return list;
        }

        // 2. Kısayolları güncelle
        [HttpPut]
        public async Task<ActionResult<IEnumerable<ShortcutSetting>>> UpdateShortcuts(List<ShortcutSetting> updatedList)
        {
            var duplicates = updatedList
                .GroupBy(x => x.KeyCombo.Trim().ToLowerInvariant())
                .Where(g => g.Count() > 1)
                .Select(g => g.Key)
                .ToList();

            if (duplicates.Count > 0)
            {
                return BadRequest("Aynı kısayol tuşu birden fazla işleme atanamaz.");
            }

            var existingList = await _context.ShortcutSettings.Where(s => s.UserId == CurrentUserId).ToListAsync();
            foreach (var item in updatedList)
            {
                var existing = existingList.FirstOrDefault(x => x.ActionKey == item.ActionKey);
                if (existing != null && !string.IsNullOrWhiteSpace(item.KeyCombo))
                {
                    existing.KeyCombo = item.KeyCombo.Trim();
                }
            }

            await _context.SaveChangesAsync();
            return await _context.ShortcutSettings.OrderBy(s => s.Id).ToListAsync();
        }

        // 3. Varsayılanlara sıfırla
        [HttpPost("reset")]
        public async Task<ActionResult<IEnumerable<ShortcutSetting>>> ResetShortcuts()
        {
            var existingList = await _context.ShortcutSettings.Where(s => s.UserId == CurrentUserId).OrderBy(s => s.Id).ToListAsync();
            foreach (var item in existingList)
            {
                item.KeyCombo = item.DefaultCombo;
            }

            await _context.SaveChangesAsync();
            return existingList;
        }
    }
}
