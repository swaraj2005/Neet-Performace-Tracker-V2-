/* ============================================================
   backup.js
   Full-project backup / restore.

   v2 backups contain everything: student name, target score,
   every test, syllabus progress, theme/preferences and a
   version number so future versions can stay backward
   compatible with older backup files.
   ============================================================ */

const Backup = (() => {

  const BACKUP_FORMAT_VERSION = 2;

  function buildPayload() {
    return {
      backupFormatVersion: BACKUP_FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      app: 'NEET Performance Tracker',
      settings: Storage.getSettings(),
      tests: Storage.getTests(),
      syllabusProgress: Storage.getSyllabusProgress()
    };
  }

  function exportAll() {
    const payload = buildPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `neet_tracker_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    Storage.saveSettings({ lastBackupAt: new Date().toISOString() });
    return payload;
  }

  /* Accepts:
     - v2 full backup: {backupFormatVersion, settings, tests, syllabusProgress}
     - v1 backup: a bare array of test objects (the old export format)
     Returns {ok, message} */
  function restoreFromObject(data) {
    try {
      if (Array.isArray(data)) {
        // Legacy v1 backup: just an array of tests.
        const tests = data.map(t => Storage.normalizeTest(t));
        Storage.saveTests(tests);
        return { ok: true, message: `Restored ${tests.length} test(s) from a legacy backup.` };
      }

      if (data && typeof data === 'object' && Array.isArray(data.tests)) {
        const tests = data.tests.map(t => Storage.normalizeTest(t));
        Storage.saveTests(tests);

        if (data.settings) {
          Storage.saveSettings({
            studentName: data.settings.studentName || '',
            targetScore: data.settings.targetScore || 680,
            theme: data.settings.theme || 'light'
          });
        }

        if (data.syllabusProgress) {
          Storage.saveSyllabusProgress(data.syllabusProgress);
        }

        return {
          ok: true,
          message: `Restored ${tests.length} test(s), syllabus progress and settings.`
        };
      }

      return { ok: false, message: 'That file doesn\'t look like a valid backup.' };
    } catch (err) {
      console.error(err);
      return { ok: false, message: 'Could not read that backup file.' };
    }
  }

  function importFromFile(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed = JSON.parse(e.target.result);
          resolve(restoreFromObject(parsed));
        } catch (err) {
          resolve({ ok: false, message: 'Could not parse that file as JSON.' });
        }
      };
      reader.onerror = () => resolve({ ok: false, message: 'Could not read that file.' });
      reader.readAsText(file);
    });
  }

  return { BACKUP_FORMAT_VERSION, buildPayload, exportAll, restoreFromObject, importFromFile };

})();
