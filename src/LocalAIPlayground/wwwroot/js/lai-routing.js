// Fragment (hash) routing interop surface, mirroring policy-playground's pg.* app.js.
// GitHub Pages serves index.html only for the site root and returns a bare 404 for every
// other unmatched path, so routes are carried in the URL fragment (#/needle). Direct entry,
// refresh and back/forward all work on a static host because the fragment never reaches
// the server. No telemetry, no network calls, no dependencies.
window.lai = window.lai || {};
window.lai.hashRoute = function () {
    var h = window.location.hash || '';
    if (h.indexOf('#/') === 0) { return decodeURIComponent(h.substring(2)); }
    return '';
};
window.lai.setHashRoute = function (route) {
    var basePath = new URL(document.baseURI).pathname;
    var desired = route ? ('#/' + route) : '';
    if ((window.location.pathname + window.location.search + window.location.hash) !== basePath + desired) {
        window.history.replaceState(window.history.state, '', basePath + desired);
    }
};
window.lai.onHashChange = function (ref) {
    window.addEventListener('hashchange', function () { ref.invokeMethodAsync('HashChanged'); });
};
window.lai.onLinkClick = function (ref) {
    document.addEventListener('click', function (e) {
        var a = (e.target && e.target.closest) ? e.target.closest('a[href^="#/"]') : null;
        if (!a) { return; }
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) { return; }
        e.preventDefault();
        ref.invokeMethodAsync('NavigateFromLink', decodeURIComponent(a.getAttribute('href').substring(2)));
    });
};
