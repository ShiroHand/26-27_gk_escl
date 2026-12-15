"""Summaries, save rates by condition, and the logistic model."""
import numpy as np
import pandas as pd
import statsmodels.api as sm
from scipy import stats
from scipy.optimize import minimize_scalar
from scipy.special import betaln
import statsmodels.formula.api as smf

# Goalkeepers of the season, most shots faced first; run_update sets this from the data.
GKS = ["Hernández", "Hallgrímsson", "Novaković"]
# Practical scale: results are also expressed per match of SHOTS_PER_MATCH shots on target, and the smallest
# worthwhile change (SWC) is one goal per match, i.e. 100 / SHOTS_PER_MATCH percentage points of save rate.
SHOTS_PER_MATCH = 50
SWC_PTS = 100 / SHOTS_PER_MATCH

FACTORS = ["zone", "zone_group", "shot_diff", "opp_tier", "shooter_pos", "time_band", "diff_band", "numbers", "stint_band",
           "shot_in_stint_band", "prev_band", "gap_band", "venue", "comp"]
LEVEL_ORDER = {
    "zone": ["6m_L", "6m_C", "6m_R", "9m_L", "9m_C", "9m_R", "wing_L", "wing_R", "7m", "own_half"],
    "zone_group": ["6m", "9m", "wing", "7m", "own", "unknown"],
    "shot_diff": ["hard", "medium", "easy"],
    "opp_tier": ["strong", "middle", "weak"],
    "shooter_pos": ["LW", "LB", "CB", "RB", "RW", "PV", "GK"],
    "time_band": ["0-10", "10-20", "20-30", "30-40", "40-50", "50-60"],
    "diff_band": ["trailing", "0_to_2", "3_to_5", "6_plus"],
    "numbers": ["even", "shorthanded", "powerplay"],
    "stint_band": ["0-10", "10-20", "20-30", "30+"],
    "shot_in_stint_band": ["1-5", "6-10", "11-20", "21+"],
    "prev_band": ["prev_save", "prev_goal"],
    "gap_band": ["under_1min", "1_to_3min", "over_3min"],
    "venue": ["home", "away"],
    "comp": ["ASOBAL", "CL"],
}


def wilson(k, n, z=1.96):
    if n == 0:
        return (np.nan, np.nan)
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (c - h, c + h)


def _rate(sub):
    n, k = len(sub), int(sub.saved.sum())
    lo, hi = wilson(k, n)
    return dict(shots=n, saves=k, sv_pct=round(100 * k / n, 1) if n else np.nan,
                ci_lo=round(100 * lo, 1) if n else np.nan, ci_hi=round(100 * hi, 1) if n else np.nan)


def on_target(S):
    return S[S.on_target].copy()


def match_table(S, M):
    OT = on_target(S)
    rows = []
    for (mid, gk), g in OT.groupby(["match_id", "gk"]):
        m = M[M.match_id == mid].iloc[0]
        p = g[g.zone == "7m"]
        rows.append(dict(key=f"{mid}_{gk}", match_id=mid, date=m.date, comp=m.comp, round=m["round"],
                         opponent=m.opponent_name, venue="home" if m.home else "away",
                         final_score=f"{m.final_own}-{m.final_opp}", live=int(bool(m.get("live", False))), gk=gk, **{k: v for k, v in _rate(g).items() if k in ("shots", "saves", "sv_pct")},
                         pen_shots=len(p), pen_saves=int(p.saved.sum()),
                         first_min=round(g.minute.min(), 1), last_min=round(g.minute.max(), 1)))
    return pd.DataFrame(rows).sort_values(["date", "gk"])


def season_table(S):
    OT = on_target(S)
    rows = []
    groups = list(OT.groupby(["comp", "gk"])) + [(("ALL", gk), g) for gk, g in OT.groupby("gk")]
    for (comp, gk), g in groups:
        for subset, sub in [("all", g), ("no7m", g[g.zone != "7m"]), ("7m", g[g.zone == "7m"])]:
            rows.append(dict(key=f"{comp}_{gk}_{subset}", comp=comp, gk=gk, subset=subset,
                             matches=g.match_id.nunique(), **_rate(sub)))
    return pd.DataFrame(rows)


