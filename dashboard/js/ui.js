/*
 * Shared UI helpers for all pages: number formats, links, tiles, share bars, charts.
 * Exposes window.UI. No dependencies except (optionally) Chart.js.
 */
(function () {
  'use strict';

  var LOCALE = 'en-US'; // change to e.g. 'de-DE' for 1.234,56 (also in data-table.js)

  var fmt2 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var fmtQty = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
  var fmtInt = new Intl.NumberFormat(LOCALE);
  var fmtCompact = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 });
  var fmtSig = new Intl.NumberFormat(LOCALE, { maximumSignificantDigits: 3 });
  var fmtPct1 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'];

  // Colours. Single-series charts use the page accent; multi-series charts use the
  // validated categorical order (slots 1-5); magnitude uses one blue ramp.
  var COLORS = {
    accent: '#1f5fbf',
    accentHover: '#174a96',
    grid: '#eceef2',
    ink: '#6b7380',
    text: '#1d2430',
    series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'],
    ramp: ['#cce3fd', '#b6d5f8', '#9dc8f7', '#84b9f3', '#6aabf1', '#519ced', '#338ced',
           '#257de0', '#2370cd', '#1b64be', '#1757ac', '#0f4a96', '#0e3d7e']
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function $(id) { return document.getElementById(id); }
  function plural(n, one, many) { return n === 1 ? one : many; }

  function codeHref(code) { return '#code=' + encodeURIComponent(code); }
  function countryHref(name) { return '#country=' + encodeURIComponent(name); }

  function fmtUnits(u) { return u == null ? '<span class="muted">–</span>' : fmtQty.format(u); }
  function fmtEur(v) { return '€' + fmt2.format(v); }
  function fmtEurShort(v) { return '€' + fmtCompact.format(v); }
  function fmtPct(ratio) { return fmt2.format(ratio * 100) + '%'; }

  // €/kg and €/unit: 2 decimals, more for small prices (e.g. 0.0042)
  function fmtPrice(v) {
    if (v == null) return '–';
    var abs = Math.abs(v);
    return new Intl.NumberFormat(LOCALE, {
      minimumFractionDigits: 2,
      maximumFractionDigits: abs > 0 && abs < 1 ? 4 : 2
    }).format(v);
  }

  // Adds share (of total), bar (relative to the largest item) and lowercase search fields.
  function decorate(items, total) {
    var max = 0;
    for (var i = 0; i < items.length; i++) if (items[i].value > max) max = items[i].value;
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      it.share = total ? it.value / total : 0;
      it.bar = max ? Math.max(0, it.value / max) : 0;
      if (it.code != null) it.descLower = (it.description || '').toLowerCase();
      if (it.country != null) {
        it.countryLower = it.country.toLowerCase();
        if (window.CountryMeta) it.countryLower += ' ' + CountryMeta.english(it.country).toLowerCase();
      }
    }
    return items;
  }

  function shareCell(it) {
    return '<span class="share">' + fmt2.format(it.share * 100) + '%' +
      '<span class="share-bar" aria-hidden="true"><span style="width:' + (it.bar * 100).toFixed(2) + '%"></span></span></span>';
  }

  function tile(label, value, sub) {
    return '<div class="tile"><div class="tile-label">' + esc(label) + '</div><div class="tile-value">' + esc(value) + '</div>' +
      (sub ? '<div class="tile-sub">' + esc(sub) + '</div>' : '') + '</div>';
  }

  // Country name as a link to its profile, with the English name in small text.
  function countryLink(name) {
    var en = window.CountryMeta ? CountryMeta.english(name) : '';
    return '<a class="code-link" href="' + countryHref(name) + '">' + esc(name) + '</a>' +
      (en && en.toUpperCase() !== name ? ' <span class="en-name">' + esc(en) + '</span>' : '');
  }

  function codeLink(code) {
    return '<a class="code-link" href="' + codeHref(code) + '">' + esc(code) + '</a>';
  }

  // Sets aria-selected on segmented buttons whose data-<attr> equals value.
  function selectButtons(buttons, attr, value) {
    buttons.forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset[attr] === String(value))); });
  }

  function segmentedHtml(attr, options, label) {
    return '<div class="segmented small" role="tablist" aria-label="' + esc(label) + '">' +
      options.map(function (o) {
        return '<button type="button" role="tab" data-' + attr + '="' + esc(o.id) + '">' + esc(o.label) + '</button>';
      }).join('') + '</div>';
  }

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  // ---------- charts ----------
  function tickFormat(kind) {
    return function (v) {
      if (kind === 'eur') return '€' + (Math.abs(v) < 1000 ? fmtSig.format(v) : fmtCompact.format(v));
      return Math.abs(v) < 1000 ? fmtSig.format(v) : fmtCompact.format(v);
    };
  }

  function valueFormat(kind) {
    if (kind === 'eur') return function (v) { return '€' + fmt2.format(v); };
    if (kind === 'kg') return function (v) { return fmt2.format(v) + ' kg'; };
    if (kind === 'units') return function (v) { return fmtQty.format(v) + ' units'; };
    return function (v) { return fmtQty.format(v); };
  }

  function baseOptions() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: COLORS.text, padding: 10, displayColors: false }
      },
      scales: {
        x: { grid: { display: false }, border: { color: COLORS.grid }, ticks: { color: COLORS.ink } },
        y: { beginAtZero: true, grid: { color: COLORS.grid }, border: { display: false },
             ticks: { color: COLORS.ink, maxTicksLimit: 6 } }
      }
    };
  }

  /*
   * Monthly single-series bar chart. Returns { update(values, kind), chart } or null without Chart.js.
   * kind: 'eur' | 'kg' | 'units' (formats ticks and tooltip).
   */
  function monthlyBarChart(canvas) {
    if (!window.Chart) return null;
    var kind = 'eur';
    var opts = baseOptions();
    opts.plugins.tooltip.callbacks = {
      title: function (items) { return MONTHS_LONG[items[0].dataIndex]; },
      label: function (ctx) { return valueFormat(kind)(ctx.parsed.y); }
    };
    opts.scales.y.ticks.callback = function (v) { return tickFormat(kind)(v); };
    var chart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: MONTHS,
        datasets: [{
          data: [], backgroundColor: COLORS.accent, hoverBackgroundColor: COLORS.accentHover,
          borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom',
          categoryPercentage: 0.7, barPercentage: 0.9, maxBarThickness: 40
        }]
      },
      options: opts
    });
    return {
      chart: chart,
      update: function (values, k) { kind = k || 'eur'; chart.data.datasets[0].data = values; chart.update(); }
    };
  }

  /*
   * Monthly multi-series line chart with a legend. series: [{ label, data[12] }] (max 5).
   */
  function monthlyLineChart(canvas) {
    if (!window.Chart) return null;
    var kind = 'eur';
    var opts = baseOptions();
    opts.plugins.legend = {
      display: true, position: 'top', align: 'start',
      labels: { color: COLORS.text, usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 16 }
    };
    opts.plugins.tooltip.displayColors = true;
    opts.plugins.tooltip.usePointStyle = true;
    opts.plugins.tooltip.callbacks = {
      title: function (items) { return MONTHS_LONG[items[0].dataIndex]; },
      label: function (ctx) { return ' ' + ctx.dataset.label + ': ' + valueFormat(kind)(ctx.parsed.y); }
    };
    opts.scales.y.ticks.callback = function (v) { return tickFormat(kind)(v); };
    var chart = new Chart(canvas, { type: 'line', data: { labels: MONTHS, datasets: [] }, options: opts });
    return {
      chart: chart,
      update: function (series, k) {
        kind = k || 'eur';
        chart.data.datasets = series.map(function (s, i) {
          var c = COLORS.series[i % COLORS.series.length];
          return {
            label: s.label, data: s.data, borderColor: c, backgroundColor: c,
            borderWidth: 2, pointRadius: 4, pointHoverRadius: 6,
            pointBorderColor: '#fff', pointBorderWidth: 2, tension: 0
          };
        });
        chart.update();
      }
    };
  }

  // Colour from the blue ramp for t in [0, 1] (0 = lightest).
  function rampColor(t) {
    var r = COLORS.ramp;
    var i = Math.max(0, Math.min(r.length - 1, Math.round(t * (r.length - 1))));
    return r[i];
  }
  // Text colour that stays readable on a ramp step.
  function rampInk(t) { return t > 0.45 ? '#ffffff' : '#0b0b0b'; }

  window.UI = {
    LOCALE: LOCALE, MONTHS: MONTHS, MONTHS_LONG: MONTHS_LONG, COLORS: COLORS,
    fmt2: fmt2, fmtQty: fmtQty, fmtInt: fmtInt, fmtCompact: fmtCompact, fmtSig: fmtSig, fmtPct1: fmtPct1,
    esc: esc, $: $, plural: plural, codeHref: codeHref, countryHref: countryHref,
    fmtUnits: fmtUnits, fmtEur: fmtEur, fmtEurShort: fmtEurShort, fmtPct: fmtPct, fmtPrice: fmtPrice,
    decorate: decorate, shareCell: shareCell, tile: tile, countryLink: countryLink, codeLink: codeLink,
    selectButtons: selectButtons, segmentedHtml: segmentedHtml, debounce: debounce,
    monthlyBarChart: monthlyBarChart, monthlyLineChart: monthlyLineChart,
    tickFormat: tickFormat, valueFormat: valueFormat, baseOptions: baseOptions,
    rampColor: rampColor, rampInk: rampInk
  };
})();
