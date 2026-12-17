# UltimateNotePad

![UltimateNotePad](static/images/banner.webp)

**書く・まとめる・管理する。** Python / Flask / SQLite で構成する、アカウント別のノート・メモ管理ワークスペースです。ブラウザからメモ、タスク、カレンダー、開発用ユーティリティにアクセスできます。日本語・英語、ライト・ダーク・システムテーマに対応します。

## 主な機能

| 分野 | 機能 |
|---|---|
| メモ | タイトル/本文検索、並べ替え、ピン留め、お気に入り、複数タグ、フォルダー、テンプレート |
| Markdown | 太文字、斜体、見出し、リスト、チェックリスト、引用、コード、リンク、表、区切り線。編集/分割/プレビュー、広い画面で目次 |
| 保存 | 入力停止約1秒後の自動保存、手動保存、失敗時の再試行、リビジョンによる競合検知 |
| 整理 | アーカイブ、ゴミ箱、復元、確認付き完全削除、30日経過したゴミ箱の整理 |
| 作業管理 | ホームの最近のメモ・未完了タスク・当日の予定、タスクの期限/完了、月間カレンダー |
| 基本ツール | 電卓と履歴、タイマー、ストップウォッチ、単位変換 |
| 開発ツール | Unix時刻/JST、DiscordタイムスタンプとSnowflake、Markdown、Discord Markdown/ANSI、JSON、Base64、URL、SHA-256/512、UUID、パスワード、文字数、色/コントラスト、文字列置換、一時メモ |
| アカウント | ログイン、管理者によるアカウント追加、本人データのJSON出力、パスワード変更、ログアウト |
| 共通API | CookieセッションとCSRFを利用する `/api/v1/`。Webと他のクライアントが同じバックエンドを利用可能 |

Markdownの生HTMLは表示せず、外部画像は読み込みません。白黒を基調とし、選択位置とホームの風景に朱色を使います。タグ色、コードの構文色、Discord ANSIの色も表示できます。ローカルツールの入力や一時メモはRAM上に保持され、ページを再読み込みすると失われます。タイマー/ストップウォッチはブラウザ内で時刻差を計算します。

## 画面と操作

- PCは左端の機能ナビゲーション、検索可能なメモ一覧、中央の編集領域を基本とします。メモ一覧は初回に表示され、パネルボタンで開閉できます。手動の開閉状態はブラウザ内に記憶します。分割表示のための一時収納は別管理です。
- 狭い画面では一覧と編集を切り替え、ホーム・メモ・タスク・予定・その他の5項目を下部に表示します。便利ツール、アカウント、設定は「その他」から利用できます。
- 通常ボタンは枠なし、主要操作は塗りボタン、選択は背景と文字の強弱、入力欄は境界線、危険操作は明示的なラベルと色で区別します。ボタンの説明はマウスのホバーまたはキーボードのフォーカスで表示します。
- `/` はメモ検索、`Ctrl+B` / `Ctrl+I`（macOSはCommandも可）はMarkdownの太文字/斜体です。メモの保存は `Ctrl+S` / `Command+S` です。PCでは集中モードで本文を広げ、`Esc` で戻れます。Markdown本文の保存形式はプレーンテキストです。
- お気に入り・ピン留め・タスク完了は操作した場で表示が変わります。更新に失敗すると表示を戻し、理由を知らせます。
- ダイアログは外側のクリック、閉じるボタン、`Esc` で閉じます。新規作成などの入力フォームは変更を破棄する前に確認します。
- 設定はブラウザごとに保存され、テーマと自動保存などを変更できます。設定のJSON入出力はメモやアカウントのバックアップとは別です。
- 一覧は15件ずつ取得します。同じページ内のメモ選択では通信やページ再読み込みを行いません。別画面への移動時は未保存状態を確認します。

## セットアップ

