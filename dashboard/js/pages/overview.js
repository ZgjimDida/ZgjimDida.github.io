/*
 * Overview / home page (A6) with the import-structure treemap (A7).
 * Route: #page=overview[&m=weight|tax][&top=hs4]
 */
(function () {
  'use strict';
  var U = window.UI;
  var METRICS = [{ id: 'value', label: 'Value' }, { id: 'weight', label: 'Weight' }, { id: 'tax', label: 'Tax' }];
  var KIND = { value: 'eur', weight: 'kg', tax: 'eur' };
  var TOPS = [{ id: 'hs2', label: 'HS2' }, { id: 'hs4', label: 'HS4' }];
  var fmtBig = new Intl.NumberFormat(U.LOCALE, { notation: 'compact', maximumFractionDigits: 2 });

  var el = {}, monthlyChart = null, treemap = null, cache = null;

  function q(sec, ref) { return sec.querySelector('[data-ref="' + ref + '"]'); }

  function compute() {
    if (cache) return cache;
    var g = Model.getGrandTotals();
    var countries = Model.getCountryList();
    var realCountries = countries.filter(function (c) { return !CountryMeta.get(c.country).special; });
    cache = {
      g: g,
      monthly: Model.getMonthlyTotals(),
      countries: U.decorate(countries.slice(0, 10), g.value),
      realCount: realCountries.length,
      specialCount: countries.length - realCountries.length,
      hs2: U.decorate(Model.getCodes(2), g.value),
      hs4: U.decorate(Model.getCodes(4), g.value),
      hs2Count: Model.getCodes(2).length
    };
    cache.hs4Count = cache.hs4.length;
    return cache;
  }

  function init(sec, ctx) {
    sec.innerHTML =
      '<div class="tiles" data-ref="kpis"></div>' +

      '<section class="card">' +
        '<div class="card-head"><h3>Monthly imports</h3>' + U.segmentedHtml('m', METRICS, 'Chart metric') + '</div>' +
        '<div class="chart-box"><canvas data-ref="chart" role="img"></canvas>' +
        '<p class="chart-fallback" data-ref="chartFallback" hidden>Chart unavailable (Chart.js could not be loaded). See the table below.</p></div>' +
        '<details class="chart-table" data-ref="monthlyDetails"><summary>Show as table</summary>' +
        '<table class="data-table compact"><thead><tr><th>Month</th><th class="num">Value (€)</th><th class="num">Weight (kg)</th><th class="num">Tax (€)</th></tr></thead>' +
        '<tbody data-ref="monthlyBody"></tbody></table></details>' +
      '</section>' +

      '<div class="grid-2">' +
        '<section class="card">' +
          '<div class="card-head"><h3>Top 10 origin countries</h3><a class="more-link" href="#page=countries">All countries ›</a></div>' +
          '<div class="table-wrap"><table class="data-table compact"><thead><tr><th class="num">#</th><th>Country</th><th class="num">Value</th><th class="num">Share</th></tr></thead>' +
          '<tbody data-ref="topCountries"></tbody></table></div>' +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><h3>Top 10 products</h3>' + U.segmentedHtml('top', TOPS, 'Product level') +
          '<a class="more-link" data-ref="allProducts" href="#level=2">All products ›</a></div>' +
          '<div class="table-wrap"><table class="data-table compact"><thead><tr><th class="num">#</th><th>HS code</th><th>Description</th><th class="num">Value</th><th class="num">Share</th></tr></thead>' +
          '<tbody data-ref="topProducts"></tbody></table></div>' +
        '</section>' +
      '</div>' +

      '<section class="card">' +
        '<div class="card-head"><h3>Import structure</h3>' +
        '<span class="muted small">Box size = import value. HS2 chapters (labelled) contain their HS4 headings; darker = larger. Click a box to open it.</span></div>' +
        '<div class="treemap-box"><canvas data-ref="treemap" role="img" aria-label="Treemap of import value by HS2 chapter and HS4 heading. The top-10 tables above list the largest ones."></canvas>' +
        '<p class="chart-fallback" data-ref="treemapFallback" hidden>Treemap unavailable (the Chart.js treemap plugin could not be loaded).</p></div>' +
      '</section>';

    ['kpis', 'chart', 'chartFallback', 'monthlyDetails', 'monthlyBody', 'topCountries', 'topProducts',
     'allProducts', 'treemap', 'treemapFallback'].forEach(function (r) { el[r] = q(sec, r); });
    el.mButtons = Array.prototype.slice.call(sec.querySelectorAll('[data-m]'));
    el.topButtons = Array.prototype.slice.call(sec.querySelectorAll('[data-top]'));

    el.mButtons.forEach(function (b) {
      b.addEventListener('click', function () { ctx.set({ m: b.dataset.m }); });
    });
    el.topButtons.forEach(function (b) {
      b.addEventListener('click', function () { ctx.set({ top: b.dataset.top }); });
    });
  }

  function render(s) {
    var d = compute(), g = d.g;
    document.title = 'Overview – Kosovo Imports 2025';

    el.kpis.innerHTML =
      U.tile('Total imports', '€' + fmtBig.format(g.value), U.fmtEur(g.value) + ' · ' + U.fmtInt.format(g.count) + ' records') +
      U.tile('Total weight', fmtBig.format(g.weight) + ' kg', U.fmt2.format(g.weight) + ' kg') +
      U.tile('Tax collected', '€' + fmtBig.format(g.tax),
        'Duty €' + fmtBig.format(g.dt) + ' · Excise €' + fmtBig.format(g.at) + ' · VAT €' + fmtBig.format(g.tvsh)) +
      U.tile('Effective tax rate', U.fmtPct(g.value ? g.tax / g.value : 0), 'tax ÷ import value') +
      U.tile('Active HS10 codes', U.fmtInt.format(g.hs10Count),
        U.fmtInt.format(d.hs4Count) + ' HS4 · ' + U.fmtInt.format(d.hs2Count) + ' HS2') +
      U.tile('Origin countries', U.fmtInt.format(d.realCount),
        d.specialCount ? '+ ' + d.specialCount + ' non-country entries (e.g. domestic goods)' : '');

    // monthly
    U.selectButtons(el.mButtons, 'm', s.m);
    el.monthlyBody.innerHTML = d.monthly.map(function (m, i) {
      return '<tr><td>' + U.MONTHS_LONG[i] + '</td><td class="num">' + U.fmt2.format(m.value) + '</td>' +
        '<td class="num">' + U.fmt2.format(m.weight) + '</td><td class="num">' + U.fmt2.format(m.tax) + '</td></tr>';
    }).join('');
    el.chart.setAttribute('aria-label', 'Bar chart of total monthly imports by ' + s.m + '. The same numbers are in the table below.');
    if (!monthlyChart) monthlyChart = U.monthlyBarChart(el.chart);
    if (monthlyChart) monthlyChart.update(d.monthly.map(function (m) { return m[s.m]; }), KIND[s.m]);
    else { el.chart.hidden = true; el.chartFallback.hidden = false; el.monthlyDetails.open = true; }

    // top 10 countries
    el.topCountries.innerHTML = d.countries.map(function (c, i) {
      return '<tr><td class="num muted">' + (i + 1) + '</td><td class="col-country">' + U.countryLink(c.country) + '</td>' +
        '<td class="num" title="' + U.fmtEur(c.value) + '">€' + fmtBig.format(c.value) + '</td><td class="num">' + U.shareCell(c) + '</td></tr>';
    }).join('');

    // top 10 products
    U.selectButtons(el.topButtons, 'top', s.top);
    var items = (s.top === 'hs4' ? d.hs4 : d.hs2).slice(0, 10);
    el.allProducts.href = '#level=' + (s.top === 'hs4' ? 4 : 2);
    el.topProducts.innerHTML = items.map(function (c, i) {
      return '<tr><td class="num muted">' + (i + 1) + '</td><td class="col-code">' + U.codeLink(c.code) + '</td>' +
        '<td class="col-desc">' + U.esc(c.description) + '</td>' +
        '<td class="num" title="' + U.fmtEur(c.value) + '">€' + fmtBig.format(c.value) + '</td><td class="num">' + U.shareCell(c) + '</td></tr>';
    }).join('');

    if (!treemap) renderTreemap(d);
  }

  // ---------- treemap (A7) ----------
  function renderTreemap(d) {
    var hasPlugin = window.Chart && Chart.registry && (function () {
      try { return !!Chart.registry.getController('treemap'); } catch (e) { return false; }
    })();
    if (!hasPlugin) { el.treemap.hidden = true; el.treemapFallback.hidden = false; return; }

    var leaves = d.hs4.filter(function (c) { return c.value > 0; }).map(function (c) {
      return { hs2: c.code.slice(0, 2), hs4: c.code, value: c.value };
    });
    // shade by rank (percentile) so the colours spread over the whole ramp
    var sorted = leaves.map(function (l) { return l.value; }).sort(function (a, b) { return a - b; });
    function shade(v) {
      var lo = 0, hi = sorted.length - 1;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (sorted[mid] < v) lo = mid + 1; else hi = mid; }
      return sorted.length > 1 ? lo / (sorted.length - 1) : 1;
    }
    var total = d.g.value;

    treemap = new Chart(el.treemap, {
      type: 'treemap',
      data: {
        datasets: [{
          tree: leaves,
          key: 'value',
          groups: ['hs2', 'hs4'],
          spacing: 1,
          borderWidth: 0,
          backgroundColor: function (c) {
            if (c.type !== 'data' || !c.raw) return 'transparent';
            return c.raw.l === 0 ? '#e3e8ef' : U.rampColor(0.2 + 0.45 * shade(c.raw.v));
          },
          captions: {
            display: true, align: 'left', color: U.COLORS.text, font: { size: 11, weight: '600' },
            formatter: function (c) { return 'HS' + c.raw.g; }
          },
          labels: {
            display: true, overflow: 'hidden', font: { size: 10 },
            color: function (c) { return c.raw && c.raw.l === 1 ? U.rampInk(0.2 + 0.45 * shade(c.raw.v)) : U.COLORS.text; },
            formatter: function (c) { return c.raw.g; }
          }
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: U.COLORS.text, padding: 10, displayColors: false,
            callbacks: {
              title: function (items) {
                var r = items[0].raw, desc = Model.getDescription(r.g);
                return (r.l === 0 ? 'HS2 ' : 'HS4 ') + r.g + (desc ? ' – ' + desc : '');
              },
              label: function (item) {
                return U.fmtEur(item.raw.v) + ' (' + U.fmtPct(total ? item.raw.v / total : 0) + ' of imports)';
              }
            }
          }
        },
        onClick: function (evt, elements) {
          if (!elements.length) return;
          var hit = elements[elements.length - 1]; // innermost box (HS4 over its HS2)
          var raw = treemap.data.datasets[hit.datasetIndex].data[hit.index];
          if (raw && raw.g) location.hash = U.codeHref(raw.g);
        },
        onHover: function (evt, elements) {
          evt.native.target.style.cursor = elements.length ? 'pointer' : 'default';
        }
      }
    });
  }

  App.registerPage('overview', {
    nav: 'overview',
    match: function (p) { return p.get('page') === 'overview'; },
    parse: function (p) {
      var m = p.get('m');
      return {
        m: m === 'weight' || m === 'tax' ? m : 'value',
        top: p.get('top') === 'hs4' ? 'hs4' : 'hs2'
      };
    },
    build: function (s, p) {
      p.set('page', 'overview');
      if (s.m !== 'value') p.set('m', s.m);
      if (s.top !== 'hs2') p.set('top', s.top);
    },
    init: init,
    render: render
  });
})();
