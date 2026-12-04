/* agy-genui renderer — 组件渲染引擎
 * 本文件会被内联进生成的 widget HTML，在 <agent-embed> 沙箱中运行。
 * 只输出白名单组件，不使用 eval，不加载外部脚本。
 */
(function () {
  'use strict';

  /* ---------- 工具 ---------- */
  var ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC_MAP[c]; }); }
  function fmtNum(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return String(n);
  }
  function tpl(str, data) {
    return String(str == null ? '' : str).replace(/\{\{([\w.]+)\}\}/g, function (_, key) {
      var parts = key.split('.'), cur = data;
      for (var i = 0; i < parts.length; i++) { cur = cur == null ? undefined : cur[parts[i]]; }
      return cur == null ? '' : String(cur);
    });
  }
  function postAction(action) {
    if (!action) return;
    try { window.parent && window.parent.postMessage({ source: 'agy-genui', type: 'action', action: action }, '*'); } catch (e) {}
  }
  function sparkline(data, color) {
    if (!data || !data.length) return '';
    var max = Math.max.apply(null, data), min = Math.min.apply(null, data);
    var range = (max - min) || 1;
    var pts = data.map(function (v, i) {
      var x = (i / ((data.length - 1) || 1)) * 100;
      var y = 24 - ((v - min) / range) * 20 - 2;
      return x.toFixed(1) + ',' + y.toFixed(1);
    }).join(' ');
    return '<svg class="spark" viewBox="0 0 100 24" preserveAspectRatio="none">' +
      '<polyline fill="none" stroke="' + (color || 'var(--agy-primary)') + '" stroke-width="2" points="' + pts + '"/></svg>';
  }

  /* ---------- 组件渲染器（白名单） ---------- */
  var R = {};

  R.stat = function (s) {
    var delta = '';
    if (s.delta != null) {
      var cls = s.deltaType === 'decrease' ? 'delta-neg' : (s.deltaType === 'increase' ? 'delta-pos' : '');
      delta = '<span class="delta ' + cls + '">' + esc(s.delta) + '</span>';
    }
    return '<div class="stat">' +
      (s.eyebrow ? '<div class="eyebrow">' + esc(s.eyebrow) + '</div>' : '') +
      '<div class="stat-value">' + esc(s.value) + ' ' + delta + '</div>' +
      (s.label ? '<div class="stat-label">' + esc(s.label) + '</div>' : '') +
      (s.sparkline ? sparkline(s.sparkline) : '') +
      '</div>';
  };

  /* ---------- 高级表格辅助（formatCell / filterRows / sortRows / renderToolbar / renderPager） ---------- */
  var T_ICONS = {
    search: '<svg class="agy-t-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.25" cy="7.25" r="4.75"/><path d="M10.75 10.75L14 14"/></svg>',
    clear: '<svg class="agy-t-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>',
    filter: '<svg class="agy-t-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3.5h12L9.5 8.8v3.7l-3 1V8.8L2 3.5z"/></svg>',
    cols: '<svg class="agy-t-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M6 2.5v11M10 2.5v11"/></svg>',
    density: '<svg class="agy-t-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2.5 4h11M2.5 8h11M2.5 12h11"/></svg>',
    download: '<svg class="agy-t-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v7.5M5 7.5L8 10.5l3-3M2.5 12.5h11"/></svg>',
    more: '<svg class="agy-t-ico" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3.5" cy="8" r="1.2"/><circle cx="8" cy="8" r="1.2"/><circle cx="12.5" cy="8" r="1.2"/></svg>',
    ext: '<svg class="agy-t-ico agy-t-ico-xs" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3.5H3.5v9h9v-3M9.5 3.5h3v3M7 9l5.5-5.5"/></svg>',
    check: '<svg class="agy-t-ico agy-t-ico-xs" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5"/></svg>',
    cross: '<svg class="agy-t-ico agy-t-ico-xs" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>',
    chevRight: '<svg class="agy-t-ico agy-t-ico-xs" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg>',
    empty: '<svg class="agy-t-empty-svg" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="10" width="34" height="28" rx="4"/><path d="M7 18h34M16 26h16M20 31h8"/></svg>',
    alert: '<svg class="agy-t-empty-svg" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="24" r="17"/><path d="M24 16v10M24 31.5v.5"/></svg>',
    sortChev: '<span class="agy-t-sort-ico" aria-hidden="true">' +
      '<svg class="agy-t-chev-up" viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 4.5L5 1.5l3.5 3"/></svg>' +
      '<svg class="agy-t-chev-dn" viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 1.5L5 4.5l3.5-3"/></svg>' +
      '</span>',
    arrowUp: '<svg class="agy-t-ico agy-t-ico-xs" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5v-7M3 5.5L6 2.5l3 3"/></svg>',
    arrowDn: '<svg class="agy-t-ico agy-t-ico-xs" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2.5v7M3 6.5L6 9.5l3-3"/></svg>',
    eye: '<svg class="agy-t-ico agy-t-ico-xs" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/></svg>',
    copy: '<svg class="agy-t-ico agy-t-ico-xs" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 00-1-1h-6a1 1 0 00-1 1v6a1 1 0 001 1h2"/></svg>',
    trash: '<svg class="agy-t-ico agy-t-ico-xs" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5h11M6 4.5V3a1 1 0 011-1h2a1 1 0 011 1v1.5M4.5 4.5l.7 8.5a1 1 0 001 .9h3.6a1 1 0 001-.9l.7-8.5"/></svg>',
    play: '<svg class="agy-t-ico agy-t-ico-xs" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4.5 3.2l8.2 4.8-8.2 4.8V3.2z"/></svg>'
  };

  var T_FMT_CACHE = {};
  var T_DATE_FMT_CACHE = {};
  function getNumFormatter(opts) {
    var k = JSON.stringify(opts || {});
    if (!T_FMT_CACHE[k]) {
      try { T_FMT_CACHE[k] = new Intl.NumberFormat('zh-CN', opts || {}); }
      catch (e) { T_FMT_CACHE[k] = new Intl.NumberFormat('zh-CN'); }
    }
    return T_FMT_CACHE[k];
  }
  function getDateFormatter(opts) {
    var k = JSON.stringify(opts || {});
    if (!T_DATE_FMT_CACHE[k]) {
      try { T_DATE_FMT_CACHE[k] = new Intl.DateTimeFormat('zh-CN', opts || {}); }
      catch (e) { T_DATE_FMT_CACHE[k] = new Intl.DateTimeFormat('zh-CN'); }
    }
    return T_DATE_FMT_CACHE[k];
  }

  function parseNumberFormatString(fmt) {
    if (!fmt || typeof fmt !== 'string') return {};
    var opts = {};
    var mDec = fmt.match(/\.([0#]+)/);
    if (mDec) {
      var zeros = (mDec[1].match(/0/g) || []).length;
      opts.minimumFractionDigits = zeros;
      opts.maximumFractionDigits = mDec[1].length;
    } else if (/^[$€£¥+\-]?0(,0)?$/.test(fmt.trim())) {
      opts.maximumFractionDigits = 0;
    }
    if (fmt.indexOf('+') === 0) opts.signDisplay = 'exceptZero';
    return opts;
  }

  function inferCurrency(col) {
    if (col.currency) return String(col.currency).toUpperCase();
    if (typeof col.format === 'string') {
      var f = col.format.trim();
      if (f.indexOf('$') === 0) return 'USD';
      if (f.indexOf('€') === 0) return 'EUR';
      if (f.indexOf('£') === 0) return 'GBP';
      if (f.indexOf('¥') === 0) return 'CNY';
    }
    return 'CNY';
  }

  function formatNumberValue(v, col) {
    if (v == null || v === '') return '—';
    var n = typeof v === 'number' ? v : Number(v);
    if (!isFinite(n)) return String(v);
    var opts = { useGrouping: true };
    if (col && col.format && typeof col.format === 'object') {
      opts = Object.assign(opts, col.format);
    } else if (col && typeof col.format === 'string') {
      opts = Object.assign(opts, parseNumberFormatString(col.format));
    }
    return getNumFormatter(opts).format(n);
  }

  function formatCurrencyValue(v, col) {
    if (v == null || v === '') return '—';
    var n = typeof v === 'number' ? v : Number(v);
    if (!isFinite(n)) return String(v);
    var currency = inferCurrency(col || {});
    var opts = { style: 'currency', currency: currency, currencyDisplay: 'narrowSymbol' };
    if (col && col.format && typeof col.format === 'object') {
      opts = Object.assign(opts, col.format);
    } else if (col && typeof col.format === 'string') {
      opts = Object.assign(opts, parseNumberFormatString(col.format));
    }
    return getNumFormatter(opts).format(n);
  }

  function formatPercentValue(v, col) {
    if (v == null || v === '') return '—';
    var n = typeof v === 'number' ? v : Number(v);
    if (!isFinite(n)) return String(v);
    var pct = (col && col.scale === 100) ? n : ((col && col.scale === 1) ? n * 100 : (Math.abs(n) <= 1 && n !== 0 ? n * 100 : n));
    var opts = { maximumFractionDigits: 1, minimumFractionDigits: (Math.abs(pct % 1) > 1e-9 ? 1 : 0) };
    if (col && col.format && typeof col.format === 'object') {
      if (col.format.style === 'percent') return getNumFormatter(col.format).format(Math.abs(n) > 1 ? n / 100 : n);
      opts = Object.assign(opts, col.format);
    } else if (col && typeof col.format === 'string') {
      opts = Object.assign(opts, parseNumberFormatString(col.format));
    }
    return getNumFormatter(opts).format(pct) + '%';
  }

  function formatDateValue(v, col) {
    if (v == null || v === '') return '—';
    var d = v instanceof Date ? v : new Date(typeof v === 'number' && v < 1e12 ? v * 1000 : v);
    if (isNaN(d.getTime())) return String(v);
    var fmt = col && col.format;
    if (fmt === 'relative') {
      var diffSec = Math.round((Date.now() - d.getTime()) / 1000);
      var abs = Math.abs(diffSec);
      var suffix = diffSec >= 0 ? '前' : '后';
      if (abs < 60) return abs < 5 ? '刚刚' : abs + ' 秒' + suffix;
      if (abs < 3600) return Math.floor(abs / 60) + ' 分钟' + suffix;
      if (abs < 86400) return Math.floor(abs / 3600) + ' 小时' + suffix;
      if (abs < 2592000) return Math.floor(abs / 86400) + ' 天' + suffix;
    }
    var opts;
    if (fmt && typeof fmt === 'object') opts = fmt;
    else if (fmt === 'datetime') opts = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false };
    else if (fmt === 'time') opts = { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
    else opts = { year: 'numeric', month: '2-digit', day: '2-digit' };
    try { return getDateFormatter(opts).format(d); }
    catch (e) { return d.toISOString().slice(0, 10); }
  }

  function formatDurationValue(v, col) {
    if (v == null || v === '') return '—';
    if (typeof v === 'string' && isNaN(Number(v))) return v;
    var n = Number(v);
    if (!isFinite(n)) return String(v);
    var ms = (col && (col.unit === 's' || col.format === 's')) ? n * 1000 : n;
    var sign = ms < 0 ? '-' : '';
    var a = Math.abs(ms);
    if (a < 1000) return sign + Math.round(a) + ' ms';
    if (a < 60000) return sign + (a / 1000).toFixed(a < 10000 ? 2 : 1) + ' s';
    var totalSec = Math.round(a / 1000);
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    if (h > 0) return sign + h + 'h ' + m + 'm';
    return sign + m + 'm ' + (s < 10 ? '0' : '') + s + 's';
  }

  function resolveBadge(v, col) {
    var raw = v == null ? '' : String(v);
    var m = col && col.mapping && col.mapping[raw];
    var tone = (col && col.tone) || 'gray';
    var label = raw;
    if (typeof m === 'string') tone = m;
    else if (m && typeof m === 'object') {
      if (m.tone) tone = m.tone;
      if (m.label != null) label = String(m.label);
    }
    return { tone: normalizeTone(tone), label: label };
  }

  function normalizeTone(t) {
    var s = String(t || 'gray').toLowerCase();
    if (s === 'active' || s === 'ok' || s === 'green') return 'success';
    if (s === 'warn' || s === 'amber' || s === 'yellow') return 'warning';
    if (s === 'danger' || s === 'red' || s === 'failed') return 'error';
    if (s === 'primary' || s === 'blue') return 'info';
    if (s === 'violet') return 'purple';
    if (s === 'idle' || s === 'neutral' || s === 'muted') return 'gray';
    return ['success', 'warning', 'error', 'info', 'purple', 'gray'].indexOf(s) >= 0 ? s : 'gray';
  }

  function isSafeHref(url) {
    var u = String(url || '').trim();
    if (!u) return false;
    return /^(https?:\/\/|mailto:|\/|#)/i.test(u);
  }

  function isNumericColType(type) {
    return type === 'number' || type === 'currency' || type === 'percent' || type === 'duration' || type === 'delta';
  }

  function resolveColAlign(col) {
    if (col.align === 'left' || col.align === 'center' || col.align === 'right') return col.align;
    return isNumericColType(col.type) ? 'right' : 'left';
  }

  function sparklineCell(data, tone) {
    if (!Array.isArray(data) || !data.length) return '<span class="agy-t-null">—</span>';
    var nums = data.map(Number).filter(isFinite);
    if (!nums.length) return '<span class="agy-t-null">—</span>';
    var max = Math.max.apply(null, nums), min = Math.min.apply(null, nums);
    var range = (max - min) || 1;
    var w = 76, h = 22, pad = 2.5;
    var coords = nums.map(function (v, i) {
      var x = pad + (i / ((nums.length - 1) || 1)) * (w - pad * 2);
      var y = h - pad - ((v - min) / range) * (h - pad * 2);
      return [x, y];
    });
    var pts = coords.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    var areaPts = coords[0][0].toFixed(1) + ',' + (h - 1) + ' ' + pts + ' ' + coords[coords.length - 1][0].toFixed(1) + ',' + (h - 1);
    var trend = nums[nums.length - 1] - nums[0];
    var stroke = tone
      ? 'var(--agy-t-tone-' + normalizeTone(tone) + ')'
      : (trend > 0 ? 'var(--agy-success)' : (trend < 0 ? 'var(--agy-error)' : 'var(--agy-primary)'));
    var last = coords[coords.length - 1];
    var tip = esc(nums[0] + ' → ' + nums[nums.length - 1]);
    return '<span class="agy-t-spark" title="' + tip + '">' +
      '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true">' +
      '<polygon points="' + areaPts + '" fill="' + stroke + '" fill-opacity="0.12"/>' +
      '<polyline fill="none" stroke="' + stroke + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="' + pts + '"/>' +
      '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="2" fill="' + stroke + '"/>' +
      '</svg></span>';
  }

  function formatCellPlain(col, row) {
    var v = row ? row[col.key] : null;
    if (v == null || v === '') return '';
    var t = col.type || 'text';
    if (t === 'number') return formatNumberValue(v, col);
    if (t === 'currency') return formatCurrencyValue(v, col);
    if (t === 'percent') return formatPercentValue(v, col);
    if (t === 'date') return formatDateValue(v, col);
    if (t === 'duration') return formatDurationValue(v, col);
    if (t === 'badge') return resolveBadge(v, col).label;
    if (t === 'boolean') {
      var labels = Array.isArray(col.labels) ? col.labels : ['是', '否'];
      return v ? labels[0] : labels[1];
    }
    if (t === 'tags') return Array.isArray(v) ? v.join(', ') : String(v);
    if (t === 'link') return typeof v === 'object' ? (v.label || v.href || '') : String(v);
    if (t === 'sparkline') return Array.isArray(v) ? v.join(',') : String(v);
    if (t === 'delta') {
      var n = Number(v);
      if (isFinite(n)) return (n > 0 ? '+' : '') + (col.unit === '%' || col.format === 'percent' ? formatPercentValue(n, Object.assign({ scale: 100 }, col)) : formatNumberValue(n, col));
    }
    return String(v);
  }

  function formatCell(col, row, ctx) {
    var v = row ? row[col.key] : null;
    var t = col.type || 'text';
    if (v == null || v === '') {
      if (t !== 'boolean') return '<span class="agy-t-null">—</span>';
    }

    if (t === 'number') {
      var txt = formatNumberValue(v, col);
      return '<span class="agy-t-num" title="' + esc(txt) + '">' + esc(txt) + '</span>';
    }
    if (t === 'currency') {
      var cur = formatCurrencyValue(v, col);
      return '<span class="agy-t-num agy-t-cur" title="' + esc(cur) + '">' + esc(cur) + '</span>';
    }
    if (t === 'percent') {
      var pct = formatPercentValue(v, col);
      return '<span class="agy-t-num" title="' + esc(pct) + '">' + esc(pct) + '</span>';
    }
    if (t === 'date') {
      var ds = formatDateValue(v, col);
      var rawTip = typeof v === 'string' || typeof v === 'number' ? String(v) : ds;
      return '<span class="agy-t-num agy-t-date" title="' + esc(rawTip) + '">' + esc(ds) + '</span>';
    }
    if (t === 'duration') {
      var dur = formatDurationValue(v, col);
      return '<span class="agy-t-num agy-t-dur" title="' + esc(dur) + '">' + esc(dur) + '</span>';
    }
    if (t === 'badge') {
      var b = resolveBadge(v, col);
      return '<span class="agy-t-badge agy-t-tone-' + esc(b.tone) + '"><i class="agy-t-dot" aria-hidden="true"></i><span>' + esc(b.label) + '</span></span>';
    }
    if (t === 'bar') {
      var num = Number(v);
      if (!isFinite(num)) return '<span class="agy-t-null">—</span>';
      var maxVal = (col.max != null && col.max > 0) ? col.max : (ctx && ctx.colMax && ctx.colMax[col.key] ? ctx.colMax[col.key] : (num <= 1 ? 1 : 100));
      var pctVal = Math.max(0, Math.min(100, (num / (maxVal || 1)) * 100));
      var valText = col.format ? formatNumberValue(num, col) : (maxVal === 1 || (col.max == null && num <= 1) ? Math.round(pctVal) + '%' : formatNumberValue(num, col));
      var barTone = col.tone ? ' agy-t-bar-' + normalizeTone(col.tone) : '';
      return '<div class="agy-t-bar' + barTone + '" title="' + esc(valText) + '">' +
        '<div class="agy-t-bar-track"><i style="width:' + pctVal.toFixed(1) + '%"></i></div>' +
        '<span class="agy-t-bar-val">' + esc(valText) + '</span></div>';
    }
    if (t === 'progress') {
      var pv = Number(v);
      if (!isFinite(pv)) return '<span class="agy-t-null">—</span>';
      var pPct = Math.max(0, Math.min(100, (col.scale === 1 || (Math.abs(pv) <= 1 && pv > 0 && col.scale !== 100)) ? pv * 100 : pv));
      var pTone = col.tone ? normalizeTone(col.tone) : (pPct >= 80 ? 'success' : (pPct >= 40 ? 'info' : 'warning'));
      return '<div class="agy-t-progress agy-t-bar-' + pTone + '" title="' + Math.round(pPct) + '%">' +
        '<div class="agy-t-bar-track"><i style="width:' + pPct.toFixed(1) + '%"></i></div>' +
        '<span class="agy-t-bar-val">' + Math.round(pPct) + '%</span></div>';
    }
    if (t === 'sparkline') return sparklineCell(v, col.tone);
    if (t === 'link') {
      var href = typeof v === 'object' ? (v.href || v.url || '') : String(v);
      var label = typeof v === 'object' ? (v.label || v.text || href) : String(v);
      if (!isSafeHref(href)) return '<span class="agy-t-text" title="' + esc(label) + '">' + esc(label) + '</span>';
      return '<a class="agy-t-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" title="' + esc(href) + '"><span>' + esc(label) + '</span>' + T_ICONS.ext + '</a>';
    }
    if (t === 'tags') {
      var arr = Array.isArray(v) ? v : String(v).split(/[,，]/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (!arr.length) return '<span class="agy-t-null">—</span>';
      var maxShow = col.maxTags || 3;
      var shown = arr.slice(0, maxShow).map(function (tg) { return '<span class="agy-t-tag">' + esc(tg) + '</span>'; }).join('');
      var more = arr.length > maxShow ? '<span class="agy-t-tag agy-t-tag-more">+' + (arr.length - maxShow) + '</span>' : '';
      return '<div class="agy-t-tags" title="' + esc(arr.join(', ')) + '">' + shown + more + '</div>';
    }
    if (t === 'boolean') {
      var ok = Boolean(v);
      var lbls = Array.isArray(col.labels) ? col.labels : ['是', '否'];
      return '<span class="agy-t-bool ' + (ok ? 'is-true' : 'is-false') + '">' + (ok ? T_ICONS.check : T_ICONS.cross) + '<span>' + esc(ok ? lbls[0] : lbls[1]) + '</span></span>';
    }
    if (t === 'delta') {
      var dn = typeof v === 'number' ? v : Number(String(v).replace(/[%+,\s]/g, ''));
      if (!isFinite(dn)) return '<span class="agy-t-num">' + esc(v) + '</span>';
      var isPos = dn > 0, isNeg = dn < 0;
      var good = col.invertColor ? isNeg : isPos;
      var bad = col.invertColor ? isPos : isNeg;
      var dCls = good ? 'is-pos' : (bad ? 'is-neg' : 'is-flat');
      var dStr;
      if (typeof v === 'string' && v.indexOf('%') >= 0) dStr = v;
      else if (col.unit === '%' || col.format === 'percent') dStr = (isPos ? '+' : '') + formatPercentValue(dn, Object.assign({ scale: 100 }, col));
      else dStr = (isPos ? '+' : '') + formatNumberValue(dn, col);
      return '<span class="agy-t-delta ' + dCls + '" title="' + esc(dStr) + '">' + (isPos ? T_ICONS.arrowUp : (isNeg ? T_ICONS.arrowDn : '')) + '<span>' + esc(dStr) + '</span></span>';
    }

    var str = String(v);
    var wrapCls = col.wrap ? 'agy-t-text agy-t-wrap' : 'agy-t-text agy-t-trunc';
    return '<span class="' + wrapCls + '" title="' + esc(str) + '">' + esc(str) + '</span>';
  }

  function buildRowSearchHaystack(row, cols) {
    var parts = [];
    for (var j = 0; j < cols.length; j++) {
      var c = cols[j];
      var raw = row[c.key];
      if (raw == null || raw === '') continue;
      if (c.type === 'badge') {
        parts.push(String(raw), resolveBadge(raw, c).label);
      } else if (c.type === 'boolean') {
        var labels = Array.isArray(c.labels) ? c.labels : ['是', '否'];
        parts.push(raw ? labels[0] : labels[1]);
      } else if (c.type === 'tags') {
        parts.push(Array.isArray(raw) ? raw.join(' ') : String(raw));
      } else if (c.type === 'link') {
        parts.push(typeof raw === 'object' ? ((raw.label || '') + ' ' + (raw.href || '')) : String(raw));
      } else if (c.type === 'sparkline') {
        continue;
      } else {
        parts.push(String(raw));
      }
    }
    return parts.join('\u0001').toLowerCase();
  }

  function filterRows(rows, cols, state, searchCache) {
    var q = (state.filter || '').trim().toLowerCase();
    var cf = state.colFilters || {};
    var cfKeys = Object.keys(cf).filter(function (k) { return cf[k] !== '' && cf[k] != null; });
    if (!q && !cfKeys.length) return rows.slice();
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var ok = true;
      for (var f = 0; f < cfKeys.length; f++) {
        var fk = cfKeys[f];
        var rv = r[fk];
        if (String(rv == null ? '' : rv) !== String(cf[fk])) { ok = false; break; }
      }
      if (!ok) continue;
      if (q) {
        var hay = searchCache ? searchCache[i] : null;
        if (hay == null) {
          hay = buildRowSearchHaystack(r, cols);
          if (searchCache) searchCache[i] = hay;
        }
        if (hay.indexOf(q) < 0) continue;
      }
      out.push(r);
    }
    return out;
  }

  function sortRows(rows, cols, sorts) {
    if (!sorts || !sorts.length) return rows;
    var colMap = {};
    cols.forEach(function (c) { colMap[c.key] = c; });
    return rows.slice().sort(function (a, b) {
      for (var i = 0; i < sorts.length; i++) {
        var st = sorts[i];
        var col = colMap[st.key] || {};
        var x = a[st.key], y = b[st.key];
        var xNull = x == null || x === '';
        var yNull = y == null || y === '';
        if (xNull && yNull) continue;
        if (xNull) return 1;
        if (yNull) return -1;
        var cmp = 0;
        if (col.type === 'date') {
          var dx = new Date(x).getTime(), dy = new Date(y).getTime();
          cmp = (isFinite(dx) && isFinite(dy)) ? (dx - dy) : String(x).localeCompare(String(y), 'zh-CN');
        } else if (col.type === 'boolean') {
          cmp = (x ? 1 : 0) - (y ? 1 : 0);
        } else if (typeof x === 'number' && typeof y === 'number') {
          cmp = x - y;
        } else if (isNumericColType(col.type) || col.type === 'bar' || col.type === 'progress') {
          var nx = Number(String(x).replace(/[%+,\s]/g, '')), ny = Number(String(y).replace(/[%+,\s]/g, ''));
          cmp = (isFinite(nx) && isFinite(ny)) ? (nx - ny) : String(x).localeCompare(String(y), 'zh-CN', { numeric: true });
        } else {
          cmp = String(x).localeCompare(String(y), 'zh-CN', { numeric: true, sensitivity: 'base' });
        }
        if (cmp !== 0) return cmp * st.dir;
      }
      return 0;
    });
  }

  function computeSummary(col, rows) {
    if (!col.summary) return '';
    var op = typeof col.summary === 'object' ? (col.summary.op || 'sum') : String(col.summary);
    var label = typeof col.summary === 'object' && col.summary.label ? col.summary.label : '';
    if (op === 'label' || (label && !col.summary.op)) return '<span class="agy-t-sum-lbl">' + esc(label || op) + '</span>';
    if (op === 'count') {
      var cnt = rows.filter(function (r) { return r[col.key] != null && r[col.key] !== ''; }).length;
      return '<span class="agy-t-sum-lbl">' + esc(label || '计数') + '</span> <span class="agy-t-num">' + esc(formatNumberValue(cnt, { format: '0' })) + '</span>';
    }
    var nums = [];
    for (var i = 0; i < rows.length; i++) {
      var n = Number(rows[i][col.key]);
      if (isFinite(n)) nums.push(n);
    }
    if (!nums.length) return '<span class="agy-t-null">—</span>';
    var val = 0;
    if (op === 'sum') { for (var j = 0; j < nums.length; j++) val += nums[j]; }
    else if (op === 'avg') { for (var k = 0; k < nums.length; k++) val += nums[k]; val /= nums.length; }
    else if (op === 'min') val = Math.min.apply(null, nums);
    else if (op === 'max') val = Math.max.apply(null, nums);
    else return '<span class="agy-t-sum-lbl">' + esc(op) + '</span>';

    var prefix = label ? '<span class="agy-t-sum-lbl">' + esc(label) + '</span> ' : (op === 'avg' ? '<span class="agy-t-sum-lbl">均值</span> ' : '');
    var formatted = col.type === 'currency' ? formatCurrencyValue(val, col)
      : (col.type === 'percent' ? formatPercentValue(val, col)
        : (col.type === 'duration' ? formatDurationValue(val, col)
          : formatNumberValue(op === 'avg' ? Math.round(val * 100) / 100 : val, col)));
    return prefix + '<span class="agy-t-num">' + esc(formatted) + '</span>';
  }

  function resolveActionPayload(obj, ctx) {
    if (typeof obj === 'string') return tpl(obj, ctx);
    if (Array.isArray(obj)) return obj.map(function (it) { return resolveActionPayload(it, ctx); });
    if (obj && typeof obj === 'object') {
      var out = {};
      Object.keys(obj).forEach(function (k) { out[k] = resolveActionPayload(obj[k], ctx); });
      return out;
    }
    return obj;
  }

  function csvEscape(val) {
    var s = String(val == null ? '' : val);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCsv(cols, rows, filename, onNotice) {
    var header = cols.map(function (c) { return csvEscape(c.title || c.key); }).join(',');
    var lines = [header];
    for (var i = 0; i < rows.length; i++) {
      lines.push(cols.map(function (c) { return csvEscape(formatCellPlain(c, rows[i])); }).join(','));
    }
    var csv = '\uFEFF' + lines.join('\r\n');
    var downloaded = false;
    try {
      if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
        var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = (filename || 'table-export').replace(/[^\w\u4e00-\u9fa5\-]+/g, '_') + '.csv';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
          try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {}
        }, 120);
        downloaded = true;
      }
    } catch (e) { downloaded = false; }

    if (downloaded) {
      onNotice && onNotice('已导出 ' + rows.length + ' 行 CSV');
      return;
    }
    // CSP 或沙箱阻止 Blob 下载时降级为复制到剪贴板
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(csv).then(function () {
          onNotice && onNotice('下载受限，已复制 CSV 到剪贴板');
        }, function () {
          fallbackCopyText(csv, onNotice);
        });
        return;
      }
    } catch (e) {}
    fallbackCopyText(csv, onNotice);
  }

  function fallbackCopyText(text, onNotice) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      onNotice && onNotice(ok ? '已复制 CSV 到剪贴板' : '当前环境限制导出与剪贴板访问');
    } catch (e) {
      onNotice && onNotice('当前环境限制导出与剪贴板访问');
    }
  }

  function renderToolbar(cfg) {
    var tb = cfg.toolbarCfg;
    if (tb === false) return '';
    var hasTitle = Boolean(cfg.title || cfg.description);
    var showSearch = tb.search !== false && cfg.filterable;
    var showFilter = tb.filter !== false && cfg.facetCols.length > 0;
    var showCols = tb.columns !== false && cfg.cols.length > 1;
    var showDensity = tb.density !== false;
    var showExport = tb.export !== false && cfg.exportable;
    if (!hasTitle && !showSearch && !showFilter && !showCols && !showDensity && !showExport) return '';

    var html = '<div class="agy-table-toolbar">';
    if (hasTitle) {
      html += '<div class="agy-table-head-row">';
      html += '<div class="agy-table-titles">';
      if (cfg.title) html += '<div class="agy-table-title">' + esc(cfg.title) + '</div>';
      if (tb.count !== false) html += '<span class="agy-table-count" data-role="count"></span>';
      html += '<span class="agy-table-sel-badge" data-role="sel-badge" hidden></span>';
      html += '</div>';
      if (cfg.description) html += '<div class="agy-table-desc">' + esc(cfg.description) + '</div>';
      html += '</div>';
    }

    if (showSearch || showFilter || showCols || showDensity || showExport || (!hasTitle && tb.count !== false)) {
      html += '<div class="agy-table-controls">';
      if (showSearch) {
        html += '<div class="agy-table-search">' + T_ICONS.search +
          '<input type="search" class="agy-table-search-input" data-role="search" placeholder="' + esc(tb.searchPlaceholder || '搜索任意列…') + '" aria-label="搜索表格">' +
          '<button type="button" class="agy-table-search-clear" data-role="search-clear" title="清空搜索" aria-label="清空搜索" hidden>' + T_ICONS.clear + '</button>' +
          '</div>';
      }
      html += '<div class="agy-table-tools">';
      if (!hasTitle) {
        if (tb.count !== false) html += '<span class="agy-table-count" data-role="count"></span>';
        html += '<span class="agy-table-sel-badge" data-role="sel-badge" hidden></span>';
      }
      if (showFilter) {
        html += '<div class="agy-table-pop-wrap">' +
          '<button type="button" class="agy-t-btn" data-pop="filter" aria-haspopup="true" aria-expanded="false" title="条件筛选">' +
          T_ICONS.filter + '<span class="agy-t-btn-lbl">筛选</span><span class="agy-t-badge-dot" data-role="filter-dot" hidden></span></button>' +
          '<div class="agy-table-popover" data-panel="filter" hidden></div></div>';
      }
      if (showCols) {
        html += '<div class="agy-table-pop-wrap">' +
          '<button type="button" class="agy-t-btn" data-pop="cols" aria-haspopup="true" aria-expanded="false" title="列显隐">' +
          T_ICONS.cols + '<span class="agy-t-btn-lbl">列</span></button>' +
          '<div class="agy-table-popover" data-panel="cols" hidden></div></div>';
      }
      if (showDensity) {
        html += '<button type="button" class="agy-t-btn" data-role="density" title="切换行高密度">' +
          T_ICONS.density + '<span class="agy-t-btn-lbl" data-role="density-lbl">' + (cfg.density === 'compact' ? '紧凑' : '舒适') + '</span></button>';
      }
      if (showExport) {
        html += '<button type="button" class="agy-t-btn" data-role="export" title="导出为 CSV">' +
          T_ICONS.download + '<span class="agy-t-btn-lbl">导出</span></button>';
      }
      html += '</div></div>';
    }
    html += '</div>';
    return html;
  }

  function renderPager(state, totalRows, pageSizeOptions) {
    if (!state.pageSize || totalRows === 0) return '';
    var totalPages = Math.max(1, Math.ceil(totalRows / state.pageSize));
    var start = state.page * state.pageSize + 1;
    var end = Math.min(totalRows, (state.page + 1) * state.pageSize);
    var opts = (pageSizeOptions && pageSizeOptions.length ? pageSizeOptions : [10, 20, 50, 100]);
    if (opts.indexOf(state.pageSize) < 0) opts = opts.concat([state.pageSize]).sort(function (a, b) { return a - b; });
    var optHtml = opts.map(function (sz) {
      return '<option value="' + sz + '"' + (sz === state.pageSize ? ' selected' : '') + '>' + sz + ' 条/页</option>';
    }).join('');
    return '<div class="agy-table-pager">' +
      '<div class="agy-table-pager-info"><span class="agy-t-num">' + start + '–' + end + '</span> / <span class="agy-t-num">' + formatNumberValue(totalRows, { format: '0' }) + '</span></div>' +
      '<div class="agy-table-pager-right">' +
      '<select class="agy-table-psize" data-role="page-size" aria-label="每页显示条数">' + optHtml + '</select>' +
      '<div class="agy-table-pager-btns">' +
      '<button type="button" class="agy-t-btn agy-t-btn-sm" data-page="first" aria-label="首页" title="首页"' + (state.page === 0 ? ' disabled' : '') + '>«</button>' +
      '<button type="button" class="agy-t-btn agy-t-btn-sm" data-page="prev" aria-label="上一页" title="上一页"' + (state.page === 0 ? ' disabled' : '') + '>上一页</button>' +
      '<span class="agy-table-pager-cur agy-t-num">' + (state.page + 1) + ' / ' + totalPages + '</span>' +
      '<button type="button" class="agy-t-btn agy-t-btn-sm" data-page="next" aria-label="下一页" title="下一页"' + (state.page >= totalPages - 1 ? ' disabled' : '') + '>下一页</button>' +
      '<button type="button" class="agy-t-btn agy-t-btn-sm" data-page="last" aria-label="末页" title="末页"' + (state.page >= totalPages - 1 ? ' disabled' : '') + '>»</button>' +
      '</div></div></div>';
  }

  R.table = function (s) {
    var allCols = (s.columns || []).map(function (c, idx) {
      return Object.assign({ key: c.key || ('col_' + idx), title: c.title || c.key || ('列 ' + (idx + 1)) }, c);
    });
    var rawRows = Array.isArray(s.data) ? s.data.slice() : [];
    var filterable = s.filterable !== false;
    var sortable = s.sortable !== false;
    var exportable = s.exportable !== false;
    var stickyHeader = s.stickyHeader !== false;
    var selectable = Boolean(s.selectable);
    var expandable = Boolean(s.expandable);
    var striped = Boolean(s.striped);
    var rowActions = Array.isArray(s.rowActions) ? s.rowActions : [];
    var rowKey = s.rowKey || 'id';
    var toolbarCfg = s.toolbar === false ? false : Object.assign({}, s.toolbar || {});
    var pagCfg = s.pagination;
    var pageSizeOptions = (pagCfg && Array.isArray(pagCfg.pageSizeOptions) && pagCfg.pageSizeOptions.length)
      ? pagCfg.pageSizeOptions : [10, 20, 50, 100];
    var defaultPageSize = 0;
    if (pagCfg && typeof pagCfg === 'object' && pagCfg.pageSize) defaultPageSize = Number(pagCfg.pageSize) || 20;
    else if (pagCfg === true) defaultPageSize = 20;
    else if (rawRows.length > 10000) defaultPageSize = 50;

    // 预计算每列 bar 最大值（供非百分比 bar 列使用）
    var colMax = {};
    allCols.forEach(function (c) {
      if (c.type === 'bar' && c.max == null) {
        var mx = 0;
        for (var i = 0; i < rawRows.length; i++) {
          var nv = Number(rawRows[i][c.key]);
          if (isFinite(nv) && nv > mx) mx = nv;
        }
        colMax[c.key] = mx > 1 ? mx : 1;
      }
    });

    // 自动探测可用于快速条件筛选的枚举列（badge / boolean / 显式 filterable）
    var facetCols = allCols.filter(function (c) {
      return c.type === 'badge' || c.type === 'boolean' || c.filterable === true || Array.isArray(c.filterOptions);
    });

    var state = {
      sorts: [],
      filter: '',
      colFilters: {},
      page: 0,
      pageSize: defaultPageSize,
      density: s.density === 'compact' ? 'compact' : 'comfortable',
      hiddenCols: {},
      selected: {},
      expanded: {},
      openMenuRow: null
    };
    allCols.forEach(function (c) { if (c.hidden) state.hiddenCols[c.key] = true; });
    if (s.defaultSort && s.defaultSort.key) {
      state.sorts = [{ key: s.defaultSort.key, dir: s.defaultSort.dir === 'desc' || s.defaultSort.dir === -1 ? -1 : 1 }];
    }

    function getRowId(row, idx) {
      return row && row[rowKey] != null ? String(row[rowKey]) : ('__r_' + idx);
    }
    function visibleCols() {
      var list = allCols.filter(function (c) { return !state.hiddenCols[c.key]; });
      return list.length ? list : allCols.slice(0, 1);
    }

    var root = document.createElement('div');
    root.className = 'comp table-comp agy-table-card' +
      (state.density === 'compact' ? ' is-compact' : '') +
      (striped ? ' is-striped' : '') +
      (stickyHeader ? ' is-sticky' : '') +
      (expandable ? ' has-exp' : '') +
      (selectable ? ' has-sel' : '');
    var stickyOffset = (expandable ? 34 : 0) + (selectable ? 38 : 0);
    if (stickyOffset > 0) root.style.setProperty('--agy-sticky-left', stickyOffset + 'px');
    if (expandable) root.style.setProperty('--agy-sel-left', '34px');

    var toolbarHtml = renderToolbar({
      title: s.title,
      description: s.description,
      cols: allCols,
      facetCols: facetCols,
      filterable: filterable,
      exportable: exportable,
      density: state.density,
      toolbarCfg: toolbarCfg
    });

    var largeWarn = rawRows.length > 10000
      ? '<div class="agy-table-notice" role="status">当前数据集共 ' + esc(formatNumberValue(rawRows.length, { format: '0' })) + ' 行，已启用分页渲染以保持交互流畅。</div>'
      : '';

    var maxHStyle = s.maxHeight
      ? 'max-height:' + (typeof s.maxHeight === 'number' ? s.maxHeight + 'px' : esc(s.maxHeight))
      : (stickyHeader && rawRows.length > 12 ? 'max-height:520px' : '');

    root.innerHTML =
      toolbarHtml +
      largeWarn +
      '<div class="agy-table-toast" data-role="toast" role="status" aria-live="polite" hidden></div>' +
      '<div class="agy-table-scroll" data-role="scroll"' + (maxHStyle ? ' style="' + maxHStyle + '"' : '') + '>' +
      '<table class="agy-t-table">' +
      '<caption class="agy-sr-only">' + esc(s.caption || s.title || '数据表格') + '</caption>' +
      '<thead data-role="thead"></thead>' +
      '<tbody data-role="tbody"></tbody>' +
      '<tfoot data-role="tfoot"></tfoot>' +
      '</table></div>' +
      '<div data-role="pager"></div>';

    var scrollEl = root.querySelector('[data-role="scroll"]');
    var theadEl = root.querySelector('[data-role="thead"]');
    var tbodyEl = root.querySelector('[data-role="tbody"]');
    var tfootEl = root.querySelector('[data-role="tfoot"]');
    var pagerEl = root.querySelector('[data-role="pager"]');
    var countEl = root.querySelector('[data-role="count"]');
    var selBadgeEl = root.querySelector('[data-role="sel-badge"]');
    var toastEl = root.querySelector('[data-role="toast"]');
    var searchInput = root.querySelector('[data-role="search"]');
    var searchClear = root.querySelector('[data-role="search-clear"]');
    var filterDot = root.querySelector('[data-role="filter-dot"]');
    var filterPanel = root.querySelector('[data-panel="filter"]');
    var colsPanel = root.querySelector('[data-panel="cols"]');
    var densityBtn = root.querySelector('[data-role="density"]');
    var densityLbl = root.querySelector('[data-role="density-lbl"]');
    var exportBtn = root.querySelector('[data-role="export"]');

    var toastTimer = null;
    function showToast(msg) {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2200);
    }

    function updateScrollShadows() {
      if (!scrollEl) return;
      var sl = scrollEl.scrollLeft;
      var maxSl = scrollEl.scrollWidth - scrollEl.clientWidth;
      scrollEl.classList.toggle('has-scroll-left', sl > 2);
      scrollEl.classList.toggle('has-scroll-right', maxSl > 2 && sl < maxSl - 2);
    }
    if (scrollEl) {
      scrollEl.addEventListener('scroll', function () {
        updateScrollShadows();
        if (state.openMenuRow != null) closeRowActionMenus();
      }, { passive: true });
      window.addEventListener('resize', function () {
        updateScrollShadows();
        if (state.openMenuRow != null) closeRowActionMenus();
      }, { passive: true });
    }

    function closeAllPopovers() {
      Array.prototype.forEach.call(root.querySelectorAll('.agy-table-popover'), function (p) { p.hidden = true; });
      Array.prototype.forEach.call(root.querySelectorAll('[data-pop]'), function (b) { b.setAttribute('aria-expanded', 'false'); });
      closeRowActionMenus();
    }

    function closeRowActionMenus() {
      state.openMenuRow = null;
      Array.prototype.forEach.call(root.querySelectorAll('.agy-t-act-menu'), function (m) { m.hidden = true; });
      Array.prototype.forEach.call(root.querySelectorAll('.agy-t-act-trigger'), function (b) { b.setAttribute('aria-expanded', 'false'); });
    }

    document.addEventListener('click', function (ev) {
      if (!root.contains(ev.target)) { closeAllPopovers(); return; }
      if (!ev.target.closest('.agy-table-pop-wrap')) {
        Array.prototype.forEach.call(root.querySelectorAll('.agy-table-popover'), function (p) { p.hidden = true; });
        Array.prototype.forEach.call(root.querySelectorAll('[data-pop]'), function (b) { b.setAttribute('aria-expanded', 'false'); });
      }
      if (!ev.target.closest('.agy-t-act-wrap')) closeRowActionMenus();
    });
    root.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') closeAllPopovers();
    });

    function buildFilterPanel() {
      if (!filterPanel) return;
      var activeCount = 0;
      var html = '<div class="agy-pop-head"><span>条件筛选</span><button type="button" class="agy-pop-reset" data-role="reset-filters">重置</button></div><div class="agy-pop-body">';
      facetCols.forEach(function (c) {
        var cur = state.colFilters[c.key] || '';
        if (cur !== '') activeCount++;
        var vals = Array.isArray(c.filterOptions) ? c.filterOptions.slice() : [];
        if (!vals.length) {
          var seen = {};
          rawRows.forEach(function (r) {
            var rv = r[c.key];
            if (rv != null && rv !== '') {
              var sk = String(rv);
              if (!seen[sk]) { seen[sk] = true; vals.push(sk); }
            }
          });
        }
        html += '<label class="agy-pop-field"><span>' + esc(c.title || c.key) + '</span><select data-facet="' + esc(c.key) + '"><option value="">全部</option>' +
          vals.map(function (v) {
            var optLbl = c.type === 'badge' ? resolveBadge(v, c).label
              : (c.type === 'boolean' ? (v === 'true' ? (c.labels ? c.labels[0] : '是') : (c.labels ? c.labels[1] : '否')) : v);
            return '<option value="' + esc(v) + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + esc(optLbl) + '</option>';
          }).join('') + '</select></label>';
      });
      html += '</div>';
      filterPanel.innerHTML = html;
      if (filterDot) filterDot.hidden = activeCount === 0;
    }

    function buildColsPanel() {
      if (!colsPanel) return;
      var vCount = visibleCols().length;
      var html = '<div class="agy-pop-head"><span>显示列</span><button type="button" class="agy-pop-reset" data-role="reset-cols">恢复默认</button></div><div class="agy-pop-body">';
      allCols.forEach(function (c) {
        var checked = !state.hiddenCols[c.key];
        var disableLast = checked && vCount <= 1;
        html += '<label class="agy-pop-check"><input type="checkbox" data-col-toggle="' + esc(c.key) + '"' +
          (checked ? ' checked' : '') + (disableLast ? ' disabled' : '') + '><span>' + esc(c.title || c.key) + '</span></label>';
      });
      html += '</div>';
      colsPanel.innerHTML = html;
    }

    var currentFiltered = rawRows;
    var rowSearchCache = new Array(rawRows.length);

    function toggleSort(key, multi) {
      var idx = -1;
      for (var i = 0; i < state.sorts.length; i++) {
        if (state.sorts[i].key === key) { idx = i; break; }
      }
      if (multi) {
        if (idx >= 0) state.sorts[idx].dir = -state.sorts[idx].dir;
        else state.sorts.push({ key: key, dir: 1 });
      } else {
        if (idx >= 0 && state.sorts.length === 1) state.sorts[0].dir = -state.sorts[0].dir;
        else state.sorts = [{ key: key, dir: 1 }];
      }
      state.page = 0;
      renderBody();
    }

    function renderActionButton(act, rowIdx) {
      var tone = act.tone ? ' agy-t-act-' + normalizeTone(act.tone) : '';
      var ico = act.icon ? (T_ICONS[act.icon] || '<span class="agy-t-act-txt-ico">' + esc(act.icon) + '</span>') : '';
      return '<button type="button" class="agy-t-act-btn' + tone + '" data-row-idx="' + rowIdx + '" data-act-idx="' + act._idx + '" title="' + esc(act.label) + '">' +
        ico + '<span>' + esc(act.label) + '</span></button>';
    }

    function renderRowActionsCell(rowIdx, rowId) {
      if (!rowActions.length) return '';
      var indexed = rowActions.map(function (a, i) { return Object.assign({ _idx: i }, a); });
      if (indexed.length <= 2 && s.rowActionsMode !== 'menu') {
        return '<td class="agy-td-actions" data-label="操作"><div class="agy-t-act-inline">' +
          indexed.map(function (a) { return renderActionButton(a, rowIdx); }).join('') + '</div></td>';
      }
      return '<td class="agy-td-actions" data-label="操作"><div class="agy-t-act-wrap">' +
        '<button type="button" class="agy-t-act-trigger" data-menu-row="' + esc(rowId) + '" aria-haspopup="menu" aria-expanded="false" aria-label="更多操作" title="更多操作">' + T_ICONS.more + '</button>' +
        '<div class="agy-t-act-menu" role="menu" data-menu-panel="' + esc(rowId) + '" hidden>' +
        indexed.map(function (a) {
          var tone = a.tone ? ' agy-t-act-' + normalizeTone(a.tone) : '';
          var ico = a.icon ? (T_ICONS[a.icon] || '') : '';
          return '<button type="button" role="menuitem" class="agy-t-act-item' + tone + '" data-row-idx="' + rowIdx + '" data-act-idx="' + a._idx + '">' + ico + '<span>' + esc(a.label) + '</span></button>';
        }).join('') + '</div></div></td>';
    }

    function renderBody() {
      var vCols = visibleCols();
      var colSpanTotal = vCols.length + (selectable ? 1 : 0) + (expandable ? 1 : 0) + (rowActions.length ? 1 : 0);

      // 1. 表头
      var headCells = [];
      if (expandable) headCells.push('<th scope="col" class="agy-th-aux agy-th-exp" aria-label="展开"></th>');
      if (selectable) {
        headCells.push('<th scope="col" class="agy-th-aux agy-th-sel"><input type="checkbox" class="agy-t-chk" data-role="select-all" aria-label="全选当前页"></th>');
      }
      vCols.forEach(function (c, ci) {
        var align = resolveColAlign(c);
        var canSort = sortable && c.sortable !== false && !s.loading && !s.error;
        var sortEntry = null, sortOrder = -1;
        for (var si = 0; si < state.sorts.length; si++) {
          if (state.sorts[si].key === c.key) { sortEntry = state.sorts[si]; sortOrder = si + 1; break; }
        }
        var ariaSort = canSort ? (sortEntry ? (sortEntry.dir === 1 ? 'ascending' : 'descending') : 'none') : '';
        var cls = 'agy-th agy-align-' + align + (ci === 0 ? ' agy-col-sticky' : '') +
          (canSort ? ' is-sortable' : '') +
          (sortEntry ? (sortEntry.dir === 1 ? ' is-sort-asc' : ' is-sort-desc') : '');
        var styleParts = [];
        if (c.width) styleParts.push('width:' + (typeof c.width === 'number' ? c.width + 'px' : esc(c.width)));
        if (c.minWidth) styleParts.push('min-width:' + (typeof c.minWidth === 'number' ? c.minWidth + 'px' : esc(c.minWidth)));
        var multiBadge = (sortEntry && state.sorts.length > 1) ? '<span class="agy-t-sort-ord">' + sortOrder + '</span>' : '';
        headCells.push(
          '<th scope="col" class="' + cls + '"' +
          (canSort ? ' tabindex="0" data-sort="' + esc(c.key) + '" aria-sort="' + ariaSort + '"' : '') +
          (c.description ? ' title="' + esc(c.description) + '"' : '') +
          (styleParts.length ? ' style="' + styleParts.join(';') + '"' : '') + '>' +
          '<span class="agy-th-in"><span class="agy-th-lbl">' + esc(c.title || c.key) + '</span>' +
          (canSort ? T_ICONS.sortChev + multiBadge : '') + '</span></th>'
        );
      });
      if (rowActions.length) headCells.push('<th scope="col" class="agy-th agy-th-actions agy-align-right">操作</th>');
      theadEl.innerHTML = '<tr>' + headCells.join('') + '</tr>';

      // 2. Loading 骨架屏 / Error 错误态
      if (s.loading) {
        if (countEl) countEl.textContent = '加载中…';
        var skRows = [];
        var skCount = Math.min(6, state.pageSize || 5);
        for (var k = 0; k < skCount; k++) {
          var tds = [];
          if (expandable) tds.push('<td class="agy-td-aux"></td>');
          if (selectable) tds.push('<td class="agy-td-aux"><span class="agy-skel agy-skel-box"></span></td>');
          vCols.forEach(function (c, ci) {
            var w = 48 + ((k * 17 + ci * 23) % 42);
            tds.push('<td class="agy-align-' + resolveColAlign(c) + (ci === 0 ? ' agy-col-sticky' : '') + '"><span class="agy-skel" style="width:' + w + '%"></span></td>');
          });
          if (rowActions.length) tds.push('<td class="agy-td-actions"><span class="agy-skel" style="width:44px"></span></td>');
          skRows.push('<tr class="agy-tr-skel">' + tds.join('') + '</tr>');
        }
        tbodyEl.innerHTML = skRows.join('');
        tfootEl.innerHTML = '';
        pagerEl.innerHTML = '';
        return;
      }

      if (s.error) {
        var errTitle = typeof s.error === 'object' ? (s.error.title || '数据加载失败') : '数据加载失败';
        var errDesc = typeof s.error === 'object' ? (s.error.message || s.error.description || '') : String(s.error);
        var errAct = typeof s.error === 'object' && s.error.action ? s.error.action : null;
        if (countEl) countEl.textContent = '加载失败';
        tbodyEl.innerHTML = '<tr class="agy-tr-state"><td colspan="' + colSpanTotal + '">' +
          '<div class="agy-table-empty is-error">' + T_ICONS.alert +
          '<div class="agy-table-empty-title">' + esc(errTitle) + '</div>' +
          (errDesc ? '<div class="agy-table-empty-desc">' + esc(errDesc) + '</div>' : '') +
          (errAct ? '<button type="button" class="agy-t-btn agy-t-btn-primary" data-role="err-action">' + esc(errAct.label || '重试') + '</button>' : '') +
          '</div></td></tr>';
        tfootEl.innerHTML = '';
        pagerEl.innerHTML = '';
        return;
      }

      // 3. 过滤 + 排序 + 分页
      var filtered = filterRows(rawRows, allCols, state, rowSearchCache);
      var sorted = sortRows(filtered, allCols, state.sorts);
      currentFiltered = sorted;

      var isFiltered = Boolean((state.filter || '').trim()) || Object.keys(state.colFilters).some(function (k) { return state.colFilters[k] !== ''; });
      if (countEl) {
        countEl.textContent = isFiltered
          ? ('筛选 ' + formatNumberValue(sorted.length, { format: '0' }) + ' / ' + formatNumberValue(rawRows.length, { format: '0' }) + ' 行')
          : (formatNumberValue(rawRows.length, { format: '0' }) + ' 行');
      }
      if (selBadgeEl) {
        var selCount = Object.keys(state.selected).filter(function (k) { return state.selected[k]; }).length;
        selBadgeEl.hidden = selCount === 0;
        if (selCount > 0) selBadgeEl.textContent = '已选 ' + selCount + ' 项';
      }

      var totalPages = state.pageSize ? Math.max(1, Math.ceil(sorted.length / state.pageSize)) : 1;
      if (state.page >= totalPages) state.page = totalPages - 1;
      var startIdx = state.pageSize ? state.page * state.pageSize : 0;
      var view = state.pageSize ? sorted.slice(startIdx, startIdx + state.pageSize) : sorted;

      // 4. 空状态
      if (!view.length) {
        var emptyCfg = (s.empty && typeof s.empty === 'object') ? s.empty : {};
        var emptyTitle = isFiltered ? '没有匹配的结果' : (emptyCfg.title || (typeof s.empty === 'string' ? s.empty : '暂无数据'));
        var emptyDesc = isFiltered ? '尝试调整搜索关键词或清除筛选条件。' : (emptyCfg.description || '当前表格没有可展示的记录。');
        var emptyBtn = isFiltered
          ? '<button type="button" class="agy-t-btn" data-role="clear-all-filters">清除筛选条件</button>'
          : (emptyCfg.action ? '<button type="button" class="agy-t-btn agy-t-btn-primary" data-role="empty-action">' + esc(emptyCfg.action.label || '添加记录') + '</button>' : '');
        tbodyEl.innerHTML = '<tr class="agy-tr-state"><td colspan="' + colSpanTotal + '">' +
          '<div class="agy-table-empty">' + T_ICONS.empty +
          '<div class="agy-table-empty-title">' + esc(emptyTitle) + '</div>' +
          '<div class="agy-table-empty-desc">' + esc(emptyDesc) + '</div>' +
          emptyBtn + '</div></td></tr>';
        tfootEl.innerHTML = '';
        pagerEl.innerHTML = '';
        return;
      }

      // 5. 数据行
      var ctx = { colMax: colMax };
      var bodyParts = [];
      var allPageSelected = selectable && view.length > 0;
      for (var ri = 0; ri < view.length; ri++) {
        var r = view[ri];
        var absIdx = startIdx + ri;
        var rid = getRowId(r, absIdx);
        var isSel = Boolean(state.selected[rid]);
        if (selectable && !isSel) allPageSelected = false;
        var isExp = Boolean(state.expanded[rid]);

        var trCls = 'agy-tr' + (isSel ? ' is-selected' : '') + (isExp ? ' is-expanded' : '');
        var cells = [];
        if (expandable) {
          cells.push('<td class="agy-td-aux agy-td-exp"><button type="button" class="agy-t-exp-btn' + (isExp ? ' is-open' : '') + '" data-exp="' + esc(rid) + '" aria-expanded="' + (isExp ? 'true' : 'false') + '" aria-label="展开行详情">' + T_ICONS.chevRight + '</button></td>');
        }
        if (selectable) {
          cells.push('<td class="agy-td-aux agy-td-sel"><input type="checkbox" class="agy-t-chk" data-sel="' + esc(rid) + '"' + (isSel ? ' checked' : '') + ' aria-label="选择第 ' + (absIdx + 1) + ' 行"></td>');
        }
        for (var ci2 = 0; ci2 < vCols.length; ci2++) {
          var c2 = vCols[ci2];
          var align2 = resolveColAlign(c2);
          var tdCls = 'agy-td agy-align-' + align2 +
            (ci2 === 0 ? ' agy-col-sticky agy-td-primary' : '') +
            (c2.wrap ? ' is-wrap' : '');
          cells.push('<td class="' + tdCls + '" data-label="' + esc(c2.title || c2.key) + '">' + formatCell(c2, r, ctx) + '</td>');
        }
        if (rowActions.length) cells.push(renderRowActionsCell(absIdx, rid));
        bodyParts.push('<tr class="' + trCls + '" data-rid="' + esc(rid) + '">' + cells.join('') + '</tr>');

        if (expandable && isExp) {
          var expKey = typeof s.expandable === 'object' ? s.expandable.key : '_detail';
          var expVal = r[expKey];
          var detailHtml = '';
          if (expVal != null && typeof expVal === 'object' && !Array.isArray(expVal)) {
            detailHtml = '<div class="agy-t-exp-grid">' + Object.keys(expVal).map(function (dk) {
              return '<div class="agy-t-exp-kv"><span>' + esc(dk) + '</span><strong>' + esc(expVal[dk]) + '</strong></div>';
            }).join('') + '</div>';
          } else if (expVal != null) {
            detailHtml = '<div class="agy-t-exp-text">' + esc(expVal) + '</div>';
          } else {
            detailHtml = '<div class="agy-t-exp-grid">' + allCols.map(function (ac) {
              return '<div class="agy-t-exp-kv"><span>' + esc(ac.title || ac.key) + '</span><strong>' + esc(formatCellPlain(ac, r) || '—') + '</strong></div>';
            }).join('') + '</div>';
          }
          bodyParts.push('<tr class="agy-tr-detail"><td colspan="' + colSpanTotal + '">' + detailHtml + '</td></tr>');
        }
      }
      tbodyEl.innerHTML = bodyParts.join('');

      var selAllBox = theadEl.querySelector('[data-role="select-all"]');
      if (selAllBox) selAllBox.checked = allPageSelected;

      // 6. 可选 Footer 汇总行
      var hasSummary = s.footer !== false && vCols.some(function (c) { return Boolean(c.summary); });
      if (hasSummary) {
        var fCells = [];
        if (expandable) fCells.push('<td class="agy-td-aux"></td>');
        if (selectable) fCells.push('<td class="agy-td-aux"></td>');
        vCols.forEach(function (c, fi) {
          var fVal = c.summary ? computeSummary(c, sorted) : (fi === 0 ? '<span class="agy-t-sum-lbl">' + esc((s.footer && s.footer.label) || '汇总') + '</span>' : '');
          fCells.push('<td class="agy-tf agy-align-' + resolveColAlign(c) + (fi === 0 ? ' agy-col-sticky' : '') + '">' + fVal + '</td>');
        });
        if (rowActions.length) fCells.push('<td class="agy-tf"></td>');
        tfootEl.innerHTML = '<tr class="agy-tr-foot">' + fCells.join('') + '</tr>';
      } else {
        tfootEl.innerHTML = '';
      }

      // 7. 分页器
      pagerEl.innerHTML = renderPager(state, sorted.length, pageSizeOptions);

      requestAnimationFrame(updateScrollShadows);
    }

    // ---- 事件委托（局部更新，搜索输入不重建 DOM） ----
    var searchTimer = null;
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        var val = searchInput.value;
        if (searchClear) searchClear.hidden = !val;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          state.filter = val;
          state.page = 0;
          renderBody();
        }, 120);
      });
    }
    if (searchClear) {
      searchClear.addEventListener('click', function () {
        if (!searchInput) return;
        searchInput.value = '';
        searchClear.hidden = true;
        state.filter = '';
        state.page = 0;
        renderBody();
        searchInput.focus();
      });
    }

    // Toolbar popover 切换
    Array.prototype.forEach.call(root.querySelectorAll('[data-pop]'), function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var name = btn.getAttribute('data-pop');
        var panel = root.querySelector('[data-panel="' + name + '"]');
        var willOpen = panel && panel.hidden;
        closeAllPopovers();
        if (willOpen && panel) {
          if (name === 'filter') buildFilterPanel();
          if (name === 'cols') buildColsPanel();
          panel.hidden = false;
          btn.setAttribute('aria-expanded', 'true');
        }
      });
    });

    if (filterPanel) {
      filterPanel.addEventListener('change', function (ev) {
        var sel = ev.target.closest('select[data-facet]');
        if (!sel) return;
        state.colFilters[sel.getAttribute('data-facet')] = sel.value;
        state.page = 0;
        buildFilterPanel();
        renderBody();
      });
      filterPanel.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-role="reset-filters"]')) {
          state.colFilters = {};
          state.page = 0;
          buildFilterPanel();
          renderBody();
        }
      });
    }

    if (colsPanel) {
      colsPanel.addEventListener('change', function (ev) {
        var chk = ev.target.closest('input[data-col-toggle]');
        if (!chk) return;
        var key = chk.getAttribute('data-col-toggle');
        if (chk.checked) delete state.hiddenCols[key];
        else state.hiddenCols[key] = true;
        buildColsPanel();
        renderBody();
      });
      colsPanel.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-role="reset-cols"]')) {
          state.hiddenCols = {};
          allCols.forEach(function (c) { if (c.hidden) state.hiddenCols[c.key] = true; });
          buildColsPanel();
          renderBody();
        }
      });
    }

    if (densityBtn) {
      densityBtn.addEventListener('click', function () {
        state.density = state.density === 'compact' ? 'comfortable' : 'compact';
        root.classList.toggle('is-compact', state.density === 'compact');
        if (densityLbl) densityLbl.textContent = state.density === 'compact' ? '紧凑' : '舒适';
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        exportCsv(visibleCols(), currentFiltered, s.title || 'agy-table', showToast);
      });
    }

    // 表头排序（鼠标 + 键盘 Enter/Space，Shift 支持多列排序）
    theadEl.addEventListener('click', function (ev) {
      var selAll = ev.target.closest('[data-role="select-all"]');
      if (selAll) {
        var totalPages = state.pageSize ? Math.max(1, Math.ceil(currentFiltered.length / state.pageSize)) : 1;
        var st = state.pageSize ? Math.min(state.page, totalPages - 1) * state.pageSize : 0;
        var pageRows = state.pageSize ? currentFiltered.slice(st, st + state.pageSize) : currentFiltered;
        pageRows.forEach(function (r, i) {
          var id = getRowId(r, st + i);
          if (selAll.checked) state.selected[id] = true;
          else delete state.selected[id];
        });
        renderBody();
        return;
      }
      var th = ev.target.closest('th.is-sortable');
      if (!th) return;
      toggleSort(th.getAttribute('data-sort'), ev.shiftKey);
    });
    theadEl.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var th = ev.target.closest('th.is-sortable');
      if (!th) return;
      ev.preventDefault();
      var k = th.getAttribute('data-sort');
      toggleSort(k, ev.shiftKey);
      var ths = theadEl.querySelectorAll('th.is-sortable');
      for (var i = 0; i < ths.length; i++) {
        if (ths[i].getAttribute('data-sort') === k) { ths[i].focus(); break; }
      }
    });

    // 表体事件委托（选择、展开、行动作、空状态/错误态按钮）
    tbodyEl.addEventListener('click', function (ev) {
      var expBtn = ev.target.closest('[data-exp]');
      if (expBtn) {
        var erid = expBtn.getAttribute('data-exp');
        if (state.expanded[erid]) delete state.expanded[erid];
        else state.expanded[erid] = true;
        renderBody();
        return;
      }
      var selChk = ev.target.closest('[data-sel]');
      if (selChk) {
        var srid = selChk.getAttribute('data-sel');
        if (selChk.checked) state.selected[srid] = true;
        else delete state.selected[srid];
        renderBody();
        return;
      }
      var menuTrig = ev.target.closest('[data-menu-row]');
      if (menuTrig) {
        ev.stopPropagation();
        var mrid = menuTrig.getAttribute('data-menu-row');
        var wrap = menuTrig.closest('.agy-t-act-wrap');
        var menu = wrap ? wrap.querySelector('.agy-t-act-menu') : null;
        var open = menu && menu.hidden;
        closeRowActionMenus();
        if (open && menu) {
          menu.hidden = false;
          var rect = menuTrig.getBoundingClientRect();
          var mw = menu.offsetWidth || 152;
          var mh = menu.offsetHeight || 110;
          var top = (rect.bottom + mh + 8 > window.innerHeight && rect.top - mh - 6 > 4)
            ? (rect.top - mh - 4)
            : (rect.bottom + 4);
          var left = Math.max(8, Math.min(window.innerWidth - mw - 8, rect.right - mw));
          menu.style.top = top + 'px';
          menu.style.left = left + 'px';
          menuTrig.setAttribute('aria-expanded', 'true');
          state.openMenuRow = mrid;
        }
        return;
      }
      var actBtn = ev.target.closest('[data-act-idx]');
      if (actBtn) {
        var rIdx = Number(actBtn.getAttribute('data-row-idx'));
        var aIdx = Number(actBtn.getAttribute('data-act-idx'));
        var act = rowActions[aIdx];
        var rowData = currentFiltered[rIdx];
        if (act && rowData) {
          var payload = act.action ? resolveActionPayload(act.action, { row: rowData }) : { type: 'row_action', label: act.label, row: rowData };
          postAction(payload);
          showToast('已触发：' + (act.label || '操作'));
        }
        closeRowActionMenus();
        return;
      }
      if (ev.target.closest('[data-role="clear-all-filters"]')) {
        state.filter = '';
        state.colFilters = {};
        state.page = 0;
        if (searchInput) searchInput.value = '';
        if (searchClear) searchClear.hidden = true;
        buildFilterPanel();
        renderBody();
        return;
      }
      if (ev.target.closest('[data-role="empty-action"]') && s.empty && s.empty.action) {
        postAction(s.empty.action.action || s.empty.action);
        showToast('已触发：' + (s.empty.action.label || '操作'));
        return;
      }
      if (ev.target.closest('[data-role="err-action"]') && s.error && s.error.action) {
        postAction(s.error.action.action || s.error.action);
        showToast('已触发：' + (s.error.action.label || '重试'));
      }
    });

    // 分页事件委托
    pagerEl.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-page]');
      if (!btn || btn.disabled) return;
      var p = btn.getAttribute('data-page');
      var totalPages = Math.max(1, Math.ceil(currentFiltered.length / state.pageSize));
      if (p === 'first') state.page = 0;
      else if (p === 'prev') state.page = Math.max(0, state.page - 1);
      else if (p === 'next') state.page = Math.min(totalPages - 1, state.page + 1);
      else if (p === 'last') state.page = totalPages - 1;
      renderBody();
    });
    pagerEl.addEventListener('change', function (ev) {
      var sel = ev.target.closest('[data-role="page-size"]');
      if (!sel) return;
      state.pageSize = Number(sel.value) || 20;
      state.page = 0;
      renderBody();
    });

    renderBody();
    return root;
  };

  R.echart = function (s) {
    var cfg = s.echart || s.chart || {};
    // 交给增强图表引擎（charts.js）：支持 line/area/bar/stacked/pie/donut/scatter + 悬停/图例交互
    if (window.AgyGenUICharts && typeof window.AgyGenUICharts.render === 'function') {
      var spec = {
        chart: cfg,
        data: s.data,
        title: s.title,
      };
      // 让 series 拿到稳定的 _i 索引
      var cs = spec.chart.series;
      if (Array.isArray(cs)) {
        cs = cs.map(function (se, i) { se._i = i; return se; });
        spec.chart = Object.assign({}, cfg, { series: cs });
      }
      return window.AgyGenUICharts.render(spec);
    }
    // 兜底：极简柱状
    var box = document.createElement('div');
    box.className = 'comp chart-comp';
    box.innerHTML = '<div class="hint">图表引擎未加载</div>';
    return box;
  };

  R.plot = function (s) {
    var box = document.createElement('div');
    box.className = 'comp plot-comp';
    box.innerHTML = '<div class="hint">函数绘图：' + esc(s.title || 'Plot') + '（静态预览，参数见 DSL）</div>';
    // 安全说明：eval 在沙箱禁用，plot 仅渲染 DSL 提供的采样点；若有 samples 则画折线
    var samples = s.samples;
    if (Array.isArray(samples) && samples.length) {
      var max = Math.max.apply(null, samples), min = Math.min.apply(null, samples);
      var range = (max - min) || 1;
      var pts = samples.map(function (v, i) {
        return (i / ((samples.length - 1) || 1) * 100).toFixed(1) + ',' + (24 - ((v - min) / range) * 20 - 2).toFixed(1);
      }).join(' ');
      box.innerHTML += '<svg viewBox="0 0 100 24" preserveAspectRatio="none" class="plot-svg"><polyline fill="none" stroke="var(--agy-primary)" stroke-width="1" points="' + pts + '"/></svg>';
    }
    return box;
  };

  R.progress = function (s) {
    var v = Number(s.value) || 0, max = Number(s.max) || 100;
    var pct = Math.max(0, Math.min(100, v / max * 100));
    var ring = s.variant === 'ring';
    if (ring) {
      var C = 2 * Math.PI * 26;
      var off = C * (1 - pct / 100);
      return '<div class="comp progress ring">' +
        '<svg viewBox="0 0 64 64"><circle class="track" cx="32" cy="32" r="26"/>' +
        '<circle class="progress" cx="32" cy="32" r="26" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>' +
        '<span class="ring-label">' + Math.round(pct) + '%</span>' +
        (s.label ? '<span class="progress-label">' + esc(s.label) + '</span>' : '') + '</div>';
    }
    return '<div class="comp progress">' +
      (s.label ? '<div class="progress-label">' + esc(s.label) + ' · ' + Math.round(pct) + '%</div>' : '') +
      '<div class="progress-track"><i style="width:' + pct.toFixed(1) + '%"></i></div></div>';
  };

  R.badge = function (s) {
    return '<span class="comp badge badge-' + esc(s.tone || 'info') + '">' + esc(s.label || s.text || '') + '</span>';
  };

  R.callout = function (s) {
    var tone = s.tone || 'info';
    return '<div class="comp callout callout-' + esc(tone) + '"><div class="callout-content">' + esc(s.text || s.content || '') + '</div></div>';
  };

  R.code = function (s) {
    return '<div class="comp code"><div class="code-head">' + esc(s.title || s.language || 'code') + '</div><pre><code>' + esc(s.code || s.content || '') + '</code></pre></div>';
  };

  R.diff = function (s) {
    function lines(code, cls) {
      return String(code || '').split('\n').map(function (l, i) {
        return '<div class="diff-line ' + cls + '"><span class="gutter">' + (i + 1) + '</span><span class="content">' + esc(l) + '</span></div>';
      }).join('');
    }
    return '<div class="comp diff"><div class="code-head">' + esc(s.title || 'Diff') + '</div>' +
      '<div class="diff-cols"><div class="diff-col"><div class="diff-h removed-h">− old</div>' + lines(s.oldCode, 'removed') + '</div>' +
      '<div class="diff-col"><div class="diff-h added-h">+ new</div>' + lines(s.newCode, 'added') + '</div></div></div>';
  };

  R.timeline = function (s) {
    var items = s.items || [];
    return '<div class="comp timeline">' + items.map(function (it) {
      return '<div class="tl-item"><div class="tl-dot"></div><div class="tl-body">' +
        (it.time ? '<div class="tl-time">' + esc(it.time) + '</div>' : '') +
        '<div class="tl-title">' + esc(it.title || '') + '</div>' +
        (it.desc ? '<div class="tl-desc">' + esc(it.desc) + '</div>' : '') + '</div></div>';
    }).join('') + '</div>';
  };

  R.tree = function (s) {
    function node(n, depth) {
      var hasKids = n.children && n.children.length;
      var open = n.open !== false;
      var h = '<div class="tree-node" style="padding-left:' + (depth * 16 + 8) + 'px">' +
        (hasKids ? '<span class="tree-caret">' + (open ? '▾' : '▸') + '</span>' : '<span class="tree-caret blank"></span>') +
        '<span class="tree-icon">' + (hasKids ? '📁' : '📄') + '</span><span class="tree-name">' + esc(n.name || '') + '</span></div>';
      if (hasKids && open) h += n.children.map(function (c) { return node(c, depth + 1); }).join('');
      return h;
    }
    var roots = s.nodes || s.items || [];
    return '<div class="comp tree">' + roots.map(function (n) { return node(n, 0); }).join('') + '</div>';
  };

  R.form = function (s) {
    var box = document.createElement('div');
    box.className = 'comp form';
    var fields = s.fields || [];
    box.innerHTML = (s.title ? '<div class="comp-title">' + esc(s.title) + '</div>' : '') +
      '<div class="form-body">' + fields.map(function (f) {
        var id = 'f_' + esc(f.key);
        var input;
        if (f.type === 'select') input = '<select id="' + id + '" data-key="' + esc(f.key) + '">' + (f.options || []).map(function (o) { return '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>'; }).join('') + '</select>';
        else if (f.type === 'textarea') input = '<textarea id="' + id + '" data-key="' + esc(f.key) + '" placeholder="' + esc(f.placeholder || '') + '"></textarea>';
        else if (f.type === 'checkbox') input = '<input type="checkbox" id="' + id + '" data-key="' + esc(f.key) + '">';
        else input = '<input type="' + (f.type === 'number' ? 'number' : 'text') + '" id="' + id + '" data-key="' + esc(f.key) + '" placeholder="' + esc(f.placeholder || '') + '">';
        return '<div class="form-field"><label for="' + id + '">' + esc(f.label || f.key) + '</label>' + input + '</div>';
      }).join('') + '</div><div class="form-actions"><button class="btn primary" data-submit>提交</button></div>';
    box.querySelector('[data-submit]').addEventListener('click', function () {
      var payload = {};
      Array.prototype.forEach.call(box.querySelectorAll('[data-key]'), function (el) {
        payload[el.getAttribute('data-key')] = el.type === 'checkbox' ? el.checked : el.value;
      });
      postAction({ type: 'form_submit', form: payload, action: s.submitAction || null });
      var note = box.querySelector('.form-note');
      if (!note) { note = document.createElement('div'); note.className = 'form-note'; box.appendChild(note); }
      note.textContent = '已提交（已回传给 Agent）';
    });
    return box;
  };

  R.quiz = function (s) {
    var box = document.createElement('div');
    box.className = 'comp quiz';
    var qs = s.questions || [];
    box.innerHTML = (s.title ? '<div class="comp-title">' + esc(s.title) + '</div>' : '') +
      qs.map(function (q, qi) {
        var opts = (q.options || []).map(function (o, oi) {
          return '<label class="quiz-opt"><input type="' + (q.type === 'multiple' ? 'checkbox' : 'radio') + '" name="q' + qi + '" data-q="' + qi + '" data-i="' + oi + '"><span>' + esc(o) + '</span></label>';
        }).join('');
        return '<div class="quiz-q" data-qi="' + qi + '"><div class="quiz-qt">' + (qi + 1) + '. ' + esc(q.question) + '</div><div class="quiz-opts">' + opts + '</div><div class="quiz-fb"></div></div>';
      }).join('') + '<div class="quiz-actions"><button class="btn primary" data-grade>提交答案</button><span class="quiz-score"></span></div>';
    box.querySelector('[data-grade]').addEventListener('click', function () {
      var correct = 0;
      qs.forEach(function (q, qi) {
        var picked = Array.prototype.filter.call(box.querySelectorAll('[data-q="' + qi + '"]:checked'), function (el) { return true; }).map(function (el) { return Number(el.getAttribute('data-i')); });
        var ans = Array.isArray(q.answer) ? q.answer : [q.answer];
        var ok = picked.length === ans.length && picked.every(function (p) { return ans.indexOf(p) >= 0; });
        if (ok) correct++;
        var qEl = box.querySelector('[data-qi="' + qi + '"]');
        var fb = qEl.querySelector('.quiz-fb');
        fb.textContent = ok ? '✓ 正确' : '✗ 错误' + (q.explanation ? ' — ' + q.explanation : '');
        fb.className = 'quiz-fb ' + (ok ? 'ok' : 'bad');
      });
      box.querySelector('.quiz-score').textContent = '得分：' + correct + ' / ' + qs.length;
      postAction({ type: 'quiz_submit', score: correct, total: qs.length });
    });
    return box;
  };

  R.tabs = function (s) {
    var box = document.createElement('div');
    box.className = 'comp tabs';
    var tabs = s.tabs || [];
    box.innerHTML = '<div class="tabs-list">' + tabs.map(function (t, i) {
      return '<button class="tab-btn' + (i === 0 ? ' active' : '') + '" data-i="' + i + '">' + esc(t.label) + '</button>';
    }).join('') + '</div><div class="tabs-body"></div>';
    var body = box.querySelector('.tabs-body');
    function show(i) {
      body.innerHTML = '';
      var content = tabs[i] && tabs[i].content;
      if (content) body.appendChild(render(content));
      Array.prototype.forEach.call(box.querySelectorAll('.tab-btn'), function (b, j) { b.classList.toggle('active', i === j); });
    }
    Array.prototype.forEach.call(box.querySelectorAll('.tab-btn'), function (b) {
      b.addEventListener('click', function () { show(Number(b.getAttribute('data-i'))); });
    });
    show(0);
    return box;
  };

  R.accordion = function (s) {
    var box = document.createElement('div');
    box.className = 'comp accordion';
    var items = s.items || [];
    box.innerHTML = items.map(function (it, i) {
      return '<div class="acc-item"><button class="acc-trigger" data-i="' + i + '">' + esc(it.title) + ' <span class="acc-caret">▾</span></button><div class="acc-body"></div></div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.acc-trigger'), function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-i'));
        var body = btn.nextElementSibling;
        var open = body.classList.toggle('open');
        if (open && !body.firstChild && items[i].content) body.appendChild(render(items[i].content));
      });
    });
    return box;
  };

  R.card = function (s) {
    var box = document.createElement('div');
    box.className = 'comp card';
    if (s.title) box.innerHTML = '<div class="comp-title">' + esc(s.title) + '</div>';
    var body = document.createElement('div');
    body.className = 'card-body';
    var content = s.content || (s.items ? { type: 'row', items: s.items } : null);
    if (content) body.appendChild(render(content));
    box.appendChild(body);
    return box;
  };

  R.row = function (s) {
    var box = document.createElement('div');
    box.className = 'comp row';
    (s.items || []).forEach(function (it) {
      var c = document.createElement('div');
      c.className = 'row-item';
      c.style.flex = s.grow ? '1 1 0' : '0 1 auto';
      c.appendChild(render(it));
      box.appendChild(c);
    });
    return box;
  };

  R.button = function (s) {
    var b = document.createElement('button');
    b.className = 'comp btn ' + (s.variant === 'primary' ? 'primary' : (s.variant || 'secondary'));
    b.textContent = s.label || '按钮';
    if (s.disabled) b.disabled = true;
    b.addEventListener('click', function () { postAction(s.action || { type: 'button_click', label: s.label }); });
    return b;
  };

  R.markdown = function (s) {
    // 极简 Markdown：仅处理换行与代码块，避免引入外部依赖
    var box = document.createElement('div');
    box.className = 'comp markdown';
    var text = String(s.content || s.text || '');
    box.innerHTML = '<pre class="md-text">' + esc(text) + '</pre>';
    return box;
  };

  R.image = function (s) {
    var box = document.createElement('div');
    box.className = 'comp image';
    box.innerHTML = '<img src="' + esc(s.src || '') + '" alt="' + esc(s.alt || '') + '" style="max-width:100%;border-radius:8px">';
    return box;
  };

  /* ---------- 流程图（分层车道布局，避免错位） ----------
   * DSL:
   * { type:"flow", title, lanes:[
   *     { name:"阶段一：路由判定",
   *       // 方式一：一串节点，自动用箭头连接
   *       steps:[ {k:"process",label:"拿到问题"}, {k:"decision",label:"turn_no > 1 ?"},
   *               {k:"process",label:"走深度思考",sub:"耗时 ≈ 0 ms"} ],
   *       branch:{ label:"纯内存 if 判断", to:{steps:[...]} }   // 可选分支
   *     }
   * ] }
   * 节点 k: process | decision | note | start | end
   */
  R.flow = function (s) {
    var box = document.createElement('div');
    box.className = 'comp flow';

    function nodeHtml(n) {
      var k = n.k || n.kind || 'process';
      var cls = 'flow-node flow-node--' + k;
      var inner = '<span class="flow-node-label">' + esc(n.label || n.text || '') + '</span>';
      if (n.sub) inner += '<span class="flow-node-sub">' + esc(n.sub) + '</span>';
      return '<div class="' + cls + '">' + inner + '</div>';
    }

    function stepsHtml(steps) {
      if (!Array.isArray(steps) || !steps.length) return '';
      var out = [];
      steps.forEach(function (n, i) {
        if (i > 0) {
          var prevLabel = n.edgeLabel || '';
          out.push('<div class="flow-arrow' + (prevLabel ? ' flow-arrow--labeled' : '') + '">' +
            (prevLabel ? '<span class="flow-arrow-label">' + esc(prevLabel) + '</span>' : '') +
            '<span class="flow-arrow-line"></span></div>');
        }
        out.push(nodeHtml(n));
      });
      return out.join('');
    }

    var lanes = s.lanes || [];
    var html = '';
    lanes.forEach(function (lane, li) {
      var laneTitle = lane.name ? '<div class="flow-lane-name">' + esc(lane.name) + '</div>' : '';
      var row = stepsHtml(lane.steps);
      html += '<div class="flow-lane" data-lane="' + li + '">' + laneTitle +
        '<div class="flow-track">' + row + '</div>';

      // 可选：主轨下方的分支行（如「纯内存 if 判断」走另一条路）
      if (lane.branch && lane.branch.steps) {
        html += '<div class="flow-branch">' +
          '<div class="flow-branch-head">' + esc(lane.branch.label || '分支') + '</div>' +
          '<div class="flow-track">' + stepsHtml(lane.branch.steps) + '</div>' +
          '</div>';
      }
      html += '</div>';
    });

    if (!html) html = '<div class="flow-empty">flow 缺少 lanes</div>';
    box.innerHTML = html;

    if (s.title) {
      var h = document.createElement('div');
      h.className = 'comp-title';
      h.textContent = s.title;
      box.insertBefore(h, box.firstChild);
    }
    return box;
  };

  /* ---------- 渲染入口 ---------- */
  function render(spec) {
    if (!spec || typeof spec !== 'object') return document.createTextNode('');
    var type = String(spec.type || '');
    var fn = R[type];
    if (!fn) {
      var d = document.createElement('div');
      d.className = 'comp unknown';
      d.textContent = '未知组件类型: ' + type;
      return d;
    }
    try {
      var out = fn(spec);
      // 组件渲染器既可返回 DOM 节点，也可返回 HTML 字符串；统一转成节点
      if (typeof out === 'string') {
        var box = document.createElement('div');
        box.innerHTML = out;
        var el = box.firstElementChild || box;
        // 字符串组件统一带 .comp，保证进入 widget-items 栅格时样式一致
        if (el.classList && !el.classList.contains('comp')) el.classList.add('comp');
        return el;
      }
      return out;
    }
    catch (e) {
      var er = document.createElement('div');
      er.className = 'comp error';
      er.textContent = '组件渲染失败 (' + type + '): ' + e.message;
      return er;
    }
  }

  window.AgyGenUIRender = {
    render: render,
    components: Object.keys(R),
    version: '1.2.0'
  };

  // 自动渲染：读取内联的 __AGY_SPEC__
  function boot() {
    var host = document.getElementById('agy-root');
    if (!host) return;
    var spec = window.__AGY_SPEC__;
    if (!spec) { host.innerHTML = '<div class="comp error">缺少 __AGY_SPEC__</div>'; return; }
    if (spec.title) {
      var h = document.createElement('div');
      h.className = 'widget-title';
      h.textContent = spec.title;
      host.appendChild(h);
    }
    if (spec.description) {
      var d = document.createElement('div');
      d.className = 'widget-desc';
      d.textContent = spec.description;
      host.appendChild(d);
    }
    var items = spec.items || (spec.type ? [spec] : []);
    if (!Array.isArray(items)) items = [items];
    var wrap = document.createElement('div');
    wrap.className = 'widget-items';
    items.forEach(function (it) { wrap.appendChild(render(it)); });
    host.appendChild(wrap);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
