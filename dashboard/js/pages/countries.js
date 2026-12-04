/*
 * Countries: list with group comparison/filter (A10, A12) and country profile (A11).
 * Routes:
 *   #page=countries[&g=eu|cefta|wb|tr|cn|row][&q=..&sort=..&dir=..&page=..&size=..]
 *   #country=GJERMANIA[&lvl=2|4|6|10][&m=weight|tax][&q=..&sort=..&dir=..&page=..&size=..]
 */
(function () {
  'use strict';
  var U = window.UI, CM = window.CountryMeta;
  var fmtBig = new Intl.NumberFormat(U.LOCALE, { notation: 'compact', maximumFractionDigits: 2 });
  var LIST_SORT_KEYS = ['rank', 'country', 'group', 'value', 'weight', 'tax', 'taxRate', 'products'];
  var PROFILE_SORT_KEYS = ['code', 'description', 'value', 'weight', 'units', 'tax'];
  var FILTER_IDS = CM.FILTERS.map(function (f) { return f.id; });
  var METRICS = [{ id: 'value', label: 'Value' }, { id: 'weight', label: 'Weight' }, { id: 'tax', label: 'Tax' }];
  var KIND = { value: 'eur', weight: 'kg', tax: 'eur' };
  var LEVEL_OPTS = [{ id: '2', label: 'HS2' }, { id: '4', label: 'HS4' }, { id: '6', label: 'HS6' }, { id: '10', label: 'HS10' }];

  function q(sec, ref) { return sec.querySelector('[data-ref="' + ref + '"]'); }
  function store(key, val) { try { sessionStorage.setItem(key, val); } catch (e) { /* ignore */ } }
  function recall(key) { try { return sessionStorage.getItem(key); } catch (e) { return null; } }

  // ---------- shared data ----------
  var cache = null;
  function data() {
    if (cache) return cache;
    var g = Model.getGrandTotals();
    var list = U.decorate(Model.getCountryList(), g.value);
    var byName = {};
    list.forEach(function (c, i) {
      var m = CM.get(c.country);
      c.rank = i + 1;
      c.group = CM.groupLabel(m.group);
      c.groupId = m.group;
      c.en = m.en;
      c.taxRate = c.value ? c.tax / c.value : null;
      byName[c.country] = c;
    });

    // group comparison (partition, adds up to 100%)
    var groups = CM.GROUPS.map(function (gr) {
      return { id: gr.id, label: gr.label, countries: 0, value: 0, weight: 0, tax: 0, codes: new Set() };
    });
    var gById = {};
    groups.forEach(function (gr) { gById[gr.id] = gr; });
    list.forEach(function (c) {
      var gr = gById[c.groupId];
      gr.countries++;
      gr.value += c.value; gr.weight += c.weight; gr.tax += c.tax;
      Model.getCountryProductCodes(c.country, 10).forEach(function (code) { gr.codes.add(code); });
    });
    groups.forEach(function (gr) {
      gr.share = g.value ? gr.value / g.value : 0;
      gr.taxRate = gr.value ? gr.tax / gr.value : 0;
      gr.products = gr.codes.size;
    });

    cache = { g: g, list: list, byName: byName, groups: groups };
    return cache;
  }

  function filtered(gid) {
    var d = data();
    if (!gid || gid === 'all') return d.list;
    return d.list.filter(function (c) { return CM.inFilter(c.country, gid); });
  }

  // ==================== country list (A10 + A12) ====================
  var L = {}; // list elements

  function initList(sec, ctx) {
    sec.innerHTML =
      '<section class="card">' +
        '<div class="card-head"><h3>Country groups</h3><span class="muted small">Share of total import value. Click a group to filter the list.</span></div>' +
        '<div class="stackbar" data-ref="stack" role="img"></div>' +
        '<ul class="legend" data-ref="legend"></ul>' +
        '<div class="table-wrap"><table class="data-table compact">' +
          '<thead><tr><th>Group</th><th class="num">Countries</th><th class="num">Value (€)</th><th class="num">Share</th>' +
          '<th class="num">Weight (kg)</th><th class="num">Tax (€)</th><th class="num">Tax rate</th><th class="num">HS10 products</th></tr></thead>' +
          '<tbody data-ref="groups"></tbody></table></div>' +
        '<p class="footnote">CEFTA here = Albania, Bosnia and Herzegovina, Moldova, Montenegro, North Macedonia, Serbia. ' +
        'Western Balkans (filter only) = CEFTA without Moldova. Hong Kong, Macao and Taiwan count as rest of world. ' +
        'Tax rate = (duty + excise + VAT) ÷ import value. HS10 products = distinct HS10 codes imported from the group.</p>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-head"><h3 data-ref="listTitle">All origin countries</h3></div>' +
        '<div data-ref="table"></div>' +
      '</section>';
    ['stack', 'legend', 'groups', 'listTitle', 'table'].forEach(function (r) { L[r] = q(sec, r); });

    var filterBar = document.createElement('div');
    filterBar.innerHTML = U.segmentedHtml('g', CM.FILTERS, 'Country group');
    filterBar = filterBar.firstChild;
    L.gButtons = Array.prototype.slice.call(filterBar.querySelectorAll('[data-g]'));
    L.gButtons.forEach(function (b) {
      b.addEventListener('click', function () { ctx.set({ g: b.dataset.g, t: Object.assign(ctx.state().t, { page: 1 }) }); });
    });

    L.groups.addEventListener('click', function (e) {
      var tr = e.target.closest('tr[data-g]');
      if (tr) ctx.set({ g: tr.dataset.g, t: Object.assign(ctx.state().t, { page: 1 }) });
    });

    L.dt = new DataTable(L.table, {
      columns: [
        { key: 'rank', label: '#', num: true, cell: function (c) { return '<span class="muted">' + c.rank + '</span>'; } },
        { key: 'country', label: 'Country', text: true, cls: 'col-country', cell: function (c) { return U.countryLink(c.country); } },
        { key: 'group', label: 'Group', text: true, cell: function (c) { return U.esc(c.group); } },
        { key: 'value', label: 'Value (€)', num: true, cell: function (c) { return U.fmt2.format(c.value); } },
        { key: 'share', label: 'Share', num: true, sortable: false, cell: U.shareCell },
        { key: 'weight', label: 'Weight (kg)', num: true, cell: function (c) { return U.fmt2.format(c.weight); } },
        { key: 'tax', label: 'Tax (€)', num: true, cell: function (c) { return U.fmt2.format(c.tax); } },
        { key: 'taxRate', label: 'Tax rate', num: true, cell: function (c) { return c.taxRate == null ? '–' : U.fmtPct(c.taxRate); } },
        { key: 'products', label: 'HS10 products', num: true, cell: function (c) { return U.fmtInt.format(c.products); } }
      ],
      rowKey: function (c) { return c.country; },
      search: {
        placeholder: 'Search country (Albanian or English)…',
        match: function (c, s) { return c.countryLower.indexOf(s) !== -1; }
      },
      pageSizes: ctx.PAGE_SIZES,
      noun: function (n) { return U.plural(n, 'country', 'countries'); },
      emptyText: 'No countries match.',
      toolbarExtra: filterBar,
      onRowClick: function (c) { location.hash = U.countryHref(c.country); },
      getState: function () { return ctx.state().t; },
      onChange: function (patch, opts) { ctx.updateTable('t', patch, opts); }
    });
  }

  function renderList(s, ctx) {
    var d = data();
    document.title = 'Countries – Kosovo Imports 2025';

    // stacked share bar + legend + group table
    L.stack.innerHTML = d.groups.map(function (gr, i) {
      return '<span style="flex-basis:' + (gr.share * 100).toFixed(3) + '%;background:' + U.COLORS.series[i] + '" title="' +
        U.esc(gr.label + ': ' + U.fmtPct(gr.share)) + '"></span>';
    }).join('');
    L.stack.setAttribute('aria-label', 'Share of import value by country group: ' + d.groups.map(function (gr) {
      return gr.label + ' ' + U.fmtPct(gr.share);
    }).join(', '));
    L.legend.innerHTML = d.groups.map(function (gr, i) {
      return '<li><span class="swatch" style="background:' + U.COLORS.series[i] + '"></span>' + U.esc(gr.label) +
        ' <strong>' + U.fmtPct(gr.share) + '</strong></li>';
    }).join('');
    L.groups.innerHTML = d.groups.map(function (gr, i) {
      return '<tr class="clickable' + (s.g === gr.id ? ' selected' : '') + '" data-g="' + gr.id + '">' +
        '<td><span class="swatch" style="background:' + U.COLORS.series[i] + '"></span>' + U.esc(gr.label) + '</td>' +
        '<td class="num">' + gr.countries + '</td><td class="num">' + U.fmt2.format(gr.value) + '</td>' +
        '<td class="num">' + U.fmtPct(gr.share) + '</td><td class="num">' + U.fmt2.format(gr.weight) + '</td>' +
        '<td class="num">' + U.fmt2.format(gr.tax) + '</td><td class="num">' + U.fmtPct(gr.taxRate) + '</td>' +
        '<td class="num">' + U.fmtInt.format(gr.products) + '</td></tr>';
    }).join('');

    U.selectButtons(L.gButtons, 'g', s.g);
    L.listTitle.textContent = s.g === 'all' ? 'All origin countries' : 'Origin countries – ' + CM.groupLabel(s.g);
    L.dt.setItems(filtered(s.g), 'G' + s.g);
    L.dt.render();

    var p = new URLSearchParams(); buildList(s, p);
    store('lastCountriesHash', '#' + p.toString());
  }

  function parseList(p, ctx) {
    var g = p.get('g');
    return { g: FILTER_IDS.indexOf(g) !== -1 ? g : 'all', t: readTableFrom(p, ctx, LIST_SORT_KEYS) };
  }
  function buildList(s, p) {
    p.set('page', 'countries');
    if (s.g !== 'all') p.set('g', s.g);
    writeTableTo(p, s.t);
  }

  // 'page' is taken by the route name (page=countries), so the table page is stored as pg=.
  function writeTableTo(p, t) {
    var D = { q: '', sort: 'value', dir: 'desc', page: 1, size: 25 };
    if (t.q) p.set('q', t.q);
    if (t.sort !== D.sort) p.set('sort', t.sort);
    if (t.dir !== D.dir) p.set('dir', t.dir);
    if (t.page !== D.page) p.set('pg', t.page);
    if (t.size !== D.size) p.set('size', t.size);
  }
  function readTableFrom(p, ctx, sortKeys) {
    var t = ctx.readTable(p, '', sortKeys);
    var pg = parseInt(p.get('pg'), 10);
    t.page = pg > 0 ? pg : 1;
    return t;
  }

  // ==================== country profile (A11) ====================
  var P = {}, profileChart = null;

  function initProfile(sec, ctx) {
    sec.innerHTML =
      '<a class="back-link" data-ref="back" href="#page=countries">‹ All countries</a>' +
      '<p class="empty" data-ref="notFound" hidden></p>' +
      '<div data-ref="body">' +
        '<div class="detail-head"><h2 class="plain" data-ref="title"></h2><span class="badge" data-ref="group"></span></div>' +
        '<p class="detail-desc" data-ref="sub"></p>' +
        '<div class="tiles" data-ref="tiles"></div>' +
        '<section class="card">' +
          '<div class="card-head"><h3>Monthly imports</h3>' + U.segmentedHtml('m', METRICS, 'Chart metric') + '</div>' +
          '<div class="chart-box"><canvas data-ref="chart" role="img"></canvas>' +
          '<p class="chart-fallback" data-ref="chartFallback" hidden>Chart unavailable (Chart.js could not be loaded). See the table below.</p></div>' +
          '<details class="chart-table" data-ref="monthlyDetails"><summary>Show as table</summary>' +
          '<table class="data-table compact"><thead><tr><th>Month</th><th class="num">Value (€)</th><th class="num">Weight (kg)</th><th class="num">Tax (€)</th></tr></thead>' +
          '<tbody data-ref="monthlyBody"></tbody></table></details>' +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><h3 data-ref="productsTitle"></h3><a class="more-link" data-ref="compare" href="#page=compare">Compare with other countries ›</a></div>' +
          '<div data-ref="table"></div>' +
        '</section>' +
      '</div>';
    ['back', 'notFound', 'body', 'title', 'group', 'sub', 'tiles', 'chart', 'chartFallback', 'monthlyDetails',
     'monthlyBody', 'productsTitle', 'compare', 'table'].forEach(function (r) { P[r] = q(sec, r); });
    P.mButtons = Array.prototype.slice.call(sec.querySelectorAll('[data-m]'));
    P.mButtons.forEach(function (b) {
      b.addEventListener('click', function () { ctx.set({ m: b.dataset.m }); });
    });

    var levelBar = document.createElement('div');
    levelBar.innerHTML = U.segmentedHtml('lvl', LEVEL_OPTS, 'HS level');
    levelBar = levelBar.firstChild;
    P.lvlButtons = Array.prototype.slice.call(levelBar.querySelectorAll('[data-lvl]'));
    P.lvlButtons.forEach(function (b) {
      b.addEventListener('click', function () {
        ctx.set({ lvl: Number(b.dataset.lvl), t: Object.assign(ctx.state().t, { page: 1 }) });
      });
    });

    P.dt = new DataTable(P.table, {
      columns: [
        { key: 'code', label: 'HS code', text: true, cls: 'col-code', cell: function (c) { return U.codeLink(c.code); } },
        { key: 'description', label: 'Description', text: true, cls: 'col-desc', cell: function (c) { return U.esc(c.description); } },
        { key: 'value', label: 'Value (€)', num: true, cell: function (c) { return U.fmt2.format(c.value); } },
        { key: 'weight', label: 'Weight (kg)', num: true, cell: function (c) { return U.fmt2.format(c.weight); } },
        { key: 'units', label: 'Units', num: true, cell: function (c) { return U.fmtUnits(c.units); } },
        { key: 'tax', label: 'Tax (€)', num: true, cell: function (c) { return U.fmt2.format(c.tax); } },
        { key: 'share', label: 'Share of country', num: true, sortable: false, cell: U.shareCell }
      ],
      rowKey: function (c) { return c.code; },
      search: ctx.codeSearch(),
      pageSizes: ctx.PAGE_SIZES,
      noun: function (n) { return 'HS' + ctx.state().lvl + U.plural(n, ' code', ' codes'); },
      emptyText: 'No codes match your search.',
      toolbarExtra: levelBar,
      onRowClick: ctx.openCode,
      getState: function () { return ctx.state().t; },
      onChange: function (patch, opts) { ctx.updateTable('t', patch, opts); }
    });
  }

  var productCache = {};
  function products(name, lvl) {
    var key = name + '|' + lvl;
    if (!productCache[key]) {
      var t = Model.getCountryTotals(name);
      productCache[key] = U.decorate(Model.getCountryProducts(name, lvl), t ? t.value : 0);
    }
    return productCache[key];
  }

  function renderProfile(s, ctx) {
    var d = data(), name = s.country, c = d.byName[name];
    P.back.href = recall('lastCountriesHash') || '#page=countries';
    P.notFound.hidden = !!c;
    P.body.hidden = !c;
    if (!c) {
      P.notFound.textContent = 'Country "' + name + '" was not found in the 2025 import data.';
      document.title = 'Not found – Kosovo Imports 2025';
      return;
    }
    document.title = name + ' – Kosovo Imports 2025';
    var meta = CM.get(name);

    P.title.textContent = name;
    P.group.textContent = c.group + (meta.wb ? ' · Western Balkans' : '');
    P.sub.textContent = (c.en ? c.en + ' · ' : '') + 'rank #' + c.rank + ' of ' + d.list.length + ' origins by import value' +
      (meta.special ? ' · not a country (special customs entry)' : '');

    P.tiles.innerHTML =
      U.tile('Imports', '€' + fmtBig.format(c.value), U.fmtEur(c.value)) +
      U.tile('Share of Kosovo imports', U.fmtPct(c.share), 'of €' + fmtBig.format(d.g.value)) +
      U.tile('Weight', fmtBig.format(c.weight) + ' kg', U.fmt2.format(c.weight) + ' kg') +
      U.tile('Taxes paid', '€' + fmtBig.format(c.tax),
        'Duty €' + fmtBig.format(c.dt) + ' · Excise €' + fmtBig.format(c.at) + ' · VAT €' + fmtBig.format(c.tvsh)) +
      U.tile('Tax rate', c.taxRate == null ? '–' : U.fmtPct(c.taxRate), 'tax ÷ import value') +
      U.tile('Products', U.fmtInt.format(c.products) + ' HS10', U.fmtInt.format(c.count) + ' records');

    // monthly
    var monthly = Model.getCountryMonthly(name);
    U.selectButtons(P.mButtons, 'm', s.m);
    P.monthlyBody.innerHTML = monthly.map(function (m, i) {
      return '<tr><td>' + U.MONTHS_LONG[i] + '</td><td class="num">' + U.fmt2.format(m.value) + '</td>' +
        '<td class="num">' + U.fmt2.format(m.weight) + '</td><td class="num">' + U.fmt2.format(m.tax) + '</td></tr>';
    }).join('');
    P.chart.setAttribute('aria-label', 'Bar chart of monthly imports from ' + name + ' by ' + s.m + '. The same numbers are in the table below.');
    if (!profileChart) profileChart = U.monthlyBarChart(P.chart);
    if (profileChart) profileChart.update(monthly.map(function (m) { return m[s.m]; }), KIND[s.m]);
    else { P.chart.hidden = true; P.chartFallback.hidden = false; P.monthlyDetails.open = true; }

    // products
    U.selectButtons(P.lvlButtons, 'lvl', s.lvl);
    P.productsTitle.textContent = 'What Kosovo imports from ' + (c.en || name);
    P.compare.href = '#page=compare&c=' + encodeURIComponent(name);
    P.dt.setItems(products(name, s.lvl), name + '|' + s.lvl);
    P.dt.render();
  }

  // ---------- registration ----------
  var ctxRef = null;

  App.registerPage('countries', {
    nav: 'countries',
    match: function (p) { return p.get('page') === 'countries'; },
    parse: function (p) { return parseList(p, ctxRef); },
    build: buildList,
    init: function (sec, ctx) { ctxRef = ctx; initList(sec, ctx); },
    render: renderList
  });

  App.registerPage('country', {
    nav: 'countries',
    match: function (p) { return p.has('country'); },
    parse: function (p) {
      var lvl = parseInt(p.get('lvl'), 10), m = p.get('m');
      return {
        country: p.get('country'),
        lvl: [2, 4, 6, 10].indexOf(lvl) !== -1 ? lvl : 4,
        m: m === 'weight' || m === 'tax' ? m : 'value',
        t: readTableFrom(p, ctxRef, PROFILE_SORT_KEYS)
      };
    },
    build: function (s, p) {
      p.set('country', s.country);
      if (s.lvl !== 4) p.set('lvl', s.lvl);
      if (s.m !== 'value') p.set('m', s.m);
      writeTableTo(p, s.t);
    },
    init: function (sec, ctx) { ctxRef = ctx; initProfile(sec, ctx); },
    render: renderProfile
  });

})();
