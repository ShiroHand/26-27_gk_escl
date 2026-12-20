gkApplyLang();
document.querySelectorAll('.gk-swatch[data-gkc]').forEach((s) => { s.style.background = gkColor(s.dataset.gkc); });
document.querySelectorAll('[data-setlang]').forEach((b) => b.addEventListener('click', () => {
  gkUI.lang = b.dataset.setlang;
  try { localStorage.setItem('gk-lang', gkUI.lang); } catch (e) {}
  gkApplyLang();
  gkDraws.forEach((n) => dash.draw(n));
}));
// court filters
document.querySelectorAll('[data-cband]').forEach((b) => b.addEventListener('click', () => {
  dash.setParams({court_band: b.dataset.cband});
  gkSyncCourt();
}));
document.querySelectorAll('[data-ccomp]').forEach((b) => b.addEventListener('click', () => {
  dash.setParams({court_comp: b.dataset.ccomp, court_matches: []});
  gkSyncCourt();
}));
const gkTimeInput = (which) => (ev) => {
  const t0 = document.querySelector('#gk-t0'), t1 = document.querySelector('#gk-t1');
  if (!t0 || !t1) return;
  let a = +t0.value, b = +t1.value;
  if (a > b - 5) { if (which === 0) { a = b - 5; t0.value = a; } else { b = a + 5; t1.value = b; } }
  document.querySelectorAll('.gk-range-fill').forEach((f) => { f.style.left = (a / 60 * 100) + '%'; f.style.width = ((b - a) / 60 * 100) + '%'; });
  dash.setParams({court_from: a, court_to: b});
  document.querySelectorAll('[data-cpreset]').forEach((p) => p.setAttribute('aria-pressed', String(p.dataset.cpreset === `${a}-${b}`)));
};
document.querySelectorAll('#gk-t0').forEach((el) => el.addEventListener('input', gkTimeInput(0)));
document.querySelectorAll('#gk-t1').forEach((el) => el.addEventListener('input', gkTimeInput(1)));
document.querySelectorAll('[data-cpreset]').forEach((b) => b.addEventListener('click', () => {
  const [a, c] = b.dataset.cpreset.split('-').map(Number);
  dash.setParams({court_from: a, court_to: c});
  gkSyncCourt();
}));
document.querySelectorAll('[data-creset]').forEach((b) => b.addEventListener('click', () => {
  dash.setParams({court_comp: 'ALL', court_band: 'ALL', court_matches: [], court_from: 0, court_to: 60});
  gkSyncCourt();
}));
gkSyncCourt();

dash.calc('court_stats', {
  inputs: ['shots'],
  title: 'Save % by zone for the chosen competition, matches and minutes',
  description: 'Shots on target with a known goalkeeper, kept if they match the court filters (competition, chosen matches, minute range), then counted by goalkeeper and zone, with Wilson 95% intervals.',
  fn: (shots) => {
    const p = gkCourtP();
    const keep = shots.filter((r) => r.on_target === '1' && r.gk && (p.comp === 'ALL' || r.comp === p.comp) && (p.band === 'ALL' || r.shot_diff === p.band) &&
      (p.matches.length ? p.matches.includes(String(r.match_id)) : r.live !== '1') && +r.minute >= p.from && (p.to >= 60 || +r.minute < p.to));
    const wilson = (k, n) => {
      const z = 1.96, ph = k / n, d = 1 + z * z / n, c = (ph + z * z / (2 * n)) / d, h = z * Math.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n)) / d;
      return [c - h, c + h];
    };
    const row = (gk, level, sub) => {
      const n = sub.length, k = sub.filter((r) => r.saved === '1').length, [lo, hi] = wilson(k, n);
      // expected save % = mean of each shot's expected save probability (zone rate in its competition)
      const ex = sub.filter((r) => r.p_exp !== undefined && r.p_exp !== '');
      const exp = ex.length === n ? 100 * d3.mean(ex, (r) => +r.p_exp) : null;
      return {key: `${gk}_${level}`, gk, level, shots: n, saves: k, sv_pct: (100 * k / n).toFixed(1), ci_lo: (100 * lo).toFixed(1), ci_hi: (100 * hi).toFixed(1),
        exp_pct: exp == null ? '' : exp.toFixed(1), matches: new Set(sub.map((r) => r.match_id)).size};
    };
    const out = [];
    ['ALL', ...gkList()].forEach((gk) => {
      const g = gk === 'ALL' ? keep : keep.filter((r) => r.gk === gk);
      gkZones.forEach((z) => { const sub = g.filter((r) => r.zone === z); if (sub.length) out.push(row(gk, z, sub)); });
      if (g.length) out.push(row(gk, '_total', g));
    });
    return out;
  }
});

dash.draw('court-pick-label', (el) => {
  const L = gkL(), p = gkCourtP();
  el.textContent = p.matches.length ? L.nMatches(p.matches.length) : L.allMatches;
});

dash.draw('court-matches', (el) => {
  const L = gkL(), p = gkCourtP();
  const d = dash.data('gk_match');
  el.replaceChildren();
  if (d.status !== 'ok') { el.textContent = '—'; return; }
  const seen = new Map();
  d.data.forEach((r) => { if (!seen.has(r.match_id) && (p.comp === 'ALL' || r.comp === p.comp)) seen.set(r.match_id, r); });
  const list = [...seen.values()].sort((a, b) => d3.descending(a.date, b.date));
  const chosen = new Set(p.matches);
  const fin = list.filter((x) => x.live !== '1').map((x) => String(x.match_id));
  const bar = document.createElement('div'); bar.className = 'gk-pick-bar';
  const mk = (txt, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.onclick = fn; return b; };
  bar.append(mk(L.selectAll, () => dash.setParams({court_matches: []})), mk(L.clearAll, () => dash.setParams({court_matches: [list[0]?.match_id].filter(Boolean)})));
  el.appendChild(bar);
  list.forEach((r) => {
    const lab = document.createElement('label'); lab.className = 'gk-pick-item';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = r.match_id;
    cb.checked = chosen.size ? chosen.has(String(r.match_id)) : r.live !== '1';
    cb.onchange = () => {
      let cur = chosen.size ? new Set(chosen) : new Set(fin);
      if (cb.checked) cur.add(String(r.match_id)); else cur.delete(String(r.match_id));
      if (!cur.size) { cb.checked = true; return; }
      const isDefault = cur.size === fin.length && fin.every((id) => cur.has(id));
      dash.setParams({court_matches: isDefault ? [] : [...cur]});
    };
    lab.append(cb, ' ' + gkMatchLabel(r));
    el.appendChild(lab);
  });
});

dash.draw('court-time-label', (el) => {
  const p = gkCourtP();
  el.textContent = `${p.from}' – ${p.to}'`;
});

dash.calc('coverage', {
  inputs: ['gk_match'],
  title: 'Matches covered',
  description: 'Number of matches per competition and the latest match date in the per-match table.',
  fn: (gk_match) => {
    const fin = gk_match.filter((r) => r.live !== '1');
    const ids = (c) => new Set(fin.filter((r) => r.comp === c).map((r) => r.match_id)).size;
    return [{id: 1, asobal_matches: ids('ASOBAL'), cl_matches: ids('CL'), last_date: d3.max(fin, (r) => r.date) || ''}];
  }
});

dash.draw('v', (el) => {
  const src = el.dataset.source, f = el.dataset.field;
  const d = dash.data(src);
  if (d.status !== 'ok' || !Array.isArray(d.data)) { el.textContent = '—'; return; }
  let row;
  if (el.dataset.row != null) row = d.data[+el.dataset.row];
  else { const w = (el.dataset.where || '').split('='); row = d.data.find((r) => String(r[w[0]]) === decodeURIComponent(w[1])); }
  el.textContent = row && row[f] != null && row[f] !== '' ? String(row[f]) : '—';
});

dash.draw('legend-tl', (el) => {
  el.replaceChildren(...gkList().filter((g) => !window.gkOnly || g === window.gkOnly).map((g) => {
    const s = document.createElement('span'); const sw = document.createElement('i');
    sw.className = 'gk-swatch'; sw.style.background = gkColor(g); s.append(sw, g); return s;
  }), (() => { const s = document.createElement('span'); s.textContent = gkL().legendSG; return s; })(), (() => { const s = document.createElement('span'); s.textContent = gkL().legendMiss; return s; })(), (() => { const s = document.createElement('span'); s.textContent = gkL().legendEst; return s; })(), (() => {
    const s = document.createElement('span'); s.append(gkL().legendDiff + ' ');
    ['easy', 'medium', 'hard'].forEach((b) => { const i = document.createElement('i'); i.style.cssText = `display:inline-block;width:10px;height:5px;margin:0 2px 1px 4px;background:${gkDiffColor[b]}`; s.append(i, gkLv(b)); });
    return s; })());
});

dash.draw('legend-trend', (el) => {
  el.replaceChildren(...gkList().map((g) => {
    const s = document.createElement('span');
    const svg = d3.create('svg').attr('width', 12).attr('height', 12);
    svg.append('path').attr('transform', 'translate(6,6)').attr('d', d3.symbol(gkSymbol(g), 60)()).style('fill', gkColor(g));
    s.append(svg.node(), g); return s;
  }));
});

window.gkMatchLabel = (r) => `${r.live === '1' ? '● ' + gkL().live + ' ' : ''}${r.date} ${r.comp} ${r.round} ${r.venue === 'home' ? 'vs' : '@'} ${r.opponent} (${r.final_score})`;

dash.draw('match-select', (sel) => {
  const d = dash.data('gk_match');
  if (d.status !== 'ok') { sel.replaceChildren(); return; }
  const seen = new Map();
  d.data.forEach((r) => { if (!seen.has(r.match_id)) seen.set(r.match_id, r); });
  const list = [...seen.values()].sort((a, b) => d3.descending(a.date, b.date));
  if (!list.length) { sel.replaceChildren(); return; }
  if (!gkUI.match || (!seen.has(gkUI.match) && !gkUI.match.startsWith('AGG_'))) gkUI.match = list[0].match_id;
  const L = gkL();
  const ga = document.createElement('optgroup'); ga.label = L.aggGroup;
  ga.append(new Option(L.aggAll, 'AGG_ALL'), new Option(L.aggASOBAL, 'AGG_ASOBAL'), new Option(L.aggCL, 'AGG_CL'));
  const gm = document.createElement('optgroup'); gm.label = L.matchGroup;
  gm.append(...list.map((r) => new Option(gkMatchLabel(r), r.match_id)));
  sel.replaceChildren(ga, gm);
  sel.value = gkUI.match;
  sel.onchange = () => { gkUI.match = sel.value; dash.draw('timeline'); dash.draw('match-detail'); };
});

