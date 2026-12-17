# APK 内の画面と Flask の結合テスト

フロントエンドは指定した APK の assets から読み込み、Chromium で実行します。端末との窓口をテスト用の Bridge で置き換え、アプリ本体の Api.java から一時 HTTPS サーバーに接続します。検証に使う SQLite とユーザーは一時ディレクトリ内に作成します。テスト用の証明書はこの Java プロセスだけで信頼します。

リポジトリ直下の Linux シェルで実行します。アプリの Python 依存、Playwright と Chromium、JDK 17、OpenSSL、Maven Central の org.json:json:20240303 を用意してください。JSON_JAR と APK は各ファイルの絶対パスを指定します。

```bash
set -eu
export TEST_KIT="$(mktemp -d)"
trap 'rm -rf "$TEST_KIT"' EXIT
cp "$JSON_JAR" "$TEST_KIT/json-20240303.jar"
mkdir -p "$TEST_KIT/build/check"
openssl req -nodes -newkey rsa:2048 -x509 -keyout "$TEST_KIT/local.key" -out "$TEST_KIT/local.crt" -days 2 -subj /CN=localhost -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1'
keytool -importcert -storepass changeit -noprompt -keystore "$TEST_KIT/testtrust" -alias local -file "$TEST_KIT/local.crt"
javac -encoding UTF-8 -cp "$JSON_JAR" -d "$TEST_KIT/build/check" android/app/src/main/java/jp/ultimate/notepad/Api.java android/verification/Bridge.java
PYTHONPATH=. python3 android/verification/smoke.py "$APK"
```

CHROMIUM_PATH でブラウザを指定できます。SHOTS に既存の出力先ディレクトリを指定すると画像を保存します。実機固有の入力、システムバー、Android の通信実装、Activity のライフサイクルは別途確認してください。

Web 版の言語テストは 1 つ目のターミナルで `PYTHONPATH=. python3 tests/note_markdown_browser_server.py`、もう 1 つで `python3 tests/home_language_browser.py` を実行します。テスト後はサーバーを終了してください。
