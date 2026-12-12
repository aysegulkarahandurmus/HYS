using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace HYS.Models;

public sealed class SalesContract
{
    public int Id { get; set; }

    [Required, MaxLength(40)]
    public string Number { get; set; } = string.Empty;

    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [Required, MaxLength(150)]
    public string CustomerName { get; set; } = string.Empty;

    public DateTime StartDate { get; set; }
    public DateTime? EndDate { get; set; }

    [Required, MaxLength(3)]
    public string CurrencyCode { get; set; } = "TRY";

    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public List<ContractUnitPrice> UnitPrices { get; set; } = [];
}

public sealed class ContractUnitPrice
{
    public int Id { get; set; }
    public int ContractId { get; set; }
    public SalesContract Contract { get; set; } = null!;

    [Required, MaxLength(40)]
    public string Code { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string Description { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Unit { get; set; } = "Adet";

    [Column(TypeName = "decimal(18,2)")]
    public decimal UnitPrice { get; set; }
}

public sealed class SaveSalesContractRequest
{
    public string Number { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string CustomerName { get; set; } = string.Empty;
    public DateTime StartDate { get; set; }
    public DateTime? EndDate { get; set; }
    public string CurrencyCode { get; set; } = "TRY";
    public bool IsActive { get; set; } = true;
    public List<SaveContractPriceRequest> UnitPrices { get; set; } = [];
}

public sealed class SaveContractPriceRequest
{
    public int? Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Unit { get; set; } = "Adet";
    public decimal UnitPrice { get; set; }
}
