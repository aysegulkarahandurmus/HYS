using System.ComponentModel.DataAnnotations;

namespace HYS.Models;

public sealed class AuditLog
{
    public long Id { get; set; }

    [Required, MaxLength(120)]
    public string EntityName { get; set; } = string.Empty;

    [Required, MaxLength(160)]
    public string EntityId { get; set; } = string.Empty;

    [Required, MaxLength(20)]
    public string Action { get; set; } = string.Empty;

    public DateTime ChangedAtUtc { get; set; } = DateTime.UtcNow;

    public int? ChangedByUserId { get; set; }

    [Required, MaxLength(160)]
    public string ChangedByUserName { get; set; } = "system";

    public string ChangedFieldsJson { get; set; } = "[]";

    public string? OldValuesJson { get; set; }

    public string? NewValuesJson { get; set; }
}
