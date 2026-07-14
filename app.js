/* ============================================================
   app.js
   Wires together storage, syllabus, analytics, charts, backup
   and rankPredictor into the actual UI. No frameworks — plain
   DOM + event listeners, kept modular and comment-driven.
   ============================================================ */

(() => {

  /* ---------------------------------------------------------
     STATE
     --------------------------------------------------------- */
  let tests = [];
  let settings = Storage.DEFAULT_SETTINGS;
  let syllabusProgress = {};
  let editingId = null;             // id of test currently being edited, or null for "new"
  let activeTab = 'tab-home';
  let searchQuery = '';
  let testFilters = { type: '', difficulty: '', chapter: '' };
  let syllabusFilters = { subject: '', cls: '', query: '' };

  /* ---------------------------------------------------------
     BOOT
     --------------------------------------------------------- */
  function boot() {
    Storage.migrateIfNeeded();
    tests = Storage.getTests();
    settings = Storage.getSettings();
    syllabusProgress = Storage.getSyllabusProgress();

    Theme.init();
    document.querySelectorAll('[data-theme-option]').forEach(el => {
      el.classList.toggle('is-active', el.getAttribute('data-theme-option') === (settings.theme || 'light'));
    });

    document.getElementById('studentName').value = settings.studentName || '';
    document.getElementById('targetScore').value = settings.targetScore || 680;

    populateChapterSelects();
    bindNav();
    bindSearch();
    bindHeroInputs();
    bindTestFilters();
    bindSyllabusFilters();
    bindSheet();
    bindBackup();
    bindDangerZone();

    renderAll();
    registerServiceWorker();
  }

  /* ---------------------------------------------------------
     NAVIGATION
     --------------------------------------------------------- */
  function bindNav() {
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => goToTab(btn.getAttribute('data-tab')));
    });
    document.querySelectorAll('[data-goto-tab]').forEach(btn => {
      btn.addEventListener('click', () => goToTab(btn.getAttribute('data-goto-tab')));
    });
    document.getElementById('fabAdd').addEventListener('click', () => openSheet(null));
  }

  function goToTab(tabId) {
    activeTab = tabId;
    document.querySelectorAll('[data-tab-panel]').forEach(panel => {
      panel.hidden = panel.id !== tabId;
    });
    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('is-active', btn.getAttribute('data-tab') === tabId);
    });
    if (tabId === 'tab-charts') {
      // Charts need the panel visible (non-zero size) before Chart.js can size the canvas.
      requestAnimationFrame(() => renderCharts());
    }
  }

  /* ---------------------------------------------------------
     SEARCH (top bar)
     --------------------------------------------------------- */
  function bindSearch() {
    const toggleBtn = document.getElementById('searchToggleBtn');
    const bar = document.getElementById('searchBar');
    const input = document.getElementById('searchInput');

    toggleBtn.addEventListener('click', () => {
      bar.classList.toggle('is-open');
      if (bar.classList.contains('is-open')) input.focus();
    });

    input.addEventListener('input', () => {
      searchQuery = input.value.trim();
      goToTab('tab-tests');
      renderTestsList();
    });
  }

  function matchesSearch(t) {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const chapterText = [
      ...(t.chapters.physics || []), ...(t.chapters.chemistry || []), ...(t.chapters.biology || [])
    ].join(' ').toLowerCase();
    return (
      t.name.toLowerCase().includes(q) ||
      t.date.includes(q) ||
      String(t.total).includes(q) ||
      chapterText.includes(q)
    );
  }

  /* ---------------------------------------------------------
     HERO INPUTS (name / target)
     --------------------------------------------------------- */
  function bindHeroInputs() {
    const nameInput = document.getElementById('studentName');
    nameInput.addEventListener('input', () => {
      Storage.saveSettings({ studentName: nameInput.value });
      settings.studentName = nameInput.value;
    });

    const targetInput = document.getElementById('targetScore');
    targetInput.addEventListener('input', () => {
      let val = parseInt(targetInput.value, 10);
      if (isNaN(val) || val < 1) val = 1;
      if (val > 720) val = 720;
      settings.targetScore = val;
      Storage.saveSettings({ targetScore: val });
      renderDashboard();
      renderRankPredictor();
    });
  }

  /* ---------------------------------------------------------
     TEST FILTERS (Tests tab)
     --------------------------------------------------------- */
  function bindTestFilters() {
    document.getElementById('filterType').addEventListener('change', (e) => {
      testFilters.type = e.target.value; renderTestsList();
    });
    document.getElementById('filterDifficulty').addEventListener('change', (e) => {
      testFilters.difficulty = e.target.value; renderTestsList();
    });
    document.getElementById('filterChapter').addEventListener('input', (e) => {
      testFilters.chapter = e.target.value; renderTestsList();
    });
  }

  function matchesTestFilters(t) {
    if (testFilters.type && t.testType !== testFilters.type) return false;
    if (testFilters.difficulty && t.difficulty !== testFilters.difficulty) return false;
    if (testFilters.chapter) {
      const q = testFilters.chapter.toLowerCase();
      const chapterText = [
        ...(t.chapters.physics || []), ...(t.chapters.chemistry || []), ...(t.chapters.biology || [])
      ].join(' ').toLowerCase();
      if (!chapterText.includes(q)) {
        // also allow synonym matching (e.g. "Genetics")
        if (!Syllabus.matchesQuery('', q) && !chapterText.split(' ').some(w => Syllabus.matchesQuery(w, q))) {
          return false;
        }
      }
    }
    return true;
  }

  /* ---------------------------------------------------------
     RENDER: everything
     --------------------------------------------------------- */
  function renderAll() {
    renderDashboard();
    renderTestsList();
    renderRecentTests();
    renderSyllabus();
    renderAnalyticsNumbers();
    renderRankPredictor();
    updateLastBackupNote();
    if (activeTab === 'tab-charts') renderCharts();
  }

  function renderCharts() {
    if (!Charts.isChartJsReady()) return;
    Charts.renderAll(tests);
  }

  /* ---------- Dashboard ---------- */
  function renderDashboard() {
    const d = Analytics.dashboard(tests, settings.targetScore || 680);

    document.getElementById('statLatest').textContent = d.latest ?? '—';
    document.getElementById('statAverage').textContent = d.average ?? '—';
    document.getElementById('statHighest').textContent = d.highest ?? '—';
    document.getElementById('statLowest').textContent = d.lowest ?? '—';
    document.getElementById('statTotalTests').textContent = d.totalTests;
    document.getElementById('statStreak').textContent = d.streak;
    document.getElementById('statAvg5').textContent = d.avgLast5 ?? '—';
    document.getElementById('statAvg10').textContent = d.avgLast10 ?? '—';

    const pct = Math.min(100, ((d.latest || 0) / (settings.targetScore || 680)) * 100);
    document.getElementById('ladderFill').style.width = pct + '%';

    const targetPct = Math.min(100, Math.max(0, ((settings.targetScore || 680) / 720) * 100));
    const mark = document.getElementById('targetMark');
    const tag = document.getElementById('targetTag');
    mark.style.left = targetPct + '%';
    tag.textContent = settings.targetScore || 680;
    tag.style.left = targetPct > 85 ? 'auto' : '50%';
    tag.style.right = targetPct > 85 ? '0' : 'auto';
    tag.style.transform = targetPct > 85 ? 'none' : 'translateX(-50%)';

    const caption = document.getElementById('progressCaption');
    if (!d.latest) {
      caption.textContent = 'Log your first test to see progress toward your target.';
    } else if (d.latest >= (settings.targetScore || 680)) {
      caption.textContent = `You're at or above your target of ${settings.targetScore}. Keep it up!`;
    } else {
      caption.textContent = `${settings.targetScore - d.latest} marks to go to reach your target of ${settings.targetScore}.`;
    }
  }

  /* ---------- Recent tests (Home tab, top 3) ---------- */
  function renderRecentTests() {
    const container = document.getElementById('recentTestsList');
    const recent = Analytics.sortedByDateDesc(tests).slice(0, 3);
    if (!recent.length) {
      container.innerHTML = '<div class="empty-state">No tests logged yet. Tap the <strong>+</strong> button to add your first one.</div>';
      return;
    }
    container.innerHTML = recent.map(testCardHtml).join('');
    bindCardActions(container);
  }

  /* ---------- Tests tab list ---------- */
  function renderTestsList() {
    const container = document.getElementById('testsList');
    const filtered = Analytics.sortedByDateDesc(tests).filter(matchesSearch).filter(matchesTestFilters);
    if (!filtered.length) {
      container.innerHTML = '<div class="empty-state">No tests match. Try clearing filters or add a new test with the <strong>+</strong> button.</div>';
      return;
    }
    container.innerHTML = filtered.map(testCardHtml).join('');
    bindCardActions(container);
  }

  function testCardHtml(t) {
    const target = settings.targetScore || 680;
    const cls = t.total >= target ? 'good' : 'bad';
    const diff = t.total - target;
    const diffStr = diff >= 0 ? `+${diff}` : `${diff}`;
    const allChapters = [
      ...(t.chapters.physics || []), ...(t.chapters.chemistry || []), ...(t.chapters.biology || [])
    ];
    const tagsHtml = allChapters.slice(0, 4).map(c => `<span class="tag">${escapeHtml(c)}</span>`).join('')
      + (allChapters.length > 4 ? `<span class="tag">+${allChapters.length - 4} more</span>` : '');

    return `
      <div class="test-card" data-id="${t.id}">
        <div class="test-card-top">
          <div>
            <div class="test-card-name">${escapeHtml(t.name)}</div>
            <div class="test-card-meta">${t.date} · ${t.testType} · ${t.difficulty}</div>
          </div>
          <div>
            <div class="test-card-total ${cls}">${t.total}</div>
            <div class="test-card-sub">${diffStr} vs target</div>
          </div>
        </div>
        <div class="test-card-subjects">
          <div>${t.phy}<span>Phy</span></div>
          <div>${t.chem}<span>Chem</span></div>
          <div>${t.bot}<span>Bot</span></div>
          <div>${t.zoo}<span>Zoo</span></div>
        </div>
        ${tagsHtml ? `<div class="test-card-tags">${tagsHtml}</div>` : ''}
        <div class="test-card-actions">
          <button class="chip-btn" data-action="edit">Edit</button>
          <button class="chip-btn" data-action="duplicate">Duplicate</button>
          <button class="chip-btn danger" data-action="delete">Delete</button>
        </div>
      </div>`;
  }

  function bindCardActions(container) {
    container.querySelectorAll('.test-card').forEach(card => {
      const id = Number(card.getAttribute('data-id'));
      card.querySelector('[data-action="edit"]').addEventListener('click', () => openSheet(id));
      card.querySelector('[data-action="duplicate"]').addEventListener('click', () => {
        tests = Storage.duplicateTest(id);
        renderAll();
        showToast('Test duplicated.');
      });
      card.querySelector('[data-action="delete"]').addEventListener('click', () => {
        if (confirm('Delete this test entry? This cannot be undone.')) {
          tests = Storage.deleteTest(id);
          renderAll();
          showToast('Test deleted.');
        }
      });
    });
  }

  /* ---------------------------------------------------------
     SYLLABUS TAB
     --------------------------------------------------------- */
  function bindSyllabusFilters() {
    document.getElementById('syllabusSubjectFilter').addEventListener('change', (e) => {
      syllabusFilters.subject = e.target.value; renderSyllabus();
    });
    document.getElementById('syllabusClassFilter').addEventListener('change', (e) => {
      syllabusFilters.cls = e.target.value; renderSyllabus();
    });
    document.getElementById('syllabusSearch').addEventListener('input', (e) => {
      syllabusFilters.query = e.target.value; renderSyllabus();
    });
  }

  function renderSyllabus() {
    const stats = Syllabus.completionStats(syllabusProgress);
    document.getElementById('syllabusPercent').textContent = stats.percent + '%';
    document.getElementById('syllabusFill').style.width = stats.percent + '%';

    const barsEl = document.getElementById('syllabusSubjectBars');
    const labels = { physics: 'Physics', chemistry: 'Chemistry', biology: 'Biology' };
    barsEl.innerHTML = Object.keys(stats.bySubject).map(subject => {
      const s = stats.bySubject[subject];
      const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
      return `
        <div class="subject-bar-row">
          <span class="label">${labels[subject]}</span>
          <span class="subject-bar-track"><span class="subject-bar-fill" style="width:${pct}%"></span></span>
          <span class="count">${s.done}/${s.total}</span>
        </div>`;
    }).join('');

    const groupsEl = document.getElementById('syllabusGroups');
    const subjectsToShow = syllabusFilters.subject ? [syllabusFilters.subject] : Syllabus.subjects();
    const labelMap = { physics: 'Physics', chemistry: 'Chemistry', biology: 'Biology' };

    groupsEl.innerHTML = subjectsToShow.map(subject => {
      const classesToShow = syllabusFilters.cls ? [syllabusFilters.cls] : ['11th', '12th'];
      const rows = [];
      classesToShow.forEach(cls => {
        (Syllabus.DATA[subject][cls] || []).forEach(chapter => {
          if (!Syllabus.matchesQuery(chapter, syllabusFilters.query)) return;
          const done = Syllabus.isComplete(syllabusProgress, subject, chapter);
          const chapterId = `syl_${subject}_${cls}_${chapter}`.replace(/[^a-zA-Z0-9]/g, '');
          rows.push(`
            <div class="syllabus-chapter ${done ? 'is-done' : ''}">
              <input type="checkbox" id="${chapterId}" data-subject="${subject}" data-chapter="${escapeHtml(chapter)}" ${done ? 'checked' : ''} />
              <label for="${chapterId}">${escapeHtml(chapter)}</label>
              <span class="class-tag">${cls}</span>
            </div>`);
        });
      });
      if (!rows.length) return '';
      return `<div class="syllabus-group"><div class="syllabus-group-title">${labelMap[subject]}</div>${rows.join('')}</div>`;
    }).join('') || '<div class="empty-state">No chapters match your filters.</div>';

    groupsEl.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', () => {
        const subject = cb.getAttribute('data-subject');
        const chapter = cb.getAttribute('data-chapter');
        syllabusProgress = Syllabus.toggleComplete(syllabusProgress, subject, chapter);
        Storage.saveSyllabusProgress(syllabusProgress);
        renderSyllabus();
      });
    });
  }

  /* ---------------------------------------------------------
     ANALYTICS TAB (numbers)
     --------------------------------------------------------- */
  function renderAnalyticsNumbers() {
    const report = Analytics.fullReport(tests, settings.targetScore || 680);
    document.getElementById('anBest').textContent = report.bestWeakest.best;
    document.getElementById('anWeak').textContent = report.bestWeakest.weakest;
    document.getElementById('anAccuracy').textContent = report.accuracy.accuracy !== null ? report.accuracy.accuracy + '%' : '—';
    document.getElementById('anAttempt').textContent = report.accuracy.attemptPct !== null ? report.accuracy.attemptPct + '%' : '—';
    document.getElementById('anNegative').textContent = report.accuracy.negativePct !== null ? report.accuracy.negativePct + '%' : '—';
    document.getElementById('anImprovement').textContent = report.improvementPct !== null ? report.improvementPct + '%' : '—';
    document.getElementById('anMedian').textContent = report.median ?? '—';
    const sa = report.subjectAverages;
    document.getElementById('anSubjectAvgs').textContent =
      tests.length ? `P ${sa.phy} · C ${sa.chem} · B ${sa.bot} · Z ${sa.zoo}` : '—';
  }

  /* ---------------------------------------------------------
     RANK PREDICTOR
     --------------------------------------------------------- */
  function renderRankPredictor() {
    if (!tests.length) {
      document.getElementById('rankAIRValue').textContent = '—';
      document.getElementById('rankRange').textContent = '—';
      document.getElementById('rankCollege').textContent = '—';
      document.getElementById('rankConfidence').textContent = '—';
      return;
    }
    const chron = Analytics.sortedByDate(tests);
    const latest = chron[chron.length - 1].total;
    const recentFive = chron.slice(-5);
    const result = RankPredictor.predict(latest, recentFive);

    document.getElementById('rankAIRValue').textContent = 'AIR ' + result.expectedAIR.toLocaleString('en-IN');
    document.getElementById('rankRange').textContent =
      `${result.rankRangeLow.toLocaleString('en-IN')} – ${result.rankRangeHigh.toLocaleString('en-IN')}`;
    document.getElementById('rankCollege').textContent = result.expectedCollegeTier;
    document.getElementById('rankConfidence').textContent = result.confidence + '%';
  }

  /* ---------------------------------------------------------
     ADD / EDIT TEST — BOTTOM SHEET
     --------------------------------------------------------- */
  const CHAPTER_SUBJECT_LABELS = { physics: 'Physics', chemistry: 'Chemistry', biology: 'Biology' };

  /* Builds the checklist once (grouped by subject, then 11th/12th) and
     wires each checkbox to live-update the summary at the bottom. */
  function populateChapterSelects() {
    const html = Syllabus.subjects().map(subject => {
      const classesHtml = ['11th', '12th'].map(cls => {
        const chapters = Syllabus.DATA[subject][cls] || [];
        if (!chapters.length) return '';
        const rows = chapters.map(chapter => {
          const safeId = `cc_${subject}_${cls}_${chapter}`.replace(/[^a-zA-Z0-9]/g, '');
          return `
            <label class="chapter-check-row" for="${safeId}">
              <input type="checkbox" id="${safeId}" class="chapter-checkbox"
                     data-subject="${subject}" data-cls="${cls}" data-chapter="${escapeHtml(chapter)}" />
              ${escapeHtml(chapter)}
            </label>`;
        }).join('');
        return `<div class="chapter-class-group"><div class="chapter-class-title">${cls}</div>${rows}</div>`;
      }).join('');
      return `<div class="chapter-subject-group"><div class="chapter-subject-title">${CHAPTER_SUBJECT_LABELS[subject]}</div>${classesHtml}</div>`;
    }).join('');

    const picker = document.getElementById('chapterPicker');
    picker.innerHTML = html;
    picker.querySelectorAll('.chapter-checkbox').forEach(cb => {
      cb.addEventListener('change', updateChapterSummary);
    });
  }

  function getCheckedChapters(subject) {
    return Array.from(
      document.querySelectorAll(`.chapter-checkbox[data-subject="${subject}"]:checked`)
    ).map(cb => cb.getAttribute('data-chapter'));
  }

  function setCheckedChapters(chapters) {
    document.querySelectorAll('.chapter-checkbox').forEach(cb => {
      const subject = cb.getAttribute('data-subject');
      const chapter = cb.getAttribute('data-chapter');
      cb.checked = !!(chapters && chapters[subject] && chapters[subject].includes(chapter));
    });
  }

  /* Auto-select chapters based on Test Type. "Custom" is left alone so
     the user's manual ticks are never overwritten. */
   
   // Track previous test type
