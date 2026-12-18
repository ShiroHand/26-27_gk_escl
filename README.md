# 26-27_gk_escl：ASOBAL・EHFチャンピオンズリーグ 全チームのGKセーブ分析

公開ページ：https://shirohand.github.io/26-27_gk_escl/ （`?team=BAR` のようにチームを指定して開けます）

チームのGKの比較ページ：https://shirohand.github.io/26-27_gk_escl/compare.html （最大5チームを選び、各チームのGK全員を並べて表示。`?teams=BAR,TLV&comp=CL` のようにチームと大会を指定して開けます）

[バルサ版（ShiroHand/barca_GK）](https://github.com/ShiroHand/barca_GK) と同じ分析を、Liga ASOBAL と EHF チャンピオンズリーグの全チーム・全GKに広げたものです。

- 期待セーブ率の基準：**リーグ全体・大会別**（その大会の全チームの全GKの、同じシュート位置のセーブ率。その試合自身は除く）。0＝その大会の平均的なGK。
- ベイズ推定値（破線）の事前分布：大会別の全GK平均、強さ m は全GK×試合のばらつきから（経験ベイズ）。
- GKランキング：100本あたりの期待との差を、経験ベイズ（正規–正規）で本数の少なさを割り引いて順位づけ。
- ASOBAL の失点GKは、各試合の両チームについて公式ボックススコアに合う割り当て（GK交代が最少）から推定。

## 構成

| 場所 | 中身 |
|---|---|
| `src/handball_gk/config.py` | シーズン、取得先、チームの対応（`EHF_TO_KEY`：両大会に出るクラブ）、表示名、取得間隔（1.5秒） |
| `src/handball_gk/fetch.py` | 取得。ASOBAL は各節の結果ページ、CL は全クラブのページから試合を集める。取得済みの試合は二度と取らない |
| `src/handball_gk/parse.py` | プレー記録 → 両チーム分のシュート表（`team`＝守る側、`opp`＝打った側）、失点GKの推定 |
| `src/handball_gk/analyze.py` | 集計・検定・モデル・期待値・時間帯表・ランキング |
| `run_update.py` | 取得 → 解析 → `data/processed/` と `dashboard/data/` |
| `build_site.py` | 公開ページを `_site/` に組み立て |
| `dashboard/`, `site/` | ページ部品（バルサ版と共通の作り）。`site/dash-shim.js` が選択中のチームの行だけを各図に渡す |
| `site/compare.html`, `site/gk-compare.js`, `site/compare.css` | チームのGKの比較ページ（公開ページのみ）。「試合ごとのセーブの流れ」はメインページを `?team=X&embed=timeline-sec`（その節だけを表示し、localStorage を使わないモード）で埋め込み、チームごとに縦に並べる。他の図は同じ CSV からチーム合計とGK全員を並べる |

チームのキー：ASOBAL のクラブは略称（BAR、LOG など）、CL のみのクラブは EHF のクラブID。

## 更新

GitHub Actions（`update.yml`）が月・木 06:17 UTC に実行し、手動でも実行できます。手元では：

```
pip install -r requirements.txt
python run_update.py            # 新しい試合を取得して作り直す
python run_update.py --no-fetch # 保存済みのファイルだけで作り直す
python build_site.py            # _site/ に公開ページ
```

照合結果は `data/processed/validation_vs_official.csv`（GK×試合ごとに公式記録と比較）。
