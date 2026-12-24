using HYS.Data;
using HYS.Models;
using HYS.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.ComponentModel.DataAnnotations;

namespace HYS.Controllers;

[ApiController]
[Route("api/finance-rates")]
public sealed class FinanceRatesController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IEnumerable<FinanceExchangeRate>>> GetAll(CancellationToken cancellationToken) =>
        Ok(await db.FinanceExchangeRates
            .AsNoTracking()
            .OrderByDescending(rate => rate.RateDate)
            .ThenBy(rate => rate.CurrencyCode)
            .ToListAsync(cancellationToken));

    [HttpPost]
    public async Task<ActionResult<FinanceExchangeRate>> Create(
        [FromBody] SaveFinanceExchangeRateRequest request,
        CancellationToken cancellationToken)
    {
        var (currencyCode, rateDate, error) = await ValidateAsync(request, cancellationToken);
        if (error is not null) return BadRequest(error);
        if (await db.FinanceExchangeRates.AnyAsync(
                rate => rate.CurrencyCode == currencyCode && rate.RateDate == rateDate,
                cancellationToken))
            return Conflict("Bu para birimi için bu tarihte kur zaten tanımlı.");

        var rate = new FinanceExchangeRate
        {
            CurrencyCode = currencyCode!,
            RateDate = rateDate,
            BuyRate = request.BuyRate,
            SellRate = request.SellRate,
        };
        db.FinanceExchangeRates.Add(rate);
        await db.SaveChangesAsync(cancellationToken);
        return CreatedAtAction(nameof(GetAll), new { id = rate.Id }, rate);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<FinanceExchangeRate>> Update(
        int id,
        [FromBody] SaveFinanceExchangeRateRequest request,
        CancellationToken cancellationToken)
    {
        var rate = await db.FinanceExchangeRates.FindAsync([id], cancellationToken);
        if (rate is null) return NotFound("Döviz kuru bulunamadı.");

        var (currencyCode, rateDate, error) = await ValidateAsync(request, cancellationToken);
        if (error is not null) return BadRequest(error);
        if (await db.FinanceExchangeRates.AnyAsync(
                item => item.CurrencyCode == currencyCode && item.RateDate == rateDate && item.Id != id,
                cancellationToken))
            return Conflict("Bu para birimi için bu tarihte kur zaten tanımlı.");

        rate.CurrencyCode = currencyCode!;
        rate.RateDate = rateDate;
        rate.BuyRate = request.BuyRate;
        rate.SellRate = request.SellRate;
        await db.SaveChangesAsync(cancellationToken);
        return Ok(rate);
    }

    private async Task<(string? CurrencyCode, DateTime RateDate, string? Error)> ValidateAsync(
        SaveFinanceExchangeRateRequest request,
        CancellationToken cancellationToken)
    {
        var currencyCode = request.CurrencyCode?.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(currencyCode) || currencyCode.Length != 3)
            return (null, default, "Üç harfli para birimi kodu seçilmelidir.");
        if (request.BuyRate <= 0 || request.SellRate <= 0)
            return (null, default, "Alış ve satış kuru sıfırdan büyük olmalıdır.");
        if (request.RateDate == default)
            return (null, default, "Kur tarihi zorunludur.");
        var normalizedCurrencyCode = FinanceCalculationService.NormalizeCurrencyCode(currencyCode);
        if (!await db.FinanceDefinitions.AnyAsync(
                definition => definition.Kind == FinanceDefinitionKinds.Currency &&
                    definition.IsActive &&
                    (definition.Code == currencyCode || definition.Code == normalizedCurrencyCode ||
                        (normalizedCurrencyCode == "ALTIN" && definition.Code == "HAS")),
                cancellationToken))
            return (null, default, "Etkin bir para birimi tanımı seçilmelidir.");

        return (currencyCode, request.RateDate.Date, null);
    }
}

public sealed record SaveFinanceExchangeRateRequest(
    [property: Required, StringLength(3, MinimumLength = 3)] string? CurrencyCode,
    DateTime RateDate,
    decimal BuyRate,
    decimal SellRate);
