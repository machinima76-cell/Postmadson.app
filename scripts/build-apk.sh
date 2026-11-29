#!/usr/bin/env bash
# Build local, sem Gradle, Maven, CDN nem downloads. Requer JDK 17 + Android SDK 34.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/android/app/src/main"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "$SDK" ]]; then echo 'Defina ANDROID_HOME para o diretório do Android SDK.' >&2; exit 1; fi
TOOLS="$SDK/build-tools/${BUILD_TOOLS_VERSION:-34.0.0}"
PLATFORM="$SDK/platforms/android-34/android.jar"
[[ -f "$PLATFORM" ]] || { echo "Plataforma ausente: $PLATFORM" >&2; exit 1; }
for tool in aapt2 d8 zipalign apksigner; do
  [[ -x "$TOOLS/$tool" ]] || { echo "Ferramenta ausente: $TOOLS/$tool" >&2; exit 1; }
done
if [[ -n "${JAVA_HOME:-}" ]]; then export PATH="$JAVA_HOME/bin:$PATH"; fi
for tool in javac jar keytool zip sha256sum; do command -v "$tool" >/dev/null || { echo "Ferramenta ausente: $tool" >&2; exit 1; }; done
WORK="$(mktemp -d "${TMPDIR:-/tmp}/prumo-build.XXXXXX")"
trap 'rm -rf -- "$WORK"' EXIT
mkdir -p "$WORK/classes" "$WORK/dex" "$ROOT/apk"
"$TOOLS/aapt2" compile --dir "$SRC/res" -o "$WORK/resources.zip"
"$TOOLS/aapt2" link -I "$PLATFORM" --manifest "$SRC/AndroidManifest.xml" -A "$SRC/assets" "$WORK/resources.zip" -o "$WORK/base.apk"
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$PLATFORM:$TOOLS/core-lambda-stubs.jar" -d "$WORK/classes" "$SRC/java/app/prumo/financas/MainActivity.java"
jar cf "$WORK/classes.jar" -C "$WORK/classes" .
"$TOOLS/d8" --release --min-api 26 --lib "$PLATFORM" --output "$WORK/dex" "$WORK/classes.jar"
(cd "$WORK/dex" && zip -q "$WORK/base.apk" classes.dex)
"$TOOLS/zipalign" -f -p 4 "$WORK/base.apk" "$WORK/aligned.apk"

if [[ -n "${PRUMO_KEYSTORE:-}" ]]; then
  : "${PRUMO_KEY_ALIAS:?Informe PRUMO_KEY_ALIAS}" "${PRUMO_STORE_PASS:?Informe PRUMO_STORE_PASS}" "${PRUMO_KEY_PASS:?Informe PRUMO_KEY_PASS}"
  [[ -f "$PRUMO_KEYSTORE" ]] || { echo 'Keystore não encontrado.' >&2; exit 1; }
else
  # Certificado local para instalação direta. A chave privada nunca entra no repositório.
  PRUMO_KEYSTORE="$HOME/.android/debug.keystore"; PRUMO_KEY_ALIAS=androiddebugkey
  PRUMO_STORE_PASS=android; PRUMO_KEY_PASS=android
  if [[ ! -f "$PRUMO_KEYSTORE" ]]; then
    mkdir -p "$(dirname "$PRUMO_KEYSTORE")"
    (umask 077; keytool -genkeypair -keystore "$PRUMO_KEYSTORE" -alias "$PRUMO_KEY_ALIAS" -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Android Debug,O=Android,C=US' -noprompt)
  fi
fi
export PRUMO_STORE_PASS PRUMO_KEY_PASS
"$TOOLS/apksigner" sign --ks "$PRUMO_KEYSTORE" --ks-key-alias "$PRUMO_KEY_ALIAS" --ks-pass env:PRUMO_STORE_PASS --key-pass env:PRUMO_KEY_PASS --v4-signing-enabled false --out "$WORK/Prumo.apk" "$WORK/aligned.apk"
"$TOOLS/apksigner" verify --verbose --print-certs "$WORK/Prumo.apk"
"$TOOLS/zipalign" -c -p 4 "$WORK/Prumo.apk"
cp "$WORK/Prumo.apk" "$ROOT/apk/Prumo.apk"
(cd "$ROOT/apk" && sha256sum Prumo.apk > Prumo.apk.sha256)
echo "APK pronto: $ROOT/apk/Prumo.apk"
