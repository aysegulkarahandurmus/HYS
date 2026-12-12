using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace HYS.Models;

public sealed class AssetCustody
{
    public int Id { get; set; }
    public int AssetId { get; set; }
    public FixedAsset Asset { get; set; } = null!;

    [Required, MaxLength(150)]
    public string RecipientName { get; set; } = string.Empty;

    [MaxLength(120)]
    public string? Department { get; set; }

    public DateTime AssignedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ReturnedAt { get; set; }

    [Column(TypeName = "nvarchar(max)")]
    public string? AssignmentNote { get; set; }

    [Column(TypeName = "nvarchar(max)")]
    public string? ReturnNote { get; set; }
}

public sealed class AssignAssetRequest
{
    public int AssetId { get; set; }
    public string RecipientName { get; set; } = string.Empty;
    public string? Department { get; set; }
    public string? AssignmentNote { get; set; }
}

public sealed class ReturnAssetRequest
{
    public string? ReturnNote { get; set; }
}
