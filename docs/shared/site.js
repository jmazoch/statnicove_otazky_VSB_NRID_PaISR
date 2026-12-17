/* Společné chování všech stránek: menu, obsah, přehrávač podcastu, zvětšení obrázků, předchozí/další.
   Nová otázka = jeden řádek v NAV (a jeden řádek v index.html). */
(function () {
  'use strict';
  var NAV = [
    { id: 'rs', dir: 'RS', label: 'RS (1–7)', items: [
      ['1_RS_synteza_spojitech_regulacnich_obvodu.html', '1. Syntéza spojitých regulačních...'],
      ['2_RS_prakticke_aspekty_pid_regulatoru.html', '2. Praktické aspekty PID...'],
      ['3_RS_stavova_regulace.html', '3. Stavová regulace'],
      ['4_RS_rozvetvene_a_vicerozmerne_regulacni_obvody.html', '4. Rozvětvené a vícerozměrné...'],
      ['5_RS_synteza_nelinearnich_r_o.html', '5. Syntéza nelineárních...'],
      ['6_RS_staticka_optimalizace.html', '6. Statická optimalizace'],
      ['7_RS_dynamicka_optimalizace.html', '7. Dynamická optimalizace']] },
    { id: 'pmzs', dir: 'PMZS', label: 'PMZS (8–14)', items: [
      ['8_statnice_okenni_funkce.html', '8. Váhové okenní funkce'],
      ['9_statnice_frekvencni.html', '9. Analýzy diskrétního signálu'],
      ['10_frekvencni_spektra_modulace.html', '10. Frekvenční spektra...'],
      ['11_Amplitudové analogové modulace, úhlové analogové modulace.html', '11. Amplitudové a úhlové analogové modulace'],
      ['12_Systémy pro zpracování signálu.html', '12. Systémy pro zpracování...'],
      ['13_prevody_PCM_PAM_PWM_PPM_PNM.html', '13. Převod analogové...'],
      ['14_Digitální modulace signálu.html', '14. Digitální modulace']] },
    { id: 'ms', dir: 'MS', label: 'MS (15–20)', items: [
      ['15_Obecné vlastnosti měřicího informačního systému.html', '15. Obecné vlastnosti MIS'],
      ['16_priciny_vzniku_chyb_v_mericich_informacnich_systemech.html', '16. Příčiny chyb...'],
      ['17_Statistické_parametry_měřícího_signálu.html', '17. Statistické parametry...'],
      ['18_Statické_a_dynamické_vlastnosti_MIS.html', '18. Statické a dynamické...'],
      ['19_Přehled základních typů drátových a bezdrátový.html', '19. Drátové a bezdrátové...'],
      ['20_EMC.html', '20. EMC a kvalita signálu']] },
    { id: 'paisr', dir: 'PaISR', label: 'PaISR', items: [
      ['statnice_freertos.html', 'FreeRTOS'],
      ['SW_Engineering.html', 'SWI'],
      ['mobilni_platformy_statnice.html', 'Android']] }
  ];

  var doc = document, root = doc.documentElement;
  var $ = function (s, el) { return (el || doc).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(s)); };
  function el(tag, attrs, html) {
    var e = doc.createElement(tag);
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  function store(key, val) {
    try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch (e) { return null; }
  }

  var subject = root.dataset.subject, home = !subject, base = home ? '' : '../';
  var file = decodeURIComponent(location.pathname.split('/').pop()).normalize('NFC');
  root.classList.add('js');

  /* ---- menu ---- */
  var top = $('#topbar');
  (function () {
    var inner = $('.topbar-inner', top);
    inner.appendChild(el('button', { 'class': 'nav-toggle', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'site-nav', 'aria-label': 'Otevřít menu' }, '<span aria-hidden="true"></span>'));
    var html = '<a href="' + base + 'index.html">Main</a><a href="' + (home ? '' : base + 'index.html') + '#otazky">Otázky</a>';
    NAV.forEach(function (g) {
      html += '<div class="nav-item s-' + g.id + (g.id === subject ? ' is-current' : '') + '"><a href="' + (home ? '' : base + 'index.html') + '#' + g.id + '">' + g.label + '</a><div class="nav-dropdown">' +
        g.items.map(function (i) { return '<a href="' + base + g.dir + '/' + encodeURI(i[0]) + '"' + (g.id === subject && i[0].normalize('NFC') === file ? ' aria-current="page"' : '') + '>' + i[1] + '</a>'; }).join('') +
        (g.id === 'pmzs' ? '<a class="nav-sim" href="' + base + 'pmzs_demo.html' + (g.id === subject && parseInt(file, 10) ? '#ot' + parseInt(file, 10) : '') + '">Simulace pro PMZS</a>' : '') + '</div></div>'; // z otázky 8–14 otevře rovnou její simulaci
    });
    inner.appendChild(el('nav', { 'class': 'nav-links', id: 'site-nav' }, html));
    var btn = $('.nav-toggle'), small = matchMedia('(max-width: 900px)');
    function open(v) { top.classList.toggle('is-open', v); btn.setAttribute('aria-expanded', v); btn.setAttribute('aria-label', v ? 'Zavřít menu' : 'Otevřít menu'); }
    btn.onclick = function () { open(!top.classList.contains('is-open')); };
    $$('.nav-item > a').forEach(function (a) {
      a.addEventListener('click', function (e) { if (small.matches) { e.preventDefault(); a.parentNode.classList.toggle('is-open'); } });
    });
    $$('.nav-links > a, .nav-dropdown a').forEach(function (a) { a.addEventListener('click', function () { open(false); }); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { open(false); if (top.contains(doc.activeElement)) doc.activeElement.blur(); } });
  })();

  var page = $('.page');
  if (!page) return;

  /* ---- tabulky: na úzké obrazovce se posouvají samy, ne celá stránka ---- */
  $$('table', page).forEach(function (t) {
    if (t.closest('.table-scroll, mjx-container')) return;
    var w = el('div', { 'class': 'table-scroll' }); t.parentNode.insertBefore(w, t); w.appendChild(t);
  });

  /* ---- schémata: nejmenší šířka, při které má nejmenší písmo aspoň 10 px ---- */
  $$('svg', page).forEach(function (s) {
    if (s.closest('mjx-container, .katex, .js-plotly-plot')) return;
    if (!s.parentNode.matches('figure, .fig, .figure, .diagram-wrap, .svg-container, .img-container, .card')) { var w = el('div', { 'class': 'fig' }); s.parentNode.insertBefore(w, s); w.appendChild(s); }
    var v = s.viewBox.baseVal, min = Infinity;
    $$('text', s).forEach(function (t) { if (t.textContent.trim()) min = Math.min(min, parseFloat(getComputedStyle(t).fontSize)); });
    if (v && v.width && min < Infinity) s.style.setProperty('--mw', Math.round(v.width * Math.min(1, 10 / min) + 18) + 'px');
  });

  /* ---- obsah ---- */
  var EXAM = /umět říct|Shrnutí ke státnic/;
  (function () {
    var heads = $$('h2', page).filter(function (h) { return !h.closest('.mm-modal'); });
    heads.forEach(function (h, i) { if (!h.id) h.id = 'cast-' + (i + 1); });
    var toc = $('.toc', page);
    if (!toc) {
      if (heads.length < 2) return;
      toc = el('div', { 'class': 'toc' }, '<h3>Obsah</h3><ul></ul>');
      heads.forEach(function (h) { var li = el('li'), a = el('a', { href: '#' + h.id }); a.innerHTML = h.innerHTML; li.appendChild(a); toc.lastChild.appendChild(li); });
      var after = $('.podcast', page) || $('.subtitle', page) || $('h1', page);
      after.parentNode.insertBefore(toc, after.nextSibling);
    }
    var title = $('h3', toc), btn = el('button', { 'class': 'toc-btn', type: 'button', 'aria-expanded': 'false' }, '<b></b><span></span>');
    btn.firstChild.textContent = title ? title.textContent : 'Obsah';
    toc.insertBefore(btn, toc.firstChild);
    function open(v) { toc.classList.toggle('is-open', v); btn.setAttribute('aria-expanded', v); }
    btn.onclick = function () { open(!toc.classList.contains('is-open')); };
    doc.addEventListener('click', function (e) { if (!toc.contains(e.target)) open(false); });

    var links = $$('a[href^="#"]', toc).map(function (a) { return { a: a, t: doc.getElementById(decodeURIComponent(a.hash.slice(1))) }; }).filter(function (x) { return x.t; });
    // pořadí v obsahu se může lišit od pořadí na stránce, rozhoduje stránka
    links.sort(function (x, y) { return x.t.compareDocumentPosition(y.t) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1; });
    links.forEach(function (x) { if (EXAM.test(x.a.textContent)) x.a.classList.add('exam'); x.a.addEventListener('click', function () { open(false); }); });

    var bar = el('div', { 'class': 'read-bar', 'aria-hidden': 'true' }), now = null, queued = false;
    top.appendChild(bar);
    function spy() {
      queued = false;
      var max = root.scrollHeight - innerHeight, y = window.scrollY, cur = null;
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';
      links.forEach(function (x) { if (x.t.getBoundingClientRect().top < 170) cur = x; });
      if (max - y < 4 && links.length) { var l = links[links.length - 1]; if (l.t.getBoundingClientRect().top < innerHeight) cur = l; }
      if (cur === now) return;
      if (now) { now.a.classList.remove('is-now'); now.a.removeAttribute('aria-current'); }
      now = cur;
      btn.lastChild.innerHTML = cur ? cur.a.innerHTML : '';
      if (!cur) return;
      cur.a.classList.add('is-now'); cur.a.setAttribute('aria-current', 'true');
      if (toc.scrollHeight > toc.clientHeight) toc.scrollTop = cur.a.offsetTop - toc.clientHeight / 2;
    }
    function ask() { if (!queued) { queued = true; requestAnimationFrame(spy); } }
    addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); spy();
  })();

  /* ---- podcast ---- */
  (function () {
    var box = $('.podcast', page), audio = box && $('audio', box);
    if (!audio) return;
    var key = 'podcast:' + file, rates = [1, 1.25, 1.5, 1.75, 2];
    var ui = el('div', { 'class': 'player' }), play = el('button', { 'class': 'pl-play', type: 'button', 'aria-label': 'Přehrát podcast' });
    var seek = el('input', { 'class': 'pl-seek', type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Pozice v podcastu', disabled: '' });
    var time = el('span', { 'class': 'pl-time' }), rate = el('button', { 'class': 'pl-rate', type: 'button', 'aria-label': 'Rychlost přehrávání' });
    ui.append(play, $('.podcast-label', box), seek, time, rate);
    box.appendChild(ui); audio.hidden = true; audio.removeAttribute('controls');
    function hms(s) { s = Math.floor(s || 0); var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); }
    function setRate(r) { audio.playbackRate = audio.defaultPlaybackRate = r; rate.textContent = String(r).replace('.', ',') + '×'; store('podcast:rychlost', r); }
    function show() {
      var d = audio.duration, p = d ? audio.currentTime / d : 0;
      seek.value = p * 1000; seek.style.setProperty('--p', p * 100 + '%'); seek.setAttribute('aria-valuetext', hms(audio.currentTime));
      time.textContent = d ? hms(audio.currentTime) + ' / ' + hms(d) : '';
    }
    setRate(rates.indexOf(+store('podcast:rychlost')) >= 0 ? +store('podcast:rychlost') : 1);
    rate.onclick = function () { setRate(rates[(rates.indexOf(audio.playbackRate) + 1) % rates.length]); };
    play.onclick = function () { if (audio.paused) audio.play(); else audio.pause(); };
    audio.addEventListener('loadedmetadata', function () { seek.disabled = false; var t = +store(key); if (t > 5 && t < audio.duration - 10) audio.currentTime = t; show(); });
    audio.addEventListener('timeupdate', function () { show(); if (Math.floor(audio.currentTime) % 5 === 0) store(key, Math.floor(audio.currentTime)); });
    audio.addEventListener('ended', function () { store(key, 0); });
    ['play', 'pause'].forEach(function (n) { audio.addEventListener(n, function () { ui.classList.toggle('is-playing', !audio.paused); play.setAttribute('aria-label', audio.paused ? 'Přehrát podcast' : 'Pozastavit podcast'); dock(); }); });
    seek.oninput = function () { if (audio.duration) { audio.currentTime = seek.value / 1000 * audio.duration; show(); } };
    var visible = true;
    function dock() { ui.classList.toggle('is-docked', !visible && (!audio.paused || (ui.classList.contains('is-docked') && audio.currentTime > 0))); }
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; dock(); }, { rootMargin: '-64px 0px 0px' }).observe(box);
  })();

  /* ---- zvětšení obrázků ---- */
  (function () {
    var dlg;
    function zoom(img) {
      if (!dlg) { dlg = el('dialog', { 'class': 'zoom', 'aria-label': 'Zvětšený obrázek' }); doc.body.appendChild(dlg); dlg.onclick = function () { dlg.close(); }; }
      var c = img.closest('.crop'), big = el('img', { src: img.src, alt: img.alt }); // výřez ze skenu se otevře jako celá strana, posunutá na zobrazené místo
      big.style.setProperty('--nw', (img.naturalWidth || 900) + 'px'); dlg.classList.toggle('full', !!c || img.naturalHeight > img.naturalWidth); dlg.replaceChildren(big); dlg.showModal();
      var a = img.getBoundingClientRect(), b = c && c.getBoundingClientRect(); dlg.scrollTop = c ? (b.top - a.top) / a.height * big.offsetHeight - 12 : 0; dlg.scrollLeft = 0;
    }
    $$('img', page).forEach(function (img) {
      if (img.closest('a, .mm-modal')) return;
      img.tabIndex = 0; img.setAttribute('role', 'button'); img.setAttribute('aria-haspopup', 'dialog');
      img.onclick = function () { zoom(img); };
      img.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zoom(img); } };
    });
  })();

  /* ---- předchozí / další otázka ---- */
  (function () {
    var all = [], at = -1;
    NAV.forEach(function (g) { g.items.forEach(function (i) { if (g.id === subject && i[0].normalize('NFC') === file) at = all.length; all.push({ g: g, f: i[0], t: i[1] }); }); });
    if (at < 0) return;
    var nav = el('nav', { 'class': 'pager', 'aria-label': 'Další otázky' });
    [[all[at - 1], 'prev'], [all[at + 1], 'next']].forEach(function (x) {
      if (!x[0]) return;
      var a = el('a', { 'class': x[1] + ' s-' + x[0].g.id, rel: x[1], href: base + x[0].g.dir + '/' + encodeURI(x[0].f) }, '<span></span>'); a.firstChild.textContent = x[0].t; nav.appendChild(a);
    });
    page.appendChild(nav);
  })();

  /* ---- vzorce ---- */
  if (window.renderMathInElement) {
    var opt = { throwOnError: false, strict: 'ignore', delimiters: [{ left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }] };
    renderMathInElement(page, opt);
    // interpunkce za vzorcem nesmí spadnout sama na nový řádek: drží se posledního kusu vzorce
    $$('.katex', page).forEach(function (k) {
      var next = k.parentNode.nextSibling, m = next && next.nodeType === 3 && !k.closest('.katex-display') && /^[.,;:!?)\]“%–-]+/.exec(next.data);
      if (!m) return;
      var bases = $$('.base', k), last = bases[bases.length - 1];
      last.appendChild(el('span', { 'class': 'after' }, m[0]));
      next.data = next.data.slice(m[0].length);
    });
    $$('.mm-math-block').forEach(function (b) { if (!$('.katex', b)) katex.render(b.textContent, b, { throwOnError: false, strict: 'ignore', displayMode: true }); });
  }
})();
