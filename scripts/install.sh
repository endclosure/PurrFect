#!/usr/bin/env bash
set -euo pipefail

REPO="${PURRFECT_REPO:-endclosure/PurrFect}"
BIN_DIR="${HOME}/.local/bin"
APP_DIR="${HOME}/.local/share/purrfect"
DESKTOP_DIR="${HOME}/.local/share/applications"
PICTURES_DIR="$(xdg-user-dir PICTURES 2>/dev/null || echo "${HOME}/Pictures")"
WALLPAPER_DIR="${PICTURES_DIR}/wallpapers"
APPIMAGE="${APP_DIR}/Purrfect.AppImage"

say() { printf '%s\n' "$*"; }
fail() { say "Purrfect install failed: $*"; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || fail "$1 is missing. Install $1 and try again."; }

need curl
need mkdir

clone_dir=""
cleanup() {
  if [ -n "${clone_dir}" ]; then rm -rf "${clone_dir}"; fi
}
trap cleanup EXIT

latest_url() {
  curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest" 2>/dev/null \
    | grep -oE '"browser_download_url": *"[^"]+\.AppImage"' \
    | head -n 1 \
    | sed -E 's/.*"(https:[^"]+)"/\1/' || true
}

build_from_source() {
  say "Building Purrfect from source. This takes a few minutes."
  need git
  need node
  need npm
  local major
  major="$(node -p 'process.versions.node.split(".")[0]')"
  if [ "${major}" -lt 18 ]; then
    fail "Node 18 or newer is needed to build. Found $(node -v)."
  fi
  clone_dir="$(mktemp -d)"
  git clone --depth 1 "https://github.com/${REPO}.git" "${clone_dir}/src" \
    || fail "Could not clone https://github.com/${REPO}."
  ( cd "${clone_dir}/src" && npm ci --no-audit --no-fund && npm run dist:linux ) \
    || fail "The build did not finish. Read the last lines above."
  local built
  built="$(find "${clone_dir}/src/dist" -maxdepth 1 -name '*.AppImage' | head -n 1)"
  [ -n "${built}" ] || fail "The build made no AppImage file."
  cp "${built}" "${APPIMAGE}.new"
}

say "Installing Purrfect from ${REPO}."
mkdir -p "${BIN_DIR}" "${APP_DIR}" "${DESKTOP_DIR}" "${WALLPAPER_DIR}"

URL="${PURRFECT_URL:-}"
if [ -z "${URL}" ]; then URL="$(latest_url)"; fi

if [ -n "${URL}" ]; then
  LOCAL_FILE=""
  case "${URL}" in
    file://*) LOCAL_FILE="${URL#file://}" ;;
    http://*|https://*) LOCAL_FILE="" ;;
    *) LOCAL_FILE="${URL}" ;;
  esac
  if [ -n "${LOCAL_FILE}" ] && [ -f "${LOCAL_FILE}" ]; then
    say "Using ${LOCAL_FILE}"
    cp "${LOCAL_FILE}" "${APPIMAGE}.new"
  else
    say "Downloading ${URL}"
    curl -fL --progress-bar "${URL}" -o "${APPIMAGE}.new" || fail "The download failed."
  fi
else
  say "No GitHub release with an AppImage was found for ${REPO}."
  build_from_source
fi

SIZE="$(wc -c < "${APPIMAGE}.new" | tr -d ' ')"
if [ "${SIZE}" -lt 1000000 ]; then
  fail "The file is too small to be an AppImage. Delete ${APPIMAGE}.new and try again."
fi

chmod +x "${APPIMAGE}.new"
mv -f "${APPIMAGE}.new" "${APPIMAGE}"

# AppImage files need FUSE 2. Many newer systems do not have it, so the launcher
# unpacks the app when FUSE is missing.
cat > "${BIN_DIR}/purrfect" <<'LAUNCHER'
#!/usr/bin/env bash
APP="${HOME}/.local/share/purrfect/Purrfect.AppImage"
if [ ! -x "${APP}" ]; then
  echo "Purrfect is not installed. Run the installer again." >&2
  exit 1
fi
if command -v ldconfig >/dev/null 2>&1 && ldconfig -p 2>/dev/null | grep -q 'libfuse\.so\.2'; then
  exec "${APP}" "$@"
fi
exec env APPIMAGE_EXTRACT_AND_RUN=1 "${APP}" "$@"
LAUNCHER
chmod +x "${BIN_DIR}/purrfect"

ICON="${APP_DIR}/icon.png"
if curl -fsSL "https://raw.githubusercontent.com/${REPO}/main/build/icon.png" -o "${APP_DIR}/icon.new"; then
  mv -f "${APP_DIR}/icon.new" "${ICON}"
else
  rm -f "${APP_DIR}/icon.new"
  ICON="application-x-executable"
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

case ":${PATH}:" in
  *":${BIN_DIR}:"*) ;;
  *)
    PROFILE="${HOME}/.profile"
    if ! grep -qs 'Added by the Purrfect installer' "${PROFILE}"; then
      {
        printf '\n# Added by the Purrfect installer\n'
        printf 'case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) export PATH="$HOME/.local/bin:$PATH" ;; esac\n'
      } >> "${PROFILE}"
      say "Added ${BIN_DIR} to your PATH in ${PROFILE}."
      say "Log in again, or run now: export PATH=\"\$HOME/.local/bin:\$PATH\""
    fi
    ;;
esac

say
say "Purrfect is installed."
say "  App:      ${APPIMAGE}"
say "  Command:  ${BIN_DIR}/purrfect"
say "  Library:  ${WALLPAPER_DIR}"
say
say "Start it with:  purrfect"
say "Live video and GIF wallpapers need mpvpaper."
say "Image wallpapers need one of: awww, swww, hyprpaper, feh, gsettings."
say
say "On Hyprland, add this line to your config so the shortcut works:"
say "  bind = SUPER ALT, P, exec, purrfect --toggle"
