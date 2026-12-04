/*
 * Dashboard app: hash router + list view + detail view.
 *
 * Routes (state lives in the URL hash):
 *   List:   #level=4&q=0101&sort=value&dir=desc&page=2&size=50
 *   Detail: #code=0101[&m=weight][&cq=..&csort=..&cdir=..&cpage=..&csize=..][&kq=..&ksort=.. ...]
 *           m = chart metric, c* = countries table, k* = child-codes table (defaults omitted)
 *
 * History: opening a code adds a history entry, so Back walks up the drill path.
 * In the list, level/sort/page changes add entries; in the detail view, table and
 * chart changes replace the current entry so they don't get in the way of Back.
 *
 * Depends on window.Model (data-model.js), window.DataTable (data-table.js) and,
 * optionally, window.Chart (Chart.js from CDN).
 */
(function () {
  'use strict';

  // ---------- config ----------
  var LEVELS = [2, 4, 6, 10];
  var NEXT_LEVEL = { 2: 4, 4: 6, 6: 10 };
  var CODE_SORT_KEYS = ['code', 'description', 'value', 'weight', 'units'];
  var COUNTRY_SORT_KEYS = ['country', 'value', 'weight', 'units'];
  var PRICE_SORT_KEYS = ['country', 'value', 'weight', 'units', 'perKg', 'perUnit'];
  var PRICE_FLAG_HIGH = 2, PRICE_FLAG_LOW = 0.5; // × the overall weighted €/kg
  var PAGE_SIZES = [25, 50, 100];
  var TABLE_DEFAULTS = { q: '', sort: 'value', dir: 'desc', page: 1, size: 25 };
  var METRICS = ['value', 'weight', 'units'];
  var METRIC_LABEL = { value: 'Value (€)', weight: 'Weight (kg)', units: 'Units' };
  // shared helpers (js/ui.js)
  var UI = window.UI;
  var MONTHS = UI.MONTHS, MONTHS_LONG = UI.MONTHS_LONG, LOCALE = UI.LOCALE;
  var fmt2 = UI.fmt2, fmtQty = UI.fmtQty, fmtInt = UI.fmtInt, fmtCompact = UI.fmtCompact, fmtSig = UI.fmtSig;
  var esc = UI.esc, codeHref = UI.codeHref, fmtUnits = UI.fmtUnits, $ = UI.$, decorate = UI.decorate;
  var shareCell = UI.shareCell, tile = UI.tile, fmtPrice = UI.fmtPrice, plural = UI.plural;

  // ---------- data loading ----------
  var dataPromise;
  function loadData() {
    if (!dataPromise) {
      dataPromise = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = 'data.js';
        s.async = true;
        s.onload = function () { resolve(window.data); };
        s.onerror = function () { reject(new Error('Failed to load data.js')); };
        document.body.appendChild(s);
      });
    }
    return dataPromise;
  }
  window.loadData = loadData;

  // ---------- data caches ----------
  var levelCache = {};   // level -> { items, total }
  var detailCache = {};  // code -> { countries, children }

  function getLevel(level) {
    if (!levelCache[level]) {
      var items = Model.getCodes(level), total = 0;
      for (var i = 0; i < items.length; i++) total += items[i].value;
      levelCache[level] = { items: decorate(items, total), total: total };
    }
    return levelCache[level];
  }

  function getDetail(code) {
    if (!detailCache[code]) {
      var t = Model.getTotals(code);
      detailCache[code] = {
        countries: decorate(Model.getCountries(code), t.value),
        children: decorate(Model.getChildren(code), t.value)
      };
    }
    return detailCache[code];
  }

  // ---------- prices (HS10) ----------
  // Weighted prices: €/kg = sum(value) / sum(weight) over rows with weight > 0;
  // €/unit = sum(value) / sum(units) over rows with units > 0. Rows whose
  // denominator is 0 or null are skipped for that price only.
  var priceCache = {};

  function newAcc() {
    return { value: 0, weight: 0, units: 0, hasUnits: false, rows: 0,
             kgValue: 0, kgWeight: 0, kgRows: 0, unitValue: 0, unitUnits: 0, unitRows: 0 };
  }
  function addRow(a, r) {
    var v = r.value || 0;
    a.rows++;
    a.value += v;
    a.weight += r.weight || 0;
    if (r.units != null) { a.units += r.units; a.hasUnits = true; }
    if (r.weight > 0) { a.kgValue += v; a.kgWeight += r.weight; a.kgRows++; }
    if (r.units > 0) { a.unitValue += v; a.unitUnits += r.units; a.unitRows++; }
  }
  function finish(a) {
    a.perKg = a.kgWeight > 0 ? a.kgValue / a.kgWeight : null;
    a.perUnit = a.unitUnits > 0 ? a.unitValue / a.unitUnits : null;
    if (!a.hasUnits) a.units = null;
    return a;
  }

  function getPrices(code) {
    if (priceCache[code]) return priceCache[code];
    var rows = Model.getRows(code);
    var overall = newAcc(), byCountry = new Map(), months = [];
    for (var m = 0; m < 12; m++) months.push(newAcc());

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      addRow(overall, r);
      var c = byCountry.get(r.country);
      if (!c) { c = newAcc(); c.country = r.country; byCountry.set(r.country, c); }
      addRow(c, r);
      if (r.month >= 1 && r.month <= 12) addRow(months[r.month - 1], r);
    }
    finish(overall);
    months.forEach(function (a, idx) { finish(a); a.month = idx + 1; });

    var countries = [], min = null, max = null;
    byCountry.forEach(function (c) {
      finish(c);
      c.countryLower = c.country.toLowerCase();
      c.ratio = c.perKg != null && overall.perKg ? c.perKg / overall.perKg : null;
      c.flag = c.ratio == null ? null : c.ratio > PRICE_FLAG_HIGH ? 'high' : c.ratio < PRICE_FLAG_LOW ? 'low' : null;
      if (c.perKg != null) {
        if (!min || c.perKg < min.perKg) min = c;
        if (!max || c.perKg > max.perKg) max = c;
      }
      countries.push(c);
    });

    priceCache[code] = {
      overall: overall, countries: countries, months: months, min: min, max: max,
      flagged: countries.filter(function (c) { return c.flag; }).length
    };
    return priceCache[code];
  }

  // ---------- routing / URL state ----------
  var route = null;

  function readTable(p, prefix, sortKeys) {
    var s = Object.assign({}, TABLE_DEFAULTS);
    if (p.has(prefix + 'q')) s.q = p.get(prefix + 'q');
    if (sortKeys.indexOf(p.get(prefix + 'sort')) !== -1) s.sort = p.get(prefix + 'sort');
    var dir = p.get(prefix + 'dir');
    if (dir === 'asc' || dir === 'desc') s.dir = dir;
    var size = parseInt(p.get(prefix + 'size'), 10);
    if (PAGE_SIZES.indexOf(size) !== -1) s.size = size;
    var page = parseInt(p.get(prefix + 'page'), 10);
    if (page > 0) s.page = page;
    return s;
  }

  function writeTable(p, prefix, s, all) {
    ['q', 'sort', 'dir', 'page', 'size'].forEach(function (k) {
      if (k === 'q' && !s.q) return;
      if (all || s[k] !== TABLE_DEFAULTS[k]) p.set(prefix + k, s[k]);
    });
  }

  function parseHash() {
    var p = new URLSearchParams(location.hash.slice(1));
    var r = {
      view: 'list',
      list: readTable(p, '', CODE_SORT_KEYS),
      code: null,
      metric: METRICS.indexOf(p.get('m')) !== -1 ? p.get('m') : 'value',
      countries: readTable(p, 'c', COUNTRY_SORT_KEYS),
      children: readTable(p, 'k', CODE_SORT_KEYS),
      tab: p.get('tab') === 'prices' ? 'prices' : 'overview',
      pm: p.get('pm') === 'unit' ? 'unit' : 'kg',
      prices: readTable(p, 'p', PRICE_SORT_KEYS)
    };
    var level = parseInt(p.get('level'), 10);
    r.list.level = LEVELS.indexOf(level) !== -1 ? level : 2;
    var code = p.get('code');
    if (code && /^\d+$/.test(code)) { r.view = 'detail'; r.code = code; return r; }
    if (p.has('level')) return r; // product list

    // pages registered by js/pages/*.js; the first whose match() accepts the hash wins
    var name = pageOrder.filter(function (n) { return pages[n].match(p); })[0];
    if (!name && pages.overview) name = 'overview'; // home page
    if (name) { r.view = name; r.s = pages[name].parse(p); }
    return r;
  }

  function buildListHash(list) {
    var p = new URLSearchParams();
    p.set('level', list.level);
    writeTable(p, '', list, true);
    return '#' + p.toString();
  }

  function buildHash(r) {
    if (r.view === 'list') return buildListHash(r.list);
    if (pages[r.view]) {
      var pp = new URLSearchParams();
      pages[r.view].build(r.s, pp);
      return '#' + pp.toString();
    }
    var p = new URLSearchParams();
    p.set('code', r.code);
    if (r.metric !== 'value') p.set('m', r.metric);
    if (r.tab === 'prices') p.set('tab', 'prices');
    if (r.pm !== 'kg') p.set('pm', r.pm);
    writeTable(p, 'c', r.countries, false);
    writeTable(p, 'k', r.children, false);
    writeTable(p, 'p', r.prices, false);
    return '#' + p.toString();
  }

  // location.* (not the History API) so it also works from file://.
  // Returns true if the hash changed (a hashchange event will follow and render).
  function writeHash(hash, replace) {
    if (hash === location.hash) return false;
    if (replace) location.replace(location.href.split('#')[0] + hash);
    else location.hash = hash;
    return true;
  }

  function navigate(replace) {
    if (!writeHash(buildHash(route), replace)) renderRoute();
  }

  // Patch a table's state. List changes push history; detail changes replace.
  function updateTable(name, patch, opts) {
    Object.assign(route[name], patch);
    if (opts.resetPage) route[name].page = 1;
    navigate(route.view === 'detail' || !!opts.replace);
  }

  function onHashChange() {
    route = parseHash();
    renderRoute();
    writeHash(buildHash(route), true); // clean up invalid / clamped values
  }

  function renderRoute() {
    var view = route.view;
    var prevView = el.currentView;
    el.currentView = view;
    el.listView.hidden = view !== 'list';
    el.detailView.hidden = view !== 'detail';
    pageOrder.forEach(function (n) { pages[n].section.hidden = n !== view; });

    // top navigation
    var navKey = pages[view] ? pages[view].nav || view : 'products';
    var lastList = null;
    try { lastList = sessionStorage.getItem('lastListHash'); } catch (e) { /* ignore */ }
    el.navLinks.forEach(function (a) {
      if (a.dataset.nav === 'products') a.href = lastList || '#level=2';
      if (a.dataset.nav === navKey) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (prevView !== view) window.scrollTo(0, 0);

    if (view === 'detail') renderDetail();
    else if (view === 'list') renderList();
    else pages[view].render(route.s, ctx);
  }

  // ---------- page registry (js/pages/*.js) ----------
  /*
   * App.registerPage(name, {
   *   nav: 'countries',        // which top-nav item to highlight (default: name)
   *   match(params) -> bool    // does this page own the hash?
   *   parse(params) -> state   // read state from the hash
   *   build(state, params)     // write state to the hash (must make match() true)
   *   init(section, ctx)       // build DOM once
   *   render(state, ctx)       // draw for the current state
   * })
   */
  var pages = {}, pageOrder = [];
  var ctx = {
    // Merge patch into the page state and update the URL.
    // Pass { push: true } to add a history entry; default replaces.
    set: function (patch, opts) {
      Object.assign(route.s, patch);
      navigate(!(opts && opts.push));
    },
    // Patch one of the page's tables (DataTable onChange).
    updateTable: function (name, patch, opts) {
      Object.assign(route.s[name], patch);
      if (opts && opts.resetPage) route.s[name].page = 1;
      navigate(true);
    },
    state: function () { return route.s; },
    readTable: function (p, prefix, sortKeys) { return readTable(p, prefix, sortKeys); },
    writeTable: function (p, prefix, s, all) { writeTable(p, prefix, s, all); },
    TABLE_DEFAULTS: TABLE_DEFAULTS,
    PAGE_SIZES: PAGE_SIZES,
    LEVELS: LEVELS,
    getLevel: function (level) { return getLevel(level); },
    codeColumns: function (shareLabel) { return codeColumns(shareLabel); },
    codeSearch: function () { return codeSearch; },
    openCode: function (item) { openCode(item); }
  };

  window.App = {
    registerPage: function (name, mod) {
      pages[name] = mod;
      pageOrder.push(name);
    }
  };

  // ---------- shared column definitions ----------
  function codeColumns(shareLabel) {
    return [
      { key: 'code', label: 'HS code', text: true, cls: 'col-code',
        cell: function (c) { return '<a class="code-link" href="' + codeHref(c.code) + '">' + esc(c.code) + '</a>'; } },
      { key: 'description', label: 'Description', text: true, cls: 'col-desc',
        cell: function (c) { return esc(c.description); } },
      { key: 'value', label: 'Value (€)', num: true, cell: function (c) { return fmt2.format(c.value); } },
      { key: 'weight', label: 'Weight (kg)', num: true, cell: function (c) { return fmt2.format(c.weight); } },
      { key: 'units', label: 'Units', num: true, cell: function (c) { return fmtUnits(c.units); } },
      { key: 'share', label: shareLabel, num: true, sortable: false, cell: shareCell }
    ];
  }

  var codeSearch = {
    placeholder: 'Search HS code or description…',
    match: function (c, q) { return c.code.indexOf(q) === 0 || c.descLower.indexOf(q) !== -1; }
  };

  function openCode(item) { location.hash = codeHref(item.code); }


  // ---------- list view ----------
  var el = {};
  var mainTable, countriesTable, childrenTable, pricesTable, chart;

  function renderList() {
    var lvl = route.list.level;
    el.levelTabs.forEach(function (b) {
      b.setAttribute('aria-selected', String(Number(b.dataset.level) === lvl));
    });
    mainTable.setItems(getLevel(lvl).items, 'L' + lvl);
    mainTable.render();
    document.title = 'Kosovo Imports 2025 – Dashboard';
    try { sessionStorage.setItem('lastListHash', buildListHash(route.list)); } catch (e) { /* ignore */ }
  }

  // ---------- detail view ----------
  var lastDetailCode = null;

  function renderDetail() {
    var code = route.code;
    var lastList = null;
    try { lastList = sessionStorage.getItem('lastListHash'); } catch (e) { /* ignore */ }
    el.backToList.href = lastList || '#level=2';

    var t = Model.getTotals(code);
    el.notFound.hidden = !!t;
    el.detailBody.hidden = !t;
    if (!t) {
      el.notFound.textContent = 'HS code "' + code + '" was not found in the 2025 import data.';
      document.title = 'Not found – Kosovo Imports 2025';
      return;
    }
    if (code !== lastDetailCode) { window.scrollTo(0, 0); lastDetailCode = code; }
    document.title = code + ' – Kosovo Imports 2025';

    // header
    var parts = LEVELS.filter(function (l) { return l <= code.length; }).map(function (l) { return code.slice(0, l); });
    el.breadcrumb.innerHTML = parts.map(function (p) {
      var title = Model.getDescription(p);
      return '<a href="' + codeHref(p) + '"' + (p === code ? ' aria-current="page"' : '') +
        (title ? ' title="' + esc(title) + '"' : '') + '>' + esc(p) + '</a>';
    }).join('<span class="sep" aria-hidden="true">›</span>');

    el.detailTitle.textContent = 'HS ' + code;
    el.detailLevel.textContent = 'HS' + t.level;
    el.detailDesc.textContent = t.description || 'No description available.';
    el.detailDesc.classList.toggle('muted', !t.description);

    // tabs (HS10 only)
    var isHs10 = t.level === 10;
    if (!isHs10) route.tab = 'overview';
    el.detailTabs.hidden = !isHs10;
    el.tabButtons.forEach(function (b) {
      b.setAttribute('aria-selected', String(b.dataset.tab === route.tab));
    });
    el.overviewPanel.hidden = route.tab !== 'overview';
    el.pricesPanel.hidden = route.tab !== 'prices';
    if (route.tab === 'prices') { renderPrices(code); return; }

    var grand = getLevel(2).total;
    el.tiles.innerHTML =
      tile('Value', '€' + fmt2.format(t.value)) +
      tile('Weight', fmt2.format(t.weight) + ' kg') +
      tile('Units', t.units == null ? '–' : fmtQty.format(t.units)) +
      tile('Share of all imports', fmt2.format(grand ? t.value / grand * 100 : 0) + '%') +
      tile('Records', fmtInt.format(t.count));

    // chart
    if (route.metric === 'units' && !t.hasUnits) route.metric = 'value';
    el.metricTabs.forEach(function (b) {
      var m = b.dataset.metric;
      b.setAttribute('aria-selected', String(m === route.metric));
      b.disabled = m === 'units' && !t.hasUnits;
      b.title = b.disabled ? 'No units reported for this code' : '';
    });
    renderMonthly(code, route.metric);

    // tables
    var d = getDetail(code);
    countriesTable.setItems(d.countries, 'C' + code);
    countriesTable.render();

    var hasChildren = t.level !== 10;
    el.childrenCard.hidden = !hasChildren;
    if (hasChildren) {
      var nl = NEXT_LEVEL[t.level];
      el.childrenTitle.textContent = 'HS' + nl + ' codes in ' + code;
      childrenTable.setItems(d.children, 'K' + code);
      childrenTable.render();
    }
  }

  function priceKgCell(c) {
    if (c.perKg == null) return '<span class="muted">–</span>';
    if (!c.flag) return fmtPrice(c.perKg);
    var high = c.flag === 'high';
    var tip = fmtQty.format(c.ratio) + '× the overall €/kg – possible ' + (high ? 'over' : 'under') + '-invoicing';
    return '<span class="flag flag-' + c.flag + '" title="' + esc(tip) + '">' +
      '<span aria-hidden="true">' + (high ? '▲' : '▼') + '</span> ' + fmtPrice(c.perKg) +
      '<span class="sr-only"> (' + esc(tip) + ')</span></span>';
  }

  function renderPrices(code) {
    var P = getPrices(code), o = P.overall, hasUnits = o.hasUnits && o.perUnit != null;
    if (!hasUnits && route.pm === 'unit') route.pm = 'kg';
    if (!hasUnits && route.prices.sort === 'perUnit') route.prices.sort = 'value';
    el.noUnitsNote.hidden = hasUnits;

    el.priceTiles.innerHTML =
      tile('Overall €/kg (weighted)', fmtPrice(o.perKg),
        fmtInt.format(o.kgRows) + ' of ' + fmtInt.format(o.rows) + ' records have a weight') +
      (hasUnits
        ? tile('Overall €/unit (weighted)', fmtPrice(o.perUnit),
            fmtInt.format(o.unitRows) + ' of ' + fmtInt.format(o.rows) + ' records have units')
        : tile('Overall €/unit', '–', 'No units reported')) +
      tile('Lowest country €/kg', P.min ? fmtPrice(P.min.perKg) : '–', P.min ? P.min.country : '') +
      tile('Highest country €/kg', P.max ? fmtPrice(P.max.perKg) : '–', P.max ? P.max.country : '') +
      tile('Flagged countries', fmtInt.format(P.flagged),
        'outside ' + PRICE_FLAG_LOW + '×–' + PRICE_FLAG_HIGH + '× the overall €/kg');

    // monthly
    el.pmButtons.forEach(function (b) {
      b.setAttribute('aria-selected', String(b.dataset.pm === route.pm));
      b.disabled = b.dataset.pm === 'unit' && !hasUnits;
      b.title = b.disabled ? 'No units reported for this code' : '';
    });
    el.priceMonthlyDetails.querySelectorAll('.col-unit').forEach(function (th) { th.hidden = !hasUnits; });
    el.priceMonthlyBody.innerHTML = P.months.map(function (m, i) {
      return '<tr><td>' + MONTHS_LONG[i] + '</td><td class="num">' + fmtPrice(m.perKg) + '</td>' +
        (hasUnits ? '<td class="num">' + fmtPrice(m.perUnit) + '</td>' : '') + '</tr>';
    }).join('');
    renderPriceChart(code, P, route.pm);

    // by country
    el.priceFootnote.innerHTML =
      '<span class="flag flag-high"><span aria-hidden="true">▲</span> more than ' + PRICE_FLAG_HIGH + '×</span> or ' +
      '<span class="flag flag-low"><span aria-hidden="true">▼</span> less than ' + PRICE_FLAG_LOW + '×</span> ' +
      'the overall €/kg (' + fmtPrice(o.perKg) + ') – possible over- or under-invoicing. ' +
      'Prices are weighted: total value ÷ total weight (or units), skipping records where that is 0 or missing.';
    pricesTable.setItems(P.countries, 'P' + code);
    pricesTable.render();
  }

  var priceChart;
  function renderPriceChart(code, P, pm) {
    var key = pm === 'unit' ? 'perUnit' : 'perKg';
    var values = P.months.map(function (m) { return m[key]; }); // null = gap
    el.priceCanvas.setAttribute('aria-label', 'Line chart of monthly ' + (pm === 'unit' ? '€ per unit' : '€ per kg') +
      ' for HS ' + code + '. The same numbers are in the table below.');
    if (!window.Chart) {
      el.priceCanvas.hidden = true;
      el.priceChartFallback.hidden = false;
      el.priceMonthlyDetails.open = true;
      return;
    }
    if (!priceChart) priceChart = createPriceChart();
    priceChart.$pm = pm;
    priceChart.data.datasets[0].data = values;
    priceChart.data.datasets[0].label = pm === 'unit' ? '€/unit' : '€/kg';
    priceChart.update();
  }

  function createPriceChart() {
    var accent = '#1f5fbf', grid = '#eceef2', ink = '#6b7380';
    return new Chart(el.priceCanvas, {
      type: 'line',
      data: {
        labels: MONTHS,
        datasets: [{
          data: [],
          borderColor: accent,
          backgroundColor: accent,
          borderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBorderColor: '#fff',
          pointBorderWidth: 2,
          spanGaps: false, // months without data stay as gaps
          tension: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1d2430',
            padding: 10,
            displayColors: false,
            callbacks: {
              title: function (items) { return MONTHS_LONG[items[0].dataIndex]; },
              label: function (ctx) {
                return '€' + fmtPrice(ctx.parsed.y) + (ctx.chart.$pm === 'unit' ? ' per unit' : ' per kg');
              }
            }
          }
        },
        scales: {
          x: { grid: { display: false }, border: { color: grid }, ticks: { color: ink } },
          y: {
            beginAtZero: true,
            grid: { color: grid },
            border: { display: false },
            ticks: {
              color: ink, maxTicksLimit: 6,
              callback: function (v) { return '€' + (Math.abs(v) < 1000 ? fmtSig.format(v) : fmtCompact.format(v)); }
            }
          }
        }
      }
    });
  }

  function renderMonthly(code, metric) {
    var monthly = Model.getMonthly(code);

    el.monthlyBody.innerHTML = monthly.map(function (m, i) {
      return '<tr><td>' + MONTHS_LONG[i] + '</td><td class="num">' + fmt2.format(m.value) + '</td>' +
        '<td class="num">' + fmt2.format(m.weight) + '</td><td class="num">' + fmtUnits(m.units) + '</td></tr>';
    }).join('');

    var values = monthly.map(function (m) { return m[metric] == null ? 0 : m[metric]; });
    el.chartCanvas.setAttribute('aria-label',
      'Bar chart of monthly imports by ' + METRIC_LABEL[metric].toLowerCase() + ' for HS ' + code +
      '. The same numbers are in the table below.');

    if (!window.Chart) {
      el.chartCanvas.hidden = true;
      el.chartFallback.hidden = false;
      el.monthlyDetails.open = true;
      return;
    }

    if (!chart) chart = createChart();
    chart.$metric = metric;
    chart.data.datasets[0].data = values;
    chart.data.datasets[0].label = METRIC_LABEL[metric];
    chart.update();
  }

  function createChart() {
    var accent = '#1f5fbf', accentHover = '#174a96', grid = '#eceef2', ink = '#6b7380';
    return new Chart(el.chartCanvas, {
      type: 'bar',
      data: {
        labels: MONTHS,
        datasets: [{
          data: [],
          backgroundColor: accent,
          hoverBackgroundColor: accentHover,
          borderRadius: { topLeft: 4, topRight: 4 },
          borderSkipped: 'bottom',
          categoryPercentage: 0.7,
          barPercentage: 0.9,
          maxBarThickness: 40
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        interaction: { mode: 'index', intersect: false }, // hover anywhere in the month column
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1d2430',
            padding: 10,
            displayColors: false,
            callbacks: {
              title: function (items) { return MONTHS_LONG[items[0].dataIndex]; },
              label: function (ctx) {
                var m = ctx.chart.$metric, v = ctx.parsed.y;
                if (m === 'value') return '€' + fmt2.format(v);
                if (m === 'weight') return fmt2.format(v) + ' kg';
                return fmtQty.format(v) + ' units';
              }
            }
          }
        },
        scales: {
          x: { grid: { display: false }, border: { color: grid }, ticks: { color: ink } },
          y: {
            beginAtZero: true,
            grid: { color: grid },
            border: { display: false },
            ticks: {
              color: ink,
              maxTicksLimit: 6,
              callback: function (v) { return (this.chart.$metric === 'value' ? '€' : '') + fmtCompact.format(v); }
            }
          }
        }
      }
    });
  }

  // ---------- start ----------
  function start() {
    ['app', 'loading', 'summary', 'listView', 'detailView', 'backToList', 'notFound', 'detailBody',
     'breadcrumb', 'detailTitle', 'detailLevel', 'detailDesc', 'tiles', 'chartFallback', 'monthlyDetails',
     'monthlyBody', 'childrenCard', 'childrenTitle', 'detailTabs', 'overviewPanel', 'pricesPanel',
     'noUnitsNote', 'priceTiles', 'priceChartFallback', 'priceMonthlyDetails', 'priceMonthlyBody',
     'priceFootnote'].forEach(function (id) { el[id] = $(id); });
    el.chartCanvas = $('monthlyChart');
    el.priceCanvas = $('priceChart');
    el.tabButtons = Array.prototype.slice.call(document.querySelectorAll('#detailTabs [data-tab]'));
    el.pmButtons = Array.prototype.slice.call(document.querySelectorAll('#priceMetricTabs [data-pm]'));
    el.levelTabs = Array.prototype.slice.call(document.querySelectorAll('#levelTabs [data-level]'));
    el.metricTabs = Array.prototype.slice.call(document.querySelectorAll('#metricTabs [data-metric]'));
    el.navLinks = Array.prototype.slice.call(document.querySelectorAll('#topnav [data-nav]'));

    // one <section> per registered page
    pageOrder.forEach(function (name) {
      var sec = document.createElement('section');
      sec.id = 'page-' + name;
      sec.hidden = true;
      el.app.appendChild(sec);
      pages[name].section = sec;
      pages[name].init(sec, ctx);
    });

    mainTable = new DataTable($('mainTable'), {
      columns: codeColumns('Share of total'),
      rowKey: function (c) { return c.code; },
      search: codeSearch,
      pageSizes: PAGE_SIZES,
      noun: function (n) { return 'HS' + route.list.level + plural(n, ' code', ' codes'); },
      emptyText: 'No codes match your search.',
      toolbarExtra: $('levelTabs'),
      onRowClick: openCode,
      getState: function () { return route.list; },
      onChange: function (patch, opts) { updateTable('list', patch, opts); }
    });

    countriesTable = new DataTable($('countriesTable'), {
      columns: [
        { key: 'country', label: 'Country', text: true, cls: 'col-country', cell: function (c) { return UI.countryLink(c.country); } },
        { key: 'value', label: 'Value (€)', num: true, cell: function (c) { return fmt2.format(c.value); } },
        { key: 'weight', label: 'Weight (kg)', num: true, cell: function (c) { return fmt2.format(c.weight); } },
        { key: 'units', label: 'Units', num: true, cell: function (c) { return fmtUnits(c.units); } },
        { key: 'share', label: 'Share', num: true, sortable: false, cell: shareCell }
      ],
      rowKey: function (c) { return c.country; },
      search: {
        placeholder: 'Search country…',
        match: function (c, q) { return c.countryLower.indexOf(q) !== -1; }
      },
      pageSizes: PAGE_SIZES,
      noun: function (n) { return plural(n, 'country', 'countries'); },
      emptyText: 'No countries match your search.',
      getState: function () { return route.countries; },
      onChange: function (patch, opts) { updateTable('countries', patch, opts); }
    });

    childrenTable = new DataTable($('childrenTable'), {
      columns: codeColumns('Share of parent'),
      rowKey: function (c) { return c.code; },
      search: codeSearch,
      pageSizes: PAGE_SIZES,
      noun: function (n) {
        var t = Model.getTotals(route.code);
        return 'HS' + (t ? NEXT_LEVEL[t.level] : '') + plural(n, ' code', ' codes');
      },
      emptyText: 'No codes match your search.',
      onRowClick: openCode,
      getState: function () { return route.children; },
      onChange: function (patch, opts) { updateTable('children', patch, opts); }
    });

    var unitsVisible = function () {
      var P = route && route.code && priceCache[route.code];
      return !!(P && P.overall.hasUnits && P.overall.perUnit != null);
    };
    pricesTable = new DataTable($('pricesTable'), {
      columns: [
        { key: 'country', label: 'Country', text: true, cls: 'col-country', cell: function (c) { return UI.countryLink(c.country); } },
        { key: 'value', label: 'Value (€)', num: true, cell: function (c) { return fmt2.format(c.value); } },
        { key: 'weight', label: 'Weight (kg)', num: true, cell: function (c) { return fmt2.format(c.weight); } },
        { key: 'units', label: 'Units', num: true, visible: unitsVisible, cell: function (c) { return fmtUnits(c.units); } },
        { key: 'perKg', label: '€/kg', num: true, cell: priceKgCell },
        { key: 'perUnit', label: '€/unit', num: true, visible: unitsVisible,
          cell: function (c) { return c.perUnit == null ? '<span class="muted">–</span>' : fmtPrice(c.perUnit); } }
      ],
      rowKey: function (c) { return c.country; },
      search: {
        placeholder: 'Search country…',
        match: function (c, q) { return c.countryLower.indexOf(q) !== -1; }
      },
      pageSizes: PAGE_SIZES,
      noun: function (n) { return plural(n, 'country', 'countries'); },
      emptyText: 'No countries match your search.',
      getState: function () { return route.prices; },
      onChange: function (patch, opts) { updateTable('prices', patch, opts); }
    });

    el.tabButtons.forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.tab === route.tab) return;
        route.tab = b.dataset.tab;
        navigate(true);
      });
    });

    el.pmButtons.forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled || b.dataset.pm === route.pm) return;
        route.pm = b.dataset.pm;
        navigate(true);
      });
    });

    el.levelTabs.forEach(function (b) {
      b.addEventListener('click', function () {
        var level = Number(b.dataset.level);
        if (level !== route.list.level) updateTable('list', { level: level }, { resetPage: true });
      });
    });

    el.metricTabs.forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.disabled || b.dataset.metric === route.metric) return;
        route.metric = b.dataset.metric;
        navigate(true);
      });
    });

    loadData().then(function (rows) {
      Model.init(rows);
      el.summary.textContent = fmtInt.format(rows.length) + ' records · total value €' + fmt2.format(getLevel(2).total);

      route = parseHash();
      el.loading.remove();
      el.app.hidden = false;      // show before rendering so the chart can measure its box
      renderRoute();
      writeHash(buildHash(route), true); // normalise the URL (before listening)
      window.addEventListener('hashchange', onHashChange);
    }).catch(function (err) {
      el.loading.textContent = 'Could not load data: ' + err.message;
    });
  }

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start);
})();
