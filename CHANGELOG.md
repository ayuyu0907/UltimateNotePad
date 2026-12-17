# Changelog

UltimateNotePadの変更履歴。現在の利用方法・仕様は [README.md](README.md) を参照してください。

## 2026-12-15 — Android 0.2.0 プレビューとホームの言語設定

- Web で /home と /home/ をホームに割り当て、別タブでの言語変更を開いたホームにも反映。
- Android に専用ホーム、Markdown 編集、検索、タスク・予定の管理、便利ツールと設定を追加。既存アカウントと共通 API で接続し、メモの下書きと競合時のコピー保存に対応。
- Web のホーム表示と、APK 内の画面・Java 通信・Flask の結合テストを追加。

## 2026-12-15 — Outline Ink 1.1

- PCとモバイルの機能ナビの朱色マーカーを廃止。選択中は背景と文字で示す。
- メモ行は角丸なしの長方形にし、左端に幅3pxの垂直線を表示。
- ツールとカレンダーの選択線を独立した直線に変更。タスクの進捗バーも直線に統一。

## 2026-12-15 — Outline Ink

- ホームの最近のメモ、当日の予定、未完了タスクをまとめ、ホームからタスクを完了できるようにした。白黒の両テーマに朱色のアクセントを追加。
- お気に入り、ピン、タスクの状態を即時反映。更新中の連打と通信失敗を扱い、操作のたびに一覧を再取得する処理を削減。
- 保存待ちの追加編集、IME変換、検索応答の前後、ページ境界のピン操作、競合時のコピー保存を改善。PCの集中モードと保存ショートカットを追加。
- Markdownの編集バーと分割表示、チェックリスト、入れ子の装飾を調整。言語指定したコードの強調表示を追加。
- モーダルの外側クリック・開閉アニメーション・フォーカス復帰を共通化。動きを減らす設定をサポート。
- タスク、カレンダー、ツール選択、設定、ログインのレイアウト、表示の切り替え、キーボード操作を整理。
- `static/workspace` を機能別に分け、共通CSSを統合。参照先と回帰テストを更新。Web API、認証、DBの仕様は維持。
- [改善内容と確認範囲](docs/UI-UX-REVIEW.md)

## 2026-12-14 — Outline Contrast Renewal + Common API v1

- 通常操作のボタンを枠なしに統一。書式バー、選択表示、ヘッダー、余白、フォーカス、ツールチップを整理。
- PCのメモ一覧を初回表示・手動設定記憶に変更。分割時の一時収納と画面幅による分割方向を独立管理。
- モバイルのナビゲーションを5項目に整理。検索0件案内、タイトル必須表示、通信失敗からの再試行を改善。
- ホーム、タスク、カレンダー、便利ツール、設定、ログインの配置・情報密度を調整。
- 共通 `/api/v1/` に既存の認証済みAPIを集約し、Web側の通信経路も切り替え。旧ルートを維持。認証・DBスキーマの変更なし。
- READMEから履歴を分離し、API仕様とUI検証計画を追加。
- オフラインChromiumのUI検証を実施。実Flask、実Marked 17、実機、全APIの結合テストは未実施（検証報告を参照）。

## 過去の変更履歴（旧READMEから移管）

以下は当時の記録です。現在の仕様と異なる箇所は最新のREADMEを優先してください。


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
