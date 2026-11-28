// Launch Radar dashboard. Reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, a filterable table, a per-protocol detail view with the model's own inputs and
// the protocol's farm plan, the live-token comparables and the model page. No network: every byte
// it shows is in data.js. No protocol name is special-cased anywhere here either.
(function () {
  'use strict';
  var R = window.RADAR;
  var view = document.getElementById('view');
  if (!R || !R.rows) { view.innerHTML = '<p class="card">No radar data found. Run the program first so data.js sits beside this dashboard.</p>'; return; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(n) {
    if (n == null) return '—';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  }
  function pct(n) { return n == null ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
  function chains(r) { return r.chains && r.chains.length ? r.chains.join(', ') : '—'; }
  function bySlug(slug) { for (var i = 0; i < R.rows.length; i++) if (R.rows[i].slug === slug) return R.rows[i]; return null; }

  // Header stats.
  var stats = document.getElementById('stats');
  stats.innerHTML =
    '<div><dt>Watchlist</dt><dd>' + R.watchlist_size + '</dd></div>' +
    '<div><dt>Board rows</dt><dd>' + R.board_size + '</dd></div>' +
    '<div><dt>Early rows</dt><dd>' + R.early_size + '</dd></div>' +
    '<div><dt>Floor</dt><dd>' + money(R.floor_usd) + '</dd></div>' +
    '<div><dt>Model</dt><dd>' + esc(R.model_version) + '</dd></div>';
  document.getElementById('asof').textContent = R.as_of;

  var state = { q: '', cat: '', chain: '', sort: 'rank' };
  var cats = [], chainSet = {};
  R.rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category);
    (r.chains || []).forEach(function (c) { chainSet[c] = true; });
  });
  cats.sort();
  var chainList = Object.keys(chainSet).sort();

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var rows = R.rows.filter(function (r) {
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var s = state.sort;
    rows.sort(function (a, b) {
      if (s === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (s === 'chg') return (b.change_7d || 0) - (a.change_7d || 0);
      if (s === 'name') return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
      if (s === 'age') return (b.age_days || 0) - (a.age_days || 0);
      return a.rank - b.rank;
    });
    return rows;
  }

  function boardHTML() {
    var rows = filtered();
    var opts = function (list, cur, all) {
      var h = '<option value="">' + all + '</option>';
      list.forEach(function (v) { h += '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; });
      return h;
    };
    var h = '<div class="controls">' +
      '<input id="q" type="search" placeholder="Search name or slug…" value="' + esc(state.q) + '" aria-label="Search">' +
      '<select id="cat" aria-label="Category">' + opts(cats, state.cat, 'All categories') + '</select>' +
      '<select id="chain" aria-label="Chain">' + opts(chainList, state.chain, 'All chains') + '</select>' +
      '<select id="sort" aria-label="Sort">' +
      '<option value="rank"' + (state.sort === 'rank' ? ' selected' : '') + '>Sort: rank</option>' +
      '<option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>Sort: TVL</option>' +
      '<option value="chg"' + (state.sort === 'chg' ? ' selected' : '') + '>Sort: 7-day change</option>' +
      '<option value="name"' + (state.sort === 'name' ? ' selected' : '') + '>Sort: name</option>' +
      '<option value="age"' + (state.sort === 'age' ? ' selected' : '') + '>Sort: age</option>' +
      '</select></div>' +
      '<p class="count">' + rows.length + ' of ' + R.rows.length + ' rows' +
      (state.cat || state.chain || state.q ? ' — filtered' : '') + '. Click a row for its model breakdown and farm plan.</p>' +
      '<table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th class="hide-m">Chains</th>' +
      '<th class="num">TVL</th><th class="num hide-m">7d</th><th class="num hide-m">Multiple</th><th class="num">Implied value</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var chg = r.change_7d == null ? '—' : '<span class="' + (r.change_7d >= 0 ? 'up' : 'down') + '">' + pct(r.change_7d) + '</span>';
      h += '<tr data-slug="' + esc(r.slug) + '"><td class="rank">' + r.rank + '</td><td><strong>' + esc(r.name) + '</strong><br><span class="muted">' + esc(r.slug) + '</span></td>' +
        '<td>' + esc(r.category || '—') + '</td><td class="hide-m muted">' + esc(chains(r)) + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td><td class="num hide-m">' + chg + '</td>' +
        '<td class="num hide-m">' + r.category_multiple.toFixed(2) + 'x</td>' +
        '<td class="num"><strong>' + money(r.implied_value_usd) + '</strong></td></tr>';
    });
    h += '</tbody></table>';
    if (!rows.length) h += '<p class="muted">Nothing matches those filters.</p>';
    return h;
  }

  function detailHTML(r) {
    var growth = r.change_7d == null ? 0 : Math.min(120, Math.max(-60, r.change_7d));
    var age = r.age_days == null ? 'unknown (model uses 365 days)' : r.age_days + ' days';
    var h = '<p><a class="back" href="#/">&larr; Back to the board</a></p>' +
      '<section class="card"><h2>' + esc(r.name) + '</h2>' +
      '<p class="muted">Rank ' + r.rank + ' of ' + R.rows.length + ' &middot; ' + esc(r.slug) + ' &middot; ' + esc(r.category || 'uncategorised') + ' &middot; ' + esc(chains(r)) + '</p>' +
      '<dl class="facts">' +
      '<div><dt>TVL</dt><dd>' + money(r.tvl_usd) + '</dd></div>' +
      '<div><dt>7-day change</dt><dd>' + pct(r.change_7d) + '</dd></div>' +
      '<div><dt>Age</dt><dd>' + esc(age) + '</dd></div>' +
      '<div><dt>Implied value</dt><dd>' + money(r.implied_value_usd) + '</dd></div>' +
      '</dl>' +
      '<h3>How the value is built</h3>' +
      '<p class="math">TVL ' + money(r.tvl_usd) + ' x multiple ' + r.category_multiple.toFixed(4) + 'x (' + esc(r.category || 'uncategorised') + ' median, see the model page)\n' +
      '  x growth ' + r.growth_multiplier.toFixed(4) + 'x (7d ' + pct(growth) + ' clamped to -60..120, half weight)\n' +
      '  x maturity ' + r.maturity_multiplier.toFixed(4) + 'x (' + esc(age) + ', capped at 3 years)\n' +
      '  = implied value ' + money(r.implied_value_usd) + '</p>' +
      '<p class="muted">The snapshot records no token for this protocol (no market cap, no CoinGecko id, no symbol). That is why it is ranked here instead of in the live comparables.</p>';
    var peers = R.rows.filter(function (x) { return x.category === r.category && x.slug !== r.slug; }).slice(0, 5);
    if (peers.length) {
      h += '<h3>Peers in ' + esc(r.category || 'the same category') + '</h3><table><thead><tr><th>#</th><th>Protocol</th><th class="num">TVL</th><th class="num">Implied value</th></tr></thead><tbody>';
      peers.forEach(function (x) {
        h += '<tr><td class="rank">' + x.rank + '</td><td><strong>' + esc(x.name) + '</strong></td><td class="num">' + money(x.tvl_usd) + '</td><td class="num"><strong>' + money(x.implied_value_usd) + '</strong></td></tr>';
      });
      h += '</tbody></table>';
    }
    h += '<h3>Farm plan — six steps</h3><ol class="steps">';
    (r.farm_steps || []).forEach(function (s) { h += '<li>' + esc(s) + '</li>'; });
    h += '</ol></section>';
    return h;
  }

  function liveHTML() {
    var h = '<section class="card"><h2>Live-token comparables</h2>' +
      '<p>Protocols that already trade, shown at the market&rsquo;s own values — never mixed into the ranked board. The market cap / TVL column is the same ratio the model calibrates on.</p></section>' +
      '<table><thead><tr><th>Protocol</th><th>Category</th><th class="hide-m">Chains</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Mcap / TVL</th><th class="num hide-m">7d</th></tr></thead><tbody>';
    R.live.forEach(function (p) {
      var ratio = p.tvl_usd > 0 && p.mcap_usd != null ? (p.mcap_usd / p.tvl_usd).toFixed(2) + 'x' : '—';
      h += '<tr><td><strong>' + esc(p.name) + '</strong><br><span class="muted">' + esc(p.slug) + '</span></td>' +
        '<td>' + esc(p.category || '—') + '</td><td class="hide-m muted">' + esc(chains(p)) + '</td>' +
        '<td class="num">' + money(p.tvl_usd) + '</td><td class="num">' + money(p.mcap_usd) + '</td>' +
        '<td class="num">' + ratio + '</td><td class="num hide-m">' + pct(p.change_7d) + '</td></tr>';
    });
    return h + '</tbody></table>';
  }

  function modelHTML() {
    var c = R.calibration;
    var h = '<section class="card"><h2>How the model works</h2>' +
      '<p>Implied value follows only from the snapshot&rsquo;s own figures — TVL, 7-day change, and age with no token. No protocol is special-cased by name: the same function scores every row.</p>' +
      '<p class="math">multiple   = category median of mcap / TVL among live protocols (n &gt;= ' + c.min_n + '),\n' +
      '             else the global median ' + c.global_median.toFixed(4) + '; clamped to [' + c.multiple_floor + ', ' + c.multiple_cap + ']\n' +
      'base       = TVL x multiple\n' +
      'growth     = clamp(7-day change, -60, 120);  growth multiplier = 1 + growth / 100 x 0.5\n' +
      'maturity   = 0.6 + min(age in days, 1095) / 1095 x 0.4   (unknown age counts as 365 days)\n' +
      'implied    = max(1, round(base x growth multiplier x maturity multiplier))</p>' +
      '<p>Why a median, and why a clamp? A mean would let one outsized token set a whole category&rsquo;s price; the median is the typical live token&rsquo;s valuation. The clamp keeps thin categories honest: a category with one live token at 3x TVL does not hand every pre-token protocol in it a 3x multiple.</p>' +
      '<p class="note">Calibration set: ' + R.rows.length + ' board rows are scored from 128 live protocols with a positive market cap (16 snapshot entries record a zero market cap and carry no valuation signal). The global median mcap / TVL across those 128 is ' + c.global_median.toFixed(4) + '.</p>' +
      '<h3>Category multiples</h3>' +
      '<table><thead><tr><th>Category</th><th class="num">Live (n)</th><th class="num">Multiple</th><th>Source</th></tr></thead><tbody>';
    c.by_category.forEach(function (row) {
      h += '<tr><td>' + esc(row.category) + '</td><td class="num">' + row.n + '</td><td class="num">' + row.multiple.toFixed(4) + 'x</td>' +
        '<td>' + (row.source === 'category' ? '<span class="pill">category median</span>' : '<span class="pill">global fallback</span>') + '</td></tr>';
    });
    h += '</tbody></table><h3>What the board is not</h3>' +
      '<p>Not a price, not a prediction, not advice. A pre-token protocol can stay pre-token forever, and a high implied value can reflect a big TVL in a richly-valued category rather than a near launch. The farm plan on each row is a set of concrete steps with costs and times; where a protocol runs no points program, its plan says so and farms the yield instead.</p></section>';
    return h;
  }

  function route() {
    var hash = location.hash.replace(/^#\/?/, '');
    document.querySelectorAll('.tabs a').forEach(function (a) { a.classList.remove('on'); });
    var tab = 'board';
    if (hash === 'live') { tab = 'live'; view.innerHTML = liveHTML(); }
    else if (hash === 'model') { tab = 'model'; view.innerHTML = modelHTML(); }
    else if (hash) {
      var r = bySlug(hash);
      if (r) { view.innerHTML = detailHTML(r); }
      else { view.innerHTML = boardHTML(); bindBoard(); }
    } else { view.innerHTML = boardHTML(); bindBoard(); }
    var link = document.querySelector('.tabs a[data-view="' + tab + '"]');
    if (link) link.classList.add('on');
    window.scrollTo(0, 0);
  }

  function bindBoard() {
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () { state.q = q.value; rerender(); });
    var cat = document.getElementById('cat');
    if (cat) cat.addEventListener('change', function () { state.cat = cat.value; rerender(); });
    var chain = document.getElementById('chain');
    if (chain) chain.addEventListener('change', function () { state.chain = chain.value; rerender(); });
    var sort = document.getElementById('sort');
    if (sort) sort.addEventListener('change', function () { state.sort = sort.value; rerender(); });
    view.querySelectorAll('tbody tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () { location.hash = '#/' + tr.getAttribute('data-slug'); });
    });
  }

  function rerender() {
    var pos = qElPos();
    view.innerHTML = boardHTML();
    bindBoard();
    var q = document.getElementById('q');
    if (q && pos != null) { q.focus(); q.setSelectionRange(pos, pos); }
  }
  function qElPos() { var q = document.getElementById('q'); return q ? q.selectionStart : null; }

  window.addEventListener('hashchange', route);
  route();
})();
