using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations
{
    /// <inheritdoc />
    public partial class AddUserAuthenticatorAndSecurityVersion : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<long>(
                name: "LastTwoFactorStep",
                table: "AppUsers",
                type: "bigint",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PendingTwoFactorSecretProtected",
                table: "AppUsers",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "SecurityVersion",
                table: "AppUsers",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "TwoFactorEnabled",
                table: "AppUsers",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "TwoFactorSecretProtected",
                table: "AppUsers",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TwoFactorRecoveryCodesProtected",
                table: "AppUsers",
                type: "nvarchar(max)",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "LastTwoFactorStep",
                table: "AppUsers");

            migrationBuilder.DropColumn(
                name: "PendingTwoFactorSecretProtected",
                table: "AppUsers");

            migrationBuilder.DropColumn(
                name: "SecurityVersion",
                table: "AppUsers");

            migrationBuilder.DropColumn(
                name: "TwoFactorEnabled",
                table: "AppUsers");

            migrationBuilder.DropColumn(
                name: "TwoFactorSecretProtected",
                table: "AppUsers");

            migrationBuilder.DropColumn(
                name: "TwoFactorRecoveryCodesProtected",
                table: "AppUsers");
        }
    }
}
