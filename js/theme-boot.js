/**
 * NEWS AI v4.8.0 — Zero-FOUC Theme & Font-Scale Head Bootstrap
 */
(function () {
  'use strict';
  var THEME_COLORS = { dark: '#09090b', light: '#f4f4f5', indigo: '#080b18' };
  try {
    var savedTheme = localStorage.getItem('news_theme') || 'dark';
    if (!Object.prototype.hasOwnProperty.call(THEME_COLORS, savedTheme)) savedTheme = 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    var metaTc = document.getElementById('meta-theme-color');
    if (metaTc) metaTc.setAttribute('content', THEME_COLORS[savedTheme]);
    var savedFs = parseFloat(localStorage.getItem('news_fs') || '1');
    if (!isNaN(savedFs) && savedFs >= 0.85 && savedFs <= 1.35) {
      document.documentElement.style.setProperty('--font-scale', String(savedFs));
    }
  } catch (e) {}
})();
