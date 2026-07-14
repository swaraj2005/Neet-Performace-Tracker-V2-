/* ============================================================
   theme.js
   Handles switching between Light / Dark / AMOLED / Blue themes
   and remembering the choice.
   ============================================================ */

const Theme = (() => {

  const THEMES = ['light', 'dark', 'amoled', 'blue'];
  const META_COLORS = { light: '#1E3A52', dark: '#0F1E2B', amoled: '#000000', blue: '#0B3D91' };

  function apply(theme) {
    if (!THEMES.includes(theme)) theme = 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', META_COLORS[theme] || '#1E3A52');
    return theme;
  }

  function set(theme) {
    const applied = apply(theme);
    Storage.saveSettings({ theme: applied });
    document.querySelectorAll('[data-theme-option]').forEach(el => {
      el.classList.toggle('is-active', el.getAttribute('data-theme-option') === applied);
    });
    return applied;
  }

  function init() {
    const { theme } = Storage.getSettings();
    apply(theme || 'light');
  }

  return { THEMES, apply, set, init };

})();
