/* ---------------------------------------------------------------------
 * charts.js — the live portfolio-vs-benchmark chart shown during
 * gameplay, and a small results-screen version of the same chart.
 * ------------------------------------------------------------------- */

const ChartsModule = (() => {
  let liveChart = null;
  let resultsChart = null;

  function buildConfig(sim, upToIdx, currency) {
    const labels = sim.dates.slice(0, upToIdx + 1);
    return {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Your portfolio',
            data: sim.state.portfolioHistory.slice(0, upToIdx + 1),
            borderColor: '#225db4',
            backgroundColor: 'rgba(34,93,180, 0.08)',
            borderWidth: 2.5,
            pointRadius: 0,
            fill: true,
            tension: 0.1,
          },
          {
            label: `${sim.market.benchmarkName} (same capital)`,
            data: sim.state.benchmarkHistory.slice(0, upToIdx + 1),
            borderColor: '#b15013',
            backgroundColor: 'transparent',
            borderWidth: 2,
            borderDash: [5, 4],
            pointRadius: 0,
            fill: false,
            tension: 0.1,
          },
        ],
      },
      options: {
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#ffffff', borderColor: '#1f2937', borderWidth: 1,
            titleColor: '#192e30', bodyColor: '#425557',
            callbacks: { label: (item) => `${item.dataset.label}: ${fmtCurrency(item.raw, currency, 0)}` },
          },
        },
        scales: {
          x: {
            ticks: { color: '#556568', font: { size: 12 }, maxTicksLimit: 8 },
            grid: { color: 'rgba(39,64,59,0.04)' },
          },
          y: {
            ticks: { color: '#556568', font: { size: 12 }, callback: (v) => fmtCompactCurrency(v, currency) },
            grid: { color: 'rgba(39,64,59,0.06)' },
          },
        },
      },
    };
  }

  function renderLive(canvasId, sim) {
    const ctx = document.getElementById(canvasId).getContext('2d');
    const upToIdx = sim.state.dayIndex;
    if (!liveChart) {
      liveChart = new Chart(ctx, buildConfig(sim, upToIdx, sim.currency));
      return;
    }
    liveChart.data.labels = sim.dates.slice(0, upToIdx + 1);
    liveChart.data.datasets[0].data = sim.state.portfolioHistory.slice(0, upToIdx + 1);
    liveChart.data.datasets[1].data = sim.state.benchmarkHistory.slice(0, upToIdx + 1);
    liveChart.update('none');
  }

  function destroyLive() {
    if (liveChart) { liveChart.destroy(); liveChart = null; }
  }

  function renderResults(canvasId, sim) {
    const ctx = document.getElementById(canvasId).getContext('2d');
    if (resultsChart) resultsChart.destroy();
    resultsChart = new Chart(ctx, buildConfig(sim, sim.dates.length - 1, sim.currency));
  }

  return { renderLive, destroyLive, renderResults };
})();