// Aggregate view of the timeline: all finished matches, or one competition, binned by minute.
// saves above expected by 5-minute band (season), one panel for all goalkeepers and one per goalkeeper
document.querySelectorAll('[data-tcomp]').forEach((b) => b.addEventListener('click', () => {
  gkUI.tcomp = b.dataset.tcomp;
  document.querySelectorAll('[data-tcomp]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.tcomp === gkUI.tcomp)));
  dash.draw('timeband');
}));
window.gkBandPanels = (el, source, filter, xlab) => {
  const L = gkL();
  const d = dash.data(source);
  el.replaceChildren();
  if (d.status === 'error') { el.textContent = L.loadfail; return; }
  if (d.status !== 'ok') { el.textContent = '—'; return; }
  const rows = d.data.filter(filter);
  if (!rows.length) { el.textContent = L.noshots; return; }
  const panels = ['ALL', ...gkList()].filter((g) => rows.some((r) => r.gk === g));
  const W = el.clientWidth || 600, cols = W < 640 ? 2 : panels.length, rowsN = Math.ceil(panels.length / cols);
  const ph = 190, top = 44, gapX = 14, gapY = 46, ml = 44, mb = xlab ? 44 : 28;
  const pw = (W - ml - gapX * (cols - 1)) / cols;
  const H = top + rowsN * ph + (rowsN - 1) * gapY + mb;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', L.tbY);
  const ext = Math.max(10, d3.max(rows, (r) => Math.max(Math.abs(+r.lo95), Math.abs(+r.hi95))));
  const lim = Math.ceil(Math.min(ext, 60) / 10) * 10;
  const tip = gkTip(el);
  const pj = rows[0].p_joint;
  svg.append('text').attr('x', W).attr('y', 12).attr('text-anchor', 'end').style('font-size', '11px').style('fill', 'var(--cds-text-secondary)').text(pj !== '' && pj != null ? L.tbP(pj) + (rows[0].w !== undefined && rows[0].w !== '' ? ' · ' + L.wText(rows[0].w) : '') : '');
  panels.forEach((g, i) => {
    const cx = ml + (i % cols) * (pw + gapX), cy = top + Math.floor(i / cols) * (ph + gapY);
    const x = d3.scaleLinear().domain([0, 60]).range([cx + 4, cx + pw - 4]);
    const y = d3.scaleLinear().domain([-lim, lim]).range([cy + ph, cy]).clamp(true);
    const col = g === 'ALL' ? 'var(--color-fg)' : gkColor(g);
    const rs = rows.filter((r) => r.gk === g).map((r) => ({...r, s: +r.start, v: +r.sax_per100, lo: +r.lo95, hi: +r.hi95, n: +r.n}));
    const tot = d3.sum(rs, (r) => r.n);
    svg.append('text').attr('x', cx).attr('y', cy - 8).style('font-size', '12px').style('font-weight', 600).style('fill', col).text(`${g === 'ALL' ? L.tbAll : g} (n=${tot})`);
    svg.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(4)).join('line').attr('x1', cx).attr('x2', cx + pw).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
    svg.append('line').attr('x1', cx).attr('x2', cx + pw).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
    svg.append('line').attr('x1', x(30)).attr('x2', x(30)).attr('y1', cy).attr('y2', cy + ph).style('stroke', 'var(--cds-chart-grid)');
    if (i % cols === 0) svg.append('g').attr('class', 'axis').attr('transform', `translate(${cx},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => (v > 0 ? '+' : '') + v));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${cy + ph})`).call(d3.axisBottom(x).tickValues([0, 15, 30, 45, 60]).tickFormat((v) => v + "'"));
    const gg = svg.append('g').selectAll('g').data(rs).join('g');
    gg.append('line').attr('x1', (r) => x(r.s + 2.5)).attr('x2', (r) => x(r.s + 2.5)).attr('y1', (r) => y(r.lo)).attr('y2', (r) => y(r.hi)).style('stroke', col).style('stroke-width', 1.4).style('opacity', (r) => r.n < 20 ? 0.5 : 1);
    gg.append('circle').attr('cx', (r) => x(r.s + 2.5)).attr('cy', (r) => y(r.v)).attr('r', 3.6)
      .style('fill', (r) => r.n < 20 ? 'var(--color-bg)' : col).style('stroke', col).style('stroke-width', 1.4);
    gg.append('rect').attr('x', (r) => x(r.s)).attr('width', (r) => x(r.s + 5) - x(r.s)).attr('y', cy).attr('height', ph).style('fill', 'transparent')
      .on('pointerenter pointermove', (ev, r) => tip.show(ev, [...L.tbTip(g === 'ALL' ? L.tbAll : g, r.s, r.s + 5, r), ...(r.h !== undefined && r.h !== '' ? [L.hLine(+r.h, +r.h_lo, +r.h_hi)] : []), ...(r.goals_pm !== undefined && r.goals_pm !== '' ? [L.pmLine(+r.goals_pm), L.swcLine(+r.p_up, +r.p_down)] : [])])).on('pointerleave', () => tip.hide());
  });
  svg.append('text').attr('transform', `translate(10,${top + (H - top - mb) / 2}) rotate(-90)`).attr('text-anchor', 'middle').style('font-size', '11px').style('fill', 'var(--cds-text-secondary)').text(L.tbY);
  if (xlab) svg.append('text').attr('x', ml + (W - ml) / 2).attr('y', H - 2).attr('text-anchor', 'middle').style('font-size', '11px').style('fill', 'var(--cds-text-secondary)').text(xlab);
};
dash.draw('timeband', (el) => gkBandPanels(el, 'time_sax', (r) => r.comp === gkUI.tcomp));
// saves above expected by minutes since the goalkeeper came on
document.querySelectorAll('[data-ecomp]').forEach((b) => b.addEventListener('click', () => {
  gkUI.ecomp = b.dataset.ecomp;
  document.querySelectorAll('[data-ecomp]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.ecomp === gkUI.ecomp)));
  dash.draw('elapsed');
}));
document.querySelectorAll('[data-ewho]').forEach((b) => b.addEventListener('click', () => {
  gkUI.ewho = b.dataset.ewho;
  document.querySelectorAll('[data-ewho]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.ewho === gkUI.ewho)));
  dash.draw('elapsed');
}));
dash.draw('elapsed', (el) => gkBandPanels(el, 'elapsed_sax', (r) => r.comp === gkUI.ecomp && r.who === gkUI.ewho, gkL().elX));

window.gkAggShots = (rows, comp) => rows.filter((r) => r.live !== '1' && (comp === 'ALL' || r.comp === comp));
window.gkWilson = (k, n) => {
  if (!n) return [0, 0];
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [100 * Math.max(0, c - h), 100 * Math.min(1, c + h)];
};
window.gkDrawAgg = (el, comp) => {
  const L = gkL();
  const all = gkAggShots(dash.data('shots').data, comp).map((r) => ({...r, minute: Math.min(59.99, Math.max(0, +r.minute)), saved: +r.saved}));
  const onAll = all.filter((r) => r.on_target === '1' && r.gk);
  const keepGk = (r) => !window.gkOnly || r.gk === window.gkOnly;   // compare.html: one goalkeeper only
  const on = onAll.filter(keepGk);
  // off-target shots carry no goalkeeper: use the goalkeeper of the nearest earlier shot on target in the same match (or the next one)
  const byMatch = d3.group(onAll, (r) => r.match_id);
  const off = all.filter((r) => r.result === 'MISS').map((r) => {
    const ms = (byMatch.get(r.match_id) || []).slice().sort((a, b) => a.minute - b.minute);
    const prev = ms.filter((q) => q.minute <= r.minute).pop(), next = ms.find((q) => q.minute > r.minute);
    return {...r, gk: (prev || next || {}).gk};
  }).filter((r) => r.gk && keepGk(r));
  const nM = new Set((window.gkOnly ? on : all).map((r) => r.match_id)).size;   // one goalkeeper: the matches he played
  const gks = gkList().filter((g) => on.some((r) => r.gk === g));
  if (!on.length) { el.textContent = L.noshots; return; }
  const bins5 = d3.range(12), bins10 = d3.range(6);
  const color = d3.scaleSequential(d3.interpolateBlues).domain([0, 65]).clamp(true);
  const ink = (p) => p > 42 ? '#fff' : '#1f1e1b';   // follows the cell colour, not the page theme
  const blocks = window.gkNoZoneRows ? [] : gks.map((g) => ({g, zs: [...[...gkZones, 'own_half', 'unknown'].filter((z) => on.some((r) => r.gk === g && (r.zone || 'unknown') === z)), ...(off.some((r) => r.gk === g) ? ['off'] : [])]}));
  const W = el.clientWidth || 600, laneH = 46, lineH = 170, subH = 20, headH = 24, gap = 50;
  const svg = d3.select(el).append('svg').attr('role', 'img').attr('aria-label', L.aggAria);
  const labels = svg.append('g');
  [...gks, ...blocks.flatMap((b) => b.zs.map((z) => z === 'off' ? L.miss : gkLv(z)))].forEach((t) => labels.append('text').style('font-size', '12px').text(t));
  let lw = 0; labels.selectAll('text').each(function () { lw = Math.max(lw, this.getComputedTextLength()); });
  labels.remove();
  const m = {l: Math.max(70, Math.ceil(lw) + 14), r: 96, t: 22, b: 30};
  const blocksH = blocks.reduce((t, b) => t + headH + b.zs.length * subH, 0);
  const yLine0 = m.t + gks.length * laneH + 34;
  const H = yLine0 + lineH + (blocks.length ? gap + blocksH : 0) + 26 + m.b;
  svg.attr('viewBox', `0 0 ${W} ${H}`).attr('height', H);
  const x = d3.scaleLinear().domain([0, 60]).range([m.l, W - m.r]);
  const tip = gkTip(el);
  const cellTip = (head, k, n, extra) => { const [lo, hi] = gkWilson(k, n); return [head, n ? `${k} / ${n} (${(100 * k / n).toFixed(1)}%)` : '—', n ? `${L.ci} ${lo.toFixed(0)}–${hi.toFixed(0)}%` : '', ...(extra || [])].filter(Boolean); };
  const span = (b, w) => `${b * w}'–${(b + 1) * w}'`;
  svg.append('text').attr('x', 0).attr('y', 12).style('font-size', '12px').style('font-weight', 600).style('fill', 'var(--color-fg)').text(`${L.aggTop} · ${L.nMatchesShort(nM)}`);
  // top: one row per goalkeeper, a cell per 5 minutes coloured by save percentage
  gks.forEach((g, i) => {
    const y0 = m.t + i * laneH + 3, ch = laneH - 6;
    svg.append('text').attr('x', m.l - 8).attr('y', y0 + ch / 2).attr('dy', '0.35em').attr('text-anchor', 'end').style('font-size', '12px').style('fill', gkColor(g)).style('font-weight', 600).text(g);
    const gs = on.filter((r) => r.gk === g);
    bins5.forEach((b) => {
      const c = gs.filter((r) => Math.floor(r.minute / 5) === b), k = c.filter((r) => r.saved).length, n = c.length, p = n ? 100 * k / n : null;
      const ce = c.filter((r) => r.p_exp !== undefined && r.p_exp !== ''), e = n && ce.length === n ? 100 * d3.mean(ce, (r) => +r.p_exp) : null;
      const gx = svg.append('g');
      gx.append('rect').attr('x', x(b * 5) + 1).attr('y', y0).attr('width', x(5) - x(0) - 2).attr('height', ch).attr('rx', 3)
        .style('fill', n ? color(p) : 'var(--color-panel)').style('opacity', n && n < 10 ? 0.45 : 1);
      if (n) {
        // actual (saves/shots and %) on the first line, expected % on the second
        const cw = x(5) - x(0), fill = n < 10 ? 'var(--color-fg)' : ink(p);
        const t = gx.append('text').attr('x', x(b * 5 + 2.5)).attr('y', y0 + ch / 2).attr('text-anchor', 'middle').style('pointer-events', 'none');
        t.append('tspan').attr('x', x(b * 5 + 2.5)).attr('dy', e != null ? '-0.25em' : '0.35em').style('font-size', '10px').style('font-weight', 600).style('fill', fill)
          .text(cw > 74 ? `${k}/${n} (${Math.round(p)}%)` : cw > 40 ? `${Math.round(p)}%` : '');
        if (e != null && cw > 40) t.append('tspan').attr('x', x(b * 5 + 2.5)).attr('dy', '1.2em').style('font-size', '9px').style('font-style', 'italic').style('fill', fill).text(L.expShort(e));
      }
      gx.on('pointerenter pointermove', (ev) => tip.show(ev, cellTip(`${g}  ${span(b, 5)}`, k, n, e != null ? [L.expLine(e.toFixed(1), (100 * k / n).toFixed(1)), L.hLine(gkH(100 * k / n, e)), L.pmLine((100 * k / n - e) * gkPM / 100), (({up, down}) => L.swcLine(up, down))(gkSwcNormal(100 * k / n - e, n, 100 * k / n))] : []))).on('pointerleave', () => tip.hide());
    });
    const k = gs.filter((r) => r.saved).length, ge = gs.filter((r) => r.p_exp !== undefined && r.p_exp !== '');
    const tt = svg.append('text').attr('x', W - 2).attr('y', y0 + ch / 2).attr('text-anchor', 'end');
    tt.append('tspan').attr('x', W - 2).attr('dy', '-0.25em').style('font-size', '10px').style('font-weight', 600).text(`${k}/${gs.length} (${(100 * k / gs.length).toFixed(1)}%)`);
    if (ge.length === gs.length) tt.append('tspan').attr('x', W - 2).attr('dy', '1.2em').style('font-size', '9px').style('font-style', 'italic').style('fill', 'var(--cds-text-secondary)').text(L.expShort(100 * d3.mean(ge, (r) => +r.p_exp)));
  });
  svg.append('line').attr('x1', x(30)).attr('x2', x(30)).attr('y1', m.t).attr('y2', yLine0 + lineH).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
  // middle: save percentage per 5 minutes, one line per goalkeeper
  const y = d3.scaleLinear().domain([0, 75]).range([yLine0 + lineH, yLine0 + 6]).clamp(true);  // top at 75% so movement shows; higher values sit on the top line
  svg.append('g').attr('class', 'grid').selectAll('line').data([0, 25, 50, 75]).join('line').attr('x1', x(0)).attr('x2', x(60)).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues([0, 25, 50, 75]).tickFormat((v) => v + '%'));
  svg.append('text').attr('x', m.l + 4).attr('y', yLine0 - 4).text(L.aggLine);
  const pr = gkPrior(comp);
  gks.forEach((g) => {
    const gs = on.filter((r) => r.gk === g);
    const pts = bins5.map((b) => { const c = gs.filter((r) => Math.floor(r.minute / 5) === b); const k = c.filter((r) => r.saved).length; return {b, k, n: c.length, p: c.length ? 100 * k / c.length : null, ...(pr ? gkEst(k, c.length, pr) : {})}; }).filter((q) => q.n);
    if (pr && pts.length) {
      svg.append('path').datum(pts).attr('d', d3.area().x((q) => x(q.b * 5 + 2.5)).y0((q) => y(q.lo)).y1((q) => y(q.hi)))
        .style('fill', gkColor(g)).style('opacity', 0.12).style('pointer-events', 'none');
      svg.append('path').datum(pts).attr('d', d3.line().x((q) => x(q.b * 5 + 2.5)).y((q) => y(q.e)))
        .style('fill', 'none').style('stroke', gkColor(g)).style('stroke-width', 1.6).style('stroke-dasharray', '5 3').style('pointer-events', 'none');
    }
    svg.append('path').datum(pts.filter((q) => q.n >= 10)).attr('d', d3.line().defined((q) => q.p != null).x((q) => x(q.b * 5 + 2.5)).y((q) => y(q.p)))
      .style('fill', 'none').style('stroke', gkColor(g)).style('stroke-width', 2);
    svg.append('g').selectAll('path').data(pts).join('path').attr('transform', (q) => `translate(${x(q.b * 5 + 2.5)},${y(q.p)})`)
      .attr('d', d3.symbol(gkSymbol(g), 46)()).style('fill', gkColor(g)).style('opacity', (q) => q.n >= 10 ? 1 : 0.35)
      .on('pointerenter pointermove', (ev, q) => tip.show(ev, cellTip(`${g}  ${span(q.b, 5)}`, q.k, q.n, q.e != null ? [L.estAt(q.e, q.lo, q.hi)] : []))).on('pointerleave', () => tip.hide());
  });
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${yLine0 + lineH})`).call(d3.axisBottom(x).tickValues([0, 10, 20, 30, 40, 50, 60]).tickFormat((v) => v + "'"));
  // bottom: goalkeeper × shot zone, a cell per 10 minutes; off-target shots counted in their own row
  if (!blocks.length) return;
  let yb = yLine0 + lineH + gap;
  const yTop = yb;
  svg.append('text').attr('x', 0).attr('y', yb - 12).style('font-size', '12px').style('font-weight', 600).style('fill', 'var(--color-fg)').text(L.aggZone);
  blocks.forEach(({g, zs}) => {
    const gs = on.filter((r) => r.gk === g), gm = off.filter((r) => r.gk === g);
    svg.append('text').attr('x', 0).attr('y', yb + headH / 2).attr('dy', '0.35em').style('font-size', '12px').style('font-weight', 600).style('fill', gkColor(g)).text(g);
    svg.append('text').attr('x', W - 2).attr('y', yb + headH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').style('font-size', '10px').style('font-weight', 600).text(`${gs.filter((r) => r.saved).length}/${gs.length} ×${gm.length}`);
    yb += headH;
    zs.forEach((z) => {
      const y0 = yb + 1, ch = subH - 2;
      svg.append('text').attr('x', m.l - 8).attr('y', y0 + ch / 2).attr('dy', '0.35em').attr('text-anchor', 'end').style('font-size', '11px').style('fill', 'var(--color-fg)').text(z === 'off' ? L.miss : gkLv(z));
      if (z === 'off') {
        bins10.forEach((b) => {
          const n = gm.filter((r) => Math.floor(r.minute / 10) === b).length;
          const gx = svg.append('g');
          gx.append('rect').attr('x', x(b * 10) + 1).attr('y', y0).attr('width', x(10) - x(0) - 2).attr('height', ch).attr('rx', 3).style('fill', 'var(--color-panel)');
          if (n) gx.append('text').attr('x', x(b * 10 + 5)).attr('y', y0 + ch / 2).attr('dy', '0.35em').attr('text-anchor', 'middle').style('font-size', '10px').style('fill', gkColor(g)).text(`×${n}`);
          gx.on('pointerenter pointermove', (ev) => tip.show(ev, [`${g}  ${L.miss}  ${span(b, 10)}`, `×${n}`])).on('pointerleave', () => tip.hide());
        });
        svg.append('text').attr('x', W - 2).attr('y', y0 + ch / 2).attr('dy', '0.35em').attr('text-anchor', 'end').style('font-size', '10px').text(`×${gm.length}`);
      } else {
        const zz = gs.filter((r) => (r.zone || 'unknown') === z);
        bins10.forEach((b) => {
          const c = zz.filter((r) => Math.floor(r.minute / 10) === b), k = c.filter((r) => r.saved).length, n = c.length, p = n ? 100 * k / n : null;
          const gx = svg.append('g');
          gx.append('rect').attr('x', x(b * 10) + 1).attr('y', y0).attr('width', x(10) - x(0) - 2).attr('height', ch).attr('rx', 3)
            .style('fill', n ? color(p) : 'var(--color-panel)').style('opacity', n && n < 10 ? 0.45 : 1);
          if (n) gx.append('text').attr('x', x(b * 10 + 5)).attr('y', y0 + ch / 2).attr('dy', '0.35em').attr('text-anchor', 'middle').style('font-size', '10px').style('fill', n < 10 ? 'var(--color-fg)' : ink(p)).text(`${k}/${n}`);
          gx.on('pointerenter pointermove', (ev) => tip.show(ev, cellTip(`${g}  ${gkLv(z)}  ${span(b, 10)}`, k, n))).on('pointerleave', () => tip.hide());
        });
        svg.append('text').attr('x', W - 2).attr('y', y0 + ch / 2).attr('dy', '0.35em').attr('text-anchor', 'end').style('font-size', '10px').text(`${zz.filter((r) => r.saved).length}/${zz.length}`);
      }
      yb += subH;
    });
  });
  svg.append('line').attr('x1', x(30)).attr('x2', x(30)).attr('y1', yTop).attr('y2', yb).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${yb})`).call(d3.axisBottom(x).tickValues([0, 10, 20, 30, 40, 50, 60]).tickFormat((v) => v + "'"));
};


