#!/usr/bin/env bash
# Build a locally signed test variant using installed SDK tools, without Gradle.
set -euo pipefail
umask 077
root=$(cd "$(dirname "$0")" && pwd)
src="$root/app/src/main"
sdk="${ANDROID_HOME:?Set ANDROID_HOME to Android SDK root}"
jar="$sdk/platforms/android-35/android.jar"
tools="$sdk/build-tools/${BUILD_TOOLS_VERSION:-35.0.0}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
out="${OUTPUT_DIR:-$root/app/build/outputs/apk/preview}"
mkdir -p "$out" "$tmp/classes"
out=$(cd "$out" && pwd)
if [[ -n "${ECJ_JAR:-}" ]]; then
  java -jar "$ECJ_JAR" -1.8 -proc:none -encoding UTF-8 -bootclasspath "$jar:$tools/core-lambda-stubs.jar" -d "$tmp/classes" "$src"/java/jp/ultimate/notepad/*.java
else
  javac -source 8 -target 8 -proc:none -encoding UTF-8 -bootclasspath "$jar:$tools/core-lambda-stubs.jar" -d "$tmp/classes" "$src"/java/jp/ultimate/notepad/*.java
fi
config="$root/app/build.gradle"
version=$(awk -F"'" '/^[[:space:]]*versionName / {print $2}' "$config")
code=$(awk '/^[[:space:]]*versionCode / {print $2}' "$config")
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$code" =~ ^[0-9]+$ ]]
apk="$out/UltimateNotePad-Android-$version-preview.apk"
cd "$tmp"
"$tools/aapt2" compile --dir "$src/res" -o resources.zip
sed 's/<manifest /<manifest package="jp.ultimate.notepad.preview" /' "$src/AndroidManifest.xml" > AndroidManifest.xml
"$tools/aapt2" link -o app.zip -I "$jar" --manifest AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 35 --version-code "$code" --version-name "$version" -A "$src/assets" resources.zip
"$tools/d8" --min-api 26 --lib "$jar" --output . classes/jp/ultimate/notepad/*.class
zip -q app.zip classes.dex
"$tools/zipalign" -f 4 app.zip aligned.apk
# Keep the local preview key outside the project. Never use it for release.
keydir="${XDG_DATA_HOME:-$HOME/.local/share}/UltimateNotePad"
mkdir -p "$keydir"
key="$keydir/preview.keystore"
if [[ ! -f "$key" ]]; then
  keytool -genkeypair -alias preview -keystore "$key" -keyalg RSA -keysize 2048 -validity 1800 -storepass android -keypass android -dname "CN=Local preview"
fi
"$tools/apksigner" sign --ks "$key" --ks-pass pass:android --v4-signing-enabled false --out signed.apk aligned.apk
"$tools/apksigner" verify --verbose signed.apk
cp signed.apk "$apk"
sha256sum "$apk"
