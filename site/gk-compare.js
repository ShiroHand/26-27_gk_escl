// The goalkeeper comparison page: up to four goalkeepers of any team, side by side.
// Reads the same CSVs as the team dashboard (data/), uses gk-core.js for language, zones and tooltips.
(function () {
  const MAX = 4;
  const SLOT_COLORS = ['#2f6fd0', '#d9822b', '#2a9d6b', '#8a5cc9'];
  const SLOT_SYMBOLS = [d3.symbolCircle, d3.symbolSquare, d3.symbolTriangle, d3.symbolDiamond];
  const ZONE_GROUPS = ['7m', '6m', 'wing', '9m'];             // hardest to easiest
  const ZONE_GREYS = {'7m': '#3f3e3a', '6m': '#6f6d67', wing: '#a19e96', '9m': '#d3d0c8'};
  const BANDS = ['ALL', 'hard', 'medium', 'easy'];

  const S = {sel: [], comp: 'ALL', cmetric: 'sax', cband: 'ALL', tmetric: 'cum', tband: 'ALL', ewho: 'all'};
  const D = {};   // loaded tables
  let ready = false;

  // ------------------------------------------------------------------ text
  const T = {
    ja: {
      cover: (a, c, d) => `対象：ASOBAL ${a} 試合・CL ${c} 試合（最新 ${d}）`,
      pick: 'GKを選ぶ', none: 'GKを選んでください（最大4人）', remove: '外す',
      noRec: 'この大会の記録なし', shots: (n) => `${n}本`, matches: (n) => `${n}試合`,
      cardSub: (r) => `実際 ${r.sv_pct}%・見込み ${r.exp_pct}%（${r.shots}本・${r.matches}試合）`,
      cardCI: (lo, hi) => `95%区間 ${sg(lo)}〜${sg(hi)}・割り引く前 `,
      cardPM: (g) => `1試合あたり ${sg(g)}点（枠内50本換算、＋は失点が減る側）`,
      cardRank: (k, n) => `100本以上のGK ${n}人中 ${k}位`, cardNoRank: '100本未満のため順位なし',
      per100: '／100本', estAxis: '期待との差（100本あたり、推定値）', allGK: '全GK（100本以上）',
      bandAxis: '期待との差（100本あたり）', bandName: {ALL: 'すべて', hard: '難しい', medium: '普通', easy: '易しい'},
      mixDiff: (p) => `難易度 ${p}%`, zone: {'7m': '7m', '6m': '6m', wing: 'ウイング', '9m': '9m'},
      courtSum: (r) => r ? `枠内 ${r.n}本・実際 ${r.sv.toFixed(1)}%・見込み ${r.ex.toFixed(1)}%・差 ${sg(r.sv - r.ex)}` : 'この条件のシュートはありません',
      zTip: (g, z, r) => [`${g}: ${z}`, `セーブ ${r.k}/${r.n}（${r.sv.toFixed(1)}%）・見込み ${r.ex.toFixed(1)}%`, `期待との差 ${sg(r.sv - r.ex)}ポイント（1試合あたり ${sg((r.sv - r.ex) / 2)}点）`, `95%区間（セーブ率）${r.lo.toFixed(1)}〜${r.hi.toFixed(1)}%`],
      saxLeg: '期待との差（ポイント）', svLeg: 'セーブ率',
      trendY: {cum: '累積の期待との差（100本あたり）', sax: '期待との差（100本あたり）', sv: 'セーブ率'},
      mTip: (g, r) => [`${g}`, `${r.date} ${r.comp} ${r.venue === 'home' ? 'vs' : '@'} ${r.opponent}`, `この試合：セーブ ${r.k}/${r.n}（${(100 * r.k / r.n).toFixed(1)}%）・見込み ${(100 * r.e / r.n).toFixed(1)}%・差 ${sg(100 * (r.k - r.e) / r.n)}／100本`, `累積：${r.cn}本・期待との差 ${sg(r.cum)}／100本（${sg(r.ck - r.ce)}本）`],
      tTip: (g, a, b, r) => [`${g}  ${a}–${b}分`, `セーブ ${r.saves}/${r.n}（${r.sv_pct}%）・見込み ${r.exp_pct}%`, `期待との差 ${sg(r.sax_per100)}／100本（95%: ${r.lo95}〜${r.hi95}）`],
      bTip: (g, b, r) => [`${g}・${b}`, `セーブ ${r.saves}/${r.shots}（${r.sv_pct}%）・見込み ${r.exp_pct}%`, `期待との差 ${sg(r.sax100)}／100本（95%: ${(+r.lo95).toFixed(1)}〜${(+r.hi95).toFixed(1)}）`, `1試合あたり ${sg(r.goals_pm)}点（50本換算）`],
      eTip: (g, r) => [`${g}`, `推定値 ${sg(r.sax_shrunk)}／100本（95%: ${sg(r.lo95)}〜${sg(r.hi95)}）`, `割り引く前 ${sg(r.sax_raw)}（95%: ${sg(r.raw_lo)}〜${sg(r.raw_hi)}）`, `${r.shots}本・実際 ${r.sv_pct}%・見込み ${r.exp_pct}%`, `良い側に1試合1点を超える確率 ${Math.round(100 * r.p_up)}%・悪い側 ${Math.round(100 * r.p_down)}%`],
      minX: '試合時間（分）', elX: '出場してからの経過時間（分）', noData: '選んだGKにこの条件の記録がありません',
      fmtDate: '%-m/%-d'
    },
    en: {
      cover: (a, c, d) => `Covers ${a} ASOBAL and ${c} CL matches (latest ${d})`,
      pick: 'Pick a goalkeeper', none: 'Pick goalkeepers (up to four)', remove: 'Remove',
      noRec: 'No record in this competition', shots: (n) => `${n} shots`, matches: (n) => `${n} matches`,
      cardSub: (r) => `actual ${r.sv_pct}% · expected ${r.exp_pct}% (${r.shots} shots · ${r.matches} matches)`,
      cardCI: (lo, hi) => `95% interval ${sg(lo)} to ${sg(hi)} · raw `,
      cardPM: (g) => `${sg(g)} goals per match (50 shots on target; + = fewer conceded)`,
      cardRank: (k, n) => `${ord(k)} of ${n} goalkeepers with 100+ shots`, cardNoRank: 'Under 100 shots: not ranked',
      per100: ' per 100', estAxis: 'Saves above expected per 100 (estimate)', allGK: 'All goalkeepers (100+ shots)',
      bandAxis: 'Saves above expected per 100', bandName: {ALL: 'All', hard: 'Hard', medium: 'Medium', easy: 'Easy'},
      mixDiff: (p) => `difficulty ${p}%`, zone: {'7m': '7m', '6m': '6m', wing: 'wing', '9m': '9m'},
      courtSum: (r) => r ? `${r.n} shots on target · actual ${r.sv.toFixed(1)}% · expected ${r.ex.toFixed(1)}% · difference ${sg(r.sv - r.ex)}` : 'No shots under these settings',
      zTip: (g, z, r) => [`${g}: ${z}`, `saves ${r.k}/${r.n} (${r.sv.toFixed(1)}%) · expected ${r.ex.toFixed(1)}%`, `above expected ${sg(r.sv - r.ex)} points (${sg((r.sv - r.ex) / 2)} goals per match)`, `95% interval (save %) ${r.lo.toFixed(1)}–${r.hi.toFixed(1)}%`],
      saxLeg: 'Above expected (points)', svLeg: 'Save %',
      trendY: {cum: 'Running saves above expected per 100', sax: 'Saves above expected per 100', sv: 'Save %'},
      mTip: (g, r) => [`${g}`, `${r.date} ${r.comp} ${r.venue === 'home' ? 'vs' : '@'} ${r.opponent}`, `this match: saves ${r.k}/${r.n} (${(100 * r.k / r.n).toFixed(1)}%) · expected ${(100 * r.e / r.n).toFixed(1)}% · ${sg(100 * (r.k - r.e) / r.n)} per 100`, `running: ${r.cn} shots · ${sg(r.cum)} per 100 (${sg(r.ck - r.ce)} saves)`],
      tTip: (g, a, b, r) => [`${g}  ${a}–${b} min`, `saves ${r.saves}/${r.n} (${r.sv_pct}%) · expected ${r.exp_pct}%`, `above expected ${sg(r.sax_per100)} per 100 (95%: ${r.lo95} to ${r.hi95})`],
      bTip: (g, b, r) => [`${g} · ${b}`, `saves ${r.saves}/${r.shots} (${r.sv_pct}%) · expected ${r.exp_pct}%`, `above expected ${sg(r.sax100)} per 100 (95%: ${(+r.lo95).toFixed(1)} to ${(+r.hi95).toFixed(1)})`, `${sg(r.goals_pm)} goals per match (50 shots)`],
      eTip: (g, r) => [`${g}`, `estimate ${sg(r.sax_shrunk)} per 100 (95%: ${sg(r.lo95)} to ${sg(r.hi95)})`, `raw ${sg(r.sax_raw)} (95%: ${sg(r.raw_lo)} to ${sg(r.raw_hi)})`, `${r.shots} shots · actual ${r.sv_pct}% · expected ${r.exp_pct}%`, `chance of more than 1 goal per match better ${Math.round(100 * r.p_up)}% · worse ${Math.round(100 * r.p_down)}%`],
      minX: 'Match time (min)', elX: 'Minutes since coming on', noData: 'No record for the chosen goalkeepers under these settings',
      fmtDate: '%-d %b'
    },
    es: {
      cover: (a, c, d) => `${a} partidos de ASOBAL y ${c} de Champions (último ${d})`,
      pick: 'Elige un portero', none: 'Elige porteros (hasta cuatro)', remove: 'Quitar',
      noRec: 'Sin registros en esta competición', shots: (n) => `${n} lanz.`, matches: (n) => `${n} partidos`,
      cardSub: (r) => `real ${r.sv_pct}% · esperado ${r.exp_pct}% (${r.shots} lanz. · ${r.matches} partidos)`,
      cardCI: (lo, hi) => `intervalo del 95% ${sg(lo)} a ${sg(hi)} · bruto `,
      cardPM: (g) => `${sg(g)} goles por partido (50 lanzamientos a puerta; + = menos encajados)`,
      cardRank: (k, n) => `${k}.º de ${n} porteros con 100+ lanzamientos`, cardNoRank: 'Menos de 100 lanzamientos: sin puesto',
      per100: ' por 100', estAxis: 'Paradas sobre lo esperado por 100 (estimación)', allGK: 'Todos los porteros (100+)',
      bandAxis: 'Paradas sobre lo esperado por 100', bandName: {ALL: 'Todos', hard: 'Difícil', medium: 'Media', easy: 'Fácil'},
      mixDiff: (p) => `dificultad ${p}%`, zone: {'7m': '7m', '6m': '6m', wing: 'extremo', '9m': '9m'},
      courtSum: (r) => r ? `${r.n} lanz. a puerta · real ${r.sv.toFixed(1)}% · esperado ${r.ex.toFixed(1)}% · diferencia ${sg(r.sv - r.ex)}` : 'No hay lanzamientos con estos filtros',
      zTip: (g, z, r) => [`${g}: ${z}`, `paradas ${r.k}/${r.n} (${r.sv.toFixed(1)}%) · esperado ${r.ex.toFixed(1)}%`, `sobre lo esperado ${sg(r.sv - r.ex)} puntos (${sg((r.sv - r.ex) / 2)} goles por partido)`, `intervalo del 95% (% de paradas) ${r.lo.toFixed(1)}–${r.hi.toFixed(1)}%`],
      saxLeg: 'Sobre lo esperado (puntos)', svLeg: '% de paradas',
      trendY: {cum: 'Paradas sobre lo esperado acumuladas por 100', sax: 'Paradas sobre lo esperado por 100', sv: '% de paradas'},
      mTip: (g, r) => [`${g}`, `${r.date} ${r.comp} ${r.venue === 'home' ? 'vs' : '@'} ${r.opponent}`, `este partido: paradas ${r.k}/${r.n} (${(100 * r.k / r.n).toFixed(1)}%) · esperado ${(100 * r.e / r.n).toFixed(1)}% · ${sg(100 * (r.k - r.e) / r.n)} por 100`, `acumulado: ${r.cn} lanz. · ${sg(r.cum)} por 100 (${sg(r.ck - r.ce)} paradas)`],
      tTip: (g, a, b, r) => [`${g}  ${a}–${b} min`, `paradas ${r.saves}/${r.n} (${r.sv_pct}%) · esperado ${r.exp_pct}%`, `sobre lo esperado ${sg(r.sax_per100)} por 100 (95%: ${r.lo95} a ${r.hi95})`],
      bTip: (g, b, r) => [`${g} · ${b}`, `paradas ${r.saves}/${r.shots} (${r.sv_pct}%) · esperado ${r.exp_pct}%`, `sobre lo esperado ${sg(r.sax100)} por 100 (95%: ${(+r.lo95).toFixed(1)} a ${(+r.hi95).toFixed(1)})`, `${sg(r.goals_pm)} goles por partido (50 lanz.)`],
      eTip: (g, r) => [`${g}`, `estimación ${sg(r.sax_shrunk)} por 100 (95%: ${sg(r.lo95)} a ${sg(r.hi95)})`, `bruto ${sg(r.sax_raw)} (95%: ${sg(r.raw_lo)} a ${sg(r.raw_hi)})`, `${r.shots} lanz. · real ${r.sv_pct}% · esperado ${r.exp_pct}%`, `probabilidad de más de 1 gol por partido: mejor ${Math.round(100 * r.p_up)}% · peor ${Math.round(100 * r.p_down)}%`],
      minX: 'Minuto de partido', elX: 'Minutos desde que entró', noData: 'Los porteros elegidos no tienen registros con estos filtros',
      fmtDate: '%-d %b'
    }
  };
  const L = () => T[gkUI.lang] || T.ja;
  function sg(v) { v = +v; return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`; }
  function ord(k) { const s = ['th', 'st', 'nd', 'rd'], v = k % 100; return k + (s[(v - 20) % 10] || s[v] || s[0]); }

  // ------------------------------------------------------------------ selection
  const key = (s) => `${s.team}|${s.gk}`;
  const teamName = (t) => (D.teamsByKey && D.teamsByKey.get(t) || {}).name || t;
  const gkLabel = (s) => s.gk;
  const color = (i) => SLOT_COLORS[i % SLOT_COLORS.length];
  const symbolPath = (i, size) => d3.symbol(SLOT_SYMBOLS[i % SLOT_SYMBOLS.length], size)();

  function readSel() {
    const q = new URLSearchParams(location.search).get('gk');
    let list = [];
    if (q) list = q.split(',').map((x) => { const i = x.indexOf(':'); return i > 0 ? {team: x.slice(0, i), gk: x.slice(i + 1)} : null; }).filter(Boolean);
    else { try { list = JSON.parse(localStorage.getItem('gk-compare-sel') || '[]') || []; } catch (e) { list = []; } }
    return list;
  }
  function writeSel() {
    try {
      // readable address: ?gk=BAR:Hernández,TLV:Rangel%20Da%20Rosa (":" and "," left as they are)
      const enc = (t) => encodeURIComponent(t).replace(/%3A/gi, ':');
      const q = S.sel.length ? '?gk=' + S.sel.map((s) => `${enc(s.team)}:${enc(s.gk)}`).join(',') : '';
      const c = S.comp !== 'ALL' ? `${q ? '&' : '?'}comp=${S.comp}` : '';   // the competition travels with a shared link too
      history.replaceState(null, '', location.pathname + q + c + location.hash);
      localStorage.setItem('gk-compare-sel', JSON.stringify(S.sel));
    } catch (e) {}
    const back = document.getElementById('cmp-back');
    if (back) back.href = S.sel.length ? `./?team=${encodeURIComponent(S.sel[0].team)}` : './';
  }
  function validSel(list) {
    const seen = new Set();
    return list.filter((s) => s && D.gkSet.has(key(s)) && !seen.has(key(s)) && seen.add(key(s))).slice(0, MAX);
  }
  function defaultSel() {
    const gks = (t) => D.gksOf.get(t) || [];
    const out = gks('BAR').slice(0, 2).map((r) => ({team: 'BAR', gk: r.gk}));
    D.ranking.filter((r) => r.comp === 'ALL' && r.level === 'gk' && +r.shots >= 100 && r.team !== 'BAR')
      .sort((a, b) => +b.sax_shrunk - +a.sax_shrunk).slice(0, MAX - out.length).forEach((r) => out.push({team: r.team, gk: r.gk}));
    return out;
  }

  // ------------------------------------------------------------------ the bar: chips, add, competition
  function drawBar() {
    const box = document.getElementById('cmp-chips'), Lx = L();
    box.replaceChildren();
    if (!S.sel.length) { const s = document.createElement('span'); s.className = 'cmp-empty'; s.textContent = Lx.none; box.append(s); }
    S.sel.forEach((s, i) => {
      const c = document.createElement('span'); c.className = 'cmp-chip'; c.style.borderLeftColor = color(i);
      const svg = d3.create('svg').attr('class', 'cmp-sym').attr('width', 14).attr('height', 14);
      svg.append('path').attr('transform', 'translate(7,7)').attr('d', symbolPath(i, 70)).style('fill', color(i));
      const b = document.createElement('b'); b.textContent = gkLabel(s);
      const sm = document.createElement('small'); sm.textContent = teamName(s.team);
      const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.title = Lx.remove; x.setAttribute('aria-label', `${Lx.remove}: ${s.gk}`);
      x.onclick = () => { S.sel.splice(i, 1); changed(); };
      c.append(svg.node(), b, sm, x); box.append(c);
    });
    const full = S.sel.length >= MAX;
    document.getElementById('cmp-addbtn').disabled = full;
    document.getElementById('cmp-full').hidden = !full;
    fillGkSelect();
  }
  function fillTeamSelect() {
    const sel = document.getElementById('cmp-team'), Lx = L();
    const groups = [['ASOBAL+CL', 'ASOBAL + CL'], ['ASOBAL', 'ASOBAL'], ['CL', 'EHF Champions League']];
    const cur = sel.value || (S.sel[0] && S.sel[0].team) || 'BAR';
    sel.replaceChildren(...groups.map(([c, lab]) => {
      const g = document.createElement('optgroup'); g.label = lab;
      g.append(...D.teams.filter((r) => r.comps === c).sort((a, b) => d3.ascending(a.name, b.name)).map((r) => new Option(r.name, r.team)));
      return g;
    }).filter((g) => g.children.length));
    sel.value = cur;
    sel.onchange = fillGkSelect;
    fillGkSelect();
  }
  function fillGkSelect() {
    const t = document.getElementById('cmp-team').value, sel = document.getElementById('cmp-gk'), Lx = L();
    const chosen = new Set(S.sel.map(key));
    const list = (D.gksOf.get(t) || []).filter((r) => !chosen.has(`${t}|${r.gk}`));
    sel.replaceChildren(...list.map((r) => new Option(`${r.gk} (${Lx.shots(r.shots)})`, r.gk)));
    document.getElementById('cmp-addbtn').disabled = S.sel.length >= MAX || !list.length;
  }
  document.getElementById('cmp-addbtn').addEventListener('click', () => {
    const t = document.getElementById('cmp-team').value, g = document.getElementById('cmp-gk').value;
    if (!t || !g || S.sel.length >= MAX || S.sel.some((s) => s.team === t && s.gk === g)) return;
    S.sel.push({team: t, gk: g}); changed();
  });
  const toggles = [['ccomp2', 'comp'], ['cmetric', 'cmetric'], ['cband2', 'cband'], ['tmetric', 'tmetric'], ['tband2', 'tband'], ['ewho2', 'ewho']];
  toggles.forEach(([attr, k]) => document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.addEventListener('click', () => {
    S[k] = b.dataset[attr];
    syncToggles();
    try { localStorage.setItem('gk-compare-ui', JSON.stringify({comp: S.comp, cmetric: S.cmetric, cband: S.cband, tmetric: S.tmetric, tband: S.tband, ewho: S.ewho})); } catch (e) {}
    if (k === 'comp') writeSel();
    drawAll();
  })));
  function syncToggles() {
    toggles.forEach(([attr, k]) => document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === S[k]))));
  }
  function changed() { writeSel(); drawBar(); drawAll(); }

  // ------------------------------------------------------------------ helpers
  const shotsOf = (s, band) => (D.shotsBy.get(key(s)) || []).filter((r) => (S.comp === 'ALL' || r.comp === S.comp) && (band === 'ALL' || r.shot_diff === band));
  const wilson = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [100 * Math.max(0, c - h), 100 * Math.min(1, c + h)]; };
  const sum = (rs) => { const n = rs.length, k = d3.sum(rs, (r) => r.sv), e = d3.sum(rs, (r) => r.p); return n ? {n, k, e, sv: 100 * k / n, ex: 100 * e / n, lo: wilson(k, n)[0], hi: wilson(k, n)[1]} : null; };
  function emptyMsg(el, msg) { const p = document.createElement('p'); p.className = 'gk-note'; p.textContent = msg; el.append(p); }
  function axisLabel(svg, x, y, text, rotate) {
    const t = svg.append('text').attr('text-anchor', 'middle').style('font-size', '11px').style('fill', 'var(--cds-text-secondary)').text(text);
    if (rotate) t.attr('transform', `translate(${x},${y}) rotate(-90)`); else t.attr('x', x).attr('y', y);
  }
  function legend(el) {
    const box = document.createElement('div'); box.className = 'gk-legend';
    S.sel.forEach((s, i) => {
      const sp = document.createElement('span');
      const svg = d3.create('svg').attr('class', 'cmp-sym').attr('width', 12).attr('height', 12);
      svg.append('path').attr('transform', 'translate(6,6)').attr('d', symbolPath(i, 56)).style('fill', color(i));
      sp.append(svg.node(), `${s.gk} · ${teamName(s.team)}`); box.append(sp);
    });
    el.append(box);
  }

  // ------------------------------------------------------------------ 1. cards, estimate, bands, mix
  const rankRow = (s) => D.ranking.find((r) => r.comp === S.comp && r.level === 'gk' && r.team === s.team && r.gk === s.gk);
  const diffRow = (s, band) => D.difficulty.find((r) => r.comp === S.comp && r.dband === band && r.team === s.team && r.gk === s.gk);
  function drawCards() {
    const box = document.getElementById('cmp-cards'), Lx = L();
    box.replaceChildren();
    const pool = D.ranking.filter((r) => r.comp === S.comp && r.level === 'gk' && +r.shots >= 100).sort((a, b) => +b.sax_shrunk - +a.sax_shrunk);
    S.sel.forEach((s, i) => {
      const c = document.createElement('div'); c.className = 'gk-card cmp-card'; c.style.borderTopColor = color(i);
      const h = document.createElement('h3');
      const svg = d3.create('svg').attr('class', 'cmp-sym').attr('width', 14).attr('height', 14);
      svg.append('path').attr('transform', 'translate(7,7)').attr('d', symbolPath(i, 70)).style('fill', color(i));
      const sm = document.createElement('small'); sm.textContent = teamName(s.team);
      h.append(svg.node(), s.gk, sm); c.append(h);
      const r = rankRow(s);
      if (!r) { const p = document.createElement('div'); p.className = 'cmp-none'; p.textContent = Lx.noRec; c.append(p); box.append(c); return; }
      const big = document.createElement('div'); big.className = 'gk-big'; big.textContent = sg(r.sax_shrunk);
      const u = document.createElement('span'); u.className = 'cmp-unit'; u.textContent = Lx.per100; big.append(u);
      const k = pool.findIndex((x) => x.team === s.team && x.gk === s.gk);
      const lines = [Lx.cardSub(r), Lx.cardCI(r.lo95, r.hi95) + sg(r.sax_raw), Lx.cardPM(r.goals_pm), k >= 0 ? Lx.cardRank(k + 1, pool.length) : Lx.cardNoRank];
      const sub = document.createElement('div'); sub.className = 'gk-sub';
      lines.forEach((t) => { const d = document.createElement('div'); d.textContent = t; sub.append(d); });
      c.append(big, sub); box.append(c);
    });
  }
  function drawEst() {
    const el = document.getElementById('cmp-est'), Lx = L();
    el.replaceChildren();
    if (!S.sel.length) return;
    const pool = D.ranking.filter((r) => r.comp === S.comp && r.level === 'gk' && +r.shots >= 100);
    const rows = S.sel.map((s, i) => ({s, i, r: rankRow(s)}));
    const W = el.clientWidth || 700, narrow = W < 560, bh = 30, m = {l: 10, r: narrow ? 12 : 104, t: 6, b: 36};
    const H = m.t + (rows.length + 1) * bh + m.b;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', Lx.estAxis);
    const labs = [Lx.allGK, ...rows.map((x) => x.s.gk)];
    const lg = svg.append('g');
    labs.forEach((t, j) => lg.append('text').attr('x', 0).attr('y', m.t + j * bh + bh / 2).attr('dy', '0.35em').style('font-size', '12px')
      .style('font-weight', j ? 600 : 400).style('fill', j ? color(rows[j - 1].i) : 'var(--cds-text-secondary)').text(t));
    let lw = 0; lg.selectAll('text').each(function () { lw = Math.max(lw, this.getComputedTextLength()); });
    m.l = Math.min(lw + 14, W * 0.4);
    const vals = [...pool.map((r) => +r.sax_shrunk), ...rows.filter((x) => x.r).flatMap((x) => [+x.r.lo95, +x.r.hi95, +x.r.sax_raw]), -6, 6];
    const lim = Math.min(30, d3.max(vals, Math.abs));
    const x = d3.scaleLinear().domain([-lim, lim]).nice().range([m.l, W - m.r]).clamp(true);
    const y0 = m.t, y1 = m.t + (rows.length + 1) * bh;
    svg.append('rect').attr('x', x(-gkSWC)).attr('width', x(gkSWC) - x(-gkSWC)).attr('y', y0).attr('height', y1 - y0).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.7);
    svg.append('g').attr('class', 'grid').selectAll('line').data(x.ticks(narrow ? 4 : 8)).join('line').attr('x1', (v) => x(v)).attr('x2', (v) => x(v)).attr('y1', y0).attr('y2', y1);
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', y0).attr('y2', y1).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${y1})`).call(d3.axisBottom(x).ticks(narrow ? 4 : 8).tickFormat((v) => (v > 0 ? '+' : '') + v));
    axisLabel(svg, (m.l + W - m.r) / 2, H - 4, Lx.estAxis);
    const tip = gkTip(el);
    const chosen = new Set(S.sel.map(key));
    // every goalkeeper with 100+ shots, the chosen ones in colour
    svg.append('g').selectAll('circle').data(pool).join('circle').attr('cx', (r) => x(+r.sax_shrunk)).attr('cy', m.t + bh / 2).attr('r', 3.2)
      .style('fill', 'var(--cds-chart-axis)').style('opacity', 0.55)
      .on('pointerenter pointermove', (ev, r) => tip.show(ev, [`${r.gk} · ${r.team_name}`, `${sg(r.sax_shrunk)}${Lx.per100} (n=${r.shots})`])).on('pointerleave', () => tip.hide());
    rows.forEach((x0, j) => {
      const {s, i, r} = x0, cy = m.t + (j + 1) * bh + bh / 2, col = color(i);
      if (!r) { svg.append('text').attr('x', x(0) + 6).attr('y', cy).attr('dy', '0.35em').style('font-size', '11px').text(Lx.noRec); return; }
      if (chosen.has(key(s))) svg.append('path').attr('transform', `translate(${x(+r.sax_shrunk)},${m.t + bh / 2})`).attr('d', symbolPath(i, 60)).style('fill', col).style('stroke', 'var(--color-bg)');
      const g = svg.append('g');
      g.append('line').attr('x1', x(+r.lo95)).attr('x2', x(+r.hi95)).attr('y1', cy).attr('y2', cy).style('stroke', col).style('stroke-width', 2.4).style('opacity', 0.75);
      g.append('circle').attr('cx', x(+r.sax_raw)).attr('cy', cy).attr('r', 3.4).style('fill', 'none').style('stroke', 'var(--color-fg-muted)');
      g.append('path').attr('transform', `translate(${x(+r.sax_shrunk)},${cy})`).attr('d', symbolPath(i, 90)).style('fill', col);
      if (!narrow) g.append('text').attr('x', W - m.r + 8).attr('y', cy).attr('dy', '0.35em').style('font-size', '11px').style('font-variant-numeric', 'tabular-nums').text(`${sg(r.sax_shrunk)} · n=${r.shots}`);
      g.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('y', cy - bh / 2).attr('height', bh).style('fill', 'transparent')
        .on('pointerenter pointermove', (ev) => tip.show(ev, Lx.eTip(`${s.gk} · ${teamName(s.team)}`, r))).on('pointerleave', () => tip.hide());
    });
  }
  function drawBands() {
    const el = document.getElementById('cmp-band'), Lx = L();
    el.replaceChildren();
    if (!S.sel.length) return;
    const data = [];
    S.sel.forEach((s, i) => BANDS.forEach((b) => { const r = diffRow(s, b); if (r) data.push({s, i, b, r, v: +r.sax100, lo: +r.lo95, hi: +r.hi95, n: +r.shots}); }));
    if (!data.length) { emptyMsg(el, Lx.noData); return; }
    legend(el);
    const W = el.clientWidth || 700, H = 300, m = {l: 48, r: 12, t: 10, b: 34};
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', Lx.bandAxis);
    const xb = d3.scaleBand().domain(BANDS).range([m.l, W - m.r]).paddingInner(0.2).paddingOuter(0.1);
    const xi = d3.scaleBand().domain(d3.range(S.sel.length)).range([0, xb.bandwidth()]).padding(0.3);
    const lim = Math.min(40, Math.max(10, d3.max(data, (d) => Math.max(Math.abs(d.lo), Math.abs(d.hi)))));
    const y = d3.scaleLinear().domain([-lim, lim]).nice().range([H - m.b, m.t]).clamp(true);
    svg.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('y', y(gkSWC)).attr('height', y(-gkSWC) - y(gkSWC)).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.7);
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
    BANDS.slice(1).forEach((b) => { const xx = xb(b) - xb.step() * xb.paddingInner() / 2; svg.append('line').attr('x1', xx).attr('x2', xx).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-grid)'); });
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat((v) => (v > 0 ? '+' : '') + v));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(xb).tickFormat((b) => Lx.bandName[b]).tickSize(0)).call((g) => g.select('.domain').remove());
    axisLabel(svg, 12, (m.t + H - m.b) / 2, Lx.bandAxis, true);
    const tip = gkTip(el);
    data.forEach((d) => {
      const cx = xb(d.b) + xi(d.i) + xi.bandwidth() / 2, col = color(d.i), few = d.n < 30;
      svg.append('line').attr('x1', cx).attr('x2', cx).attr('y1', y(d.lo)).attr('y2', y(d.hi)).style('stroke', col).style('stroke-width', 2).style('opacity', few ? 0.45 : 0.8);
      svg.append('path').attr('transform', `translate(${cx},${y(d.v)})`).attr('d', symbolPath(d.i, 80))
        .style('fill', few ? 'var(--color-bg)' : col).style('stroke', col).style('stroke-width', 1.5);
      svg.append('rect').attr('x', cx - xi.step() / 2).attr('width', xi.step()).attr('y', m.t).attr('height', H - m.t - m.b).style('fill', 'transparent')
        .on('pointerenter pointermove', (ev) => tip.show(ev, Lx.bTip(`${d.s.gk} · ${teamName(d.s.team)}`, Lx.bandName[d.b], d.r))).on('pointerleave', () => tip.hide());
    });
  }
  function drawMix() {
    const el = document.getElementById('cmp-mix'), Lx = L();
    el.replaceChildren();
    if (!S.sel.length) return;
    const rows = S.sel.map((s, i) => ({s, i, r: diffRow(s, 'ALL')}));
    const W = el.clientWidth || 700, bh = 28, m = {l: 10, r: 120, t: 26, b: 6};
    const H = m.t + rows.length * bh + m.b;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'zone mix');
    const lg = svg.append('g');
    rows.forEach((x, j) => lg.append('text').attr('x', 0).attr('y', m.t + j * bh + bh / 2).attr('dy', '0.35em').style('font-size', '12px').style('font-weight', 600).style('fill', color(x.i)).text(x.s.gk));
    let lw = 0; lg.selectAll('text').each(function () { lw = Math.max(lw, this.getComputedTextLength()); });
    m.l = Math.min(lw + 14, W * 0.35);
    const x = d3.scaleLinear().domain([0, 100]).range([m.l, W - m.r]);
    // zone key
    let kx = m.l;
    ZONE_GROUPS.forEach((z) => {
      svg.append('rect').attr('x', kx).attr('y', 4).attr('width', 10).attr('height', 10).style('fill', ZONE_GREYS[z]);
      const t = svg.append('text').attr('x', kx + 14).attr('y', 9).attr('dy', '0.35em').style('font-size', '11px').text(Lx.zone[z]);
      kx += 24 + t.node().getComputedTextLength();
    });
    const tip = gkTip(el);
    rows.forEach(({s, i, r}, j) => {
      const cy = m.t + j * bh;
      if (!r) { svg.append('text').attr('x', m.l).attr('y', cy + bh / 2).attr('dy', '0.35em').style('font-size', '11px').text(Lx.noRec); return; }
      let acc = 0;
      ZONE_GROUPS.forEach((z) => {
        const v = +r[`mix_${z}`] || 0;
        svg.append('rect').attr('x', x(acc)).attr('width', Math.max(0, x(acc + v) - x(acc))).attr('y', cy + 4).attr('height', bh - 8).style('fill', ZONE_GREYS[z]).style('stroke', 'var(--color-bg)')
          .on('pointerenter pointermove', (ev) => tip.show(ev, [`${s.gk}: ${Lx.zone[z]} ${v}%`, Lx.mixDiff(r.exp_pct)])).on('pointerleave', () => tip.hide());
        if (x(acc + v) - x(acc) > 30) svg.append('text').attr('x', (x(acc) + x(acc + v)) / 2).attr('y', cy + bh / 2).attr('dy', '0.35em').attr('text-anchor', 'middle')
          .style('font-size', '10.5px').style('pointer-events', 'none').style('fill', z === '9m' || z === 'wing' ? '#1f1e1b' : '#fff').text(`${Math.round(v)}%`);
        acc += v;
      });
      svg.append('text').attr('x', W - m.r + 8).attr('y', cy + bh / 2).attr('dy', '0.35em').style('font-size', '12px').style('font-variant-numeric', 'tabular-nums').style('fill', 'var(--color-fg)').text(Lx.mixDiff(r.exp_pct));
    });
  }

  // ------------------------------------------------------------------ 2. courts
  function drawCourts() {
    const el = document.getElementById('cmp-court'), Lx = L(), G = gkL();
    el.replaceChildren();
    if (!S.sel.length) return;
    const svColor = d3.scaleSequential(d3.interpolateBlues).domain([0, 65]).clamp(true);
    const saxColor = d3.scaleDiverging(d3.interpolateRdBu).domain([-20, 0, 20]).clamp(true);
    const isSax = S.cmetric === 'sax';
    const grid = document.createElement('div'); grid.className = 'cmp-courts'; el.appendChild(grid);
    const tip = gkTip(el);
    // all cards first, so each one has its final width when its court is drawn
    const cards = S.sel.map(() => { const c = document.createElement('div'); c.className = 'gk-court'; grid.appendChild(c); return c; });
    S.sel.forEach((s, i) => {
      const card = cards[i];
      const title = document.createElement('div'); title.className = 'gk-court-title';
      const sw = d3.create('svg').attr('class', 'cmp-sym').attr('width', 14).attr('height', 14);
      sw.append('path').attr('transform', 'translate(7,7)').attr('d', symbolPath(i, 70)).style('fill', color(i));
      title.append(sw.node(), s.gk); card.appendChild(title);
      const sm = document.createElement('div'); sm.className = 'cmp-court-team'; sm.textContent = teamName(s.team); card.appendChild(sm);
      const rs = shotsOf(s, S.cband);
      const tot = sum(rs);
      const p = document.createElement('p'); p.className = 'gk-court-sum'; p.textContent = rankRow(s) ? Lx.courtSum(tot) : Lx.noRec; card.appendChild(p);
      if (!tot) return;
      const by = d3.group(rs, (r) => r.zone);
      const val = (z) => (by.has(z) ? sum(by.get(z)) : null);
      const W = card.clientWidth || 240, sc = W / 21, H = sc * 16.6;
      const X = (mx) => W / 2 + mx * sc, Y = (my) => sc * 1.1 + my * sc;
      const svg = d3.select(card).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', `${s.gk}: ${G.factors.zone}`);
      const clip = `cmp-clip-${i}`;
      svg.append('clipPath').attr('id', clip).append('rect').attr('x', X(-10)).attr('y', Y(0)).attr('width', 20 * sc).attr('height', 14 * sc);
      const line = d3.line().x((q) => X(q[0])).y((q) => Y(q[1]));
      const zg = svg.append('g').attr('clip-path', `url(#${clip})`);
      const fill = (r) => (r == null ? 'var(--color-panel)' : isSax ? saxColor(r.sv - r.ex) : svColor(r.sv));
      Object.keys(gkZoneShape).forEach((z) => {
        const r = val(z);
        zg.append('path').attr('d', line(gkZonePoly(z)) + 'Z').style('fill', fill(r)).style('fill-opacity', r && r.n >= 10 ? 1 : 0.4)
          .style('stroke', 'var(--color-bg)').style('stroke-width', 1.5)
          .on('pointerenter pointermove', (ev) => tip.show(ev, r ? Lx.zTip(s.gk, gkLv(z), r) : [`${s.gk}: ${gkLv(z)}`, '—'])).on('pointerleave', () => tip.hide());
      });
      const ink = 'var(--cds-chart-axis)';
      svg.append('rect').attr('x', X(-10)).attr('y', Y(0)).attr('width', 20 * sc).attr('height', 14 * sc).style('fill', 'none').style('stroke', ink);
      svg.append('path').attr('d', line(gkDLine(6).filter((q) => q[1] >= 0))).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.4).attr('clip-path', `url(#${clip})`);
      svg.append('path').attr('d', line(gkDLine(9).filter((q) => q[1] >= 0))).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.1).style('stroke-dasharray', '4 3').attr('clip-path', `url(#${clip})`);
      svg.append('rect').attr('x', X(-1.5)).attr('y', Y(-0.9)).attr('width', 3 * sc).attr('height', 0.9 * sc).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.4);
      const lab = (z, cx, cy) => {
        const r = val(z); if (!r) return;
        const k = z === '6m_C' ? 0.9 : 1, solid = r.n >= 10;
        const v = isSax ? r.sv - r.ex : r.sv;
        const dark = solid && (isSax ? Math.abs(v) > 11 : v > 38);
        const c1 = dark ? '#fff' : solid ? '#1f1e1b' : 'var(--color-fg)', c2 = dark ? '#fff' : solid ? '#4a4945' : 'var(--cds-text-secondary)';
        const t = svg.append('text').attr('x', X(cx)).attr('y', Y(cy)).attr('text-anchor', 'middle').style('pointer-events', 'none');
        t.append('tspan').attr('x', X(cx)).attr('dy', '-0.55em').style('font-size', `${12 * k}px`).style('font-weight', 600).style('fill', c1).text(isSax ? sg(v) : `${r.sv.toFixed(0)}%`);
        t.append('tspan').attr('x', X(cx)).attr('dy', '1.1em').style('font-size', `${9.5 * k}px`).style('fill', c2).text(`${r.k}/${r.n}`);
        t.append('tspan').attr('x', X(cx)).attr('dy', '1.1em').style('font-size', `${9 * k}px`).style('font-style', 'italic').style('fill', c2).text(isSax ? `${r.sv.toFixed(0)}/${r.ex.toFixed(0)}%` : G.expShort(r.ex));
      };
      const centre = (z) => { const pts = gkZonePoly(z).filter((q) => Math.abs(q[0]) <= 10 && q[1] <= 14); return [d3.mean(pts, (q) => q[0]), d3.mean(pts, (q) => q[1])]; };
      ['wing_L', '6m_L', '6m_C', '6m_R', 'wing_R', '9m_L', '9m_C', '9m_R'].forEach((z) => {
        let [cx, cy] = centre(z);
        if (z === '6m_C') cy = 7.6; else if (z.startsWith('9m')) { cy = 11.6; if (z !== '9m_C') cx = Math.sign(cx) * 7; }
        if (z === 'wing_L') { cx = -8.3; cy = 2.6; } if (z === 'wing_R') { cx = 8.3; cy = 2.6; }
        lab(z, cx, cy);
      });
      const r7 = val('7m');
      if (r7) svg.append('text').attr('x', X(0)).attr('y', Y(14.9)).attr('text-anchor', 'middle').style('font-size', '11px').style('fill', 'var(--color-fg)')
        .text(`7m: ${r7.sv.toFixed(0)}% (${r7.k}/${r7.n}) · ${isSax ? sg(r7.sv - r7.ex) : G.expShort(r7.ex)}`)
        .on('pointerenter pointermove', (ev) => tip.show(ev, Lx.zTip(s.gk, '7m', r7))).on('pointerleave', () => tip.hide());
    });
    // colour scale
    const lw = Math.min(260, (el.clientWidth || 300) - 20), lh = 10;
    const leg = d3.select(el).append('svg').attr('viewBox', `0 0 ${lw + 20} 52`).attr('width', lw + 20).attr('height', 52).attr('role', 'img').attr('aria-label', 'colour scale').style('margin-top', '8px');
    const gid = 'cmp-court-grad';
    const grad = leg.append('defs').append('linearGradient').attr('id', gid);
    d3.range(0, 1.01, 0.1).forEach((t) => grad.append('stop').attr('offset', t).attr('stop-color', isSax ? saxColor(-20 + 40 * t) : svColor(t * 65)));
    leg.append('rect').attr('x', 10).attr('y', 4).attr('width', lw).attr('height', lh).style('fill', `url(#${gid})`);
    const lx = d3.scaleLinear().domain(isSax ? [-20, 20] : [0, 65]).range([10, 10 + lw]);
    leg.append('g').attr('class', 'axis').attr('transform', `translate(0,${4 + lh})`).call(d3.axisBottom(lx).tickValues(isSax ? [-20, -10, 0, 10, 20] : [0, 20, 40, 60]).tickFormat((v) => isSax ? (v > 0 ? '+' : '') + v : v + '%').tickSize(3));
    leg.append('text').attr('x', 10 + lw / 2).attr('y', 48).attr('text-anchor', 'middle').style('font-size', '11px').style('fill', 'var(--cds-text-secondary)').text(isSax ? Lx.saxLeg : Lx.svLeg);
  }

  // ------------------------------------------------------------------ 3. match by match
  function drawTrend() {
    const el = document.getElementById('cmp-trend'), Lx = L();
    el.replaceChildren();
    if (!S.sel.length) return;
    const series = S.sel.map((s, i) => {
      const ms = d3.groups(shotsOf(s, S.tband), (r) => r.match_id).map(([id, rs]) => ({id, date: rs[0].date, comp: rs[0].comp, opponent: rs[0].opponent, venue: rs[0].venue,
        n: rs.length, k: d3.sum(rs, (r) => r.sv), e: d3.sum(rs, (r) => r.p)})).sort((a, b) => d3.ascending(a.date, b.date) || d3.ascending(a.id, b.id));
      let cn = 0, ck = 0, ce = 0;
      ms.forEach((m) => { cn += m.n; ck += m.k; ce += m.e; Object.assign(m, {cn, ck, ce, cum: 100 * (ck - ce) / cn, dt: new Date(m.date + 'T12:00:00Z')}); });
      return {s, i, ms};
    });
    const all = series.flatMap((x) => x.ms);
    if (!all.length) { emptyMsg(el, Lx.noData); return; }
    legend(el);
    const val = (m) => S.tmetric === 'cum' ? m.cum : S.tmetric === 'sax' ? 100 * (m.k - m.e) / m.n : 100 * m.k / m.n;
    const W = el.clientWidth || 700, H = 320, mg = {l: 48, r: 14, t: 10, b: 30};
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', Lx.trendY[S.tmetric]);
    const x = d3.scaleUtc().domain(d3.extent(all, (m) => m.dt)).nice().range([mg.l, W - mg.r]);
    let y;
    if (S.tmetric === 'sv') y = d3.scaleLinear().domain([0, 75]).range([H - mg.b, mg.t]).clamp(true);
    else {
      const big = all.filter((m) => S.tmetric === 'cum' || m.n >= 10);
      const lim = Math.min(S.tmetric === 'cum' ? 30 : 50, Math.max(10, d3.max(big.length ? big : all, (m) => Math.abs(val(m)))));
      y = d3.scaleLinear().domain([-lim, lim]).nice().range([H - mg.b, mg.t]).clamp(true);
    }
    svg.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(6)).join('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
    if (S.tmetric !== 'sv') {
      svg.append('rect').attr('x', mg.l).attr('width', W - mg.l - mg.r).attr('y', y(gkSWC)).attr('height', y(-gkSWC) - y(gkSWC)).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.7);
      svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
    }
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat((v) => S.tmetric === 'sv' ? v + '%' : (v > 0 ? '+' : '') + v));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).ticks(Math.max(3, Math.floor(W / 110))).tickFormat(d3.utcFormat(Lx.fmtDate)));
    axisLabel(svg, 12, (mg.t + H - mg.b) / 2, Lx.trendY[S.tmetric], true);
    const tip = gkTip(el);
    series.forEach(({s, i, ms}) => {
      const col = color(i), lineRows = S.tmetric === 'cum' ? ms : ms.filter((m) => m.n >= 10);
      svg.append('path').datum(lineRows).attr('d', d3.line().x((m) => x(m.dt)).y((m) => y(val(m)))).style('fill', 'none').style('stroke', col)
        .style('stroke-width', S.tmetric === 'cum' ? 2.2 : 1.4).style('opacity', S.tmetric === 'cum' ? 0.95 : 0.6);
      svg.append('g').selectAll('path').data(ms).join('path').attr('transform', (m) => `translate(${x(m.dt)},${y(val(m))})`).attr('d', symbolPath(i, S.tmetric === 'cum' ? 40 : 60))
        .style('fill', col).style('opacity', (m) => (S.tmetric !== 'cum' && m.n < 10 ? 0.3 : 1)).style('stroke', 'var(--color-bg)').style('stroke-width', 0.8)
        .on('pointerenter pointermove', (ev, m) => tip.show(ev, Lx.mTip(`${s.gk} · ${teamName(s.team)}`, m))).on('pointerleave', () => tip.hide());
    });
  }

  // ------------------------------------------------------------------ 4. minute bands
  function drawBandsTime(elId, table, filter, xlab) {
    const el = document.getElementById(elId), Lx = L();
    el.replaceChildren();
    if (!S.sel.length) return;
    const data = [];
    S.sel.forEach((s, i) => D[table].filter((r) => r.team === s.team && r.gk === s.gk && r.comp === S.comp && filter(r))
      .forEach((r) => data.push({s, i, r, st: +r.start, v: +r.sax_per100, lo: +r.lo95, hi: +r.hi95, n: +r.n})));
    if (!data.length) { emptyMsg(el, Lx.noData); return; }
    legend(el);
    const W = el.clientWidth || 700, H = 300, m = {l: 48, r: 12, t: 10, b: 40};
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', gkL().tbY);
    const x = d3.scaleLinear().domain([0, 60]).range([m.l + 4, W - m.r - 4]);
    const lim = 40;
    const y = d3.scaleLinear().domain([-lim, lim]).range([H - m.b, m.t]).clamp(true);
    svg.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(8)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
    d3.range(5, 60, 5).forEach((t) => svg.append('line').attr('x1', x(t)).attr('x2', x(t)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-grid)').style('stroke-width', t % 30 ? 0.6 : 1.4));
    svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('y', y(gkSWC)).attr('height', y(-gkSWC) - y(gkSWC)).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.7);
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(8).tickFormat((v) => (v > 0 ? '+' : '') + v));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(d3.range(0, 61, 5)).tickFormat((v) => v % 15 ? '' : v + "'"));
    axisLabel(svg, 12, (m.t + H - m.b) / 2, gkL().tbY, true);
    axisLabel(svg, (m.l + W - m.r) / 2, H - 4, xlab);
    const k = S.sel.length, step = Math.min(0.9, 3.6 / Math.max(1, k));
    const tip = gkTip(el);
    data.forEach((d) => {
      const cx = x(d.st + 2.5 + (d.i - (k - 1) / 2) * step), col = color(d.i), few = d.n < 20;
      const clipped = d.v > lim || d.v < -lim;
      svg.append('line').attr('x1', cx).attr('x2', cx).attr('y1', y(d.lo)).attr('y2', y(d.hi)).style('stroke', col).style('stroke-width', 1.6).style('opacity', few ? 0.35 : 0.7);
      svg.append('path').attr('transform', `translate(${cx},${y(d.v)})`).attr('d', symbolPath(d.i, clipped ? 30 : 48))
        .style('fill', few ? 'var(--color-bg)' : col).style('stroke', col).style('stroke-width', 1.3);
    });
    // one hover target per 5-minute band, listing every chosen goalkeeper
    d3.range(0, 60, 5).forEach((st) => {
      const here = data.filter((d) => d.st === st);
      if (!here.length) return;
      svg.append('rect').attr('x', x(st)).attr('width', x(st + 5) - x(st)).attr('y', m.t).attr('height', H - m.t - m.b).style('fill', 'transparent')
        .on('pointerenter pointermove', (ev) => tip.show(ev, here.flatMap((d) => Lx.tTip(d.s.gk, st, st + 5, d.r)))).on('pointerleave', () => tip.hide());
    });
  }

  // ------------------------------------------------------------------ page
  function drawAll() {
    if (!ready) return;
    drawCards(); drawEst(); drawBands(); drawMix(); drawCourts(); drawTrend();
    drawBandsTime('cmp-time', 'time_sax', () => true, L().minX);
    drawBandsTime('cmp-elapsed', 'elapsed_sax', (r) => r.who === S.ewho, L().elX);
  }
  function applyLang() {
    document.querySelectorAll('.gk-t[lang]').forEach((el) => { el.hidden = el.getAttribute('lang') !== gkUI.lang; });
    document.querySelectorAll('[data-setlang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setlang === gkUI.lang)));
    document.documentElement.lang = gkUI.lang;
  }
  document.querySelectorAll('[data-setlang]').forEach((b) => b.addEventListener('click', () => {
    gkUI.lang = b.dataset.setlang;
    try { localStorage.setItem('gk-lang', gkUI.lang); } catch (e) {}
    applyLang(); if (ready) { drawCover(); drawBar(); drawAll(); }
  }));
  function drawCover() {
    const sh = D.shotsAll, el = document.getElementById('cmp-cover');
    const n = (c) => new Set(sh.filter((r) => r.comp === c).map((r) => r.match_id)).size;
    el.textContent = L().cover(n('ASOBAL'), n('CL'), d3.max(sh, (r) => r.date) || '—');
  }

  async function load() {
    applyLang();
    try { Object.assign(S, JSON.parse(localStorage.getItem('gk-compare-ui') || '{}') || {}); } catch (e) {}
    const qc = new URLSearchParams(location.search).get('comp');
    if (['ALL', 'ASOBAL', 'CL'].includes(qc)) S.comp = qc;
    syncToggles();
    const names = ['shots', 'ranking', 'difficulty', 'time_sax', 'elapsed_sax', 'teams'];
    try {
      await Promise.all(names.map(async (n) => {
        const r = await fetch(`data/${n}.csv`, {cache: 'no-cache'});
        if (!r.ok) throw new Error(`${n}: ${r.status}`);
        D[n] = d3.csvParse(await r.text());
      }));
    } catch (e) {
      console.error(e);
      document.getElementById('cmp-cards').textContent = gkL().loadfail;
      return;
    }
    // finished matches, shots on target with a goalkeeper in goal
    D.shotsAll = D.shots.filter((r) => r.on_target === '1' && r.gk && r.live !== '1')
      .map((r) => ({...r, sv: r.saved === '1' ? 1 : 0, p: +r.p_exp}));
    D.shotsBy = d3.group(D.shotsAll, (r) => `${r.team}|${r.gk}`);
    D.teamsByKey = new Map(D.teams.map((r) => [r.team, r]));
    D.gksOf = d3.group(D.difficulty.filter((r) => r.comp === 'ALL' && r.dband === 'ALL' && r.gk !== 'ALL').sort((a, b) => +b.shots - +a.shots), (r) => r.team);
    D.gkSet = new Set([...D.shotsBy.keys()]);
    let sel = validSel(readSel());
    if (!sel.length && !new URLSearchParams(location.search).has('gk')) sel = defaultSel();
    S.sel = sel;
    try {
      const s = await (await fetch('data/summary.json', {cache: 'no-cache'})).json();
      if (s && s.last_match) document.getElementById('site-updated').textContent = s.last_match;
    } catch (e) {}
    ready = true;
    writeSel(); drawCover(); fillTeamSelect(); drawBar(); drawAll();
    let t;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(drawAll, 150); });
  }
  load();
})();
