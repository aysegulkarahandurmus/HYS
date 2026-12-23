using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace HYS.Models;

public sealed class WorkOrder
{
    public int Id { get; set; }

    [Required, MaxLength(150)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string? Description { get; set; }

    public int? AssetId { get; set; }
    public FixedAsset? Asset { get; set; }

    public int StatusId { get; set; }
    public WorkOrderDefinition Status { get; set; } = null!;

    public int? PriorityId { get; set; }
    public WorkOrderDefinition? Priority { get; set; }

    public int? TypeId { get; set; }
    public WorkOrderDefinition? Type { get; set; }

    public int? WorkTypeId { get; set; }
    public WorkOrderDefinition? WorkType { get; set; }

    public int? WaitingReasonId { get; set; }
    public WorkOrderDefinition? WaitingReason { get; set; }

    public DateTime RequestedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? PlannedStartAtUtc { get; set; }
    public DateTime? PlannedEndAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    [NotMapped]
    public string Number => $"WO-{Id:D6}";
}
