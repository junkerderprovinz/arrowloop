(() => {
  const G = window.ALG, F = window.ALF, D = window.ALD;
  G.IconCloud = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.5 19A5.5 5.5 0 0 1 6.1 8 7 7 0 0 1 19.5 9.9 4.6 4.6 0 0 1 18.5 19Z"/></svg>';
  const VARIANTS = [['a', 'Eigene Ansicht'], ['b', 'Im Konflikt aufgeklappt'], ['c', 'Nebeneinander']];
  const KEYS = D.conflicts.map((c) => c.key);
  const byKey = (k) => D.conflicts.find((c) => c.key === k);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const g = (name, size = 18) => (G[name] || '').replace(/^<svg /, `<svg width="${size}" height="${size}" `);
  const INFO_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.3"/><circle cx="8" cy="4.6" r=".9" fill="currentColor"/><path d="M8 7v4.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  const quiet = (html) => html.replace(/data-act=/g, 'data-ref=');

  const S = { v: 'a', s: 'text' };
  let P, W, moved = false;
  const fresh = () => {
    const c = byKey(S.s);
    P = { sheet: true, cmp: true, open: true, folds: new Set(), pic: c.newer, tab: c.newer, only: false, toast: '' };
    W = { open: true, folds: new Set(), only: false, toast: '' };
    moved = true;
  };

  /* Line diff */
  const lcs = (a, b, same = (x, y) => x === y) => {
    const n = a.length, m = b.length, T = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i][j] = same(a[i], b[j]) ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
    const ops = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (same(a[i], b[j])) { ops.push({ t: 'eq', i, j }); i++; j++; }
      else if (T[i + 1][j] >= T[i][j + 1]) ops.push({ t: 'del', i: i++ });
      else ops.push({ t: 'add', j: j++ });
    }
    while (i < n) ops.push({ t: 'del', i: i++ });
    while (j < m) ops.push({ t: 'add', j: j++ });
    return ops;
  };
  // The words that differ in two lines that replace each other.
  const words = (a, b) => {
    const x = a.split(/(\s+)/), y = b.split(/(\s+)/), ops = lcs(x, y);
    let l = '', r = '';
    for (const o of ops) {
      if (o.t === 'eq') { l += esc(x[o.i]); r += esc(y[o.j]); }
      else if (o.t === 'del') l += /^\s+$/.test(x[o.i]) ? esc(x[o.i]) : `<em>${esc(x[o.i])}</em>`;
      else r += /^\s+$/.test(y[o.j]) ? esc(y[o.j]) : `<em>${esc(y[o.j])}</em>`;
    }
    return [l, r];
  };
  const blocksOf = (c) => {
    const a = c.text.left.split('\n'), b = c.text.right.split('\n'), out = [];
    for (const o of lcs(a, b)) {
      const last = out[out.length - 1];
      if (o.t === 'eq') {
        const line = { l: o.i + 1, r: o.j + 1, html: esc(a[o.i]) };
        if (last?.eq) last.eq.push(line); else out.push({ eq: [line] });
      } else {
        const blk = last && !last.eq ? last : (out.push({ del: [], add: [] }), out[out.length - 1]);
        if (o.t === 'del') blk.del.push({ l: o.i + 1, html: esc(a[o.i]), raw: a[o.i] });
        else blk.add.push({ r: o.j + 1, html: esc(b[o.j]), raw: b[o.j] });
      }
    }
    for (const blk of out) if (!blk.eq) for (let k = 0; k < Math.min(blk.del.length, blk.add.length); k++) [blk.del[k].html, blk.add[k].html] = words(blk.del[k].raw, blk.add[k].raw);
    return out;
  };
  const same = (n) => (n === 1 ? '1 gleiche Zeile' : `${n} gleiche Zeilen`);
  // Splits a run of equal lines into what shows and what folds away, keeping ctx lines next to each change.
  const foldRun = (lines, first, last, ctx) => {
    const head = first ? 0 : ctx, tail = last ? 0 : ctx;
    if (lines.length - head - tail < 3) return [lines];
    return [lines.slice(0, head), lines.slice(head, lines.length - tail), lines.slice(lines.length - tail)];
  };
  const blank = (h) => h || '&#160;';
  const foldBtn = (id, n, open) => `<button type="button" class="dl-fold" data-act="fold" data-f="${id}" aria-expanded="${open}">${g('IconExpand', 14)}<span>${open ? 'Gleiche Zeilen einklappen' : same(n)}</span></button>`;

  /* One column of line numbers on the phone, two on the web. */
  const unified = (c, folds, ns, o = {}) => {
    const B = blocksOf(c), ctx = o.ctx ?? 2;
    const row = (cls, l, r, html) => `<div class="dl-row ${cls}">${o.two ? `<span class="dl-n">${l ?? ''}</span><span class="dl-n">${r ?? ''}</span>` : `<span class="dl-n">${l ?? r ?? ''}</span>`}<span class="dl-t">${blank(html)}</span></div>`;
    return B.map((blk, bi) => {
      if (!blk.eq) return blk.del.map((x) => row('del', x.l, null, x.html)).join('') + blk.add.map((x) => row('add', null, x.r, x.html)).join('');
      const parts = foldRun(blk.eq, bi === 0, bi === B.length - 1, ctx), id = `${ns}-${bi}`;
      const lines = (list) => list.map((x) => row('', x.l, x.r, x.html)).join('');
      if (parts.length === 1) return lines(parts[0]);
      const open = folds.has(id);
      return lines(parts[0]) + foldBtn(id, parts[1].length, open) + (open ? lines(parts[1]) : '') + lines(parts[2]);
    }).join('');
  };
  /* Rows for two columns that scroll together: a line missing on one side leaves a hatched gap there. */
  const split = (c, folds, ns, only) => {
    const B = blocksOf(c), rows = [];
    B.forEach((blk, bi) => {
      if (!blk.eq) {
        for (let k = 0; k < Math.max(blk.del.length, blk.add.length); k++) rows.push({ l: blk.del[k] ? { n: blk.del[k].l, html: blk.del[k].html, cls: 'del' } : null, r: blk.add[k] ? { n: blk.add[k].r, html: blk.add[k].html, cls: 'add' } : null });
        return;
      }
      const eq = (x) => rows.push({ l: { n: x.l, html: x.html, cls: '' }, r: { n: x.r, html: x.html, cls: '' } });
      const parts = only ? foldRun(blk.eq, bi === 0, bi === B.length - 1, 1) : [blk.eq];
      if (parts.length === 1) return parts[0].forEach(eq);
      const id = `${ns}-${bi}`, open = folds.has(id);
      parts[0].forEach(eq);
      rows.push({ fold: id, n: parts[1].length, open });
      if (open) parts[1].forEach(eq);
      parts[2].forEach(eq);
    });
    return rows;
  };
  const column = (rows, side) => rows.map((r) => {
    if (r.fold) return foldBtn(r.fold, r.n, r.open);
    const x = r[side === 'left' ? 'l' : 'r'];
    return x ? `<div class="dl-row ${x.cls}"><span class="dl-n">${x.n}</span><span class="dl-t">${blank(x.html)}</span></div>` : '<div class="dl-row fill" aria-label="Fehlt auf dieser Seite"><span class="dl-n"></span><span class="dl-t">&#160;</span></div>';
  }).join('');

  /* Phone */
  const pBtn = (label, glyph, act, o = {}) => `<button type="button" class="btn ${o.cls || ''}"${o.part ? ` data-part="${o.part}"` : ''} data-act="${act}"${o.v ? ` data-v="${o.v}"` : ''}${o.pressed !== undefined ? ` aria-pressed="${o.pressed}"` : ''}${o.expanded !== undefined ? ` aria-expanded="${o.expanded}"` : ''}>${g(glyph, 18)}<span>${esc(label)}</span></button>`;
  const pInf = (text) => `<button type="button" class="inf" data-act="bubble" data-info="${esc(text)}" aria-label="Erklärung">${INFO_SVG}</button>`;
  const badge = (label, tone = '') => `<span class="badge ${tone}">${esc(label)}</span>`;
  const pair = (label, value, differs) => `<div class="pair"><span class="lb">${esc(label)}</span><span class="val">${differs ? `<mark>${esc(value)}</mark>` : esc(value)}</span></div>`;
  const SIDE = { left: { name: 'Dieses Telefon', short: 'Telefon', keep: 'Telefon behalten', glyph: 'IconKeepLeft', tab: 'IconPhone' }, right: { name: 'Wolke', short: 'Wolke', keep: 'Wolke behalten', glyph: 'IconKeepRight', tab: 'IconCloud' } };
  const differs = (c, f) => c.left[f] !== c.right[f];
  const where = (c, side) => (side === 'left' ? `<span class="way">${g('WayPhone', 16)}<span>${esc(c.places.phone)}</span></span>` : `<span class="way">${G.WayCloud}<span>${esc(c.places.right)}</span></span>`);
  const LIMIT_TIP = `ArrowLoop vergleicht Dateien bis ${D.LIMIT} Zeile für Zeile. Diese hat auf beiden Seiten über 800 MB.`;
  const PDF_TIP = 'Eine PDF lässt sich nicht Zeile für Zeile vergleichen. An der Prüfsumme siehst du, ob der Inhalt gleich ist.';
  const SUM_TIP = 'Die Prüfsumme wird aus dem ganzen Inhalt berechnet. Weicht sie ab, ist mindestens ein Byte anders.';
  const FETCH_TIP = 'Zum Vergleichen holt ArrowLoop die Fassung von Wolke kurz aufs Telefon und löscht sie danach wieder.';
  const unknown = (v) => v || 'nicht bekannt';

  const pNotice = (c) => (c.kind === 'large'
    ? `<div class="pnote warn">${g('IconWarning', 20)}<span><b>Zu groß zum Vergleichen.</b> Du siehst nur die Eckdaten.</span>${pInf(LIMIT_TIP)}</div>`
    : c.kind === 'binary' ? `<div class="pnote">${g('IconInfo', 20)}<span>Für PDF gibt es nur die Eckdaten.</span>${pInf(PDF_TIP)}</div>` : '');
  const pState = () => `<div class="pstate">${badge('Inhalt verschieden', 'warn')}${pInf(SUM_TIP)}</div>`;
  const pFacts = (c, rows) => {
    const cells = rows.map(([label, f, l, r]) => `<span class="lb">${label}</span><span class="fv">${(f ? differs(c, f) : l !== r) ? `<mark>${esc(l)}</mark>` : esc(l)}</span><span class="fv">${(f ? differs(c, f) : l !== r) ? `<mark>${esc(r)}</mark>` : esc(r)}</span>`).join('');
    return `<div class="pfacts"><span></span><b>Telefon${c.newer === 'left' ? ' ' + badge('Neuer', 'accent') : ''}</b><b>Wolke${c.newer === 'right' ? ' ' + badge('Neuer', 'accent') : ''}</b>${cells}</div>`;
  };
  const factRows = (c, plat, full) => [
    ...(full ? [['Größe', 'size', c.left.size, c.right.size], ['Geändert', 'short', c.left.short, c.right.short]] : []),
    ['Prüfsumme', 'sum', c.left.sum, c.right.sum],
    ['Geändert von', null, unknown(c.left.by[plat]), unknown(c.right.by[plat])],
  ];
  const legendP = () => '<div class="legend dlleg"><span><i class="del"></i>Nur auf diesem Telefon</span><span><i class="add"></i>Nur auf Wolke</span></div>';

  const pPicture = (c, big) => {
    const fig = (side) => `<figure class="pfig"><img src="${c[side].pic}" alt="${esc(SIDE[side].name)}: ${esc(c.file)}"><figcaption>${esc(SIDE[side].short)}</figcaption></figure>`;
    if (!big) return `<div class="pthumbs">${['left', 'right'].map((s) => `<div>${fig(s)}<span class="sb">${esc(c[s].dims)} · ${esc(c[s].size)}</span></div>`).join('')}</div>`;
    const seg = `<div class="seg" role="radiogroup" aria-label="Fassung">${['left', 'right'].map((s) => `<button type="button" role="radio" aria-checked="${P.pic === s}" data-act="p-pic" data-v="${s}">${g(SIDE[s].tab, 16)}${esc(SIDE[s].short)}</button>`).join('')}</div>`;
    const s = P.pic;
    return `${seg}<div class="picswipe" data-ks="p-swipe" data-swipe>${fig('left')}${fig('right')}</div><div class="pdots" aria-hidden="true"><i class="${s === 'left' ? 'on' : ''}"></i><i class="${s === 'right' ? 'on' : ''}"></i></div>
      <section class="card pcard">${pair('Maße', c[s].dims, differs(c, 'dims'))}${pair('Größe', c[s].size, true)}${pair('Geändert', c[s].mod, true)}${pair('Geändert von', unknown(c[s].by.phone), true)}</section>`;
  };

  const aView = (c) => {
    let body;
    if (c.kind === 'text') body = `${legendP()}<section class="card dlcard"><div class="dl">${unified(c, P.folds, 'pa')}</div></section>`;
    else if (c.kind === 'picture') body = pPicture(c, true);
    else body = `${pNotice(c)}<section class="card pcard">${pFacts(c, factRows(c, 'phone', true))}${pState()}</section>`;
    const keep = ['left', 'both', 'right'].map((s) => pBtn(s === 'both' ? 'Beide' : SIDE[s].short, s === 'both' ? 'IconKeepBoth' : SIDE[s].glyph, 'p-keep', { cls: `key${c.newer === s ? ' primary' : ''}`, v: s })).join('');
    return `<main class="view cmpview" data-ks="p-cmp" data-part="a-phone-compare"><header class="subhead"><button type="button" class="icon" data-act="p-back" aria-label="Zurück">${g('IconBack', 20)}</button><h1>${esc(c.file)}</h1><span class="tools">${pInf(FETCH_TIP)}</span></header>
      <p class="why top">${esc(c.job)} · ${esc(c.folder)}</p>${body}</main>
      <div class="shell keepbar" data-part="a-phone-keep"><p class="small">Welche Fassung bleibt?</p><div class="keeps">${keep}</div></div>`;
  };

  const well = (c, side, extra = '') => {
    const newer = c.newer === side;
    return `<section class="well ${newer ? 'newer' : ''}"><div class="wellhead"><h3>${SIDE[side].name}</h3>${newer ? badge('Neuer', 'accent') : ''}</div>${where(c, side)}
      ${pair('Größe', c[side].size, differs(c, 'size'))}${pair('Geändert', c[side].mod, differs(c, 'mod'))}${pair('Heißt jetzt', c[side].name, differs(c, 'name'))}${extra}
      ${pBtn(SIDE[side].keep, SIDE[side].glyph, 'p-keep', { cls: `key wide${newer ? ' primary' : ''}`, v: side })}</section>`;
  };

  const bInline = (c) => {
    let body = '';
    if (P.open) {
      if (c.kind === 'text') body = `${legendP()}<div class="dl dlbox">${unified(c, P.folds, 'pb', { ctx: 1 })}</div>`;
      else if (c.kind === 'picture') body = pPicture(c, false);
      else body = `${pNotice(c)}<div class="pcard flat">${pFacts(c, factRows(c, 'phone', false))}${pState()}</div>`;
    }
    return `<section class="cmpb" data-part="b-phone-compare">${pBtn(P.open ? 'Unterschiede ausblenden' : 'Unterschiede zeigen', 'Compare', 'p-btoggle', { cls: 'key wide', expanded: P.open })}${body ? `<div class="cmpb-body">${body}</div>` : ''}</section>`;
  };

  const cTabs = (c) => {
    const s = P.tab, rows = c.kind === 'text' ? split(c, P.folds, 'pc', P.only) : null;
    let content = '';
    if (c.kind === 'text') content = `<div class="dl nowrap cpane" data-ks="p-cpane">${column(rows, s)}</div>`;
    else if (c.kind === 'picture') content = `<figure class="pfig cpic"><img src="${c[s].pic}" alt="${esc(SIDE[s].name)}: ${esc(c.file)}"></figure>${pair('Maße', c[s].dims, differs(c, 'dims'))}`;
    else content = `${pNotice(c)}${pair('Prüfsumme', c[s].sum, true)}${pair('Geändert von', unknown(c[s].by.phone), c.left.by.phone !== c.right.by.phone)}${pState()}`;
    const tabs = `<div class="seg tabs" role="tablist" aria-label="Fassung">${['left', 'right'].map((x) => `<button type="button" role="tab" aria-selected="${s === x}" aria-checked="${s === x}" data-act="p-tab" data-v="${x}">${g(SIDE[x].tab, 16)}${esc(SIDE[x].short)}${c.newer === x ? '<span class="newdot" aria-label="Neuer"></span>' : ''}</button>`).join('')}</div>`;
    const only = c.kind === 'text' ? `<div class="frow onlyrow"><span class="lb">Nur Unterschiede</span><button type="button" class="sw" role="switch" aria-checked="${P.only}" aria-label="Nur Unterschiede" data-act="p-only"><i></i></button></div>` : '';
    return `<section class="cmpc" data-part="c-phone-compare">${tabs}${only}${c.kind === 'text' ? legendP() : ''}${well(c, s, content)}</section>`;
  };

  const phoneSheet = (c) => {
    const v = S.v;
    let mid;
    if (v === 'a') mid = `${pBtn('Vergleichen', 'Compare', 'p-open', { cls: 'key wide cmpbtn', part: 'a-phone-open' })}${well(c, 'left')}${well(c, 'right')}`;
    else if (v === 'b') mid = `${well(c, 'left')}${well(c, 'right')}${bInline(c)}`;
    else mid = `${pBtn('Vergleichen', 'Compare', 'p-ctoggle', { cls: `key wide cmpbtn${P.open ? ' primary' : ''}`, part: 'c-phone-open', pressed: P.open })}${P.open ? cTabs(c) : well(c, 'left') + well(c, 'right')}`;
    return `<div class="sheets"><div class="scrim" data-act="p-close"></div><section class="sheet${seen.sheet ? '' : ' in'}" data-part="${v}-phone-sheet" aria-label="${esc(c.file)}"><div class="shead"><span class="grip"></span><h2>${esc(c.file)}</h2></div>
      <div class="sbody" data-ks="p-sbody">${`<p class="why top">${esc(c.job)} · ${esc(c.folder)}</p><p class="prose">${D.WHY[c.why]}</p>`}${mid}<p class="why mid">Die andere Fassung kommt in den Papierkorb.</p></div>
      <div class="sfoot">${pBtn('Abbrechen', 'IconClose', 'p-close')}${pBtn('Beide Dateien behalten', 'IconKeepBoth', 'p-keep', { v: 'both' })}</div></section></div>`;
  };

  const phoneList = () => {
    const cards = D.conflicts.map((c) => `<button type="button" class="card tap" data-part="konflikt-${c.key}" data-act="p-card" data-k="${c.key}"><span class="tile">${g('Conflict', 22)}</span><span class="tx"><span class="nm">${esc(c.file)}</span><span class="sb">${esc(c.job)} · ${esc(c.folder)}</span><span class="sb">Neuer auf ${c.newer === 'left' ? 'diesem Telefon' : 'Wolke'}</span></span><span class="chev">${g('Chev', 16)}</span></button>`).join('');
    const nav = quiet(F.nav).replace(/Konflikte, 2/, 'Konflikte, 4').replace(/(aria-current="page"[^>]*>[\s\S]*?<span class="cnt">)2</, '$14<');
    return `<main class="view hasfab" data-ks="p-list"><header class="apphead"><img class="mark" src="al-logo.png" alt=""><h1>Konflikte</h1>${quiet(F.tools)}</header><div class="joblist" data-part="konfliktliste">${cards}</div></main>
      <div class="shell">${nav}</div><div class="fabs"><button type="button" class="fab" aria-label="Aktionen">${F.fab}</button></div>`;
  };

  // A sheet or window slides in when it appears, not again on every change inside it.
  const seen = { sheet: false, win: false };
  const renderPhone = () => {
    const c = byKey(S.s);
    const full = S.v === 'a' && P.sheet && P.cmp;
    const toast = P.toast ? `<div class="toasts" aria-live="polite"><div class="toast">${esc(P.toast)}</div></div>` : '';
    return F.statusbar + (full ? aView(c) : phoneList() + (P.sheet ? phoneSheet(c) : '')) + '<div class="pops"></div>' + toast;
  };

  /* Web */
  const hue = (i) => { const n = i % 8; return `--item-hue: var(--rb-${n}); --item-hue-ink: var(--rb-ink-${n}); --item-hue-soft: color-mix(in srgb, var(--rb-${n}) 22%, transparent); --item-hue-wash: color-mix(in srgb, var(--rb-${n}) 16%, transparent); --item-hue-badge: color-mix(in srgb, var(--rb-${n}) 50%, transparent); --item-hue-glyph: light-dark(oklab(from var(--rb-${n}) min(l, var(--ink-l-light)) calc(a * min(1, var(--ink-l-light) / l)) calc(b * min(1, var(--ink-l-light) / l))), oklab(from var(--rb-${n}) max(l, var(--ink-l-dark)) calc(a * min(1, (1 - var(--ink-l-dark)) / (1 - l))) calc(b * min(1, (1 - var(--ink-l-dark)) / (1 - l))))); --item-hue-ring: var(--item-hue-glyph); --item-hue-raised: var(--rb-raised-${n}, var(--rb-${n}));`; };
  const wBtn = (label, glyph, act, o = {}) => `<button data-glim="Button" type="button" class="glim-btn glim-btn-${o.size || 'md'} ${o.accent ? 'glim-btn--accent' : 'glim-btn-neutral glim-btn--neutral'} ${o.cls || ''}"${o.part ? ` data-part="${o.part}"` : ''} data-act="${act}"${o.k ? ` data-k="${o.k}"` : ''}${o.v ? ` data-v="${o.v}"` : ''}${o.pressed !== undefined ? ` aria-pressed="${o.pressed}"` : ''}${o.expanded !== undefined ? ` aria-expanded="${o.expanded}"` : ''}><span class="glim-btn-glyph">${g(glyph, 16)}</span><span class="glim-btn-label">${esc(label)}</span></button>`;
  const wBadge = (label, tone) => `<span class="glim-badge glim-badge--medium glim-badge--${tone}">${esc(label)}</span>`;
  const wInf = (text) => `<span data-glim="InfoBubble" class="glim-info-icon winf" role="img" tabindex="0" aria-label="${esc(text)}" data-act="bubble" data-info="${esc(text)}">${INFO_SVG}</span>`;
  const WSIDE = { left: 'Linke Seite', right: 'Rechte Seite' };
  const mark = (v, on) => (on ? `<mark class="glim-conflict-differs">${esc(v)}</mark>` : esc(v));
  const legendW = () => '<div class="wlegend"><span><i class="del"></i>Nur links</span><span><i class="add"></i>Nur rechts</span></div>';
  const wNotice = (c) => (c.kind === 'large' ? `<div class="wnote warn">${g('IconWarning', 18)}<span><b>Zu groß zum Vergleichen.</b> Du siehst nur die Eckdaten.</span>${wInf(LIMIT_TIP)}</div>`
    : c.kind === 'binary' ? `<div class="wnote">${g('IconInfo', 18)}<span>Für PDF gibt es nur die Eckdaten.</span>${wInf(PDF_TIP)}</div>` : '');
  const wState = () => `<div class="wstate">${wBadge('Inhalt verschieden', 'warn')}${wInf(SUM_TIP)}</div>`;
  const wTable = (c, rows) => `<table class="wfacts"><thead><tr><th></th>${['left', 'right'].map((s) => `<th><span class="glim-eyebrow">${WSIDE[s]}</span><span class="wplace">${esc(c.places[s])}</span>${c.newer === s ? wBadge('Neuer', 'ok') : ''}</th>`).join('')}</tr></thead><tbody>${rows.map(([label, f, l, r]) => { const on = f ? differs(c, f) : l !== r; return `<tr><th scope="row">${label}</th><td>${mark(l, on)}</td><td>${mark(r, on)}</td></tr>`; }).join('')}</tbody></table>`;
  const wFactRows = (c, full) => [
    ...(full ? [['Größe', 'size', c.left.size, c.right.size], ['Geändert', 'mod', c.left.mod, c.right.mod]] : []),
    ['Prüfsumme', 'sum', c.left.sum, c.right.sum],
    ['Geändert von', null, unknown(c.left.by.web), unknown(c.right.by.web)],
  ];
  const wFig = (c, s) => `<figure class="wfig"><img src="${c[s].pic}" alt="${WSIDE[s]}: ${esc(c.file)}"><figcaption><b>${WSIDE[s]}</b><span>${esc(c[s].dims)} · ${mark(c[s].size, true)}</span></figcaption></figure>`;

  const wSides = (c, sel) => {
    const cOn = S.v === 'c' && sel && W.open;
    const rows = cOn && c.kind === 'text' ? split(c, W.folds, 'wc', W.only) : null;
    const side = (s) => {
      const v = c[s], newer = c.newer === s;
      let extra = '', pane = '';
      if (cOn && c.kind === 'text') pane = `<div class="dl nowrap cmp-pane" data-ks="w-cpane-${s}" data-sync="c">${column(rows, s)}</div>`;
      if (cOn && c.kind === 'picture') pane = `<figure class="wfig cfig"><img src="${v.pic}" alt="${WSIDE[s]}: ${esc(c.file)}"></figure>`;
      if (cOn && (c.kind === 'binary' || c.kind === 'large')) extra = `<dt>Prüfsumme</dt><dd>${mark(v.sum, true)}</dd><dt>Geändert von</dt><dd>${mark(unknown(v.by.web), c.left.by.web !== c.right.by.web)}</dd>`;
      if (cOn && c.kind === 'picture') extra = `<dt>Maße</dt><dd>${mark(v.dims, differs(c, 'dims'))}</dd>`;
      return `<section data-side="${s}" class="glim-conflict-side${newer ? ' glim-conflict-side--newer' : ''}"><div class="glim-conflict-holds"><div class="glim-conflict-head"><span class="glim-eyebrow">${WSIDE[s]}</span><div class="glim-conflict-place-row"><span dir="ltr" class="glim-conflict-place">${esc(c.places[s])}</span>${newer ? wBadge('Neuer', 'ok') : ''}</div></div>
        <dl class="glim-conflict-values"><dt>Größe</dt><dd>${mark(v.size, differs(c, 'size'))}</dd><dt>Geändert</dt><dd>${mark(v.mod, differs(c, 'mod'))}</dd><dt>Heißt jetzt</dt><dd dir="ltr" class="glim-conflict-name">${esc(v.name)}</dd>${extra}</dl>${pane}</div>
        ${wBtn('Diese behalten', s === 'left' ? 'IconKeepLeft' : 'IconKeepRight', 'w-keep', { accent: newer, cls: 'glim-conflict-keep', k: c.key, v: s })}</section>`;
    };
    const bar = cOn ? `<div class="cmp-c-bar">${c.kind === 'text' ? legendW() : ''}${wNotice(c)}${c.kind === 'text' ? `<span data-glim="Toggle" class="glim-toggle"><span class="glim-toggle-label">Nur Unterschiede</span><button type="button" role="switch" aria-checked="${W.only}" aria-label="Nur Unterschiede" class="glim-toggle-track" data-act="w-only"><span class="glim-toggle-thumb"></span></button></span>` : ''}</div>` : '';
    return `${bar}<div class="glim-conflict-sides${cOn ? ' cmp-c' : ''}"${cOn ? ' data-part="c-web-compare"' : ''}>${side('left')}${side('right')}</div>`;
  };

  const wInline = (c, sel) => {
    const open = sel && W.open;
    let body = '';
    if (open) {
      if (c.kind === 'text') body = `${legendW()}<div class="dl wdl">${unified(c, W.folds, 'wb', { two: true, ctx: 1 })}</div>`;
      else if (c.kind === 'picture') body = `<div class="wpics">${wFig(c, 'left')}${wFig(c, 'right')}</div>`;
      else body = `${wNotice(c)}${wTable(c, wFactRows(c, false))}${wState()}`;
    }
    return `<div class="cmp-b"${sel ? ' data-part="b-web-inline"' : ''}>${wBtn(open ? 'Unterschiede ausblenden' : 'Unterschiede zeigen', 'Compare', 'w-btoggle', { size: 'sm', k: c.key, expanded: open })}${body ? `<div class="cmp-b-body">${body}</div>` : ''}</div>`;
  };

  const wCard = (c, i) => {
    const sel = c.key === S.s, v = S.v;
    const cmpBtn = v === 'b' ? '' : wBtn('Vergleichen', 'Compare', 'w-cmp', { size: 'sm', k: c.key, accent: v === 'c' && sel && W.open, pressed: v === 'c' ? sel && W.open : undefined, part: sel ? `${v}-web-open` : undefined });
    return `<li data-card="${c.key}"><div data-glim="Card" class="glim-panel glim-notch-card glim-hue" style="${hue(i + 1)}" data-part="w-konflikt-${c.key}"><div class="flex min-w-0 flex-col gap-4">
      <div class="flex flex-col gap-1"><div class="whead"><span dir="ltr" class="font-mono text-section font-semibold text-stone-text wpath">${esc(c.folder + '/' + c.file)}</span><span class="shrink-0 text-subline text-stone-textMuted">${esc(c.job)} · Gefunden ${esc(c.found)}</span>${cmpBtn}</div><p class="text-body text-stone-textSub">${D.WHY[c.why]}</p></div>
      <div data-glim="ConflictSides" class="glim-conflict">${wSides(c, sel)}${v === 'b' ? wInline(c, sel) : ''}<div class="glim-conflict-both">${wBtn('Beide Dateien behalten', 'IconKeepBoth', 'w-keep', { k: c.key, v: 'both' })}<span class="glim-conflict-trash">Die andere Fassung kommt in den Papierkorb.</span></div></div></div></div></li>`;
  };

  const aWindow = (c) => {
    let body;
    if (c.kind === 'text') body = `<div class="dl wdl awdl">${unified(c, W.folds, 'wa', { two: true })}</div>`;
    else if (c.kind === 'picture') body = `<div class="wpics big">${wFig(c, 'left')}${wFig(c, 'right')}</div>`;
    else body = `${wNotice(c)}${wTable(c, wFactRows(c, true))}${wState()}`;
    const keep = [wBtn('Linke Fassung behalten', 'IconKeepLeft', 'w-keep', { accent: c.newer === 'left', k: c.key, v: 'left' }), wBtn('Beide Dateien behalten', 'IconKeepBoth', 'w-keep', { k: c.key, v: 'both' }), wBtn('Rechte Fassung behalten', 'IconKeepRight', 'w-keep', { accent: c.newer === 'right', k: c.key, v: 'right' })].join('');
    return `<div class="glim-modal-backdrop awback${seen.win ? ' still' : ''}" data-act="w-close-back"><div data-glim="Window" class="glim-modal-card glim-window glim-window--wide awin" role="region" aria-label="Vergleichen: ${esc(c.file)}" data-part="a-web-compare">
      <h2 class="glim-window-title"><span class="glim-badge glim-badge--heading glim-badge--solid glim-badge--wrap glim-badge--notch glim-badge--notch-placed glim-badge--inset-5">Vergleichen</span></h2>
      <div class="glim-modal-body glim-window-body awbody"><div class="awhead"><span dir="ltr" class="font-mono text-section font-semibold text-stone-text wpath">${esc(c.folder + '/' + c.file)}</span><span class="text-subline text-stone-textMuted">${esc(c.job)} · Gefunden ${esc(c.found)}</span></div>
        ${c.kind === 'text' ? `<div class="awcols"><span class="glim-eyebrow">${WSIDE.left}: ${esc(c.places.left)}</span><span class="glim-eyebrow">${WSIDE.right}: ${esc(c.places.right)}</span>${legendW()}</div>` : ''}
        <div class="awscroll" data-ks="w-a">${body}</div></div>
      <div class="glim-modal-foot awfoot"><div class="glim-window-start">${wBtn('Schließen', 'IconClose', 'w-close')}</div><div class="glim-window-actions">${keep}</div></div></div></div>`;
  };

  const renderWeb = () => {
    const labels = ['Übersicht', 'Aufträge', 'Konflikte', 'Anomalien', 'Papierkorb', 'Verlauf', 'Einstellungen'];
    const navA = (n, i) => `<a class="glim-hue glim-hue-icon glim-nav-row relative flex w-full items-center rounded-[var(--radius-pill)] px-3 py-2.5 select-none group gap-3 ${i === 2 ? 'glim-active' : 'text-[var(--sidebar-text)]'}" style="${n.style}"${i === 2 ? ' aria-current="page"' : ''}>${n.svg}<span class="flex-1 text-start">${labels[i]}</span>${i === 2 ? '<span class="glim-nav-count glim-num inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[var(--radius-pill)] px-1.5 text-meta font-semibold leading-none">4</span>' : ''}</a>`;
    const nav = F.webNav.map(navA);
    const count = (k) => D.conflicts.filter((c) => (k === 'all' ? true : k === 'other' ? false : c.why === k)).length;
    const tiles = [['Alle Konflikte', 'all'], ['Beidseitig geändert', 'changedBoth'], ['Beidseitig neu', 'appearedDiffer'], ['Andere', 'other']].map(([label, k], i) => `<button type="button" aria-pressed="${i === 0}" class="glim-hue glim-hue-icon grid min-w-max flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 rounded-card px-3 py-2 text-start ${i === 0 ? 'glim-active al-chosen' : 'bg-stone-surface2 text-stone-text'}" style="${hue(i)}"><span class="row-span-2 flex wtileg" aria-hidden="true">${F.webTiles[i]}</span><span class="truncate text-body leading-5 font-semibold">${label}</span><span class="glim-num truncate text-meta leading-4 opacity-75">Warten auf dich: ${count(k)}</span></button>`).join('');
    const head = `<div class="px-5"><div role="row" class="flex items-center gap-x-3 border-b border-stone-border/60 pb-1.5"><div class="flex min-w-0 flex-1 items-center gap-0.5"><span class="flex items-center gap-1 text-meta font-medium text-stone-text">Datei${F.webSortUp}</span></div><div class="flex shrink-0 items-center gap-0.5"><span class="text-meta font-medium text-stone-textMuted">Auftrag</span><span class="grid h-5 w-5 place-items-center text-stone-textMuted">${F.webFilter}</span></div><div class="flex shrink-0 items-center justify-end"><span class="text-meta font-medium text-stone-textMuted">Gefunden</span></div></div></div>`;
    const toast = W.toast ? `<div class="wtoast" role="status">${g('IconCheck', 16)}<span>${esc(W.toast)}</span></div>` : '';
    return `<div class="glim-shell bg-stone-ground wshell"><aside data-nav-rail="true" class="glim-sidebar flex h-full shrink-0 flex-col overflow-x-hidden overflow-y-auto w-56"><div class="flex flex-col items-center gap-2 px-4 py-6">${F.webLogo}<span class="al-wordmark text-xl font-semibold tracking-tight text-stone-text">ArrowLoop</span></div><nav class="flex flex-1 flex-col gap-1 p-3">${nav.slice(0, 6).join('')}</nav><div class="flex flex-col gap-1 p-3">${nav[6]}</div></aside>
      <main class="wmain" data-ks="w-main"><div class="wpage"><div class="glim-card p-3"><div class="flex flex-wrap gap-2">${tiles}</div></div><div class="flex flex-col gap-3">${head}<ul class="wcards">${D.conflicts.map(wCard).join('')}</ul></div></div></main></div>
      ${S.v === 'a' && W.open ? aWindow(byKey(S.s)) : ''}<div class="wpops"></div>${toast}`;
  };

  /* Rendering keeps every scroll position marked with data-ks. */
  const phoneEl = document.getElementById('new-root'), webEl = document.getElementById('web-root');
  const render = () => {
    const kept = {};
    for (const el of document.querySelectorAll('[data-ks]')) kept[el.dataset.ks] = [el.scrollTop, el.scrollLeft];
    phoneEl.innerHTML = renderPhone();
    webEl.innerHTML = renderWeb();
    seen.sheet = !!phoneEl.querySelector('.sheet');
    seen.win = !!webEl.querySelector('.awin');
    if (moved) {
      moved = false;
      for (const k of Object.keys(kept)) if (k !== 'w-main' && k !== 'p-list') delete kept[k];
    }
    for (const el of document.querySelectorAll('[data-ks]')) { const k = kept[el.dataset.ks]; if (k) { el.scrollTop = k[0]; el.scrollLeft = k[1]; } }
    wire();
    renderBar();
  };
  const settle = () => {
    // A new route brings the compared conflict into view on both screens.
    const main = webEl.querySelector('.wmain'), card = webEl.querySelector(`[data-card="${S.s}"]`);
    if (main && card && S.v !== 'a') main.scrollTop = card.offsetTop - 12;
    else if (main && card && S.v === 'a') main.scrollTop = 0;
    const sb = phoneEl.querySelector('.sbody'), target = phoneEl.querySelector('[data-part="b-phone-compare"]');
    if (sb && target) sb.scrollTop = target.offsetTop - 8;
    const swipe = phoneEl.querySelector('[data-swipe]');
    if (swipe) swipe.scrollLeft = P.pic === 'right' ? swipe.clientWidth : 0;
  };
  const wire = () => {
    const panes = [...webEl.querySelectorAll('[data-sync]')];
    let lock = false;
    for (const p of panes) p.addEventListener('scroll', () => {
      if (lock) return;
      lock = true;
      for (const q of panes) if (q !== p) { q.scrollTop = p.scrollTop; q.scrollLeft = p.scrollLeft; }
      requestAnimationFrame(() => (lock = false));
    });
    const swipe = phoneEl.querySelector('[data-swipe]');
    if (swipe) {
      let t;
      swipe.addEventListener('scroll', () => {
        clearTimeout(t);
        t = setTimeout(() => {
          const side = swipe.scrollLeft > swipe.clientWidth / 2 ? 'right' : 'left';
          if (side !== P.pic) { P.pic = side; render(); }
        }, 140);
      });
    }
  };

  /* Bubbles, as the app shows them: a tap opens, the next tap anywhere closes. */
  const bubble = (btn) => {
    const phone = phoneEl.contains(btn), root = phone ? phoneEl : webEl.parentElement;
    const host = phone ? phoneEl.querySelector('.pops') : webEl.querySelector('.wpops');
    const k = window.__k || 1, r = btn.getBoundingClientRect(), R = root.getBoundingClientRect();
    const was = host.firstElementChild?.dataset.for === btn.dataset.info;
    host.innerHTML = '';
    if (was) return;
    const b = document.createElement('div');
    b.className = phone ? 'bubble' : 'wbubble';
    b.dataset.for = btn.dataset.info;
    b.textContent = btn.dataset.info;
    host.appendChild(b);
    const width = R.width / k, x = (r.left - R.left) / k, y = (r.bottom - R.top) / k + 6;
    const bw = b.offsetWidth;
    b.style.left = Math.max(8, Math.min(width - bw - 8, x - bw / 2 + 12)) + 'px';
    b.style.top = y + 'px';
  };
  const closeBubbles = () => { for (const h of document.querySelectorAll('.pops, .wpops')) h.innerHTML = ''; };

  let toastTimer;
  const toast = (where, text) => {
    where.toast = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { P.toast = ''; W.toast = ''; render(); }, 2200);
  };
  const go = (v, s) => { location.hash = `/${v}/${s}`; };

  const ACT = {
    fold: (b) => { const set = phoneEl.contains(b) ? P.folds : W.folds; set.has(b.dataset.f) ? set.delete(b.dataset.f) : set.add(b.dataset.f); },
    'p-card': (b) => { if (b.dataset.k === S.s) { P.sheet = true; P.cmp = S.v === 'a'; P.open = true; } else go(S.v, b.dataset.k); },
    'p-close': () => { P.sheet = false; },
    'p-open': () => { P.cmp = true; },
    'p-back': () => { P.cmp = false; },
    'p-keep': () => { P.sheet = false; P.cmp = false; toast(P, 'Konflikt entschieden'); },
    'p-btoggle': () => { P.open = !P.open; },
    'p-ctoggle': () => { P.open = !P.open; },
    'p-tab': (b) => { P.tab = b.dataset.v; },
    'p-only': () => { P.only = !P.only; },
    'p-pic': (b) => {
      P.pic = b.dataset.v;
      render();
      const s = phoneEl.querySelector('[data-swipe]');
      s?.scrollTo({ left: P.pic === 'right' ? s.clientWidth : 0, behavior: 'smooth' });
      return true;
    },
    'w-cmp': (b) => { if (b.dataset.k !== S.s) return go(S.v, b.dataset.k), true; W.open = S.v === 'a' ? true : !W.open; },
    'w-btoggle': (b) => { if (b.dataset.k !== S.s) return go(S.v, b.dataset.k), true; W.open = !W.open; },
    'w-close': () => { W.open = false; },
    'w-close-back': (b, e) => { if (e.target !== b) return true; W.open = false; },
    'w-keep': () => { if (S.v === 'a') W.open = false; toast(W, 'Konflikt entschieden'); },
    'w-only': () => { W.only = !W.only; },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b?.dataset.act === 'bubble') { e.preventDefault(); bubble(b); return; }
    closeBubbles();
    if (!b || !ACT[b.dataset.act]) return;
    if (ACT[b.dataset.act](b, e) !== true) render();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeBubbles();
    const t = e.target.closest?.('.winf');
    if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); bubble(t); }
  });

  /* The page around the two screens */
  const vJump = document.getElementById('variant-jump'), sJump = document.getElementById('sample-jump');
  const renderBar = () => {
    vJump.innerHTML = '<p class="group">Variante</p>' + VARIANTS.map(([v, name]) => `<a href="#/${v}/${S.s}" data-variant="${v}" aria-current="${S.v === v}"><b>${v.toUpperCase()}</b><span>${name}</span></a>`).join('');
    sJump.innerHTML = '<p class="group">Beispiel</p>' + D.conflicts.map((c) => `<a href="#/${S.v}/${c.key}" aria-current="${S.s === c.key}">${c.label}</a>`).join('');
  };
  const at = () => {
    const m = /^#\/([abc])\/(\w+)$/.exec(location.hash);
    return m && KEYS.includes(m[2]) ? [m[1], m[2]] : null;
  };
  const apply = () => {
    const r = at();
    if (!r) return;
    [S.v, S.s] = r;
    history.replaceState(null, '', `?variant=${S.v}${location.hash}`);
    fresh();
    render();
    settle();
  };
  addEventListener('hashchange', apply);
  if (!at()) {
    const q = new URLSearchParams(location.search).get('variant');
    history.replaceState(null, '', `?variant=${/^[abc]$/.test(q) ? q : 'a'}#/${/^[abc]$/.test(q) ? q : 'a'}/text`);
  }

  const mode = document.getElementById('mode-switch');
  mode.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b) return;
    document.documentElement.dataset.mode = b.dataset.mode;
    document.documentElement.dataset.theme = b.dataset.mode;
    for (const x of mode.children) x.setAttribute('aria-checked', x === b);
  });

  for (const [name, value] of F.htmlAttrs) if (!['lang', 'dir', 'data-theme', 'class'].includes(name)) document.documentElement.setAttribute(name, value);

  const fit = () => {
    const wide = innerWidth > 920;
    const k = wide ? Math.min(1, (innerHeight - 64) / 917, (innerWidth - 368 - 72) / (414 + 1102 + 40)) : Math.min(1, (innerWidth - 24) / 1102);
    window.__k = k;
    document.documentElement.style.setProperty('--k', k);
  };
  fit();
  addEventListener('resize', fit);
  apply();
})();
