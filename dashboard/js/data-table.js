/*
 * Reusable table: search, sortable headers, pagination. Exposes window.DataTable.
 * The table holds no navigation state of its own: it reads it via getState()
 * and reports changes via onChange(patch, { resetPage, replace }).
 *
 * new DataTable(rootElement, {
 *   columns: [{ key, label (string or function, re-read on render), cell(item) -> html, num?, text?, sortable? (default true), cls?,
 *               visible?() -> bool (checked on every render) }],
 *   rowKey(item) -> string            // tie-breaker for sorting
 *   search: { placeholder, match(item, qLower) } | null
 *   pageSizes: [25, 50, 100]
 *   noun(count) -> 'HS10 codes'       // used in "Showing 1–25 of N ..."
 *   emptyText: 'No results.'
 *   toolbarExtra: element             // e.g. level tabs, placed first in the toolbar
 *   onRowClick(item)                  // optional; makes rows clickable
 *   getState() -> { q, sort, dir, page, size }   (page may be clamped by render)
 *   onChange(patch, opts)
 * })
 * table.setItems(items, cacheKey); table.render();
 */
(function () {
  'use strict';

  var LOCALE = 'en-US';
  var fmtInt = new Intl.NumberFormat(LOCALE);
  var collator = new Intl.Collator(LOCALE, { sensitivity: 'base', numeric: true });

  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  function DataTable(root, o) {
    var self = this;
    this.o = o;
    this.items = [];
    this.itemsKey = '';
    this.view = { key: null, items: [] };
    this.pageItems = [];
    this.colByKey = {};
    o.columns.forEach(function (c) { self.colByKey[c.key] = c; });

    root.innerHTML =
      '<div class="toolbar"></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr></tr></thead><tbody></tbody></table>' +
      '<p class="empty" hidden></p></div>' +
      '<nav class="pager" aria-label="Pagination"><span class="result-count"></span>' +
      '<div class="pager-controls"><button type="button" class="prev">‹ Prev</button>' +
      '<span class="page-info"></span><button type="button" class="next">Next ›</button></div></nav>';

    var q = function (sel) { return root.querySelector(sel); };
    var el = this.el = {
      toolbar: q('.toolbar'), headRow: q('thead tr'), tbody: q('tbody'), empty: q('.empty'),
      count: q('.result-count'), controls: q('.pager-controls'), pageInfo: q('.page-info'),
      prev: q('.prev'), next: q('.next')
    };
    el.empty.textContent = o.emptyText || 'No results.';

    if (o.toolbarExtra) el.toolbar.appendChild(o.toolbarExtra);

    // search
    if (o.search) {
      el.search = document.createElement('input');
      el.search.type = 'search';
      el.search.className = 'search';
      el.search.placeholder = o.search.placeholder;
      el.search.setAttribute('aria-label', o.search.placeholder);
      el.search.autocomplete = 'off';
      el.toolbar.appendChild(el.search);
      el.search.addEventListener('input', debounce(function () {
        if (el.search.value !== o.getState().q) o.onChange({ q: el.search.value }, { resetPage: true, replace: true });
      }, 200));
    }

    // page size
    var label = document.createElement('label');
    label.className = 'page-size';
    label.textContent = 'Rows ';
    el.pageSize = document.createElement('select');
    (o.pageSizes || [25, 50, 100]).forEach(function (n) {
      var opt = document.createElement('option');
      opt.value = opt.textContent = String(n);
      el.pageSize.appendChild(opt);
    });
    label.appendChild(el.pageSize);
    el.toolbar.appendChild(label);
    el.pageSize.addEventListener('change', function () {
      o.onChange({ size: Number(el.pageSize.value) }, { resetPage: true });
    });

    // headers
    el.headers = [];
    o.columns.forEach(function (c) {
      var th = document.createElement('th');
      c._th = th;
      th.className = (c.cls || '') + (c.num ? ' num' : '');
      if (c.sortable === false) {
        th.textContent = typeof c.label === 'function' ? '' : c.label;
        c._labelEl = th;
      } else {
        th.dataset.sort = c.key;
        var b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = '<span></span><span class="arrow"></span>';
        b.firstChild.textContent = typeof c.label === 'function' ? '' : c.label;
        c._labelEl = b.firstChild;
        b.addEventListener('click', function () {
          var st = o.getState();
          var dir = c.key === st.sort
            ? (st.dir === 'asc' ? 'desc' : 'asc')
            : (c.text ? 'asc' : 'desc');
          o.onChange({ sort: c.key, dir: dir }, { resetPage: true });
        });
        th.appendChild(b);
        el.headers.push(th);
      }
      el.headRow.appendChild(th);
    });

    // rows
    if (o.onRowClick) {
      el.tbody.addEventListener('click', function (e) {
        if (e.target.closest('a')) return; // links navigate on their own
        var tr = e.target.closest('tr[data-i]');
        if (tr) o.onRowClick(self.pageItems[Number(tr.dataset.i)]);
      });
    }

    // pager
    el.prev.addEventListener('click', function () {
      var st = o.getState();
      if (st.page > 1) o.onChange({ page: st.page - 1 }, {});
    });
    el.next.addEventListener('click', function () {
      o.onChange({ page: o.getState().page + 1 }, {});
    });
  }

  DataTable.prototype.setItems = function (items, key) {
    if (key !== this.itemsKey || items !== this.items) {
      this.items = items;
      this.itemsKey = key;
      this.view.key = null;
    }
  };

  DataTable.prototype.comparator = function (key, dir) {
    var sign = dir === 'asc' ? 1 : -1;
    var rowKey = this.o.rowKey;
    var col = this.colByKey[key];
    if (col && col.text) {
      return function (a, b) {
        var av = a[key] || '', bv = b[key] || '';
        if (!av !== !bv) return av ? -1 : 1; // empty text last
        return sign * collator.compare(av, bv) || collator.compare(rowKey(a), rowKey(b));
      };
    }
    return function (a, b) {
      var av = a[key], bv = b[key];
      var an = av == null, bn = bv == null;
      if (an || bn) return an === bn ? collator.compare(rowKey(a), rowKey(b)) : (an ? 1 : -1); // nulls last
      return sign * (av - bv) || collator.compare(rowKey(a), rowKey(b));
    };
  };

  DataTable.prototype.getView = function (st) {
    var key = [this.itemsKey, st.q, st.sort, st.dir].join('|');
    if (this.view.key === key) return this.view.items;
    var items = this.items;
    var q = (st.q || '').trim().toLowerCase();
    var search = this.o.search;
    items = q && search ? items.filter(function (it) { return search.match(it, q); }) : items.slice();
    items.sort(this.comparator(st.sort, st.dir));
    this.view = { key: key, items: items };
    return items;
  };

  DataTable.prototype.render = function () {
    var o = this.o, el = this.el, st = o.getState();
    var items = this.getView(st);
    var total = items.length;
    var pages = Math.max(1, Math.ceil(total / st.size));
    if (st.page > pages) st.page = pages;
    var start = (st.page - 1) * st.size;
    var pageItems = this.pageItems = items.slice(start, start + st.size);

    // columns may be hidden per render via column.visible()
    o.columns.forEach(function (c) {
      c._th.hidden = !!c.visible && !c.visible();
      if (typeof c.label === 'function') c._labelEl.textContent = c.label();
    });
    var cols = o.columns.filter(function (c) { return !c.visible || c.visible(); });
    var html = '', trOpen = o.onRowClick ? '<tr class="clickable" data-i="' : '<tr data-i="';
    for (var i = 0; i < pageItems.length; i++) {
      html += trOpen + i + '">';
      for (var c = 0; c < cols.length; c++) {
        var cls = (cols[c].cls || '') + (cols[c].num ? ' num' : '');
        html += '<td class="' + cls + '">' + cols[c].cell(pageItems[i]) + '</td>';
      }
      html += '</tr>';
    }
    el.tbody.innerHTML = html;
    el.empty.hidden = total > 0;

    el.headers.forEach(function (th) {
      var active = th.dataset.sort === st.sort;
      if (active) th.setAttribute('aria-sort', st.dir === 'asc' ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
      th.querySelector('.arrow').textContent = active ? (st.dir === 'asc' ? '▲' : '▼') : '';
    });

    if (el.search && document.activeElement !== el.search) el.search.value = st.q || '';
    el.pageSize.value = String(st.size);

    el.count.textContent = total === 0 ? 'No results'
      : 'Showing ' + fmtInt.format(start + 1) + '–' + fmtInt.format(start + pageItems.length) +
        ' of ' + fmtInt.format(total) + ' ' + o.noun(total);
    el.controls.hidden = pages <= 1;
    el.pageInfo.textContent = 'Page ' + fmtInt.format(st.page) + ' of ' + fmtInt.format(pages);
    el.prev.disabled = st.page <= 1;
    el.next.disabled = st.page >= pages;
  };

  window.DataTable = DataTable;
})();
