/* ---------------------------------------------------------------------
 * metrics.js — Sharpe ratio, max drawdown, and a rule-based "risk
 * personality" read derived from tracked in-game trading behavior.
 * ------------------------------------------------------------------- */

const MetricsModule = (() => {
  const TRADING_DAYS_YEAR = 252;

  function dailyReturns(values) {
    const rets = [];
    for (let i = 1; i < values.length; i++) {
      if (values[i - 1] > 0) rets.push(values[i] / values[i - 1] - 1);
    }
    return rets;
  }

  /** Annualized Sharpe ratio, rf=0 (a stated simplification, matching the other two dashboards). */
  function sharpeRatio(values) {
    const rets = dailyReturns(values);
    if (rets.length < 2) return null;
    const m = mean(rets);
    const sd = stdDev(rets);
    if (sd === 0) return null;
    return (m / sd) * Math.sqrt(TRADING_DAYS_YEAR);
  }

  /** Max peak-to-trough decline; also returns the window (indices) for reuse as a "stress window". */
  function maxDrawdown(values) {
    let peak = values[0], peakIdx = 0;
    let worst = 0, worstPeakIdx = 0, worstTroughIdx = 0;
    for (let i = 0; i < values.length; i++) {
      if (values[i] > peak) { peak = values[i]; peakIdx = i; }
      const dd = peak > 0 ? values[i] / peak - 1 : 0;
      if (dd < worst) { worst = dd; worstPeakIdx = peakIdx; worstTroughIdx = i; }
    }
    return { maxDrawdown: worst, peakIdx: worstPeakIdx, troughIdx: worstTroughIdx };
  }

  /**
   * Rule-based risk-personality classification from tracked behavior.
   * `behavior`: {
   *   trades: [{ dayIndex, type: 'buy'|'sell', symbol, value }],
   *   cashFractionSeries: number[] (0..1, per sim day),
   *   stressWindow: { peakIdx, troughIdx } (from the benchmark's own max drawdown),
   *   totalDays: number,
   * }
   */
  function classifyPersonality(behavior) {
    const { trades, cashFractionSeries, stressWindow, totalDays } = behavior;
    const tradeCount = trades.length;

    const baselineCash = mean(cashFractionSeries);
    const stressSlice = cashFractionSeries.slice(stressWindow.peakIdx, stressWindow.troughIdx + 1);
    const stressCash = stressSlice.length ? mean(stressSlice) : baselineCash;

    // Did they sell equity specifically during the market's worst drawdown window?
    const sellsDuringStress = trades.filter((t) => t.type === 'sell' && t.dayIndex >= stressWindow.peakIdx && t.dayIndex <= stressWindow.troughIdx).length;
    const buysDuringStress = trades.filter((t) => t.type === 'buy' && t.dayIndex >= stressWindow.peakIdx && t.dayIndex <= stressWindow.troughIdx).length;
    const cashSpikeDuringStress = stressCash - baselineCash; // positive = raised cash during the crash

    const tradesPerHundredDays = totalDays > 0 ? (tradeCount / totalDays) * 100 : 0;

    let type, description;
    if (cashSpikeDuringStress > 0.20 && sellsDuringStress > 0) {
      type = 'Panic Seller';
      description = 'You cut equity exposure sharply during the worst of the drawdown — a common instinct, but historically the days right after the worst ones have driven much of the market\'s long-run return.';
    } else if (tradeCount <= 2) {
      type = 'Buy & Hold';
      description = 'You set your portfolio early and largely let it ride through the scenario, trading rarely if at all — a classic long-horizon, low-friction approach.';
    } else if (tradesPerHundredDays > 8) {
      // Checked before the contrarian rule below: a trader who rebalances
      // constantly regardless of market conditions is "active", not
      // "contrarian", even if a few of their many trades happen to land
      // inside the stress window by coincidence.
      type = 'Active Trader';
      description = 'You rebalanced frequently throughout the scenario rather than sitting still — an engaged, hands-on style regardless of which way the market was moving.';
    } else if (buysDuringStress > 0 && cashSpikeDuringStress <= 0.05) {
      type = 'Aggressive / Contrarian';
      description = 'You added to positions during the downturn rather than retreating — a higher-conviction, higher-risk style that can pay off big when the recovery comes, and hurt badly if it doesn\'t.';
    } else if (baselineCash > 0.35) {
      type = 'Conservative';
      description = 'You kept a meaningful cash cushion throughout rather than staying fully invested — a style that dampens both the drawdowns and the upside.';
    } else {
      type = 'Balanced Investor';
      description = 'You stayed mostly invested with occasional, measured adjustments — steady positioning without dramatic reactions to the market\'s swings.';
    }

    return { type, description, stats: { tradeCount, baselineCashPct: baselineCash, stressCashPct: stressCash, sellsDuringStress, buysDuringStress } };
  }

  return { dailyReturns, sharpeRatio, maxDrawdown, classifyPersonality };
})();