dash.draw('match-detail', (tb) => {
  const d = dash.data('gk_match');
  if (d.status !== 'ok') { tb.replaceChildren(); return; }
  let rows = d.data.filter((r) => r.match_id === gkUI.match);
  if (gkUI.match && gkUI.match.startsWith('AGG_')) {
    const sub = gkAggShots(d.data, gkUI.match.slice(4));
    rows = d3.groups(sub, (r) => r.gk).map(([gk, rs]) => {
      const sh = d3.sum(rs, (r) => +r.shots), sv = d3.sum(rs, (r) => +r.saves);
      return {key: gk, gk, shots: sh, saves: sv, sv_pct: sh ? (100 * sv / sh).toFixed(1) : '—', pen_saves: d3.sum(rs, (r) => +r.pen_saves), pen_shots: d3.sum(rs, (r) => +r.pen_shots), final_score: gkL().nMatchesShort(new Set(rs.map((r) => r.match_id)).size)};
    }).sort((a, b) => gkList().indexOf(a.gk) - gkList().indexOf(b.gk));
  }
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr'); tr.dataset.key = r.key;
    [['gk', ''], ['shots', 'n'], ['saves', 'n'], ['sv_pct', 'n'], ['pen_saves', 'n'], ['pen_shots', 'n'], ['final_score', '']].forEach(([f, c]) => {
      const td = document.createElement('td'); td.textContent = r[f]; if (c) td.className = c; tr.appendChild(td);
    });
    return tr;
  }));
});

