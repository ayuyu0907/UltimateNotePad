# UltimateNotePad

![UltimateNotePad ブランドバナー](static/images/banner.webp)

**Your space to think. — 書く・まとめる・管理する。**

Python / Flask / SQLite で開発する、メモと日常の便利ツールを統合した学習用 Web アプリケーションです。第10章のメモ管理、第11章の便利ツール、第12章の認証・ユーザー別データ管理を実装しています。

> バナーはサービスの将来像を含むブランド素材です。ファイル添付、チーム共有、クラウド同期、Android アプリは現時点では未実装です。

![Python](https://img.shields.io/badge/Python-3.x-3776AB?logo=python&logoColor=white) ![Flask](https://img.shields.io/badge/Flask-3.1.3-000000?logo=flask&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-Database-003B57?logo=sqlite&logoColor=white)

## 機能

### メモ管理（第10章）

- 作成・編集・検索（タイトル/本文）・ピン留め・お気に入り・3種類のソート。
- 複数タグの登録、色と名前の変更、解除、管理。単一階層のフォルダー、未分類、移動、複合フィルター。
- メモをアーカイブ・ゴミ箱に移動、復元。ゴミ箱移動後 **30日** で期限切れとし、関連タグのみ CASCADE で整理。個別完全削除・一括完全削除は確認後実行。
- メモテンプレートの作成・編集・削除・新規メモとして利用（既存メモを上書きしない）。
- 一覧の表示番号はフィルター・並べ替え・ページに合わせて再計算し、常に連番。DBの `id` は恒久的な識別子なので再採番しない。新規IDは採番用の高水位テーブルを使い、完全削除したIDを再利用しない（移行以前に削除されたIDは復元できないため対象外）。

### UIと保存

- デスクトップは機能レール、メモ一覧、編集エリアの3領域。タグ・フォルダー・テンプレートの詳細管理は折りたたみとダイアログに集約。スマートフォンは下部ナビゲーションと一覧/編集切替。
- 初回は15件の本文とメタデータを SSR で読み込み、同じ15件内の選択は通信・ページリロードなし。選択ID・絞り込み・ページ・画面はブラウザの実行中のメモリで管理し、URLを変更しない。ページ変更・絞り込み・メタデータ変更は `/api/workspace` から該当ページだけ取得。旧ブックマークのクエリは初回のみ読み取り、アドレスバーから除去する。再読み込み・再ログイン時はホームに戻る。
- 入力停止約1秒後の自動保存（OFF可）、手動保存、直列保存・一時的エラー最大3回試行、オンライン復帰時の再試行。保存失敗時は画面遷移を中断し、編集内容を維持。別画面で更新された場合はリビジョンによる競合検出。自動保存OFF時の移動は保存の確認。未保存時のページ離脱警告。
- ライト/ダーク/システム、日英UI、コンパクト表示、設定JSONの入出力・初期化。既存 `unp.preferences.v1` を継続使用。
- ネイティブダイアログ、フォーカス表示、`/` で検索、短い入場モーション・状態変化、`prefers-reduced-motion` 対応。ブランド素材はローカルWebP、外部CDN不要。
- 旧UIはソースのみ保持し、通常アクセスは新UIにリダイレクトします（CSRF保護のため）。

### 便利ツール（第11章）

| 機能 | 実装 |
| --- | --- |
| 電卓 | 四則演算、符号変更、百分率、桁削除、キーボード操作、Decimal による小数計算、SQLite履歴（最新100件） |
| ToDo | 作成・編集・削除・完了切替・期限・説明・状態フィルター |
| カレンダー | 月表示・日選択・予定のCRUD、時刻、タスク期限の表示 |
| タイマー | 時分秒設定、開始・一時停止・リセット、終了表示 |
| ストップウォッチ | 開始・一時停止・リセット |
| 単位変換 | 長さ・質量・体積・時間・温度・データ容量。Decimal演算 |
| 統合 | ナビゲーション、テーマ・日英UI、設定、レスポンシブデザイン |

電卓は式を実行する `eval` を使用せず、許可演算子だけを扱います。タイマーとストップウォッチはブラウザのlocalStorageに保存し、時刻差から経過を計算します。タブを閉じている間の音声やOS通知、端末間同期はありません。

## セットアップ

Codespaces / Linux（プロジェクトルートで実行）:

```bash
git clone https://github.com/ayuyu0907/UltimateNotePad.git
cd UltimateNotePad
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
mkdir -p data
python3 database.py
python3 migrations/001_add_is_pinned.py
python3 migrations/002_add_is_favorite.py
python3 migrations/003_add_tags.py
python3 migrations/004_complete_chapter10.py
python3 migrations/005_chapter11.py
python3 -m unp.account_cli create-owner YOUR_USERNAME # 初回のみ（既存メモを引き継ぐ）
python3 app.py
```

既存リポジトリ・DBの場合は clone/venv 作成/初期化を繰り返す必要はありません。更新前にアプリを停止し、SQLiteのオンラインバックアップAPIでDBをバックアップしてからマイグレーションを実行してください。適用ZIPのインストーラーはこれを自動化します。005は再実行可能で、既存メモとIDを変更しません。Workspace 12の適用ではメモDBのスキーマ変更はありません。

開発サーバーは `http://127.0.0.1:3000`。Codespacesではポート3000の転送先を開き、ポートは非公開にしてください。Windowsでは `py -m venv .venv`、`\.venv\Scripts\Activate.ps1`、`python` を使用できます。

## プロジェクト構造

```text
UltimateNotePad/
├── app.py                         # 起動・互換インポート・期限掃除CLI
├── database.py                    # 初期DB作成
├── unp/
│   ├── core.py                    # Flask共通設定
│   ├── db.py                      # 接続・固定ID・リビジョン・期限掃除
│   ├── query.py                   # フィルター・15件ページング
│   ├── notes.py                   # メモCRUD・ピン・お気に入り
│   ├── tags.py                    # タグと多対多の関係
│   ├── organize.py                # フォルダー・ライフサイクル・テンプレート
│   ├── workspace.py               # SSR/一覧JSON
│   ├── tools.py                   # 第11章のAPI・計算ロジック
│   ├── accounts.py                # ユーザーDB・パスワード・セッション
│   ├── auth.py                    # 認証・CSRF・データ出力
│   └── account_cli.py             # 管理者用CLI
├── migrations/                    # 001〜005
├── templates/
│   ├── workspace.html             # 新UIの構造と初期SSR
│   ├── login.html                 # ログイン
│   └── index.html                 # 旧画面（非公開）
├── static/
│   ├── workspace/
│   │   ├── design.css              # デザイントークンとレスポンシブ
│   │   ├── main.js                 # ナビゲーション
│   │   ├── shared.js               # API・DOM・設定・i18n・ダイアログ
│   │   ├── notes.js                # メモキャッシュと保存
│   │   ├── home.js                 # ホーム・クイックアクセス
│   │   ├── tools.js                # 便利ツールUI
│   │   ├── utilities.js            # ブラウザ内ツール
│   │   ├── discord-markdown.js     # Discord専用プレビュー
│   │   └── discord-ansi.js         # ANSI SGR・色生成・コントラスト計算
│   ├── images/                     # 添付ブランド素材のWeb用変換
│   ├── css/app.css                 # 旧UI
│   └── js/{app,autosave}.js          # 旧UI
├── data/notes.db                  # Git管理外
├── tests/                         # 学習済み・新規の隔離テスト
├── learning/                      # 既存学習コード
└── README.md
```

新しいツールは独立したPythonモジュールへ分離し、`app.py` で登録するか `unp/tools.py` から読み込む。新しい画面は `static/workspace/tools.js` または独立ESモジュールで実装し、`main.js` のナビゲーションに追加する。共通の `shared.js` を再利用してAPI通信、設定、翻訳を重複させない。

## データベース

`data/notes.db`。全接続で `PRAGMA foreign_keys=ON` を有効化。既存スキーマと学習用テスト互換性を維持するためDBのパスはプロジェクトルート相対。

| テーブル | 主な列・制約 |
| --- | --- |
| `notes` | `id` PK, `title`, `content`, `created_at`, `updated_at`, `is_pinned`, `is_favorite`, `folder_id` FK (SET NULL), `is_archived`, `deleted_at` |
| `tags` | `id` PK, `name` UNIQUE（大文字小文字を区別）, `color`, `created_at` |
| `note_tags` | `note_id`, `tag_id` 複合PK・FK（両方CASCADE） |
| `folders` | `id` PK, `name` UNIQUE, `created_at` |
| `note_templates` | `id` PK, `name` UNIQUE, `title`, `content`, `created_at`, `updated_at` |
| `note_id_sequence` | `singleton=1` PK, `last_id`（高水位） |
| `calculator_history` | `id` AUTOINCREMENT, `expression`, `result`, `created_at` |
| `tasks` | `id` AUTOINCREMENT, `title`, `description`, `due_date`, `completed`, `created_at`, `updated_at` |
| `calendar_events` | `id` AUTOINCREMENT, `title`, `event_date`, `event_time`, `description`, `created_at`, `updated_at` |

ピン・お気に入り・タグ・フォルダー変更は本文の `updated_at` を変更しません。ゴミ箱は `deleted_at IS NOT NULL`、通常は `deleted_at IS NULL AND is_archived=0`。復元はアーカイブ・タグ・フォルダー・お気に入り・ピンを維持します。期限掃除はリクエスト時、開発サーバーの毎時ワーカー、およびCLIで実行できます。サーバー停止中は削除されず、次回起動/アクセス時に処理します。

```bash
flask --app app cleanup-trash
```

既存の削除日時はサーバーローカル時刻のため同じ基準で30日を計算します。タイムゾーン統一は将来課題です。期限切れ削除後は通常UIで復元できません。適用前のバックアップは別管理です。

## Flaskルート

| Method | Path | 内容 |
| --- | --- | --- |
| GET | `/`, `/classic` | ワークスペース（旧URLは新UIへリダイレクト） |
| GET | `/api/home` | 認証済みユーザーの最近のメモ・未完了タスク・当日の予定（本文なし、各最大5件） |
| GET | `/api/workspace` | 15件の本文・タグ・フォルダー・選択ID・ページ情報 |
| POST | `/notes/create`, `/notes/<id>/update`, `/notes/<id>/delete` | 作成、保存、ゴミ箱へ |
| POST | `/notes/<id>/pin`, `/notes/<id>/favorite` | ピン状態設定（新UI）または反転（旧互換） / お気に入り設定 |
| GET | `/api/tags`, `/api/chapter10` | 旧UI用メタデータ |
| POST | `/tags/create`, `/tags/<id>/update`, `/tags/<id>/delete` | タグ管理 |
| POST | `/notes/<id>/tags/<tag_id>` | `assigned=0/1` |
| POST | `/folders/create`, `/folders/<id>/update`, `/folders/<id>/delete` | フォルダー管理 |
| POST | `/notes/<id>/folder`, `/notes/<id>/archive` | `folder_id`, `is_archived=0/1` |
| POST | `/notes/<id>/restore`, `/notes/<id>/purge`, `/trash/empty` | 復元・完全削除（`confirm=1`） |
| POST | `/templates/create`, `/templates/<id>/update`, `/templates/<id>/delete`, `/templates/<id>/use` | テンプレート |
| POST | `/api/calculator` | `left`, `operator`, `right` |
| GET/POST | `/api/calculator/history`, `/api/calculator/history/clear` | 履歴一覧 / 削除 |
| GET | `/api/tasks` | タスク一覧 |
| POST | `/api/tasks/create`, `/api/tasks/<id>/update`, `/api/tasks/<id>/complete`, `/api/tasks/<id>/delete` | タスク管理 |
| GET | `/api/calendar?month=YYYY-MM` | 月の予定とタスク期限 |
| POST | `/api/calendar/create`, `/api/calendar/<id>/update`, `/api/calendar/<id>/delete` | 予定管理 |
| GET/POST | `/api/units`, `/api/convert` | 単位一覧 / `value,category,source,target` |

一覧パラメーターは `q`, `sort=new/old/title`, `favorite=0/1`, `tag=0/ID`, `folder=0/-1/ID`, `view=active/archive/trash`, `page=1..`, `id`。不正なフィルターは既定値に戻します。メモの旧HTML POSTは302、XHRはJSON（作成201、更新200）。更新時の `if_revision` は任意（新UIは送信）。不正値400、対象なし404、重複または編集競合409。サーバーで許可値を検証しSQLはバインド変数を使用。

## テスト

個別モジュールを順番に実行（`pytest` 一括探索は旧学習テストが実DBを参照する可能性があるため禁止）。

```bash
python3 -m tests.run_workspace_regressions
python3 -m unittest tests.test_accounts -v
```

新しいテストは一時DBを作成。ページ境界・採番・30日境界・競合・再試行・計算・タスク・予定・変換・HTMLエスケープを検証します。旧 `test_routes.py` は GET テストですが、現在はリクエスト時に期限掃除を実行するため、インストーラーの一時DBなど隔離環境でのみ実行してください。旧 `test_installer.py`・`test_settings_core.js` は旧パッケージ依存です。

## 開発方針・既知の制約

- 認証・セッション・CSRF保護・ユーザー別DBを実装。開発用Flaskサーバーはdebug無効で127.0.0.1:3000にバインド。HTTPS・プロキシ・運用監査・バックアップを整備するまでは一般公開しないこと。
- Python・Flask・SQLiteを基盤とし、HTML/CSS/Vanilla JSを機能ごとに整理。外部JS CDNは使用しない。
- GoogleChrome [modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance) のアクセシビリティ、モーション、ナビゲーション、キャッシュに関するガイドを参考にした。正式なアクセシビリティ適合認証ではない。
- 表示番号は一覧内の順位でありメモ識別子ではない。新しい順は保存後の次回一覧取得で再ソートされる（編集中の移動を防ぐため）。
- キャッシュは選択中の15件だけ。他画面での変更は次回取得または競合検出で反映。ブラウザ全閉鎖時のOS通知・バックグラウンド実行は保証しない。
- タイマー状態はアカウント別のブラウザ内保存、設定はブラウザ単位。ファイル添付、共有、端末同期、リッチテキスト、APKは今後の課題。
- DB、バックアップ、`.env`、仮想環境、ZIPはGit管理対象外。追跡済みのファイルは `git rm --cached` 等で個別に追跡解除する。

## ロードマップ

- [x] 第9章 基本メモ・自動保存・検索
- [x] 第10章 ピン留め・お気に入り・タグ・フォルダー・アーカイブ・ゴミ箱・テンプレート
- [x] 第11章 電卓・ToDo・カレンダー・タイマー・ストップウォッチ・単位変換・ナビゲーション
- [x] 第12章 認証・ユーザー別データ管理・追加ユーティリティ（開発版）
- [ ] 共通API・端末間同期・Android・ファイル添付・共有

## 更新履歴

- 2026-11-26: お気に入り・ピンとの統合・設定。
- 2026-11-27: タグ・フォルダー・アーカイブ・ゴミ箱・テンプレート、004マイグレーション。
- 2026-11-30: 第10章修復版、誤展開ファイルの退避。第11章統合・UI刷新・15件キャッシュ・30日期限・安定ID・モジュール化・ブランド画像・005マイグレーション。

[GitHub — ayuyu0907/UltimateNotePad](https://github.com/ayuyu0907/UltimateNotePad)


## Workspace 12 — ワイド編集・認証・開発ユーティリティ

- 編集用紙の最大幅制限を撤廃し、PC版サイドバーを220〜264pxに縮小（ホーム更新以降、用紙内部の入力欄は最大850pxで中央配置）。ピン/お気に入りは白い塗りつぶし＋青い背景でON、アウトラインでOFF。クリック直後に楽観的に表示更新し、一覧のページを保ったままサーバーで照合。本文DOMを差し替えないためカーソルと未保存内容を保持。
- ツール追加（ブラウザ内のみ）：Unix秒/ミリ秒 ↔ JST、Discordタイムスタンプ9形式・Snowflake作成日時、Markdown編集/プレビュー、Discord Markdown近似表示・ANSIカラー文字生成、RAM上だけの一時メモ、JSON整形/圧縮、Base64/URL変換、SHA-256/512、UUID、ランダムパスワード、文字数/テキスト加工、色・コントラスト、文字列検索/置換。既存の電卓・単位変換・タイマー・ストップウォッチ・タスク・カレンダーを維持。単位変換にビット系（Mib/Mibit、Gib/Gibit等）と時間を追加。MiBはメビバイト、Mibはメビビット。
- Markdownは見出し・リスト・引用・強調・コード・リンク・取り消し線等の安全な部分集合。Discordの下線・スポイラーに対応するが完全互換ではない。生HTML・外部画像は表示しない。JSONはJSの数値精度に従う。ローカルツール入力はサーバー送信・永続化しない。一時メモは再読込・ログアウトで消える。クリップボード・暗号APIにはHTTPS/localhostなどのセキュアコンテキストが必要。

### 初回認証設定（既存DBの所有者）

アプリを停止し、適用ZIPを実行してから以下を実行。既存の `data/notes.db` は移動・初期化せず、最初のアカウント専用DBとして使用します。パスワードは対話入力（12〜256文字）です。

```bash
python3 -m unp.account_cli create-owner YOUR_USERNAME
python3 app.py
```

ユーザー名は3〜40文字の半角英数字・`.`・`_`・`-`（先頭は英数字）。英字は小文字化。新規ユーザーは管理者がターミナルから作成します。公開登録画面はありません。

```bash
python3 -m unp.account_cli create-user USERNAME
python3 -m unp.account_cli list
python3 -m unp.account_cli reset-password USERNAME
python3 -m unp.account_cli backup USERNAME --output /path/to/private-backup.db
```

| ファイル | 役割 |
|---|---|
| `data/accounts.db` | ユーザー・scryptパスワードハッシュ・セッション失効番号・セッションハッシュ・試行制限 |
| `data/session.key` | セッション署名秘密鍵（Git禁止、共有禁止） |
| `data/notes.db` | 初回所有者専用・既存のメモ/タスク/予定/履歴 |
| `data/users/<id>.db` | 追加ユーザーごとに独立した同じスキーマのDB |
| `unp/accounts.py`, `unp/auth.py`, `unp/account_cli.py` | アカウント管理・全ルートの認証境界・管理用CLI |
| `static/workspace/utilities.js` | サーバー保存不要の追加ツール |
| `templates/login.html` | ログイン画面 |

認証はHttpOnly/SameSite=Lax署名Cookie、12時間の有効期限、POSTのCSRF検証、ログイン試行制限を使用。ログアウトで当該サーバー側セッションを失効し、パスワード変更・管理者リセットはすべての既存セッションを無効化。CodespacesのHTTPSではSecure Cookieを既定で有効にします。ローカルHTTPは既定で無効（`UNP_SECURE_COOKIE=1` で強制可能）。リバースプロキシでの利用はHTTPSの設定を確認してください。各リクエストで認証済みアカウントに対応するDBを選択するため、IDが同じでも別ユーザーのデータにはアクセスできません。OS上でのファイル暗号化は未実装です。

`GET/POST /login`、`POST /account/logout`、`GET /api/account`、`POST /api/account/password`、`GET /api/account/export` を追加。アカウントメニューから本人のデータをJSONで出力し、パスワードを変更できます。JSONは可読エクスポートであり一括インポート機能は未実装。バックアップ・復元には停止中に `data/` 全体と秘密鍵を安全な場所に保存し、同じバージョンで戻してください。初回適用インストーラーは既存DBのスナップショットと更新前ソースを `.refactor-backups/` に保存します。新規アカウント作成後に古い版にロールバックすると認証を失うため行わないでください。

## 第12章の追加確認

`tests/test_accounts.py` は隔離DBで所有者引継ぎ、別アカウント、ログイン、CSRF、認証なしアクセス、エクスポート、パスワード変更をテストします。旧学習テストは `tests/run_workspace_regressions.py` から一時プロジェクトにコピーして明示的なテストモードでのみ実行します。通常起動では認証を無効にできません。全ユーザーの30日ゴミ箱掃除は起動中1時間ごとと各ユーザーのアクセス時に実行し、手動では `flask --app app cleanup-trash` を利用できます。

- 2026-11-30: Workspace 12、ワイド編集、インプレースのピン/星、便利ツール15種類、認証とアカウント別DB、JSONエクスポートを追加。

## Discord Markdown 拡張（2026-12-01）

- Discord専用レンダラー `static/workspace/discord-markdown.js` を追加。通常のMarkdownエディターは従来通り。
- 公式ガイドの斜体・太字・下線・組み合わせ・取り消し線、H1〜H3、サブテキスト、マスクリンク、入れ子の箇条書きと番号リスト、インラインコード・フェンスコード、単一・複数行引用、スポイラーをローカル表示。コードの内容は装飾しない（diffの追加/削除色のみ簡易対応）。
- 開発者リファレンスのユーザー/ロール/チャンネル/ゲームメンション、コマンド、カスタム絵文字、サーバーナビゲーションをプレースホルダー表示。通知、名前解決、絵文字画像、リンク埋め込み取得は実施しない。
- タイムスタンプは `t T d D f F s S R` の9形式とスタイル省略に対応。JST・端末時間・UTCを選択可。相対時刻は30秒ごとに更新。Discordタイムスタンプ生成ツールも9形式。
- 日本語書式ボタン（太文字・斜体・小声等）、サンプル、コピー、日時挿入、文字数表示。最大20,000文字のローカルプレビュー（送信上限ではない）。生HTMLはテキスト、リンクはHTTP(S)のみ。外部画像・埋め込みは取得しない。Discord実クライアントの内部パーサーと完全互換ではなく複雑な入れ子・ハイライト・ロケール書式に差があり得る。
- テスト: `tests/discord_preview_check.html` をブラウザで開いて確認（JavaScriptモジュールのためHTTP配信またはファイルアクセスを許可した検証ブラウザが必要）。

参照（2026-12-01確認）：[Discord Markdown 101](https://support.discord.com/hc/ja/articles/210298617)、[Discord API Reference — Message Formatting](https://docs.discord.com/developers/reference#message-formatting)。

## Discord Markdown v3 / UIコントラスト改善（2026-12-01）

- 便利ツール → **Discord カラー文字**：区間単位で文字色（30–37）、背景色（40–47）、太文字（1）、下線（4）を設定。標準色・リセット（0）も対応。最大50区間、生成コード上限20,000 UTF-16コード単位。文字列を含むコードをコピーしてDiscordへ貼り付けるか、Discord Markdown入力へ追加する。
- 実際のESC（U+001B）を生成し、`ansi` コードブロック内でSGRを解析する。プレビューは固定の暗い背景でDiscordに近い配色を再現。38/48の拡張色・任意のCSS/HTML・端末制御は非対応。配色は近似で、Discord側の色対応はクライアントに依存（特にモバイル）。通常のチャット本文に色を付ける機能ではない。ユーザー指定色で4.5:1未満の場合は警告する。
- Discord Markdownでは `-# `（行頭、半角スペース）を「小声（サブテキスト）」ボタンから挿入・解除できる。複数選択行・末尾改行を扱う。太文字・斜体・下線・見出し・引用などの日本語/英語ラベルをグループ化。通常Markdownの主要ボタンも日本語化。
- 全体の共通 `design.css` を改善（メモ・タスク・カレンダー・便利ツール・ログイン・ダイアログ等）。ライト/ダークの通常テキストの主要トークン組み合わせは4.5:1以上、操作境界は3:1以上を目標にする。ON状態のラベル、フォーカス表示、折り返し、縮小画面、OS高コントラスト/動きの軽減にも対応。ユーザー指定タグ色やANSI・カラー確認ツールの任意色は例外。WCAG全項目適合を保証するものではない。
- 修正：小声等の行装飾で選択端が改行の場合に次の行へ適用される問題を回避。インラインコードの閉じバッククォート長を確認。非同期変換で古い結果が新しい入力に表示される問題を防止。クリップボードAPI失敗時に選択式コピーを試みる。
- プレビューとカラー生成はDOMのテキストノードと固定クラスで構成する。外部ライブラリ・CDN・サーバー送信・DB変更なし。従来通りRAM上のみ。
- テスト：`tests/discord_preview_check.html` の21項目（従来15 + ANSI/小声/コントラスト6）。ローカル開発用の静的テストHTML。テストサーバーは公開しない。

参考： [Discord Markdown 101](https://support.discord.com/hc/ja/articles/210298617)、[ANSIコードをDiscordで](https://gist.github.com/sevenc-nanashi/67bfed2bdd0758eb20ac9bcd6fd88f84)、[GoogleChrome modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance)。指定のTarenoページは取得できなかったため、GistのSGR仕様から独自実装した。


## ホーム・ワークスペース操作改善（2026-12-01）

- ログイン直後・左上のブランドロゴ・ホームボタンから、同一ページのホームへ。メモ、タスク、カレンダー、便利ツールへのショートカットと、最近のメモ・未完了タスク・今日の予定を提供。今日の日付はブラウザのローカル日付を使う。ホームAPIは認証済みのユーザーDBのみを参照し、キャッシュを禁止する。
- 編集面積は全幅のまま、タイトル・メタ情報・本文・保存操作を最大850pxに揃え中央配置。小画面では利用可能幅を使う。
- メモ選択・絞り込み・ページ番号・ツール選択は画面内で保持し、アドレスバーに `?id=` 等を追加しない。旧URLは初回のみ利用可能。ページ再読込時にはホームが開く。URLによる新規の個別メモ共有は提供しない。APIの内部クエリは引き続き使用する。
- 便利ツール一覧はネイティブの開閉式メニューに変更。選択すると閉じ、見出しから再び全一覧を開ける。ホームのショートカットから直接ツールを選ぶこともできる。Discord v3のANSI生成・小声・日本語ツールバーを保持。
- アカウント操作は非モーダルのメニューに移行。名前・JSON出力・インラインのパスワード変更・ログアウト。Escape・外側クリックで閉じる。移動/ログアウト前には既存の保存ガードを通す。
- ページ切り替え、エディター差し替え、一覧並べ替え、ツールや開閉要素の切り替えではアニメーションを使用しない。ボタン押下、ピン/星のフィードバック、保存成功に限定し、動きの軽減設定を尊重する。
- 追加テスト: `python3 -m unittest tests.test_home -v`（一時アカウントDBのみ）。実Flaskでホームの認証、概要のユーザー分離、ログイン先、日付検証、テンプレートを検証する。

適用ZIPはデータベース、認証情報、既存の学習テストを変更しない。ソース変更のみをバックアップする。


## Outline Contrast (UI 33)

- 白黒2テーマ、黒いナビゲーション、デスクトップのメモ一覧は初期状態で閉じる。
- MarkdownのATX見出しから目次を生成（広い画面）。ボタンの説明はホバー・フォーカスで表示。
- `static/workspace/outline.css` と `outline.js` は表示専用。DB・API・自動保存は変更しない。
- Discord ANSIやタグの意味を持つ色は維持する。


## Outline Contrast refinement (partial)

Monochrome tokens, responsive editor container queries, keyboard search, tooltip positioning and login theme. No API or database changes. Full UI regression pending.


## Outline Contrast refinement (integrated)

Monochrome tokens, responsive editor container queries, keyboard search, tooltip positioning and login theme. No API or database changes. Formatting overflow and heading navigation added. Full application regression pending.
