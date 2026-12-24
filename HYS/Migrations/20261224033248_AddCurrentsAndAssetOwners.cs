using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HYS.Migrations
{
    /// <inheritdoc />
    public partial class AddCurrentsAndAssetOwners : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "CurrentId",
                table: "FixedAssets",
                type: "int",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CurrentDefinitions",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Kind = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Code = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CurrentDefinitions", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "CurrentAccounts",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Code = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    TypeId = table.Column<int>(type: "int", nullable: true),
                    CategoryId = table.Column<int>(type: "int", nullable: true),
                    PaymentMethodId = table.Column<int>(type: "int", nullable: true),
                    PaymentTermId = table.Column<int>(type: "int", nullable: true),
                    TaxNumber = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    TaxOffice = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    Phone1 = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    Phone2 = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    FaxNumber = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    Email = table.Column<string>(type: "nvarchar(254)", maxLength: 254, nullable: true),
                    Address = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    Country = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    City = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    District = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    ResponsibleName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CurrentAccounts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CurrentAccounts_CurrentDefinitions_CategoryId",
                        column: x => x.CategoryId,
                        principalTable: "CurrentDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CurrentAccounts_CurrentDefinitions_PaymentMethodId",
                        column: x => x.PaymentMethodId,
                        principalTable: "CurrentDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CurrentAccounts_CurrentDefinitions_PaymentTermId",
                        column: x => x.PaymentTermId,
                        principalTable: "CurrentDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CurrentAccounts_CurrentDefinitions_TypeId",
                        column: x => x.TypeId,
                        principalTable: "CurrentDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_FixedAssets_CurrentId",
                table: "FixedAssets",
                column: "CurrentId");

            migrationBuilder.CreateIndex(
                name: "IX_CurrentAccounts_CategoryId",
                table: "CurrentAccounts",
                column: "CategoryId");

            migrationBuilder.CreateIndex(
                name: "IX_CurrentAccounts_Code",
                table: "CurrentAccounts",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CurrentAccounts_PaymentMethodId",
                table: "CurrentAccounts",
                column: "PaymentMethodId");

            migrationBuilder.CreateIndex(
                name: "IX_CurrentAccounts_PaymentTermId",
                table: "CurrentAccounts",
                column: "PaymentTermId");

            migrationBuilder.CreateIndex(
                name: "IX_CurrentAccounts_TypeId",
                table: "CurrentAccounts",
                column: "TypeId");

            migrationBuilder.CreateIndex(
                name: "IX_CurrentDefinitions_Kind_Code",
                table: "CurrentDefinitions",
                columns: new[] { "Kind", "Code" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_FixedAssets_CurrentAccounts_CurrentId",
                table: "FixedAssets",
                column: "CurrentId",
                principalTable: "CurrentAccounts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_FixedAssets_CurrentAccounts_CurrentId",
                table: "FixedAssets");

            migrationBuilder.DropTable(
                name: "CurrentAccounts");

            migrationBuilder.DropTable(
                name: "CurrentDefinitions");

            migrationBuilder.DropIndex(
                name: "IX_FixedAssets_CurrentId",
                table: "FixedAssets");

            migrationBuilder.DropColumn(
                name: "CurrentId",
                table: "FixedAssets");
        }
    }
}