dash.draw('timeline', (el) => {
  const L = gkL();
  const d = dash.data('shots');
  el.replaceChildren();
  if (d.status === 'error') { el.textContent = L.loadfail; return; }
  if (d.status !== 'ok' || !gkUI.match) { el.textContent = '—'; return; }
  if (gkUI.match.startsWith('AGG_')) { gkDrawAgg(el, gkUI.match.slice(4)); return; }
  const shotsAll = d.data.filter((r) => r.match_id === gkUI.match && r.on_target === '1' && r.gk).map((r) => ({...r, minute: +r.minute, saved: +r.saved}));
  const keepGk = (r) => !window.gkOnly || r.gk === window.gkOnly;   // compare.html: one goalkeeper only
  const shots = shotsAll.filter(keepGk);
  const gks = [...new Set(shots.map((r) => r.gk))];
  // off-target shots (post or wide): no goalkeeper is recorded, so use the goalkeeper of the nearest earlier shot on target (or the next one)
  const misses = d.data.filter((r) => r.match_id === gkUI.match && r.result === 'MISS').map((r) => {
    const t = +r.minute;
    const prev = shotsAll.filter((s) => s.minute <= t).pop(), next = shotsAll.find((s) => s.minute > t);
    return {...r, minute: t, gk: (prev || next || {}).gk, miss: true};
  }).filter((r) => r.gk && keepGk(r));
  const xPath = (r) => `M${-r},${-r}L${r},${r}M${-r},${r}L${r},${-r}`;
  // top rows: one per goalkeeper, or one per shot zone
  const byZone = gkUI.tlMode === 'zone';
  const laneKey = (s) => byZone ? (s.zone || 'unknown') : s.gk;
  const lanes = byZone ? [...gkZones, 'own_half', 'unknown'].filter((z) => shots.some((s) => laneKey(s) === z)) : gks;
  const laneLabel = (k) => byZone ? gkLv(k) : k;
  const W = el.clientWidth || 600, laneH = byZone ? 28 : 36, lineH = 170;
  const svg = d3.select(el).append('svg').attr('role', 'img')
    .attr('aria-label', ({ja: 'GK別の枠内シュートの結果と累積セーブ率', en: 'Shots on target and running save percentage', es: 'Lanzamientos a puerta y % de paradas acumulado'})[gkUI.lang]);
  const labels = svg.append('g');
  const blocks = window.gkNoZoneRows ? [] : gks.map((g) => ({g, zs: [...[...gkZones, 'own_half', 'unknown'].filter((z) => shots.some((s) => s.gk === g && (s.zone || 'unknown') === z)), ...(misses.some((s) => s.gk === g) ? ['off'] : [])]}));
  [...lanes.map(laneLabel), ...blocks.flatMap((b) => b.zs.map((z) => z === 'off' ? L.miss : gkLv(z)))].forEach((t) => labels.append('text').style('font-size', '12px').text(t));
  let lw = 0; labels.selectAll('text').each(function () { lw = Math.max(lw, this.getComputedTextLength()); });
  labels.remove();
  const m = {l: Math.max(70, Math.ceil(lw) + 14), r: 64, t: 8, b: 30};
  const subH = 20, headH = 24, gap = 50;
  const blocksH = blocks.reduce((t, b) => t + headH + b.zs.length * subH, 0);
  const hasExp = shots.some((s) => s.p_exp !== undefined && s.p_exp !== '');
  const expH = 130, expGap = 44, expOff = hasExp ? expGap + expH : 0;
  const H = m.t + lanes.length * laneH + 24 + lineH + expOff + (blocks.length ? gap + blocksH + 26 : 0) + m.b;
  svg.attr('viewBox', `0 0 ${W} ${H}`).attr('height', H);
  const x = d3.scaleLinear().domain([0, 60]).range([m.l, W - m.r]);
  const tip = gkTip(el);
  const yLine0 = m.t + lanes.length * laneH + 24;
  svg.append('line').attr('x1', x(30)).attr('x2', x(30)).attr('y1', m.t).attr('y2', yLine0 + lineH).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
  const showShot = (ev, s) => tip.show(ev, [
    s.miss ? `${gkMMSS(s.minute)}  ${L.miss} (${L.gkInGoal}: ${s.gk})` : `${gkMMSS(s.minute)}  ${s.saved ? L.save : L.goal} (${s.gk}${s.gk_src === 'inferred' ? ' · ' + L.inferred : ''})`,
    `${s.shooter || '?'}${s.shooter_pos ? ' (' + gkLv(s.shooter_pos) + ')' : ''}  ${s.zone ? gkLv(s.zone) : L.zoneUnknown}`,
    `${L.before}: ${gkTeamName()} ${s.own_score} - ${s.opp_before}  ${gkLv(s.numbers)}`,
    ...(s.miss || !s.shot_diff ? [] : [gkL().diffLine(gkLv(s.shot_diff), Math.round(100 * +s.p_exp))])]);
  lanes.forEach((k, i) => {
    const yy = m.t + i * laneH + laneH / 2;
    const inLane = shots.filter((s) => laneKey(s) === k);
    svg.append('line').attr('x1', x(0)).attr('x2', x(60)).attr('y1', yy).attr('y2', yy).style('stroke', 'var(--cds-chart-grid)');
    svg.append('text').attr('x', m.l - 8).attr('y', yy).attr('dy', '0.35em').attr('text-anchor', 'end').style('fill', 'var(--color-fg)').style('font-size', '12px').text(laneLabel(k));
    if (byZone) {
      const sv = inLane.filter((s) => s.saved).length;
      svg.append('text').attr('x', W - 2).attr('y', yy).attr('text-anchor', 'end').attr('dy', '0.35em').style('font-size', '10px').text(`${sv}/${inLane.length}`);
    }
    svg.append('g').selectAll('path').data(inLane).join('path')
      .attr('transform', (s) => `translate(${x(s.minute)},${yy})`)
      .attr('d', (s) => d3.symbol(byZone ? gkSymbol(s.gk) : d3.symbolCircle, byZone ? 70 : 95)())
      .style('fill', (s) => s.saved ? gkColor(s.gk) : 'var(--color-bg)').style('stroke', (s) => gkColor(s.gk)).style('stroke-width', 1.6)
      .on('pointerenter pointermove', showShot)
      .on('pointerleave', () => tip.hide());
    // shot difficulty: a small bar under each shot on target, darker = harder (hard / medium / easy)
    svg.append('g').selectAll('rect').data(inLane.filter((s) => s.shot_diff)).join('rect')
      .attr('x', (s) => x(s.minute) - 4).attr('y', yy + 8).attr('width', 8).attr('height', 4)
      .style('fill', (s) => gkDiffColor[s.shot_diff]).style('pointer-events', 'none');
    if (!byZone) {
      svg.append('g').selectAll('path').data(misses.filter((s) => s.gk === k)).join('path')
        .attr('transform', (s) => `translate(${x(s.minute)},${yy})`).attr('d', xPath(4.5))
        .style('fill', 'none').style('stroke', gkColor(k)).style('stroke-width', 1.8)
        .on('pointerenter pointermove', showShot).on('pointerleave', () => tip.hide());
    }
  });
  const y = d3.scaleLinear().domain([0, 75]).range([yLine0 + lineH, yLine0 + 6]).clamp(true);  // top at 75% so movement shows; higher values sit on the top line
  svg.append('g').attr('class', 'grid').selectAll('line').data([0, 25, 50, 75]).join('line')
    .attr('x1', x(0)).attr('x2', x(60)).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues([0, 25, 50, 75]).tickFormat((v) => v + '%'));
  svg.append('text').attr('x', m.l + 4).attr('y', yLine0 - 4).attr('text-anchor', 'start').text(L.cum);
  const comp = (d.data.find((r) => r.match_id === gkUI.match) || {}).comp;
  const pr = gkPrior(comp);
  gks.forEach((g, gi) => {
    let sv = 0, n = 0;
    const pts = shots.filter((s) => s.gk === g).map((s) => { n++; sv += s.saved; return {minute: s.minute, p: 100 * sv / n, n, sv, ...(pr ? gkEst(sv, n, pr) : {})}; });
    if (pr && pts.length) {
      // the estimate starts at the prior mean when the goalkeeper comes in (minute 0 for the first goalkeeper of the match)
      const start = {minute: gi === 0 ? 0 : pts[0].minute, n: 0, sv: 0, ...gkEst(0, 0, pr)};
      const ep = [start, ...pts];
      svg.append('path').datum(ep).attr('d', d3.area().x((p) => x(p.minute)).y0((p) => y(p.lo)).y1((p) => y(p.hi)))
        .style('fill', gkColor(g)).style('opacity', 0.12).style('pointer-events', 'none');
      svg.append('path').datum(ep).attr('d', d3.line().x((p) => x(p.minute)).y((p) => y(p.e)))
        .style('fill', 'none').style('stroke', gkColor(g)).style('stroke-width', 1.6).style('stroke-dasharray', '5 3').style('pointer-events', 'none');
    }
    svg.append('path').datum(pts).attr('d', d3.line().x((p) => x(p.minute)).y((p) => y(p.p)))
      .style('fill', 'none').style('stroke', gkColor(g)).style('stroke-width', 2);
    svg.append('g').selectAll('path').data(pts).join('path').attr('transform', (p) => `translate(${x(p.minute)},${y(p.p)})`)
      .attr('d', d3.symbol(gkSymbol(g), 30)()).style('fill', gkColor(g))
      .on('pointerenter pointermove', (ev, p) => tip.show(ev, [`${g}  ${gkMMSS(p.minute)} ${L.atTime}`, `${p.sv} / ${p.n} (${p.p.toFixed(1)}%)`, ...(p.e != null ? [L.estAt(p.e, p.lo, p.hi)] : [])]))
      .on('pointerleave', () => tip.hide());
  });
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${yLine0 + lineH})`)
    .call(d3.axisBottom(x).tickValues([0, 10, 20, 30, 40, 50, 60]).tickFormat((v) => v + "'"));
  // saves above expected: running sum of (saved − expected save probability from the shot zone), one line per goalkeeper
  if (hasExp) {
    const yE0 = yLine0 + lineH + expGap;
    const series = gks.map((g) => {
      let c = 0, k = 0, e = 0;
      const pts = shots.filter((s) => s.gk === g).map((s) => { const pe = +s.p_exp; c += s.saved - pe; k += s.saved; e += pe; return {minute: s.minute, c, k, e}; });
      return {g, pts: pts.length ? [{minute: pts[0].minute, c: 0, k: 0, e: 0, start: true}, ...pts] : []};
    });
    const ext = Math.max(2, Math.ceil(d3.max(series.flatMap((q) => q.pts), (p) => Math.abs(p.c)) || 0));
    const ye = d3.scaleLinear().domain([-ext, ext]).range([yE0 + expH, yE0]).nice();
    svg.append('text').attr('x', m.l + 4).attr('y', yE0 - 6).text(L.expDiff);
    svg.append('g').attr('class', 'grid').selectAll('line').data(ye.ticks(4)).join('line').attr('x1', x(0)).attr('x2', x(60)).attr('y1', (v) => ye(v)).attr('y2', (v) => ye(v));
    svg.append('line').attr('x1', x(0)).attr('x2', x(60)).attr('y1', ye(0)).attr('y2', ye(0)).style('stroke', 'var(--cds-chart-reference)');
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(ye).ticks(4).tickFormat((v) => (v > 0 ? '+' : '') + v));
    svg.append('line').attr('x1', x(30)).attr('x2', x(30)).attr('y1', yE0).attr('y2', yE0 + expH).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
    series.forEach(({g, pts}) => {
      svg.append('path').datum(pts).attr('d', d3.line().x((p) => x(p.minute)).y((p) => ye(p.c))).style('fill', 'none').style('stroke', gkColor(g)).style('stroke-width', 2);
      svg.append('g').selectAll('path').data(pts.filter((p) => !p.start)).join('path').attr('transform', (p) => `translate(${x(p.minute)},${ye(p.c)})`)
        .attr('d', d3.symbol(gkSymbol(g), 26)()).style('fill', gkColor(g))
        .on('pointerenter pointermove', (ev, p) => tip.show(ev, [`${g}  ${gkMMSS(p.minute)} ${L.atTime}`, L.expAt(p.c, p.k, p.e)]))
        .on('pointerleave', () => tip.hide());
    });
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${yE0 + expH})`).call(d3.axisBottom(x).tickValues([0, 10, 20, 30, 40, 50, 60]).tickFormat((v) => v + "'"));
  }
  // below: one block per goalkeeper, one row per shot zone
  if (blocks.length) {
    let yb = yLine0 + lineH + expOff + gap;
    const yTop = yb;
    svg.append('text').attr('x', 0).attr('y', yb - 12).style('font-size', '12px').style('font-weight', 600).style('fill', 'var(--color-fg)').text(L.byGkZone);
    blocks.forEach(({g, zs}) => {
      const gs = shots.filter((s) => s.gk === g), gm = misses.filter((s) => s.gk === g);
      const tally = (on, off) => on.length ? `${on.filter((s) => s.saved).length}/${on.length}${off.length ? ' ×' + off.length : ''}` : `×${off.length}`;
      svg.append('text').attr('x', 0).attr('y', yb + headH / 2).attr('dy', '0.35em').style('font-size', '12px').style('font-weight', 600).style('fill', gkColor(g)).text(g);
      svg.append('text').attr('x', W - 2).attr('y', yb + headH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').style('font-size', '10px').style('font-weight', 600).text(tally(gs, gm));
      yb += headH;
      zs.forEach((z) => {
        const yy = yb + subH / 2;
        // shots on target by zone; every off-target shot in one row of its own
        const inLane = z === 'off' ? [] : gs.filter((s) => (s.zone || 'unknown') === z), offLane = z === 'off' ? gm : [];
        svg.append('line').attr('x1', x(0)).attr('x2', x(60)).attr('y1', yy).attr('y2', yy).style('stroke', 'var(--cds-chart-grid)');
        svg.append('text').attr('x', m.l - 8).attr('y', yy).attr('dy', '0.35em').attr('text-anchor', 'end').style('font-size', '11px').style('fill', 'var(--color-fg)').text(z === 'off' ? L.miss : gkLv(z));
        svg.append('text').attr('x', W - 2).attr('y', yy).attr('dy', '0.35em').attr('text-anchor', 'end').style('font-size', '10px').text(tally(inLane, offLane));
        svg.append('g').selectAll('path.x').data(offLane).join('path').attr('transform', (s) => `translate(${x(s.minute)},${yy})`).attr('d', xPath(4))
          .style('fill', 'none').style('stroke', gkColor(g)).style('stroke-width', 1.6)
          .on('pointerenter pointermove', showShot).on('pointerleave', () => tip.hide());
        svg.append('g').selectAll('circle').data(inLane).join('circle').attr('cx', (s) => x(s.minute)).attr('cy', yy).attr('r', 4.5)
          .style('fill', (s) => s.saved ? gkColor(g) : 'var(--color-bg)').style('stroke', gkColor(g)).style('stroke-width', 1.5)
          .on('pointerenter pointermove', showShot).on('pointerleave', () => tip.hide());
        yb += subH;
      });
    });
    svg.append('line').attr('x1', x(30)).attr('x2', x(30)).attr('y1', yTop).attr('y2', yb).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${yb})`).call(d3.axisBottom(x).tickValues([0, 10, 20, 30, 40, 50, 60]).tickFormat((v) => v + "'"));
  }
  if (!shots.length) svg.append('text').attr('x', W / 2).attr('y', 40).attr('text-anchor', 'middle').text(L.noshots);
});

dash.draw('court', (el) => {
  const L = gkL();
  const d = dash.data('court_stats');
  el.replaceChildren();
  if (d.status === 'error') { el.textContent = L.loadfail; return; }
  if (d.status !== 'ok' || !Array.isArray(d.data)) { el.textContent = '—'; return; }
  const rows = d.data.filter((r) => r.level !== '_total');
  const color = d3.scaleSequential(d3.interpolateBlues).domain([0, 65]).clamp(true);
  const grid = document.createElement('div'); grid.className = 'gk-courts'; el.appendChild(grid);
  const tip = gkTip(el);
  const who = ['ALL', ...gkList()];
  const cards = who.map((g) => { const c = document.createElement('div'); c.className = 'gk-court'; grid.appendChild(c); return c; });
  cards.forEach((card, i) => {
    const g = who[i];
    const title = document.createElement('div'); title.className = 'gk-court-title';
    if (g !== 'ALL') { const sw = document.createElement('i'); sw.className = 'gk-swatch'; sw.style.background = gkColor(g); title.appendChild(sw); }
    title.append(g === 'ALL' ? L.ALL : g); card.appendChild(title);
    const W = card.clientWidth || 260, s = W / 21, H = s * 16.6;
    const X = (mx) => W / 2 + mx * s, Y = (my) => s * 1.1 + my * s;
    const svg = d3.select(card).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img')
      .attr('aria-label', `${g === 'ALL' ? L.ALL : g}: ${L.factors.zone}`);
    const clip = `gk-clip-${i}`;
    svg.append('clipPath').attr('id', clip).append('rect').attr('x', X(-10)).attr('y', Y(0)).attr('width', 20 * s).attr('height', 14 * s);
    const line = d3.line().x((p) => X(p[0])).y((p) => Y(p[1]));
    const val = (z) => rows.find((r) => r.gk === g && r.level === z);
    const zg = svg.append('g').attr('clip-path', `url(#${clip})`);
    Object.keys(gkZoneShape).forEach((z) => {
      const r = val(z); const n = r ? +r.shots : 0; const p = r ? +r.sv_pct : null;
      zg.append('path').attr('d', line(gkZonePoly(z)) + 'Z')
        .style('fill', p == null ? 'var(--color-panel)' : color(p)).style('fill-opacity', n >= 10 ? 1 : 0.4)
        .style('stroke', 'var(--color-bg)').style('stroke-width', 1.5)
        .on('pointerenter pointermove', (ev) => tip.show(ev, [`${g === 'ALL' ? L.ALL : g}: ${gkLv(z)}`, r ? `${r.saves} / ${r.shots} (${r.sv_pct}%)` : '—', r ? `${L.ci} ${r.ci_lo}–${r.ci_hi}%` : '', ...(r && r.exp_pct !== '' ? [L.expLine(r.exp_pct, r.sv_pct), L.hLine(gkH(r.sv_pct, r.exp_pct)), L.pmLine((+r.sv_pct - +r.exp_pct) * gkPM / 100), (({up, down}) => L.swcLine(up, down))(gkSwcNormal(+r.sv_pct - +r.exp_pct, +r.shots, r.sv_pct))] : [])]))
        .on('pointerleave', () => tip.hide());
    });
    // court lines
    const ink = 'var(--cds-chart-axis)';
    svg.append('rect').attr('x', X(-10)).attr('y', Y(0)).attr('width', 20 * s).attr('height', 14 * s).style('fill', 'none').style('stroke', ink);
    svg.append('path').attr('d', line(gkDLine(6).filter((p) => p[1] >= 0))).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.4).attr('clip-path', `url(#${clip})`);
    svg.append('path').attr('d', line(gkDLine(9).filter((p) => p[1] >= 0))).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.1).style('stroke-dasharray', '4 3').attr('clip-path', `url(#${clip})`);
    svg.append('rect').attr('x', X(-1.5)).attr('y', Y(-0.9)).attr('width', 3 * s).attr('height', 0.9 * s).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.4);
    svg.append('text').attr('x', X(0)).attr('y', Y(-0.45)).attr('dy', '0.35em').attr('text-anchor', 'middle').style('font-size', '9px').text(L.goalLabel);
    // values
    const lab = (z, cx, cy) => {
      const r = val(z); if (!r) return;
      const k = z === '6m_C' ? 0.9 : 1;   // the 6 m centre zone is the shortest
      const p = +r.sv_pct, n = +r.shots;
      const dark = n >= 10 && p > 38, solid = n >= 10;   // solid zones: text colour follows the zone, not the theme
      const t = svg.append('text').attr('x', X(cx)).attr('y', Y(cy)).attr('text-anchor', 'middle').style('pointer-events', 'none');
      const hasE = r.exp_pct !== '';
      t.append('tspan').attr('x', X(cx)).attr('dy', hasE ? '-0.55em' : '-0.1em').style('font-size', `${12 * k}px`).style('font-weight', 600).style('fill', dark ? '#fff' : solid ? '#1f1e1b' : 'var(--color-fg)').text(`${r.sv_pct}%`);
      t.append('tspan').attr('x', X(cx)).attr('dy', '1.1em').style('font-size', `${9.5 * k}px`).style('fill', dark ? '#fff' : solid ? '#4a4945' : 'var(--cds-text-secondary)').text(`${r.saves}/${r.shots}`);
      if (hasE) t.append('tspan').attr('x', X(cx)).attr('dy', '1.1em').style('font-size', `${9 * k}px`).style('font-style', 'italic').style('fill', dark ? '#fff' : solid ? '#4a4945' : 'var(--cds-text-secondary)').text(L.expShort(r.exp_pct));
    };
    const centre = (z) => { const pts = gkZonePoly(z).filter((p) => Math.abs(p[0]) <= 10 && p[1] <= 14); return [d3.mean(pts, (p) => p[0]), d3.mean(pts, (p) => p[1])]; };
    ['wing_L', '6m_L', '6m_C', '6m_R', 'wing_R', '9m_L', '9m_C', '9m_R'].forEach((z) => {
      let [cx, cy] = centre(z);
      if (z === '6m_C') cy = 7.6; else if (z.startsWith('9m')) { cy = 11.6; if (z !== '9m_C') cx = Math.sign(cx) * 7; }
      if (z === 'wing_L') { cx = -8.6; cy = 2.6; } if (z === 'wing_R') { cx = 8.6; cy = 2.6; }
      lab(z, cx, cy);
    });
    // 7 m: a marker on the 7 m line, its value under the court
    const r7 = val('7m');
    if (r7) {
      svg.append('text').attr('x', X(0)).attr('y', Y(14.9)).attr('text-anchor', 'middle').style('font-size', '11px').style('fill', 'var(--color-fg)').text(`7m: ${r7.sv_pct}% (${r7.saves}/${r7.shots})${r7.exp_pct !== '' ? ' · ' + L.expShort(r7.exp_pct) : ''}`)
        .on('pointerenter pointermove', (ev) => tip.show(ev, [`${g === 'ALL' ? L.ALL : g}: 7m`, `${r7.saves} / ${r7.shots} (${r7.sv_pct}%)`, `${L.ci} ${r7.ci_lo}–${r7.ci_hi}%`, ...(r7.exp_pct !== '' ? [L.expLine(r7.exp_pct, r7.sv_pct), L.hLine(gkH(r7.sv_pct, r7.exp_pct)), L.pmLine((+r7.sv_pct - +r7.exp_pct) * gkPM / 100), (({up, down}) => L.swcLine(up, down))(gkSwcNormal(+r7.sv_pct - +r7.exp_pct, +r7.shots, r7.sv_pct))] : [])]))
        .on('pointerleave', () => tip.hide());
    }
  });
  // colour scale
  const lw = Math.min(260, (el.clientWidth || 300) - 20), lh = 10;
  const leg = d3.select(el).append('svg').attr('viewBox', `0 0 ${lw + 20} 40`).attr('width', lw + 20).attr('height', 40).attr('role', 'img').attr('aria-label', 'colour scale');
  const gid = 'gk-court-grad';
  const grad = leg.append('defs').append('linearGradient').attr('id', gid);
  d3.range(0, 1.01, 0.1).forEach((t) => grad.append('stop').attr('offset', t).attr('stop-color', color(t * 65)));
  leg.append('rect').attr('x', 10).attr('y', 4).attr('width', lw).attr('height', lh).style('fill', `url(#${gid})`);
  const lx = d3.scaleLinear().domain([0, 65]).range([10, 10 + lw]);
  leg.append('g').attr('class', 'axis').attr('transform', `translate(0,${4 + lh})`).call(d3.axisBottom(lx).tickValues([0, 20, 40, 60]).tickFormat((v) => v + '%').tickSize(3));
});

