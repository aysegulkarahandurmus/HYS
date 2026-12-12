using HYS.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20261212220300_AddAuditLogs")]
public partial class AddAuditLogs : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "AuditLogs",
            columns: table => new
            {
                Id = table.Column<long>(type: "bigint", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                EntityName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                EntityId = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                Action = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                ChangedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                ChangedByUserId = table.Column<int>(type: "int", nullable: true),
                ChangedByUserName = table.Column<string>(type: "nvarchar(160)", maxLength: 160, nullable: false),
                ChangedFieldsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                OldValuesJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
                NewValuesJson = table.Column<string>(type: "nvarchar(max)", nullable: true),
            },
            constraints: table => table.PrimaryKey("PK_AuditLogs", row => row.Id));

        migrationBuilder.CreateIndex(name: "IX_AuditLogs_ChangedAtUtc", table: "AuditLogs", column: "ChangedAtUtc");
        migrationBuilder.CreateIndex(name: "IX_AuditLogs_EntityName_EntityId", table: "AuditLogs", columns: new[] { "EntityName", "EntityId" });
    }

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.DropTable(name: "AuditLogs");
}
