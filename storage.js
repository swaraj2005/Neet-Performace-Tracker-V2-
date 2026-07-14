/* ============================================================
   storage.js
   Local persistence layer for NEET Performance Tracker.
   Everything lives in localStorage — no backend, no login.
   Exposes a single global `Storage` namespace.
   ============================================================ */

const Storage = (() => {

  const SCHEMA_VERSION = 2;

  const KEYS = {
    TESTS: 'neetV2_tests',
    SETTINGS: 'neetV2_settings',
    SYLLABUS: 'neetV2_syllabusProgress',
    META: 'neetV2_meta'
  };

  const LEGACY_KEYS = {
    TESTS: 'neetTests',
    TARGET: 'neetTarget',
    NAME: 'neetStudentName'
  };

  const DEFAULT_SETTINGS = {
    studentName: '',
    targetScore: 680,
    theme: 'light',
    lastBackupAt: null
  };

  /* ---------- low level helpers ---------- */

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null || raw === undefined) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      console.warn('Storage read failed for', key, err);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.error('Storage write failed for', key, err);
      return false;
    }
  }

  /* ---------- migration from v1 (single-file era) ---------- */

  function migrateIfNeeded() {
    const meta = read(KEYS.META, null);
    if (meta && meta.version >= SCHEMA_VERSION) return;

    // Pull anything that exists from the old flat keys.
    const legacyTests = read(LEGACY_KEYS.TESTS, null);
    const legacyTarget = localStorage.getItem(LEGACY_KEYS.TARGET);
    const legacyName = localStorage.getItem(LEGACY_KEYS.NAME);

    if (!read(KEYS.TESTS, null) && Array.isArray(legacyTests)) {
      const upgraded = legacyTests.map(t => normalizeTest(t));
      write(KEYS.TESTS, upgraded);
    } else if (!read(KEYS.TESTS, null)) {
      write(KEYS.TESTS, []);
    }

    if (!read(KEYS.SETTINGS, null)) {
      const settings = { ...DEFAULT_SETTINGS };
      if (legacyName) settings.studentName = legacyName;
      if (legacyTarget) settings.targetScore = parseInt(legacyTarget, 10) || 680;
      write(KEYS.SETTINGS, settings);
    }

    if (!read(KEYS.SYLLABUS, null)) {
      write(KEYS.SYLLABUS, {});
    }

    write(KEYS.META, { version: SCHEMA_VERSION, migratedAt: new Date().toISOString() });
  }

  /* Bring an old (v1) or partial test object up to the full v2 shape. */
  function normalizeTest(t) {
    const phy = Number(t.phy) || 0;
    const chem = Number(t.chem) || 0;
    const bot = Number(t.bot) || 0;
    const zoo = Number(t.zoo) || 0;
    return {
      id: t.id || Date.now() + Math.floor(Math.random() * 1000),
      name: t.name || 'Untitled test',
      date: t.date || new Date().toISOString().slice(0, 10),
      testType: t.testType || 'Full',
      difficulty: t.difficulty || 'Moderate',
      phy, chem, bot, zoo,
      total: t.total !== undefined ? t.total : (phy + chem + bot + zoo),
      attempted: t.attempted !== undefined ? Number(t.attempted) : null,
      correct: t.correct !== undefined ? Number(t.correct) : null,
      wrong: t.wrong !== undefined ? Number(t.wrong) : null,
      unattempted: t.unattempted !== undefined ? Number(t.unattempted) : null,
      negativeMarks: t.negativeMarks !== undefined ? Number(t.negativeMarks) : null,
      chapters: t.chapters || { physics: [], chemistry: [], biology: [] },
      notes: t.notes || ''
    };
  }

  /* ---------- public API ---------- */

  function getTests() {
    return read(KEYS.TESTS, []);
  }

  function saveTests(tests) {
    return write(KEYS.TESTS, tests);
  }

  function addTest(test) {
    const tests = getTests();
    tests.push(normalizeTest(test));
    saveTests(tests);
    return tests;
  }

  function updateTest(id, patch) {
    const tests = getTests();
    const idx = tests.findIndex(t => t.id === id);
    if (idx === -1) return tests;
    tests[idx] = normalizeTest({ ...tests[idx], ...patch });
    saveTests(tests);
    return tests;
  }

  function deleteTest(id) {
    const tests = getTests().filter(t => t.id !== id);
    saveTests(tests);
    return tests;
  }

  function duplicateTest(id) {
    const tests = getTests();
    const original = tests.find(t => t.id === id);
    if (!original) return tests;
    const copy = normalizeTest({
      ...original,
      id: Date.now() + Math.floor(Math.random() * 1000),
      name: original.name + ' (copy)'
    });
    tests.push(copy);
    saveTests(tests);
    return tests;
  }

  function getSettings() {
    return { ...DEFAULT_SETTINGS, ...read(KEYS.SETTINGS, {}) };
  }

  function saveSettings(settings) {
    return write(KEYS.SETTINGS, { ...getSettings(), ...settings });
  }

  function getSyllabusProgress() {
    return read(KEYS.SYLLABUS, {});
  }

  function saveSyllabusProgress(progress) {
    return write(KEYS.SYLLABUS, progress);
  }

  function getMeta() {
    return read(KEYS.META, { version: SCHEMA_VERSION });
  }

  return {
    KEYS, SCHEMA_VERSION, DEFAULT_SETTINGS,
    migrateIfNeeded, normalizeTest,
    getTests, saveTests, addTest, updateTest, deleteTest, duplicateTest,
    getSettings, saveSettings,
    getSyllabusProgress, saveSyllabusProgress,
    getMeta
  };

})();