dash.draw('trend', (el) => {
  const L = gkL();
  const d = dash.data('gk_match');
  el.replaceChildren();
  if (d.status === 'error') { el.textContent = L.loadfail; return; }
  if (d.status !== 'ok') { el.textContent = '—'; return; }
  const rows = d.data.filter((r) => r.live !== '1').map((r) => ({...r, dt: new Date(r.date + 'T12:00:00Z'), sv: +r.sv_pct, n: +r.shots}));
  const W = el.clientWidth || 600, H = 260, m = {l: 44, r: 16, t: 10, b: 30};
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', gkUI.lang === 'ja' ? '試合別セーブ率の推移' : 'Save percentage by match');
  const x = d3.scaleUtc().domain(d3.extent(rows, (r) => r.dt)).nice().range([m.l, W - m.r]);
  const y = d3.scaleLinear().domain([0, 75]).range([H - m.b, m.t]).clamp(true);  // top at 75%; higher values sit on the top line
  svg.append('g').attr('class', 'grid').selectAll('line').data([0, 15, 30, 45, 60, 75]).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues([0, 15, 30, 45, 60, 75]).tickFormat((v) => v + '%'));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(Math.max(3, Math.floor(W / 110))).tickFormat(d3.utcFormat(gkUI.lang === 'ja' ? '%-m/%-d' : '%-d %b')));
  const tip = gkTip(el);
  d3.groups(rows, (r) => r.gk).forEach(([g, rs]) => {
    rs.sort((a, b) => a.dt - b.dt);
    const big = rs.filter((r) => r.n >= 10);
    svg.append('path').datum(big).attr('d', d3.line().x((r) => x(r.dt)).y((r) => y(r.sv))).style('fill', 'none').style('stroke', gkColor(g)).style('stroke-width', 1.5).style('opacity', 0.7);
    svg.append('g').selectAll('path').data(rs).join('path').attr('transform', (r) => `translate(${x(r.dt)},${y(r.sv)})`)
      .attr('d', d3.symbol(gkSymbol(g), 64)()).style('fill', gkColor(g)).style('opacity', (r) => r.n >= 10 ? 1 : 0.35)
      .on('pointerenter pointermove', (ev, r) => tip.show(ev, [gkMatchLabel(r), `${g}: ${r.saves} / ${r.shots} (${r.sv_pct}%)`]))
      .on('pointerleave', () => tip.hide());
  });
});

