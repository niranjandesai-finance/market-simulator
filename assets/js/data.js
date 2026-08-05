/* ---------------------------------------------------------------------
 * data.js — scenario metadata (verified against the actual fetched
 * price series — see README for sourcing/verification notes) and the
 * loader for the static JSON price files under data/. Every date and
 * figure quoted in the headlines below was cross-checked against the
 * fetched series before shipping (e.g. the S&P 500's 676.53 close on
 * 2009-03-09 and the Nifty 50's 7,610.25 close on 2020-03-23 are the
 * exact values present in the corresponding JSON files, not
 * approximations).
 * ------------------------------------------------------------------- */

const SCENARIOS = {
  crisis2008: {
    key: 'crisis2008',
    label: '2008 Financial Crisis',
    period: 'Oct 2007 – Jun 2009',
    blurb: 'The global financial crisis: the S&P 500 fell 57% from its October 2007 peak to a March 2009 low, dragging markets worldwide into the worst downturn since the Great Depression.',
    statPreview: { down: '-56%', downLabel: 'S&P 500 peak-to-trough', up: null },
    headlines: [
      { date: '2007-10-09', text: 'S&P 500 closes at a record 1,565.15 — an all-time high that would not be reclaimed for over five years.' },
      { date: '2008-03-16', text: 'Bear Stearns collapses; JPMorgan Chase acquires it in a Fed-backed emergency deal.' },
      { date: '2008-09-07', text: 'Fannie Mae and Freddie Mac are placed into U.S. federal conservatorship.' },
      { date: '2008-09-15', text: 'Lehman Brothers files for bankruptcy — the largest in U.S. history.' },
      { date: '2008-09-16', text: 'The Federal Reserve extends an $85 billion emergency loan to AIG.' },
      { date: '2008-10-03', text: 'Congress passes the $700 billion TARP bailout package.' },
      { date: '2008-10-13', text: 'The Dow posts its best single day in over 70 years on bailout-fueled relief buying.' },
      { date: '2008-10-24', text: 'Global markets plunge through one of the worst weeks of the entire crisis.' },
      { date: '2008-10-27', text: "The Nifty 50 closes at 2,524 — its crisis-era low, down roughly 60% from January's peak." },
      { date: '2009-03-09', text: 'The S&P 500 closes at 676.53 — the bottom of the crisis, down 56.7% from the 2007 peak.' },
      { date: '2009-05-18', text: "India's stock exchanges hit their upper circuit within minutes of opening as the market rallies on a decisive, market-friendly election result — among the most dramatic single-day rallies in Indian market history." },
    ],
  },
  covid2020: {
    key: 'covid2020',
    label: '2020 COVID Crash & Recovery',
    period: 'Dec 2019 – Dec 2020',
    blurb: 'The fastest bear market in history: a 34% S&P 500 decline in five weeks, followed by one of the fastest recoveries on record as markets closed the year at new highs.',
    statPreview: { down: '-34%', downLabel: '5-week S&P 500 crash', up: '+68%', upLabel: 'S&P 500 low-to-high rebound' },
    headlines: [
      { date: '2020-01-14', text: 'The Nifty 50 hits a pre-pandemic record high near 12,362.' },
      { date: '2020-01-30', text: 'The WHO declares COVID-19 a Public Health Emergency of International Concern.' },
      { date: '2020-02-19', text: 'The S&P 500 closes at a record 3,386.15 — the pre-pandemic peak.' },
      { date: '2020-03-11', text: 'The WHO formally declares COVID-19 a global pandemic.' },
      { date: '2020-03-12', text: "Markets post their worst single day since 1987's Black Monday." },
      { date: '2020-03-16', text: 'Global markets fall again in one of the worst single-day routs on record.' },
      { date: '2020-03-23', text: 'The S&P 500 (2,237) and Nifty 50 (7,610) both bottom out; the Fed announces open-ended QE.' },
      { date: '2020-04-06', text: 'Markets begin a historic V-shaped recovery on stimulus hopes.' },
      { date: '2020-08-18', text: 'The S&P 500 reclaims its pre-pandemic record — the fastest bear-market recovery on record.' },
      { date: '2020-11-09', text: 'Pfizer announces its COVID-19 vaccine is over 90% effective, fueling a fresh rally.' },
      { date: '2020-12-30', text: 'Markets close out the year at fresh record highs.' },
    ],
  },
  calm2017: {
    key: 'calm2017',
    label: '2017 Calm Market',
    period: 'Jan 2017 – Dec 2017',
    blurb: 'One of the steadiest bull-market years on record: the S&P 500 posted its lowest annual volatility in decades, while the Nifty 50 climbed nearly 29% with barely a hiccup.',
    statPreview: { down: '-4%', downLabel: 'Nifty 50 max drawdown all year', up: '+29%', upLabel: 'Nifty 50 full-year return' },
    headlines: [
      { date: '2017-01-03', text: 'Markets open the year in a steady, low-volatility uptrend.' },
      { date: '2017-07-01', text: "India's Goods and Services Tax (GST) takes effect, unifying the country's indirect tax system." },
      { date: '2017-08-21', text: 'A brief bout of geopolitical jitters barely dents the market — 2017\'s largest drawdown is still under 5%.' },
      { date: '2017-10-24', text: 'India announces a ₹2.11 lakh crore public-sector bank recapitalization plan; PSU bank stocks surge the next session.' },
      { date: '2017-12-29', text: 'The S&P 500 closes out its calmest year in decades; the Nifty 50 finishes 2017 up nearly 29%.' },
    ],
  },
};

const MARKETS = {
  IN: { key: 'IN', label: 'India', currency: 'INR', benchmarkName: 'Nifty 50', defaultCapital: 1000000 },
  US: { key: 'US', label: 'Global (US)', currency: 'USD', benchmarkName: 'S&P 500', defaultCapital: 10000 },
};

const DataModule = (() => {
  let manifest = null;
  const cache = {}; // `${scenario}/${file}` -> parsed data

  async function loadManifest() {
    if (manifest) return manifest;
    const res = await fetch('data/manifest.json');
    if (!res.ok) throw new Error(`Failed to load manifest.json (HTTP ${res.status})`);
    manifest = await res.json();
    return manifest;
  }

  async function loadSeries(scenarioKey, file) {
    const cacheKey = `${scenarioKey}/${file}`;
    if (cache[cacheKey]) return cache[cacheKey];
    const res = await fetch(`data/${scenarioKey}/${file}`);
    if (!res.ok) throw new Error(`Failed to load ${cacheKey} (HTTP ${res.status})`);
    const data = await res.json();
    cache[cacheKey] = data;
    return data;
  }

  /** Loads the benchmark series + all stock series for one market within a scenario. */
  async function loadScenarioMarket(scenarioKey, marketKey) {
    const m = await loadManifest();
    const scen = m.scenarios[scenarioKey];
    const benchMeta = scen.benchmarks[marketKey];
    const benchmark = await loadSeries(scenarioKey, `benchmark_${marketKey}.json`);
    const stockMetas = scen.stocks.filter((s) => s.region === marketKey);
    const stocks = {};
    await Promise.all(stockMetas.map(async (sm) => {
      stocks[sm.symbol] = { ...sm, ...(await loadSeries(scenarioKey, sm.file)) };
    }));
    return { benchmark: { ...benchMeta, ...benchmark }, stocks, stockList: stockMetas };
  }

  return { loadManifest, loadScenarioMarket };
})();
