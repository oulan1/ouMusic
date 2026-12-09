(function (globalScope) {
  const APP_VERSION = '2.7.63';
  const APP_BUILD = 'r1';

  globalScope.OUMUSIC_VERSION = APP_VERSION;
  globalScope.OUMUSIC_BUILD = APP_BUILD;
  globalScope.OUMUSIC_CACHE_NAME = `oumusic-shell-v${APP_VERSION}-${APP_BUILD}`;

  function syncAppVersionDom() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-app-version]').forEach((el) => {
      el.textContent = APP_VERSION;
    });
  }

  globalScope.syncAppVersionDom = syncAppVersionDom;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', syncAppVersionDom, { once: true });
    } else {
      syncAppVersionDom();
    }
  }
})(typeof self !== 'undefined' ? self : window);