dash.draw('cond-gk-select', (sel) => {
  const L = gkL();
  sel.replaceChildren(...['ALL', ...gkList()].map((g) => new Option(g === 'ALL' ? L.ALL : g, g)));
  sel.value = gkUI.gk;
  sel.onchange = () => { gkUI.gk = sel.value; dash.draw('cond'); };
});

dash.draw('cond-f-select', (sel) => {
  const L = gkL();
  const keys = ['zone', 'zone_group', 'shot_diff', 'shooter_pos', 'time_band', 'diff_band', 'numbers', 'stint_band', 'shot_in_stint_band', 'prev_band', 'gap_band', 'venue', 'comp'];
  sel.replaceChildren(...keys.map((k) => new Option(L.factors[k], k)));
  sel.value = gkUI.factor;
  sel.onchange = () => { gkUI.factor = sel.value; dash.draw('cond'); };
});

dash.draw('cond', (el) => {
  const L = gkL();
  const d = dash.data('conditions');
  el.replaceChildren();
  if (d.status === 'error') { el.textContent = L.loadfail; return; }
  if (d.status !== 'ok') { el.textContent = '—'; return; }
  const rows = d.data.filter((r) => r.gk === gkUI.gk && r.factor === gkUI.factor)
    .map((r) => ({...r, sv: +r.sv_pct, lo: +r.ci_lo, hi: +r.ci_hi, n: +r.shots, ord: +r.order}))
    .sort((a, b) => a.ord - b.ord);
  const allSv = 100 * d3.sum(rows, (r) => +r.saves) / Math.max(1, d3.sum(rows, (r) => +r.shots));
  const W = el.clientWidth || 600, bh = 26, hasES = rows.length && rows[0].cramer_v !== undefined && rows[0].cramer_v !== '', m = {l: 10, r: hasES ? 150 : 80, t: hasES ? 24 : 6, b: 28};
  const H = m.t + Math.max(rows.length, 1) * bh + m.b;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', gkUI.lang === 'ja' ? '条件別のセーブ率と95%信頼区間' : 'Save percentage by condition with 95% intervals');
  const labels = svg.append('g');
  rows.forEach((r, i) => labels.append('text').attr('x', 0).attr('y', m.t + i * bh + bh / 2).attr('dy', '0.35em').style('fill', 'var(--color-fg)').style('font-size', '12px').text(gkLv(r.level)));
  let lw = 0; labels.selectAll('text').each(function () { lw = Math.max(lw, this.getComputedTextLength()); });
  m.l = Math.ceil(lw) + 12;
  const x = d3.scaleLinear().domain([0, 100]).range([m.l, W - m.r]);
  svg.insert('g', ':first-child').attr('class', 'grid').selectAll('line').data([0, 25, 50, 75, 100]).join('line').attr('x1', (v) => x(v)).attr('x2', (v) => x(v)).attr('y1', m.t).attr('y2', H - m.b);
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues([0, 25, 50, 75, 100]).tickFormat((v) => v + '%'));
  const col = gkUI.gk === 'ALL' ? dash.colors[0] : gkColor(gkUI.gk);
  const tip = gkTip(el);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r, i) => `translate(0,${m.t + i * bh})`);
  g.append('rect').attr('x', x(0)).attr('y', 5).attr('height', bh - 10).attr('width', (r) => Math.max(1, x(r.sv) - x(0))).style('fill', col).style('opacity', 0.85);
  g.append('line').attr('x1', (r) => x(r.lo)).attr('x2', (r) => x(r.hi)).attr('y1', bh / 2).attr('y2', bh / 2).style('stroke', 'var(--color-fg)').style('stroke-width', 1.2);
  g.append('text').attr('x', (r) => x(Math.max(r.hi, r.sv)) + 6).attr('y', bh / 2).attr('dy', '0.35em').text((r) => `${r.sv_pct}%  n=${r.n}${hasES ? `  ${L.pmShort((r.sv - allSv) * gkPM / 100)}` : ''}`);
  g.append('rect').attr('x', 0).attr('width', W).attr('height', bh).style('fill', 'transparent')
    .on('pointerenter pointermove', (ev, r) => tip.show(ev, [`${L.factors[r.factor]}: ${gkLv(r.level)}`, `${r.saves} / ${r.shots} (${r.sv_pct}%)`, `${L.ci} ${r.ci_lo}–${r.ci_hi}%`, ...(hasES ? [L.hAll(+r.h_vs_all), L.pmLine((r.sv - allSv) * gkPM / 100), (({up, down}) => L.swcLine(up, down))(gkSwcNormal(r.sv - allSv, r.n, r.sv))] : [])]))
    .on('pointerleave', () => tip.hide());
  if (hasES) svg.append('text').attr('x', 0).attr('y', 12).style('font-size', '11px').style('fill', 'var(--cds-text-secondary)').text(L.vText(rows[0].cramer_v, rows[0].p_chi2));
  if (!rows.length) svg.append('text').attr('x', 10).attr('y', 20).text(L.none);
});

window.gkTerm = function (code) {
  const L = gkL();
  const [f, lev, ref] = code.split(':');
  if (!lev) return L.factors[f] ?? f;
  const lab = f === 'gk' || f === 'comp' ? lev : (f === 'time_band' ? lev + (gkUI.lang === 'ja' ? '分' : ' min') : gkLv(lev));
  const refl = f === 'gk' || f === 'comp' ? ref : (f === 'time_band' ? ref + (gkUI.lang === 'ja' ? '分' : ' min') : gkLv(ref));
  return `${L.factors[f] ?? f}: ${lab} (vs ${refl})`;
};

dash.draw('model', (el) => {
  const L = gkL();
  const d = dash.data('model');
  el.replaceChildren();
  if (d.status === 'error') { el.textContent = L.loadfail; return; }
  if (d.status !== 'ok') { el.textContent = '—'; return; }
  if (!d.data.length) { el.textContent = L.modelNone; return; }
  const rows = d.data.map((r) => ({...r, or: +r.OR, lo: +r.lo, hi: +r.hi, p: +r.p, label: gkTerm(r.term)}));
  const W = el.clientWidth || 600, bh = 22, m = {l: 10, r: 60, t: 6, b: 30};
  const H = m.t + rows.length * bh + m.b;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', gkUI.lang === 'ja' ? 'セーブのオッズ比と95%信頼区間' : 'Odds ratios for a save with 95% intervals');
  const labels = svg.append('g');
  rows.forEach((r, i) => labels.append('text').attr('x', 0).attr('y', m.t + i * bh + bh / 2).attr('dy', '0.35em').style('fill', 'var(--color-fg)').style('font-size', '12px').text(r.label));
  let lw = 0; labels.selectAll('text').each(function () { lw = Math.max(lw, this.getComputedTextLength()); });
  m.l = Math.min(Math.ceil(lw) + 12, W * 0.6);
  const x = d3.scaleLog().domain([0.2, 5]).range([m.l, W - m.r]).clamp(true);
  svg.append('line').attr('x1', x(1)).attr('x2', x(1)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues([0.25, 0.5, 1, 2, 4]).tickFormat((v) => String(v)));
  const tip = gkTip(el);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r, i) => `translate(0,${m.t + i * bh})`);
  g.append('line').attr('x1', (r) => x(r.lo)).attr('x2', (r) => x(r.hi)).attr('y1', bh / 2).attr('y2', bh / 2).style('stroke', dash.colors[0]).style('stroke-width', 1.5);
  g.append('circle').attr('cx', (r) => x(r.or)).attr('cy', bh / 2).attr('r', 4.5).style('stroke', dash.colors[0]).style('stroke-width', 1.5).style('fill', (r) => r.p < 0.05 ? dash.colors[0] : 'var(--color-bg)');
  g.append('rect').attr('x', 0).attr('width', W).attr('height', bh).style('fill', 'transparent')
    .on('pointerenter pointermove', (ev, r) => tip.show(ev, [r.label, `${L.oddsratio} ${r.or.toFixed(2)} (${L.ci} ${r.lo.toFixed(2)}–${r.hi.toFixed(2)})`, `p = ${r.p.toFixed(3)}`]))
    .on('pointerleave', () => tip.hide());
});

