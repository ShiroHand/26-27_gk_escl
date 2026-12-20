window.gkUI = {tcomp: 'ALL', ecomp: 'ALL', ewho: 'all', match: null, gk: 'ALL', factor: 'zone', lang: 'ja', tlMode: 'gk'};
try { const l = localStorage.getItem('gk-lang'); if (['ja', 'en', 'es'].includes(l)) gkUI.lang = l; } catch (e) {}
window.gkI18n = {
  ja: {
    byGkZone: '選手別・シュート位置別',
    live: '試合中',
    season: '2026-27',
    tkSv: (parts) => `枠内シュートに対するセーブ率は ${parts.join('、')}。`,
    tkZone: (z) => `位置別では 9m ${z['9m']}%、ウイング ${z.wing}%、6m ${z['6m']}%、7m ${z['7m']}%（全GK）。`,
    cardAll: '全大会',
    esz: (h) => { const a = Math.abs(h); return a < 0.2 ? 'ごく小' : a < 0.5 ? '小' : a < 0.8 ? '中' : '大'; },
    esV: (v) => v < 0.1 ? 'ごく小' : v < 0.3 ? '小' : v < 0.5 ? '中' : '大',
    hLine: (h, lo, hi) => `効果量 h = ${h >= 0 ? '+' : ''}${h.toFixed(2)}${lo != null && !isNaN(lo) ? `（95%: ${lo.toFixed(2)}〜${hi.toFixed(2)}）` : ''}`,
    hAll: (h) => `効果量 h（このGKの全体比）= ${h >= 0 ? '+' : ''}${h.toFixed(2)}`,
    wText: (w) => `効果量 w = ${(+w).toFixed(2)}`,
    vText: (v, p) => `この条件の効果量 Cramér's V = ${(+v).toFixed(2)}・χ²検定 p = ${p}（棒の横の点/試合は、このGKの全体のセーブ率との差）`,
    pmLine: (g) => `枠内${gkPM}本換算で1試合あたり ${g >= 0 ? '+' : ''}${g.toFixed(1)}点分（＋は失点が減る側）`,
    pmShort: (g) => `${g >= 0 ? '+' : ''}${g.toFixed(1)}点/試合`,
    lik: (p) => p < 0.005 ? 'ほぼ確実にない' : p < 0.05 ? '非常に低い' : p < 0.25 ? '低い' : p < 0.75 ? 'ありうる' : p < 0.95 ? '高い' : p < 0.995 ? '非常に高い' : 'ほぼ確実',
    swcLine: (up, dn) => `意味のある差（1試合1点）を超える確率：良い側 ${Math.round(100 * up)}%（${gkL().lik(up)}）・悪い側 ${Math.round(100 * dn)}%（${gkL().lik(dn)}）`,
    expShort: (e) => `期待 ${Math.round(+e)}%`, expLine: (e, sv) => `期待 ${e}%（差 ${(+sv - +e) >= 0 ? '+' : ''}${(+sv - +e).toFixed(1)}ポイント）`,
    elX: '出場してからの経過時間（分）', diffLine: (b, p) => `難易度：${b}（見込み ${p}%）`, legendDiff: '下の帯＝シュートの難易度：', modelNone: 'このチームはシュート数が少ないため、モデルを当てはめていません（5試合・60本未満）。',
    tbAll: '全GK', tbP: (p) => `時間帯の差の検定 p = ${p}`, tbTip: (g, a, b, r) => [`${g}  ${a}–${b}分`, `セーブ ${r.saves}/${r.n}（${r.sv_pct}%）・見込み ${r.exp_pct}%`, `期待との差 ${+r.sax_per100 > 0 ? '+' : ''}${r.sax_per100}／100本（95%: ${r.lo95}〜${r.hi95}）`], tbY: '期待との差（100本あたり）',
    expDiff: '期待との差（累積、シュート位置とシューターから見込んだセーブ数との差）', expAt: (c, k, e) => `期待との差 ${c >= 0 ? '+' : ''}${c.toFixed(1)}（セーブ ${k} / 期待 ${e.toFixed(1)}）`,
    est: '推定値', legendEst: '┄ 推定値（ベイズ）と80%信用区間', estAt: (e, lo, hi) => `推定値 ${e.toFixed(1)}%（80%: ${lo.toFixed(0)}–${hi.toFixed(0)}%）`,
    aggGroup: '集計', matchGroup: '試合', aggAll: '全試合（集計）', aggASOBAL: 'ASOBAL（集計）', aggCL: 'CL（集計）', nMatchesShort: (n) => `${n}試合`,
    aggTop: '5分ごとのセーブ（GK別）', aggLine: '5分ごとのセーブ率', aggZone: '選手別・シュート位置別（10分ごと）', aggAria: '時間帯別のセーブ率の集計',
    miss: '枠外', gkInGoal: 'その時のGK', legendMiss: '× 枠外（ポスト含む）',
    compAll: 'すべて', allMatches: '全試合', nMatches: (n) => `${n}試合を選択`, selectAll: '全選択', clearAll: '最新試合のみ',
    ALL: '全GK', all: '全シュート', save: 'セーブ', goal: '失点', inferred: '推定', recorded: '記録',
    cum: '累積セーブ率', noshots: 'この試合の枠内シュート記録がありません',
    loadfail: 'データを読み込めませんでした。', none: '該当するシュートがありません', before: 'シュート前', atTime: '時点', ci: '95%区間',
    oddsratio: 'オッズ比', legendSG: '● セーブ　○ 失点', zoneUnknown: '位置不明', fewShots: '10本未満', goalLabel: 'ゴール', courtView: '攻撃側から見た向き',
    min: '分',
    factors: {zone: 'シュート位置', zone_group: '位置（6m/9m/ウイング/7m）', shot_diff: 'シュートの難易度', opp_tier: '相手の攻撃力', shooter_pos: 'シューターのポジション', time_band: '試合時間（分）',
      diff_band: '点差（シュート前・GKのチーム視点）', numbers: '数的状況', stint_band: '出場してからの経過時間（分）', shot_in_stint_band: '出場後の何本目か',
      prev_band: '直前の枠内シュートの結果', gap_band: '前の枠内シュートからの間隔', venue: 'ホーム／アウェイ', comp: '大会',
      stint10: '出場経過時間（10分あたり）', prev_s: '直前のシュートをセーブ', gap_long: '前のシュートから3分超', gk: 'GK'},
    levels: {'6m_L': '6m左', '6m_C': '6m中央', '6m_R': '6m右', '9m_L': '9m左', '9m_C': '9m中央', '9m_R': '9m右', 'wing_L': '左ウイング', 'wing_R': '右ウイング',
      '7m': '7m', own_half: '自陣から', '6m': '6m', '9m': '9m', wing: 'ウイング', own: '自陣から', unknown: '不明',
      LW: '左ウイング', LB: '左バック', CB: 'センターバック', RB: '右バック', RW: '右ウイング', PV: 'ポスト', GK: 'GK',
      trailing: 'リードされている', '0_to_2': '0〜+2（接戦）', '3_to_5': '+3〜+5', '6_plus': '+6以上',
      even: '同数', shorthanded: '数的不利（GKのチーム）', powerplay: '数的優位（GKのチーム）', '30+': '30分以上', '21+': '21本目以降',
      prev_save: '直前セーブ', prev_goal: '直前失点', under_1min: '1分以内', '1_to_3min': '1〜3分', over_3min: '3分超',
      home: 'ホーム', away: 'アウェイ', hard: '難しい', medium: '普通', easy: '易しい', strong: '強い攻撃', middle: '中位の攻撃', weak: '弱い攻撃'}
  },
  en: {
    byGkZone: 'By goalkeeper and shot zone',
    live: 'LIVE',
    season: '2026-27',
    tkSv: (parts) => `Save percentage on shots on target: ${parts.join(', ')}.`,
    tkZone: (z) => ` By shot zone (all goalkeepers): 9 m ${z['9m']}%, wings ${z.wing}%, 6 m ${z['6m']}%, 7 m ${z['7m']}%.`,
    cardAll: 'All',
    esz: (h) => { const a = Math.abs(h); return a < 0.2 ? 'negligible' : a < 0.5 ? 'small' : a < 0.8 ? 'medium' : 'large'; },
    esV: (v) => v < 0.1 ? 'negligible' : v < 0.3 ? 'small' : v < 0.5 ? 'medium' : 'large',
    hLine: (h, lo, hi) => `effect size h = ${h >= 0 ? '+' : ''}${h.toFixed(2)}${lo != null && !isNaN(lo) ? ` (95%: ${lo.toFixed(2)} to ${hi.toFixed(2)})` : ''}`,
    hAll: (h) => `effect size h (vs this goalkeeper overall) = ${h >= 0 ? '+' : ''}${h.toFixed(2)}`,
    wText: (w) => `effect size w = ${(+w).toFixed(2)}`,
    vText: (v, p) => `effect size of this condition: Cramér's V = ${(+v).toFixed(2)} · chi-square p = ${p} (goals/match beside the bars: difference from this goalkeeper's overall save %)`,
    pmLine: (g) => `per match of ${gkPM} shots on target: ${g >= 0 ? '+' : ''}${g.toFixed(1)} goals (+ = fewer conceded)`,
    pmShort: (g) => `${g >= 0 ? '+' : ''}${g.toFixed(1)} goals/match`,
    lik: (p) => p < 0.005 ? 'most unlikely' : p < 0.05 ? 'very unlikely' : p < 0.25 ? 'unlikely' : p < 0.75 ? 'possible' : p < 0.95 ? 'likely' : p < 0.995 ? 'very likely' : 'most likely',
    swcLine: (up, dn) => `chance of a worthwhile difference (1 goal per match): better ${Math.round(100 * up)}% (${gkL().lik(up)}) · worse ${Math.round(100 * dn)}% (${gkL().lik(dn)})`,
    expShort: (e) => `exp. ${Math.round(+e)}%`, expLine: (e, sv) => `expected ${e}% (difference ${(+sv - +e) >= 0 ? '+' : ''}${(+sv - +e).toFixed(1)} points)`,
    elX: 'Minutes since coming on', diffLine: (b, p) => `difficulty: ${b} (expected ${p}%)`, legendDiff: 'bar below = shot difficulty:', modelNone: 'Too few shots for this team to fit the model (under 5 matches or 60 shots).',
    tbAll: 'All goalkeepers', tbP: (p) => `test of time bands p = ${p}`, tbTip: (g, a, b, r) => [`${g}  ${a}–${b} min`, `saves ${r.saves}/${r.n} (${r.sv_pct}%) · expected ${r.exp_pct}%`, `above expected ${+r.sax_per100 > 0 ? '+' : ''}${r.sax_per100} per 100 (95%: ${r.lo95} to ${r.hi95})`], tbY: 'Saves above expected per 100 shots',
    expDiff: 'Saves above expected (cumulative, expected from shot zone and shooter)', expAt: (c, k, e) => `saves above expected ${c >= 0 ? '+' : ''}${c.toFixed(1)} (saves ${k} / expected ${e.toFixed(1)})`,
    est: 'estimate', legendEst: '┄ Bayesian estimate and 80% credible interval', estAt: (e, lo, hi) => `estimate ${e.toFixed(1)}% (80%: ${lo.toFixed(0)}–${hi.toFixed(0)}%)`,
    aggGroup: 'Totals', matchGroup: 'Matches', aggAll: 'All matches (totals)', aggASOBAL: 'ASOBAL (totals)', aggCL: 'CL (totals)', nMatchesShort: (n) => `${n} matches`,
    aggTop: 'Saves per 5 minutes by goalkeeper', aggLine: 'Save % per 5 minutes', aggZone: 'By goalkeeper and shot zone (per 10 minutes)', aggAria: 'Save percentage by time of match, totals',
    miss: 'off target', gkInGoal: 'in goal', legendMiss: '× off target (incl. post)',
    compAll: 'All', allMatches: 'All matches', nMatches: (n) => `${n} matches selected`, selectAll: 'Select all', clearAll: 'Latest only',
    ALL: 'All goalkeepers', all: 'all shots', save: 'save', goal: 'goal', inferred: 'inferred', recorded: 'recorded',
    cum: 'Running save %', noshots: 'No shots on target recorded for this match',
    loadfail: 'Could not load the data.', none: 'No shots in this group', before: 'Score before shot', atTime: '', ci: '95% CI',
    oddsratio: 'Odds ratio', legendSG: '● save　○ goal', zoneUnknown: 'zone unknown', fewShots: 'under 10 shots', goalLabel: 'goal', courtView: 'seen from the attack',
    min: ' min',
    factors: {zone: 'Shot zone', zone_group: 'Zone (6m / 9m / wing / 7m)', shot_diff: 'Shot difficulty', opp_tier: 'Opponent attack', shooter_pos: "Shooter's position", time_band: 'Match time (min)',
      diff_band: "Score difference before the shot (goalkeeper's team)", numbers: 'Numbers on court', stint_band: 'Minutes since entering', shot_in_stint_band: 'Shots faced since entering',
      prev_band: 'Previous shot on target', gap_band: 'Time since previous shot on target', venue: 'Home / away', comp: 'Competition',
      stint10: 'Time since entering (per 10 min)', prev_s: 'Previous shot saved', gap_long: 'Over 3 min since previous shot', gk: 'Goalkeeper'},
    levels: {'6m_L': '6m left', '6m_C': '6m centre', '6m_R': '6m right', '9m_L': '9m left', '9m_C': '9m centre', '9m_R': '9m right', 'wing_L': 'left wing', 'wing_R': 'right wing',
      '7m': '7m', own_half: 'own half', '6m': '6m', '9m': '9m', wing: 'wing', own: 'own half', unknown: 'unknown',
      LW: 'left wing', LB: 'left back', CB: 'centre back', RB: 'right back', RW: 'right wing', PV: 'line player', GK: 'goalkeeper',
      trailing: 'trailing', '0_to_2': '0 to +2 (close)', '3_to_5': '+3 to +5', '6_plus': '+6 or more',
      even: 'even', shorthanded: 'short-handed', powerplay: 'power play', '30+': '30+', '21+': '21st+',
      prev_save: 'previous saved', prev_goal: 'previous scored', under_1min: 'under 1 min', '1_to_3min': '1–3 min', over_3min: 'over 3 min',
      home: 'home', away: 'away', hard: 'hard', medium: 'medium', easy: 'easy', strong: 'strong attack', middle: 'middle attack', weak: 'weak attack'}
  },
  es: {
    byGkZone: 'Por portero y zona',
    live: 'EN DIRECTO',
    season: '2026-27',
    tkSv: (parts) => `Porcentaje de paradas sobre lanzamientos a puerta: ${parts.join(', ')}.`,
    tkZone: (z) => ` Por zona (todos los porteros): 9 m ${z['9m']}%, extremos ${z.wing}%, 6 m ${z['6m']}%, 7 m ${z['7m']}%.`,
    cardAll: 'Total',
    esz: (h) => { const a = Math.abs(h); return a < 0.2 ? 'despreciable' : a < 0.5 ? 'pequeño' : a < 0.8 ? 'mediano' : 'grande'; },
    esV: (v) => v < 0.1 ? 'despreciable' : v < 0.3 ? 'pequeño' : v < 0.5 ? 'mediano' : 'grande',
    hLine: (h, lo, hi) => `tamaño del efecto h = ${h >= 0 ? '+' : ''}${h.toFixed(2)}${lo != null && !isNaN(lo) ? ` (95%: ${lo.toFixed(2)} a ${hi.toFixed(2)})` : ''}`,
    hAll: (h) => `tamaño del efecto h (frente al total del portero) = ${h >= 0 ? '+' : ''}${h.toFixed(2)}`,
    wText: (w) => `tamaño del efecto w = ${(+w).toFixed(2)}`,
    vText: (v, p) => `tamaño del efecto de esta condición: V de Cramér = ${(+v).toFixed(2)} · chi cuadrado p = ${p} (goles/partido junto a las barras: diferencia con el total del portero)`,
    pmLine: (g) => `por partido de ${gkPM} lanzamientos a puerta: ${g >= 0 ? '+' : ''}${g.toFixed(1)} goles (+ = menos goles encajados)`,
    pmShort: (g) => `${g >= 0 ? '+' : ''}${g.toFixed(1)} goles/partido`,
    lik: (p) => p < 0.005 ? 'casi seguro que no' : p < 0.05 ? 'muy improbable' : p < 0.25 ? 'improbable' : p < 0.75 ? 'posible' : p < 0.95 ? 'probable' : p < 0.995 ? 'muy probable' : 'casi seguro',
    swcLine: (up, dn) => `probabilidad de una diferencia relevante (1 gol por partido): mejor ${Math.round(100 * up)}% (${gkL().lik(up)}) · peor ${Math.round(100 * dn)}% (${gkL().lik(dn)})`,
    expShort: (e) => `esp. ${Math.round(+e)}%`, expLine: (e, sv) => `esperado ${e}% (diferencia ${(+sv - +e) >= 0 ? '+' : ''}${(+sv - +e).toFixed(1)} puntos)`,
    elX: 'Minutos desde que entró', diffLine: (b, p) => `dificultad: ${b} (esperado ${p}%)`, legendDiff: 'barra inferior = dificultad:', modelNone: 'Este equipo tiene muy pocos lanzamientos para ajustar el modelo (menos de 5 partidos o 60 lanzamientos).',
    tbAll: 'Todos los porteros', tbP: (p) => `prueba de franjas p = ${p}`, tbTip: (g, a, b, r) => [`${g}  ${a}–${b} min`, `paradas ${r.saves}/${r.n} (${r.sv_pct}%) · esperado ${r.exp_pct}%`, `sobre lo esperado ${+r.sax_per100 > 0 ? '+' : ''}${r.sax_per100} por 100 (95%: ${r.lo95} a ${r.hi95})`], tbY: 'Paradas sobre lo esperado por 100 lanzamientos',
    expDiff: 'Paradas sobre lo esperado (acumulado, según la zona y el lanzador)', expAt: (c, k, e) => `paradas sobre lo esperado ${c >= 0 ? '+' : ''}${c.toFixed(1)} (paradas ${k} / esperadas ${e.toFixed(1)})`,
    est: 'estimación', legendEst: '┄ estimación bayesiana e intervalo creíble del 80%', estAt: (e, lo, hi) => `estimación ${e.toFixed(1)}% (80%: ${lo.toFixed(0)}–${hi.toFixed(0)}%)`,
    aggGroup: 'Totales', matchGroup: 'Partidos', aggAll: 'Todos los partidos (totales)', aggASOBAL: 'ASOBAL (totales)', aggCL: 'CL (totales)', nMatchesShort: (n) => `${n} partidos`,
    aggTop: 'Paradas cada 5 minutos por portero', aggLine: '% de paradas cada 5 minutos', aggZone: 'Por portero y zona (cada 10 minutos)', aggAria: 'Porcentaje de paradas por minuto del partido, totales',
    miss: 'fuera', gkInGoal: 'en portería', legendMiss: '× fuera (incl. poste)',
    compAll: 'Todas', allMatches: 'Todos los partidos', nMatches: (n) => `${n} partidos seleccionados`, selectAll: 'Marcar todos', clearAll: 'Solo el último',
    ALL: 'Todos los porteros', all: 'todos los lanzamientos', save: 'parada', goal: 'gol', inferred: 'inferido', recorded: 'registrado',
    cum: '% de paradas acumulado', noshots: 'No hay lanzamientos a puerta registrados en este partido',
    loadfail: 'No se pudieron cargar los datos.', none: 'No hay lanzamientos en este grupo', before: 'Marcador antes', atTime: '', ci: 'IC 95%',
    oddsratio: 'Odds ratio', legendSG: '● parada　○ gol', zoneUnknown: 'zona desconocida', fewShots: 'menos de 10', goalLabel: 'portería', courtView: 'vista desde el ataque',
    min: ' min',
    factors: {zone: 'Zona de lanzamiento', zone_group: 'Zona (6m / 9m / extremo / 7m)', shot_diff: 'Dificultad del lanzamiento', opp_tier: 'Ataque rival', shooter_pos: 'Posición del lanzador', time_band: 'Minuto de partido',
      diff_band: 'Diferencia en el marcador antes del lanzamiento (equipo del portero)', numbers: 'Situación numérica', stint_band: 'Minutos desde que entró', shot_in_stint_band: 'Lanzamientos recibidos desde que entró',
      prev_band: 'Lanzamiento a puerta anterior', gap_band: 'Tiempo desde el lanzamiento anterior', venue: 'Local / visitante', comp: 'Competición',
      stint10: 'Tiempo desde que entró (por 10 min)', prev_s: 'Anterior lanzamiento parado', gap_long: 'Más de 3 min desde el anterior', gk: 'Portero'},
    levels: {'6m_L': '6m izquierda', '6m_C': '6m centro', '6m_R': '6m derecha', '9m_L': '9m izquierda', '9m_C': '9m centro', '9m_R': '9m derecha', 'wing_L': 'extremo izquierdo', 'wing_R': 'extremo derecho',
      '7m': '7m', own_half: 'campo propio', '6m': '6m', '9m': '9m', wing: 'extremo', own: 'campo propio', unknown: 'desconocida',
      LW: 'extremo izquierdo', LB: 'lateral izquierdo', CB: 'central', RB: 'lateral derecho', RW: 'extremo derecho', PV: 'pivote', GK: 'portero',
      trailing: 'perdiendo', '0_to_2': '0 a +2 (ajustado)', '3_to_5': '+3 a +5', '6_plus': '+6 o más',
      even: 'igualdad', shorthanded: 'en inferioridad', powerplay: 'en superioridad', '30+': '30+', '21+': '21.º en adelante',
      prev_save: 'anterior parado', prev_goal: 'anterior gol', under_1min: 'menos de 1 min', '1_to_3min': '1–3 min', over_3min: 'más de 3 min',
      home: 'local', away: 'visitante', hard: 'difícil', medium: 'media', easy: 'fácil', strong: 'ataque fuerte', middle: 'ataque medio', weak: 'ataque débil'}
  }
};
window.gkL = () => gkI18n[gkUI.lang] || gkI18n.ja;
window.gkLv = (v) => gkL().levels[v] ?? v;
window.gkZones = ['wing_L', '6m_L', '6m_C', '6m_R', 'wing_R', '9m_L', '9m_C', '9m_R', '7m'];
// Barça's goalkeepers keep the colours, symbols and full names of the Barça dashboard; every other team's
// goalkeepers take colours and symbols in order of shots faced.
window.gkFixedBAR = {'Hernández': 0, 'Hallgrímsson': 1, 'Novaković': 2, 'Nielsen': 3, 'Saric': 4};
window.gkFullNameBAR = {'Hernández': 'Sergey Hernández', 'Hallgrímsson': 'Viktor Hallgrímsson', 'Novaković': 'Sergej Novaković', 'Nielsen': 'Emil Nielsen', 'Saric': 'Filip Saric'};
window.gkIsBAR = () => !!(window.dash && dash.team && dash.team() === 'BAR');
window.gkFullName = new Proxy({}, {get: (_, k) => (gkIsBAR() ? gkFullNameBAR[k] : undefined)});
window.gkIdx = (gk) => (window.gkOnlyIdx != null && gk === window.gkOnly ? window.gkOnlyIdx   // compare.html sets the colour of its one goalkeeper
  : gkIsBAR() && gkFixedBAR[gk] != null ? gkFixedBAR[gk] : Math.max(0, gkList().indexOf(gk)));
