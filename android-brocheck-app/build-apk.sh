#!/data/user/0/com.agy/files/usr/bin/bash
set -euo pipefail

export HOME="${HOME:-/data/user/0/com.agy/files}"
PREFIX="/data/user/0/com.agy/files/usr"
JAVA_BIN="$PREFIX/lib/jvm/java-17-openjdk/bin"
if [ -d "$JAVA_BIN" ]; then
  export PATH="$JAVA_BIN:$PREFIX/bin:$PATH"
fi
export LD_LIBRARY_PATH="${PREFIX}/lib:${LD_LIBRARY_PATH:-}"

ANDROID_JAR="${ANDROID_JAR:-$HOME/.android-sdk/platforms/android-34/android.jar}"
ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_ROOT="$(cd "$ROOT_DIR/.." && pwd)"
BUILD_DIR="$ROOT_DIR/build"
ASSETS_WWW="$ROOT_DIR/assets/www"
KEYSTORE="$BUILD_DIR/brocheck-debug.jks"
OUT_APK="$BUILD_DIR/BroCheck.apk"

# Build web bundle if dist/ missing
if [ ! -d "$APP_ROOT/dist" ]; then
  (cd "$APP_ROOT" && npm run build)
fi

rm -rf "$ASSETS_WWW" "$BUILD_DIR/compiled" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/unsigned.apk"
mkdir -p "$ASSETS_WWW" "$BUILD_DIR/compiled" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex"
cp -R "$APP_ROOT/dist/"* "$ASSETS_WWW/"

aapt2 compile --dir "$ROOT_DIR/res" -o "$BUILD_DIR/compiled/res.zip"
aapt2 link \
  -I "$ANDROID_JAR" \
  --manifest "$ROOT_DIR/AndroidManifest.xml" \
  -A "$ROOT_DIR/assets" \
  --java "$BUILD_DIR/gen" \
  -o "$BUILD_DIR/unsigned.apk" \
  "$BUILD_DIR/compiled/res.zip"

javac --release 11 -classpath "$ANDROID_JAR" -d "$BUILD_DIR/classes" $(find "$BUILD_DIR/gen" "$ROOT_DIR/src" -name '*.java')
d8 --min-api 24 --lib "$ANDROID_JAR" --output "$BUILD_DIR/dex" $(find "$BUILD_DIR/classes" -name '*.class')

php -r '
$in = $argv[1];
$dex = $argv[2];
$zip = new ZipArchive();
if ($zip->open($in) !== true) { exit(1); }
$zip->addFile($dex, "classes.dex");
$zip->close();
' "$BUILD_DIR/unsigned.apk" "$BUILD_DIR/dex/classes.dex"

if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair \
    -keystore "$KEYSTORE" \
    -storepass brocheck123 \
    -keypass brocheck123 \
    -alias brocheck \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=BroCheck App, OU=OpenSource, O=BroCheck, L=Gujarat, ST=GJ, C=IN" >/dev/null 2>&1
fi

apksigner sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:brocheck123 \
  --key-pass pass:brocheck123 \
  --ks-key-alias brocheck \
  --out "$OUT_APK" \
  "$BUILD_DIR/unsigned.apk"

apksigner verify --print-certs "$OUT_APK"
ls -lh "$OUT_APK"