def cohen_h(p1, p2):
    """Cohen's h for two proportions (0-1): 2·asin(√p1) − 2·asin(√p2). About 0.2 small, 0.5 medium, 0.8 large."""
    return 2 * np.arcsin(np.sqrt(p1)) - 2 * np.arcsin(np.sqrt(p2))


def condition_table(S):
    """Save % by condition level, with Cohen's h of each level against the goalkeeper's overall save %,
    and, per condition, Cramér's V and the chi-square test of level × saved."""
    OT = on_target(S)
    rows = []
    for gk_lab, base in [("ALL", OT)] + [(g, OT[OT.gk == g]) for g in GKS]:
        p_all = base.saved.mean()
        for f in FACTORS:
            order = LEVEL_ORDER.get(f, [])
            tab = pd.crosstab(base[f].astype(str), base.saved)
            tab = tab[tab.sum(axis=1) >= 5]   # levels with fewer than 5 shots make the chi-square approximation unreliable
            tab = tab.loc[:, tab.sum(axis=0) > 0]   # a goalkeeper with no saves (or no goals) in the kept levels: no test
            if tab.shape[0] > 1 and tab.shape[1] > 1:
                chi2, p_chi, _, _ = stats.chi2_contingency(tab, correction=False)
                # bias-corrected Cramér's V (Bergsma 2013): about 0 when there is no association
                nn, (r, c) = tab.values.sum(), tab.shape
                phi2 = max(0.0, chi2 / nn - (r - 1) * (c - 1) / (nn - 1))
                rc, cc = r - (r - 1) ** 2 / (nn - 1), c - (c - 1) ** 2 / (nn - 1)
                V = float(np.sqrt(phi2 / max(min(rc - 1, cc - 1), 1e-9)))
            else:
                p_chi, V = np.nan, np.nan
            for lev, sub in base.groupby(f):
                r = _rate(sub)
                rows.append(dict(key=f"{gk_lab}_{f}_{lev}", gk=gk_lab, factor=f, level=str(lev),
                                 order=order.index(lev) if lev in order else 99, **r,
                                 h_vs_all=round(float(cohen_h(sub.saved.mean(), p_all)), 3),
                                 cramer_v=round(V, 3), p_chi2=round(float(p_chi), 4) if p_chi == p_chi else np.nan))
    return pd.DataFrame(rows).sort_values(["gk", "factor", "order", "level"])


MODEL_FORMULA = ("saved ~ C(gk, Treatment('{ref_gk}')) + C(comp, Treatment('ASOBAL')) + C(zone, Treatment('9m_C'))"
                 " + C(time_band, Treatment('0-10')) + C(diff_band, Treatment('0_to_2')) + C(numbers, Treatment('even'))"
                 " + stint10 + prev_s + gap_long + C(venue, Treatment('away'))")


