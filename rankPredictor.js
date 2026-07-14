/* ============================================================
   rankPredictor.js
   Score → All-India Rank estimator.

   The mapping table below is an approximate, illustrative
   score-vs-rank curve based on typical recent NEET-UG trends.
   It is NOT official data — actual cutoffs/ranks shift every
   year with paper difficulty and number of candidates. Treat
   the output as a rough planning estimate only.

   Keeping the table in this one file means it can be replaced
   or recalibrated in a single place each year.
   ============================================================ */

const RankPredictor = (() => {

  // [score out of 720, approximate AIR]
  const SCORE_RANK_TABLE = [
    [720, 1],
    [700, 250],
    [680, 1500],
    [660, 4500],
    [640, 9000],
    [620, 16000],
    [600, 26000],
    [580, 40000],
    [560, 58000],
    [540, 80000],
    [520, 108000],
    [500, 142000],
    [480, 182000],
    [460, 230000],
    [440, 285000],
    [420, 348000],
    [400, 420000],
    [380, 500000],
    [360, 590000],
    [340, 685000],
    [320, 790000],
    [300, 900000],
    [250, 1150000],
    [200, 1400000],
    [150, 1650000],
    [100, 1850000],
    [50, 2000000],
    [0, 2100000]
  ];

  // Broad, generic tiers rather than a specific scraped college list —
  // real cutoffs vary hugely by state quota, category and year.
  const COLLEGE_TIERS = [
    { maxRank: 100, label: 'Top AIIMS / JIPMER / elite institutes' },
    { maxRank: 1000, label: 'Top AIIMS campuses & premier government colleges' },
    { maxRank: 15000, label: 'Well-ranked state & central government medical colleges' },
    { maxRank: 60000, label: 'Solid state government medical colleges (most states)' },
    { maxRank: 150000, label: 'Government colleges in less competitive states / management quota seats' },
    { maxRank: 400000, label: 'Deemed & private medical colleges (management/NRI quota)' },
    { maxRank: 800000, label: 'Private medical colleges, some state quota seats in easier states' },
    { maxRank: Infinity, label: 'BDS / AYUSH / paramedical courses more realistic than MBBS' }
  ];

  function interpolateRank(score) {
    const table = SCORE_RANK_TABLE;
    if (score >= table[0][0]) return table[0][1];
    if (score <= table[table.length - 1][0]) return table[table.length - 1][1];

    for (let i = 0; i < table.length - 1; i++) {
      const [s1, r1] = table[i];
      const [s2, r2] = table[i + 1];
      if (score <= s1 && score >= s2) {
        const frac = (s1 - score) / (s1 - s2);
        return Math.round(r1 + frac * (r2 - r1));
      }
    }
    return table[table.length - 1][1];
  }

  function collegeTierFor(rank) {
    return (COLLEGE_TIERS.find(t => rank <= t.maxRank) || COLLEGE_TIERS[COLLEGE_TIERS.length - 1]).label;
  }

  /* Confidence is higher near the middle of the observed range and
     when we have several recent tests to base the estimate on. */
  function confidenceFor(numTests, scoreStdDev) {
    let base = 40;
    base += Math.min(30, numTests * 4);        // more data → more confidence
    base -= Math.min(25, scoreStdDev / 4);      // volatile scores → less confidence
    base = Math.max(15, Math.min(90, Math.round(base)));
    return base;
  }

  function predict(score, recentTests = []) {
    const air = interpolateRank(score);
    const totals = recentTests.map(t => t.total);
    const avg = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : score;
    const variance = totals.length
      ? totals.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / totals.length
      : 0;
    const stdDev = Math.sqrt(variance);

    const lowRank = interpolateRank(Math.max(0, score - Math.max(10, stdDev)));
    const highRank = interpolateRank(Math.min(720, score + Math.max(10, stdDev)));

    return {
      score,
      expectedAIR: air,
      rankRangeLow: Math.min(highRank, lowRank),
      rankRangeHigh: Math.max(highRank, lowRank),
      expectedCollegeTier: collegeTierFor(air),
      confidence: confidenceFor(recentTests.length, stdDev)
    };
  }

  return { SCORE_RANK_TABLE, COLLEGE_TIERS, interpolateRank, collegeTierFor, predict };

})();
