using HYS.Models;
using Microsoft.EntityFrameworkCore;

namespace HYS.Data;

public static class FinanceDevelopmentSeeder
{
    private static readonly (string Kind, string Code, string Name)[] Definitions =
    [
        (FinanceDefinitionKinds.Bank, "TEST-BANK", "Test Banka"),
        (FinanceDefinitionKinds.ExchangeOffice, "TEST-EXCHANGE", "Test Döviz Bürosu"),
        (FinanceDefinitionKinds.DocumentType, "TEST-DOC", "Test Finans Fişi"),
        (FinanceDefinitionKinds.FinanceProcessMovement, "TEST-FIN-PROCESS", "Test Finans Hareketi"),
        (FinanceDefinitionKinds.WorkCodeScope, "TEST-WORK-SCOPE", "Genel İş Kodu"),
        (FinanceDefinitionKinds.ProcessType, "TEST-PROCESS", "Test İşlem Tipi"),
        (FinanceDefinitionKinds.Card, "TEST-CARD", "Test Kart"),
        (FinanceDefinitionKinds.Country, "TR", "Test Ülke"),
        (FinanceDefinitionKinds.Status, "OPEN", "Açık"),
    ];

    public static async Task SeedAsync(AppDbContext db, CancellationToken cancellationToken = default)
    {
        var warehouse = await db.Warehouses.FirstOrDefaultAsync(
            item => item.Code == "TEST-FIN-WH-001",
            cancellationToken);
        if (warehouse is null)
        {
            warehouse = new Warehouse
            {
                Code = "TEST-FIN-WH-001",
                Name = "Test Finans Deposu",
            };
            db.Warehouses.Add(warehouse);
            await db.SaveChangesAsync(cancellationToken);
        }

        foreach (var (kind, code, name) in Definitions)
            await AddDefinitionIfMissingAsync(db, kind, code, name, null, cancellationToken);

        foreach (var (code, name) in new[]
        {
            ("TRY", "Türk Lirası"),
            ("USD", "ABD Doları"),
            ("HAS", "Has Altın"),
        })
            await AddDefinitionIfMissingAsync(db, FinanceDefinitionKinds.Currency, code, name, null, cancellationToken);

        await AddDefinitionIfMissingAsync(
            db,
            FinanceDefinitionKinds.Cash,
            "TEST-CASH-001",
            "Test Kasa",
            warehouse.Id,
            cancellationToken);
        await AddDefinitionIfMissingAsync(
            db,
            FinanceDefinitionKinds.MovementType,
            "TEST-STOCK-IN",
            "Test Stok Girişi",
            null,
            cancellationToken,
            ItemMovementType.In);
        await AddDefinitionIfMissingAsync(
            db,
            FinanceDefinitionKinds.MovementType,
            "TEST-STOCK-OUT",
            "Test Stok Çıkışı",
            null,
            cancellationToken,
            ItemMovementType.Out);

        var rateDate = DateTime.UtcNow.Date;
        foreach (var (currencyCode, buyRate, sellRate) in new[]
        {
            ("TRY", 1m, 1m),
            ("USD", 2m, 2m),
            ("ALTIN", 3m, 3m),
        })
        {
            if (await db.FinanceExchangeRates.AnyAsync(
                    rate => rate.CurrencyCode == currencyCode && rate.RateDate == rateDate,
                    cancellationToken))
                continue;

            db.FinanceExchangeRates.Add(new FinanceExchangeRate
            {
                CurrencyCode = currencyCode,
                RateDate = rateDate,
                BuyRate = buyRate,
                SellRate = sellRate,
            });
        }

        if (!await db.CurrentAccounts.AnyAsync(item => item.Code == "TEST-FIN-CURRENT-001", cancellationToken))
            db.CurrentAccounts.Add(new CurrentAccount
            {
                Code = "TEST-FIN-CURRENT-001",
                Name = "Test Finans Carisi",
            });

        if (!await db.Items.AnyAsync(item => item.Code == "TEST-FIN-ITEM-001", cancellationToken))
            db.Items.Add(new Item
            {
                Code = "TEST-FIN-ITEM-001",
                Name = "Test Finans Malzemesi",
                Category = "Test",
                Unit = "Adet",
            });

        await db.SaveChangesAsync(cancellationToken);
    }

    private static async Task AddDefinitionIfMissingAsync(
        AppDbContext db,
        string kind,
        string code,
        string name,
        int? warehouseId,
        CancellationToken cancellationToken,
        ItemMovementType? inventoryDirection = null)
    {
        if (await db.FinanceDefinitions.AnyAsync(
                definition => definition.Kind == kind && definition.Code == code,
                cancellationToken))
            return;

        db.FinanceDefinitions.Add(new FinanceDefinition
        {
            Kind = kind,
            Code = code,
            Name = name,
            WarehouseId = warehouseId,
            InventoryDirection = inventoryDirection,
        });
    }
}