def model_table(S):
    """Logistic regression of a save on shot zone and game context.

    Shots: on target, known GK, zone in 6m / 9m / wing (7m and unknown zone left out).
    Standard errors are cluster-robust by match.
    """
    M = on_target(S)
    M = M[M.zone_group.isin(["6m", "9m", "wing"]) & M.gk.isin(GKS)].copy()
    M["stint10"] = M.min_in_stint / 10
    M["gap_long"] = (M.gap_prev_s > 180).astype(int)
    M["prev_s"] = M.prev_saved.fillna(0.5)  # first shot after entering: neutral
    # rows the formula cannot use are dropped here, so that the match clusters line up with the fitted rows
    need = ["saved", "gk", "comp", "zone", "time_band", "diff_band", "numbers", "stint10", "prev_s", "gap_long", "venue"]
    dropped = int(M[need].isna().any(axis=1).sum())
    if dropped:
        print(f"model: {dropped} shots left out for missing values")
    M = M.dropna(subset=need)
    formula = MODEL_FORMULA.format(ref_gk=GKS[0])
    # a factor with one level in this team's data cannot be estimated: leave it out
    for term, col in [("C(gk, Treatment('{}')) + ".format(GKS[0]), "gk"), ("C(comp, Treatment('ASOBAL')) + ", "comp")]:
        if M[col].nunique() < 2:
            formula = formula.replace(term, "")
    if M.match_id.nunique() < 5 or len(M) < 60:
        raise ValueError("too few shots for the model")
    fit = smf.glm(formula, data=M, family=sm.families.Binomial()).fit(
        cov_type="cluster", cov_kwds={"groups": pd.factorize(M.match_id)[0]})
    ci = fit.conf_int()
    out = pd.DataFrame({"term_raw": fit.params.index, "OR": np.exp(fit.params.values),
                        "lo": np.exp(ci[0].values), "hi": np.exp(ci[1].values), "p": fit.pvalues.values})
    out = out[out.term_raw != "Intercept"].copy()

    def code(t):
        import re
        m = re.match(r"C\((\w+), Treatment\('([^']+)'\)\)\[T\.([^\]]+)\]", t)
        if m:
            return f"{m.group(1)}:{m.group(3)}:{m.group(2)}"  # factor:level:reference
        return f"{t}::"
    out["term"] = out.term_raw.map(code)
    out[["OR", "lo", "hi"]] = out[["OR", "lo", "hi"]].round(3)
    out["p"] = out.p.round(4)
    meta = dict(n_shots=int(len(M)), n_matches=int(M.match_id.nunique()))
    return out[["term", "OR", "lo", "hi", "p"]].reset_index(drop=True), meta


def validate(S, M):
    """Compare play-by-play goalkeeper counts with the official box scores."""
    OT = on_target(S)
    rows = []
    for m in M.itertuples():
        for gk, (sv, fc) in (m.official or {}).items():
            g = OT[(OT.match_id == m.match_id) & (OT.team == m.team) & (OT.gk == gk)]
            rows.append(dict(comp=m.comp, match_id=m.match_id, team=m.team, gk=gk, official_saves=sv, official_faced=fc,
                             pbp_saves=int(g.saved.sum()), pbp_faced=len(g)))
    V = pd.DataFrame(rows)
    V["ok"] = (V.official_saves == V.pbp_saves) & (V.official_faced == V.pbp_faced)
    return V


def prior_table(S, M):
    """Beta prior for the 'estimate' lines: mean = pooled save % of all goalkeepers of the league in each
    competition (ALL = both), strength m = the weakest strength the data allow.

    m is fitted by maximum likelihood of a beta-binomial model over goalkeeper-by-match counts
    (mean fixed at the pooled rate). When matches vary no more than chance alone would, the
    likelihood keeps rising towards an infinitely strong prior, so we use the lower end of the
    95% profile-likelihood interval for all matches pooled, the same m for every competition.
    """
    OT = on_target(S)
    u = OT.groupby(["match_id", "team", "gk"]).agg(k=("saved", "sum"), n=("saved", "size")).reset_index()
    u = u.merge(M[["match_id", "comp"]].drop_duplicates("match_id"), on="match_id")

    def nll(logm, k, n, p0):
        m = np.exp(logm)
        return -np.sum(betaln(k + m * p0, n - k + m * (1 - p0)) - betaln(m * p0, m * (1 - p0)))

    grid = np.linspace(np.log(1), np.log(5000), 4000)
    k, n = u.k.values, u.n.values
    p_all = k.sum() / n.sum()
    ll = -np.array([nll(t, k, n, p_all) for t in grid])
    m_lo = float(np.exp(grid[ll >= ll.max() - 1.92].min()))
    m_mle = float(np.exp(minimize_scalar(nll, bounds=(grid[0], grid[-1]), args=(k, n, p_all), method="bounded").x))
    rows = []
    for comp in ["ASOBAL", "CL", "ALL"]:
        sub = u if comp == "ALL" else u[u.comp == comp]
        rows.append(dict(comp=comp, p0=round(100 * sub.k.sum() / sub.n.sum(), 2), m=round(m_lo, 1),
                         m_mle=round(m_mle, 1), units=len(sub), shots=int(sub.n.sum())))
    return pd.DataFrame(rows)


