# Chapter 13: 共有API v1
すべての書き込みは application/x-www-form-urlencoded。Cookieを維持し、X-CSRF-Token を送信する。HTTPS必須（VM運用時）。
- GET /api/v1/session: csrf_token
- POST /api/v1/session: username/password, CSRF。成功時は更新されたcsrf_token。既存の認証・レート制限を共有。
- GET /api/v1/notes?page=1: 50件ごとのメタデータ。削除・アーカイブ除外。
- GET /api/v1/notes/{id}: note（Markdown原文を含む）とrevision。
- POST /api/v1/notes: title/content/任意のfolder_id。201、id、revision。
- POST /api/v1/notes/{id}: title/content/if_revision。200、新revision。競合409、revisionなし428。
- POST /api/v1/logout: サーバーのセッションを無効化。
別端末では一覧を再取得して変更を確認する。リアルタイムPushやオフラインマージを行うAPIではない。
