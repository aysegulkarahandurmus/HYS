using HYS.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HYS.Controllers;

[ApiController]
[Route("api/audit-logs")]
public sealed class AuditLogsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetLatest(
        [FromQuery] int take = 100,
        [FromQuery] string? entityName = null,
        [FromQuery] string? entityId = null,
        CancellationToken cancellationToken = default)
    {
        take = Math.Clamp(take, 1, 500);
        var query = db.AuditLogs.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(entityName))
            query = query.Where(log => log.EntityName == entityName.Trim());
        if (!string.IsNullOrWhiteSpace(entityId))
            query = query.Where(log => log.EntityId.Contains(entityId.Trim()));

        var logs = await query.OrderByDescending(log => log.ChangedAtUtc).ThenByDescending(log => log.Id)
            .Take(take)
            .Select(log => new
            {
                log.Id,
                log.EntityName,
                log.EntityId,
                log.Action,
                log.ChangedAtUtc,
                log.ChangedByUserId,
                log.ChangedByUserName,
                log.ChangedFieldsJson,
                log.OldValuesJson,
                log.NewValuesJson,
            })
            .ToListAsync(cancellationToken);

        return Ok(logs);
    }
}
