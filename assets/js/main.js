/* ---------------------------------------------------------------------
 * main.js — app wiring: setup screen, gameplay loop, results screen.
 * ------------------------------------------------------------------- */

(function () {
  'use strict';

  Chart.defaults.font.family = '-apple-system, "Segoe UI", system-ui, sans-serif';
  Chart.defaults.color = '#425557';

  const SPEED_MS = { 1: 550, 3: 220, 8: 90 };
  const WEEK_STEPS = 5;

  let selectedScenario = null;
  let selectedMarket = null;
  let sim = null;
  let playTimer = null;
  let currentSpeed = 1;
  let tradeSide = 'buy';

  /* ---------------- Views ---------------- */
  function showView(id) {
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === id));
  }

  /* ---------------- Clock ---------------- */
  function tickClock() { document.getElementById('clock').textContent = new Date().toLocaleTimeString('en-US', { hour12: false }); }
  tickClock();
  setInterval(tickClock, 1000);

  /* ================= SETUP SCREEN ================= */
  function renderScenarioCards() {
    const wrap = document.getElementById('scenario-cards');
    wrap.innerHTML = Object.values(SCENARIOS).map((s) => `
      <button type="button" class="scenario-card" data-scenario="${s.key}">
        <span class="scenario-period">${s.period}</span>
        <h3>${s.label}</h3>
        <p>${s.blurb}</p>
        <div class="scenario-stats">
          <span class="stat-down">${s.statPreview.down} ${s.statPreview.downLabel}</span>
          ${s.statPreview.up ? `<span class="stat-up">${s.statPreview.up} ${s.statPreview.upLabel}</span>` : ''}
        </div>
      </button>`).join('');
    wrap.querySelectorAll('.scenario-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedScenario = btn.dataset.scenario;
        wrap.querySelectorAll('.scenario-card').forEach((b) => b.classList.toggle('selected', b === btn));
        updateStartButton();
      });
    });
  }

  function wireMarketToggle() {
    document.querySelectorAll('#market-toggle button').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedMarket = btn.dataset.market;
        document.querySelectorAll('#market-toggle button').forEach((b) => b.classList.toggle('selected', b === btn));
        const m = MARKETS[selectedMarket];
        document.getElementById('capital-input').value = m.defaultCapital;
        updateStartButton();
      });
    });
  }

  function updateStartButton() {
    const btn = document.getElementById('start-btn');
    const ready = selectedScenario && selectedMarket;
    btn.disabled = !ready;
    btn.textContent = ready ? 'Start simulation →' : 'Select a scenario and market to begin →';
  }

  async function startSimulation() {
    const btn = document.getElementById('start-btn');
    btn.disabled = true;
    btn.textContent = 'Loading historical data…';
    try {
      const market = MARKETS[selectedMarket];
      const { benchmark, stocks, stockList } = await DataModule.loadScenarioMarket(selectedScenario, selectedMarket);
      const startingCapital = clamp(parseFloat(document.getElementById('capital-input').value) || market.defaultCapital, 10000, 1e10);
      sim = createSimulation({ market, benchmark, stocks, stockList, startingCapital });
      sim.scenario = SCENARIOS[selectedScenario];
      initGameScreen();
      showView('view-game');
    } catch (err) {
      btn.textContent = `Failed to load data: ${err.message}. Try again.`;
      btn.disabled = false;
      console.error(err);
    }
  }

  /* ================= GAMEPLAY SCREEN ================= */
  function initGameScreen() {
    ChartsModule.destroyLive();
    stopPlaying();
    populateTradeSymbolSelect();
    document.getElementById('legend-benchmark-label').textContent = sim.market.benchmarkName;
    updateGameUI();
  }

  function populateTradeSymbolSelect() {
    const sel = document.getElementById('trade-symbol');
    sel.innerHTML = sim.stockList.map((s) => `<option value="${s.symbol}">${s.symbol} — ${s.name}</option>`).join('');
  }

  function currentHeadline() {
    const date = sim.currentDate();
    let latest = null;
    for (const h of sim.scenario.headlines) {
      if (h.date <= date) latest = h; else break;
    }
    return latest;
  }

  function updateGameUI() {
    const d = sim.currentDate();
    document.getElementById('sim-date').textContent = fmtDateLong(d);
    const pct = (sim.state.dayIndex / (sim.dates.length - 1)) * 100;
    document.getElementById('sim-progress-fill').style.width = pct.toFixed(1) + '%';
    document.getElementById('sim-progress-label').textContent = `Day ${sim.state.dayIndex} of ${sim.dates.length - 1}`;

    const h = currentHeadline();
    document.getElementById('headline-date').textContent = h ? fmtDateLong(h.date) : '';
    document.getElementById('headline-text').textContent = h ? h.text : 'Simulation starting…';

    const pv = sim.state.portfolioHistory[sim.state.dayIndex];
    const bv = sim.state.benchmarkHistory[sim.state.dayIndex];
    const totalReturn = pv / sim.startingCapital - 1;
    const benchReturn = bv / sim.startingCapital - 1;

    document.getElementById('stat-portfolio-value').textContent = fmtCurrency(pv, sim.currency, 0);
    const trEl = document.getElementById('stat-total-return');
    trEl.textContent = fmtPct(totalReturn, 1);
    trEl.className = 'stat-value ' + (totalReturn >= 0 ? 'up' : 'down');
    const vsEl = document.getElementById('stat-vs-benchmark');
    const vsDiff = totalReturn - benchReturn;
    vsEl.textContent = fmtPct(vsDiff, 1);
    vsEl.className = 'stat-value ' + (vsDiff >= 0 ? 'up' : 'down');
    document.getElementById('stat-cash').textContent = fmtCurrency(sim.state.cash, sim.currency, 0);

    renderHoldingsTable(pv);
    renderTradeLog('trade-log-tbody');
    ChartsModule.renderLive('liveChart', sim);
    updateTradeInfo();

    if (sim.isFinished()) {
      stopPlaying();
      finishGame();
    }
  }

  function renderHoldingsTable(portfolioValue) {
    const tbody = document.getElementById('holdings-tbody');
    const holdings = sim.holdingsSnapshot();
    if (holdings.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-note">All cash — no positions yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = holdings.map((h) => `
      <tr>
        <td>${h.symbol}</td>
        <td>${h.shares.toLocaleString('en-US')}</td>
        <td>${fmtCurrency(h.price, sim.currency, 2)}</td>
        <td>${fmtCurrency(h.value, sim.currency, 0)}</td>
        <td>${fmtPct(h.value / portfolioValue, 1)}</td>
      </tr>`).join('');
  }

  function renderTradeLog(tbodyId) {
    const tbody = document.getElementById(tbodyId);
    if (sim.state.trades.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-note">No trades yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = sim.state.trades.slice().reverse().map((t) => `
      <tr>
        <td>${t.date}</td>
        <td style="color:${t.type === 'buy' ? 'var(--up)' : 'var(--down)'}">${t.type.toUpperCase()}</td>
        <td>${t.symbol}</td>
        <td>${t.shares.toLocaleString('en-US')}</td>
        <td>${fmtCurrency(t.value, sim.currency, 0)}</td>
      </tr>`).join('');
  }

  function updateTradeInfo() {
    const symbol = document.getElementById('trade-symbol').value;
    const info = document.getElementById('trade-info');
    if (!symbol) { info.textContent = ''; return; }
    const price = sim.priceOn(symbol, sim.state.dayIndex);
    if (tradeSide === 'buy') {
      const maxShares = sim.maxAffordableShares(symbol);
      info.textContent = `Price: ${fmtCurrency(price, sim.currency, 2)} · Max affordable: ${Math.floor(maxShares).toLocaleString('en-US')} shares`;
    } else {
      const held = sim.state.holdings[symbol] || 0;
      info.textContent = `Price: ${fmtCurrency(price, sim.currency, 2)} · You own: ${held.toLocaleString('en-US')} shares`;
    }
  }

  function setPlaying(playing) {
    const btn = document.getElementById('play-btn');
    if (playing) {
      btn.textContent = '⏸ Pause';
      playTimer = setInterval(() => {
        sim.advanceDay(1);
        updateGameUI();
      }, SPEED_MS[currentSpeed]);
    } else {
      btn.textContent = '▶ Play';
      if (playTimer) clearInterval(playTimer);
      playTimer = null;
    }
  }
  function stopPlaying() { setPlaying(false); }

  function wireGameControls() {
    document.getElementById('step-btn').addEventListener('click', () => { sim.advanceDay(1); updateGameUI(); });
    document.getElementById('step-week-btn').addEventListener('click', () => { sim.advanceDay(WEEK_STEPS); updateGameUI(); });
    document.getElementById('skip-end-btn').addEventListener('click', () => { sim.jumpToEnd(); updateGameUI(); });
    document.getElementById('play-btn').addEventListener('click', () => {
      const isPlaying = !!playTimer;
      setPlaying(!isPlaying);
    });
    document.querySelectorAll('#speed-select button').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentSpeed = parseInt(btn.dataset.speed, 10);
        document.querySelectorAll('#speed-select button').forEach((b) => b.classList.toggle('selected', b === btn));
        if (playTimer) setPlaying(true); // restart interval at new speed
      });
    });

    document.getElementById('tab-buy').addEventListener('click', () => setTradeSide('buy'));
    document.getElementById('tab-sell').addEventListener('click', () => setTradeSide('sell'));
    document.getElementById('trade-symbol').addEventListener('change', updateTradeInfo);

    document.getElementById('execute-trade-btn').addEventListener('click', () => {
      const symbol = document.getElementById('trade-symbol').value;
      const shares = parseFloat(document.getElementById('trade-shares').value);
      const msg = document.getElementById('trade-message');
      if (!symbol || !shares || shares <= 0) {
        msg.textContent = 'Enter a valid number of shares.';
        msg.style.color = 'var(--down)';
        return;
      }
      const result = tradeSide === 'buy' ? sim.buy(symbol, shares) : sim.sell(symbol, shares);
      if (result.ok) {
        msg.textContent = `${tradeSide === 'buy' ? 'Bought' : 'Sold'} ${shares} ${symbol}.`;
        msg.style.color = 'var(--up)';
        document.getElementById('trade-shares').value = '';
        updateGameUI();
      } else {
        msg.textContent = result.reason;
        msg.style.color = 'var(--down)';
      }
    });
  }

  function setTradeSide(side) {
    tradeSide = side;
    document.getElementById('tab-buy').classList.toggle('selected', side === 'buy');
    document.getElementById('tab-sell').classList.toggle('selected', side === 'sell');
    updateTradeInfo();
  }

  /* ================= RESULTS SCREEN ================= */
  function finishGame() {
    const pv = sim.state.portfolioHistory;
    const bv = sim.state.benchmarkHistory;
    const totalReturn = pv[pv.length - 1] / sim.startingCapital - 1;
    const benchReturn = bv[bv.length - 1] / sim.startingCapital - 1;
    const sharpe = MetricsModule.sharpeRatio(pv);
    const dd = MetricsModule.maxDrawdown(pv);
    const benchDd = MetricsModule.maxDrawdown(bv);
    const totalFees = sim.state.trades.reduce((s, t) => s + t.fee, 0);

    const personality = MetricsModule.classifyPersonality({
      trades: sim.state.trades,
      cashFractionSeries: sim.state.cashFractionHistory,
      stressWindow: { peakIdx: benchDd.peakIdx, troughIdx: benchDd.troughIdx },
      totalDays: sim.dates.length,
    });

    const heroEl = document.getElementById('result-total-return');
    heroEl.textContent = fmtPct(totalReturn, 1);
    heroEl.className = 'result-value ' + (totalReturn >= 0 ? 'up' : 'down');
    document.getElementById('result-sub').textContent =
      `${fmtCurrency(sim.startingCapital, sim.currency, 0)} → ${fmtCurrency(pv[pv.length - 1], sim.currency, 0)} over ${sim.scenario.label}`;

    document.getElementById('personality-badge').textContent = personality.type;
    document.getElementById('personality-desc').textContent = personality.description;

    document.getElementById('res-final-value').textContent = fmtCurrency(pv[pv.length - 1], sim.currency, 0);
    const benchEl = document.getElementById('res-benchmark-return');
    benchEl.textContent = fmtPct(benchReturn, 1);
    benchEl.className = 'stat-value ' + (benchReturn >= 0 ? 'up' : 'down');
    document.getElementById('res-sharpe').textContent = sharpe === null ? '—' : sharpe.toFixed(2);
    document.getElementById('res-drawdown').textContent = fmtPct(dd.maxDrawdown, 1);
    document.getElementById('res-trades').textContent = sim.state.trades.length;
    document.getElementById('res-fees').textContent = fmtCurrency(totalFees, sim.currency, 0);

    document.getElementById('legend-benchmark-label-2').textContent = sim.market.benchmarkName;
    ChartsModule.renderResults('resultsChart', sim);
    renderTradeLog('result-trade-log-tbody');

    showView('view-results');
  }

  document.getElementById('play-again-btn').addEventListener('click', () => {
    ChartsModule.destroyLive();
    sim = null;
    showView('view-setup');
  });

  /* ================= Init ================= */
  document.getElementById('start-btn').addEventListener('click', startSimulation);
  renderScenarioCards();
  wireMarketToggle();
  wireGameControls();
  updateStartButton();
})();
