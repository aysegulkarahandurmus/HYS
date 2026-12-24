using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace HYS.Models;

public sealed class FixedAsset
{
    public int Id { get; set; }

    [Required, MaxLength(40)]
    public string Code { get; set; } = string.Empty;

    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [Required, MaxLength(80)]
    public string Category { get; set; } = "Genel";

    [MaxLength(100)]
    public string? Brand { get; set; }

    [MaxLength(100)]
    public string? Model { get; set; }

    [MaxLength(100)]
    public string? SerialNumber { get; set; }

    [MaxLength(50)]
    public string? PlateNumber { get; set; }

    [MaxLength(150)]
    public string? OwnerName { get; set; }

    public int? CurrentId { get; set; }
    public CurrentAccount? OwnerCurrent { get; set; }

    [MaxLength(100)]
    public string? ChassisNumber { get; set; }

    [MaxLength(100)]
    public string? EngineNumber { get; set; }

    [MaxLength(80)]
    public string? Color { get; set; }

    [MaxLength(100)]
    public string? ResponsibleName { get; set; }

    [MaxLength(40)]
    public string? ResponsiblePhone { get; set; }

    public bool RequiresMaintenance { get; set; }

    public DateTime? PurchaseDate { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal? PurchaseCost { get; set; }

    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
