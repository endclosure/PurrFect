#!/usr/bin/env bash
set -euo pipefail

REPO="${PURRFECT_REPO:-endclosure/Purrfect}"
BIN_DIR="${HOME}/.local/bin"
APP_DIR="${HOME}/.local/share/purrfect"
DESKTOP_DIR="${HOME}/.local/share/applications"
PICTURES_DIR="$(xdg-user-dir PICTURES 2>/dev/null || echo "${HOME}/Pictures")"
WALLPAPER_DIR="${PICTURES_DIR}/wallpapers"

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Purrfect needs $1 to install."
    exit 1
  }
}

need curl
need mkdir

echo "Looking for the latest Purrfect release on GitHub..."
API="https://api.github.com/repos/${REPO}/releases/latest"
URL="$(curl -fsSL "$API" | grep -oE 'https://[^"]+\.AppImage' | head -n 1 || true)"

if [ -z "${URL}" ]; then
  echo "No release found for ${REPO}."
  echo "Build it yourself: npm install && npm run dist:linux"
  exit 1
fi

echo "Downloading ${URL}"
mkdir -p "$BIN_DIR" "$APP_DIR" "$DESKTOP_DIR" "$WALLPAPER_DIR"
TARGET="${APP_DIR}/Purrfect.AppImage"
curl -fL "$URL" -o "$TARGET"
chmod +x "$TARGET"

ln -sf "$TARGET" "${BIN_DIR}/purrfect"

ICON="${APP_DIR}/icon.png"
if curl -fsSL "https://raw.githubusercontent.com/${REPO}/main/build/icon.png" -o "$ICON"; then
  :
else
  ICON="purrfect"
fi

cat > "${DESKTOP_DIR}/purrfect.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Purrfect
Comment=Live wallpaper engine
Exec=${BIN_DIR}/purrfect %U
Icon=${ICON}
Terminal=false
Categories=Utility;
StartupWMClass=purrfect
DESKTOP

chmod +x "${DESKTOP_DIR}/purrfect.desktop"

echo
echo "Purrfect is installed."
echo "  App:      ${TARGET}"
echo "  Command:  ${BIN_DIR}/purrfect"
echo "  Library:  ${WALLPAPER_DIR}"
echo
echo "Add ${BIN_DIR} to your PATH if it is not there yet."
echo "For Hyprland, add this to your config so the shortcut works:"
echo "  bind = SUPER ALT, P, exec, purrfect --toggle"