def expected_save(S, ref=None, smooth=5):
    """Expected save probability of each shot on target: the save rate for its shot zone in the same
    competition, from finished matches other than the shot's own (in `ref`, the shots that set the rates;
    by default S itself: here every goalkeeper of the league), pulled toward the competition mean
    by `smooth` shots for zones with few shots. Returns a Series aligned with S (NaN off target)."""
    OT = on_target(S).assign(zone=lambda d: d.zone.fillna("unknown"))
    R = on_target(S if ref is None else ref)
    fin = R[~R.live.astype(bool)].assign(zone=lambda d: d.zone.fillna("unknown"))
    tot = fin.groupby(["comp", "zone"]).saved.agg(k="sum", n="count").reset_index()
    own = fin.groupby(["match_id", "comp", "zone"]).saved.agg(ko="sum", no="count").reset_index()
    comp = fin.groupby("comp").saved.mean().rename("pc").reset_index()
    X = OT[["match_id", "comp", "zone"]].reset_index().merge(tot, on=["comp", "zone"], how="left") \
        .merge(own, on=["match_id", "comp", "zone"], how="left").merge(comp, on="comp", how="left").fillna(
        {"k": 0, "n": 0, "ko": 0, "no": 0})
    p = (X.k - X.ko + smooth * X.pc) / (X.n - X.no + smooth)
    out = pd.Series(np.nan, index=S.index)
    out.loc[X["index"].values] = p.values
    return out


def time_table(S, width=5, boot=2000, seed=1):
    """Saves above expected per 100 shots on target by `width`-minute band of match time, for all goalkeepers
    and each one, in all matches and per competition: match-bootstrap 95% intervals, Cohen's h against the
    expected save rate, and a likelihood-ratio test of the bands with Cohen's w. Needs S.p_exp."""
    OT = on_target(S)
    OT = OT[~OT.live & OT.gk.notna() & OT.p_exp.notna()].copy()
    return pd.DataFrame(_band_rows(OT, "minute", width, ["ALL", "ASOBAL", "CL"], {}, boot, np.random.default_rng(seed)))


def entry_time(S):
    """Minutes since the goalkeeper came on, for each shot on target, and whether he started the match.

    The records do not give the moment of a goalkeeper change, so: the first goalkeeper of a match enters at
    minute 0; a goalkeeper who comes on enters halfway between the last shot his predecessor faced and his own
    first shot. Returns a DataFrame with columns entry_min, min_since_entry, started (aligned with S)."""
    out = pd.DataFrame(index=S.index, columns=["entry_min", "min_since_entry", "started"], dtype=float)
    OT = on_target(S)
    for mid, g in OT.sort_values(["match_id", "minute"], kind="stable").groupby("match_id"):
        prev_gk, prev_t, entry, first = None, None, 0.0, True
        for i, r in g.iterrows():
            if r.gk != prev_gk:
                entry = 0.0 if prev_gk is None else (prev_t + r.minute) / 2
                first = prev_gk is None
                prev_gk = r.gk
            out.loc[i] = [entry, max(0.0, r.minute - entry), float(first)]
            prev_t = r.minute
    return out


