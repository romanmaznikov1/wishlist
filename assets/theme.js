/* Applies the saved light/dark choice before the page paints (avoids a flash). */
(function () {
  try {
    var t = localStorage.getItem('wl-theme');
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  } catch (e) { /* storage unavailable */ }
})();
