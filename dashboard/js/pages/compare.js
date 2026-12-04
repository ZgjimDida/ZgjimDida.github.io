/*
 * Compare countries side by side (A13): key figures, monthly trend, overlapping products.
 * Route: #page=compare&c=GJERMANIA&c=TURQIA&c=KINA[&lvl=2|4|6|10][&m=weight|tax][&q=..&sort=..&dir=..&pg=..&size=..]
 */
(function () {
  'use strict';
  var U = window.UI, CM = window.CountryMeta;
  var MAX = 4;
  var PRESET = ['GJERMANIA', 'TURQIA', 'KINA'];
  var fmtBig = new Intl.NumberFormat(U.LOCALE, { notation: 'compact', maximumFractionDigits: 2 });
  var METRICS = [{ id: 'value', label: 'Value' }, { id: 'weight', label: 'Weight' }, { id: 'tax', label: 'Tax' }];
  var KIND = { value: 'eur', weight: 'kg', tax: 'eur' };
  var LEVEL_OPTS = [{ id: '2', label: 'HS2' }, { id: '4', label: 'HS4' }, { id: '6', label: 'HS6' }, { id: '10', label: 'HS10' }];
  var SORT_KEYS = ['code', 'description', 'total', 'v0', 'v1', 'v2', 'v3'];
  var D = { q: '', sort: 'total', dir: 'desc', page: 1, size: 25 };

  var el = {}, chart = null, ctxRef = null;
  function q(sec, ref) { return sec.querySelector('[data-ref="' + ref + '"]'); }
  function swatch(i) { return '<span class="swatch" style="background:' + U.COLORS.series[i] + '"></span>'; }
  function label(name) { var en = CM.english(name); return en ? en : name; }

  // Accepts the Albanian name or the English name, case-insensitive.
  var nameIndex = null;
  function resolve(input) {
    if (!nameIndex) {
      nameIndex = {};
      Model.getCountryList().forEach(function (c) {
        nameIndex[c.country.toLowerCase()] = c.country;
        var en = CM.english(c.country);
        if (en) nameIndex[en.toLowerCase()] = c.country;
      });
    }
    return nameIndex[String(input || '').trim().toLowerCase()] || null;
  }

  function init(sec, ctx) {
    ctxRef = ctx;
    sec.innerHTML =
      '<section class="card">' +
        '<div class="card-head"><h3>Compare countries</h3><span class="muted small">Pick up to ' + MAX + ' origin countries.</span></div>' +
        '<div class="picker">' +
          '<ul class="chips" data-ref="chips"></ul>' +
          '<form data-ref="form" class="picker-form">' +
            '<input class="search" data-ref="input" list="compareCountryList" placeholder="Add a country (Albanian or English name)…" aria-label="Add a country" autocomplete="off">' +
            '<datalist id="compareCountryList" data-ref="datalist"></datalist>' +
            '<button type="submit" class="btn">Add</button>' +
            '<button type="button" class="btn ghost" data-ref="preset">Germany vs Turkey vs China</button>' +
          '</form>' +
          '<p class="form-error" data-ref="error" role="alert" hidden></p>' +
        '</div>' +
      '</section>' +
      '<p class="empty" data-ref="empty">Add a country above to start comparing.</p>' +
      '<div data-ref="body" hidden>' +
        '<section class="card"><div class="card-head"><h3>Key figures</h3></div>' +
          '<div class="table-wrap"><table class="data-table compact compare-table"><thead data-ref="kpiHead"></thead><tbody data-ref="kpiBody"></tbody></table></div>' +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><h3>Monthly imports</h3>' + U.segmentedHtml('m', METRICS, 'Chart metric') + '</div>' +
          '<div class="chart-box"><canvas data-ref="chart" role="img"></canvas>' +
          '<p class="chart-fallback" data-ref="chartFallback" hidden>Chart unavailable (Chart.js could not be loaded). See the table below.</p></div>' +
          '<details class="chart-table" data-ref="monthlyDetails"><summary>Show as table</summary>' +
          '<div class="table-wrap"><table class="data-table compact"><thead data-ref="monthlyHead"></thead><tbody data-ref="monthlyBody"></tbody></table></div></details>' +
        '</section>' +
        '<section class="card" data-ref="overlapCard">' +
          '<div class="card-head"><h3>Overlapping products</h3>' +
          '<span class="muted small">Products imported from <strong>every</strong> selected country.</span></div>' +
          '<div class="tiles" data-ref="overlapTiles"></div>' +
          '<div data-ref="table"></div>' +
        '</section>' +
        '<p class="empty" data-ref="needTwo" hidden>Add a second country to see which products overlap.</p>' +
      '</div>';
    ['chips', 'form', 'input', 'datalist', 'preset', 'error', 'empty', 'body', 'kpiHead', 'kpiBody', 'chart',
     'chartFallback', 'monthlyDetails', 'monthlyHead', 'monthlyBody', 'overlapCard', 'overlapTiles', 'table', 'needTwo']
      .forEach(function (r) { el[r] = q(sec, r); });
    el.mButtons = Array.prototype.slice.call(sec.querySelectorAll('[data-m]'));
    el.mButtons.forEach(function (b) { b.addEventListener('click', function () { ctx.set({ m: b.dataset.m }); }); });

    el.form.addEventListener('submit', function (e) {
      e.preventDefault();
      var s = ctx.state(), name = resolve(el.input.value);
      if (!name) return showError('No origin country called "' + el.input.value + '" in the data.');
      if (s.c.indexOf(name) !== -1) return showError(label(name) + ' is already selected.');
      if (s.c.length >= MAX) return showError('You can compare up to ' + MAX + ' countries. Remove one first.');
      el.input.value = '';
      el.error.hidden = true;
      ctx.set({ c: s.c.concat([name]), t: Object.assign(s.t, { page: 1 }) }, { push: true });
    });
    el.preset.addEventListener('click', function () {
      el.error.hidden = true;
      ctx.set({ c: PRESET.slice(), t: Object.assign(ctx.state().t, { page: 1 }) }, { push: true });
    });
    el.chips.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-remove]');
      if (!b) return;
      var s = ctx.state();
      var t = Object.assign(s.t, { page: 1 });
      if (/^v\d$/.test(t.sort)) { t.sort = 'total'; t.dir = 'desc'; } // columns shift when a country is removed
      ctx.set({ c: s.c.filter(function (n) { return n !== b.dataset.remove; }), t: t }, { push: true });
    });

    var levelBar = document.createElement('div');
    levelBar.innerHTML = U.segmentedHtml('lvl', LEVEL_OPTS, 'HS level');
    levelBar = levelBar.firstChild;
    el.lvlButtons = Array.prototype.slice.call(levelBar.querySelectorAll('[data-lvl]'));
    el.lvlButtons.forEach(function (b) {
      b.addEventListener('click', function () {
        ctx.set({ lvl: Number(b.dataset.lvl), t: Object.assign(ctx.state().t, { page: 1 }) });
      });
    });

    var cols = [
      { key: 'code', label: 'HS code', text: true, cls: 'col-code', cell: function (r) { return U.codeLink(r.code); } },
      { key: 'description', label: 'Description', text: true, cls: 'col-desc', cell: function (r) { return U.esc(r.description); } }
    ];
    [0, 1, 2, 3].forEach(function (i) {
      cols.push({
        key: 'v' + i, num: true,
        label: function () { var c = ctx.state().c[i]; return c ? label(c) + ' (€)' : ''; },
        visible: function () { return ctx.state().c.length > i; },
        cell: function (r) { return U.fmt2.format(r['v' + i]); }
      });
    });
    cols.push({ key: 'total', label: 'Combined (€)', num: true, cell: function (r) { return U.fmt2.format(r.total); } });

    el.dt = new DataTable(el.table, {
      columns: cols,
      rowKey: function (r) { return r.code; },
      search: ctx.codeSearch(),
      pageSizes: ctx.PAGE_SIZES,
      noun: function (n) { return 'shared HS' + ctx.state().lvl + U.plural(n, ' code', ' codes'); },
      emptyText: 'No products are imported from all selected countries at this level.',
      toolbarExtra: levelBar,
      onRowClick: ctx.openCode,
      getState: function () { return ctx.state().t; },
      onChange: function (patch, opts) { ctx.updateTable('t', patch, opts); }
    });
  }

  function showError(msg) { el.error.textContent = msg; el.error.hidden = false; }

  var overlapCache = {};
  function overlap(names, lvl) {
    var key = names.join('|') + '#' + lvl;
    if (overlapCache[key]) return overlapCache[key];
    var maps = names.map(function (n) {
      var m = new Map();
      Model.getCountryProducts(n, lvl).forEach(function (p) { m.set(p.code, p); });
      return m;
    });
    var shared = [];
    maps[0].forEach(function (p, code) {
      if (!maps.every(function (m) { return m.has(code); })) return;
      var row = { code: code, description: Model.getDescription(code), total: 0 };
      maps.forEach(function (m, i) { row['v' + i] = m.get(code).value; row.total += m.get(code).value; });
      row.descLower = (row.description || '').toLowerCase();
      shared.push(row);
    });
    var only = maps.map(function (m, i) {
      var n = 0;
      m.forEach(function (p, code) {
        if (maps.every(function (o, j) { return j === i || !o.has(code); })) n++;
      });
      return n;
    });
    overlapCache[key] = { shared: shared, only: only, sizes: maps.map(function (m) { return m.size; }) };
    return overlapCache[key];
  }

  function render(s) {
    document.title = 'Compare countries – Kosovo Imports 2025';
    var g = Model.getGrandTotals();

    if (!el.datalist.childElementCount) {
      el.datalist.innerHTML = Model.getCountryList().map(function (c) {
        var en = CM.english(c.country);
        return '<option value="' + U.esc(c.country) + '"' + (en ? ' label="' + U.esc(en) + '"' : '') + '></option>';
      }).join('');
    }

    el.chips.innerHTML = s.c.map(function (n, i) {
      return '<li class="chip">' + swatch(i) + '<a href="' + U.countryHref(n) + '">' + U.esc(label(n)) + '</a>' +
        '<button type="button" data-remove="' + U.esc(n) + '" aria-label="Remove ' + U.esc(label(n)) + '">×</button></li>';
    }).join('');
    el.input.disabled = s.c.length >= MAX;
    el.input.placeholder = s.c.length >= MAX ? 'Maximum of ' + MAX + ' countries' : 'Add a country (Albanian or English name)…';

    el.empty.hidden = s.c.length > 0;
    el.body.hidden = s.c.length === 0;
    if (!s.c.length) return;

    var totals = s.c.map(function (n) { return Model.getCountryTotals(n); });
    var tops = s.c.map(function (n) { return Model.getCountryProducts(n, 4)[0]; });

    // key figures
    el.kpiHead.innerHTML = '<tr><th>Metric</th>' + s.c.map(function (n, i) {
      return '<th class="num">' + swatch(i) + U.countryLink(n) + '</th>';
    }).join('') + '</tr>';
    var rows = [
      ['Import value', function (t) { return U.fmtEur(t.value); }],
      ['Share of Kosovo imports', function (t) { return U.fmtPct(t.value / g.value); }],
      ['Weight', function (t) { return U.fmt2.format(t.weight) + ' kg'; }],
      ['Average €/kg', function (t) { return t.weight > 0 ? U.fmtPrice(t.value / t.weight) : '–'; }],
      ['Taxes paid', function (t) { return U.fmtEur(t.tax); }],
      ['Tax rate (tax ÷ value)', function (t) { return t.value ? U.fmtPct(t.tax / t.value) : '–'; }],
      ['Customs duty', function (t) { return U.fmtEur(t.dt); }],
      ['HS10 products', function (t) { return U.fmtInt.format(t.products); }],
      ['Top HS4 product', function (t, i) {
        var p = tops[i];
        return p ? U.codeLink(p.code) + ' <span class="muted">(' + U.fmtPct(p.value / t.value) + ')</span>' : '–';
      }]
    ];
    el.kpiBody.innerHTML = rows.map(function (r) {
      return '<tr><th scope="row">' + r[0] + '</th>' + totals.map(function (t, i) {
        return '<td class="num">' + (t ? r[1](t, i) : '–') + '</td>';
      }).join('') + '</tr>';
    }).join('');

    // monthly
    var monthly = s.c.map(function (n) { return Model.getCountryMonthly(n); });
    U.selectButtons(el.mButtons, 'm', s.m);
    el.monthlyHead.innerHTML = '<tr><th>Month</th>' + s.c.map(function (n, i) {
      return '<th class="num">' + swatch(i) + U.esc(label(n)) + '</th>';
    }).join('') + '</tr>';
    var fmt = U.valueFormat(KIND[s.m]);
    el.monthlyBody.innerHTML = U.MONTHS_LONG.map(function (mn, mi) {
      return '<tr><td>' + mn + '</td>' + monthly.map(function (m) { return '<td class="num">' + fmt(m[mi][s.m]) + '</td>'; }).join('') + '</tr>';
    }).join('');
    el.chart.setAttribute('aria-label', 'Line chart of monthly imports by ' + s.m + ' for ' +
      s.c.map(label).join(', ') + '. The same numbers are in the table below.');
    if (!chart) chart = U.monthlyLineChart(el.chart);
    if (chart) {
      chart.update(s.c.map(function (n, i) {
        return { label: label(n), data: monthly[i].map(function (m) { return m[s.m]; }) };
      }), KIND[s.m]);
    } else { el.chart.hidden = true; el.chartFallback.hidden = false; el.monthlyDetails.open = true; }

    // overlap
    var two = s.c.length >= 2;
    el.overlapCard.hidden = !two;
    el.needTwo.hidden = two;
    if (!two) return;
    U.selectButtons(el.lvlButtons, 'lvl', s.lvl);
    var o = overlap(s.c, s.lvl);
    var sharedValue = o.shared.reduce(function (a, r) { return a + r.total; }, 0);
    var combined = totals.reduce(function (a, t) { return a + t.value; }, 0);
    el.overlapTiles.innerHTML =
      U.tile('Imported from all ' + s.c.length, U.fmtInt.format(o.shared.length) + ' HS' + s.lvl,
        '€' + fmtBig.format(sharedValue) + ' · ' + U.fmtPct(combined ? sharedValue / combined : 0) + ' of their combined value') +
      s.c.map(function (n, i) {
        return U.tile('Only from ' + label(n), U.fmtInt.format(o.only[i]) + ' HS' + s.lvl,
          'of ' + U.fmtInt.format(o.sizes[i]) + ' HS' + s.lvl + ' codes from this country');
      }).join('');
    el.dt.setItems(o.shared, s.c.join('|') + '#' + s.lvl);
    el.dt.render();
  }

  App.registerPage('compare', {
    nav: 'compare',
    match: function (p) { return p.get('page') === 'compare'; },
    parse: function (p) {
      var seen = {}, list = [];
      p.getAll('c').forEach(function (n) {
        if (n && !seen[n] && list.length < MAX && Model.getCountryTotals(n)) { seen[n] = true; list.push(n); }
      });
      var lvl = parseInt(p.get('lvl'), 10), m = p.get('m');
      var t = Object.assign({}, D);
      if (p.has('q')) t.q = p.get('q');
      if (SORT_KEYS.indexOf(p.get('sort')) !== -1) t.sort = p.get('sort');
      if (p.get('dir') === 'asc' || p.get('dir') === 'desc') t.dir = p.get('dir');
      var size = parseInt(p.get('size'), 10); if ([25, 50, 100].indexOf(size) !== -1) t.size = size;
      var pg = parseInt(p.get('pg'), 10); if (pg > 0) t.page = pg;
      if (/^v\d$/.test(t.sort) && Number(t.sort[1]) >= list.length) t.sort = 'total';
      return {
        c: list,
        lvl: [2, 4, 6, 10].indexOf(lvl) !== -1 ? lvl : 4,
        m: m === 'weight' || m === 'tax' ? m : 'value',
        t: t
      };
    },
    build: function (s, p) {
      p.set('page', 'compare');
      s.c.forEach(function (n) { p.append('c', n); });
      if (s.lvl !== 4) p.set('lvl', s.lvl);
      if (s.m !== 'value') p.set('m', s.m);
      if (s.t.q) p.set('q', s.t.q);
      if (s.t.sort !== D.sort) p.set('sort', s.t.sort);
      if (s.t.dir !== D.dir) p.set('dir', s.t.dir);
      if (s.t.page !== D.page) p.set('pg', s.t.page);
      if (s.t.size !== D.size) p.set('size', s.t.size);
    },
    init: init,
    render: render
  });
})();
