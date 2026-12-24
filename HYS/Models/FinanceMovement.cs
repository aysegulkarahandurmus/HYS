using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace HYS.Models;

public sealed class FinanceMovement
{
    public int Id { get; set; }

    [MaxLength(40)]
    public string Number { get; set; } = string.Empty;

    public DateTime MovementDate { get; set; }

    [MaxLength(5)]
    public string MovementTime { get; set; } = string.Empty;

    public int CurrentAccountId { get; set; }
    public CurrentAccount CurrentAccount { get; set; } = null!;

    public int CashDefinitionId { get; set; }
    public FinanceDefinition CashDefinition { get; set; } = null!;

    public int? StatusDefinitionId { get; set; }
    public FinanceDefinition? StatusDefinition { get; set; }

    public int? DocumentTypeDefinitionId { get; set; }
    public FinanceDefinition? DocumentTypeDefinition { get; set; }

    [MaxLength(2000)]
    public string? Description { get; set; }

    [MaxLength(150)]
    public string? DeliveredTo { get; set; }

    public DateTime? DeliveredAt { get; set; }

    [Column(TypeName = "decimal(18,4)")]
    public decimal StoneWeight { get; set; }

    [Column(TypeName = "decimal(18,4)")]
    public decimal BalanceUsd { get; set; }

    [Column(TypeName = "decimal(18,4)")]
    public decimal BalanceHas { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public List<FinanceMovementLine> Lines { get; set; } = [];
}

public sealed class FinanceMovementLine
{
    public int Id { get; set; }

    public int FinanceMovementId { get; set; }
    public FinanceMovement FinanceMovement { get; set; } = null!;

    [MaxLength(20)]
    public string LineKind { get; set; } = "financial";

    public int? MovementTypeDefinitionId { get; set; }
    public FinanceDefinition? MovementTypeDefinition { get; set; }

    public int? ItemId { get; set; }
    public Item? Item { get; set; }

    public int? StoneItemId { get; set; }
    public Item? StoneItem { get; set; }

    public int? WarehouseId { get; set; }
    public Warehouse? Warehouse { get; set; }

    public ItemMovementType? InventoryDirection { get; set; }

    public int? InventoryMovementId { get; set; }
    public ItemMovement? InventoryMovement { get; set; }

    public int? StoneInventoryMovementId { get; set; }
    public ItemMovement? StoneInventoryMovement { get; set; }

    [Column(TypeName = "decimal(18,4)")]
    public decimal Quantity { get; set; }

    [MaxLength(30)]
    public string Unit { get; set; } = string.Empty;

    [Column(TypeName = "decimal(18,6)")]
    public decimal Milyem { get; set; } = 1;

    [Column(TypeName = "decimal(18,4)")]
    public decimal UnitPrice { get; set; }

    [Column(TypeName = "decimal(18,4)")]
    public decimal StoneWeight { get; set; }

    [MaxLength(3)]
    public string CurrencyCode { get; set; } = "TRY";

    [Column(TypeName = "decimal(18,4)")]
    public decimal Debit { get; set; }

    [Column(TypeName = "decimal(18,4)")]
    public decimal Credit { get; set; }

    public bool IsCalculated { get; set; }

    public bool IsCredit { get; set; }

    [MaxLength(100)]
    public string? ProjectCode { get; set; }

    [MaxLength(500)]
    public string? Description { get; set; }

    public bool IsMatched { get; set; }

    public bool AffectsInventory { get; set; }

    public int SortOrder { get; set; }
}
