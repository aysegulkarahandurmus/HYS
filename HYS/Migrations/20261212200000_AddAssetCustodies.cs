using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations;

public partial class AddAssetCustodies : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "AssetCustodies",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false).Annotation("SqlServer:Identity", "1, 1"),
                AssetId = table.Column<int>(type: "int", nullable: false),
                RecipientName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                Department = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                AssignedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                ReturnedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                AssignmentNote = table.Column<string>(type: "nvarchar(max)", nullable: true),
                ReturnNote = table.Column<string>(type: "nvarchar(max)", nullable: true),
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AssetCustodies", x => x.Id);
                table.ForeignKey(
                    name: "FK_AssetCustodies_FixedAssets_AssetId",
                    column: x => x.AssetId,
                    principalTable: "FixedAssets",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_AssetCustodies_AssetId",
            table: "AssetCustodies",
            column: "AssetId",
            unique: true,
            filter: "[ReturnedAt] IS NULL");
    }

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.DropTable(name: "AssetCustodies");
}
