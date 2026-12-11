# 専用Ubuntu VMへの移行準備（手動実施）
- 既存Codespacesは従来どおり127.0.0.1:3000。VMでもバックエンドを公開せず、HTTPSリバースプロキシを使う。
- 停止中のサーバーから data/ 全体（ユーザーDB、accounts DB、session.keyなど）を暗号化された経路で移す。DBを稼働中に単純コピーしない。
- /srv/UltimateNotePad にソース、venv、dataを配置し専用ユーザー unp に所有権を付与。dataは他ユーザーから読み取れない権限にする。
- venvへ requirements.txt と gunicorn を導入。サービス例のパス・ユーザーを実環境に合わせ、systemdに配置する。
- Caddyfile.example のドメインを自分のDNS名に変更し、HTTPS証明書を確認してから公開。ポート3000は外部公開しない。
- ログイン、アカウント分離、メモの作成・編集・同期、バックアップ復元を確認。定期的に停止バックアップまたはSQLite backup APIで整合したバックアップを作成する。
- gunicornでは app.py の開発用保持期間スレッドは起動しない。必要に応じて systemd timer で「flask --app app cleanup-trash」を定期実行する。
- 例示設定は本番VMで未検証。実際のDNS・証明書・Firewall・バックアップ先は運用者が設定する。
