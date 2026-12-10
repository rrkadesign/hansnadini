/* खोज: search across the Hansanadini commentary, entirely in the browser (works from a web host and from file://). */
(function () {
  'use strict';
  var SRC = window.HN_SOURCES || [];            // [key, href, title, short title]
  var DATA = {}, NORM = {}, waiting = {};

  // the search data files call HN.add(key, rows); rows: [id, kind, label, text, verseNumbers?]
  window.HN = { add: function (k, rows) {
    DATA[k] = rows;
    (waiting[k] || []).forEach(function (f) { f(); });
    delete waiting[k];
  } };
  function load(k) {
    return new Promise(function (res, rej) {
      if (DATA[k]) return res(DATA[k]);
      (waiting[k] = waiting[k] || []).push(function () { res(DATA[k]); });
      if (document.querySelector('script[data-k="' + k + '"]')) return;
      var s = document.createElement('script');
      s.src = 'search/' + k + '.js'; s.async = true; s.setAttribute('data-k', k);
      s.onerror = function () { rej(k); };
      document.head.appendChild(s);
    });
  }

  // Spelling-tolerant form of a text, so the book's old spellings match the way people type today:
  // धर्म्म = धर्म, आचार्य्य = आचार्य, कर्त्तव्य = कर्तव्य (doubled letter after र्), तत्त्व = तत्व, सन्त = संत (nasal before a
  // consonant), भगवान् = भगवान (final halant), ँ = ं, nukta and visarga ignored, Devanagari digits = 0-9, punctuation = space.
  // m[j] is the position in the original of output character j, so a match can be shown in the original text.
  var DEV = '०१२३४५६७८९', PUNCT = /[।॥,;:!?'"“”‘’()\[\]{}\-–—.॰…\/|*]/;
  var CONS = /[क-हक़-य़]/, NASAL = 'ङञणनम', NUKTA = { 'क़': 'क', 'ख़': 'ख', 'ग़': 'ग', 'ज़': 'ज', 'ड़': 'ड', 'ढ़': 'ढ', 'फ़': 'फ', 'य़': 'य' };
  function normMap(s) {
    var t = '', m = [], n = s.length;
    for (var i = 0; i < n; i++) {
      var c = s[i], d = DEV.indexOf(c);
      if (d >= 0) { t += String(d); m.push(i); continue; }
      if (c === '़' || c === 'ः' || c === '‌' || c === '‍') continue;
      if (NUKTA[c]) c = NUKTA[c];
      if (c === 'ँ') c = 'ं';
      if (PUNCT.test(c)) { t += ' '; m.push(i); continue; }
      if (c === '्' && !(i + 1 < n && CONS.test(s[i + 1]))) continue;                       // final halant
      if (NASAL.indexOf(c) > -1 && s[i + 1] === '्' && i + 2 < n && CONS.test(s[i + 2]) && !(s[i + 2] === c && i >= 2 && s[i - 1] === '्' && s[i - 2] === 'र')) {  // सन्त -> संत
        t += 'ं'; m.push(i); i += 1; continue;
      }
      if (CONS.test(c) && s[i + 1] === '्' && s[i + 2] === c &&
          ((i >= 2 && s[i - 1] === '्' && s[i - 2] === 'र') || (c === 'त' && s[i + 3] === '्' && s[i + 4] === 'व'))) {
        t += c; m.push(i); i += 2; continue;                                                  // र्म्म -> र्म, त्त्व -> त्व
      }
      t += c.toLowerCase(); m.push(i);
    }
    return { t: t, m: m };
  }
  function norm(s) { return normMap(s).t; }
  function normQuery(q) { return norm(q).replace(/\s+/g, ' ').trim(); }
  function normRows(k) {
    if (!NORM[k]) NORM[k] = DATA[k].map(function (r) { return norm(r[3]); });
    return NORM[k];
  }
  // a match at [p, p+len) of the normalised text -> [start, end) in the original
  function orig(text, p, len) {
    var m = normMap(text).m;
    var a = m[p], b = (p + len - 1 < m.length ? m[p + len - 1] : text.length - 1) + 1;
    while (b < text.length && /[ऀ-ःऺ-ॏॢॣ]/.test(text[b])) b++;   // keep trailing vowel signs
    return [a, b];
  }
  // the small all-verses file: split it per page once, as 'm:<key>' -> rows shaped like a page's own rows
  function loadMool() {
    return load('mool').then(function (all) {
      if (!DATA['m:ch01']) {
        SRC.forEach(function (s) { DATA['m:' + s[0]] = []; });
        all.forEach(function (r) { (DATA['m:' + r[0]] = DATA['m:' + r[0]] || []).push(r.slice(1)); });
      }
    });
  }
  var esc = function (s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var dn = function (n) { return String(n).replace(/\d/g, function (d) { return DEV[d]; }); };
  var KIND = { v: 'मूल श्लोक', l: '', p: 'टीका', q: 'उद्धरण', c: 'पाठ' };

  var form = document.querySelector('.kform'), input = document.getElementById('kq');
  var status = document.querySelector('.kstatus'), out = document.querySelector('.kres'), tips = document.querySelector('.ktips');
  if (!form) return;
  var run = 0;

  function link(src, id, q) { return src[1] + '?khoj=' + encodeURIComponent(q) + '#' + id; }
  function snippetAt(text, np, nlen) { var r = orig(text, np, nlen); return snippet(text, r[0], r[1] - r[0]); }
  function snippet(text, pos, len) {
    var a = Math.max(0, pos - 90), b = Math.min(text.length, pos + len + 90);
    if (a > 0) { var sp = text.indexOf(' ', a); if (sp > -1 && sp < pos) a = sp + 1; }
    if (b < text.length) { var sp2 = text.lastIndexOf(' ', b); if (sp2 > pos + len) b = sp2; }
    return (a > 0 ? '… ' : '') + esc(text.slice(a, pos)) + '<mark class="hit">' + esc(text.slice(pos, pos + len)) + '</mark>' +
      esc(text.slice(pos + len, b)) + (b < text.length ? ' …' : '');
  }
  function snippetWords(text, ntext, words) {
    var first = -1, len = 0;
    words.forEach(function (w) { var i = ntext.indexOf(w); if (i > -1 && (first < 0 || i < first)) { first = i; len = w.length; } });
    return snippetAt(text, first, len);
  }
  function kindLabel(r) {
    if (r[1] === 'v') return r[4] && r[4].length ? 'श्लोक ' + r[4].map(dn).join(', ') : KIND.v;
    if (r[1] === 'l') return r[2];
    return KIND[r[1]];
  }

  // ---------- verse number: "2.47", "२.४७", "2 47", "अध्याय 2 श्लोक 47"
  function verseQuery(nq) {
    var m = nq.match(/^(?:अध्याय )?(\d{1,2}) (?:श्लोक )?(\d{1,3})$/);
    if (!m) return null;
    var c = +m[1], v = +m[2];
    return c >= 1 && c <= 18 ? { c: c, v: v } : null;
  }
  function showVerse(t, q, my) {
    var key = 'ch' + (t.c < 10 ? '0' : '') + t.c;
    var src = SRC.filter(function (s) { return s[0] === key; })[0];
    var head = '<h2 class="sec2">अध्याय ' + dn(t.c) + ', श्लोक ' + dn(t.v) + '</h2>';
    if (t.c === 15) {
      out.innerHTML = head + '<p class="kcard">पञ्चदश अध्याय का पाठ अभी मूल ग्रन्थ के चित्रों में है। <a href="adhyay-15.html">पञ्चदश अध्याय के पृष्ठ देखें</a></p>';
      status.textContent = ''; return Promise.resolve();
    }
    if (t.c === 4 && t.v <= 18) {
      out.innerHTML = head + '<p class="kcard">चतुर्थ अध्याय के श्लोक १ से १८ अभी मूल ग्रन्थ के चित्रों में हैं। <a href="adhyay-04.html#mool-prishth">मूल ग्रन्थ के पृष्ठ देखें</a></p>';
      status.textContent = ''; return Promise.resolve();
    }
    status.textContent = 'श्लोक खोजा जा रहा है…';
    return loadMool().then(function () {
      if (my !== run) return;
      var rows = DATA['m:' + key] || [];
      var hits = rows.filter(function (r) { return r[1] === 'v' && r[4] && r[4].indexOf(t.v) > -1; });
      var html = head;
      if (hits.length) {
        hits.forEach(function (r) {
          html += '<a class="kverse" href="' + src[1] + '#' + r[0] + '"><span class="kv-l">' + esc(src[2]) + '</span>' +
            '<span class="kv-t" lang="sa">' + r[3].split(' / ').map(esc).join('<br>') + '</span><span class="kv-go">पदच्छेद, पदार्थ और भावार्थ सहित पढ़ें</span></a>';
        });
        status.textContent = '';
      } else {
        var near = rows.filter(function (r) { return r[1] === 'v' && r[4] && r[4].length; })
          .sort(function (a, b) { return Math.abs(a[4][0] - t.v) - Math.abs(b[4][0] - t.v); }).slice(0, 3)
          .sort(function (a, b) { return a[4][0] - b[4][0]; });
        html += '<p class="kcard">टंकित पाठ में यह श्लोक-संख्या नहीं मिली (कुछ स्थानों पर टंकण में संख्या छूटी या भिन्न है)। पास के श्लोक:</p><ul class="klist">' +
          near.map(function (r) { return '<li><a href="' + src[1] + '#' + r[0] + '"><b>श्लोक ' + r[4].map(dn).join(', ') + '</b> ' + esc(r[3].split(' / ')[0]) + '</a></li>'; }).join('') + '</ul>';
        status.textContent = '';
      }
      html += '<p class="muted kalso">इन अंकों वाले शब्द भी खोजने हों तो <a href="khoj.html?q=' + encodeURIComponent(q) + '&amp;m=text">यहाँ देखें</a>।</p>';
      out.innerHTML = html;
    });
  }

  // ---------- text search, chapter by chapter, results shown as they come
  var SHOW = 25;
  function textSearch(q, nq, mode, my) {
    var words = nq.split(' ').filter(Boolean);
    out.innerHTML = '';
    var total = 0, places = 0, i = 0, anyWords = false;
    function group(src, items, n) {
      var sec = document.createElement('section'); sec.className = 'kgroup';
      var html = '<h3 class="kh"><a href="' + src[1] + '">' + esc(src[2]) + '</a> <small>(' + dn(n) + ')</small></h3><ol class="klist">';
      items.forEach(function (it, j) {
        html += '<li' + (j >= SHOW ? ' hidden' : '') + '><a href="' + link(src, it.r[0], q) + '">' +
          (kindLabel(it.r) ? '<span class="kk">' + esc(kindLabel(it.r)) + '</span>' : '') +
          '<span class="ks"' + (it.r[1] === 'v' || it.r[1] === 'q' ? ' lang="sa"' : '') + '>' + it.html + '</span></a></li>';
      });
      html += '</ol>';
      if (items.length > SHOW) html += '<button type="button" class="kmore btn ghost">इस भाग के सभी ' + dn(items.length) + ' परिणाम दिखाएँ</button>';
      sec.innerHTML = html;
      var more = sec.querySelector('.kmore');
      if (more) more.addEventListener('click', function () {
        sec.querySelectorAll('li[hidden]').forEach(function (li) { li.hidden = false; });
        more.remove();
      });
      out.appendChild(sec);
    }
    function searchSource(src, all) {
      var k = mode === 'mool' ? 'm:' + src[0] : src[0];
      var rows = DATA[k], nrows = normRows(k), items = [], n = 0;
      for (var r = 0; r < rows.length; r++) {
        if (mode === 'mool' && rows[r][1] !== 'v') continue;
        var t = nrows[r];
        if (!all) {
          var p = t.indexOf(nq);
          if (p < 0) continue;
          var c = 0, pp = p; while (pp > -1) { c++; pp = t.indexOf(nq, pp + nq.length); }
          n += c;
          items.push({ r: rows[r], html: snippetAt(rows[r][3], p, nq.length) });
        } else {
          if (!words.every(function (w) { return t.indexOf(w) > -1; })) continue;
          n += 1;
          items.push({ r: rows[r], html: snippetWords(rows[r][3], t, words) });
        }
      }
      return { items: items, n: n };
    }
    function step(all) {
      if (my !== run) return Promise.resolve();
      if (i >= SRC.length) {
        if (!total && !all && words.length > 1) {
          // no exact phrase: look for rows that have every word
          i = 0; anyWords = true;
          status.textContent = 'पूरा वाक्यांश नहीं मिला; सभी शब्द अलग-अलग खोजे जा रहे हैं…';
          return step(true);
        }
        status.textContent = total
          ? 'कुल ' + dn(total) + (anyWords ? ' अनुच्छेदों में सभी शब्द मिले' : ' बार मिला') + ', ' + dn(places) + ' भागों में।'
          : '“' + q + '” कहीं नहीं मिला। वर्तनी बदलकर देखें (जैसे ँ / ं, या शब्द का छोटा अंश)।';
        return Promise.resolve();
      }
      var src = SRC[i];
      status.textContent = 'खोजा जा रहा है: ' + src[3] + ' (' + dn(i + 1) + '/' + dn(SRC.length) + ')…';
      return (mode === 'mool' ? loadMool() : load(src[0])).then(function () {
        if (my !== run) return;
        var res = searchSource(src, all);
        if (res.items.length) { total += res.n; places++; group(src, res.items, all ? res.items.length : res.n); }
        i++;
        return new Promise(function (r) { setTimeout(r, 0); }).then(function () { return step(all); });
      }, function () {
        status.textContent = 'खोज की सामग्री लोड नहीं हो सकी (' + src[3] + ')।';
      });
    }
    return step(false);
  }

  function go(q, mode, push) {
    q = (q || '').trim();
    var my = ++run;
    if (push) {
      var u = 'khoj.html' + (q ? '?q=' + encodeURIComponent(q) + (mode && mode !== 'all' ? '&m=' + mode : '') : '');
      try { history.replaceState(null, '', u); } catch (e) {}
    }
    if (tips) tips.hidden = !!q;
    if (!q) { out.innerHTML = ''; status.textContent = ''; return; }
    var nq = normQuery(q);
    if (nq.length < 2) { status.textContent = 'कम से कम दो अक्षर लिखें।'; out.innerHTML = ''; return; }
    document.title = q + ' | खोज | हंसनादिनी टीका';
    var vq = mode === 'text' ? null : verseQuery(nq);
    if (vq) return showVerse(vq, q, my);
    return textSearch(q, nq, mode === 'mool' ? 'mool' : 'all', my);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var m = form.querySelector('input[name="m"]:checked');
    go(input.value, m ? m.value : 'all', true);
  });
  form.querySelectorAll('input[name="m"]').forEach(function (r) {
    r.addEventListener('change', function () { if (input.value.trim()) go(input.value, r.value, true); });
  });

  var params = new URLSearchParams(location.search);
  var q0 = params.get('q') || '', m0 = params.get('m') || 'all';
  if (m0 === 'mool') { var rm = form.querySelector('input[value="mool"]'); if (rm) rm.checked = true; }
  if (q0) { input.value = q0; go(q0, m0, false); } else { input.focus(); }
})();
