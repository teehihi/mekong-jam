#!/bin/sh
set -eu
here="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
repo="${1:-$PWD}"
if [ ! -f "$repo/package.json" ] || ! grep -q '"name": "mekong-jam"' "$repo/package.json"; then
  echo "Chạy script từ thư mục gốc Mekong Jam, hoặc truyền đường dẫn repo." >&2
  exit 1
fi
applied=0
if [ -d "$repo/ios/App/App/Assets.xcassets" ]; then
  target="$repo/ios/App/App/Assets.xcassets/AppIcon.appiconset"
  mkdir -p "$target"
  cp "$here/ios/AppIcon.appiconset/Contents.json" "$here/ios/AppIcon.appiconset/AppIcon-1024.png" "$target/"
  echo "Đã gắn icon iOS. Build/cài lại app để thấy icon mới."
  applied=1
else
  echo "Bỏ qua iOS: chưa có thư mục native iOS."
fi
if [ -d "$repo/android/app/src/main/res" ]; then
  cp -R "$here/android/res/." "$repo/android/app/src/main/res/"
  echo "Đã gắn icon Android. Build/cài lại APK để thấy icon mới."
  applied=1
else
  echo "Bỏ qua Android: chưa có thư mục native Android."
fi
[ "$applied" -eq 1 ]
