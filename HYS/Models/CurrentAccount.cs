using System.ComponentModel.DataAnnotations;

namespace HYS.Models;

public sealed class CurrentAccount
{
    public int Id { get; set; }

    [Required, MaxLength(40)]
    public string Code { get; set; } = string.Empty;

    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    public int? TypeId { get; set; }
    public CurrentDefinition? Type { get; set; }

    public int? CategoryId { get; set; }
    public CurrentDefinition? Category { get; set; }

    public int? PaymentMethodId { get; set; }
    public CurrentDefinition? PaymentMethod { get; set; }

    public int? PaymentTermId { get; set; }
    public CurrentDefinition? PaymentTerm { get; set; }

    [MaxLength(30)]
    public string? TaxNumber { get; set; }

    [MaxLength(100)]
    public string? TaxOffice { get; set; }

    [MaxLength(40)]
    public string? Phone1 { get; set; }

    [MaxLength(40)]
    public string? Phone2 { get; set; }

    [MaxLength(40)]
    public string? FaxNumber { get; set; }

    [MaxLength(254)]
    public string? Email { get; set; }

    [MaxLength(500)]
    public string? Address { get; set; }

    [MaxLength(100)]
    public string? Country { get; set; }

    [MaxLength(100)]
    public string? City { get; set; }

    [MaxLength(100)]
    public string? District { get; set; }

    [MaxLength(150)]
    public string? ResponsibleName { get; set; }

    [MaxLength(100)]
    public string? Section { get; set; }

    public bool IsActive { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
