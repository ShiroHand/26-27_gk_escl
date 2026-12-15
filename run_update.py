"""Update everything: download new matches, rebuild the shot table, recompute the analysis for every team.

    python run_update.py            # fetch new matches (a match in progress too), then rebuild
    python run_update.py --no-fetch # rebuild from the cached files only
    python run_update.py --refetch  # download every match again
"""
import argparse
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))

from handball_gk import analyze, config as C, fetch, parse  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-fetch", action="store_true")
    ap.add_argument("--refetch", action="store_true")
    ap.add_argument("--season", default=C.SEASON)
    a = ap.parse_args()
    C.set_season(a.season)

    if not a.no_fetch:
        new = fetch.fetch_asobal(force=a.refetch) + fetch.fetch_ehf(force=a.refetch)
        print(f"new matches downloaded: {len(new)}")

    S, M = parse.build()
    # A team-match whose official box score has no goalkeeper figures was not logged in full (EHF left out
    # the saves and misses of one 2025-26 match); it cannot be checked or used for goalkeeping, so leave it out.
    bad = M[M.official.apply(lambda o: not isinstance(o, dict) or not o)]
    for _, r in bad.iterrows():
        print(f"left out {r.comp} {r.match_id} {r.date} {r.team_name}: no goalkeeper figures in the official box score")
    badk = set(zip(bad.match_id, bad.team))
    keep = lambda D: D[[k not in badk for k in zip(D.match_id, D.team)]].copy()
    S, M = keep(S), keep(M)
    # A match still in progress shows in the per-match views; season tables, conditions and the model
    # use finished matches only.
    SF, MF = S[~S.live].copy(), M[~M.live].copy()
    C.PROCESSED.mkdir(parents=True, exist_ok=True)
    C.DASH_DATA.mkdir(parents=True, exist_ok=True)

    V = analyze.validate(SF, MF)
    V.to_csv(C.PROCESSED / "validation_vs_official.csv", index=False)
    S.to_csv(C.PROCESSED / "shots.csv", index=False)
    M.drop(columns=["official"]).to_csv(C.PROCESSED / "matches.csv", index=False)

    # expected saves and the beta prior: every goalkeeper of the league, per competition
    S["p_zone"] = analyze.expected_save(S)
    # adjust for who took the shot: shooter's position and own finishing against other teams
    S["p_exp"], shooter_coef, S["shooter_fin"] = analyze.shooter_adjust(S)
    print("shooter adjustment:", shooter_coef)
    # for the Barça dashboard: each shooter's finishing with the shots against Barça left out, and the coefficients
    _, sg, stot = analyze.shooter_finishing(S)
    bar = sg.xs("BAR", level="team") if "BAR" in sg.index.get_level_values("team") else None
    sv = stot.copy()
    if bar is not None:
        sv = sv.sub(bar.reindex(sv.index).fillna(0))
    sv = sv.reset_index()
    sv["opp_name"] = sv.opp.map(parse.TEAM_NAMES)
    sv["fin"] = (sv["sum"] / (sv["count"] + analyze.SHOOTER_SHRINK)).round(5)
    sv[["comp", "opp", "opp_name", "shooter", "count", "fin"]].to_csv(C.DASH_DATA / "shooter_vs_BAR.csv", index=False)
    (C.DASH_DATA / "shooter_coef.json").write_text(json.dumps(shooter_coef, indent=2))
    # the shooting team's attacking strength (three tiers per competition, leaving out the defending team)
    S["opp_tier"], opp_rating = analyze.opponent_tier(S)
    # shot difficulty: thirds of the league's shots on target by expected save probability
    fin = analyze.on_target(S)
    cuts = analyze.difficulty_cuts(fin.loc[~fin.live, "p_exp"])
    S["shot_diff"] = analyze.shot_difficulty(S.p_exp, cuts)
    print("shot difficulty cut points (expected save %):", [round(100 * c, 1) for c in cuts])
    SF = S[~S.live].copy()
    pr = analyze.prior_table(SF, MF)
    rk = analyze.ranking_table(S)

    out = {k: [] for k in ["gk_match", "gk_season", "conditions", "model", "time_sax", "elapsed_sax"]}
    teams = []
    for team, ST in S.groupby("team"):
        STF, MT = ST[~ST.live], M[M.team == team]
        analyze.GKS = list(analyze.on_target(STF).gk.value_counts().index)
        if not analyze.GKS:
            continue
        tabs = {"gk_match": analyze.match_table(ST, MT), "gk_season": analyze.season_table(STF),
                "conditions": analyze.condition_table(STF), "time_sax": analyze.time_table(ST),
                "elapsed_sax": analyze.elapsed_table(ST)}
        try:
            mo, meta = analyze.model_table(STF)
            mo["n_shots"], mo["n_matches"] = meta["n_shots"], meta["n_matches"]
            tabs["model"] = mo
        except Exception as e:
            print(f"model for {team}: {e}")
            meta = None
        for k, df in tabs.items():
            df.insert(0, "team", team)
            out[k].append(df)
        teams.append(dict(team=team, name=parse.TEAM_NAMES.get(team, team),
                          comps="+".join(sorted(MT.comp.unique())),
                          matches=int(MT[~MT.live].match_id.nunique()), shots=int(analyze.on_target(STF).shape[0]),
                          gks=len(analyze.GKS), model=bool(meta)))
        print(f"{team} {parse.TEAM_NAMES.get(team)}: {analyze.GKS}")
    TM = pd.DataFrame(teams).sort_values(["comps", "name"])
    tables = {k: pd.concat(v, ignore_index=True) for k, v in out.items()}
    tables.update(prior=pr, ranking=rk, teams=TM, difficulty=analyze.difficulty_table(S), opp_rating=opp_rating)
    for name, df in tables.items():
        df.to_csv(C.PROCESSED / f"{name}.csv", index=False)
        df.to_csv(C.DASH_DATA / f"{name}.csv", index=False)

    # compact shot file for the dashboard's timeline
    cols = ["team", "match_id", "comp", "date", "opponent", "venue", "minute", "own_score", "opp_before", "numbers",
            "shooter", "shooter_pos", "zone", "zone_group", "opp_tier", "shot_diff", "result", "on_target", "saved", "gk", "gk_src", "live"]
    sh = S[cols].copy()
    sh["on_target"] = sh.on_target.astype(int)
    sh["live"] = sh.live.astype(int)
    sh["p_exp"] = S.loc[sh.index, "p_exp"].round(4)
    sh["p_zone"] = S.loc[sh.index, "p_zone"].round(4)
    sh["minute"] = sh.minute.round(2)
    sh.to_csv(C.DASH_DATA / "shots.csv", index=False)

    summary = dict(
        matches={c: int(MF[MF.comp == c].match_id.nunique()) for c in ["ASOBAL", "CL"]},
        teams=len(TM),
        last_match=str(MF.date.max()),
        left_out=bad[["match_id", "comp", "date", "team_name"]].astype(str).to_dict("records"),
        live_matches=M.loc[M.live, ["match_id", "comp", "date", "team_name"]].astype(str).drop_duplicates("match_id").to_dict("records"),
        on_target_shots=int(SF.on_target.sum()),
        attribution_failed=M.loc[M.get("attribution", pd.Series(dtype=str)).astype(str).str.startswith("no "),
                                 ["match_id", "team_name"]].astype(str).to_dict("records"),
        validation_mismatches=V.loc[~V.ok].to_dict("records"),
    )
    (C.DASH_DATA / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2))
    print(json.dumps({k: v for k, v in summary.items() if k != "validation_mismatches"}, ensure_ascii=False, indent=2))
    print("validation mismatches:", len(summary["validation_mismatches"]))


if __name__ == "__main__":
    main()
