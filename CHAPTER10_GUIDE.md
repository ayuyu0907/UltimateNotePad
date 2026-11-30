# UltimateNotePad — Chapter 10 Complete v1

第10章（10-1〜10-6）統合適用パッケージ。GitHub `ayuyu0907/UltimateNotePad` の 2026-11-27 確認版（お気に入り実装済み、003マイグレーション追加済み）を対象とします。前回配布した Tags v1 をそのまま適用済みの場合も対応します。タグZIPを別途適用する必要はありません。

## 適用

Flaskを停止し、既存のブラウザ入力を保存してください。CodespacesのプロジェクトルートにこのZIPをアップロードし、仮想環境を有効化して実行します。

```bash
cd /workspaces/UltimateNotePad
source .venv/bin/activate
package_dir=$(mktemp -d)
unzip UltimateNotePad-Chapter10-Complete-v1.zip -d "$package_dir"
python3 "$package_dir/install_chapter10.py" --repo .
```

通常はこれだけで、ソース照合・一時DBでの事前マイグレーション・Flask回帰テスト・既存ソースとDBのバックアップ・実マイグレーション・ソース更新を実行します。確認だけしたい場合は `--dry-run` を追加してください。実Flaskのテストに失敗した場合は変更前に停止します。`--skip-flask-tests` は開発環境の都合でどうしても必要な場合のみ（通常使用しないでください）。GitHub照合後のローカル変更は無断で上書きしません。

```bash
python3 app.py
```

ポート3000、127.0.0.1。開発用・非公開ポートを維持してください。

## 変更内容

- タグ：作成・編集・色設定・削除、メモへの複数付与、複合絞り込み。
- フォルダー：フラット構成、1メモ最大1フォルダー、名前変更・削除・移動、未分類。削除でメモ本体は消えません。
- アーカイブ：通常一覧から分離、解除可能。編集可能。
- ゴミ箱：従来の削除を論理削除に変更。復元・完全削除・全消去、手動削除まで保持。全消去は検索やフォルダー条件に関係なくゴミ箱全体が対象。ゴミ箱内の本文・タグ・ピン等は編集不可。
- テンプレート：名前・タイトル・本文の登録、編集、削除、編集中のメモからのコピー、新規メモとして使用。既存メモは上書きしません。
- 日英表示、テーマ、短いモーション、操作直列化、未保存エディターを維持する一覧更新。アーカイブ・復元・テンプレート適用等の画面遷移操作は保存済み状態を要求。

### ファイル

`app.py`, `templates/index.html`, `static/css/app.css`, `static/js/app.js`, `README.md`, `tests/test_pin.py`, `tests/test_favorite.py`, `tests/test_tags.py`, `tests/test_chapter10.py`, `migrations/004_complete_chapter10.py`, `chapter10-install.json`。既存テストの初期DBスキーマのみ拡張し、既存の検証は維持します（タグテストでは削除仕様変更に合わせ、ゴミ箱から完全削除する段階を追加）。`autosave.js` と既存マイグレーション001〜003は変更しません。実行時のCSS1本、JS2本を維持します。マニフェストは二重適用の検出用です。

## 確認

```bash
python3 -m tests.test_routes
python3 -m tests.test_pin
python3 -m unittest tests.test_favorite tests.test_tags tests.test_chapter10 -v
```

これらは通常、インストーラーの事前テストでも自動実行します。既存の古いパッケージ用テストは全体の自動検出で実行しないでください。

ブラウザでタグ、フォルダー作成と移動、アーカイブと解除、ゴミ箱移動と復元、テンプレートからの新規作成、既存のピンとお気に入り、テーマ切り替えを確認してください。実際のFlask・完全な現行CSS・ブラウザ通信の統合確認はユーザー環境で行ってください。

## バックアップと復旧

`.refactor-backups/before-chapter10-<日時>/` に `source.zip`（変更前の対象ファイル）、`added-files.json`（追加ファイル一覧）、既存DBがある場合は SQLite backup API で作った `notes.db` が保存されます。アプリを停止したまま、適用前に戻す必要がある場合のみ、適用後のDBを別途バックアップしてから、以下を行います。

- `source.zip` をプロジェクトルートに展開して対象の既存ファイルを復元する。
- `added-files.json` に記載されている追加ファイルを削除する（ファイルに後から変更を加えた場合は先に別途保存）。
- DBも戻す場合、現行のDBと `notes.db-wal` / `notes.db-shm` / `notes.db-journal` が存在すれば別フォルダーに退避し、バックアップの `notes.db` を `data/notes.db` にコピーする。適用後の編集内容は失われるため、必要な内容を先に保全すること。

適用中に異常終了した場合、ソースの書き換えは可能な範囲で元に戻します。追加型DBマイグレーションが残る場合があるため、バックアップを保持してください。

## 検証範囲

開発環境では実SQLite＋Jinja2＋模擬Flaskルートでタグ13件、第10章後半13件が成功。JavaScript構文、インストーラーの両経路・バックアップ・再適用拒否、オフラインChromiumでフォルダー作成／移動、入力保持、テンプレート作成／コピー、未保存時の操作停止を確認。GitHubにあるCSS全体は適用時に照合して既存のまま使用します。ローカル検証用CSSは一部の代替スタイル、Flask本体はこの作業環境に未導入、実ブラウザのHTTPナビゲーションは環境制約で未検証です。実Flaskでの自動テストをユーザー環境で適用前に実行します。

次の学習範囲：第11章・便利ツール。
