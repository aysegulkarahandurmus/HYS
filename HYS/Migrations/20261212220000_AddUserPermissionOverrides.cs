using HYS.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace HYS.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261212220000_AddUserPermissionOverrides")]
public sealed class AddUserPermissionOverrides : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "AppUserPermissionOverrides",
            columns: table => new
            {
                UserId = table.Column<int>(type: "int", nullable: false),
                PermissionCode = table.Column<string>(type: "nvarchar(450)", nullable: false),
                IsGranted = table.Column<bool>(type: "bit", nullable: false),
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AppUserPermissionOverrides", x => new { x.UserId, x.PermissionCode });
                table.ForeignKey(
                    name: "FK_AppUserPermissionOverrides_AppPermissions_PermissionCode",
                    column: x => x.PermissionCode,
                    principalTable: "AppPermissions",
                    principalColumn: "Code",
                    onDelete: ReferentialAction.Restrict);
                table.ForeignKey(
                    name: "FK_AppUserPermissionOverrides_AppUsers_UserId",
                    column: x => x.UserId,
                    principalTable: "AppUsers",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex(
            name: "IX_AppUserPermissionOverrides_PermissionCode",
            table: "AppUserPermissionOverrides",
            column: "PermissionCode");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "AppUserPermissionOverrides");
    }
}
