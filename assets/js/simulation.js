/* ---------------------------------------------------------------------
 * simulation.js — the game engine: portfolio state, trade execution,
 * day-by-day advancement, and the history series that everything else
 * (charts, results, personality scoring) is computed from.
 * ------------------------------------------------------------------- */

const BROKERAGE_RATE = 0.0005; // 0.05% per trade, both directions — a stated, deliberately small simplification

function createSimulation({ market, benchmark, stocks, stockList, startingCapital }) {
  const dates = benchmark.dates;
  const currency = market.currency;

  // Per-symbol date->price lookup with forward-fill, so a stock missing an
  // isolated trading day (rare) never breaks valuation on that day.
  const priceIndex = {};
  stockList.forEach((meta) => {
    const s = stocks[meta.symbol];
    const map = new Map();
    for (let i = 0; i < s.dates.length; i++) map.set(s.dates[i], s.closes[i]);
    priceIndex[meta.symbol] = map;
  });

  function priceOn(symbol, dayIdx) {
    const map = priceIndex[symbol];
    // Walk backward from dayIdx to the nearest date this symbol actually has
    // a price for (handles both leading gaps and isolated missing days).
    for (let i = dayIdx; i >= 0; i--) {
      const p = map.get(dates[i]);
      if (p !== undefined) return p;
    }
    return null;
  }

  const state = {
    dayIndex: 0,
    cash: startingCapital,
    holdings: {}, // symbol -> shares
    trades: [], // { dayIndex, date, type, symbol, shares, price, value, fee }
    portfolioHistory: [], // value per day, index-aligned to `dates`
    benchmarkHistory: [], // same starting capital, indexed to benchmark's own return
    cashFractionHistory: [],
  };

  function portfolioValueAt(dayIdx) {
    let v = state.cash;
    for (const [symbol, shares] of Object.entries(state.holdings)) {
      if (shares <= 0) continue;
      const p = priceOn(symbol, dayIdx);
      if (p !== null) v += shares * p;
    }
    return v;
  }

  function recordDay(dayIdx) {
    const pv = portfolioValueAt(dayIdx);
    state.portfolioHistory[dayIdx] = pv;
    state.benchmarkHistory[dayIdx] = startingCapital * (benchmark.closes[dayIdx] / benchmark.closes[0]);
    state.cashFractionHistory[dayIdx] = pv > 0 ? state.cash / pv : 1;
  }

  recordDay(0);

  function maxAffordableShares(symbol) {
    const p = priceOn(symbol, state.dayIndex);
    if (!p) return 0;
    const costPerShare = p * (1 + BROKERAGE_RATE);
    return Math.floor((state.cash / costPerShare) * 1e6) / 1e6;
  }

  function buy(symbol, shares) {
    if (shares <= 0) return { ok: false, reason: 'Enter a positive number of shares.' };
    const p = priceOn(symbol, state.dayIndex);
    if (p === null) return { ok: false, reason: 'No price available for this date.' };
    const cost = shares * p;
    const fee = cost * BROKERAGE_RATE;
    const total = cost + fee;
    if (total > state.cash + 1e-6) return { ok: false, reason: 'Not enough cash for this trade.' };
    state.cash -= total;
    state.holdings[symbol] = (state.holdings[symbol] || 0) + shares;
    state.trades.push({ dayIndex: state.dayIndex, date: dates[state.dayIndex], type: 'buy', symbol, shares, price: p, value: cost, fee });
    recordDay(state.dayIndex);
    return { ok: true };
  }

  function sell(symbol, shares) {
    if (shares <= 0) return { ok: false, reason: 'Enter a positive number of shares.' };
    const held = state.holdings[symbol] || 0;
    if (shares > held + 1e-6) return { ok: false, reason: 'You don\'t own that many shares.' };
    const p = priceOn(symbol, state.dayIndex);
    if (p === null) return { ok: false, reason: 'No price available for this date.' };
    const proceeds = shares * p;
    const fee = proceeds * BROKERAGE_RATE;
    state.cash += proceeds - fee;
    state.holdings[symbol] = held - shares;
    if (state.holdings[symbol] <= 1e-9) delete state.holdings[symbol];
    state.trades.push({ dayIndex: state.dayIndex, date: dates[state.dayIndex], type: 'sell', symbol, shares, price: p, value: proceeds, fee });
    recordDay(state.dayIndex);
    return { ok: true };
  }

  function advanceDay(steps = 1) {
    const before = state.dayIndex;
    state.dayIndex = Math.min(dates.length - 1, state.dayIndex + steps);
    for (let i = before + 1; i <= state.dayIndex; i++) recordDay(i);
    return state.dayIndex;
  }

  function jumpToEnd() { return advanceDay(dates.length - 1 - state.dayIndex); }

  function isFinished() { return state.dayIndex >= dates.length - 1; }

  function currentDate() { return dates[state.dayIndex]; }

  function holdingsSnapshot() {
    return Object.entries(state.holdings)
      .filter(([, shares]) => shares > 1e-9)
      .map(([symbol, shares]) => {
        const meta = stockList.find((s) => s.symbol === symbol);
        const price = priceOn(symbol, state.dayIndex);
        return { symbol, name: meta ? meta.name : symbol, shares, price, value: price !== null ? price * shares : null };
      });
  }

  return {
    dates, currency, market, stockList, startingCapital,
    state, priceOn, maxAffordableShares, buy, sell, advanceDay, jumpToEnd,
    isFinished, currentDate, portfolioValueAt, holdingsSnapshot,
  };
}
