// lai-env — small browser-environment surface used by the playground UI:
// environment facts for exports/diagnostics, the light/dark theme, and a local
// file download helper. No network calls, no analytics, no storage beyond the
// theme preference the user chooses.
window.lai = window.lai || {};

window.lai.env = function () {
  const root = document.documentElement;
  return {
    userAgent: navigator.userAgent,
    platform: navigator.platform || null,
    language: navigator.language || null,
    theme: root.getAttribute('data-theme') || null,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio || null,
    hardwareConcurrency: navigator.hardwareConcurrency || null,
    online: navigator.onLine,
    pageUrl: window.location.href,
  };
};

window.lai.theme = {
  get: function () {
    return document.documentElement.getAttribute('data-theme') ||
      (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  },
  set: function (theme) {
    const value = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', value);
    try { localStorage.setItem('lai-theme', value); } catch { /* storage may be blocked */ }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', value === 'light' ? '#f6f7f9' : '#0f1115');
    return value;
  },
  init: function () {
    let stored = null;
    try { stored = localStorage.getItem('lai-theme'); } catch { /* storage may be blocked */ }
    const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    return window.lai.theme.set(stored || (prefersLight ? 'light' : 'dark'));
  },
};

window.lai.download = function (filename, text, mime) {
  const blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
};

window.lai.copy = async function (text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  return false;
};