let previousTestType = "Custom";
   
  function applyTestTypeChapterSelection(testType, previousType) {
    if (testType === 'Custom') {
       if (previousType === 'Full') {

        document.querySelectorAll('.chapter-checkbox').forEach(cb => {
            cb.checked = false;
        });

        updateChapterSummary();
    }
       return;
    }
    document.querySelectorAll('.chapter-checkbox').forEach(cb => {
      const cls = cb.getAttribute('data-cls');
      cb.checked = testType === 'Full' ? true : cls === testType;
    });
    updateChapterSummary();
  }

  function updateChapterSummary() {
    Syllabus.subjects().forEach(subject => {
      const selected = getCheckedChapters(subject);
      const target = document.getElementById(`summary${capitalize(subject)}`);
      if (target) target.textContent = selected.length ? selected.join(', ') : '—';
    });
  }

  function capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  /* Show the checklist only for Custom test type; the summary block
     underneath always stays visible regardless of type. */
  function syncCustomChaptersVisibility() {
    const isCustom = document.getElementById('f_testType').value === 'Custom';
    document.getElementById('customChaptersWrap').hidden = !isCustom;
  }

  function bindSheet() {
    document.getElementById('sheetClose').addEventListener('click', closeSheet);
    document.getElementById('sheetCancel').addEventListener('click', closeSheet);
    document.getElementById('sheetBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'sheetBackdrop') closeSheet();
    });
    document.getElementById('sheetSave').addEventListener('click', saveFromSheet);

    ['f_phy', 'f_chem', 'f_bot', 'f_zoo'].forEach(id => {
      document.getElementById(id).addEventListener('input', updateLiveTotal);
    });

    document.getElementById('f_testType').addEventListener('change', (e) => {
      applyTestTypeChapterSelection(e.target.value, previousTestType);
           previousTestType = e.target.value;
      syncCustomChaptersVisibility();
    });
  }

  function updateLiveTotal() {
    const phy = Number(document.getElementById('f_phy').value) || 0;
    const chem = Number(document.getElementById('f_chem').value) || 0;
    const bot = Number(document.getElementById('f_bot').value) || 0;
    const zoo = Number(document.getElementById('f_zoo').value) || 0;
    document.getElementById('sheetLiveTotal').textContent = phy + chem + bot + zoo;
  }

  function openSheet(id) {
    editingId = id;
    const sheetTitle = document.getElementById('sheetTitle');
    resetSheetFields();

    if (id !== null) {
      const t = tests.find(x => x.id === id);
      if (t) {
        sheetTitle.textContent = 'Edit test';
        document.getElementById('f_name').value = t.name;
        document.getElementById('f_date').value = t.date;
        document.getElementById('f_difficulty').value = t.difficulty;
        document.getElementById('f_testType').value = t.testType;
        document.getElementById('f_phy').value = t.phy;
        document.getElementById('f_chem').value = t.chem;
        document.getElementById('f_bot').value = t.bot;
        document.getElementById('f_zoo').value = t.zoo;
        document.getElementById('f_attempted').value = t.attempted ?? '';
        document.getElementById('f_correct').value = t.correct ?? '';
        document.getElementById('f_wrong').value = t.wrong ?? '';
        document.getElementById('f_unattempted').value = t.unattempted ?? '';
        document.getElementById('f_negativeMarks').value = t.negativeMarks ?? '';
        document.getElementById('f_notes').value = t.notes || '';
        setCheckedChapters(t.chapters);
        updateChapterSummary();
        syncCustomChaptersVisibility();
        updateLiveTotal();
      }
    } else {
      sheetTitle.textContent = 'Log a new test';
      document.getElementById('f_date').value = new Date().toISOString().slice(0, 10);
      syncCustomChaptersVisibility();
    }

    document.getElementById('sheetBackdrop').hidden = false;
  }

  function closeSheet() {
    document.getElementById('sheetBackdrop').hidden = true;
    editingId = null;
  }

  function resetSheetFields() {
    ['f_name', 'f_date', 'f_attempted', 'f_correct', 'f_wrong', 'f_unattempted', 'f_negativeMarks', 'f_notes']
      .forEach(id => document.getElementById(id).value = '');
    ['f_phy', 'f_chem', 'f_bot', 'f_zoo'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('f_difficulty').value = 'Moderate';
    document.getElementById('f_testType').value = 'Custom';
     previousTestType = "Custom"; 
    applyTestTypeChapterSelection('Custom');
    syncCustomChaptersVisibility();
    document.getElementById('sheetLiveTotal').textContent = '0';
  }

  function saveFromSheet() {
    const name = document.getElementById('f_name').value.trim();
    if (!name) { showToast('Give the test a name first.'); return; }

    const date = document.getElementById('f_date').value || new Date().toISOString().slice(0, 10);
    const phy = Number(document.getElementById('f_phy').value) || 0;
    const chem = Number(document.getElementById('f_chem').value) || 0;
    const bot = Number(document.getElementById('f_bot').value) || 0;
    const zoo = Number(document.getElementById('f_zoo').value) || 0;

    const payload = {
      name, date,
      difficulty: document.getElementById('f_difficulty').value,
      testType: document.getElementById('f_testType').value,
      phy, chem, bot, zoo,
      total: phy + chem + bot + zoo,
      attempted: emptyToNull(document.getElementById('f_attempted').value),
      correct: emptyToNull(document.getElementById('f_correct').value),
      wrong: emptyToNull(document.getElementById('f_wrong').value),
      unattempted: emptyToNull(document.getElementById('f_unattempted').value),
      negativeMarks: emptyToNull(document.getElementById('f_negativeMarks').value),
      chapters: {
        physics: getCheckedChapters('physics'),
        chemistry: getCheckedChapters('chemistry'),
        biology: getCheckedChapters('biology')
      },
      notes: document.getElementById('f_notes').value.trim()
    };

    if (editingId !== null) {
      tests = Storage.updateTest(editingId, payload);
      showToast('Test updated.');
    } else {
      tests = Storage.addTest(payload);
      showToast('Test added.');
    }

    closeSheet();
    renderAll();
  }

  function emptyToNull(v) {
    return v === '' || v === undefined ? null : Number(v);
  }

  /* ---------------------------------------------------------
     BACKUP / RESTORE
     --------------------------------------------------------- */
  function bindBackup() {
    document.getElementById('exportBtn').addEventListener('click', () => {
      Backup.exportAll();
      settings = Storage.getSettings();
      updateLastBackupNote();
      showToast('Backup downloaded.');
    });

    const importBtn = document.getElementById('importBtn');
    const fileInput = document.getElementById('importFile');
    importBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const result = await Backup.importFromFile(file);
      showToast(result.message);
      if (result.ok) {
        tests = Storage.getTests();
        settings = Storage.getSettings();
        syllabusProgress = Storage.getSyllabusProgress();
        document.getElementById('studentName').value = settings.studentName || '';
        document.getElementById('targetScore').value = settings.targetScore || 680;
        Theme.apply(settings.theme || 'light');
        document.querySelectorAll('[data-theme-option]').forEach(el => {
          el.classList.toggle('is-active', el.getAttribute('data-theme-option') === (settings.theme || 'light'));
        });
        renderAll();
      }
      fileInput.value = '';
    });
  }

  function updateLastBackupNote() {
    const note = document.getElementById('lastBackupNote');
    if (settings.lastBackupAt) {
      const d = new Date(settings.lastBackupAt);
      note.textContent = 'Last backup: ' + d.toLocaleString('en-IN');
    } else {
      note.textContent = 'No backup taken yet — download one so you never lose your data.';
    }
  }

  /* ---------------------------------------------------------
     DANGER ZONE
     --------------------------------------------------------- */
  function bindDangerZone() {
    document.getElementById('clearAllBtn').addEventListener('click', () => {
      if (!confirm('This will permanently erase every test, syllabus tick and preference on this device. Continue?')) return;
      if (!confirm('Really sure? This cannot be undone unless you have a backup file.')) return;
      Storage.saveTests([]);
      Storage.saveSyllabusProgress({});
      Storage.saveSettings({ studentName: '', targetScore: 680, theme: settings.theme });
      tests = []; syllabusProgress = {}; settings = Storage.getSettings();
      document.getElementById('studentName').value = '';
      document.getElementById('targetScore').value = 680;
      renderAll();
      showToast('All data erased.');
    });
  }

  /* ---------------------------------------------------------
     UTIL
     --------------------------------------------------------- */
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  let toastTimer = null;
  function showToast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
          console.log('Service worker registration failed:', err);
        });
      });
    }
  }

  document.addEventListener('DOMContentLoaded', boot);

})();
