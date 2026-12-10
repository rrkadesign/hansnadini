(function () {
  var root = document.documentElement;
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  // theme toggle
  var tb = document.querySelector('.theme');
  if (tb) tb.addEventListener('click', function () {
    var t = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = t; save('hn-theme', t);
  });

  // font size
  document.querySelectorAll('[data-fs]').forEach(function (b) {
    b.addEventListener('click', function () {
      var cur = parseFloat(getComputedStyle(root).getPropertyValue('--fs')) || 19;
      var n = Math.max(14, Math.min(28, cur + parseFloat(b.dataset.fs)));
      root.style.setProperty('--fs', n + 'px'); save('hn-fs', n);
    });
  });

  // mobile menu
  var mb = document.querySelector('.menu'), nav = document.getElementById('nav');
  if (mb && nav) mb.addEventListener('click', function () {
    var o = nav.classList.toggle('open'); mb.setAttribute('aria-expanded', o);
  });

  // back to top
  var tt = document.querySelector('.totop');
  if (tt) {
    window.addEventListener('scroll', function () { tt.classList.toggle('show', window.scrollY > 900); }, { passive: true });
    tt.addEventListener('click', function () {
      var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    });
  }

  // proof-reading view: page.html?proof=1 highlights words whose vowel signs / marks are mis-typed
  if (/[?&]proof=1/.test(location.search)) {
    var C = 'क-हक़-य़', V = 'ऄ-औॠॡ', M = 'ा-ौॢॣ', D = 'ँ-ः';
    var BAD = new RegExp([
      '(?:^|[^' + C + '़])[' + M + ']', '[' + M + '][' + M + ']', '(?:^|[^' + C + '़])्',
      '्[' + M + D + '़]', '््', '(?:^|[^' + C + V + M + '़' + D + '])[' + D + ']',
      '([' + D + '])\\1', '(?:^|[^' + C + '])़', '[' + V + '][' + M + ']'
    ].join('|'));
    var main = document.getElementById('main'), n = 0;
    var tw = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, null), nodes = [], t;
    while ((t = tw.nextNode())) if (/[ऀ-ॿ]/.test(t.nodeValue) && !t.parentNode.closest('.toc,.chero,.symbols,.note,.vnum,.tag')) nodes.push(t);
    nodes.forEach(function (node) {
      var parts = node.nodeValue.split(/(\s+)/), hit = false;
      // a word continued from the previous element (bold / coloured span) is not a word start
      var glued = node.previousSibling && !/\s$/.test(node.previousSibling.textContent || ' ');
      var frag = document.createDocumentFragment();
      parts.forEach(function (p, i) {
        if (p && !/^\s+$/.test(p) && !(i === 0 && glued) && BAD.test(p)) {
          var m = document.createElement('mark'); m.className = 'chk'; m.textContent = p; frag.appendChild(m); hit = true; n++;
        } else frag.appendChild(document.createTextNode(p));
      });
      if (hit) node.parentNode.replaceChild(frag, node);
    });
    var bar = document.createElement('div'); bar.className = 'proofbar';
    bar.textContent = 'प्रूफ़-दृश्य: पीले शब्द (' + n + ') टंकण-त्रुटि के सन्देह वाले हैं। इन्हें मूल ग्रन्थ से मिलाकर सुधारें।';
    main.insertBefore(bar, main.firstChild);
    root.dataset.theme = 'light';
  }

  // opened from a search result (page.html?khoj=word#p12): mark the word in that passage
  (function () {
    var q = null;
    try { q = new URLSearchParams(location.search).get('khoj'); } catch (e) {}
    var id = decodeURIComponent((location.hash || '').slice(1));
    var box = id && document.getElementById(id);
    if (!q || !box) return;
    // the same spelling-tolerant matching as the search page (khoj.js normMap): m maps back to the original text
    var DEVD = '०१२३४५६७८९', PUN = /[।॥,;:!?'"“”‘’()\[\]{}\-–—.॰…\/|*]/;
    var CONS = /[क-हक़-य़]/, NASAL = 'ङञणनम', NUKTA = { 'क़': 'क', 'ख़': 'ख', 'ग़': 'ग', 'ज़': 'ज', 'ड़': 'ड', 'ढ़': 'ढ', 'फ़': 'फ', 'य़': 'य' };
    var normMap = function (s) {
      var t = '', m = [], n = s.length;
      for (var i = 0; i < n; i++) {
        var c = s[i], d = DEVD.indexOf(c);
        if (d >= 0) { t += String(d); m.push(i); continue; }
        if (c === '़' || c === 'ः' || c === '‌' || c === '‍') continue;
        if (NUKTA[c]) c = NUKTA[c];
        if (c === 'ँ') c = 'ं';
        if (PUN.test(c)) { t += ' '; m.push(i); continue; }
        if (c === '्' && !(i + 1 < n && CONS.test(s[i + 1]))) continue;
        if (NASAL.indexOf(c) > -1 && s[i + 1] === '्' && i + 2 < n && CONS.test(s[i + 2]) && !(s[i + 2] === c && i >= 2 && s[i - 1] === '्' && s[i - 2] === 'र')) { t += 'ं'; m.push(i); i += 1; continue; }
        if (CONS.test(c) && s[i + 1] === '्' && s[i + 2] === c &&
            ((i >= 2 && s[i - 1] === '्' && s[i - 2] === 'र') || (c === 'त' && s[i + 3] === '्' && s[i + 4] === 'व'))) { t += c; m.push(i); i += 2; continue; }
        t += c.toLowerCase(); m.push(i);
      }
      return { t: t, m: m };
    };
    var nq = normMap(q).t.replace(/\s+/g, ' ').trim();
    if (nq.length < 2) return;
    box.classList.add('khoj-target');
    var mark = function (needles) {
      var n = 0, tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, null), nodes = [], t;
      while ((t = tw.nextNode())) nodes.push(t);
      nodes.forEach(function (node) {
        var text = node.nodeValue, nm = normMap(text), nt = nm.t, cuts = [];
        var toOrig = function (a, b) {
          var s = nm.m[a], e = (b - 1 < nm.m.length ? nm.m[b - 1] : text.length - 1) + 1;
          while (e < text.length && /[ऀ-ःऺ-ॏॢॣ]/.test(text[e])) e++;
          return [s, e];
        };
        needles.forEach(function (w) { var i = nt.indexOf(w); while (i > -1) { cuts.push(toOrig(i, i + w.length)); i = nt.indexOf(w, i + w.length); } });
        if (!cuts.length) return;
        cuts.sort(function (a, b) { return a[0] - b[0]; });
        var frag = document.createDocumentFragment(), at = 0;
        cuts.forEach(function (c) {
          if (c[0] < at) return;
          frag.appendChild(document.createTextNode(text.slice(at, c[0])));
          var m = document.createElement('mark'); m.className = 'hit'; m.textContent = text.slice(c[0], c[1]);
          frag.appendChild(m); at = c[1]; n++;
        });
        frag.appendChild(document.createTextNode(text.slice(at)));
        node.parentNode.replaceChild(frag, node);
      });
      return n;
    };
    if (!mark([nq])) mark(nq.split(' ').filter(function (w) { return w.length > 1; }));
    var back = document.createElement('a');
    back.className = 'kback'; back.href = 'khoj.html?q=' + encodeURIComponent(q);
    back.textContent = 'खोज के परिणामों पर लौटें';
    box.parentNode.insertBefore(back, box);
    // bring the passage, with the link above it, into view below the sticky header
    var show = function () { back.scrollIntoView({ block: 'start' }); };
    requestAnimationFrame(show);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(show);
    window.addEventListener('load', function () { setTimeout(show, 50); });
  })();

  // visitor counter (आगंतुक संख्या): free public counter at abacus.jasoncameron.dev, its own count for this site.
  // One count per browser session, on whichever page the visitor arrives; the total is shown on the home page only.
  // Nothing about the visitor is sent.
  (function () {
    var vc = document.querySelector('.visitors .vc');
    var API = 'https://abacus.jasoncameron.dev', NS = 'hansnadini-tika-m3x8', KEY = 'visitors';
    var host = location.hostname;
    var local = location.protocol === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '';
    var fmt = function (n) { return Number(n).toLocaleString('hi-IN'); };
    var cached = null, counted = null;
    try { cached = sessionStorage.getItem('hn-vc'); counted = sessionStorage.getItem('hn-counted'); } catch (e) {}
    if (local) {
      if (vc) { vc.textContent = '—'; vc.title = 'स्थानीय पूर्वावलोकन में गिनती नहीं होती; वेबसाइट प्रकाशित होने पर संख्या दिखेगी'; }
      return;
    }
    if (!vc && counted) return;              // already counted this visit, nothing to show here
    if (vc && cached) vc.textContent = fmt(cached);
    fetch(API + (counted ? '/get/' : '/hit/') + NS + '/' + KEY)
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (j) {
        if (typeof j.value !== 'number') return;
        try { sessionStorage.setItem('hn-counted', '1'); sessionStorage.setItem('hn-vc', j.value); } catch (e) {}
        if (vc) vc.textContent = fmt(j.value);
      })
      .catch(function () { if (vc && !cached) vc.textContent = '—'; });
  })();

  // verse index: highlight the verse being read; collapse on small screens
  var toc = document.querySelector('.toc');
  if (toc) {
    var det = toc.querySelector('details');
    var narrow = window.matchMedia('(max-width: 980px)');
    if (det && narrow.matches) det.open = false;
    // a window widened to desktop size shows the full list again (it sits in the side column there)
    if (det && narrow.addEventListener) narrow.addEventListener('change', function (e) { if (!e.matches) det.open = true; });
    var links = {};
    toc.querySelectorAll('a[href^="#"]').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
    var current = null;
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting && links[e.target.id]) {
            if (current) current.classList.remove('on');
            current = links[e.target.id]; current.classList.add('on');
            var r = current.getBoundingClientRect(), tr = toc.getBoundingClientRect();
            if (r.top < tr.top || r.bottom > tr.bottom) toc.scrollTop += r.top - tr.top - tr.height / 3;
          }
        });
      }, { rootMargin: '-20% 0px -70% 0px' });
      document.querySelectorAll('section.verse').forEach(function (s) { io.observe(s); });
    }
    toc.addEventListener('click', function (e) {
      if (e.target.closest('a') && det && window.matchMedia('(max-width: 980px)').matches) det.open = false;
    });
  }
})();
