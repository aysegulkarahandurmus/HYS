using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations
{
    /// <inheritdoc />
    public partial class AddFinanceMovementSchema : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "FinanceDefinitions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Kind = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Code = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    CurrencyCode = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: true),
                    WarehouseId = table.Column<int>(type: "int", nullable: true),
                    InventoryDirection = table.Column<int>(type: "int", nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FinanceDefinitions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FinanceDefinitions_Warehouses_WarehouseId",
                        column: x => x.WarehouseId,
                        principalTable: "Warehouses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "FinanceExchangeRates",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    CurrencyCode = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                    RateDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    BuyRate = table.Column<decimal>(type: "decimal(18,6)", nullable: false),
                    SellRate = table.Column<decimal>(type: "decimal(18,6)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FinanceExchangeRates", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "FinanceMovements",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Number = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    MovementDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                    MovementTime = table.Column<string>(type: "nvarchar(5)", maxLength: 5, nullable: false),
                    CurrentAccountId = table.Column<int>(type: "int", nullable: false),
                    CashDefinitionId = table.Column<int>(type: "int", nullable: false),
                    StatusDefinitionId = table.Column<int>(type: "int", nullable: true),
                    DocumentTypeDefinitionId = table.Column<int>(type: "int", nullable: true),
                    Description = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    DeliveredTo = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                    DeliveredAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    StoneWeight = table.Column<decimal>(type: "decimal(18,4)", nullable: false),
                    BalanceUsd = table.Column<decimal>(type: "decimal(18,4)", nullable: false),
                    BalanceHas = table.Column<decimal>(type: "decimal(18,4)", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FinanceMovements", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FinanceMovements_CurrentAccounts_CurrentAccountId",
                        column: x => x.CurrentAccountId,
                        principalTable: "CurrentAccounts",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FinanceMovements_FinanceDefinitions_CashDefinitionId",
                        column: x => x.CashDefinitionId,
                        principalTable: "FinanceDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FinanceMovements_FinanceDefinitions_DocumentTypeDefinitionId",
                        column: x => x.DocumentTypeDefinitionId,
                        principalTable: "FinanceDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FinanceMovements_FinanceDefinitions_StatusDefinitionId",
                        column: x => x.StatusDefinitionId,
                        principalTable: "FinanceDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "FinanceMovementLines",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    FinanceMovementId = table.Column<int>(type: "int", nullable: false),
                    LineKind = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    MovementTypeDefinitionId = table.Column<int>(type: "int", nullable: true),
                    ItemId = table.Column<int>(type: "int", nullable: true),
                    StoneItemId = table.Column<int>(type: "int", nullable: true),
                    WarehouseId = table.Column<int>(type: "int", nullable: true),
                    InventoryDirection = table.Column<int>(type: "int", nullable: true),
                    InventoryMovementId = table.Column<int>(type: "int", nullable: true),
                    StoneInventoryMovementId = table.Column<int>(type: "int", nullable: true),
                    Quantity = table.Column<decimal>(type: "decimal(18,4)", nullable: false),
                    Unit = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    Milyem = table.Column<decimal>(type: "decimal(18,6)", nullable: false),
                    UnitPrice = table.Column<decimal>(type: "decimal(18,4)", nullable: false),
                    StoneWeight = table.Column<decimal>(type: "decimal(18,4)", nullable: false),
                    CurrencyCode = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                    Debit = table.Column<decimal>(type: "decimal(18,4)", nullable: false),
                    Credit = table.Column<decimal>(type: "decimal(18,4)", nullable: false),
                    IsCalculated = table.Column<bool>(type: "bit", nullable: false),
                    IsCredit = table.Column<bool>(type: "bit", nullable: false),
                    ProjectCode = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    IsMatched = table.Column<bool>(type: "bit", nullable: false),
                    AffectsInventory = table.Column<bool>(type: "bit", nullable: false),
                    SortOrder = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FinanceMovementLines", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FinanceMovementLines_FinanceDefinitions_MovementTypeDefinitionId",
                        column: x => x.MovementTypeDefinitionId,
                        principalTable: "FinanceDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FinanceMovementLines_FinanceMovements_FinanceMovementId",
                        column: x => x.FinanceMovementId,
                        principalTable: "FinanceMovements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_FinanceMovementLines_StockMovements_InventoryMovementId",
                        column: x => x.InventoryMovementId,
                        principalTable: "StockMovements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FinanceMovementLines_StockMovements_StoneInventoryMovementId",
                        column: x => x.StoneInventoryMovementId,
                        principalTable: "StockMovements",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FinanceMovementLines_Items_ItemId",
                        column: x => x.ItemId,
                        principalTable: "Items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FinanceMovementLines_Items_StoneItemId",
                        column: x => x.StoneItemId,
                        principalTable: "Items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_FinanceMovementLines_Warehouses_WarehouseId",
                        column: x => x.WarehouseId,
                        principalTable: "Warehouses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_FinanceDefinitions_Kind_Code",
                table: "FinanceDefinitions",
                columns: new[] { "Kind", "Code" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_FinanceDefinitions_WarehouseId",
                table: "FinanceDefinitions",
                column: "WarehouseId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceExchangeRates_CurrencyCode_RateDate",
                table: "FinanceExchangeRates",
                columns: new[] { "CurrencyCode", "RateDate" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovementLines_FinanceMovementId",
                table: "FinanceMovementLines",
                column: "FinanceMovementId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovementLines_InventoryMovementId",
                table: "FinanceMovementLines",
                column: "InventoryMovementId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovementLines_ItemId",
                table: "FinanceMovementLines",
                column: "ItemId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovementLines_MovementTypeDefinitionId",
                table: "FinanceMovementLines",
                column: "MovementTypeDefinitionId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovementLines_StoneInventoryMovementId",
                table: "FinanceMovementLines",
                column: "StoneInventoryMovementId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovementLines_StoneItemId",
                table: "FinanceMovementLines",
                column: "StoneItemId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovementLines_WarehouseId",
                table: "FinanceMovementLines",
                column: "WarehouseId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovements_CashDefinitionId",
                table: "FinanceMovements",
                column: "CashDefinitionId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovements_CurrentAccountId",
                table: "FinanceMovements",
                column: "CurrentAccountId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovements_DocumentTypeDefinitionId",
                table: "FinanceMovements",
                column: "DocumentTypeDefinitionId");

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovements_Number",
                table: "FinanceMovements",
                column: "Number",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_FinanceMovements_StatusDefinitionId",
                table: "FinanceMovements",
                column: "StatusDefinitionId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "FinanceExchangeRates");

            migrationBuilder.DropTable(
                name: "FinanceMovementLines");

            migrationBuilder.DropTable(
                name: "FinanceMovements");

            migrationBuilder.DropTable(
                name: "FinanceDefinitions");
        }
    }
}
