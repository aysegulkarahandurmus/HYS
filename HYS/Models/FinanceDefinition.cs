using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace HYS.Models;

public static class FinanceDefinitionKinds
{
    public const string Bank = "bank";
    public const string ExchangeOffice = "exchange-office";
    public const string Currency = "currency";
    public const string DocumentType = "document-type";
    public const string FinanceProcessMovement = "finance-process-movement";
    public const string MovementType = "movement-type";
    public const string WorkCodeScope = "work-code-scope";
    public const string ProcessType = "process-type";
    public const string Card = "card";
    public const string Cash = "cash";
    public const string Country = "country";
    public const string Status = "status";

    public static readonly string[] All =
    [
        Bank,
        ExchangeOffice,
        Currency,
        DocumentType,
        FinanceProcessMovement,
        MovementType,
        WorkCodeScope,
        ProcessType,
        Card,
        Cash,
        Country,
        Status,
    ];
}

public sealed class FinanceDefinition
{
    public int Id { get; set; }

    [MaxLength(40)]
    public string Kind { get; set; } = string.Empty;

    [MaxLength(40)]
    public string Code { get; set; } = string.Empty;

    [MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(3)]
    public string? CurrencyCode { get; set; }

    public int? WarehouseId { get; set; }

    [ForeignKey(nameof(WarehouseId))]
    public Warehouse? Warehouse { get; set; }

    public ItemMovementType? InventoryDirection { get; set; }

    public bool IsActive { get; set; } = true;

    public bool IsDefault { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public sealed class FinanceExchangeRate
{
    public int Id { get; set; }

    [MaxLength(3)]
    public string CurrencyCode { get; set; } = string.Empty;

    public DateTime RateDate { get; set; }

    [Column(TypeName = "decimal(18,6)")]
    public decimal BuyRate { get; set; }

    [Column(TypeName = "decimal(18,6)")]
    public decimal SellRate { get; set; }
}
