"""Download play-by-play and box scores of every match of both competitions.

Finished matches are cached in data/raw and not fetched again. A match in progress is saved too,
listed in data/raw/<source>/_live.json, and fetched again on every run until it has finished.
Every request is followed by a pause of POLITE_DELAY seconds.
"""
import html as htmlmod
import json
import re
import time

import requests

from . import config as C


def _live(out):
    f = out / "_live.json"
    return set(json.loads(f.read_text())) if f.exists() else set()


def _save_live(out, ids):
    (out / "_live.json").write_text(json.dumps(sorted(ids)))


def live_ids():
    """Ids of matches saved while still in progress (both sources)."""
    return _live(C.RAW / "ehf") | _live(C.RAW / "asobal")


def _get(url, **kw):
    """GET with the polite pause after every request (also after a failed one)."""
    try:
        r = requests.get(url, headers=C.HEADERS, timeout=60, **kw)
    finally:
        time.sleep(C.POLITE_DELAY)
    r.raise_for_status()
    return r


# ---------------------------------------------------------------- EHF CL
def ehf_clubs():
    """(club id, url slug) of every club of the season, from the clubs page."""
    page = _get(C.EHF_CLUBS.format(season=C.SEASON)).text
    found = re.findall(rf"/men/{C.SEASON}/clubs/details/([A-Za-z0-9_-]{{22}})/([^\"/]+)/", page)
    return sorted({cid: slug for cid, slug in found}.items())


def ehf_match_ids(log=print):
    """Every match id of the season, gathered from all club pages (each match appears on two)."""
    ids = set()
    for cid, slug in ehf_clubs():
        url = C.EHF_CLUB.format(season=C.SEASON, cid=cid, slug=htmlmod.unescape(slug))
        try:
            page = _get(url).text
        except requests.HTTPError as e:
            log(f"EHF club {slug}: {e}")
            continue
        ids |= set(re.findall(rf"/men/{C.SEASON}/matches/details/(\d{{15}})/", page))
    return sorted(ids)


def _ehf_actions(d):
    ev = d.get("events")
    if isinstance(ev, list):
        ev = ev[0] if ev else None
    acts = ((ev or {}).get("actions") or {})
    return acts.get("action", []) if isinstance(acts, dict) else []


def fetch_ehf(force=False, log=print):
    out = C.RAW / "ehf"
    out.mkdir(parents=True, exist_ok=True)
    new, live = [], _live(out)
    for mid in ehf_match_ids(log):
        f = out / f"{mid}.json"
        if f.exists() and mid not in live and not force:
            continue
        try:
            r = requests.post(C.EHF_TICKER, data={"matchID": mid, "shortKeys": "false"},
                              headers={**C.HEADERS, "X-Requested-With": "XMLHttpRequest",
                                       "Referer": f"https://ticker.ehfcl.com/{mid}"}, timeout=60)
        finally:
            time.sleep(C.POLITE_DELAY)
        r.raise_for_status()
        try:
            d = r.json()
        except ValueError:
            log(f"EHF {mid}: no play-by-play yet, skipped")
            continue
        acts = _ehf_actions(d)
        finished = any(a.get("action") == "ENDP" and a.get("period") in ("H2", "E2", "PS") for a in acts)
        started = any(a.get("action") == "SHOT" for a in acts)
        if not finished and not started:
            continue
        det = _get(C.EHF_DETAILS.format(mid=mid)).json()
        d["_details"] = det.get("matchDetails", {}).get("details")
        f.write_text(json.dumps(d, ensure_ascii=False))
        new.append(mid)
        if finished:
            live.discard(mid)
            log(f"EHF {mid}: saved")
        else:
            live.add(mid)
            log(f"EHF {mid}: in progress, saved as live")
    _save_live(out, live)
    return new


# ---------------------------------------------------------------- ASOBAL
def _asobal_vars(html):
    keys = ["par", "sloc", "svis", "eloc", "evis", "com", "jor"]
    v = {}
    for k in keys:
        m = re.search(rf'var {k} = "([^"]*)"', html)
        v[k] = m.group(1) if m else None
    return v


def asobal_match_ids(log=print):
    """{match id: finished?} for every match that has a statistics page, read from the results pages.
    A round without any statistics links means the season has not got that far; scanning stops
    after two such rounds in a row."""
    ids, empty = {}, 0
    for j in range(1, C.ASOBAL_ROUNDS + 1):
        try:
            page = _get(C.ASOBAL_RESULTS.format(j=j)).content.decode("latin-1")
        except requests.HTTPError:
            continue
        found = 0
        for block in page.split("<li")[1:]:
            m = re.search(r"estadisticas/(354\d{5})/", block)
            if m:
                ids[m.group(1)] = "Partido finalizado" in block
                found += 1
        empty = 0 if found else empty + 1
        if empty >= 2:
            break
    return ids


def fetch_asobal(force=False, log=print):
    out = C.RAW / "asobal"
    out.mkdir(parents=True, exist_ok=True)
    new, live = [], _live(out)
    for pid, done in asobal_match_ids(log).items():
        if (out / f"{pid}_acc.html").exists() and pid not in live and not force:
            continue
        page = _get(C.ASOBAL_MATCH.format(pid=pid)).content
        v = _asobal_vars(page.decode("latin-1"))
        if v["par"] is None:
            continue
        # The page says "Partido finalizado" once the match is over; before that the play-by-play and stats are partial.
        finished = b"Partido finalizado" in page
        q = f"?par={v['par']}&idi=esp&sloc={v['sloc']}&svis={v['svis']}&com={v['com']}&jor={v['jor']}"
        acc = _get("https://asobal.es/estacciones/" + q).content
        res = _get("https://asobal.es/estestadisticasresumen/" + q).content
        if b"Paradas" not in res or b"<h5" not in acc:
            log(f"ASOBAL {pid} (J{v['jor']}): not started yet, skipped")
            continue
        (out / f"{pid}_page.html").write_bytes(page)
        (out / f"{pid}_acc.html").write_bytes(acc)
        (out / f"{pid}_res.html").write_bytes(res)
        new.append(pid)
        if finished:
            live.discard(pid)
            log(f"ASOBAL {pid} (J{v['jor']}): saved")
        else:
            live.add(pid)
            log(f"ASOBAL {pid} (J{v['jor']}): in progress, saved as live")
    _save_live(out, live)
    return new
