// Token Radar dashboard: board, detail, live tokens and the model, no network.
// State lives in the URL hash, so a link opens the same view: #view=board|live|model,
// #detail=<slug>, #q=<text>, #category=<name>, #chain=<name>, #watchlist=1.
(function () {
  'use strict';
  var D = window.RADAR;
  if (!D) { document.body.textContent = 'No radar data loaded.'; return; }

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var money = function (n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  };
  var pct = function (n) {
    if (n === null || n === undefined) return '—';
    var s = (n > 0 ? '+' : '') + n.toFixed(1) + '%';
    return '<span class="' + (n > 0 ? 'up' : n < 0 ? 'down' : '') + '">' + s + '</span>';
  };
  var age = function (d) {
    if (d === null || d === undefined) return '—';
    if (d < 30) return d + 'd';
    if (d < 365) return Math.round(d / 30) + 'mo';
    return (d / 365).toFixed(1) + 'y';
  };

  // ---- hash state ----
  function hash() {
    var h = {};
    location.hash.slice(1).split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) h[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
    });
    return h;
  }
  function setHash(patch) {
    var h = hash();
    Object.keys(patch).forEach(function (k) {
      if (patch[k] === '' || patch[k] === null) delete h[k];
      else h[k] = patch[k];
    });
    var s = Object.keys(h).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(h[k]); }).join('&');
    history.replaceState(null, '', s ? '#' + s : location.pathname);
  }
  var H = hash();

  // ---- stats header ----
  $('stats').innerHTML =
    '<div class="stat"><b>' + D.rows.length + '</b><span>protocols ranked</span></div>' +
    '<div class="stat"><b>' + D.watchlist_size + '</b><span>on the watchlist</span></div>' +
    '<div class="stat"><b>' + D.early_size + '</b><span>early finds below the floor</span></div>' +
    '<div class="stat"><b>' + D.global_multiple.toFixed(2) + '×</b><span>global median MCap / TVL</span></div>' +
    '<div class="stat"><b>' + esc(D.as_of) + '</b><span>snapshot date</span></div>';
  $('src').textContent = 'Source: ' + D.source + '. Floor: ' + money(D.floor_usd) + ' TVL.';

  // ---- filter controls ----
  var cats = {}, chains = {};
  D.rows.forEach(function (r) {
    if (r.category) cats[r.category] = 1;
    r.chains.forEach(function (c) { chains[c] = 1; });
  });
  function fillSelect(el, values) {
    Object.keys(values).sort().forEach(function (v) {
      var o = document.createElement('option');
      o.value = v; o.textContent = v;
      el.appendChild(o);
    });
  }
  fillSelect($('category'), cats);
  fillSelect($('chain'), chains);

  var state = {
    view: H.view || 'board',
    q: H.q || '',
    category: H.category || '',
    chain: H.chain || '',
    watchlist: H.watchlist === '1',
    sort: 'rank',
    shown: 50,
  };
  $('q').value = state.q;
  $('category').value = state.category;
  $('chain').value = state.chain;
  $('watchlist').checked = state.watchlist;

  // ---- board ----
  var maxImplied = D.rows.length ? D.rows[0].implied_value_usd : 1;
  var watchSet = {};
  D.rows.forEach(function (r) { if (r.watch) watchSet[r.slug] = true; });
  function isWatch(slug) { return !!watchSet[slug]; }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    var rows = D.rows.filter(function (r) {
      if (state.watchlist && !isWatch(r.slug)) return false;
      if (state.category && r.category !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      return true;
    });
    var k = state.sort;
    rows.sort(function (a, b) {
      if (k === 'name') return a.name < b.name ? -1 : 1;
      if (k === 'category') return (a.category || '') < (b.category || '') ? -1 : 1;
      if (k === 'rank') return a.rank - b.rank;
      var av = a[k], bv = b[k];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      return bv - av;
    });
    return rows;
  }

  function renderBoard() {
    var rows = filtered();
    var show = rows.slice(0, state.shown);
    $('rows').innerHTML = show.map(function (r) {
      var w = Math.max(2, Math.round((r.implied_value_usd / maxImplied) * 120));
      return '<tr data-slug="' + esc(r.slug) + '"' + (H.detail === r.slug ? ' class="sel"' : '') + '>' +
        '<td class="num">' + r.rank + '</td>' +
        '<td><b>' + esc(r.name) + '</b>' + (isWatch(r.slug) ? ' <span class="pill">watchlist</span>' : '') + '<br><span style="color:var(--dim)">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td>' +
        '<td>' + esc(r.chains.slice(0, 2).join(', ')) + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + '</td>' +
        '<td class="num">' + age(r.age_days) + '</td>' +
        '<td class="num"><span class="bar" style="width:' + w + 'px"></span><b>' + money(r.implied_value_usd) + '</b></td>' +
        '</tr>';
    }).join('');
    $('count').textContent = rows.length + ' of ' + D.rows.length + ' protocols';
    $('more').style.display = rows.length > state.shown ? 'block' : 'none';
    document.querySelectorAll('#board th').forEach(function (th) {
      th.classList.toggle('sorted', th.getAttribute('data-k') === state.sort);
    });
  }

  // ---- detail ----
  function renderDetail() {
    var el = $('detail');
    var slug = H.detail;
    if (!slug) { el.hidden = true; el.innerHTML = ''; return; }
    var r = null;
    D.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) { el.hidden = true; return; }
    var base = r.tvl_usd * r.category_multiple;
    el.hidden = false;
    el.innerHTML =
      '<h2>' + esc(r.name) + ' <small>rank #' + r.rank + ' &middot; ' + esc(r.slug) + ' &middot; ' + esc(r.category || 'Uncategorized') + '</small></h2>' +
      '<p>TVL ' + money(r.tvl_usd) + ' on ' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ' (' + esc(r.chains.join(', ')) + ')' +
      (r.listed_at ? ' &middot; tracked since ' + esc(r.listed_at) : '') + ' &middot; records no token.</p>' +
      '<div class="math">' +
      '<div><b>' + money(r.tvl_usd) + ' × ' + r.category_multiple.toFixed(3) + '</b><span>TVL × category multiple = ' + money(Math.round(base)) + ' base</span></div>' +
      '<div><b>× ' + r.growth_multiplier.toFixed(2) + '</b><span>growth (' + (r.change_7d === null ? 'no 7d change reported' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '% in 7 days') + ')</span></div>' +
      '<div><b>× ' + r.maturity_multiplier.toFixed(2) + '</b><span>maturity (' + (r.age_days === null ? 'age unknown' : r.age_days + ' days tracked') + ')</span></div>' +
      '<div><b>× ' + r.breadth_multiplier.toFixed(2) + '</b><span>breadth (' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ')</span></div>' +
      '<div><b class="eq">' + money(r.implied_value_usd) + '</b><span>implied value — this radar\'s claim, not a prediction</span></div>' +
      '</div>' +
      '<h3>How to farm it</h3>' +
      '<ol class="steps">' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p><button type="button" id="closedetail">Close detail</button></p>';
    $('closedetail').addEventListener('click', function () {
      setHash({ detail: null });
      H = hash();
      renderDetail();
      renderBoard();
    });
  }

  // ---- live view ----
  $('liverows').innerHTML = D.live.map(function (r) {
    return '<tr><td><b>' + esc(r.name) + '</b><br><span style="color:var(--dim)">' + esc(r.slug) + '</span></td>' +
      '<td>' + esc(r.category || '—') + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num">' + (r.mcap_usd === null ? '—' : money(r.mcap_usd)) + '</td>' +
      '<td class="num">' + (r.multiple === null ? '—' : r.multiple.toFixed(3) + '×') + '</td>' +
      '<td class="num">' + pct(r.change_7d) + '</td></tr>';
  }).join('');

  // ---- model view ----
  $('multrows').innerHTML = D.multiples.map(function (m) {
    return '<tr><td>' + esc(m.category) + '</td><td class="num">' + m.live_count + '</td><td class="num">' + m.median_multiple.toFixed(3) + '×</td></tr>';
  }).join('') +
  '<tr><td><b>Global (fallback)</b></td><td class="num">—</td><td class="num"><b>' + D.global_multiple.toFixed(3) + '×</b></td></tr>';

  // ---- views ----
  function showView(v) {
    state.view = v;
    ['board', 'live', 'model'].forEach(function (name) {
      $('view-' + name).hidden = name !== v;
    });
    document.querySelectorAll('.tabs button').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-view') === v);
    });
  }

  // ---- events ----
  document.querySelectorAll('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      setHash({ view: b.getAttribute('data-view') });
      H = hash();
      showView(state.view = H.view || 'board');
    });
  });
  $('q').addEventListener('input', function () {
    state.q = this.value; state.shown = 50;
    setHash({ q: state.q });
    renderBoard();
  });
  $('category').addEventListener('change', function () {
    state.category = this.value; state.shown = 50;
    setHash({ category: state.category });
    renderBoard();
  });
  $('chain').addEventListener('change', function () {
    state.chain = this.value; state.shown = 50;
    setHash({ chain: state.chain });
    renderBoard();
  });
  $('watchlist').addEventListener('change', function () {
    state.watchlist = this.checked; state.shown = 50;
    setHash({ watchlist: state.watchlist ? '1' : null });
    renderBoard();
  });
  $('sort').addEventListener('change', function () {
    state.sort = this.value;
    renderBoard();
  });
  document.querySelectorAll('#board th').forEach(function (th) {
    th.addEventListener('click', function () {
      state.sort = th.getAttribute('data-k');
      $('sort').value = state.sort;
      renderBoard();
    });
  });
  $('rows').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-slug]');
    if (!tr) return;
    setHash({ detail: tr.getAttribute('data-slug') });
    H = hash();
    renderDetail();
    renderBoard();
    $('detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  $('more').addEventListener('click', function () {
    state.shown += 50;
    renderBoard();
  });

  // ---- init from hash ----
  showView(state.view);
  renderBoard();
  renderDetail();
})();
