/* Hero previews: hover (desktop) or in-view (touch) plays a short silent clip of the real system.
   Videos load only on first use (preload=none), so the page's first paint is unchanged. */
(function () {
  var figs = document.querySelectorAll('.v2-collage [data-preview]');
  if (!figs.length) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saveData = navigator.connection && navigator.connection.saveData;
  if (reduce || saveData) return;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function load(fig) {
    var v = fig.querySelector('video');
    if (!v || v.dataset.ready) return v;
    var base = fig.getAttribute('data-preview');
    v.innerHTML = '<source src="' + base + '.webm" type="video/webm"><source src="' + base + '.mp4" type="video/mp4">';
    v.dataset.ready = '1';
    v.load();
    return v;
  }
  function play(fig) {
    var v = load(fig); if (!v) return;
    var p = v.play(); if (p && p.catch) p.catch(function () {});
    v.addEventListener('playing', function () { fig.classList.add('is-playing'); }, { once: true });
    if (!v.paused) fig.classList.add('is-playing');
  }
  function stop(fig) {
    var v = fig.querySelector('video'); fig.classList.remove('is-playing');
    if (v && v.dataset.ready) { v.pause(); }
  }

  figs.forEach(function (fig) {
    var link = fig.closest('a') || fig;
    if (fine) {
      link.addEventListener('pointerenter', function () { play(fig); });
      link.addEventListener('pointerleave', function () { stop(fig); });
      link.addEventListener('focus', function () { play(fig); });
      link.addEventListener('blur', function () { stop(fig); });
    }
  });

  if (!fine && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.isIntersecting ? play(e.target) : stop(e.target); });
    }, { threshold: 0.6 });
    figs.forEach(function (f) { io.observe(f); });
  }
})();
