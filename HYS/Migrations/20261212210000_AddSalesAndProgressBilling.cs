using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations;

public partial class AddSalesAndProgressBilling : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "SalesContracts",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false).Annotation("SqlServer:Identity", "1, 1"),
                Number = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                CustomerName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                StartDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                EndDate = table.Column<DateTime>(type: "datetime2", nullable: true),
                CurrencyCode = table.Column<string>(type: "nvarchar(3)", maxLength: 3, nullable: false),
                IsActive = table.Column<bool>(type: "bit", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
            },
            constraints: table => table.PrimaryKey("PK_SalesContracts", x => x.Id));

        migrationBuilder.CreateTable(
            name: "ProgressBillings",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false).Annotation("SqlServer:Identity", "1, 1"),
                DocumentNo = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                ContractId = table.Column<int>(type: "int", nullable: false),
                DocumentDate = table.Column<DateTime>(type: "datetime2", nullable: false),
                PeriodStart = table.Column<DateTime>(type: "datetime2", nullable: false),
                PeriodEnd = table.Column<DateTime>(type: "datetime2", nullable: false),
                Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                TotalAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                Note = table.Column<string>(type: "nvarchar(max)", nullable: true),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ApprovedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ProgressBillings", x => x.Id);
                table.ForeignKey("FK_ProgressBillings_SalesContracts_ContractId", x => x.ContractId, "SalesContracts", "Id", onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "ContractUnitPrices",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false).Annotation("SqlServer:Identity", "1, 1"),
                ContractId = table.Column<int>(type: "int", nullable: false),
                Code = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                Description = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                Unit = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                UnitPrice = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ContractUnitPrices", x => x.Id);
                table.ForeignKey("FK_ContractUnitPrices_SalesContracts_ContractId", x => x.ContractId, "SalesContracts", "Id", onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "ProgressBillingLines",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false).Annotation("SqlServer:Identity", "1, 1"),
                ProgressBillingId = table.Column<int>(type: "int", nullable: false),
                PriceCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                Description = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                Unit = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                Quantity = table.Column<decimal>(type: "decimal(18,4)", nullable: false),
                UnitPrice = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
                LineAmount = table.Column<decimal>(type: "decimal(18,2)", nullable: false),
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_ProgressBillingLines", x => x.Id);
                table.ForeignKey("FK_ProgressBillingLines_ProgressBillings_ProgressBillingId", x => x.ProgressBillingId, "ProgressBillings", "Id", onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(name: "IX_SalesContracts_Number", table: "SalesContracts", column: "Number", unique: true);
        migrationBuilder.CreateIndex(name: "IX_ProgressBillings_ContractId", table: "ProgressBillings", column: "ContractId");
        migrationBuilder.CreateIndex(name: "IX_ProgressBillings_DocumentNo", table: "ProgressBillings", column: "DocumentNo", unique: true);
        migrationBuilder.CreateIndex(name: "IX_ContractUnitPrices_ContractId_Code", table: "ContractUnitPrices", columns: new[] { "ContractId", "Code" }, unique: true);
        migrationBuilder.CreateIndex(name: "IX_ProgressBillingLines_ProgressBillingId", table: "ProgressBillingLines", column: "ProgressBillingId");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "ContractUnitPrices");
        migrationBuilder.DropTable(name: "ProgressBillingLines");
        migrationBuilder.DropTable(name: "ProgressBillings");
        migrationBuilder.DropTable(name: "SalesContracts");
    }
}
