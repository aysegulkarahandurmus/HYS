using System.Globalization;
using System.Text;
using System.Text.Json;
using ClosedXML.Excel;
using HYS.Data;
using HYS.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class DataImportController : ControllerBase
    {
        private readonly AppDbContext _context;

        public DataImportController(AppDbContext context)
        {
            _context = context;
        }

        // 1. Örnek Excel (.xlsx) Şablonu İndir
        [HttpGet("template/{targetType}")]
        public IActionResult DownloadTemplate(string targetType)
        {
            using var workbook = new XLWorkbook();
            var ws = workbook.Worksheets.Add("Sablon");

            switch (targetType.ToLowerInvariant())
            {
                case "warehouses":
                    ws.Cell(1, 1).Value = "Depo Kodu";
                    ws.Cell(1, 2).Value = "Depo Adı";
                    ws.Cell(1, 3).Value = "Konum";
                    ws.Cell(1, 4).Value = "Dış Sistem Ref";
                    ws.Cell(1, 5).Value = "Aktif (Evet/Hayır)";

                    ws.Cell(2, 1).Value = "D02";
                    ws.Cell(2, 2).Value = "Şantiye Deposu";
                    ws.Cell(2, 3).Value = "Ankara";
                    ws.Cell(2, 4).Value = "ERP-D02";
                    ws.Cell(2, 5).Value = "Evet";
                    break;

                case "items":
                    ws.Cell(1, 1).Value = "Malzeme Kodu";
                    ws.Cell(1, 2).Value = "Malzeme Adı";
                    ws.Cell(1, 3).Value = "Birim";
                    ws.Cell(1, 4).Value = "Kategori";
                    ws.Cell(1, 5).Value = "Kritik Stok";
                    ws.Cell(1, 6).Value = "Dış Sistem Ref";
                    ws.Cell(1, 7).Value = "Aktif (Evet/Hayır)";

                    ws.Cell(2, 1).Value = "MLZ-100";
                    ws.Cell(2, 2).Value = "Çelik Bareti";
                    ws.Cell(2, 3).Value = "Adet";
                    ws.Cell(2, 4).Value = "Sarf Malzeme";
                    ws.Cell(2, 5).Value = 10;
                    ws.Cell(2, 6).Value = "ERP-100";
                    ws.Cell(2, 7).Value = "Evet";
                    break;

                case "movements":
                    ws.Cell(1, 1).Value = "Fiş No";
                    ws.Cell(1, 2).Value = "Tarih";
                    ws.Cell(1, 3).Value = "İşlem Türü (Giriş/Çıkış)";
                    ws.Cell(1, 4).Value = "Depo Kodu";
                    ws.Cell(1, 5).Value = "Malzeme Kodu";
                    ws.Cell(1, 6).Value = "Miktar";
                    ws.Cell(1, 7).Value = "Birim Fiyat";
                    ws.Cell(1, 8).Value = "Açıklama";
                    ws.Cell(1, 9).Value = "Dış Sistem Ref";

                    ws.Cell(2, 1).Value = "EXC-001";
                    ws.Cell(2, 2).Value = DateTime.Today.ToString("yyyy-MM-dd");
                    ws.Cell(2, 3).Value = "Giriş";
                    ws.Cell(2, 4).Value = "1000";
                    ws.Cell(2, 5).Value = "MLZ-100";
                    ws.Cell(2, 6).Value = 25;
                    ws.Cell(2, 7).Value = 150;
                    ws.Cell(2, 8).Value = "Excel Toplu Giriş";
                    ws.Cell(2, 9).Value = "ERP-FIS-1";
                    break;

                default:
                    return BadRequest("Geçersiz şablon türü.");
            }

            ws.Row(1).Style.Font.Bold = true;
            ws.Columns().AdjustToContents();

            using var stream = new MemoryStream();
            workbook.SaveAs(stream);
            return File(
                stream.ToArray(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                $"HYS_{targetType}_sablon.xlsx"
            );
        }

        // 2. Yüklenen Excel / CSV Dosyasını Önizle (Başlıklar + İlk 10 Satır)
        [HttpPost("preview")]
        public async Task<IActionResult> PreviewFile([FromForm] IFormFile file)
        {
            if (file == null || file.Length == 0)
                return BadRequest("Lütfen geçerli bir Excel (.xlsx) veya CSV (.csv) dosyası seçin.");

            try
            {
                var (headers, rows) = await ReadFileTableAsync(file);
                if (headers.Count == 0)
                    return BadRequest("Dosyada sütun başlığı bulunamadı.");

                return Ok(new
                {
                    headers,
                    previewRows = rows.Take(10).ToList(),
                    totalRows = rows.Count
                });
            }
            catch (Exception ex)
            {
                return BadRequest("Dosya okunamadı: " + ex.Message);
            }
        }

        // 3. Eşleştirilen Sütunlara Göre Verileri MS SQL'e Aktar (Upsert + Kaynak=Excel)
        [HttpPost("execute")]
        public async Task<IActionResult> ExecuteImport(
            [FromForm] IFormFile file,
            [FromForm] string targetType,
            [FromForm] string mappingJson)
        {
            var requiredPermissions = targetType.ToLowerInvariant() switch
            {
                "warehouses" => new[] { "warehouses.create", "warehouses.update" },
                "items" => new[] { "items.create", "items.update" },
                "movements" => new[] { "stock-movements.create" },
                _ => null,
            };
            if (requiredPermissions is null) return BadRequest("Geçersiz aktarım türü.");
            if (requiredPermissions.Any(permission => !User.HasClaim("permission", permission))) return Forbid();

            if (file == null || file.Length == 0)
                return BadRequest("Lütfen bir dosya seçin.");

            var mapping = JsonSerializer.Deserialize<Dictionary<string, int>>(mappingJson)
                          ?? new Dictionary<string, int>();

            var (_, rows) = await ReadFileTableAsync(file);
            if (rows.Count == 0)
                return BadRequest("Aktarılacak veri satırı bulunamadı.");

            int inserted = 0;
            int updated = 0;
            var errors = new List<string>();

            string GetCell(List<string> row, string fieldKey)
            {
                if (!mapping.TryGetValue(fieldKey, out int colIdx) || colIdx < 0 || colIdx >= row.Count)
                    return string.Empty;
                return row[colIdx].Trim();
            }

            switch (targetType.ToLowerInvariant())
            {
                case "warehouses":
                    {
                        var existingMap = await _context.Warehouses.ToDictionaryAsync(w => w.Code.ToLower());
                        for (int i = 0; i < rows.Count; i++)
                        {
                            var row = rows[i];
                            int lineNo = i + 2;
                            var code = GetCell(row, "code");
                            var name = GetCell(row, "name");

                            if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(name))
                            {
                                errors.Add($"Satır {lineNo}: Depo Kodu ve Depo Adı zorunludur.");
                                continue;
                            }

                            var location = GetCell(row, "location");
                            var extRef = GetCell(row, "externalReferenceId");
                            var activeStr = GetCell(row, "isActive");
                            bool isActive = ParseBool(activeStr, defaultValue: true);

                            if (existingMap.TryGetValue(code.ToLower(), out var existing))
                            {
                                existing.Name = name;
                                existing.Location = string.IsNullOrEmpty(location) ? existing.Location : location;
                                existing.ExternalReferenceId = string.IsNullOrEmpty(extRef) ? existing.ExternalReferenceId : extRef;
                                if (!string.IsNullOrEmpty(activeStr)) existing.IsActive = isActive;
                                existing.SourceType = DataSourceType.Excel;
                                updated++;
                            }
                            else
                            {
                                var wh = new Warehouse
                                {
                                    Code = code,
                                    Name = name,
                                    Location = string.IsNullOrEmpty(location) ? null : location,
                                    ExternalReferenceId = string.IsNullOrEmpty(extRef) ? null : extRef,
                                    IsActive = isActive,
                                    SourceType = DataSourceType.Excel,
                                    CreatedAt = DateTime.UtcNow
                                };
                                _context.Warehouses.Add(wh);
                                existingMap[code.ToLower()] = wh;
                                inserted++;
                            }
                        }
                        break;
                    }

                case "items":
                    {
                        var existingMap = await _context.Items.ToDictionaryAsync(x => x.Code.ToLower());
                        for (int i = 0; i < rows.Count; i++)
                        {
                            var row = rows[i];
                            int lineNo = i + 2;
                            var code = GetCell(row, "code");
                            var name = GetCell(row, "name");

                            if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(name))
                            {
                                errors.Add($"Satır {lineNo}: Malzeme Kodu ve Malzeme Adı zorunludur.");
                                continue;
                            }

                            var unit = GetCell(row, "unit");
                            var category = GetCell(row, "category");
                            var minStockStr = GetCell(row, "minimumStockLevel");
                            var extRef = GetCell(row, "externalReferenceId");
                            var activeStr = GetCell(row, "isActive");

                            decimal minStock = ParseDecimal(minStockStr);
                            bool isActive = ParseBool(activeStr, defaultValue: true);

                            if (existingMap.TryGetValue(code.ToLower(), out var existing))
                            {
                                existing.Name = name;
                                if (!string.IsNullOrEmpty(unit)) existing.Unit = unit;
                                if (!string.IsNullOrEmpty(category)) existing.Category = category;
                                if (!string.IsNullOrEmpty(minStockStr)) existing.MinimumStockLevel = minStock;
                                if (!string.IsNullOrEmpty(extRef)) existing.ExternalReferenceId = extRef;
                                if (!string.IsNullOrEmpty(activeStr)) existing.IsActive = isActive;
                                existing.SourceType = DataSourceType.Excel;
                                updated++;
                            }
                            else
                            {
                                var item = new Item
                                {
                                    Code = code,
                                    Name = name,
                                    Unit = string.IsNullOrEmpty(unit) ? "Adet" : unit,
                                    Category = string.IsNullOrEmpty(category) ? "Genel" : category,
                                    MinimumStockLevel = minStock,
                                    ExternalReferenceId = string.IsNullOrEmpty(extRef) ? null : extRef,
                                    IsActive = isActive,
                                    SourceType = DataSourceType.Excel,
                                    CreatedAt = DateTime.UtcNow
                                };
                                _context.Items.Add(item);
                                existingMap[code.ToLower()] = item;
                                inserted++;
                            }
                        }
                        break;
                    }

                case "movements":
                    {
                        var warehouses = await _context.Warehouses.ToDictionaryAsync(w => w.Code.ToLower());
                        var items = await _context.Items.ToDictionaryAsync(x => x.Code.ToLower());

                        var stockMap = await _context.ItemMovements
                            .GroupBy(m => new { m.WarehouseId, m.ItemId })
                            .ToDictionaryAsync(
                                g => (g.Key.WarehouseId, g.Key.ItemId),
                                g => (g.Where(x => x.MovementType == ItemMovementType.In).Sum(x => (decimal?)x.Quantity) ?? 0)
                                   - (g.Where(x => x.MovementType == ItemMovementType.Out).Sum(x => (decimal?)x.Quantity) ?? 0)
                            );

                        for (int i = 0; i < rows.Count; i++)
                        {
                            var row = rows[i];
                            int lineNo = i + 2;

                            var whCode = GetCell(row, "warehouseCode");
                            var itemCode = GetCell(row, "itemCode");
                            var qtyStr = GetCell(row, "quantity");

                            if (!warehouses.TryGetValue(whCode.ToLower(), out var wh))
                            {
                                errors.Add($"Satır {lineNo}: '{whCode}' kodlu Depo bulunamadı.");
                                continue;
                            }
                            if (!items.TryGetValue(itemCode.ToLower(), out var item))
                            {
                                errors.Add($"Satır {lineNo}: '{itemCode}' kodlu Malzeme bulunamadı.");
                                continue;
                            }

                            decimal qty = ParseDecimal(qtyStr);
                            if (qty <= 0)
                            {
                                errors.Add($"Satır {lineNo}: Miktar 0'dan büyük olmalıdır.");
                                continue;
                            }

                            var typeStr = GetCell(row, "movementType").ToLowerInvariant();
                            bool isOut = typeStr.Contains("çık") || typeStr.Contains("cik") || typeStr == "out" || typeStr == "-";
                            var movType = isOut ? ItemMovementType.Out : ItemMovementType.In;

                            var key = (wh.Id, item.Id);
                            decimal currentStock = stockMap.TryGetValue(key, out var val) ? val : 0;

                            if (movType == ItemMovementType.Out && currentStock < qty)
                            {
                                errors.Add($"Satır {lineNo}: Yetersiz stok ({wh.Code} / {item.Code} - Mevcut: {currentStock}).");
                                continue;
                            }

                            stockMap[key] = movType == ItemMovementType.In ? currentStock + qty : currentStock - qty;

                            var docNo = GetCell(row, "documentNo");
                            if (string.IsNullOrWhiteSpace(docNo))
                                docNo = $"EXC-{DateTime.UtcNow:yyyyMMddHHmmss}-{i + 1}";

                            var dateStr = GetCell(row, "movementDate");
                            DateTime movDate = DateTime.TryParse(dateStr, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d1)
                                ? d1
                                : (DateTime.TryParse(dateStr, new CultureInfo("tr-TR"), DateTimeStyles.None, out var d2) ? d2 : DateTime.UtcNow);

                            var movement = new ItemMovement
                            {
                                DocumentNo = docNo,
                                MovementDate = movDate,
                                MovementType = movType,
                                WarehouseId = wh.Id,
                                ItemId = item.Id,
                                Quantity = qty,
                                UnitPrice = ParseDecimal(GetCell(row, "unitPrice")),
                                Description = string.IsNullOrEmpty(GetCell(row, "description")) ? null : GetCell(row, "description"),
                                ExternalReferenceId = string.IsNullOrEmpty(GetCell(row, "externalReferenceId")) ? null : GetCell(row, "externalReferenceId"),
                                SourceType = DataSourceType.Excel,
                                CreatedAt = DateTime.UtcNow
                            };

                            _context.ItemMovements.Add(movement);
                            inserted++;
                        }
                        break;
                    }

                default:
                    return BadRequest("Geçersiz aktarım hedefi.");
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                insertedCount = inserted,
                updatedCount = updated,
                errorCount = errors.Count,
                errors
            });
        }

        private static async Task<(List<string> Headers, List<List<string>> Rows)> ReadFileTableAsync(IFormFile file)
        {
            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            using var stream = file.OpenReadStream();

            if (ext == ".csv" || ext == ".txt")
            {
                using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
                var lines = new List<string>();
                while (!reader.EndOfStream)
                {
                    var line = await reader.ReadLineAsync();
                    if (!string.IsNullOrWhiteSpace(line)) lines.Add(line);
                }

                if (lines.Count == 0) return (new List<string>(), new List<List<string>>());

                char delimiter = lines[0].Contains(';') ? ';' : ',';
                var headers = lines[0].Split(delimiter).Select(h => h.Trim().Trim('"')).ToList();
                var rows = lines.Skip(1)
                    .Select(l => l.Split(delimiter).Select(c => c.Trim().Trim('"')).ToList())
                    .ToList();

                return (headers, rows);
            }

            using var workbook = new XLWorkbook(stream);
            var ws = workbook.Worksheets.First();
            var usedRange = ws.RangeUsed();
            if (usedRange == null) return (new List<string>(), new List<List<string>>());

            int firstRow = usedRange.FirstRow().RowNumber();
            int lastRow = usedRange.LastRow().RowNumber();
            int firstCol = usedRange.FirstColumn().ColumnNumber();
            int lastCol = usedRange.LastColumn().ColumnNumber();

            var xlHeaders = new List<string>();
            for (int c = firstCol; c <= lastCol; c++)
            {
                xlHeaders.Add(ws.Cell(firstRow, c).GetFormattedString().Trim());
            }

            var xlRows = new List<List<string>>();
            for (int r = firstRow + 1; r <= lastRow; r++)
            {
                var rowVals = new List<string>();
                bool hasAny = false;
                for (int c = firstCol; c <= lastCol; c++)
                {
                    var cell = ws.Cell(r, c);
                    string val = cell.DataType == XLDataType.DateTime
                        ? cell.GetDateTime().ToString("yyyy-MM-dd")
                        : cell.GetFormattedString().Trim();
                    if (!string.IsNullOrEmpty(val)) hasAny = true;
                    rowVals.Add(val);
                }
                if (hasAny) xlRows.Add(rowVals);
            }

            return (xlHeaders, xlRows);
        }

        private static decimal ParseDecimal(string raw)
        {
            if (string.IsNullOrWhiteSpace(raw)) return 0;
            raw = raw.Trim();
            if (raw.Contains(',') && raw.Contains('.'))
            {
                if (decimal.TryParse(raw, NumberStyles.Any, new CultureInfo("tr-TR"), out var trVal))
                    return trVal;
            }
            var normalized = raw.Replace(',', '.');
            return decimal.TryParse(normalized, NumberStyles.Any, CultureInfo.InvariantCulture, out var val) ? val : 0;
        }

        private static bool ParseBool(string raw, bool defaultValue)
        {
            if (string.IsNullOrWhiteSpace(raw)) return defaultValue;
            var v = raw.Trim().ToLowerInvariant();
            if (v == "hayır" || v == "hayir" || v == "pasif" || v == "0" || v == "false" || v == "no")
                return false;
            return true;
        }
    }
}
