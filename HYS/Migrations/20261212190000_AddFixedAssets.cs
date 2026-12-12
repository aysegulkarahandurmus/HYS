using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations;

public partial class AddFixedAssets : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "FixedAssets",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false).Annotation("SqlServer:Identity", "1, 1"),
                Code = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                Category = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                Brand = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                Model = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                SerialNumber = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                PurchaseDate = table.Column<DateTime>(type: "datetime2", nullable: true),
                PurchaseCost = table.Column<decimal>(type: "decimal(18,2)", nullable: true),
                Description = table.Column<string>(type: "nvarchar(max)", nullable: true),
                IsActive = table.Column<bool>(type: "bit", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
            },
            constraints: table => table.PrimaryKey("PK_FixedAssets", x => x.Id));

        migrationBuilder.CreateIndex(name: "IX_FixedAssets_Code", table: "FixedAssets", column: "Code", unique: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.DropTable(name: "FixedAssets");
}
