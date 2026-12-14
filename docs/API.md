# UltimateNotePad 共通API v1

## 概要

ベースURL: `https://<your-host>/api/v1`。Webブラウザと接続クライアントは同じ認証済みアカウントのDBを利用します。既存 `/api/...`、`/notes/...` 等は引き続き利用できます。既存の認証、CSRF、入力検証、更新競合検知をそのまま共有し、別の認証経路やDBを作りません。

- 通信はHTTPSを推奨します。CookieセッションはHttpOnly/SameSite=Lax、通常12時間。クライアントはCookie jarを使用し、ログイン後の新しいCSRFトークンを記憶します。
- GETはクエリパラメーター、POSTは **`application/x-www-form-urlencoded`** です。JSONリクエストボディは現行契約ではありません。成功・失敗レスポンスは既存ハンドラーに従うJSONです。アカウントのデータ出力はダウンロード用レスポンスです。
- POSTは `X-CSRF-Token` ヘッダー、または `_csrf` フォームフィールドを送ります。別オリジン向けのCORS許可は追加しません。
- `GET /api/v1/session` でCSRFトークンを受け取り、同じCookie jarで `POST /api/v1/session`（`username`, `password`）を送ります。ログイン成功JSONの `csrf_token` へ更新します。`POST /api/v1/logout` はサーバー側セッションを失効します。
- `GET /api/v1` は認証済みのAPI概要です。`GET /api/v1/account` は本人のアカウント情報です。`POST /api/v1/account/password` は `current`, `password`。`GET /api/v1/account/export` は本人データです。

## メモ

以下のパスは `/api/v1` を省略して記載しています。

| Method | Path | 入力・動作 |
|---|---|---|
| GET | `/notes?page=1` | アクティブメモの概要50件。`notes,page,total,has_more` |
| GET | `/notes/{id}` | 本文・メタ情報 `note` と `revision` |
| POST | `/notes` | `title`, `content`, 任意 `folder_id`。新規作成201 |
| POST | `/notes/{id}` | `title`, `content`, **`if_revision` 必須**。更新200 |
| POST | `/notes/{id}/pin` | `is_pinned=0/1`（状態を明示することを推奨） |
| POST | `/notes/{id}/favorite` | `is_favorite=0/1` |
| POST | `/notes/{id}/folder` | `folder_id`（0は未分類） |
| POST | `/notes/{id}/tags/{tag_id}` | `assigned=0/1` |
| POST | `/notes/{id}/archive` | `is_archived=0/1` |
| POST | `/notes/{id}/delete` | ゴミ箱へ移動 |
| POST | `/notes/{id}/restore` | 復元 |
| POST | `/notes/{id}/purge` | ゴミ箱から完全削除。`confirm=1` |
| POST | `/trash/empty` | ゴミ箱を完全削除。`confirm=1` |

タイトル最大300文字、本文最大2,000,000文字。作成/更新レスポンスには `id`, `note_id`, `title`, `updated_at`, `revision` が含まれます。更新前に取得したリビジョンを送信し、成功時は返却されたリビジョンへ更新します。競合時は自動上書きせず、編集中の内容を保持してサーバー版との比較・手動の解決を行ってください。未送信の作成リクエストを自動再送すると重複作成する可能性があるため、自動再送は更新と区別してください。

## 一覧と整理

| Method | Path | 入力・動作 |
|---|---|---|
| GET | `/workspace` | `q`, `sort=new/old/title`, `favorite`, `tag`, `folder`, `view=active/archive/trash`, `page`, `id`。15件の本文・タグ・フォルダー等 |
| GET | `/home?day=YYYY-MM-DD` | 最近のメモ・未完了タスク・当日の予定 |
| GET | `/catalog` | 既存chapter10の整理用カタログ |
| GET | `/tags` | 既存タグ情報 |
| POST | `/tags/create`, `/tags/{id}/update`, `/tags/{id}/delete` | 名前、色など既存タグ仕様 |
| POST | `/folders/create`, `/folders/{id}/update`, `/folders/{id}/delete` | フォルダー管理 |
| POST | `/templates/create`, `/templates/{id}/update`, `/templates/{id}/delete`, `/templates/{id}/use` | テンプレート管理・利用 |

フォルダー・タグ・テンプレートのパラメーターは従来のフォームAPIと同じです。Webのクライアントは共有の `commonApiPath()` を通して既存の呼出しを `/api/v1/` に変換します。

## タスク・予定・ツール

| Method | Path | 入力・動作 |
|---|---|---|
| GET | `/tasks` | タスク一覧 `items` |
| POST | `/tasks/create`, `/tasks/{id}/update` | `title`, `description`, `due_date`, `completed` |
| POST | `/tasks/{id}/complete` | `completed=0/1` |
| POST | `/tasks/{id}/delete` | 削除 |
| GET | `/calendar?month=YYYY-MM` | `events`, `tasks`, `month` |
| POST | `/calendar/create`, `/calendar/{id}/update` | `title`, `event_date`, `event_time`, `description` |
| POST | `/calendar/{id}/delete` | 削除 |
| POST | `/calculator` | `left`, `operator`, `right` |
| GET | `/calculator/history` | 電卓履歴 |
| POST | `/calculator/history/clear` | 履歴削除 |
| GET | `/units` | 単位カテゴリ一覧 |
| POST | `/convert` | `value`, `category`, `source`, `target` |

## エラーとクライアント設計

代表的なステータス: `400` 不正入力、`401` 認証が必要、`403` CSRF、`404` 対象なし、`409` 重複/更新競合、`428` リビジョン未指定、`429` ログイン試行制限、`500/503` サーバー/DBエラー。既存ハンドラーごとに詳細なエラーコードは異なります。通信失敗と認証切れと競合を区別し、再試行前に入力内容を保護してください。取得したデータに他のアカウントのIDを混在させないでください。パスワード・Cookie・CSRF・利用者のメモはログに出さない設計とします。

このAPIはサーバー接続型の共通インターフェースです。オフラインキュー、差分同期、同期削除トゥームストーン、プッシュ通知、OAuthトークン、リアルタイム共同編集は含みません。Androidクライアントの実機での結合確認は別途行ってください。
