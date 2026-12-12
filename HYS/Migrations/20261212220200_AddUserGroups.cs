using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations;

public partial class AddUserGroups : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "AppUserGroups",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false).Annotation("SqlServer:Identity", "1, 1"),
                Name = table.Column<string>(type: "nvarchar(450)", nullable: false),
                RoleId = table.Column<int>(type: "int", nullable: true),
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AppUserGroups", x => x.Id);
                table.ForeignKey("FK_AppUserGroups_AppRoles_RoleId", x => x.RoleId, "AppRoles", "Id", onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateTable(
            name: "AppUserGroupMembers",
            columns: table => new
            {
                GroupId = table.Column<int>(type: "int", nullable: false),
                UserId = table.Column<int>(type: "int", nullable: false),
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AppUserGroupMembers", x => new { x.GroupId, x.UserId });
                table.ForeignKey("FK_AppUserGroupMembers_AppUserGroups_GroupId", x => x.GroupId, "AppUserGroups", "Id", onDelete: ReferentialAction.Cascade);
                table.ForeignKey("FK_AppUserGroupMembers_AppUsers_UserId", x => x.UserId, "AppUsers", "Id", onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateTable(
            name: "AppUserGroupPermissions",
            columns: table => new
            {
                GroupId = table.Column<int>(type: "int", nullable: false),
                PermissionCode = table.Column<string>(type: "nvarchar(450)", nullable: false),
                IsGranted = table.Column<bool>(type: "bit", nullable: false),
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AppUserGroupPermissions", x => new { x.GroupId, x.PermissionCode });
                table.ForeignKey("FK_AppUserGroupPermissions_AppPermissions_PermissionCode", x => x.PermissionCode, "AppPermissions", "Code", onDelete: ReferentialAction.Restrict);
                table.ForeignKey("FK_AppUserGroupPermissions_AppUserGroups_GroupId", x => x.GroupId, "AppUserGroups", "Id", onDelete: ReferentialAction.Cascade);
            });

        migrationBuilder.CreateIndex("IX_AppUserGroups_Name", "AppUserGroups", "Name", unique: true);
        migrationBuilder.CreateIndex("IX_AppUserGroups_RoleId", "AppUserGroups", "RoleId");
        migrationBuilder.CreateIndex("IX_AppUserGroupMembers_UserId", "AppUserGroupMembers", "UserId");
        migrationBuilder.CreateIndex("IX_AppUserGroupPermissions_PermissionCode", "AppUserGroupPermissions", "PermissionCode");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable("AppUserGroupPermissions");
        migrationBuilder.DropTable("AppUserGroupMembers");
        migrationBuilder.DropTable("AppUserGroups");
    }
}