dash.draw('match-table', (tb) => {
  const d = dash.data('gk_match');
  if (d.status !== 'ok') { tb.replaceChildren(); return; }
  const rows = [...d.data].sort((a, b) => d3.descending(a.date, b.date) || d3.ascending(a.gk, b.gk));
  const F = [['date', ''], ['comp', ''], ['round', ''], ['opponent', ''], ['venue', ''], ['final_score', ''], ['gk', ''], ['shots', 'n'], ['saves', 'n'], ['sv_pct', 'n'], ['pen_saves', 'n'], ['pen_shots', 'n']];
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr'); tr.dataset.key = r.key;
    F.forEach(([f, c]) => { const td = document.createElement('td'); td.textContent = f === 'venue' ? gkLv(r[f]) : f === 'final_score' && r.live === '1' ? `${r[f]} (${gkL().live})` : r[f]; if (c) td.className = c; tr.appendChild(td); });
    return tr;
  }));
});

// Season name in the title (the public page sets window.gkSeasonId; otherwise the current season).
dash.draw('season-name', (el) => { el.textContent = window.gkSeasonId || gkL().season; });
// Opening summary: each goalkeeper's save % and the save % by zone group, from the season's data.
dash.draw('takeaway', (el) => {
  const L = gkL(), se = dash.data('gk_season'), co = dash.data('conditions');
  if (se.status !== 'ok' || co.status !== 'ok') { el.textContent = '—'; return; }
  const sv = (g) => (se.data.find((r) => r.key === `ALL_${g}_all`) || {}).sv_pct ?? '—';
  const zv = (z) => (co.data.find((r) => r.key === `ALL_zone_group_${z}`) || {}).sv_pct ?? '—';
  el.replaceChildren();
  const b = (txt) => { const x = document.createElement('b'); x.textContent = txt; return x; };
  // build the sentence with the numbers in bold
  const parts = gkList().map((g) => `${g} \u0000${sv(g)}\u0000%`);
  const zone = {'9m': `\u0000${zv('9m')}\u0000`, wing: `\u0000${zv('wing')}\u0000`, '6m': `\u0000${zv('6m')}\u0000`, '7m': `\u0000${zv('7m')}\u0000`};
  (L.tkSv(parts) + L.tkZone(zone)).split('\u0000').forEach((t, i) => el.append(i % 2 ? b(t) : t));
});
// One card per goalkeeper of the season.
dash.draw('kpi-cards', (el) => {
  const L = gkL(), se = dash.data('gk_season');
  el.replaceChildren();
  if (se.status !== 'ok') { el.textContent = '—'; return; }
  const get = (k) => se.data.find((r) => r.key === k) || {};
  gkList().forEach((g) => {
    const a = get(`ALL_${g}_all`), as = get(`ASOBAL_${g}_all`), cl = get(`CL_${g}_all`), p7 = get(`ALL_${g}_7m`);
    const card = document.createElement('div'); card.className = 'gk-card';
    const h = document.createElement('h3'); const sw = document.createElement('span'); sw.className = 'gk-swatch'; sw.style.background = gkColor(g);
    h.append(sw, gkFullName[g] || g);
    const big = document.createElement('div'); big.className = 'gk-big'; big.textContent = `${a.sv_pct ?? '—'}%`;
    const s1 = document.createElement('div'); s1.className = 'gk-sub'; s1.textContent = `${L.cardAll} ${a.saves ?? '—'} / ${a.shots ?? '—'}`;
    const s2 = document.createElement('div'); s2.className = 'gk-sub'; const tc = (dash.data('teams').data || []).find((r) => r.team === dash.team())?.comps || 'ASOBAL+CL';
    s2.textContent = tc === 'ASOBAL+CL' ? `ASOBAL ${as.sv_pct ?? '—'}% · CL ${cl.sv_pct ?? '—'}%` : `${tc} ${(tc === 'CL' ? cl : as).sv_pct ?? '—'}%`;
    const s3 = document.createElement('div'); s3.className = 'gk-sub'; s3.textContent = `7m ${p7.saves ?? 0} / ${p7.shots ?? 0}`;
    card.append(h, big, s1, s2, s3); el.appendChild(card);
  });
});

// ---------------------------------------------------------------- team choice and league ranking
gkUI.rcomp = 'ALL'; gkUI.rlevel = 'gk'; gkUI.rmin = 100;
window.gkRankT = {
  ja: {both: 'ASOBAL＋CL', asobal: 'ASOBAL', cl: 'CLのみ', shown: (n, all, tau) => `表示 ${n} / ${all}（本当の差のばらつき τ ≈ ${tau}／100本）`, matches: (n) => `${n}試合`,
    tip: (r) => [`${r.gk === 'ALL' ? r.team_name : r.gk + '（' + r.team_name + '）'}`, `セーブ ${r.saves}/${r.shots}（${r.sv_pct}%）・見込み ${r.exp_pct}%・${r.matches}試合`,
      `期待との差（割引前）${+r.sax_raw >= 0 ? '+' : ''}${(+r.sax_raw).toFixed(1)}／100本（95%: ${(+r.raw_lo).toFixed(1)}〜${(+r.raw_hi).toFixed(1)}）`,
      `推定値 ${+r.sax_shrunk >= 0 ? '+' : ''}${(+r.sax_shrunk).toFixed(1)}／100本（95%: ${(+r.lo95).toFixed(1)}〜${(+r.hi95).toFixed(1)}）`],
    axis: '期待との差（100本あたり、推定値）', none: '条件に合うGKがいません'},
  en: {both: 'ASOBAL + CL', asobal: 'ASOBAL', cl: 'CL only', shown: (n, all, tau) => `showing ${n} of ${all} (spread of true differences τ ≈ ${tau} per 100 shots)`, matches: (n) => `${n} matches`,
    tip: (r) => [`${r.gk === 'ALL' ? r.team_name : r.gk + ' (' + r.team_name + ')'}`, `saves ${r.saves}/${r.shots} (${r.sv_pct}%) · expected ${r.exp_pct}% · ${r.matches} matches`,
      `above expected, raw ${+r.sax_raw >= 0 ? '+' : ''}${(+r.sax_raw).toFixed(1)} per 100 (95%: ${(+r.raw_lo).toFixed(1)} to ${(+r.raw_hi).toFixed(1)})`,
      `estimate ${+r.sax_shrunk >= 0 ? '+' : ''}${(+r.sax_shrunk).toFixed(1)} per 100 (95%: ${(+r.lo95).toFixed(1)} to ${(+r.hi95).toFixed(1)})`],
    axis: 'Saves above expected per 100 shots (estimate)', none: 'No goalkeeper meets these settings'},
  es: {both: 'ASOBAL + CL', asobal: 'ASOBAL', cl: 'Solo CL', shown: (n, all, tau) => `se muestran ${n} de ${all} (dispersión real τ ≈ ${tau} por 100 lanzamientos)`, matches: (n) => `${n} partidos`,
    tip: (r) => [`${r.gk === 'ALL' ? r.team_name : r.gk + ' (' + r.team_name + ')'}`, `paradas ${r.saves}/${r.shots} (${r.sv_pct}%) · esperado ${r.exp_pct}% · ${r.matches} partidos`,
      `sobre lo esperado, bruto ${+r.sax_raw >= 0 ? '+' : ''}${(+r.sax_raw).toFixed(1)} por 100 (95%: ${(+r.raw_lo).toFixed(1)} a ${(+r.raw_hi).toFixed(1)})`,
      `estimación ${+r.sax_shrunk >= 0 ? '+' : ''}${(+r.sax_shrunk).toFixed(1)} por 100 (95%: ${(+r.lo95).toFixed(1)} a ${(+r.hi95).toFixed(1)})`],
    axis: 'Paradas sobre lo esperado por 100 lanzamientos (estimación)', none: 'Ningún portero cumple estas condiciones'}
};
const gkRT = () => gkRankT[gkUI.lang] || gkRankT.ja;

dash.draw('team-select', (sel) => {
  const d = dash.data('teams');
  if (d.status !== 'ok') { sel.replaceChildren(); return; }
  const T = gkRT();
  const groups = [['ASOBAL+CL', T.both], ['ASOBAL', T.asobal], ['CL', T.cl]];
  sel.replaceChildren(...groups.map(([c, lab]) => {
    const g = document.createElement('optgroup'); g.label = lab;
    g.append(...d.data.filter((r) => r.comps === c).sort((a, b) => d3.ascending(a.name, b.name)).map((r) => new Option(r.name, r.team)));
    return g;
  }).filter((g) => g.children.length));
  sel.value = dash.team();
  sel.onchange = () => gkSetTeam(sel.value);
});
dash.draw('team-name', (el) => { el.textContent = gkTeamName(); });

