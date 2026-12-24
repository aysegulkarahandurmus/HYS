using HYS.Models;
using HYS.Services;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace HYS.Tests;

[TestClass]
public sealed class FinanceCalculationTests
{
    [TestMethod]
    public void BalancesAreConvertedThroughTryAndHasAliasUsesAltinRate()
    {
        var summary = FinanceCalculationService.CalculateBalances(
            [
                new FinanceMovementLine { CurrencyCode = "TRY", Debit = 140 },
                new FinanceMovementLine { CurrencyCode = "USD", Credit = 4 },
                new FinanceMovementLine { CurrencyCode = "HAS", Credit = 1 },
            ],
            new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase)
            {
                ["USD"] = 20,
                ["ALTIN"] = 40,
            });

        Assert.AreEqual(20m, summary.BalanceTry);
        Assert.AreEqual(1m, summary.BalanceUsd);
        Assert.AreEqual(0.5m, summary.BalanceHas);
        Assert.AreEqual("ALTIN", summary.Currencies.Single(balance => balance.CurrencyCode == "ALTIN").CurrencyCode);
    }

    [TestMethod]
    public void LaborAndStoneIssueAmountsUseLegacyWeightRules()
    {
        Assert.AreEqual(
            28.8m,
            FinanceCalculationService.CalculateLineAmount("labor", false, 10, 4, 0.9m, 2, true));
        Assert.AreEqual(
            36m,
            FinanceCalculationService.CalculateLineAmount("stone-issue", true, 10, 4, 0.9m, 0, false));
        Assert.AreEqual(
            40m,
            FinanceCalculationService.CalculateLineAmount("stone-issue", false, 10, 4, 0.9m, 0, false));
    }

    [TestMethod]
    public void CalculationsRejectMissingRatesAndStoneWeightAboveQuantity()
    {
        Assert.ThrowsException<InvalidOperationException>(() =>
            FinanceCalculationService.CalculateBalances(
                [new FinanceMovementLine { CurrencyCode = "EUR", Debit = 10 }],
                new Dictionary<string, decimal>()));
        Assert.ThrowsException<ArgumentOutOfRangeException>(() =>
            FinanceCalculationService.CalculateLineAmount("labor", false, 1, 10, 1, 2, true));
    }

}
