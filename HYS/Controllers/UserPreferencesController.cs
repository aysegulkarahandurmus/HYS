using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace HYS.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class UserPreferencesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public UserPreferencesController(AppDbContext context)
        {
            _context = context;
        }

        private int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

        [HttpGet("appearance")]
        public async Task<ActionResult<AppearancePreferencesDto>> GetAppearance(CancellationToken cancellationToken)
        {
            var preference = await _context.UserPreferences.AsNoTracking()
                .FirstOrDefaultAsync(item => item.PreferenceKey == "APPEARANCE" && item.UserId == CurrentUserId, cancellationToken);
            if (preference is null) return Ok(AppearancePreferencesDto.Default);
            try
            {
                return Ok(JsonSerializer.Deserialize<AppearancePreferencesDto>(preference.PreferenceValue) ?? AppearancePreferencesDto.Default);
            }
            catch (JsonException)
            {
                return Ok(AppearancePreferencesDto.Default);
            }
        }

        [HttpPut("appearance")]
        public async Task<ActionResult<AppearancePreferencesDto>> SetAppearance([FromBody] AppearancePreferencesDto request, CancellationToken cancellationToken)
        {
            var allowedSchemes = new[] { "blue", "teal", "green", "violet", "amber", "custom" };
            var allowedThemes = new[] { "light", "dark", "system" };
            var allowedDensities = new[] { "comfortable", "compact" };
            var accentColor = request.AccentColor ?? string.Empty;
            if (!allowedSchemes.Contains(request.ColorScheme, StringComparer.OrdinalIgnoreCase) ||
                !allowedThemes.Contains(request.Theme, StringComparer.OrdinalIgnoreCase) ||
                !allowedDensities.Contains(request.Density, StringComparer.OrdinalIgnoreCase) ||
                !Regex.IsMatch(accentColor, "^#[0-9a-fA-F]{6}$"))
                return BadRequest(new { message = "Görünüm ayarlarından biri geçersiz." });

            var normalized = request with
            {
                ColorScheme = request.ColorScheme.ToLowerInvariant(),
                Theme = request.Theme.ToLowerInvariant(),
                Density = request.Density.ToLowerInvariant(),
                AccentColor = accentColor.ToUpperInvariant(),
            };
            var preference = await _context.UserPreferences
                .FirstOrDefaultAsync(item => item.PreferenceKey == "APPEARANCE" && item.UserId == CurrentUserId, cancellationToken);
            if (preference is null)
            {
                _context.UserPreferences.Add(new UserPreference
                {
                    PreferenceKey = "APPEARANCE",
                    PreferenceValue = JsonSerializer.Serialize(normalized),
                    UserId = CurrentUserId,
                });
            }
            else
            {
                preference.PreferenceValue = JsonSerializer.Serialize(normalized);
            }

            await _context.SaveChangesAsync(cancellationToken);
            return Ok(normalized);
        }

        // 1. Seçili Açılış Sayfasını getir (GET: api/userpreferences/startup-page)
        [HttpGet("startup-page")]
        public async Task<ActionResult<object>> GetStartupPage()
        {
            var pref = await _context.UserPreferences
                .FirstOrDefaultAsync(p => p.PreferenceKey == "STARTUP_PAGE" && p.UserId == CurrentUserId);
            pref ??= await _context.UserPreferences.FirstOrDefaultAsync(p => p.PreferenceKey == "STARTUP_PAGE" && p.UserId == null);

            return Ok(new { startupPage = pref?.PreferenceValue ?? "" });
        }

        // 2. Açılış Sayfasını kaydet/güncelle (PUT: api/userpreferences/startup-page)
        [HttpPut("startup-page")]
        public async Task<ActionResult<object>> SetStartupPage(StartupPageDto dto)
        {
            var value = (dto.StartupPage ?? "").Trim();
            var pref = await _context.UserPreferences
                .FirstOrDefaultAsync(p => p.PreferenceKey == "STARTUP_PAGE" && p.UserId == CurrentUserId);

            if (pref == null)
            {
                pref = new UserPreference
                {
                    PreferenceKey = "STARTUP_PAGE",
                    PreferenceValue = value,
                    UserId = CurrentUserId,
                };
                _context.UserPreferences.Add(pref);
            }
            else
            {
                pref.PreferenceValue = value;
            }

            await _context.SaveChangesAsync();
            return Ok(new { startupPage = pref.PreferenceValue });
        }

        // 3. Sık Kullanılan ekranları listele (GET: api/userpreferences/favorites)
        [HttpGet("favorites")]
        public async Task<ActionResult<IEnumerable<FavoriteScreen>>> GetFavorites()
        {
            var favorites = await _context.FavoriteScreens.Where(f => f.UserId == CurrentUserId)
                .OrderBy(f => f.SortOrder).ThenBy(f => f.Id).ToListAsync();
            if (favorites.Count == 0)
            {
                var legacy = await _context.FavoriteScreens.Where(f => f.UserId == null).OrderBy(f => f.SortOrder).ThenBy(f => f.Id).ToListAsync();
                favorites = legacy.Select(f => new FavoriteScreen { ScreenId = f.ScreenId, ScreenTitle = f.ScreenTitle, ShortcutKey = f.ShortcutKey, SortOrder = f.SortOrder, UserId = CurrentUserId }).ToList();
                if (favorites.Count > 0)
                {
                    _context.FavoriteScreens.AddRange(favorites);
                    await _context.SaveChangesAsync();
                }
            }
            return favorites;
        }

        // 4. Sık Kullanılanlara yeni ekran ekle (POST: api/userpreferences/favorites)
        [HttpPost("favorites")]
        public async Task<ActionResult<FavoriteScreen>> AddFavorite(FavoriteScreen favorite)
        {
            if (string.IsNullOrWhiteSpace(favorite.ScreenId) || string.IsNullOrWhiteSpace(favorite.ScreenTitle))
                return BadRequest("Ekran bilgisi boş olamaz.");

            var alreadyExists = await _context.FavoriteScreens.AnyAsync(f => f.UserId == CurrentUserId && f.ScreenId == favorite.ScreenId);
            if (alreadyExists)
                return BadRequest("Bu ekran zaten Sık Kullanılanlar listesinde mevcut.");

            var combo = string.IsNullOrWhiteSpace(favorite.ShortcutKey) ? null : favorite.ShortcutKey.Trim();
            if (combo != null)
            {
                var conflictMsg = await CheckShortcutConflictAsync(combo, excludeFavoriteId: null);
                if (conflictMsg != null) return BadRequest(conflictMsg);
            }

            var maxOrder = await _context.FavoriteScreens.Where(f => f.UserId == CurrentUserId).MaxAsync(f => (int?)f.SortOrder) ?? 0;

            var newFav = new FavoriteScreen
            {
                ScreenId = favorite.ScreenId.Trim(),
                ScreenTitle = favorite.ScreenTitle.Trim(),
                ShortcutKey = combo,
                SortOrder = maxOrder + 1,
                UserId = CurrentUserId
            };

            _context.FavoriteScreens.Add(newFav);
            await _context.SaveChangesAsync();
            return Ok(newFav);
        }

        // 5. Sık Kullanılan ekranın kısayolunu güncelle (PUT: api/userpreferences/favorites/5)
        [HttpPut("favorites/{id}")]
        public async Task<ActionResult<FavoriteScreen>> UpdateFavorite(int id, FavoriteScreen updated)
        {
            var existing = await _context.FavoriteScreens.FirstOrDefaultAsync(f => f.Id == id && f.UserId == CurrentUserId);
            if (existing == null)
                return NotFound("Sık kullanılan kaydı bulunamadı.");

            var combo = string.IsNullOrWhiteSpace(updated.ShortcutKey) ? null : updated.ShortcutKey.Trim();
            if (combo != null)
            {
                var conflictMsg = await CheckShortcutConflictAsync(combo, excludeFavoriteId: id);
                if (conflictMsg != null) return BadRequest(conflictMsg);
            }

            existing.ShortcutKey = combo;
            await _context.SaveChangesAsync();
            return Ok(existing);
        }

        // 6. Sık Kullanılanlardan çıkar (DELETE: api/userpreferences/favorites/5)
        [HttpDelete("favorites/{id}")]
        public async Task<IActionResult> DeleteFavorite(int id)
        {
            var existing = await _context.FavoriteScreens.FirstOrDefaultAsync(f => f.Id == id && f.UserId == CurrentUserId);
            if (existing == null)
                return NotFound("Kayıt bulunamadı.");

            _context.FavoriteScreens.Remove(existing);
            await _context.SaveChangesAsync();
            return Ok();
        }

        private async Task<string?> CheckShortcutConflictAsync(string combo, int? excludeFavoriteId)
        {
            var normalized = combo.ToLowerInvariant();

            var systemShortcuts = await _context.ShortcutSettings.Where(s => s.UserId == CurrentUserId).ToListAsync();
            var usedBySystem = systemShortcuts.FirstOrDefault(s => s.KeyCombo.Trim().ToLowerInvariant() == normalized);
            if (usedBySystem != null)
                return $"'{combo}' kısayolu '{usedBySystem.ActionName}' sistem işleminde zaten kullanılıyor.";

            var favs = await _context.FavoriteScreens.Where(f => f.UserId == CurrentUserId).ToListAsync();
            var usedByFav = favs.FirstOrDefault(f =>
                f.Id != excludeFavoriteId &&
                !string.IsNullOrWhiteSpace(f.ShortcutKey) &&
                f.ShortcutKey.Trim().ToLowerInvariant() == normalized);

            if (usedByFav != null)
                return $"'{combo}' kısayolu '{usedByFav.ScreenTitle}' sık kullanılanında zaten kullanılıyor.";

            return null;
        }
    }

    public class StartupPageDto
    {
        public string? StartupPage { get; set; }
    }

    public sealed record AppearancePreferencesDto(string ColorScheme, string Theme, string AccentColor, string Density)
    {
        public static AppearancePreferencesDto Default => new("blue", "light", "#2563EB", "comfortable");
    }
}
