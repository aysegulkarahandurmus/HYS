using HYS.Models;

namespace HYS.Services;

public sealed record FinanceCurrencyBalance(string CurrencyCode, decimal Debit, decimal Credit, decimal Balance);

public sealed record FinanceBalanceSummary(
    IReadOnlyList<FinanceCurrencyBalance> Currencies,
    decimal BalanceTry,
    decimal BalanceUsd,
    decimal BalanceHas);

public static class FinanceCalculationService
{
    public static FinanceBalanceSummary CalculateBalances(
        IEnumerable<FinanceMovementLine> lines,
        IReadOnlyDictionary<string, decimal> buyRates)
    {
        var normalizedRates = buyRates.ToDictionary(
            pair => NormalizeCurrencyCode(pair.Key),
            pair => pair.Value,
            StringComparer.OrdinalIgnoreCase);
        var balances = lines
            .GroupBy(line => NormalizeCurrencyCode(line.CurrencyCode), StringComparer.OrdinalIgnoreCase)
            .Select(group =>
            {
                var debit = group.Sum(line => line.Debit);
                var credit = group.Sum(line => line.Credit);
                return new FinanceCurrencyBalance(group.Key, debit, credit, debit - credit);
            })
            .OrderBy(balance => balance.CurrencyCode, StringComparer.Ordinal)
            .ToArray();

        var balanceTry = balances.Sum(balance =>
            balance.Balance * GetBuyRate(balance.CurrencyCode, normalizedRates));
        var balanceUsd = balanceTry / GetBuyRate("USD", normalizedRates);
        var balanceHas = balanceTry / GetBuyRate("ALTIN", normalizedRates);

        return new FinanceBalanceSummary(
            balances,
            Round(balanceTry),
            Round(balanceUsd),
            Round(balanceHas));
    }

    public static decimal CalculateLineAmount(
        string lineKind,
        bool isCredit,
        decimal quantity,
        decimal unitPrice,
        decimal milyem,
        decimal stoneWeight,
        bool hasStoneItem)
    {
        if (quantity < 0 || unitPrice < 0 || milyem < 0 || stoneWeight < 0)
            throw new ArgumentOutOfRangeException(nameof(quantity), "Miktar, fiyat, milyem ve taş ağırlığı negatif olamaz.");

        var netQuantity = hasStoneItem ? quantity - stoneWeight : quantity;
        if (netQuantity < 0)
            throw new ArgumentOutOfRangeException(nameof(stoneWeight), "Taş ağırlığı miktarı aşamaz.");

        var normalizedKind = lineKind.Trim().ToLowerInvariant();
        var amount = normalizedKind switch
        {
            "labor" => netQuantity * unitPrice * milyem,
            "stone-issue" when isCredit => netQuantity * unitPrice * milyem,
            "stock" or "stone-issue" => netQuantity * unitPrice,
            _ => throw new ArgumentException("Hesaplanabilir satır türü seçilmelidir.", nameof(lineKind)),
        };

        return Round(amount);
    }

    public static string NormalizeCurrencyCode(string? currencyCode) =>
        string.Equals(currencyCode?.Trim(), "HAS", StringComparison.OrdinalIgnoreCase)
            ? "ALTIN"
            : currencyCode?.Trim().ToUpperInvariant() ?? string.Empty;

    private static decimal GetBuyRate(string currencyCode, IReadOnlyDictionary<string, decimal> rates)
    {
        var normalizedCode = NormalizeCurrencyCode(currencyCode);
        if (normalizedCode == "TRY") return 1m;
        if (!rates.TryGetValue(normalizedCode, out var rate) || rate <= 0)
            throw new InvalidOperationException($"{normalizedCode} için geçerli alış kuru bulunamadı.");
        return rate;
    }

    private static decimal Round(decimal amount) => decimal.Round(amount, 2, MidpointRounding.AwayFromZero);
}