def _band_rows(D, col, width, comp_list, extra, boot, rng):
    """Saves above expected per 100 shots by `width`-minute bands of column `col`, all goalkeepers and each,
    with match-bootstrap intervals and a likelihood-ratio test of the bands."""
    nb = 60 // width
    D = D.assign(bin=(D[col].clip(0, 59.99) // width).astype(int))
    rows = []
    for comp in comp_list:
        CS = D if comp == "ALL" else D[D.comp == comp]
        if CS.empty:
            continue
        sub = CS.assign(lo=np.log(CS.p_exp / (1 - CS.p_exp)), saved=CS.saved.astype(int))
        try:
            fam = sm.families.Binomial()
            rhs = " + C(gk)" if sub.gk.nunique() > 1 else ""
            full = smf.glm("saved ~ C(bin)" + rhs, sub, family=fam, offset=sub["lo"]).fit()
            red = smf.glm("saved ~ 1" + rhs, sub, family=fam, offset=sub["lo"]).fit()
            lr = 2 * (full.llf - red.llf)
            p_joint = float(stats.chi2.sf(lr, full.df_model - red.df_model)) if full.df_model > red.df_model else np.nan
            # Cohen's w for the test of the bands, bias-corrected (chi-square minus its df): about 0 with no effect
            w = float(np.sqrt(max(lr - (full.df_model - red.df_model), 0) / len(sub)))
        except Exception as err:
            print("band test failed for", comp, extra, err)
            p_joint, w = np.nan, np.nan
        matches = CS.match_id.unique(); idx = {m: i for i, m in enumerate(matches)}
        for gk in ["ALL"] + GKS:
            G = CS if gk == "ALL" else CS[CS.gk == gk]
            if G.empty:
                continue
            n = np.zeros((len(matches), nb)); k = np.zeros_like(n); e = np.zeros_like(n)
            for (m, b), g in G.groupby(["match_id", "bin"]):
                n[idx[m], b] = len(g); k[idx[m], b] = g.saved.sum(); e[idx[m], b] = g.p_exp.sum()
            d = k - e
            pick = rng.integers(0, len(matches), size=(boot, len(matches)))
            with np.errstate(invalid="ignore", divide="ignore"):
                bn_, bk_, be_ = n[pick].sum(1), k[pick].sum(1), e[pick].sum(1)
                bs = 100 * (bk_ - be_) / bn_
                bh = cohen_h(bk_ / bn_, be_ / bn_)
            for b in range(nb):
                nn = n[:, b].sum()
                if nn == 0:
                    continue
                lo, hi = np.nanpercentile(bs[:, b], [2.5, 97.5])
                hlo, hhi = np.nanpercentile(bh[:, b], [2.5, 97.5])
                okb = ~np.isnan(bs[:, b])
                p_up = float(np.mean(bs[okb, b] > SWC_PTS)) if okb.any() else np.nan     # chance the true difference is a worthwhile gain
                p_down = float(np.mean(bs[okb, b] < -SWC_PTS)) if okb.any() else np.nan  # ... or a worthwhile loss
                h = float(cohen_h(k[:, b].sum() / nn, e[:, b].sum() / nn))
                rows.append(dict(key="_".join([comp, *[str(v) for v in extra.values()], gk, str(b)]), comp=comp, **extra, gk=gk,
                                 bin=b, start=b * width, n=int(nn), saves=int(k[:, b].sum()), expected=round(e[:, b].sum(), 2),
                                 sv_pct=round(100 * k[:, b].sum() / nn, 1), exp_pct=round(100 * e[:, b].sum() / nn, 1),
                                 sax_per100=round(100 * d[:, b].sum() / nn, 1), lo95=round(lo, 1), hi95=round(hi, 1),
                                 p_joint=round(p_joint, 3), h=round(h, 3), h_lo=round(hlo, 3), h_hi=round(hhi, 3),
                                 w=round(w, 3), goals_pm=round(d[:, b].sum() / nn * SHOTS_PER_MATCH, 2),
                                 p_up=round(p_up, 3), p_down=round(p_down, 3)))
    return rows


def elapsed_table(S, width=5, boot=2000, seed=2):
    """Like time_table, but by minutes since the goalkeeper came on (see entry_time); for all stints, for
    goalkeepers who started the match and for those who came on."""
    OT = on_target(S)
    OT = OT[~OT.live & OT.gk.notna() & OT.p_exp.notna()].copy()
    OT = OT.join(entry_time(S)[["min_since_entry", "started"]])
    rng = np.random.default_rng(seed)
    rows = []
    for who, D in [("all", OT), ("start", OT[OT.started == 1]), ("sub", OT[OT.started == 0])]:
        rows += _band_rows(D, "min_since_entry", width, ["ALL", "ASOBAL", "CL"], {"who": who}, boot, rng)
    return pd.DataFrame(rows)


def ranking_table(S, min_shots=1):
    """Every goalkeeper of the league (and every team's goalkeepers together), ranked by saves above expected
    per 100 shots on target, in all matches and per competition.

    The raw figure (actual − expected saves per 100 shots) is shrunk toward zero (the league average) by
    empirical Bayes (normal–normal): each goalkeeper's sampling variance is Σ p(1−p) / n² from the expected
    probabilities, and the spread of true differences τ² is estimated by the method of moments across the
    goalkeepers of that competition. The shrunk value is the posterior mean, with a 95% interval, the chances
    that the true difference is a gain or a loss larger than the smallest worthwhile change (SWC_PTS), and the
    goals per match of SHOTS_PER_MATCH shots on target."""
    OT = on_target(S)
    OT = OT[~OT.live.astype(bool) & OT.p_exp.notna()].copy()
    OT["v"] = OT.p_exp * (1 - OT.p_exp)
    rows = []
    for comp in ["ALL", "ASOBAL", "CL"]:
        C_ = OT if comp == "ALL" else OT[OT.comp == comp]
        if C_.empty:
            continue
        for level, keys in [("gk", ["team", "gk"]), ("team", ["team"])]:
            g = C_.groupby(keys).agg(n=("saved", "size"), saves=("saved", "sum"), exp=("p_exp", "sum"), v=("v", "sum"),
                                     matches=("match_id", "nunique"), team_name=("team_name", "first")).reset_index()
            g = g[g.n >= min_shots]
            d = (g.saves - g.exp) / g.n            # raw difference (share)
            se2 = g.v / g.n ** 2                   # its sampling variance
            w = g.n / g.n.sum()
            tau2 = max(float(np.sum(w * d ** 2) - np.sum(w * se2)), 1e-6)   # spread of true differences
            B = tau2 / (tau2 + se2)
            post, psd = B * d, np.sqrt(1 / (1 / tau2 + 1 / se2))
            for i, r in g.iterrows():
                mu, sd = 100 * post[i], 100 * psd[i]
                rows.append(dict(key=f"{comp}_{level}_{r.team}_{r.get('gk', 'ALL')}", comp=comp, level=level, team=r.team,
                                 team_name=r.team_name, gk=r.get("gk", "ALL"), matches=int(r.matches), shots=int(r.n),
                                 saves=int(r.saves), sv_pct=round(100 * r.saves / r.n, 1), exp_pct=round(100 * r.exp / r.n, 1),
                                 sax_raw=round(100 * d[i], 2), raw_lo=round(100 * (d[i] - 1.96 * np.sqrt(se2[i])), 2),
                                 raw_hi=round(100 * (d[i] + 1.96 * np.sqrt(se2[i])), 2),
                                 sax_shrunk=round(mu, 2), lo95=round(mu - 1.96 * sd, 2), hi95=round(mu + 1.96 * sd, 2),
                                 goals_pm=round(mu / 100 * SHOTS_PER_MATCH, 2),
                                 p_up=round(float(1 - stats.norm.cdf((SWC_PTS - mu) / sd)), 3),
                                 p_down=round(float(stats.norm.cdf((-SWC_PTS - mu) / sd)), 3),
                                 tau=round(100 * np.sqrt(tau2), 2)))
    R = pd.DataFrame(rows)
    R["rank"] = R.groupby(["comp", "level"]).sax_shrunk.rank(ascending=False, method="min").astype(int)
    return R.sort_values(["comp", "level", "rank"])


def opponent_tier(S, shrink=100):
    """Attacking strength of the shooting team, for each shot, in three tiers per competition.

    A team's attack is rated by how much better than expected it scores on target: (goals − expected goals) per
    shot on target against every goalkeeper of the competition, pulled toward 0 by `shrink` shots. For a shot,
    the rating leaves out the shots against the defending team itself, so a team's own goalkeepers do not set
    the strength of their opponents. Tiers: the competition's teams split in thirds by their full rating
    (strong / middle / weak attack); a shot's leave-one-team-out rating is placed against those cut points.
    Returns (tier Series aligned with S, table of team ratings)."""
    OT = on_target(S)
    OT = OT[~OT.live.astype(bool) & OT.p_zone.notna()]   # zone expectation: the attack's shooters are part of its strength
    g = OT.assign(d=(1 - OT.saved) - (1 - OT.p_zone)).groupby(["comp", "opp", "team"]).d.agg(["sum", "count"])
    tot = g.groupby(level=[0, 1]).sum()
    rate = (tot["sum"] / (tot["count"] + shrink)).rename("rating").reset_index()
    cuts = {c: np.quantile(r.rating, [1 / 3, 2 / 3]) for c, r in rate.groupby("comp")}
    out = pd.Series(None, index=S.index, dtype=object)
    for i, c, a, t in zip(S.index, S.comp, S.opp, S.team):
        if (c, a) not in tot.index or c not in cuts:
            continue
        s_, n_ = tot.loc[(c, a)]
        if (c, a, t) in g.index:
            s_, n_ = s_ - g.loc[(c, a, t), "sum"], n_ - g.loc[(c, a, t), "count"]
        r = s_ / (n_ + shrink)
        out[i] = "strong" if r > cuts[c][1] else ("weak" if r < cuts[c][0] else "middle")
    rate["tier"] = [("strong" if r > cuts[c][1] else ("weak" if r < cuts[c][0] else "middle")) for c, r in zip(rate.comp, rate.rating)]
    return out, rate


def difficulty_table(S):
    """Each goalkeeper's (and each team's) shots on target: how hard they were (the expected save % from shot zone
    and competition, and the mix of zones) and saves above expected per 100 shots, which already allows for that
    difficulty, with a 95% interval from the binomial spread of the expected probabilities. Per competition
    (ALL / ASOBAL / CL) and per opponent attack tier (ALL / strong / middle / weak)."""
    OT = on_target(S)
    OT = OT[~OT.live.astype(bool) & OT.p_exp.notna()].copy()
    OT["v"] = OT.p_exp * (1 - OT.p_exp)
    rows = []
    for comp in ["ALL", "ASOBAL", "CL"]:
        C_ = OT if comp == "ALL" else OT[OT.comp == comp]
        for tier in ["ALL", "strong", "middle", "weak"]:
          for dband in ["ALL", "hard", "medium", "easy"]:
            T_ = C_ if tier == "ALL" else C_[C_.opp_tier == tier]
            T_ = T_ if dband == "ALL" else T_[T_.shot_diff == dband]
            for keys, gkcol in [(["team", "gk"], True), (["team"], False)]:
                for k, g in T_.groupby(keys):
                    team, gk = (k if gkcol else (k if isinstance(k, str) else k[0], "ALL"))
                    n = len(g); sv = g.saved.sum(); e = g.p_exp.sum(); se = np.sqrt(g.v.sum())
                    mix = g.zone_group.value_counts(normalize=True)
                    rows.append(dict(key=f"{comp}_{tier}_{dband}_{team}_{gk}", comp=comp, tier=tier, dband=dband, team=team, team_name=g.team_name.iloc[0],
                                     gk=gk, shots=n, saves=int(sv), sv_pct=round(100 * sv / n, 1), exp_pct=round(100 * e / n, 1),
                                     sax100=round(100 * (sv - e) / n, 2), lo95=round(100 * (sv - e - 1.96 * se) / n, 2),
                                     hi95=round(100 * (sv - e + 1.96 * se) / n, 2), goals_pm=round((sv - e) / n * SHOTS_PER_MATCH, 2),
                                     **{f"mix_{z}": round(100 * mix.get(z, 0), 1) for z in ["6m", "9m", "wing", "7m"]}))
    return pd.DataFrame(rows)


def difficulty_cuts(p_exp):
    """Cut points that split shots on target in thirds by expected save probability (hard / medium / easy)."""
    return tuple(float(x) for x in np.quantile(pd.Series(p_exp).dropna(), [1 / 3, 2 / 3]))


def shot_difficulty(p_exp, cuts):
    """hard (expected save probability up to the lower cut), easy (above the upper cut), else medium."""
    return pd.Series(np.select([p_exp <= cuts[0], p_exp > cuts[1]], ["hard", "easy"], "medium"), index=p_exp.index).where(p_exp.notna())


SHOOTER_SHRINK = 30   # shots: a shooter's finishing is pulled toward the average by this many shots


def shooter_finishing(S, exclude_team=True):
    """Each shot's shooter finishing: (goals − expected goals) per shot on target that the shooter took against
    goalkeepers of every team except the one defending this shot, pulled toward 0 by SHOOTER_SHRINK shots.
    Expected goals here are 1 − the zone-and-competition expectation (p_zone). Returns a Series aligned with S
    (0 where the shooter is unknown or has no other shots), and the per-shooter table by defending team left out."""
    OT = on_target(S)
    OT = OT[~OT.live.astype(bool) & OT.p_zone.notna()].assign(shooter=lambda d: d.shooter.fillna("?"))
    g = OT.assign(d=OT.p_zone - OT.saved).groupby(["comp", "opp", "shooter", "team"]).d.agg(["sum", "count"])
    tot = g.groupby(level=[0, 1, 2]).sum()
    out = pd.Series(0.0, index=S.index)
    for i, c, o, s_, t in zip(S.index, S.comp, S.opp, S.shooter.fillna("?"), S.team):
        if s_ == "?" or (c, o, s_) not in tot.index:
            continue
        a, n = tot.loc[(c, o, s_)]
        if exclude_team and (c, o, s_, t) in g.index:
            a, n = a - g.loc[(c, o, s_, t), "sum"], n - g.loc[(c, o, s_, t), "count"]
        out[i] = a / (n + SHOOTER_SHRINK)
    return out, g, tot


def shooter_adjust(S):
    """Expected save probability from shot zone and competition (S.p_zone) adjusted for who took the shot: the
    shooter's position (LW, LB, CB, RB, RW, PV, GK) and the shooter's own finishing (shooter_finishing). A logistic
    regression with the zone expectation as offset gives the size of each adjustment, fitted on finished shots
    with a known position; position effects are centred on the shot-weighted average, so a shot whose position is
    not recorded gets the average. Returns (adjusted probability Series aligned with S, coefficients dict)."""
    import statsmodels.api as sm_
    S = S.copy()
    S["sq"] = shooter_finishing(S)[0]
    OT = on_target(S)
    F = OT[~OT.live.astype(bool) & OT.p_zone.notna() & OT.shooter_pos.notna()].copy()
    F["lo"] = np.log(F.p_zone / (1 - F.p_zone))
    fit = smf.glm("saved ~ C(shooter_pos) + sq", F, family=sm_.families.Binomial(), offset=F["lo"]).fit()
    levels = sorted(F.shooter_pos.unique())
    eff = {lv: fit.params["Intercept"] + fit.params.get(f"C(shooter_pos)[T.{lv}]", 0.0) for lv in levels}
    share = F.shooter_pos.value_counts(normalize=True)
    mean_eff = sum(eff[lv] * share[lv] for lv in levels)
    b_sq = float(fit.params["sq"])
    pos_adj = S.shooter_pos.map(eff).fillna(mean_eff)
    lo = np.log(S.p_zone / (1 - S.p_zone))
    p = 1 / (1 + np.exp(-(lo + pos_adj + b_sq * S.sq)))
    coef = dict(pos={lv: round(float(eff[lv] - mean_eff), 4) for lv in levels}, pos_mean=round(float(mean_eff), 4),
                sq=round(b_sq, 4), shrink=SHOOTER_SHRINK, n_shots=int(len(F)))
    return p.where(S.p_zone.notna()), coef, S["sq"]
