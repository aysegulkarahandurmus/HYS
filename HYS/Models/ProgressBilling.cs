using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace HYS.Models;

public sealed class ProgressBilling
{
    public int Id { get; set; }

    [Required, MaxLength(40)]
    public string DocumentNo { get; set; } = string.Empty;

    public int ContractId { get; set; }
    public SalesContract Contract { get; set; } = null!;
    public DateTime DocumentDate { get; set; } = DateTime.UtcNow;
    public DateTime PeriodStart { get; set; }
    public DateTime PeriodEnd { get; set; }

    [Required, MaxLength(20)]
    public string Status { get; set; } = "Draft";

    [Column(TypeName = "decimal(18,2)")]
    public decimal TotalAmount { get; set; }

    public string? Note { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ApprovedAt { get; set; }
    public List<ProgressBillingLine> Lines { get; set; } = [];
}

public sealed class ProgressBillingLine
{
    public int Id { get; set; }
    public int ProgressBillingId { get; set; }
    public ProgressBilling ProgressBilling { get; set; } = null!;

    [Required, MaxLength(40)]
    public string PriceCode { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string Description { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Unit { get; set; } = string.Empty;

    [Column(TypeName = "decimal(18,4)")]
    public decimal Quantity { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal UnitPrice { get; set; }

    [Column(TypeName = "decimal(18,2)")]
    public decimal LineAmount { get; set; }
}

public sealed class SaveProgressBillingRequest
{
    public string DocumentNo { get; set; } = string.Empty;
    public int ContractId { get; set; }
    public DateTime DocumentDate { get; set; }
    public DateTime PeriodStart { get; set; }
    public DateTime PeriodEnd { get; set; }
    public string? Note { get; set; }
    public List<ProgressBillingLineRequest> Lines { get; set; } = [];
}

public sealed class ProgressBillingLineRequest
{
    public int UnitPriceId { get; set; }
    public decimal Quantity { get; set; }
}
