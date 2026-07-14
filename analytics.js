/* ============================================================
   analytics.js
   Pure functions that turn the raw test list into numbers for
   the dashboard, the analytics tab, and the charts.
   ============================================================ */

const Analytics = (() => {

  function sortedByDate(tests) {
    return [...tests].sort((a, b) => new Date(a.date) - new Date(b.date) || a.id - b.id);
  }

  function sortedByDateDesc(tests) {
    return [...tests].sort((a, b) => new Date(b.date) - new Date(a.date) || b.id - a.id);
  }

  function mean(arr) {
    if (!arr.length) return 0;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  }

  function median(arr) {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function round(n, dp = 1) {
    const f = Math.pow(10, dp);
    return Math.round(n * f) / f;
  }

  /* Longest streak (from most recent test backwards) of tests whose
     total improved on the previous one. */
  function improvementStreak(tests) {
    const chron = sortedByDate(tests);
    let streak = 0;
    for (let i = chron.length - 1; i > 0; i--) {
      if (chron[i].total > chron[i - 1].total) streak++;
      else break;
    }
    return streak;
  }

  function averageOfLast(tests, n) {
    const chron = sortedByDate(tests);
    const slice = chron.slice(-n);
    if (!slice.length) return null;
    return round(mean(slice.map(t => t.total)));
  }

  function dashboard(tests, targetScore) {
    if (!tests.length) {
      return {
        latest: null, average: null, highest: null, lowest: null,
        target: targetScore, progressPct: 0, totalTests: 0,
        streak: 0, avgLast5: null, avgLast10: null
      };
    }
    const chron = sortedByDate(tests);
    const totals = tests.map(t => t.total);
    const latest = chron[chron.length - 1].total;
    return {
      latest,
      average: round(mean(totals)),
      highest: Math.max(...totals),
      lowest: Math.min(...totals),
      target: targetScore,
      progressPct: Math.min(100, round((latest / targetScore) * 100)),
      totalTests: tests.length,
      streak: improvementStreak(tests),
      avgLast5: averageOfLast(tests, 5),
      avgLast10: averageOfLast(tests, 10)
    };
  }

  function subjectAverages(tests) {
    if (!tests.length) return { phy: 0, chem: 0, bot: 0, zoo: 0 };
    return {
      phy: round(mean(tests.map(t => t.phy))),
      chem: round(mean(tests.map(t => t.chem))),
      bot: round(mean(tests.map(t => t.bot))),
      zoo: round(mean(tests.map(t => t.zoo)))
    };
  }

  function bestWeakestSubject(tests) {
    const avgs = subjectAverages(tests);
    const labels = { phy: 'Physics', chem: 'Chemistry', bot: 'Botany', zoo: 'Zoology' };
    const entries = Object.entries(avgs);
    if (!tests.length) return { best: '—', weakest: '—' };
    entries.sort((a, b) => b[1] - a[1]);
    return { best: labels[entries[0][0]], weakest: labels[entries[entries.length - 1][0]] };
  }

  function accuracyStats(tests) {
    // Only consider tests where attempt data was actually logged.
    const withData = tests.filter(t => t.attempted !== null && t.attempted > 0);
    if (!withData.length) {
      return { accuracy: null, attemptPct: null, negativePct: null };
    }
    let totalAttempted = 0, totalCorrect = 0, totalWrong = 0, totalNegMarks = 0, totalQuestions = 0;
    withData.forEach(t => {
      totalAttempted += t.attempted || 0;
      totalCorrect += t.correct || 0;
      totalWrong += t.wrong || 0;
      totalNegMarks += t.negativeMarks || 0;
      totalQuestions += (t.attempted || 0) + (t.unattempted || 0);
    });
    return {
      accuracy: totalAttempted ? round((totalCorrect / totalAttempted) * 100) : null,
      attemptPct: totalQuestions ? round((totalAttempted / totalQuestions) * 100) : null,
      negativePct: totalCorrect + totalWrong ? round((totalNegMarks / (totalCorrect * 4 || 1)) * 100) : null
    };
  }

  function improvementPercent(tests) {
    const chron = sortedByDate(tests);
    if (chron.length < 2) return null;
    const first = chron[0].total;
    const last = chron[chron.length - 1].total;
    if (first === 0) return null;
    return round(((last - first) / first) * 100);
  }

  function fullReport(tests, targetScore) {
    const totals = tests.map(t => t.total);
    return {
      dashboard: dashboard(tests, targetScore),
      subjectAverages: subjectAverages(tests),
      bestWeakest: bestWeakestSubject(tests),
      highest: tests.length ? Math.max(...totals) : null,
      lowest: tests.length ? Math.min(...totals) : null,
      average: tests.length ? round(mean(totals)) : null,
      median: tests.length ? round(median(totals)) : null,
      improvementPct: improvementPercent(tests),
      accuracy: accuracyStats(tests)
    };
  }

  /* Monthly average totals, e.g. for a bar chart: [{label:'Jan 2026', avg: 512}, ...] */
  function monthlyAverages(tests) {
    const groups = {};
    sortedByDate(tests).forEach(t => {
      const d = new Date(t.date);
      if (isNaN(d)) return;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      groups[key] = groups[key] || [];
      groups[key].push(t.total);
    });
    return Object.keys(groups).sort().map(key => {
      const [y, m] = key.split('-');
      const label = new Date(Number(y), Number(m) - 1, 1)
        .toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
      return { label, avg: round(mean(groups[key])) };
    });
  }

  /* Rolling average (window = 3) over chronological totals */
  function rollingAverage(tests, window = 3) {
    const chron = sortedByDate(tests);
    return chron.map((t, i) => {
      const start = Math.max(0, i - window + 1);
      const slice = chron.slice(start, i + 1).map(x => x.total);
      return round(mean(slice));
    });
  }

  return {
    sortedByDate, sortedByDateDesc, mean, median, round,
    improvementStreak, averageOfLast, dashboard, subjectAverages,
    bestWeakestSubject, accuracyStats, improvementPercent, fullReport,
    monthlyAverages, rollingAverage
  };

})();
