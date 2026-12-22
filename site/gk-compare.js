// The team comparison page: up to six teams (or six goalkeepers), every goalkeeper of each, side by side.
// Section 1 embeds the team dashboard's own "how each match unfolded" chart (index.html?embed=timeline-sec), one frame per team.
// Sections 2-5 read the same CSVs as the team dashboard (data/) and use gk-core.js for language, zones and tooltips.
(function () {
  const MAX = 6;
  // goalkeeper colours and symbols as in the team dashboard (dash-shim colours, gkFixedBAR, order of shots faced)
  const GK_COLORS = ['#2f6fd0', '#d9822b', '#2a9d6b', '#8a5cc9', '#c0504d', '#7a7a7a'];
  const GK_SYMBOLS = [d3.symbolCircle, d3.symbolSquare, d3.symbolTriangle, d3.symbolDiamond, d3.symbolStar, d3.symbolWye];
  const TOTAL_COLOR = 'var(--color-fg)';
  const ZONE_GROUPS = ['7m', '6m', 'wing', '9m'];             // hardest to easiest
  const ZONE_GREYS = {'7m': '#3f3e3a', '6m': '#6f6d67', wing: '#a19e96', '9m': '#d3d0c8'};
  const BANDS = ['ALL', 'hard', 'medium', 'easy'];

  const S = {mode: 'teams', teams: [], players: [], comp: 'ALL', cmetric: 'sax', cband: 'ALL', tmetric: 'cum', tband: 'ALL', ewho: 'all', fmatch: null};
  const D = {};
  let ready = false;

  // ------------------------------------------------------------------ text
  const T = {
    ja: {
      cover: (a, c, d) => `対象：ASOBAL ${a} 試合・CL ${c} 試合（最新 ${d}）`,
      none: 'チームを選んでください（最大6チーム）', noneP: '選手を選んでください（最大6人）', combTop: (n) => `5分ごとのセーブ（選手別） · ${n}人`, combLine: '5分ごとのセーブ率', combDiff: '5分ごとの期待との差（100本あたり＝実際 − 期待のポイント）', nM: (n) => `${n}試合`, cTip: (g, a, b, k, n) => [`${g}  ${a}'–${b}'`, n ? `${k} / ${n}（${(100 * k / n).toFixed(1)}%）` : '—'], cExp: (e, p) => `期待 ${e.toFixed(1)}%（差 ${sg(p - e)}ポイント、1試合あたり ${sg((p - e) / 2)}点）`, cEst: (q) => `推定値 ${q.e.toFixed(1)}%（80%: ${q.lo.toFixed(0)}–${q.hi.toFixed(0)}%）`, expS: (e) => `期待 ${Math.round(e)}%`, pRank: (k, n) => `100本以上のGK ${n}人中 ${k}位`, pNoRank: '100本未満のため順位なし', remove: '外す', total: 'チーム合計',
      noRec: 'この大会の記録なし',
      teamLine: (r) => `実際 ${r.sv_pct}%・見込み ${r.exp_pct}%（${r.shots}本・${r.matches}試合）`,
      teamCI: (r) => `95%区間 ${sg(r.lo95)}〜${sg(r.hi95)}・1試合あたり ${sg(r.goals_pm)}点`,
      teamRank: (k, n) => `${n}チーム中 ${k}位`,
      gkLine: (r, k, n) => `${sg(r.sax_shrunk)}（${r.shots}本${k >= 0 ? `・100本以上 ${n}人中 ${k + 1}位` : ''}）`,
      per100: '／100本', estAxis: '期待との差（100本あたり、推定値）', allGK: '全GK（100本以上）',
      bandAxis: '期待との差（100本あたり）', bandName: {ALL: 'すべて', hard: '難しい', medium: '普通', easy: '易しい'},
      mixDiff: (p) => `難易度 ${p}%`, zone: {'7m': '7m', '6m': '6m', wing: 'ウイング', '9m': '9m'},
      courtSum: (r) => r ? `枠内 ${r.n}本・実際 ${r.sv.toFixed(1)}%・見込み ${r.ex.toFixed(1)}%・差 ${sg(r.sv - r.ex)}` : 'この条件のシュートはありません',
      zTip: (g, z, r) => [`${g}: ${z}`, `セーブ ${r.k}/${r.n}（${r.sv.toFixed(1)}%）・見込み ${r.ex.toFixed(1)}%`, `期待との差 ${sg(r.sv - r.ex)}ポイント（1試合あたり ${sg((r.sv - r.ex) / 2)}点）`, `95%区間（セーブ率）${r.lo.toFixed(1)}〜${r.hi.toFixed(1)}%`],
      saxLeg: '期待との差（ポイント）', svLeg: 'セーブ率',
      trendY: {cum: '累積の期待との差（100本あたり）', sax: '期待との差（100本あたり）', sv: 'セーブ率'},
      mTip: (g, r) => [`${g}`, `${r.date} ${r.comp} ${r.venue === 'home' ? 'vs' : '@'} ${r.opponent}`, `この試合：セーブ ${r.k}/${r.n}（${(100 * r.k / r.n).toFixed(1)}%）・見込み ${(100 * r.e / r.n).toFixed(1)}%・差 ${sg(100 * (r.k - r.e) / r.n)}／100本`, `累積：${r.cn}本・期待との差 ${sg(r.cum)}／100本（${sg(r.ck - r.ce)}本）`],
      tTip: (g, a, b, r) => [`${g}  ${a}–${b}分：セーブ ${r.saves}/${r.n}（${r.sv_pct}%）・見込み ${r.exp_pct}%・差 ${sg(r.sax_per100)}（95%: ${r.lo95}〜${r.hi95}）`],
      bTip: (g, b, r) => [`${g}・${b}`, `セーブ ${r.saves}/${r.shots}（${r.sv_pct}%）・見込み ${r.exp_pct}%`, `期待との差 ${sg(r.sax100)}／100本（95%: ${(+r.lo95).toFixed(1)}〜${(+r.hi95).toFixed(1)}）`, `1試合あたり ${sg(r.goals_pm)}点（50本換算）`],
      eTip: (g, r) => [`${g}`, `推定値 ${sg(r.sax_shrunk)}／100本（95%: ${sg(r.lo95)}〜${sg(r.hi95)}）`, `割り引く前 ${sg(r.sax_raw)}（95%: ${sg(r.raw_lo)}〜${sg(r.raw_hi)}）`, `${r.shots}本・実際 ${r.sv_pct}%・見込み ${r.exp_pct}%`, `1試合あたり ${sg(r.goals_pm)}点（50本換算）`],
      minX: '試合時間（分）', elX: '出場してからの経過時間（分）', noData: '選んだチームにこの条件の記録がありません',
      fmtDate: '%-m/%-d', open: 'チーム別のダッシュボードで開く ↗'
    },
    en: {
      cover: (a, c, d) => `Covers ${a} ASOBAL and ${c} CL matches (latest ${d})`,
      none: 'Pick teams (up to six)', noneP: 'Pick goalkeepers (up to six)', combTop: (n) => `Saves per 5 minutes by goalkeeper · ${n} goalkeepers`, combLine: 'Save % per 5 minutes', combDiff: 'Above expected per 5 minutes (per 100 shots = actual − expected, points)', nM: (n) => `${n} matches`, cTip: (g, a, b, k, n) => [`${g}  ${a}'–${b}'`, n ? `${k} / ${n} (${(100 * k / n).toFixed(1)}%)` : '—'], cExp: (e, p) => `expected ${e.toFixed(1)}% (difference ${sg(p - e)} points, ${sg((p - e) / 2)} goals per match)`, cEst: (q) => `estimate ${q.e.toFixed(1)}% (80%: ${q.lo.toFixed(0)}–${q.hi.toFixed(0)}%)`, expS: (e) => `exp. ${Math.round(e)}%`, pRank: (k, n) => `${ord(k)} of ${n} goalkeepers with 100+ shots`, pNoRank: 'Under 100 shots: not ranked', remove: 'Remove', total: 'Team total',
      noRec: 'No record in this competition',
      teamLine: (r) => `actual ${r.sv_pct}% · expected ${r.exp_pct}% (${r.shots} shots · ${r.matches} matches)`,
      teamCI: (r) => `95% interval ${sg(r.lo95)} to ${sg(r.hi95)} · ${sg(r.goals_pm)} goals per match`,
      teamRank: (k, n) => `${ord(k)} of ${n} teams`,
      gkLine: (r, k, n) => `${sg(r.sax_shrunk)} (${r.shots} shots${k >= 0 ? ` · ${ord(k + 1)} of ${n} with 100+` : ''})`,
      per100: ' per 100', estAxis: 'Saves above expected per 100 (estimate)', allGK: 'All goalkeepers (100+ shots)',
      bandAxis: 'Saves above expected per 100', bandName: {ALL: 'All', hard: 'Hard', medium: 'Medium', easy: 'Easy'},
      mixDiff: (p) => `difficulty ${p}%`, zone: {'7m': '7m', '6m': '6m', wing: 'wing', '9m': '9m'},
      courtSum: (r) => r ? `${r.n} shots on target · actual ${r.sv.toFixed(1)}% · expected ${r.ex.toFixed(1)}% · difference ${sg(r.sv - r.ex)}` : 'No shots under these settings',
      zTip: (g, z, r) => [`${g}: ${z}`, `saves ${r.k}/${r.n} (${r.sv.toFixed(1)}%) · expected ${r.ex.toFixed(1)}%`, `above expected ${sg(r.sv - r.ex)} points (${sg((r.sv - r.ex) / 2)} goals per match)`, `95% interval (save %) ${r.lo.toFixed(1)}–${r.hi.toFixed(1)}%`],
      saxLeg: 'Above expected (points)', svLeg: 'Save %',
      trendY: {cum: 'Running saves above expected per 100', sax: 'Saves above expected per 100', sv: 'Save %'},
      mTip: (g, r) => [`${g}`, `${r.date} ${r.comp} ${r.venue === 'home' ? 'vs' : '@'} ${r.opponent}`, `this match: saves ${r.k}/${r.n} (${(100 * r.k / r.n).toFixed(1)}%) · expected ${(100 * r.e / r.n).toFixed(1)}% · ${sg(100 * (r.k - r.e) / r.n)} per 100`, `running: ${r.cn} shots · ${sg(r.cum)} per 100 (${sg(r.ck - r.ce)} saves)`],
      tTip: (g, a, b, r) => [`${g}  ${a}–${b} min: saves ${r.saves}/${r.n} (${r.sv_pct}%) · expected ${r.exp_pct}% · ${sg(r.sax_per100)} (95%: ${r.lo95} to ${r.hi95})`],
      bTip: (g, b, r) => [`${g} · ${b}`, `saves ${r.saves}/${r.shots} (${r.sv_pct}%) · expected ${r.exp_pct}%`, `above expected ${sg(r.sax100)} per 100 (95%: ${(+r.lo95).toFixed(1)} to ${(+r.hi95).toFixed(1)})`, `${sg(r.goals_pm)} goals per match (50 shots)`],
      eTip: (g, r) => [`${g}`, `estimate ${sg(r.sax_shrunk)} per 100 (95%: ${sg(r.lo95)} to ${sg(r.hi95)})`, `raw ${sg(r.sax_raw)} (95%: ${sg(r.raw_lo)} to ${sg(r.raw_hi)})`, `${r.shots} shots · actual ${r.sv_pct}% · expected ${r.exp_pct}%`, `${sg(r.goals_pm)} goals per match (50 shots)`],
      minX: 'Match time (min)', elX: 'Minutes since coming on', noData: 'No record for the chosen teams under these settings',
      fmtDate: '%-d %b', open: 'Open in the team dashboard ↗'
    },
    es: {
      cover: (a, c, d) => `${a} partidos de ASOBAL y ${c} de Champions (último ${d})`,
      none: 'Elige equipos (hasta seis)', noneP: 'Elige porteros (hasta seis)', combTop: (n) => `Paradas cada 5 minutos por portero · ${n} porteros`, combLine: '% de paradas cada 5 minutos', combDiff: 'Sobre lo esperado cada 5 minutos (por 100 lanz. = real − esperado, puntos)', nM: (n) => `${n} partidos`, cTip: (g, a, b, k, n) => [`${g}  ${a}'–${b}'`, n ? `${k} / ${n} (${(100 * k / n).toFixed(1)}%)` : '—'], cExp: (e, p) => `esperado ${e.toFixed(1)}% (diferencia ${sg(p - e)} puntos, ${sg((p - e) / 2)} goles por partido)`, cEst: (q) => `estimación ${q.e.toFixed(1)}% (80%: ${q.lo.toFixed(0)}–${q.hi.toFixed(0)}%)`, expS: (e) => `esp. ${Math.round(e)}%`, pRank: (k, n) => `${k}.º de ${n} porteros con 100+ lanzamientos`, pNoRank: 'Menos de 100 lanzamientos: sin puesto', remove: 'Quitar', total: 'Total del equipo',
      noRec: 'Sin registros en esta competición',
      teamLine: (r) => `real ${r.sv_pct}% · esperado ${r.exp_pct}% (${r.shots} lanz. · ${r.matches} partidos)`,
      teamCI: (r) => `intervalo del 95% ${sg(r.lo95)} a ${sg(r.hi95)} · ${sg(r.goals_pm)} goles por partido`,
      teamRank: (k, n) => `${k}.º de ${n} equipos`,
      gkLine: (r, k, n) => `${sg(r.sax_shrunk)} (${r.shots} lanz.${k >= 0 ? ` · ${k + 1}.º de ${n} con 100+` : ''})`,
      per100: ' por 100', estAxis: 'Paradas sobre lo esperado por 100 (estimación)', allGK: 'Todos los porteros (100+)',
      bandAxis: 'Paradas sobre lo esperado por 100', bandName: {ALL: 'Todos', hard: 'Difícil', medium: 'Media', easy: 'Fácil'},
      mixDiff: (p) => `dificultad ${p}%`, zone: {'7m': '7m', '6m': '6m', wing: 'extremo', '9m': '9m'},
      courtSum: (r) => r ? `${r.n} lanz. a puerta · real ${r.sv.toFixed(1)}% · esperado ${r.ex.toFixed(1)}% · diferencia ${sg(r.sv - r.ex)}` : 'No hay lanzamientos con estos filtros',
      zTip: (g, z, r) => [`${g}: ${z}`, `paradas ${r.k}/${r.n} (${r.sv.toFixed(1)}%) · esperado ${r.ex.toFixed(1)}%`, `sobre lo esperado ${sg(r.sv - r.ex)} puntos (${sg((r.sv - r.ex) / 2)} goles por partido)`, `intervalo del 95% (% de paradas) ${r.lo.toFixed(1)}–${r.hi.toFixed(1)}%`],
      saxLeg: 'Sobre lo esperado (puntos)', svLeg: '% de paradas',
      trendY: {cum: 'Paradas sobre lo esperado acumuladas por 100', sax: 'Paradas sobre lo esperado por 100', sv: '% de paradas'},
      mTip: (g, r) => [`${g}`, `${r.date} ${r.comp} ${r.venue === 'home' ? 'vs' : '@'} ${r.opponent}`, `este partido: paradas ${r.k}/${r.n} (${(100 * r.k / r.n).toFixed(1)}%) · esperado ${(100 * r.e / r.n).toFixed(1)}% · ${sg(100 * (r.k - r.e) / r.n)} por 100`, `acumulado: ${r.cn} lanz. · ${sg(r.cum)} por 100 (${sg(r.ck - r.ce)} paradas)`],
      tTip: (g, a, b, r) => [`${g}  ${a}–${b} min: paradas ${r.saves}/${r.n} (${r.sv_pct}%) · esperado ${r.exp_pct}% · ${sg(r.sax_per100)} (95%: ${r.lo95} a ${r.hi95})`],
      bTip: (g, b, r) => [`${g} · ${b}`, `paradas ${r.saves}/${r.shots} (${r.sv_pct}%) · esperado ${r.exp_pct}%`, `sobre lo esperado ${sg(r.sax100)} por 100 (95%: ${(+r.lo95).toFixed(1)} a ${(+r.hi95).toFixed(1)})`, `${sg(r.goals_pm)} goles por partido (50 lanz.)`],
      eTip: (g, r) => [`${g}`, `estimación ${sg(r.sax_shrunk)} por 100 (95%: ${sg(r.lo95)} a ${sg(r.hi95)})`, `bruto ${sg(r.sax_raw)} (95%: ${sg(r.raw_lo)} a ${sg(r.raw_hi)})`, `${r.shots} lanz. · real ${r.sv_pct}% · esperado ${r.exp_pct}%`, `${sg(r.goals_pm)} goles por partido (50 lanz.)`],
      minX: 'Minuto de partido', elX: 'Minutos desde que entró', noData: 'Los equipos elegidos no tienen registros con estos filtros',
      fmtDate: '%-d %b', open: 'Abrir en el panel por equipo ↗'
    }
  };
  const L = () => T[gkUI.lang] || T.ja;
  function sg(v) { v = +v; return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`; }
  function ord(k) { const s = ['th', 'st', 'nd', 'rd'], v = k % 100; return k + (s[(v - 20) % 10] || s[v] || s[0]); }

  // ------------------------------------------------------------------ teams and their goalkeepers
  const teamName = (t) => (D.teamsByKey && D.teamsByKey.get(t) || {}).name || t;
  // a team's goalkeepers, most shots on target faced first (as gkList in the team dashboard)
  const gkOrder = (t) => D.gkOrder.get(t) || [];
  const slotOf = (t, g) => (S.mode === 'players' ? S.players.findIndex((p) => p.team === t && p.gk === g) : -1);
  const gkIdx = (t, g) => { const k = slotOf(t, g); return k >= 0 ? k : t === 'BAR' && gkFixedBAR[g] != null ? gkFixedBAR[g] : Math.max(0, gkOrder(t).indexOf(g)); };
  const gkCol = (t, g) => (g === 'ALL' ? TOTAL_COLOR : GK_COLORS[gkIdx(t, g) % GK_COLORS.length]);
  const gkSym = (t, g, size) => d3.symbol(g === 'ALL' ? d3.symbolCircle : GK_SYMBOLS[gkIdx(t, g) % GK_SYMBOLS.length], size)();
  // the goalkeepers of a team with shots in the chosen competition
  const gksIn = (t) => gkOrder(t).filter((g) => D.shotsBy.has(`${t}|${g}`) && (S.comp === 'ALL' || D.shotsBy.get(`${t}|${g}`).some((r) => r.comp === S.comp)));
  const teamIn = (t) => gksIn(t).length > 0;
  const playerIn = (p) => D.shotsBy.has(`${p.team}|${p.gk}`) && (S.comp === 'ALL' || D.shotsBy.get(`${p.team}|${p.gk}`).some((r) => r.comp === S.comp));
  const chosen = () => (S.mode === 'players' ? S.players : S.teams);
  // what the charts draw: per team, the team total and its goalkeepers; or one group with the chosen goalkeepers
  const groups = () => (S.mode === 'players'
    ? [{team: null, members: S.players.filter(playerIn).map((p) => ({t: p.team, g: p.gk}))}].filter((x) => x.members.length)
    : S.teams.filter(teamIn).map((t) => ({team: t, members: [{t, g: 'ALL'}, ...gksIn(t).map((g) => ({t, g}))]})));
  const symSvg = (t, g, px = 14, size = 70) => {
    const svg = d3.create('svg').attr('class', 'cmp-sym').attr('width', px).attr('height', px);
    svg.append('path').attr('transform', `translate(${px / 2},${px / 2})`).attr('d', gkSym(t, g, size)).style('fill', gkCol(t, g));
    return svg.node();
  };
  // initials icon in the goalkeeper's colour: first and last word of the name (Barça: the full names), or the first two letters of a single name
  const PARTICLES = new Set(['da', 'de', 'del', 'della', 'di', 'do', 'dos', 'das', 'van', 'von', 'der', 'den', 'la', 'le', 'y']);
  function initials(t, g) {
    const full = (t === 'BAR' && gkFullNameBAR[g]) || g;
    const w = full.split(/[\s.]+/).filter((x) => x && !PARTICLES.has(x.toLowerCase()));
    if (!w.length) return '?';
    if (w.length === 1) return w[0].slice(0, 2).replace(/^./, (c) => c.toUpperCase());
    return (w[0][0] + w[w.length - 1][0]).toUpperCase();
  }
  const avatar = (t, g, px = 22) => {
    const a = document.createElement('span'); a.className = 'cmp-avatar'; a.textContent = initials(t, g);
    a.style.cssText = `width:${px}px;height:${px}px;font-size:${Math.round(px * 0.42)}px;background:${gkCol(t, g)}`;
    a.title = (t === 'BAR' && gkFullNameBAR[g]) || g; a.setAttribute('aria-hidden', 'true');
    return a;
  };
  const numBadge = (i) => Object.assign(document.createElement('span'), {className: 'cmp-chip-n', textContent: i + 1});

  function readSel() {
    const q = new URLSearchParams(location.search);
    const store = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]') || []; } catch (e) { return []; } };
    const pl = (str) => str.split(',').map((x) => { const i = x.indexOf(':'); return i > 0 ? {team: x.slice(0, i), gk: x.slice(i + 1)} : null; }).filter(Boolean);
    let mode = 'teams';
    try { mode = localStorage.getItem('gk-compare-mode') || 'teams'; } catch (e) {}
    if (q.get('players')) mode = 'players'; else if (q.get('teams') || q.get('gk')) mode = 'teams';
    const teams = q.get('teams') ? q.get('teams').split(',') : q.get('gk') ? q.get('gk').split(',').map((x) => x.split(':')[0]) : store('gk-compare-teams');
    const players = q.get('players') ? pl(q.get('players')) : store('gk-compare-players');
    return {mode, teams, players};
  }
  function writeSel() {
    try {
      const enc = (t) => encodeURIComponent(t);
      const q = S.mode === 'players'
        ? (S.players.length ? '?players=' + S.players.map((p) => `${enc(p.team)}:${enc(p.gk)}`).join(',') : '?players=')
        : (S.teams.length ? '?teams=' + S.teams.map(enc).join(',') : '');
      const c = S.comp !== 'ALL' ? `${q ? '&' : '?'}comp=${S.comp}` : '';
      history.replaceState(null, '', location.pathname + q + c + location.hash);
      localStorage.setItem('gk-compare-teams', JSON.stringify(S.teams));
      localStorage.setItem('gk-compare-players', JSON.stringify(S.players));
      localStorage.setItem('gk-compare-mode', S.mode);
    } catch (e) {}
    const first = S.mode === 'players' ? (S.players[0] || {}).team : S.teams[0];
    const back = document.getElementById('cmp-back');
    if (back) back.href = first ? `./?team=${encodeURIComponent(first)}` : './';
  }
  const validSel = (list) => [...new Set(list)].filter((t) => D.teamsByKey.has(t)).slice(0, MAX);
  const validPlayers = (list) => { const seen = new Set(); return list.filter((p) => p && D.shotsBy.has(`${p.team}|${p.gk}`) && !seen.has(`${p.team}|${p.gk}`) && seen.add(`${p.team}|${p.gk}`)).slice(0, MAX); };
  function defaultSel() {
    const best = D.ranking.filter((r) => r.comp === 'ALL' && r.level === 'team' && r.team !== 'BAR').sort((a, b) => +b.sax_shrunk - +a.sax_shrunk).slice(0, 2).map((r) => r.team);
    return ['BAR', ...best];
  }
  function defaultPlayers() {
    const out = gkOrder('BAR').slice(0, 2).map((g) => ({team: 'BAR', gk: g}));
    D.ranking.filter((r) => r.comp === 'ALL' && r.level === 'gk' && +r.shots >= 100 && r.team !== 'BAR').sort((a, b) => +b.sax_shrunk - +a.sax_shrunk)
      .slice(0, 2).forEach((r) => out.push({team: r.team, gk: r.gk}));
    return out;
  }

  // ------------------------------------------------------------------ the bar
  function drawBar() {
    const box = document.getElementById('cmp-chips'), Lx = L(), P = S.mode === 'players';
    box.replaceChildren();
    document.querySelectorAll('[data-cmode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cmode === S.mode)));
    // notes that speak of team totals apply to the teams mode only
    document.body.classList.toggle('cmp-mode-players', P); document.body.classList.toggle('cmp-mode-teams', !P);
    document.getElementById('cmp-gk').hidden = !P;
    document.querySelectorAll('.cmp-addlab').forEach((e) => { e.hidden = (e.dataset.for === 'players') !== P || e.getAttribute('lang') !== gkUI.lang; });
    const list = chosen();
    if (!list.length) box.append(Object.assign(document.createElement('span'), {className: 'cmp-empty', textContent: P ? Lx.noneP : Lx.none}));
    list.forEach((it, i) => {
      const c = document.createElement('span'); c.className = 'cmp-chip';
      const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.title = Lx.remove;
      x.onclick = () => { list.splice(i, 1); changed(); };
      if (P) {
        x.setAttribute('aria-label', `${Lx.remove}: ${it.gk}`);
        c.append(numBadge(i), avatar(it.team, it.gk, 22), Object.assign(document.createElement('b'), {textContent: it.gk}), Object.assign(document.createElement('small'), {textContent: teamName(it.team)}), x);
      } else {
        x.setAttribute('aria-label', `${Lx.remove}: ${teamName(it)}`);
        const gs = document.createElement('span'); gs.className = 'cmp-chip-gks';
        gkOrder(it).forEach((g) => { const s = document.createElement('span'); s.append(avatar(it, g, 16), g); gs.append(s); });
        c.append(numBadge(i), Object.assign(document.createElement('b'), {textContent: teamName(it)}), gs, x);
      }
      box.append(c);
    });
    document.getElementById('cmp-full').hidden = list.length < MAX;
    fillTeamSelect();
  }
  function fillTeamSelect() {
    const sel = document.getElementById('cmp-team'), P = S.mode === 'players';
    const groupsT = [['ASOBAL+CL', 'ASOBAL + CL'], ['ASOBAL', 'ASOBAL'], ['CL', 'EHF Champions League']];
    const taken = new Set(P ? [] : S.teams);
    const cur = sel.value;
    sel.replaceChildren(...groupsT.map(([c, lab]) => {
      const g = document.createElement('optgroup'); g.label = lab;
      g.append(...D.teams.filter((r) => r.comps === c && !taken.has(r.team)).sort((a, b) => d3.ascending(a.name, b.name)).map((r) => new Option(r.name, r.team)));
      return g;
    }).filter((g) => g.children.length));
    if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
    sel.onchange = fillGkSelect;
    fillGkSelect();
  }
  function fillGkSelect() {
    const t = document.getElementById('cmp-team').value, sel = document.getElementById('cmp-gk'), P = S.mode === 'players';
    const taken = new Set(S.players.map((p) => `${p.team}|${p.gk}`));
    const list = gkOrder(t).filter((g) => D.shotsBy.has(`${t}|${g}`) && !taken.has(`${t}|${g}`));
    sel.replaceChildren(...list.map((g) => new Option(`${g} (${D.shotsBy.get(`${t}|${g}`).length})`, g)));
    document.getElementById('cmp-addbtn').disabled = chosen().length >= MAX || !document.getElementById('cmp-team').options.length || (P && !list.length);
  }
  document.getElementById('cmp-addbtn').addEventListener('click', () => {
    const t = document.getElementById('cmp-team').value;
    if (!t || chosen().length >= MAX) return;
    if (S.mode === 'players') {
      const g = document.getElementById('cmp-gk').value;
      if (!g || S.players.some((p) => p.team === t && p.gk === g)) return;
      S.players.push({team: t, gk: g});
    } else {
      if (S.teams.includes(t)) return;
      S.teams.push(t);
    }
    changed();
  });
  document.querySelectorAll('[data-cmode]').forEach((b) => b.addEventListener('click', () => {
    if (S.mode === b.dataset.cmode) return;
    S.mode = b.dataset.cmode;
    if (S.mode === 'players' && !S.players.length) S.players = defaultPlayers();
    if (S.mode === 'teams' && !S.teams.length) S.teams = defaultSel();
    changed();
  }));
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
    document.querySelectorAll('[data-fmatch]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fmatch === S.fmatch)));
  }
  function changed() { writeSel(); drawBar(); syncFrames(); drawAll(); }

  // ------------------------------------------------------------------ 1. the team dashboard's match chart, one frame per team
  const frames = new Map();   // team or team|goalkeeper -> {box, frame, head, open}
  function fitFrame(f) {
    // the content's own height (the document's height never drops below the frame's, so it cannot shrink the frame)
    try { const d = f.contentDocument; if (d && d.body) f.style.height = Math.ceil(d.body.getBoundingClientRect().height) + 4 + 'px'; } catch (e) {}
  }
  function setFrameMatch(f, m) {
    try {
      const w = f.contentWindow;
      if (!w || !w.gkUI || !w.dash) return;
      w.gkUI.match = m === 'LATEST' ? null : m;
      w.dash.draw('match-select'); w.dash.draw('timeline'); w.dash.draw('match-detail');
    } catch (e) {}
  }
  function setFrameLang(f) {
    try { const w = f.contentWindow, b = f.contentDocument.querySelector(`[data-setlang="${gkUI.lang}"]`); if (b && w.gkUI && w.gkUI.lang !== gkUI.lang) b.click(); } catch (e) {}
  }
  function syncFrames() {
    const box = document.getElementById('cmp-frames'), Lx = L(), P = S.mode === 'players';
    const items = P ? S.players.map((p, i) => ({key: `p|${p.team}|${p.gk}|${i}`, t: p.team, g: p.gk, i}))
      : S.teams.map((t, i) => ({key: `t|${t}`, t, g: null, i}));
    const keys = new Set(items.map((x) => x.key));
    [...frames.keys()].forEach((k) => { if (!keys.has(k)) { frames.get(k).box.remove(); frames.delete(k); } });
    items.forEach(({key, t, g, i}) => {
      let x = frames.get(key);
      if (!x) {
        const wrap = document.createElement('div'); wrap.className = 'cmp-frame';
        const h = document.createElement('h3'); h.className = 'cmp-teamhead';
        const a = document.createElement('a'); a.className = 'cmp-open'; a.href = `./?team=${encodeURIComponent(t)}`; a.target = '_blank'; a.rel = 'noopener';
        const f = document.createElement('iframe'); f.title = g ? `${g} · ${teamName(t)}` : teamName(t);
        f.src = `./?team=${encodeURIComponent(t)}&embed=timeline-sec&zones=0` + (g ? `&gk=${encodeURIComponent(g)}&gkc=${i}` : '');
        f.addEventListener('load', () => {
          try {
            new ResizeObserver(() => fitFrame(f)).observe(f.contentDocument.body);
            // once the frame's data has arrived, apply the page-wide match choice and the language
            let n = 0;
            const wait = setInterval(() => {
              n++;
              const ok = f.contentWindow.dash && f.contentDocument.querySelector('#gk-match option');
              if (ok || n > 150) {
                clearInterval(wait);
                if (S.fmatch) setFrameMatch(f, S.fmatch);
                setFrameLang(f); fitFrame(f);
              }
            }, 100);
          } catch (e) {}
        });
        wrap.append(h, f);
        x = {box: wrap, frame: f, head: h, open: a};
        frames.set(key, x);
      }
      x.open.textContent = Lx.open;
      if (g) x.head.replaceChildren(numBadge(i), avatar(t, g, 30), g, Object.assign(document.createElement('small'), {className: 'cmp-headteam', textContent: teamName(t)}), x.open);
      else x.head.replaceChildren(numBadge(i), teamName(t), x.open);
      box.appendChild(x.box);   // keeps the order of the choice
    });
  }
  document.querySelectorAll('[data-fmatch]').forEach((b) => b.addEventListener('click', () => {
    S.fmatch = b.dataset.fmatch; syncToggles();
    frames.forEach((x) => setFrameMatch(x.frame, S.fmatch));
  }));

  // ------------------------------------------------------------------ helpers
  const shotsOf = (t, g, band) => (g === 'ALL' ? gksIn(t).flatMap((x) => D.shotsBy.get(`${t}|${x}`) || []) : D.shotsBy.get(`${t}|${g}`) || [])
    .filter((r) => (S.comp === 'ALL' || r.comp === S.comp) && (band === 'ALL' || r.shot_diff === band));
  const wilson = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [100 * Math.max(0, c - h), 100 * Math.min(1, c + h)]; };
  const sum = (rs) => { const n = rs.length, k = d3.sum(rs, (r) => r.sv), e = d3.sum(rs, (r) => r.p); if (!n) return null; const [lo, hi] = wilson(k, n); return {n, k, e, sv: 100 * k / n, ex: 100 * e / n, lo, hi}; };
  function emptyMsg(el, msg) { const p = document.createElement('p'); p.className = 'gk-note'; p.textContent = msg; el.append(p); }
  function axisLabel(svg, x, y, text, rotate) {
    const t = svg.append('text').attr('text-anchor', 'middle').style('font-size', '11px').style('fill', 'var(--cds-text-secondary)').text(text);
    if (rotate) t.attr('transform', `translate(${x},${y}) rotate(-90)`); else t.attr('x', x).attr('y', y);
  }
  // rows "team total, then each goalkeeper" for the chosen teams
  const rowsTG = () => groups().flatMap((x) => x.members);
  const whoName = (t, g) => (g === 'ALL' ? `${teamName(t)}（${L().total}）` : `${g} · ${teamName(t)}`);
  function groupLegend(grp) {
    const box = document.createElement('div'); box.className = 'gk-legend cmp-teamlegend';
    if (grp.team) { const b = document.createElement('b'); b.append(numBadge(S.teams.indexOf(grp.team)), teamName(grp.team)); box.append(b); }
    grp.members.forEach(({t, g}) => {
      const sp = document.createElement('span');
      if (g === 'ALL') { const i = document.createElement('i'); i.className = 'cmp-dash'; sp.append(i, L().total); }
      else sp.append(symSvg(t, g, 12, 56), grp.team ? g : `${g} · ${teamName(t)}`);
      box.append(sp);
    });
    return box;
  }
  // label column of a row chart: team rows bold, goalkeeper rows indented with their symbol; returns its width
  function rowLabels(svg, rows, y0, bh) {
    const g = svg.append('g');
    rows.forEach((x, j) => {
      const cy = y0 + j * bh + bh / 2;
      if (x.g === 'ALL') g.append('text').attr('x', 0).attr('y', cy).attr('dy', '0.35em').style('font-size', '12px').style('font-weight', 700).style('fill', 'var(--color-fg)').text(teamName(x.t));
      else {
        g.append('path').attr('transform', `translate(18,${cy})`).attr('d', gkSym(x.t, x.g, 46)).style('fill', gkCol(x.t, x.g));
        g.append('text').attr('x', 28).attr('y', cy).attr('dy', '0.35em').style('font-size', '12px').style('fill', gkCol(x.t, x.g)).style('font-weight', 600).text(x.g);
      }
    });
    let lw = 0; g.selectAll('text').each(function () { lw = Math.max(lw, this.getComputedTextLength() + (+this.getAttribute('x') || 0)); });
    return lw;
  }
  function teamRules(svg, rows, x0, x1, y0, bh) {
    rows.forEach((x, j) => { if (x.g === 'ALL' && j) svg.append('line').attr('x1', x0).attr('x2', x1).attr('y1', y0 + j * bh).attr('y2', y0 + j * bh).style('stroke', 'var(--color-border-line)'); });
  }

  // ------------------------------------------------------------------ 2. cards, estimate, bands, mix
  const rankRow = (t, g) => D.ranking.find((r) => r.comp === S.comp && r.level === (g === 'ALL' ? 'team' : 'gk') && r.team === t && (g === 'ALL' || r.gk === g));
  const diffRow = (t, g, band) => D.difficulty.find((r) => r.comp === S.comp && r.dband === band && r.team === t && r.gk === g);
  function drawCards() {
    const box = document.getElementById('cmp-cards'), Lx = L();
    box.replaceChildren();
    const pool = D.ranking.filter((r) => r.comp === S.comp && r.level === 'gk' && +r.shots >= 100).sort((a, b) => +b.sax_shrunk - +a.sax_shrunk);
    const tpool = D.ranking.filter((r) => r.comp === S.comp && r.level === 'team').sort((a, b) => +b.sax_shrunk - +a.sax_shrunk);
    if (S.mode === 'players') {
      S.players.forEach((pl, i) => {
        const {team: t, gk: g} = pl;
        const c = document.createElement('div'); c.className = 'gk-card cmp-card'; c.style.borderTopColor = gkCol(t, g);
        const h = document.createElement('h3'); h.append(numBadge(i), avatar(t, g, 30), g, Object.assign(document.createElement('small'), {textContent: teamName(t)})); c.append(h);
        const r = rankRow(t, g);
        if (!r) { c.append(Object.assign(document.createElement('div'), {className: 'cmp-none', textContent: Lx.noRec})); box.append(c); return; }
        const k = pool.findIndex((x) => x.team === t && x.gk === g);
        const big = document.createElement('div'); big.className = 'gk-big'; big.textContent = sg(r.sax_shrunk);
        big.append(Object.assign(document.createElement('span'), {className: 'cmp-unit', textContent: Lx.per100}));
        const sub = document.createElement('div'); sub.className = 'gk-sub';
        [Lx.teamLine(r), Lx.teamCI(r), k >= 0 ? Lx.pRank(k + 1, pool.length) : Lx.pNoRank].forEach((x) => sub.append(Object.assign(document.createElement('div'), {textContent: x})));
        c.append(big, sub); box.append(c);
      });
      return;
    }
    S.teams.forEach((t, i) => {
      const c = document.createElement('div'); c.className = 'gk-card cmp-card';
      const h = document.createElement('h3'); h.append(numBadge(i), teamName(t)); c.append(h);
      const r = rankRow(t, 'ALL');
      if (!r) { c.append(Object.assign(document.createElement('div'), {className: 'cmp-none', textContent: Lx.noRec})); box.append(c); return; }
      const big = document.createElement('div'); big.className = 'gk-big'; big.textContent = sg(r.sax_shrunk);
      big.append(Object.assign(document.createElement('span'), {className: 'cmp-unit', textContent: `${Lx.per100}・${Lx.teamRank(tpool.findIndex((x) => x.team === t) + 1, tpool.length)}`}));
      const sub = document.createElement('div'); sub.className = 'gk-sub';
      [Lx.teamLine(r), Lx.teamCI(r)].forEach((s) => sub.append(Object.assign(document.createElement('div'), {textContent: s})));
      const list = document.createElement('div'); list.className = 'cmp-gklist';
      gksIn(t).forEach((g) => {
        const rg = rankRow(t, g); if (!rg) return;
        const k = pool.findIndex((x) => x.team === t && x.gk === g);
        const d = document.createElement('div'); d.append(avatar(t, g, 18), Object.assign(document.createElement('b'), {textContent: g}), ' ' + Lx.gkLine(rg, k, pool.length));
        list.append(d);
      });
      c.append(big, sub, list); box.append(c);
    });
  }
  function drawEst() {
    const el = document.getElementById('cmp-est'), Lx = L();
    el.replaceChildren();
    const rows = rowsTG().map((x) => ({...x, r: rankRow(x.t, x.g)}));
    if (!rows.length) { if (chosen().length) emptyMsg(el, Lx.noData); return; }
    const pool = D.ranking.filter((r) => r.comp === S.comp && r.level === 'gk' && +r.shots >= 100);
    const W = el.clientWidth || 700, narrow = W < 560, bh = 24, m = {l: 10, r: narrow ? 12 : 104, t: 4, b: 36};
    const H = m.t + (rows.length + 1) * bh + m.b;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', Lx.estAxis);
    const top = svg.append('text').attr('x', 0).attr('y', m.t + bh / 2).attr('dy', '0.35em').style('font-size', '12px').text(Lx.allGK);
    const lw = Math.max(rowLabels(svg, rows, m.t + bh, bh), top.node().getComputedTextLength());
    m.l = Math.min(lw + 14, W * 0.42);
    const vals = [...pool.map((r) => +r.sax_shrunk), ...rows.filter((x) => x.r).flatMap((x) => [+x.r.lo95, +x.r.hi95, +x.r.sax_raw]), -6, 6];
    const lim = Math.min(30, d3.max(vals, Math.abs));
    const x = d3.scaleLinear().domain([-lim, lim]).nice().range([m.l, W - m.r]).clamp(true);
    const y0 = m.t, y1 = m.t + (rows.length + 1) * bh;
    svg.append('rect').attr('x', x(-gkSWC)).attr('width', x(gkSWC) - x(-gkSWC)).attr('y', y0).attr('height', y1 - y0).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.7);
    svg.append('g').attr('class', 'grid').selectAll('line').data(x.ticks(narrow ? 4 : 8)).join('line').attr('x1', (v) => x(v)).attr('x2', (v) => x(v)).attr('y1', y0).attr('y2', y1);
    teamRules(svg, rows, 0, W, y0 + bh, bh);
    svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', y0).attr('y2', y1).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${y1})`).call(d3.axisBottom(x).ticks(narrow ? 4 : 8).tickFormat((v) => (v > 0 ? '+' : '') + v));
    axisLabel(svg, (m.l + W - m.r) / 2, H - 4, Lx.estAxis);
    const tip = gkTip(el);
    svg.append('g').selectAll('circle').data(pool).join('circle').attr('cx', (r) => x(+r.sax_shrunk)).attr('cy', m.t + bh / 2).attr('r', 3.2)
      .style('fill', 'var(--cds-chart-axis)').style('opacity', 0.55)
      .on('pointerenter pointermove', (ev, r) => tip.show(ev, [`${r.gk} · ${r.team_name}`, `${sg(r.sax_shrunk)}${Lx.per100} (n=${r.shots})`])).on('pointerleave', () => tip.hide());
    rows.forEach((row, j) => {
      const {t, g, r} = row, cy = m.t + (j + 1) * bh + bh / 2, col = gkCol(t, g), tot = g === 'ALL';
      if (!r) return;
      if (!tot && +r.shots >= 100) svg.append('path').attr('transform', `translate(${x(+r.sax_shrunk)},${m.t + bh / 2})`).attr('d', gkSym(t, g, 40)).style('fill', col).style('stroke', 'var(--color-bg)').style('stroke-width', 0.6);
      const gg = svg.append('g');
      gg.append('line').attr('x1', x(+r.lo95)).attr('x2', x(+r.hi95)).attr('y1', cy).attr('y2', cy).style('stroke', col).style('stroke-width', tot ? 3 : 2).style('opacity', tot ? 0.85 : 0.7);
      gg.append('circle').attr('cx', x(+r.sax_raw)).attr('cy', cy).attr('r', 3.2).style('fill', 'none').style('stroke', 'var(--color-fg-muted)');
      gg.append('path').attr('transform', `translate(${x(+r.sax_shrunk)},${cy})`).attr('d', gkSym(t, g, tot ? 80 : 70)).style('fill', col);
      if (!narrow) gg.append('text').attr('x', W - m.r + 8).attr('y', cy).attr('dy', '0.35em').style('font-size', '11px').style('font-weight', tot ? 700 : 400).style('font-variant-numeric', 'tabular-nums').text(`${sg(r.sax_shrunk)} · n=${r.shots}`);
      gg.append('rect').attr('x', 0).attr('width', W).attr('y', cy - bh / 2).attr('height', bh).style('fill', 'transparent')
        .on('pointerenter pointermove', (ev) => tip.show(ev, Lx.eTip(whoName(t, g), r))).on('pointerleave', () => tip.hide());
    });
  }
  // saves above expected by shot difficulty: one panel per band, one row per team total and goalkeeper
  function drawBands() {
    const el = document.getElementById('cmp-band'), Lx = L();
    el.replaceChildren();
    const rows = rowsTG();
    if (!rows.length) { if (chosen().length) emptyMsg(el, Lx.noData); return; }
    const W = el.clientWidth || 700, cols = W < 640 ? 1 : 4, bh = 22, top = 22, gapX = 14, gapY = 28, mb = 22;
    const prows = Math.ceil(BANDS.length / cols), ph = rows.length * bh;
    const H = prows * (top + ph + mb) + (prows - 1) * gapY + 16;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', Lx.bandAxis);
    const probe = svg.append('g'); const lw = rowLabels(probe, rows, 0, bh); probe.remove();
    const lab = Math.min(lw + 10, W * 0.4);
    const pw = (W - lab - gapX * (cols - 1)) / cols;
    const all = BANDS.flatMap((b) => rows.map((x) => diffRow(x.t, x.g, b)).filter(Boolean));
    const lim = Math.min(40, Math.max(10, d3.max(all, (r) => Math.max(Math.abs(+r.lo95), Math.abs(+r.hi95)))));
    const tip = gkTip(el);
    BANDS.forEach((b, bi) => {
      const c0 = bi % cols, r0 = Math.floor(bi / cols);
      const px = lab + c0 * (pw + gapX), py = r0 * (top + ph + mb + gapY) + top;
      if (c0 === 0) rowLabels(svg.append('g').attr('transform', `translate(0,${py})`), rows, 0, bh);
      const x = d3.scaleLinear().domain([-lim, lim]).nice().range([px, px + pw]).clamp(true);
      svg.append('text').attr('x', px + pw / 2).attr('y', py - 8).attr('text-anchor', 'middle').style('font-size', '12px').style('font-weight', 600).style('fill', 'var(--color-fg)').text(Lx.bandName[b]);
      svg.append('rect').attr('x', px).attr('width', pw).attr('y', py).attr('height', ph).style('fill', 'var(--color-panel)');
      svg.append('rect').attr('x', x(-gkSWC)).attr('width', x(gkSWC) - x(-gkSWC)).attr('y', py).attr('height', ph).style('fill', 'var(--cds-chart-grid)');
      svg.append('line').attr('x1', x(0)).attr('x2', x(0)).attr('y1', py).attr('y2', py + ph).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
      teamRules(svg, rows, px, px + pw, py, bh);
      svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${py + ph})`).call(d3.axisBottom(x).ticks(pw < 200 ? 3 : 5).tickFormat((v) => (v > 0 ? '+' : '') + v));
      rows.forEach((row, j) => {
        const r = diffRow(row.t, row.g, b); if (!r) return;
        const cy = py + j * bh + bh / 2, col = gkCol(row.t, row.g), few = +r.shots < 30, tot = row.g === 'ALL';
        svg.append('line').attr('x1', x(+r.lo95)).attr('x2', x(+r.hi95)).attr('y1', cy).attr('y2', cy).style('stroke', col).style('stroke-width', tot ? 2.6 : 1.8).style('opacity', few ? 0.4 : 0.75);
        svg.append('path').attr('transform', `translate(${x(+r.sax100)},${cy})`).attr('d', gkSym(row.t, row.g, tot ? 70 : 56))
          .style('fill', few ? 'var(--color-bg)' : col).style('stroke', col).style('stroke-width', 1.4);
        svg.append('rect').attr('x', px).attr('width', pw).attr('y', cy - bh / 2).attr('height', bh).style('fill', 'transparent')
          .on('pointerenter pointermove', (ev) => tip.show(ev, Lx.bTip(whoName(row.t, row.g), Lx.bandName[b], r))).on('pointerleave', () => tip.hide());
      });
    });
    axisLabel(svg, lab + (W - lab) / 2, H - 2, Lx.bandAxis);
  }
  function drawMix() {
    const el = document.getElementById('cmp-mix'), Lx = L();
    el.replaceChildren();
    const rows = rowsTG().map((x) => ({...x, r: diffRow(x.t, x.g, 'ALL')}));
    if (!rows.length) return;
    const W = el.clientWidth || 700, bh = 24, m = {l: 10, r: 118, t: 24, b: 6};
    const H = m.t + rows.length * bh + m.b;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'zone mix');
    m.l = Math.min(rowLabels(svg, rows, m.t, bh) + 14, W * 0.4);
    teamRules(svg, rows, 0, W, m.t, bh);
    const x = d3.scaleLinear().domain([0, 100]).range([m.l, W - m.r]);
    let kx = m.l;
    ZONE_GROUPS.forEach((z) => {
      svg.append('rect').attr('x', kx).attr('y', 4).attr('width', 10).attr('height', 10).style('fill', ZONE_GREYS[z]);
      const t = svg.append('text').attr('x', kx + 14).attr('y', 9).attr('dy', '0.35em').style('font-size', '11px').text(Lx.zone[z]);
      kx += 24 + t.node().getComputedTextLength();
    });
    const tip = gkTip(el);
    rows.forEach(({t, g, r}, j) => {
      const cy = m.t + j * bh;
      if (!r) return;
      let acc = 0;
      ZONE_GROUPS.forEach((z) => {
        const v = +r[`mix_${z}`] || 0;
        svg.append('rect').attr('x', x(acc)).attr('width', Math.max(0, x(acc + v) - x(acc))).attr('y', cy + 3).attr('height', bh - 6).style('fill', ZONE_GREYS[z]).style('stroke', 'var(--color-bg)')
          .on('pointerenter pointermove', (ev) => tip.show(ev, [`${whoName(t, g)}: ${Lx.zone[z]} ${v}%`, Lx.mixDiff(r.exp_pct)])).on('pointerleave', () => tip.hide());
        if (x(acc + v) - x(acc) > 30) svg.append('text').attr('x', (x(acc) + x(acc + v)) / 2).attr('y', cy + bh / 2).attr('dy', '0.35em').attr('text-anchor', 'middle')
          .style('font-size', '10.5px').style('pointer-events', 'none').style('fill', z === '9m' || z === 'wing' ? '#1f1e1b' : '#fff').text(`${Math.round(v)}%`);
        acc += v;
      });
      svg.append('text').attr('x', W - m.r + 8).attr('y', cy + bh / 2).attr('dy', '0.35em').style('font-size', '12px').style('font-weight', g === 'ALL' ? 700 : 400).style('font-variant-numeric', 'tabular-nums').style('fill', 'var(--color-fg)').text(Lx.mixDiff(r.exp_pct));
    });
  }

  // ------------------------------------------------------------------ 3. courts: per team, the team total and each goalkeeper
  function drawCourts() {
    const el = document.getElementById('cmp-court'), Lx = L(), G = gkL();
    el.replaceChildren();
    const grps = groups();
    if (!grps.length) { if (chosen().length) emptyMsg(el, Lx.noData); return; }
    const svColor = d3.scaleSequential(d3.interpolateBlues).domain([0, 65]).clamp(true);
    const saxColor = d3.scaleDiverging(d3.interpolateRdBu).domain([-20, 0, 20]).clamp(true);
    const isSax = S.cmetric === 'sax';
    const tip = gkTip(el);
    // every card first, so each has its final width when its court is drawn
    const todo = [];
    grps.forEach((grp) => {
      if (grp.team) { const h = document.createElement('h3'); h.className = 'cmp-teamhead'; h.append(numBadge(S.teams.indexOf(grp.team)), teamName(grp.team)); el.appendChild(h); }
      const grid = document.createElement('div'); grid.className = 'cmp-courts'; el.appendChild(grid);
      grp.members.forEach(({t, g}) => { const c = document.createElement('div'); c.className = 'gk-court'; grid.appendChild(c); todo.push({t, g, card: c}); });
    });
    todo.forEach(({t, g, card}, i) => {
      const name = g === 'ALL' ? Lx.total : g;
      const title = document.createElement('div'); title.className = 'gk-court-title';
      if (g === 'ALL') title.append(name); else title.append(avatar(t, g, 24), name);
      card.appendChild(title);
      if (S.mode === 'players') card.appendChild(Object.assign(document.createElement('div'), {className: 'cmp-court-team', textContent: teamName(t)}));
      const rs = shotsOf(t, g, S.cband), tot = sum(rs);
      card.appendChild(Object.assign(document.createElement('p'), {className: 'gk-court-sum', textContent: Lx.courtSum(tot)}));
      if (!tot) return;
      const by = d3.group(rs, (r) => r.zone);
      const val = (z) => (by.has(z) ? sum(by.get(z)) : null);
      const W = card.clientWidth || 240, sc = W / 21, H = sc * 16.6;
      const X = (mx) => W / 2 + mx * sc, Y = (my) => sc * 1.1 + my * sc;
      const svg = d3.select(card).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', `${whoName(t, g)}: ${G.factors.zone}`);
      const clip = `cmp-clip-${i}`;
      svg.append('clipPath').attr('id', clip).append('rect').attr('x', X(-10)).attr('y', Y(0)).attr('width', 20 * sc).attr('height', 14 * sc);
      const line = d3.line().x((q) => X(q[0])).y((q) => Y(q[1]));
      const zg = svg.append('g').attr('clip-path', `url(#${clip})`);
      const fill = (r) => (r == null ? 'var(--color-panel)' : isSax ? saxColor(r.sv - r.ex) : svColor(r.sv));
      const who = whoName(t, g);
      Object.keys(gkZoneShape).forEach((z) => {
        const r = val(z);
        zg.append('path').attr('d', line(gkZonePoly(z)) + 'Z').style('fill', fill(r)).style('fill-opacity', r && r.n >= 10 ? 1 : 0.4)
          .style('stroke', 'var(--color-bg)').style('stroke-width', 1.5)
          .on('pointerenter pointermove', (ev) => tip.show(ev, r ? Lx.zTip(who, gkLv(z), r) : [`${who}: ${gkLv(z)}`, '—'])).on('pointerleave', () => tip.hide());
      });
      svg.append('rect').attr('x', X(-10)).attr('y', Y(0)).attr('width', 20 * sc).attr('height', 14 * sc).style('fill', 'none').style('stroke', 'var(--cds-chart-axis)');
      svg.append('path').attr('d', line(gkDLine(6).filter((q) => q[1] >= 0))).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.4).attr('clip-path', `url(#${clip})`);
      svg.append('path').attr('d', line(gkDLine(9).filter((q) => q[1] >= 0))).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.1).style('stroke-dasharray', '4 3').attr('clip-path', `url(#${clip})`);
      svg.append('rect').attr('x', X(-1.5)).attr('y', Y(-0.9)).attr('width', 3 * sc).attr('height', 0.9 * sc).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 1.4);
      const lab = (z, cx, cy) => {
        const r = val(z); if (!r) return;
        const k = z === '6m_C' ? 0.9 : 1, solid = r.n >= 10;
        const v = isSax ? r.sv - r.ex : r.sv;
        const dark = solid && (isSax ? Math.abs(v) > 11 : v > 38);
        const c1 = dark ? '#fff' : solid ? '#1f1e1b' : 'var(--color-fg)', c2 = dark ? '#fff' : solid ? '#4a4945' : 'var(--cds-text-secondary)';
        const tx = svg.append('text').attr('x', X(cx)).attr('y', Y(cy)).attr('text-anchor', 'middle').style('pointer-events', 'none');
        tx.append('tspan').attr('x', X(cx)).attr('dy', '-0.55em').style('font-size', `${12 * k}px`).style('font-weight', 600).style('fill', c1).text(isSax ? sg(v) : `${r.sv.toFixed(0)}%`);
        tx.append('tspan').attr('x', X(cx)).attr('dy', '1.1em').style('font-size', `${9.5 * k}px`).style('fill', c2).text(`${r.k}/${r.n}`);
        tx.append('tspan').attr('x', X(cx)).attr('dy', '1.1em').style('font-size', `${9 * k}px`).style('font-style', 'italic').style('fill', c2).text(isSax ? `${r.sv.toFixed(0)}/${r.ex.toFixed(0)}%` : G.expShort(r.ex));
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
        .on('pointerenter pointermove', (ev) => tip.show(ev, Lx.zTip(who, '7m', r7))).on('pointerleave', () => tip.hide());
    });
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

  // ------------------------------------------------------------------ 4. match by match: one panel per team, same scales
  function drawTrend() {
    const el = document.getElementById('cmp-trend'), Lx = L();
    el.replaceChildren();
    const grps = groups();
    if (!grps.length) { if (chosen().length) emptyMsg(el, Lx.noData); return; }
    const series = grps.map((grp) => ({grp, lines: grp.members.map(({t, g}) => {
      const ms = d3.groups(shotsOf(t, g, S.tband), (r) => r.match_id).map(([id, rs]) => ({id, date: rs[0].date, comp: rs[0].comp, opponent: rs[0].opponent, venue: rs[0].venue,
        n: rs.length, k: d3.sum(rs, (r) => r.sv), e: d3.sum(rs, (r) => r.p)})).sort((a, b) => d3.ascending(a.date, b.date) || d3.ascending(a.id, b.id));
      let cn = 0, ck = 0, ce = 0;
      ms.forEach((m) => { cn += m.n; ck += m.k; ce += m.e; Object.assign(m, {cn, ck, ce, cum: 100 * (ck - ce) / cn, dt: new Date(m.date + 'T12:00:00Z')}); });
      return {t, g, ms};
    })}));
    const all = series.flatMap((s) => s.lines.flatMap((l) => l.ms));
    if (!all.length) { emptyMsg(el, Lx.noData); return; }
    const val = (m) => S.tmetric === 'cum' ? m.cum : S.tmetric === 'sax' ? 100 * (m.k - m.e) / m.n : 100 * m.k / m.n;
    const W = el.clientWidth || 700, H = 230, mg = {l: 48, r: 14, t: 8, b: 26};   // H: the domain only; each panel sets its own height
    const x = d3.scaleUtc().domain(d3.extent(all, (m) => m.dt)).nice().range([mg.l, W - mg.r]);
    let y;
    if (S.tmetric === 'sv') y = d3.scaleLinear().domain([0, 75]).range([H - mg.b, mg.t]).clamp(true);
    else {
      const big = all.filter((m) => S.tmetric === 'cum' ? m.cn >= 30 : m.n >= 10);
      const lim = Math.min(S.tmetric === 'cum' ? 30 : 50, Math.max(10, d3.max(big.length ? big : all, (m) => Math.abs(val(m)))));
      y = d3.scaleLinear().domain([-lim, lim]).nice().range([H - mg.b, mg.t]).clamp(true);
    }
    const y0 = y;
    const tip = gkTip(el);
    series.forEach(({grp, lines}) => {
      el.append(groupLegend(grp));
      const H = grp.team ? 230 : 320;
      const y = y0.copy().range([H - mg.b, mg.t]);
      const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', `${grp.team ? teamName(grp.team) : ''}: ${Lx.trendY[S.tmetric]}`).style('margin-bottom', '18px');
      svg.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(5)).join('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
      if (S.tmetric !== 'sv') {
        svg.append('rect').attr('x', mg.l).attr('width', W - mg.l - mg.r).attr('y', y(gkSWC)).attr('height', y(-gkSWC) - y(gkSWC)).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.7);
        svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
      }
      svg.append('g').attr('class', 'axis').attr('transform', `translate(${mg.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((v) => S.tmetric === 'sv' ? v + '%' : (v > 0 ? '+' : '') + v));
      svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).ticks(Math.max(3, Math.floor(W / 110))).tickFormat(d3.utcFormat(Lx.fmtDate)));
      axisLabel(svg, 12, (mg.t + H - mg.b) / 2, Lx.trendY[S.tmetric], true);
      lines.forEach(({t, g, ms}) => {
        const col = gkCol(t, g), tot = g === 'ALL', lineRows = S.tmetric === 'cum' ? ms : ms.filter((m) => m.n >= 10);
        svg.append('path').datum(lineRows).attr('d', d3.line().x((m) => x(m.dt)).y((m) => y(val(m)))).style('fill', 'none').style('stroke', col)
          .style('stroke-width', tot ? 1.6 : S.tmetric === 'cum' ? 2.2 : 1.4).style('stroke-dasharray', tot ? '5 3' : null).style('opacity', tot ? 0.8 : S.tmetric === 'cum' ? 0.95 : 0.6);
        if (tot) return;
        svg.append('g').selectAll('path').data(ms).join('path').attr('transform', (m) => `translate(${x(m.dt)},${y(val(m))})`).attr('d', gkSym(t, g, S.tmetric === 'cum' ? 36 : 56))
          .style('fill', col).style('opacity', (m) => (S.tmetric !== 'cum' && m.n < 10 ? 0.3 : 1)).style('stroke', 'var(--color-bg)').style('stroke-width', 0.8)
          .on('pointerenter pointermove', (ev, m) => tip.show(ev, Lx.mTip(whoName(t, g), m))).on('pointerleave', () => tip.hide());
      });
    });
  }

  // ------------------------------------------------------------------ 5. minute bands: one panel per team
  function drawBandsTime(elId, table, filter, xlab) {
    const el = document.getElementById(elId), Lx = L();
    el.replaceChildren();
    const per = groups().map((grp) => ({grp, k: grp.members.length, data: grp.members.flatMap(({t, g}, i) => D[table].filter((r) => r.team === t && r.gk === g && r.comp === S.comp && filter(r))
      .map((r) => ({t, g, i, r, st: +r.start, v: +r.sax_per100, lo: +r.lo95, hi: +r.hi95, n: +r.n})))})).filter((x) => x.data.length);
    if (!per.length) { if (chosen().length) emptyMsg(el, Lx.noData); return; }
    const W = el.clientWidth || 700, H = 230, m = {l: 48, r: 12, t: 8, b: 34}, lim = 40;
    const tip = gkTip(el);
    per.forEach(({grp, k, data}) => {
      el.append(groupLegend(grp));
      const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', `${grp.team ? teamName(grp.team) : ''}: ${gkL().tbY}`).style('margin-bottom', '18px');
      const x = d3.scaleLinear().domain([0, 60]).range([m.l + 4, W - m.r - 4]);
      const y = d3.scaleLinear().domain([-lim, lim]).range([H - m.b, m.t]).clamp(true);
      svg.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(8)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
      d3.range(5, 60, 5).forEach((s) => svg.append('line').attr('x1', x(s)).attr('x2', x(s)).attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-grid)').style('stroke-width', s % 30 ? 0.6 : 1.4));
      svg.append('rect').attr('x', m.l).attr('width', W - m.l - m.r).attr('y', y(gkSWC)).attr('height', y(-gkSWC) - y(gkSWC)).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.7);
      svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
      svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => (v > 0 ? '+' : '') + v));
      svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(d3.range(0, 61, 5)).tickFormat((v) => v % 15 ? '' : v + "'"));
      axisLabel(svg, 12, (m.t + H - m.b) / 2, gkL().tbY, true);
      axisLabel(svg, (m.l + W - m.r) / 2, H - 2, xlab);
      const step = Math.min(0.9, 3.8 / Math.max(1, k));
      data.forEach((d) => {
        const cx = x(d.st + 2.5 + (d.i - (k - 1) / 2) * step), col = gkCol(d.t, d.g), few = d.n < 20;
        svg.append('line').attr('x1', cx).attr('x2', cx).attr('y1', y(d.lo)).attr('y2', y(d.hi)).style('stroke', col).style('stroke-width', 1.5).style('opacity', few ? 0.3 : 0.65);
        svg.append('path').attr('transform', `translate(${cx},${y(d.v)})`).attr('d', gkSym(d.t, d.g, d.g === 'ALL' ? 40 : 46))
          .style('fill', few ? 'var(--color-bg)' : col).style('stroke', col).style('stroke-width', 1.3);
      });
      d3.range(0, 60, 5).forEach((st) => {
        const here = data.filter((d) => d.st === st);
        if (!here.length) return;
        svg.append('rect').attr('x', x(st)).attr('width', x(st + 5) - x(st)).attr('y', m.t).attr('height', H - m.t - m.b).style('fill', 'transparent')
          .on('pointerenter pointermove', (ev) => tip.show(ev, [...(grp.team ? [teamName(grp.team)] : []), ...here.flatMap((d) => Lx.tTip(d.g === 'ALL' ? Lx.total : grp.team ? d.g : `${d.g} · ${teamName(d.t)}`, st, st + 5, d.r))])).on('pointerleave', () => tip.hide());
      });
    });
  }

  // ------------------------------------------------------------------ 6. players mode: every chosen goalkeeper's totals in one chart
  // the same form as the team dashboard's "totals" view (5-minute cells, then save % per 5 minutes with the Bayesian estimate),
  // each goalkeeper over his own finished matches in the chosen competition
  function drawCombined() {
    const el = document.getElementById('cmp-comb'), Lx = L();
    el.replaceChildren();
    if (S.mode !== 'players') return;
    const rows = S.players.map((p, i) => ({t: p.team, g: p.gk, i, sh: shotsOf(p.team, p.gk, 'ALL').map((r) => ({...r, m: Math.min(59.99, Math.max(0, +r.minute))}))})).filter((x) => x.sh.length);
    if (!rows.length) { if (S.players.length) emptyMsg(el, Lx.noData); return; }
    const pr0 = D.prior.find((r) => r.comp === S.comp);
    const pr = pr0 ? (() => { const p0 = +pr0.p0 / 100, m = +pr0.m; return {a: m * p0, b: m * (1 - p0)}; })() : null;
    const bins = d3.range(12);
    const blues = d3.scaleSequential(d3.interpolateBlues).domain([0, 65]).clamp(true);
    const ink = (p) => (p > 42 ? '#fff' : '#1f1e1b');
    const W = el.clientWidth || 700, laneH = 46, lineH = 220, diffH = 200, gapD = 44, narrow = W < 560;
    const svg = d3.select(el).append('svg').attr('role', 'img').attr('aria-label', Lx.combLine);
    const probe = svg.append('g');
    rows.forEach((x) => { probe.append('text').style('font-size', '12px').style('font-weight', 600).text(x.g); probe.append('text').style('font-size', '10px').text(narrow ? Lx.nM(99) : `${teamName(x.t)} · ${Lx.nM(99)}`); });
    let lw = 0; probe.selectAll('text').each(function () { lw = Math.max(lw, this.getComputedTextLength()); }); probe.remove();
    const m = {l: Math.min(Math.max(80, Math.ceil(lw) + 32), W * (narrow ? 0.4 : 0.34)), r: narrow ? 8 : 96, t: 24, b: 30};
    const yLine0 = m.t + rows.length * laneH + 36, yDiff0 = yLine0 + lineH + gapD, H = yDiff0 + diffH + 26 + m.b;
    svg.attr('viewBox', `0 0 ${W} ${H}`).attr('height', H);
    const x = d3.scaleLinear().domain([0, 60]).range([m.l, W - m.r]);
    const tip = gkTip(el);
    const cell = (sh, b) => { const c = sh.filter((r) => Math.floor(r.m / 5) === b), k = d3.sum(c, (r) => r.sv), n = c.length; return {k, n, p: n ? 100 * k / n : null, ex: n ? 100 * d3.mean(c, (r) => r.p) : null}; };
    svg.append('text').attr('x', 0).attr('y', 12).style('font-size', '12px').style('font-weight', 600).style('fill', 'var(--color-fg)').text(Lx.combTop(rows.length));
    rows.forEach(({t, g, sh}, j) => {
      const y0 = m.t + j * laneH + 3, ch = laneH - 6, col = gkCol(t, g), nM = new Set(sh.map((r) => r.match_id)).size;
      svg.append('circle').attr('cx', 11).attr('cy', y0 + ch / 2).attr('r', 10).style('fill', col);
      svg.append('text').attr('x', 11).attr('y', y0 + ch / 2).attr('dy', '0.35em').attr('text-anchor', 'middle').style('font-size', '9px').style('font-weight', 700).style('fill', '#fff').text(initials(t, g));
      svg.append('text').attr('x', 26).attr('y', y0 + ch / 2 - 4).style('font-size', '12px').style('font-weight', 600).style('fill', col).text(g);
      svg.append('text').attr('x', 26).attr('y', y0 + ch / 2 + 10).style('font-size', '10px').style('fill', 'var(--cds-text-secondary)').text(narrow ? Lx.nM(nM) : `${teamName(t)} · ${Lx.nM(nM)}`);   // narrow: the team is in the legend above
      bins.forEach((b) => {
        const {k, n, p, ex} = cell(sh, b), gx = svg.append('g'), cw = x(5) - x(0);
        gx.append('rect').attr('x', x(b * 5) + 1).attr('y', y0).attr('width', cw - 2).attr('height', ch).attr('rx', 3)
          .style('fill', n ? blues(p) : 'var(--color-panel)').style('opacity', n && n < 10 ? 0.45 : 1);
        if (n) {
          const fill = n < 10 ? 'var(--color-fg)' : ink(p);
          const tx = gx.append('text').attr('x', x(b * 5 + 2.5)).attr('y', y0 + ch / 2).attr('text-anchor', 'middle').style('pointer-events', 'none');
          tx.append('tspan').attr('x', x(b * 5 + 2.5)).attr('dy', '-0.25em').style('font-size', '10px').style('font-weight', 600).style('fill', fill).text(cw > 74 ? `${k}/${n} (${Math.round(p)}%)` : cw > 34 ? `${Math.round(p)}%` : '');
          if (cw > 40) tx.append('tspan').attr('x', x(b * 5 + 2.5)).attr('dy', '1.2em').style('font-size', '9px').style('font-style', 'italic').style('fill', fill).text(Lx.expS(ex));
        }
        gx.on('pointerenter pointermove', (ev) => tip.show(ev, [...Lx.cTip(`${g} · ${teamName(t)}`, b * 5, b * 5 + 5, k, n), ...(n ? [Lx.cExp(ex, p)] : [])])).on('pointerleave', () => tip.hide());
      });
      if (!narrow) {
        const k = d3.sum(sh, (r) => r.sv), e = 100 * d3.mean(sh, (r) => r.p);
        const tt = svg.append('text').attr('x', W - 2).attr('y', y0 + ch / 2).attr('text-anchor', 'end');
        tt.append('tspan').attr('x', W - 2).attr('dy', '-0.25em').style('font-size', '10px').style('font-weight', 600).style('fill', 'var(--color-fg)').text(`${k}/${sh.length} (${(100 * k / sh.length).toFixed(1)}%)`);
        tt.append('tspan').attr('x', W - 2).attr('dy', '1.2em').style('font-size', '9px').style('font-style', 'italic').style('fill', 'var(--cds-text-secondary)').text(Lx.expS(e));
      }
    });
    svg.append('line').attr('x1', x(30)).attr('x2', x(30)).attr('y1', m.t).attr('y2', yDiff0 + diffH).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
    // save % per 5 minutes, one line per goalkeeper, with the estimate (dashed) and its 80% credible interval
    const y = d3.scaleLinear().domain([0, 75]).range([yLine0 + lineH, yLine0 + 6]).clamp(true);
    svg.append('g').attr('class', 'grid').selectAll('line').data([0, 25, 50, 75]).join('line').attr('x1', x(0)).attr('x2', x(60)).attr('y1', (v) => y(v)).attr('y2', (v) => y(v));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues([0, 25, 50, 75]).tickFormat((v) => v + '%'));
    svg.append('text').attr('x', m.l + 4).attr('y', yLine0 - 4).style('font-size', '11px').style('fill', 'var(--cds-text-secondary)').text(Lx.combLine);
    rows.forEach(({t, g, sh}) => {
      const col = gkCol(t, g);
      const pts = bins.map((b) => ({b, ...cell(sh, b)})).filter((q) => q.n).map((q) => ({...q, ...(pr ? gkEst(q.k, q.n, pr) : {})}));
      if (pr) {
        svg.append('path').datum(pts).attr('d', d3.area().x((q) => x(q.b * 5 + 2.5)).y0((q) => y(q.lo)).y1((q) => y(q.hi))).style('fill', col).style('opacity', 0.1).style('pointer-events', 'none');
        svg.append('path').datum(pts).attr('d', d3.line().x((q) => x(q.b * 5 + 2.5)).y((q) => y(q.e))).style('fill', 'none').style('stroke', col).style('stroke-width', 1.5).style('stroke-dasharray', '5 3').style('pointer-events', 'none');
      }
      svg.append('path').datum(pts.filter((q) => q.n >= 10)).attr('d', d3.line().x((q) => x(q.b * 5 + 2.5)).y((q) => y(q.p))).style('fill', 'none').style('stroke', col).style('stroke-width', 2);
      svg.append('g').selectAll('path').data(pts).join('path').attr('transform', (q) => `translate(${x(q.b * 5 + 2.5)},${y(q.p)})`)
        .attr('d', gkSym(t, g, 46)).style('fill', col).style('opacity', (q) => (q.n >= 10 ? 1 : 0.35))
        .on('pointerenter pointermove', (ev, q) => tip.show(ev, [...Lx.cTip(`${g} · ${teamName(t)}`, q.b * 5, q.b * 5 + 5, q.k, q.n), Lx.cExp(q.ex, q.p), ...(pr ? [Lx.cEst(q)] : [])]))
        .on('pointerleave', () => tip.hide());
    });
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${yLine0 + lineH})`).call(d3.axisBottom(x).tickValues([0, 10, 20, 30, 40, 50, 60]).tickFormat((v) => v + "'"));
    // above expected per 5 minutes: actual − expected save %, in points (grey band = one goal per match, ±2 points)
    const dpts = rows.map(({t, g, sh}) => ({t, g, sh, pts: bins.map((b) => ({b, ...cell(sh, b)})).filter((q) => q.n).map((q) => ({...q, d: q.p - q.ex}))}));
    const dmax = d3.max(dpts.flatMap((r) => r.pts.filter((q) => q.n >= 10)), (q) => Math.abs(q.d)) || 10;
    const dlim = Math.min(40, Math.max(10, Math.ceil(dmax / 5) * 5));
    const yd = d3.scaleLinear().domain([-dlim, dlim]).range([yDiff0 + diffH, yDiff0 + 6]).clamp(true);
    svg.append('g').attr('class', 'grid').selectAll('line').data(yd.ticks(5)).join('line').attr('x1', x(0)).attr('x2', x(60)).attr('y1', (v) => yd(v)).attr('y2', (v) => yd(v));
    svg.append('rect').attr('x', x(0)).attr('width', x(60) - x(0)).attr('y', yd(gkSWC)).attr('height', yd(-gkSWC) - yd(gkSWC)).style('fill', 'var(--cds-chart-grid)').style('opacity', 0.7);
    svg.append('line').attr('x1', x(0)).attr('x2', x(60)).attr('y1', yd(0)).attr('y2', yd(0)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(yd).ticks(5).tickFormat((v) => (v > 0 ? '+' : '') + v));
    svg.append('text').attr('x', m.l + 4).attr('y', yDiff0 - 4).style('font-size', '11px').style('fill', 'var(--cds-text-secondary)').text(Lx.combDiff);
    dpts.forEach(({t, g, pts}) => {
      const col = gkCol(t, g);
      svg.append('path').datum(pts.filter((q) => q.n >= 10)).attr('d', d3.line().x((q) => x(q.b * 5 + 2.5)).y((q) => yd(q.d))).style('fill', 'none').style('stroke', col).style('stroke-width', 2);
      svg.append('g').selectAll('path').data(pts).join('path').attr('transform', (q) => `translate(${x(q.b * 5 + 2.5)},${yd(q.d)})`)
        .attr('d', gkSym(t, g, 46)).style('fill', col).style('opacity', (q) => (q.n >= 10 ? 1 : 0.35))
        .on('pointerenter pointermove', (ev, q) => tip.show(ev, [...Lx.cTip(`${g} · ${teamName(t)}`, q.b * 5, q.b * 5 + 5, q.k, q.n), Lx.cExp(q.ex, q.p)]))
        .on('pointerleave', () => tip.hide());
    });
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${yDiff0 + diffH})`).call(d3.axisBottom(x).tickValues([0, 10, 20, 30, 40, 50, 60]).tickFormat((v) => v + "'"));
    el.prepend(groupLegend({team: null, members: rows.map((r) => ({t: r.t, g: r.g}))}));
  }

  // ------------------------------------------------------------------ page
  function drawAll() {
    if (!ready) return;
    drawCards(); drawEst(); drawBands(); drawMix(); drawCourts(); drawTrend();
    drawBandsTime('cmp-time', 'time_sax', () => true, L().minX);
    drawBandsTime('cmp-elapsed', 'elapsed_sax', (r) => r.who === S.ewho, L().elX);
    drawCombined();
  }
  function applyLang() {
    document.querySelectorAll('.gk-t[lang]').forEach((el) => { el.hidden = el.getAttribute('lang') !== gkUI.lang; });
    document.querySelectorAll('[data-setlang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setlang === gkUI.lang)));
    document.documentElement.lang = gkUI.lang;
  }
  document.querySelectorAll('[data-setlang]').forEach((b) => b.addEventListener('click', () => {
    gkUI.lang = b.dataset.setlang;
    try { localStorage.setItem('gk-lang', gkUI.lang); } catch (e) {}
    applyLang();
    if (ready) { drawCover(); drawBar(); syncFrames(); drawAll(); frames.forEach((x) => setFrameLang(x.frame)); }
  }));
  function drawCover() {
    const sh = D.shotsAll, el = document.getElementById('cmp-cover');
    const n = (c) => new Set(sh.filter((r) => r.comp === c).map((r) => r.match_id)).size;
    el.textContent = L().cover(n('ASOBAL'), n('CL'), d3.max(sh, (r) => r.date) || '—');
  }

  async function load() {
    applyLang();
    try { const u = JSON.parse(localStorage.getItem('gk-compare-ui') || '{}') || {}; ['comp', 'cmetric', 'cband', 'tmetric', 'tband', 'ewho'].forEach((k) => { if (u[k]) S[k] = u[k]; }); } catch (e) {}
    const qc = new URLSearchParams(location.search).get('comp');
    if (['ALL', 'ASOBAL', 'CL'].includes(qc)) S.comp = qc;
    syncToggles();
    const names = ['shots', 'ranking', 'difficulty', 'time_sax', 'elapsed_sax', 'teams', 'gk_season', 'prior'];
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
    D.shotsAll = D.shots.filter((r) => r.on_target === '1' && r.gk && r.live !== '1').map((r) => ({...r, sv: r.saved === '1' ? 1 : 0, p: +r.p_exp}));
    D.shotsBy = d3.group(D.shotsAll, (r) => `${r.team}|${r.gk}`);
    D.teamsByKey = new Map(D.teams.map((r) => [r.team, r]));
    D.gkOrder = d3.rollup(D.gk_season.filter((r) => /^ALL_.+_all$/.test(r.key) && r.key !== 'ALL_ALL_all').sort((a, b) => +b.shots - +a.shots),
      (v) => v.map((r) => r.key.slice(4, -4)), (r) => r.team);
    const rs = readSel(), q = new URLSearchParams(location.search);
    S.mode = rs.mode === 'players' ? 'players' : 'teams';
    S.teams = validSel(rs.teams);
    S.players = validPlayers(rs.players);
    if (!S.teams.length && !(S.mode === 'teams' && (q.has('teams') || q.has('gk')))) S.teams = defaultSel();
    if (!S.players.length && !q.has('players')) S.players = defaultPlayers();
    try {
      const s = await (await fetch('data/summary.json', {cache: 'no-cache'})).json();
      if (s && s.last_match) document.getElementById('site-updated').textContent = s.last_match;
    } catch (e) {}
    ready = true;
    writeSel(); drawCover(); drawBar(); syncFrames(); drawAll();
    let t;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(drawAll, 150); });
  }
  load();
})();