### 新規環境（Linux / GitHub Codespaces）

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
python3 -m unp.account_cli create-owner YOUR_USERNAME
python3 app.py
```

**既存環境では初期化や所有者作成を繰り返さないでください。** 既存のデータをバックアップしてから、必要な更新だけを適用します。Flask開発サーバーは `127.0.0.1:3000`、debug無効です。Codespacesではポート3000の転送先を非公開で使用します。Windowsは `py -m venv .venv` と `\.venv\Scripts\Activate.ps1` を使用できます。

### アカウント管理

管理者がターミナルから実行します。最初の所有者は既存 `data/notes.db` を引き継ぎます。ユーザー名は3〜40文字の半角英数字・`.`・`_`・`-`（先頭は英数字）、パスワードは12〜256文字です。公開登録画面はありません。

```bash
python3 -m unp.account_cli create-user USERNAME
python3 -m unp.account_cli list
python3 -m unp.account_cli reset-password USERNAME
python3 -m unp.account_cli backup USERNAME --output /path/to/private-backup.db
```

## データと認証

| パス | 用途 |
|---|---|
| `data/accounts.db` | ユーザー、scryptパスワードハッシュ、セッション、試行制限 |
| `data/session.key` | セッション署名秘密鍵（絶対に公開しない） |
| `data/notes.db` | 初回所有者のメモ/タスク/予定/履歴 |
| `data/users/<id>.db` | 追加ユーザー専用のSQLite DB |

SQLiteは外部キーを使用し、ユーザーごとに独立したDBを選択します。メモIDは安定した識別子で、表示順による再採番はしません。メモ、タグ、フォルダー、テンプレート、タスク、予定、電卓履歴、採番情報を管理します。

HttpOnly/SameSite=Laxの署名Cookie、12時間のセッション、POSTのCSRF保護、ログイン試行制限を使用します。CodespacesではSecure Cookieを既定で有効にします。ログアウトやパスワード変更はサーバー側でセッションを失効します。HTTPSとバックアップを整備した私的な環境で使用し、開発サーバーを直接一般公開しないでください。SQLiteファイル自体の暗号化は行いません。

ゴミ箱の期限掃除はリクエスト時・開発サーバーの毎時処理で実行し、手動では `flask --app app cleanup-trash` を利用できます。バックアップは停止時に `data/` 全体を安全な場所に保存してください。アカウントのJSON出力は可読エクスポートであり、一括インポートではありません。

## APIと構成

共通APIのルート・パラメーター・認証方式は [docs/API.md](docs/API.md) を参照してください。旧Web APIのURLも互換性のため残しています。

```text
UltimateNotePad/
├── app.py                      # Flask開発サーバー
├── database.py, migrations/    # DB初期化・マイグレーション
├── unp/                        # DB、認証、メモ、整理、ツール、共通API
├── templates/                  # Jinja画面
├── static/workspace/            # main.js と workspace.css
│   ├── core/                    # 共通APIクライアント、翻訳、設定、ダイアログ、アイコン
│   ├── home/                    # ホーム、ログイン用のスタイルと風景
│   ├── notes/                   # 一覧、保存、集中モード、Markdown、目次
│   ├── tools/                   # タスク、予定、各種ツール、Discord
│   └── vendor/                  # Marked、Highlight.js、ライセンス
├── static/images/               # ブランド素材
├── data/                        # 非公開のSQLite・署名鍵
├── tests/                       # 隔離環境の回帰テスト
├── docs/API.md                  # API仕様
├── CHANGELOG.md                 # 変更履歴
└── README.md                    # この説明書
```

## 検証と開発

```bash
python3 -m tests.run_workspace_regressions
python3 -m unittest tests.test_accounts -v
python3 -m unittest tests.test_home -v
python3 -m unittest tests.test_common_api -v
```

旧学習テストの一部は実データを参照する可能性があるため、`pytest` の一括探索は避け、隔離DBを使用するテストを明示的に実行してください。ブラウザの確認手順は [docs/UI-UX-REVIEW.md](docs/UI-UX-REVIEW.md) を参照してください。共通スタイルは `workspace.css` に置き、Markdown・ツール・ホームの専用CSSを後から読み込みます。Marked 17.0.5、Highlight.js 11.11.1、Lucide 1.91.0 のアイコンをローカルで使用します。アプリの起動にNode.jsや外部CDNは不要です。

## 対応範囲と制約

ファイル添付、チーム共有、完全なオフライン同期、リアルタイム共同編集は未実装です。共通APIは接続中のクライアントが同一サーバーのデータを扱う基盤であり、端末間の自動同期機構そのものではありません。[Android版](android/README.md)では同じアカウントに接続し、画面の移動や手動同期でデータを取得できます。Discordのプレビューは近似です。クリップボード・暗号APIにはHTTPSなどのセキュアコンテキストが必要です。

[変更履歴](CHANGELOG.md) · [GitHub](https://github.com/ayuyu0907/UltimateNotePad)
