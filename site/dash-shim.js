// A small stand-in for the Claude viewer's `dash` object, so the dashboard's own files run on GitHub Pages.
// Datasets are the CSVs in data/, read as strings (as the viewer does); calcs are recomputed when read;
// filter values live in memory and in localStorage; every drawing is redrawn after a change.
(function () {
  const datasets = ['shots', 'gk_match', 'gk_season', 'conditions', 'model', 'prior', 'time_sax', 'elapsed_sax', 'ranking', 'teams', 'difficulty'];
  // Tables with one block of rows per team: the page sees only the chosen team's rows (params.team).
  const perTeam = new Set(['shots', 'gk_match', 'gk_season', 'conditions', 'model', 'time_sax', 'elapsed_sax']);
  const store = {};            // name -> {status, data}
  const byTeam = {};           // name -> Map(team -> rows), built once per dataset
  const calcs = {};            // name -> {inputs, fn}
  const drawers = {};          // name -> fn(el)
  // seasons: chosen with ?season=, data from that season's folder (see data/seasons.json)
  const wanted = new URLSearchParams(location.search).get('season');
  // ?embed=timeline-sec shows one section only (used by compare.html, one frame per team):
  // other sections are hidden and not drawn, and nothing is read from or saved to localStorage.
  const EMBED = new URLSearchParams(location.search).get('embed');
  if (EMBED) document.documentElement.classList.add('gk-embed');
  // &zones=0: the timeline without its goalkeeper × shot-zone rows (compare.html)
  if (new URLSearchParams(location.search).get('zones') === '0') window.gkNoZoneRows = true;
  // &gk=NAME&gkc=N (with embed): one goalkeeper only, drawn in colour and symbol N (compare.html, players mode)
  if (EMBED && new URLSearchParams(location.search).get('gk')) {
    window.gkOnly = new URLSearchParams(location.search).get('gk');
    const c = +new URLSearchParams(location.search).get('gkc');
    if (Number.isFinite(c)) window.gkOnlyIdx = c;
  }
  let base = 'data/';
  let params = {};
  const pkey = () => 'gk-params-' + (window.gkSeasonId || 'current');
  let ready = false;

  const DEFAULT_TEAM = 'BAR';
  function team() {
    const t = store.teams && store.teams.status === 'ok' ? store.teams.data : [];
    const want = params.team;
    if (t.some((r) => r.team === want)) return want;
    return (t.find((r) => r.team === DEFAULT_TEAM) || t[0] || {}).team;
  }
  function data(name) {
    if (perTeam.has(name) && store[name] && store[name].status === 'ok') {
      if (!byTeam[name]) byTeam[name] = d3.group(store[name].data, (r) => r.team);
      const rows = byTeam[name].get(team()) || [];
      // one goalkeeper only: the match list and match table keep only that goalkeeper's matches
      if (window.gkOnly && name === 'gk_match') return {status: 'ok', data: rows.filter((r) => r.gk === window.gkOnly)};
      return {status: 'ok', data: rows};
    }
    if (calcs[name]) {
      const ins = calcs[name].inputs.map(data);
      const bad = ins.find((d) => d.status !== 'ok');
      if (bad) return {status: bad.status};
      try { return {status: 'ok', data: calcs[name].fn(...ins.map((d) => d.data))}; }
      catch (e) { console.error(e); return {status: 'error'}; }
    }
    return store[name] || {status: 'loading'};
  }
  function runDraw(name) {
    const fn = drawers[name];
    if (!fn) return;
    document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
      if (EMBED && !el.closest('#' + CSS.escape(EMBED))) return;
      try { fn(el); } catch (e) { console.error(name, e); }
    });
  }
  function drawAll() { Object.keys(drawers).forEach(runDraw); }

  window.dash = {
    team,
    colors: ['#2f6fd0', '#d9822b', '#2a9d6b', '#8a5cc9', '#c0504d', '#7a7a7a'],
    data,
    calc(name, spec) { calcs[name] = spec; },
    draw(name, fn) {
      if (typeof fn === 'function') { drawers[name] = fn; if (ready) runDraw(name); }
      else if (ready) runDraw(name);
    },
    params() { return params; },
    setParams(p) {
      params = Object.assign({}, params, p);
      if (!EMBED) { try { localStorage.setItem(pkey(), JSON.stringify(params)); } catch (e) {} }
      if (window.gkSyncCourt) gkSyncCourt();
      drawAll();
    }
  };

  // Link to the comparison page with the chosen team first.
  dash.draw('cmp-link', (a) => { const t = team(); a.href = t ? `compare.html?teams=${encodeURIComponent(t)}` : 'compare.html'; });

  async function chooseSeason() {
    let seasons = [{id: null, path: 'data/'}];
    try { seasons = await (await fetch('data/seasons.json', {cache: 'no-cache'})).json(); } catch (e) {}
    const cur = seasons[0], pick = seasons.find((x) => x.id === wanted) || cur;
    base = pick.path; window.gkSeasonId = pick.id; window.gkSeasonIsCurrent = pick === cur;
    try { params = EMBED ? {} : JSON.parse(localStorage.getItem(pkey()) || '{}') || {}; } catch (e) { params = {}; }
    const qt = new URLSearchParams(location.search).get('team');   // ?team=BAR links to one team
    if (qt) params.team = qt;
    const box = document.getElementById('site-season');
    if (box && seasons.length > 1) {
      seasons.forEach((x) => {
        const b = document.createElement('a'); b.className = 'site-sbtn'; b.textContent = x.id;
        b.href = x === cur ? location.pathname : `?season=${encodeURIComponent(x.id)}`;
        b.setAttribute('aria-pressed', String(x === pick)); box.appendChild(b);
      });
    }
    document.querySelectorAll('[data-current-only]').forEach((e) => { e.hidden = !window.gkSeasonIsCurrent; });
    document.querySelectorAll('[data-past-only]').forEach((e) => { e.hidden = !!window.gkSeasonIsCurrent; });
  }

  async function load() {
    if (EMBED) {
      const wrap = document.querySelector('.gk-wrap');
      if (wrap) [...wrap.children].forEach((c) => { if (c.id !== EMBED) c.style.display = 'none'; });
    }
    await chooseSeason();
    await Promise.all(datasets.map(async (n) => {
      try {
        const r = await fetch(`${base}${n}.csv`, {cache: 'no-cache'});
        if (!r.ok) throw new Error(r.status);
        store[n] = {status: 'ok', data: d3.csvParse(await r.text())};
      } catch (e) { console.error(n, e); store[n] = {status: 'error'}; }
    }));
    try {
      const s = await (await fetch(`${base}summary.json`, {cache: 'no-cache'})).json();
      const el = document.getElementById('site-updated');
      if (el && s && s.last_match) el.textContent = s.last_match;
      // matches left out of the season (no goalkeeper figures in the official record)
      const lo = document.getElementById('site-leftout');
      if (lo && s && s.left_out && s.left_out.length) {
        lo.hidden = false;
        lo.querySelectorAll('[data-leftout]').forEach((x) => { x.textContent = s.left_out.map((m) => `${m.comp} ${m.date} ${m.team_name}`).join(', '); });
      }
    } catch (e) {}
    ready = true;
    if (window.gkApplyLang) gkApplyLang();
    drawAll();
    let t;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(drawAll, 150); });
  }

  // Latest run of the data-update workflow, from GitHub's public API (no sign-in needed).
  async function showRun() {
    const el = document.getElementById('site-run');
    if (!el || EMBED) return;
    try {
      const r = await fetch('https://api.github.com/repos/ShiroHand/26-27_gk_escl/actions/workflows/update.yml/runs?per_page=1');
      const lang = (window.gkUI && gkUI.lang) || 'ja';
      const t = {
        ja: {last: '最終更新', ok: '成功', bad: '失敗', run: '実行中', none: 'データ更新はまだ実行されていません', na: '更新状況を取得できませんでした'},
        en: {last: 'Last update', ok: 'succeeded', bad: 'failed', run: 'running', none: 'The data update has not run yet', na: 'Could not read the update status'},
        es: {last: 'Última actualización', ok: 'correcta', bad: 'fallida', run: 'en curso', none: 'La actualización de datos aún no se ha ejecutado', na: 'No se pudo leer el estado de la actualización'}
      }[lang] || {};
      if (!r.ok) { el.textContent = r.status === 404 ? t.none : t.na; return; }
      const run = (await r.json()).workflow_runs?.[0];
      if (!run) { el.textContent = t.none; return; }
      const when = new Date(run.updated_at || run.created_at).toLocaleString(lang === 'ja' ? 'ja-JP' : lang, {dateStyle: 'medium', timeStyle: 'short'});
      const st = run.status !== 'completed' ? ['', t.run] : run.conclusion === 'success' ? ['ok', t.ok] : ['bad', t.bad];
      el.innerHTML = '';
      el.append(`${t.last}: ${when} · `);
      const b = document.createElement('a'); b.href = run.html_url; b.target = '_blank'; b.rel = 'noopener'; b.className = st[0]; b.textContent = st[1];
      el.append(b);
    } catch (e) { el.textContent = ''; }
  }
  document.addEventListener('click', (ev) => { if (ev.target.closest && ev.target.closest('[data-setlang]')) setTimeout(showRun, 0); });
  document.addEventListener('DOMContentLoaded', () => { load(); showRun(); });
})();
