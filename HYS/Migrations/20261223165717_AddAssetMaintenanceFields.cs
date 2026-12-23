using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations
{
    /// <inheritdoc />
    public partial class AddAssetMaintenanceFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ChassisNumber",
                table: "FixedAssets",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Color",
                table: "FixedAssets",
                type: "nvarchar(80)",
                maxLength: 80,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EngineNumber",
                table: "FixedAssets",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "OwnerName",
                table: "FixedAssets",
                type: "nvarchar(150)",
                maxLength: 150,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PlateNumber",
                table: "FixedAssets",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "RequiresMaintenance",
                table: "FixedAssets",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ResponsibleName",
                table: "FixedAssets",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ResponsiblePhone",
                table: "FixedAssets",
                type: "nvarchar(40)",
                maxLength: 40,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ChassisNumber",
                table: "FixedAssets");

            migrationBuilder.DropColumn(
                name: "Color",
                table: "FixedAssets");

            migrationBuilder.DropColumn(
                name: "EngineNumber",
                table: "FixedAssets");

            migrationBuilder.DropColumn(
                name: "OwnerName",
                table: "FixedAssets");

            migrationBuilder.DropColumn(
                name: "PlateNumber",
                table: "FixedAssets");

            migrationBuilder.DropColumn(
                name: "RequiresMaintenance",
                table: "FixedAssets");

            migrationBuilder.DropColumn(
                name: "ResponsibleName",
                table: "FixedAssets");

            migrationBuilder.DropColumn(
                name: "ResponsiblePhone",
                table: "FixedAssets");
        }
    }
}
