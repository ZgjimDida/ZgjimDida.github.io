/*
 * Data model for the Kosovo 2025 import dashboard.
 * Plain browser JS, no build step. Exposes window.Model.
 *
 * Usage:
 *   Model.init(window.data);      // one pass over all rows
 *   Model.getCodes(2);            // HS2 nodes, sorted by value desc
 *   Model.getMonthly('01');       // 12 entries, zero-filled
 *   Model.getCountries('0102');   // per-country totals, sorted by value desc
 *   Model.getChildren('01');      // HS4 nodes under HS2 '01'
 *   Model.getRows('010221');      // raw rows for a code
 *   Model.getCountryList();       // origin countries with totals, taxes, # HS10 products
 *   Model.getCountryProducts('GJERMANIA', 4); // what is imported from a country, per level
 *   Model.getGrandTotals(); Model.getMonthlyTotals();
 *
 * Every total carries value, weight, units (null if none), count (rows) and the taxes
 * dt (customs duty), at (excise), tvsh (VAT) and tax (= dt + at + tvsh).
 *
 * The level of a code is its length: 2, 4, 6 or 10.
 */
(function () {
  'use strict';

  var LEVELS = [2, 4, 6, 10];
  var NEXT_LEVEL = { 2: 4, 4: 6, 6: 10 };

  // level -> Map(code -> node)
  var byLevel = null;
  var allRows = null;
  var descriptions = {};

  function newNode(code, level) {
    return {
      code: code,
      level: level,
      value: 0,
      weight: 0,
      units: 0,
      hasUnits: false,          // true if at least one row had a non-null units
      count: 0,                 // number of rows
      dt: 0, at: 0, tvsh: 0,    // customs duty, excise, VAT
      // monthly totals, index 0 = January
      mValue: new Float64Array(12),
      mWeight: new Float64Array(12),
      mUnits: new Float64Array(12),
      mTax: new Float64Array(12),
      countries: new Map(),     // country -> { value, weight, units, hasUnits, count, dt, at, tvsh }
      children: level === 10 ? null : new Set(),
      rowIdx: level === 10 ? [] : null // only HS10 nodes keep row indices
    };
  }

  function newAggregate() {
    return { value: 0, weight: 0, units: 0, hasUnits: false, count: 0, dt: 0, at: 0, tvsh: 0 };
  }

  function addAgg(a, v, w, u, hasU, dt, at, tvsh) {
    a.value += v;
    a.weight += w;
    a.count++;
    a.dt += dt; a.at += at; a.tvsh += tvsh;
    if (hasU) { a.units += u; a.hasUnits = true; }
  }

  function addProduct(map, code, v, w, u, hasU, dt, at, tvsh) {
    var a = map.get(code);
    if (!a) { a = newAggregate(); a.code = code; map.set(code, a); }
    addAgg(a, v, w, u, hasU, dt, at, tvsh);
  }

  function newCountry(name) {
    var c = newAggregate();
    c.country = name;
    c.mValue = new Float64Array(12);
    c.mWeight = new Float64Array(12);
    c.mUnits = new Float64Array(12);
    c.mTax = new Float64Array(12);
    c.products = { 2: new Map(), 4: new Map(), 6: new Map(), 10: new Map() }; // code -> aggregate
    return c;
  }

  // country -> country aggregate (see newCountry)
  var byCountry = null;

  function init(rows) {
    var t0 = performance.now();
    allRows = rows;
    byCountry = new Map();
    byLevel = {};
    for (var l = 0; l < LEVELS.length; l++) byLevel[LEVELS[l]] = new Map();

    var m2 = byLevel[2], m4 = byLevel[4], m6 = byLevel[6], m10 = byLevel[10];
    var path = new Array(4);

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var mi = r.month - 1;
      var v = r.value || 0;
      var w = r.weight || 0;
      var u = r.units;
      var hasU = u !== null && u !== undefined;
      var country = r.country;
      var dt = r.dt || 0, at = r.at || 0, tvsh = r.tvsh || 0, tax = dt + at + tvsh;
      var okMonth = mi >= 0 && mi < 12;

      // ---- country index ----
      var ct = byCountry.get(country);
      if (!ct) { ct = newCountry(country); byCountry.set(country, ct); }
      addAgg(ct, v, w, u, hasU, dt, at, tvsh);
      if (okMonth) {
        ct.mValue[mi] += v; ct.mWeight[mi] += w; ct.mTax[mi] += tax;
        if (hasU) ct.mUnits[mi] += u;
      }
      addProduct(ct.products[2], r.hs2, v, w, u, hasU, dt, at, tvsh);
      addProduct(ct.products[4], r.hs4, v, w, u, hasU, dt, at, tvsh);
      addProduct(ct.products[6], r.hs6, v, w, u, hasU, dt, at, tvsh);
      addProduct(ct.products[10], r.hs10, v, w, u, hasU, dt, at, tvsh);

      var n2 = m2.get(r.hs2);   if (!n2)  { n2  = newNode(r.hs2, 2);   m2.set(r.hs2, n2); }
      var n4 = m4.get(r.hs4);   if (!n4)  { n4  = newNode(r.hs4, 4);   m4.set(r.hs4, n4); }
      var n6 = m6.get(r.hs6);   if (!n6)  { n6  = newNode(r.hs6, 6);   m6.set(r.hs6, n6); }
      var n10 = m10.get(r.hs10); if (!n10) { n10 = newNode(r.hs10, 10); m10.set(r.hs10, n10); }

      n2.children.add(r.hs4);
      n4.children.add(r.hs6);
      n6.children.add(r.hs10);
      n10.rowIdx.push(i);

      path[0] = n2; path[1] = n4; path[2] = n6; path[3] = n10;
      for (var p = 0; p < 4; p++) {
        var n = path[p];
        addAgg(n, v, w, u, hasU, dt, at, tvsh);
        if (okMonth) {
          n.mValue[mi] += v;
          n.mWeight[mi] += w;
          n.mTax[mi] += tax;
          if (hasU) n.mUnits[mi] += u;
        }
        var c = n.countries.get(country);
        if (!c) {
          c = newAggregate();
          c.country = country;
          n.countries.set(country, c);
        }
        addAgg(c, v, w, u, hasU, dt, at, tvsh);
      }
    }

    Model.buildMs = performance.now() - t0;
    return Model;
  }

  function ensureReady() {
    if (!byLevel) throw new Error('Model not initialised: call Model.init(rows) first');
  }

  function getNode(code) {
    ensureReady();
    code = String(code);
    var m = byLevel[code.length];
    return m ? m.get(code) || null : null;
  }

  function summary(n) {
    return {
      code: n.code,
      level: n.level,
      description: getDescription(n.code),
      value: n.value,
      weight: n.weight,
      units: n.hasUnits ? n.units : null,
      hasUnits: n.hasUnits,
      count: n.count,
      dt: n.dt, at: n.at, tvsh: n.tvsh,
      tax: n.dt + n.at + n.tvsh
    };
  }

  function byValueDesc(a, b) { return b.value - a.value; }

  // All codes at a level, as summaries sorted by value desc.
  function getCodes(level) {
    ensureReady();
    var m = byLevel[level];
    if (!m) return [];
    var out = [];
    m.forEach(function (n) { out.push(summary(n)); });
    return out.sort(byValueDesc);
  }

  // Totals for one code, or null if unknown.
  function getTotals(code) {
    var n = getNode(code);
    return n ? summary(n) : null;
  }

  // 12 entries (months 1..12), zero-filled.
  function getMonthly(code) {
    var n = getNode(code);
    var out = [];
    for (var i = 0; i < 12; i++) {
      out.push({
        month: i + 1,
        value: n ? n.mValue[i] : 0,
        weight: n ? n.mWeight[i] : 0,
        units: n && n.hasUnits ? n.mUnits[i] : null,
        tax: n ? n.mTax[i] : 0
      });
    }
    return out;
  }

  // Per-country totals, sorted by value desc.
  function getCountries(code) {
    var n = getNode(code);
    if (!n) return [];
    var out = [];
    n.countries.forEach(function (c) {
      out.push({
        country: c.country,
        value: c.value,
        weight: c.weight,
        units: c.hasUnits ? c.units : null,
        hasUnits: c.hasUnits,
        count: c.count,
        dt: c.dt, at: c.at, tvsh: c.tvsh,
        tax: c.dt + c.at + c.tvsh
      });
    });
    return out.sort(byValueDesc);
  }

  // ---- countries (origin) ----
  function countrySummary(c) {
    return {
      country: c.country,
      value: c.value,
      weight: c.weight,
      units: c.hasUnits ? c.units : null,
      hasUnits: c.hasUnits,
      count: c.count,
      dt: c.dt, at: c.at, tvsh: c.tvsh,
      tax: c.dt + c.at + c.tvsh,
      products: c.products[10].size // number of distinct HS10 codes
    };
  }

  // All origin countries, sorted by value desc.
  function getCountryList() {
    ensureReady();
    var out = [];
    byCountry.forEach(function (c) { out.push(countrySummary(c)); });
    return out.sort(byValueDesc);
  }

  // Totals for one country, or null if unknown.
  function getCountryTotals(name) {
    ensureReady();
    var c = byCountry.get(name);
    return c ? countrySummary(c) : null;
  }

  // 12 entries (months 1..12) for one country, zero-filled.
  function getCountryMonthly(name) {
    ensureReady();
    var c = byCountry.get(name);
    var out = [];
    for (var i = 0; i < 12; i++) {
      out.push({
        month: i + 1,
        value: c ? c.mValue[i] : 0,
        weight: c ? c.mWeight[i] : 0,
        units: c && c.hasUnits ? c.mUnits[i] : null,
        tax: c ? c.mTax[i] : 0
      });
    }
    return out;
  }

  // Products imported from one country at an HS level (2/4/6/10), sorted by value desc.
  function getCountryProducts(name, level) {
    ensureReady();
    var c = byCountry.get(name);
    if (!c || !c.products[level]) return [];
    var out = [];
    c.products[level].forEach(function (p) {
      out.push({
        code: p.code,
        level: level,
        description: getDescription(p.code),
        value: p.value,
        weight: p.weight,
        units: p.hasUnits ? p.units : null,
        hasUnits: p.hasUnits,
        count: p.count,
        dt: p.dt, at: p.at, tvsh: p.tvsh,
        tax: p.dt + p.at + p.tvsh
      });
    });
    return out.sort(byValueDesc);
  }

  // Set of product codes imported from one country at a level (for overlap checks).
  function getCountryProductCodes(name, level) {
    ensureReady();
    var c = byCountry.get(name);
    return c && c.products[level] ? new Set(c.products[level].keys()) : new Set();
  }

  // Grand totals over all rows.
  function getGrandTotals() {
    ensureReady();
    var t = { value: 0, weight: 0, count: 0, dt: 0, at: 0, tvsh: 0 };
    byLevel[2].forEach(function (n) {
      t.value += n.value; t.weight += n.weight; t.count += n.count;
      t.dt += n.dt; t.at += n.at; t.tvsh += n.tvsh;
    });
    t.tax = t.dt + t.at + t.tvsh;
    t.hs10Count = byLevel[10].size;
    t.countryCount = byCountry.size;
    return t;
  }

  // 12 entries (months 1..12) over all rows.
  function getMonthlyTotals() {
    ensureReady();
    var out = [];
    for (var i = 0; i < 12; i++) out.push({ month: i + 1, value: 0, weight: 0, tax: 0 });
    byLevel[2].forEach(function (n) {
      for (var i = 0; i < 12; i++) {
        out[i].value += n.mValue[i]; out[i].weight += n.mWeight[i]; out[i].tax += n.mTax[i];
      }
    });
    return out;
  }

  // Child codes at the next level with their totals, sorted by value desc.
  function getChildren(code) {
    var n = getNode(code);
    if (!n || !n.children) return [];
    var childMap = byLevel[NEXT_LEVEL[n.level]];
    var out = [];
    n.children.forEach(function (cc) { out.push(summary(childMap.get(cc))); });
    return out.sort(byValueDesc);
  }

  // Parent code, or null for HS2.
  function getParent(code) {
    code = String(code);
    var idx = LEVELS.indexOf(code.length);
    return idx > 0 ? code.slice(0, LEVELS[idx - 1]) : null;
  }

  // Raw rows for a code (collected from its HS10 descendants).
  function getRows(code) {
    var n = getNode(code);
    if (!n) return [];
    var out = [];
    (function collect(node) {
      if (node.level === 10) {
        for (var i = 0; i < node.rowIdx.length; i++) out.push(allRows[node.rowIdx[i]]);
        return;
      }
      var childMap = byLevel[NEXT_LEVEL[node.level]];
      node.children.forEach(function (cc) { collect(childMap.get(cc)); });
    })(n);
    return out;
  }

  // ---- descriptions ----
  function getDescription(code) {
    var d = descriptions[code];
    return d == null ? '' : d;
  }

  // Merge a { code: text } object (or Map) into the descriptions map.
  function setDescriptions(obj) {
    if (obj instanceof Map) obj.forEach(function (v, k) { descriptions[k] = v; });
    else for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) descriptions[k] = obj[k];
  }

  var Model = {
    LEVELS: LEVELS,
    descriptions: descriptions,
    buildMs: 0,
    init: init,
    isReady: function () { return !!byLevel; },
    getCodes: getCodes,
    getTotals: getTotals,
    getMonthly: getMonthly,
    getCountries: getCountries,
    getChildren: getChildren,
    getParent: getParent,
    getRows: getRows,
    getDescription: getDescription,
    setDescriptions: setDescriptions,
    getCountryList: getCountryList,
    getCountryTotals: getCountryTotals,
    getCountryMonthly: getCountryMonthly,
    getCountryProducts: getCountryProducts,
    getCountryProductCodes: getCountryProductCodes,
    getGrandTotals: getGrandTotals,
    getMonthlyTotals: getMonthlyTotals
  };

  window.Model = Model;
})();
