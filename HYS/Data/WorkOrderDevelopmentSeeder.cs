using HYS.Models;
using Microsoft.EntityFrameworkCore;

namespace HYS.Data;

public static class WorkOrderDevelopmentSeeder
{
    private static readonly (string Kind, string Code, string Name)[] Definitions =
    [
        ("status", "OPEN", "Açık"),
        ("priority", "NORMAL", "Normal"),
        ("type", "MAINTENANCE", "Bakım"),
        ("work-type", "PREVENTIVE", "Periyodik Bakım"),
        ("waiting-reason", "PARTS", "Malzeme Bekleniyor"),
    ];

    public static async Task SeedAsync(AppDbContext db, CancellationToken cancellationToken = default)
    {
        foreach (var (kind, code, name) in Definitions)
        {
            if (await db.WorkOrderDefinitions.AnyAsync(
                    definition => definition.Kind == kind && definition.Code == code,
                    cancellationToken))
                continue;

            db.WorkOrderDefinitions.Add(new WorkOrderDefinition
            {
                Kind = kind,
                Code = code,
                Name = name,
            });
        }

        if (!await db.FixedAssets.AnyAsync(asset => asset.Code == "TEST-VARLIK-001", cancellationToken))
        {
            db.FixedAssets.Add(new FixedAsset
            {
                Code = "TEST-VARLIK-001",
                Name = "Test Bakım Varlığı",
                Category = "Araç",
                Brand = "Test Marka",
                Model = "Test Model",
                PlateNumber = "TEST-001",
                RequiresMaintenance = true,
                IsActive = true,
            });
        }

        await db.SaveChangesAsync(cancellationToken);
    }
}