document.querySelectorAll('[data-rcomp]').forEach((b) => b.addEventListener('click', () => {
  gkUI.rcomp = b.dataset.rcomp;
  document.querySelectorAll('[data-rcomp]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.rcomp === gkUI.rcomp)));
  dash.draw('rank-chart'); dash.draw('rank-note');
}));
document.querySelectorAll('[data-rlevel]').forEach((b) => b.addEventListener('click', () => {
  gkUI.rlevel = b.dataset.rlevel;
  document.querySelectorAll('[data-rlevel]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.rlevel === gkUI.rlevel)));
  dash.draw('rank-chart'); dash.draw('rank-note');
}));
document.querySelectorAll('#gk-rmin').forEach((s) => s.addEventListener('change', () => { gkUI.rmin = +s.value; dash.draw('rank-chart'); dash.draw('rank-note'); }));

const gkRankRows = () => {
  const d = dash.data('ranking');
  if (d.status !== 'ok') return null;
  const all = d.data.filter((r) => r.comp === gkUI.rcomp && r.level === gkUI.rlevel);
  const min = gkUI.rlevel === 'gk' ? gkUI.rmin : 0;
  return {all, rows: all.filter((r) => +r.shots >= min).sort((a, b) => +b.sax_shrunk - +a.sax_shrunk)};
};
dash.draw('rank-note', (el) => {
  const x = gkRankRows();
  if (!x) { el.textContent = '—'; return; }
  el.textContent = gkRT().shown(x.rows.length, x.all.length, x.all.length ? (+x.all[0].tau).toFixed(1) : '—');
});
dash.draw('rank-chart', (el) => {
  const L = gkL(), T = gkRT(), x = gkRankRows();
  el.replaceChildren();
  if (!x) { el.textContent = '—'; return; }
  const rows = x.rows;
  if (!rows.length) { el.textContent = T.none; return; }
  const team = dash.team();
  const W = el.clientWidth || 700, bh = 20, m = {l: 10, r: 170, t: 8, b: 34};
  const H = m.t + rows.length * bh + m.b;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', T.axis);
  const lab = (r) => `${+r.rank}. ${r.gk === 'ALL' ? r.team_name : r.gk + ' · ' + r.team_name}`;
  const labels = svg.append('g');
  rows.forEach((r, i) => labels.append('text').attr('x', 0).attr('y', m.t + i * bh + bh / 2).attr('dy', '0.35em')
    .style('fill', r.team === team ? dash.colors[1] : 'var(--color-fg)').style('font-weight', r.team === team ? 600 : 400).style('font-size', '12px').text(lab(r)));
  let lw = 0; labels.selectAll('text').each(function () { lw = Math.max(lw, this.getComputedTextLength()); });
  m.l = Math.min(Math.ceil(lw) + 12, W * 0.45);
  const ext = d3.extent([...rows.map((r) => +r.lo95), ...rows.map((r) => +r.hi95), ...rows.map((r) => +r.sax_raw), -5, 5]);
  const lim = Math.min(30, Math.max(Math.abs(ext[0]), Math.abs(ext[1])));
  const xs = d3.scaleLinear().domain([-lim, lim]).nice().range([m.l, W - m.r]).clamp(true);
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(xs).ticks(6).tickFormat((v) => (v > 0 ? '+' : '') + v));
  svg.append('text').attr('x', (m.l + W - m.r) / 2).attr('y', H - 4).attr('text-anchor', 'middle').style('fill', 'var(--color-fg-muted)').style('font-size', '11px').text(T.axis);
  // the smallest worthwhile change, ±2 points
  svg.append('rect').attr('x', xs(-gkSWC)).attr('width', xs(gkSWC) - xs(-gkSWC)).attr('y', m.t).attr('height', rows.length * bh).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.6);
  svg.append('line').attr('x1', xs(0)).attr('x2', xs(0)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
  const tip = gkTip(el);
  const g = svg.append('g').selectAll('g').data(rows).join('g').attr('class', 'gk-rank-row').attr('transform', (r, i) => `translate(0,${m.t + i * bh})`);
  g.append('rect').attr('class', 'gk-rank-bg').attr('x', 0).attr('width', W).attr('height', bh).style('fill', 'transparent');
  const col = (r) => (r.team === team ? dash.colors[1] : dash.colors[0]);
  g.append('line').attr('x1', (r) => xs(+r.lo95)).attr('x2', (r) => xs(+r.hi95)).attr('y1', bh / 2).attr('y2', bh / 2).style('stroke', col).style('stroke-width', 2).style('opacity', 0.7);
  g.append('circle').attr('cx', (r) => xs(+r.sax_raw)).attr('cy', bh / 2).attr('r', 3).style('fill', 'none').style('stroke', 'var(--color-fg-muted)');
  g.append('circle').attr('cx', (r) => xs(+r.sax_shrunk)).attr('cy', bh / 2).attr('r', 4.5).style('fill', col);
  g.append('text').attr('x', W - m.r + 8).attr('y', bh / 2).attr('dy', '0.35em').style('font-size', '11px').style('fill', 'var(--color-fg)')
    .style('font-variant-numeric', 'tabular-nums')
    .text((r) => `${+r.sax_shrunk >= 0 ? '+' : ''}${(+r.sax_shrunk).toFixed(1)}  ${L.pmShort(+r.goals_pm)}  n=${r.shots}`);
  g.on('pointerenter pointermove', (ev, r) => tip.show(ev, [...T.tip(r), L.pmLine(+r.goals_pm), L.swcLine(+r.p_up, +r.p_down)]))
    .on('pointerleave', () => tip.hide())
    .on('click', (ev, r) => { if (r.team !== dash.team()) gkSetTeam(r.team); });
});


// ---------------------------------------------------------------- shot difficulty and the difficulty-adjusted rating
gkUI.dcomp = 'ALL'; gkUI.dband = 'ALL';
['dcomp', 'dband'].forEach((k) => document.querySelectorAll(`[data-${k}]`).forEach((b) => b.addEventListener('click', () => {
  gkUI[k] = b.dataset[k];
  document.querySelectorAll(`[data-${k}]`).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset[k] === gkUI[k])));
  dash.draw('diff-table'); dash.draw('diff-chart');
})));
const gkDiffT = {
  ja: {all: 'チーム合計', x: '難易度：見込みセーブ率（%、左ほど難しい）', y: '期待との差（100本あたり）', none: 'この条件のシュートはありません', n: (n) => `${n}本`,
    tip: (r) => [`${r.gk === 'ALL' ? r.team_name : r.gk + '（' + r.team_name + '）'}`, `難易度（見込み）${r.exp_pct}%・実際 ${r.sv_pct}%（${r.saves}/${r.shots}）`, `期待との差 ${+r.sax100 >= 0 ? '+' : ''}${(+r.sax100).toFixed(1)}／100本（95%: ${(+r.lo95).toFixed(1)}〜${(+r.hi95).toFixed(1)}）`, `位置：6m ${r.mix_6m}%・9m ${r.mix_9m}%・ウイング ${r.mix_wing}%・7m ${r.mix_7m}%`]},
  en: {all: 'Team total', x: 'Difficulty: expected save % (harder to the left)', y: 'Saves above expected per 100 shots', none: 'No shots under these settings', n: (n) => `${n} shots`,
    tip: (r) => [`${r.gk === 'ALL' ? r.team_name : r.gk + ' (' + r.team_name + ')'}`, `difficulty (expected) ${r.exp_pct}% · actual ${r.sv_pct}% (${r.saves}/${r.shots})`, `above expected ${+r.sax100 >= 0 ? '+' : ''}${(+r.sax100).toFixed(1)} per 100 (95%: ${(+r.lo95).toFixed(1)} to ${(+r.hi95).toFixed(1)})`, `zones: 6m ${r.mix_6m}% · 9m ${r.mix_9m}% · wing ${r.mix_wing}% · 7m ${r.mix_7m}%`]},
  es: {all: 'Total del equipo', x: 'Dificultad: % esperado de paradas (más difícil a la izquierda)', y: 'Paradas sobre lo esperado por 100', none: 'No hay lanzamientos con estos filtros', n: (n) => `${n} lanz.`,
    tip: (r) => [`${r.gk === 'ALL' ? r.team_name : r.gk + ' (' + r.team_name + ')'}`, `dificultad (esperado) ${r.exp_pct}% · real ${r.sv_pct}% (${r.saves}/${r.shots})`, `sobre lo esperado ${+r.sax100 >= 0 ? '+' : ''}${(+r.sax100).toFixed(1)} por 100 (95%: ${(+r.lo95).toFixed(1)} a ${(+r.hi95).toFixed(1)})`, `zonas: 6m ${r.mix_6m}% · 9m ${r.mix_9m}% · extremo ${r.mix_wing}% · 7m ${r.mix_7m}%`]}
};
const gkDT = () => gkDiffT[gkUI.lang] || gkDiffT.ja;
const gkDiffRows = () => {
  const d = dash.data('difficulty');
  return d.status === 'ok' ? d.data.filter((r) => r.comp === gkUI.dcomp && r.dband === gkUI.dband) : null;
};
dash.draw('diff-table', (tb) => {
  const rows = gkDiffRows();
  if (!rows) { tb.replaceChildren(); return; }
  const team = dash.team(), T = gkDT(), L = gkL();
  const mine = rows.filter((r) => r.team === team).sort((a, b) => (a.gk === 'ALL') - (b.gk === 'ALL') || +b.shots - +a.shots);
  if (!mine.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 10; td.textContent = T.none; tr.append(td); tb.replaceChildren(tr); return; }
  const sg = (v) => `${+v >= 0 ? '+' : ''}${(+v).toFixed(1)}`;
  tb.replaceChildren(...mine.map((r) => {
    const tr = document.createElement('tr');
    const cells = [r.gk === 'ALL' ? T.all : r.gk, r.shots, r.exp_pct + '%', r.mix_6m + '%', r.mix_9m + '%', r.mix_wing + '%', r.mix_7m + '%', r.sv_pct + '%',
      `${sg(r.sax100)} (${(+r.lo95).toFixed(1)}〜${(+r.hi95).toFixed(1)})`, sg(r.goals_pm)];
    cells.forEach((c, i) => { const td = document.createElement('td'); td.textContent = c; if (i) td.className = 'n'; if (i === 0 && r.gk !== 'ALL') { const sw = document.createElement('i'); sw.className = 'gk-swatch'; sw.style.background = gkColor(r.gk); td.prepend(sw); } tr.append(td); });
    if (r.gk === 'ALL') tr.style.fontWeight = 600;
    return tr;
  }));
});
dash.draw('diff-chart', (el) => {
  const rows0 = gkDiffRows(), T = gkDT(), L = gkL();
  el.replaceChildren();
  if (!rows0) { el.textContent = '—'; return; }
  const team = dash.team();
  const rows = rows0.filter((r) => r.gk !== 'ALL' && +r.shots >= 30);
  if (!rows.length) { el.textContent = T.none; return; }
  const W = el.clientWidth || 700, H = 380, m = {l: 52, r: 16, t: 12, b: 44};
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', T.y);
  const x = d3.scaleLinear().domain(d3.extent(rows, (r) => +r.exp_pct)).nice().range([m.l, W - m.r]);
  const ylim = Math.min(30, d3.max(rows, (r) => Math.abs(+r.sax100)) || 10);
  const y = d3.scaleLinear().domain([-ylim, ylim]).nice().range([H - m.b, m.t]).clamp(true);
  svg.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
  svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat((v) => v + '%'));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat((v) => (v > 0 ? '+' : '') + v));
  svg.append('text').attr('x', (m.l + W - m.r) / 2).attr('y', H - 6).attr('text-anchor', 'middle').style('fill', 'var(--color-fg-muted)').style('font-size', '11px').text(T.x);
  svg.append('text').attr('transform', `translate(12,${(m.t + H - m.b) / 2}) rotate(-90)`).attr('text-anchor', 'middle').style('fill', 'var(--color-fg-muted)').style('font-size', '11px').text(T.y);
  const tip = gkTip(el);
  const r0 = d3.scaleSqrt().domain([0, d3.max(rows, (r) => +r.shots)]).range([2, 9]);
  const others = rows.filter((r) => r.team !== team), mine = rows.filter((r) => r.team === team);
  const pts = (data, isMine) => svg.append('g').selectAll('circle').data(data).join('circle').attr('cx', (r) => x(+r.exp_pct)).attr('cy', (r) => y(+r.sax100)).attr('r', (r) => r0(+r.shots))
    .style('fill', (r) => isMine ? gkColor(r.gk) : 'var(--cds-chart-axis)').style('opacity', isMine ? 0.95 : 0.45).style('stroke', isMine ? 'var(--color-bg)' : 'none')
    .on('pointerenter pointermove', (ev, r) => tip.show(ev, [...T.tip(r), L.pmLine(+r.goals_pm)])).on('pointerleave', () => tip.hide());
  pts(others, false); pts(mine, true);
  svg.append('g').selectAll('text').data(mine).join('text').attr('x', (r) => x(+r.exp_pct) + r0(+r.shots) + 3).attr('y', (r) => y(+r.sax100)).attr('dy', '0.35em')
    .style('font-size', '12px').style('font-weight', 600).style('fill', (r) => gkColor(r.gk)).text((r) => r.gk);
});

// shot difficulty colours for the timeline bars (darker = harder)
window.gkDiffColor = {easy: '#D1D1D1', medium: '#8F8F8F', hard: '#4A4A4A'};
