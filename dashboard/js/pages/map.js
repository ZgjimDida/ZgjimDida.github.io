/*
 * World map coloured by import value (A14).
 * Route: #page=map[&m=tax]
 * Needs Chart.js + chartjs-chart-geo (CDN) and the world-atlas TopoJSON (fetched from the CDN).
 * Country names in the data are Albanian; js/country-meta.js maps them to ISO numeric codes.
 */
(function () {
  'use strict';
  var U = window.UI, CM = window.CountryMeta;
  var ATLAS_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json';
  var METRICS = [{ id: 'value', label: 'Import value' }, { id: 'tax', label: 'Tax collected' }];
  var HIDE = { '010': true }; // Antarctica: listed in the table instead of taking up the map

  var el = {}, chart = null, features = null, loading = null;
  function q(sec, ref) { return sec.querySelector('[data-ref="' + ref + '"]'); }

  function init(sec, ctx) {
    sec.innerHTML =
      '<section class="card">' +
        '<div class="card-head"><h3>Where Kosovo imports come from</h3>' + U.segmentedHtml('m', METRICS, 'Map metric') + '</div>' +
        '<p class="muted small map-note">Colour uses a logarithmic scale (each step is about 10× the previous) so that small suppliers are still visible. ' +
        'Grey = no imports. Hover a country for its value; click it to open its profile.</p>' +
        '<div class="map-box"><canvas data-ref="canvas" role="img"></canvas>' +
        '<p class="chart-fallback" data-ref="fallback" hidden></p></div>' +
      '</section>' +
      '<section class="card">' +
        '<div class="card-head"><h3>Not shown on the map</h3><span class="muted small">Origins without a map shape (tiny territories, special customs entries).</span></div>' +
        '<div class="table-wrap"><table class="data-table compact"><thead><tr><th>Origin</th><th class="num">Value (€)</th><th class="num">Tax (€)</th></tr></thead>' +
        '<tbody data-ref="missing"></tbody></table></div>' +
      '</section>';
    ['canvas', 'fallback', 'missing'].forEach(function (r) { el[r] = q(sec, r); });
    el.mButtons = Array.prototype.slice.call(sec.querySelectorAll('[data-m]'));
    el.mButtons.forEach(function (b) { b.addEventListener('click', function () { ctx.set({ m: b.dataset.m }); }); });
  }

  function fail(msg) {
    el.canvas.hidden = true;
    el.fallback.hidden = false;
    el.fallback.innerHTML = U.esc(msg) + ' The same data is on the <a href="#page=countries">Countries</a> page.';
  }

  function loadAtlas() {
    if (!loading) {
      loading = fetch(ATLAS_URL).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (topo) {
        features = ChartGeo.topojson.feature(topo, topo.objects.countries).features
          .filter(function (f) { return !HIDE[f.id]; });
        return features;
      });
    }
    return loading;
  }

  function render(s) {
    document.title = 'World map – Kosovo Imports 2025';
    U.selectButtons(el.mButtons, 'm', s.m);

    var list = Model.getCountryList();
    var byNum = {};
    list.forEach(function (c) {
      var m = CM.get(c.country);
      if (m.num) byNum[m.num] = c;
    });

    if (!window.Chart || !window.ChartGeo) {
      fail('The map needs the Chart.js geo plugin, which could not be loaded (are you offline?).');
      renderMissing(list, {});
      return;
    }

    loadAtlas().then(function () {
      var shown = {};
      features.forEach(function (f) { if (byNum[f.id]) shown[byNum[f.id].country] = true; });
      renderMissing(list, shown);
      drawMap(s.m, byNum);
    }).catch(function (err) {
      fail('The world map shapes could not be downloaded (' + err.message + ').');
      renderMissing(list, {});
    });
  }

  function renderMissing(list, shown) {
    el.missing.innerHTML = list.filter(function (c) { return !shown[c.country]; }).map(function (c) {
      return '<tr><td>' + U.countryLink(c.country) + '</td><td class="num">' + U.fmt2.format(c.value) +
        '</td><td class="num">' + U.fmt2.format(c.tax) + '</td></tr>';
    }).join('') || '<tr><td colspan="3" class="muted">All origins are on the map.</td></tr>';
  }

  function drawMap(metric, byNum) {
    var points = features.map(function (f) {
      var c = byNum[f.id];
      var v = c ? c[metric] : 0;
      return { feature: f, value: v > 0 ? v : NaN, country: c ? c.country : null };
    });
    var label = metric === 'tax' ? 'Tax collected' : 'Import value';
    el.canvas.setAttribute('aria-label', 'World map shaded by ' + label.toLowerCase() +
      ' per origin country. The Countries page lists the same figures.');

    if (chart) {
      chart.data.datasets[0].data = points;
      chart.$metric = metric;
      chart.update();
      return;
    }

    chart = new Chart(el.canvas, {
      type: 'choropleth',
      data: {
        labels: features.map(function (f) { return f.properties.name; }),
        datasets: [{ label: label, outline: features, data: points, borderColor: '#ffffff', borderWidth: 0.5 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        showOutline: true,
        showGraticule: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: U.COLORS.text, padding: 10, displayColors: false,
            callbacks: {
              title: function (items) {
                var d = items[0].raw;
                return d.country ? d.country + (CM.english(d.country) ? ' (' + CM.english(d.country) + ')' : '') : d.feature.properties.name;
              },
              label: function (item) {
                var d = item.raw, m = item.chart.$metric || 'value';
                var t = m === 'tax' ? Model.getGrandTotals().tax : Model.getGrandTotals().value;
                if (!(d.value > 0)) return 'No imports in 2025';
                return (m === 'tax' ? 'Tax: ' : 'Imports: ') + U.fmtEur(d.value) + ' (' + U.fmtPct(d.value / t) + ')';
              }
            }
          }
        },
        scales: {
          projection: { axis: 'x', projection: 'equalEarth' },
          color: {
            axis: 'x',
            type: 'colorLogarithmic',
            missing: '#e9ecf1',
            interpolate: function (t) { return U.rampColor(0.1 + 0.9 * t); },
            legend: { position: 'bottom-left', align: 'right', length: 220, width: 12, margin: 8 },
            ticks: { color: U.COLORS.ink, callback: function (v) { return '€' + U.fmtCompact.format(v); } }
          }
        },
        onClick: function (evt, elements) {
          if (!elements.length) return;
          var d = chart.data.datasets[0].data[elements[0].index];
          if (d && d.country) location.hash = U.countryHref(d.country);
        },
        onHover: function (evt, elements) {
          var d = elements.length ? chart.data.datasets[0].data[elements[0].index] : null;
          evt.native.target.style.cursor = d && d.country ? 'pointer' : 'default';
        }
      }
    });
    chart.$metric = metric;
  }

  App.registerPage('map', {
    nav: 'map',
    match: function (p) { return p.get('page') === 'map'; },
    parse: function (p) { return { m: p.get('m') === 'tax' ? 'tax' : 'value' }; },
    build: function (s, p) { p.set('page', 'map'); if (s.m !== 'value') p.set('m', s.m); },
    init: init,
    render: render
  });
})();
