using System.ComponentModel.DataAnnotations;

namespace HYS.Models;

public sealed class WorkOrderDefinition
{
    public int Id { get; set; }

    [Required, MaxLength(40)]
    public string Kind { get; set; } = string.Empty;

    [Required, MaxLength(40)]
    public string Code { get; set; } = string.Empty;

    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
