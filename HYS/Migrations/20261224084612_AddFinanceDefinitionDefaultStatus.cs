using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations
{
    /// <inheritdoc />
    public partial class AddFinanceDefinitionDefaultStatus : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsDefault",
                table: "FinanceDefinitions",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_FinanceDefinitions_Kind",
                table: "FinanceDefinitions",
                column: "Kind",
                unique: true,
                filter: "[Kind] = 'status' AND [IsDefault] = 1");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_FinanceDefinitions_Kind",
                table: "FinanceDefinitions");

            migrationBuilder.DropColumn(
                name: "IsDefault",
                table: "FinanceDefinitions");
        }
    }
}
