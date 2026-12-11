# Android 接続クライアント（開発初期版）
Android Studioで android/ を開き、JDK 17、Android SDK 35、Gradle 8.9を使って同期し、debug APKを生成する。
HTTPSで公開されたUltimateNotePadに接続する。アカウント、メモ一覧、本文編集、新規作成、手動保存、競合検知、ログアウトに対応するソース。
パスワード・セッションは端末に永続保存しない。オフライン同期、Android内でのMarkdownプレビュー、リリース署名、APK実機検証は未実装。SDK/Gradleがない環境で作成したためビルド未確認。