window.gkColor = function (gk) { return dash.colors[gkIdx(gk) % dash.colors.length]; };
window.gkSymbol = function (gk) {
  const s = [d3.symbolCircle, d3.symbolSquare, d3.symbolTriangle, d3.symbolDiamond, d3.symbolStar, d3.symbolWye];
  return s[gkIdx(gk) % s.length];
};
// The chosen team and its display name (teams.csv).
window.gkTeamName = (t) => {
  const d = dash.data('teams'), k = t ?? dash.team();
  return (d && d.status === 'ok' ? (d.data.find((r) => r.team === k) || {}).name : null) || k || '';
};
window.gkSetTeam = (t) => {
  gkUI.match = null; gkUI.gk = 'ALL';
  try { const u = new URL(location.href); u.searchParams.set('team', t); history.replaceState(null, '', u); } catch (e) {}
  dash.setParams({team: t, court_matches: []});
};
// The season's goalkeepers, most shots on target faced first (from the season table, else from the shots).
window.gkList = function () {
  const d = dash.data('gk_season');
  if (d && d.status === 'ok') {
    const rows = d.data.filter((r) => /^ALL_.+_all$/.test(r.key) && r.key !== 'ALL_ALL_all');
    if (rows.length) return rows.sort((a, b) => +b.shots - +a.shots).map((r) => r.key.slice(4, -4));
  }
  const s = dash.data('shots');
  if (s && s.status === 'ok') {
    const n = d3.rollup(s.data.filter((r) => r.on_target === '1' && r.gk), (v) => v.length, (r) => r.gk);
    return [...n].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  }
  return [];
};
window.gkTip = function (el) {
  let tip = el.querySelector(':scope > .gk-tip');
  if (!tip) { tip = document.createElement('div'); tip.className = 'gk-tip'; tip.hidden = true; el.appendChild(tip); }
  return {
    show(ev, lines) {
      tip.replaceChildren(...lines.map((t) => { const d = document.createElement('div'); d.textContent = t; return d; }));
      tip.hidden = false;
      const r = el.getBoundingClientRect();
      let x = ev.clientX - r.left + 12, y = ev.clientY - r.top + 12;
      const w = tip.offsetWidth, h = tip.offsetHeight;
      if (x + w > el.clientWidth) x = Math.max(0, ev.clientX - r.left - w - 12);
      if (y + h > el.clientHeight) y = Math.max(0, ev.clientY - r.top - h - 12);
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
    },
    hide() { tip.hidden = true; }
  };
};
window.gkMMSS = function (m) { const s = Math.round(m * 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
window.gkDraws = ['diff-table', 'diff-chart', 'team-select', 'team-name', 'rank-chart', 'rank-note', 'season-name', 'takeaway', 'kpi-cards', 'v', 'legend-tl', 'legend-trend', 'match-select', 'match-detail', 'timeline', 'timeband', 'elapsed', 'trend', 'court', 'court-pick-label', 'court-matches', 'court-time-label', 'cond-gk-select', 'cond-f-select', 'cond', 'model', 'match-table'];
window.gkApplyLang = function () {
  document.querySelectorAll('.gk-t[lang]').forEach((el) => { el.hidden = el.getAttribute('lang') !== gkUI.lang; });
  document.querySelectorAll('[data-setlang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setlang === gkUI.lang)));
  document.querySelectorAll('[data-tlmode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tlmode === gkUI.tlMode)));
  gkSyncCourt();
};
// court filters: competition, matches and minute range live in dash params (no query uses them)
window.gkCourtP = function () {
  const p = dash.params() || {};
  return {comp: p.court_comp || 'ALL', band: p.court_band || 'ALL', matches: Array.isArray(p.court_matches) ? p.court_matches.map(String) : [],
    from: Number.isFinite(+p.court_from) ? +p.court_from : 0, to: Number.isFinite(+p.court_to) && p.court_to !== '' && p.court_to != null ? +p.court_to : 60};
};
window.gkSyncCourt = function () {
  const p = gkCourtP();
  document.querySelectorAll('[data-ccomp]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ccomp === p.comp)));
  document.querySelectorAll('[data-cband]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cband === p.band)));
  document.querySelectorAll('#gk-t0').forEach((el) => { if (document.activeElement !== el) el.value = p.from; });
  document.querySelectorAll('#gk-t1').forEach((el) => { if (document.activeElement !== el) el.value = p.to; });
  document.querySelectorAll('.gk-range-fill').forEach((f) => { f.style.left = (p.from / 60 * 100) + '%'; f.style.width = ((p.to - p.from) / 60 * 100) + '%'; });
  document.querySelectorAll('[data-cpreset]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cpreset === `${p.from}-${p.to}`)));
};

// Handball half court in metres: goal centre at (0, 0), posts at x = ±1.5, the court runs to y = 14 and the sidelines are x = ±10.
// A line at distance d from the goal is two quarter circles round the posts joined by a straight piece (the 6 m and 9 m lines).
window.gkDLine = function (d, n = 40) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = Math.PI - (Math.PI / 2) * (i / n); pts.push([-1.5 + d * Math.cos(a), d * Math.sin(a)]); }
  for (let i = 0; i <= n; i++) { const a = Math.PI / 2 - (Math.PI / 2) * (i / n); pts.push([1.5 + d * Math.cos(a), d * Math.sin(a)]); }
  return pts;
};
// Each zone is an angle band seen from the goal centre (0° = left goal line, 180° = right goal line) between two such lines.
// Left and right are as the shooter sees them, facing the goal drawn at the top.
window.gkZoneShape = {
  wing_L: {a: [0, 32], d: [6, 11]}, '6m_L': {a: [32, 72], d: [6, 9]}, '6m_C': {a: [72, 108], d: [6, 9]},
  '6m_R': {a: [108, 148], d: [6, 9]}, wing_R: {a: [148, 180], d: [6, 11]},
  '9m_L': {a: [32, 72], d: [9, 15]}, '9m_C': {a: [72, 108], d: [9, 15]}, '9m_R': {a: [108, 148], d: [9, 15]}
};
window.gkZonePoly = function (z) {
  const s = gkZoneShape[z];
  const band = (d) => gkDLine(d, 160).filter((p) => {
    const a = 180 - (Math.atan2(p[1], p[0]) * 180) / Math.PI;
    return a >= s.a[0] - 0.01 && a <= s.a[1] + 0.01;
  });
  return [...band(s.d[0]), ...band(s.d[1]).reverse()];
};

// Beta prior for the "estimate" lines (prior.csv: comp, p0 in %, m). Returns {a, b, p0, m} or null.
window.gkPrior = (comp) => {
  const d = dash.data('prior');
  if (!d || d.status !== 'ok') return null;
  const r = d.data.find((x) => x.comp === comp);
  if (!r) return null;
  const p0 = +r.p0 / 100, m = +r.m;
  return {a: m * p0, b: m * (1 - p0), p0, m};
};
// Regularised incomplete beta I_x(a, b) (continued fraction) and its inverse by bisection.
window.gkBetaI = (x, a, b) => {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const lbeta = (p, q) => { const lg = (z) => { const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; z -= 1; let s = c[0]; for (let i = 1; i < 9; i++) s += c[i] / (z + i); const t = z + g + 0.5; return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(s); }; return lg(p) + lg(q) - lg(p + q); };
  const front = Math.exp(a * Math.log(x) + b * Math.log(1 - x) - lbeta(a, b));
  const cf = (x, a, b) => { let c = 1, d = 1 - (a + b) * x / (a + 1); d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); let h = d;
    for (let m = 1; m <= 200; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((a + m2 - 1) * (a + m2));
      d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; c = Math.abs(c) < 1e-30 ? 1e-30 : c; h *= d * c;
      aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1));
      d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; c = Math.abs(c) < 1e-30 ? 1e-30 : c; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-10) break; }
    return h; };
  return x < (a + 1) / (a + b + 2) ? front * cf(x, a, b) / a : 1 - front * cf(1 - x, b, a) / b;
};
window.gkBetaQ = (p, a, b) => { let lo = 0, hi = 1; for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (gkBetaI(mid, a, b) < p) lo = mid; else hi = mid; } return (lo + hi) / 2; };
// Posterior estimate after k saves of n shots: mean and 80% credible interval, in %.
window.gkEst = (k, n, pr) => { const a = pr.a + k, b = pr.b + n - k; return {e: 100 * a / (a + b), lo: 100 * gkBetaQ(0.1, a, b), hi: 100 * gkBetaQ(0.9, a, b)}; };

// Cohen's h between two percentages (0–100)
window.gkH = (a, b) => 2 * Math.asin(Math.sqrt(+a / 100)) - 2 * Math.asin(Math.sqrt(+b / 100));
// Practical scale: results per match of gkPM shots on target; smallest worthwhile change = 1 goal per match.
window.gkPM = 50;
window.gkSWC = 100 / gkPM;   // in percentage points of save rate
window.gkPhi = (z) => { const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2); return z >= 0 ? (1 + y) / 2 : (1 - y) / 2; };
// chances that the true difference (in points) is above +SWC or below -SWC, normal approximation
window.gkSwcNormal = (diff, n, pct) => { const p = Math.min(0.98, Math.max(0.02, +pct / 100)), se = 100 * Math.sqrt(p * (1 - p) / n); return {up: 1 - gkPhi((gkSWC - diff) / se), down: gkPhi((-gkSWC - diff) / se)}; };
