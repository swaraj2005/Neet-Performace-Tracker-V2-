/* ============================================================
   charts.js
   All Chart.js chart creation lives here. Charts are (re)created
   on every render call; existing instances are destroyed first
   so the canvas doesn't leak memory or double-draw.
   ============================================================ */

const Charts = (() => {

  const instances = {};

  function themeColors() {
    const styles = getComputedStyle(document.documentElement);
    return {
      grid: styles.getPropertyValue('--chart-grid').trim() || '#33415522',
      text: styles.getPropertyValue('--on-surface-variant').trim() || '#5B6B7A',
      primary: styles.getPropertyValue('--primary').trim() || '#1E3A52',
      secondary: styles.getPropertyValue('--secondary').trim() || '#B08B3C',
      success: styles.getPropertyValue('--success').trim() || '#3E7256',
      error: styles.getPropertyValue('--error').trim() || '#A63D2E',
      info: styles.getPropertyValue('--info').trim() || '#3A5872'
    };
  }

  function destroy(id) {
    if (instances[id]) {
      instances[id].destroy();
      delete instances[id];
    }
  }

  function baseOptions(colors, extra = {}) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { color: colors.text, font: { family: 'Inter', size: 11 } } },
        tooltip: { backgroundColor: colors.primary, titleFont: { family: 'Inter' }, bodyFont: { family: 'Inter' } }
      },
      scales: {
        x: { ticks: { color: colors.text, font: { size: 10 } }, grid: { color: colors.grid } },
        y: { ticks: { color: colors.text, font: { size: 10 } }, grid: { color: colors.grid } }
      },
      ...extra
    };
  }

  function isChartJsReady() {
    return typeof Chart !== 'undefined';
  }

  function overallTrend(canvasId, tests) {
    if (!isChartJsReady()) return;
    const el = document.getElementById(canvasId);
    if (!el) return;
    destroy(canvasId);
    const colors = themeColors();
    const chron = Analytics.sortedByDate(tests);
    const rolling = Analytics.rollingAverage(tests, 3);

    instances[canvasId] = new Chart(el, {
      type: 'line',
      data: {
        labels: chron.map(t => t.date),
        datasets: [
          {
            label: 'Total /720',
            data: chron.map(t => t.total),
            borderColor: colors.primary,
            backgroundColor: colors.primary + '22',
            fill: true, tension: 0.35, pointRadius: 3
          },
          {
            label: 'Rolling avg (3)',
            data: rolling,
            borderColor: colors.secondary,
            borderDash: [6, 4],
            fill: false, tension: 0.35, pointRadius: 0
          }
        ]
      },
      options: baseOptions(colors, { scales: { y: { min: 0, max: 720, ticks: { color: colors.text } }, x: { ticks: { color: colors.text } } } })
    });
  }

  function subjectTrend(canvasId, tests, field, label, color) {
    if (!isChartJsReady()) return;
    const el = document.getElementById(canvasId);
    if (!el) return;
    destroy(canvasId);
    const colors = themeColors();
    const chron = Analytics.sortedByDate(tests);

    instances[canvasId] = new Chart(el, {
      type: 'line',
      data: {
        labels: chron.map(t => t.date),
        datasets: [{
          label,
          data: chron.map(t => t[field]),
          borderColor: color,
          backgroundColor: color + '22',
          fill: true, tension: 0.35, pointRadius: 3
        }]
      },
      options: baseOptions(colors, { scales: { y: { min: 0, max: 180, ticks: { color: colors.text } }, x: { ticks: { color: colors.text } } } })
    });
  }

  function monthlyAverageChart(canvasId, tests) {
    if (!isChartJsReady()) return;
    const el = document.getElementById(canvasId);
    if (!el) return;
    destroy(canvasId);
    const colors = themeColors();
    const monthly = Analytics.monthlyAverages(tests);

    instances[canvasId] = new Chart(el, {
      type: 'bar',
      data: {
        labels: monthly.map(m => m.label),
        datasets: [{
          label: 'Monthly average',
          data: monthly.map(m => m.avg),
          backgroundColor: colors.info,
          borderRadius: 6,
          maxBarThickness: 36
        }]
      },
      options: baseOptions(colors, { scales: { y: { min: 0, max: 720, ticks: { color: colors.text } }, x: { ticks: { color: colors.text } } } })
    });
  }

  function subjectComparisonRadar(canvasId, tests) {
    if (!isChartJsReady()) return;
    const el = document.getElementById(canvasId);
    if (!el) return;
    destroy(canvasId);
    const colors = themeColors();
    const avgs = Analytics.subjectAverages(tests);

    instances[canvasId] = new Chart(el, {
      type: 'radar',
      data: {
        labels: ['Physics', 'Chemistry', 'Botany', 'Zoology'],
        datasets: [{
          label: 'Average marks (/180)',
          data: [avgs.phy, avgs.chem, avgs.bot, avgs.zoo],
          backgroundColor: colors.primary + '33',
          borderColor: colors.primary,
          pointBackgroundColor: colors.secondary
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: colors.text } } },
        scales: {
          r: {
            min: 0, max: 180,
            angleLines: { color: colors.grid },
            grid: { color: colors.grid },
            pointLabels: { color: colors.text, font: { size: 11 } },
            ticks: { color: colors.text, backdropColor: 'transparent' }
          }
        }
      }
    });
  }

  function renderAll(tests) {
    overallTrend('chartOverall', tests);
    subjectTrend('chartPhysics', tests, 'phy', 'Physics', themeColors().primary);
    subjectTrend('chartChemistry', tests, 'chem', 'Chemistry', themeColors().secondary);
    subjectTrend('chartBotany', tests, 'bot', 'Botany', themeColors().success);
    subjectTrend('chartZoology', tests, 'zoo', 'Zoology', themeColors().error);
    monthlyAverageChart('chartMonthly', tests);
    subjectComparisonRadar('chartRadar', tests);
  }

  function destroyAll() {
    Object.keys(instances).forEach(destroy);
  }

  return { renderAll, destroyAll, isChartJsReady };

})();
