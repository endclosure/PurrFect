# Purrfect

A wallpaper engine for Linux. It plays MP4, GIF and image wallpapers on your
desktop. It has a window, a shortcut to open that window, and a setting to start
at login.

## Install from GitHub

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/endclosure/Purrfect/main/scripts/install.sh)
```

The script finds a release, or builds the app from source when there is no
release. It puts the AppImage in `~/.local/share/purrfect`, adds the `purrfect`
command to `~/.local/bin`, creates a desktop entry, and makes your wallpaper
folder.

To install a build you made yourself:

```bash
PURRFECT_URL=$PWD/dist/Purrfect-1.0.0.AppImage bash scripts/install.sh
```

Requirements: `curl`. For live video and GIF wallpapers: `mpvpaper`. For image
wallpapers, one of `awww`, `swww`, `hyprpaper`, `feh` or `gsettings`. Purrfect
starts the `awww-daemon` or `swww-daemon` itself when it is not running.

## Add wallpapers

Put files here:

```
~/Pictures/wallpapers
```

MP4, WEBM, MOV, M4V, MKV, GIF, PNG, JPG, JPEG, WEBP, BMP and AVIF work. The
library shows every file in that folder. You can also press **Add wallpaper** in
the app, which copies the file into the folder.

Press **Set as wallpaper** to apply one. Video and GIF files play with
`mpvpaper`. Images use whatever tool you have installed.

## Shortcut, startup, config

The window has a **Settings** page for the shortcut and startup. The same
settings live in `~/.config/purrfect/config.json`:

```json
{
  "keybind": "SUPER ALT P",
  "autostart": true,
  "fit": "cover",
  "muted": true,
  "lastWallpaper": "/home/you/Pictures/wallpapers/file.mp4"
}
```

`autostart` writes `~/.config/autostart/purrfect.desktop`. The app then starts
hidden at login and re-applies your last wallpaper.

Wayland does not let an app grab a global key. On Hyprland, add the bind line to
your config, then run Purrfect once at login:

```
bind = SUPER ALT, P, exec, purrfect --toggle
```

The Settings page shows the exact line and has a copy button. On X11 the
shortcut works without a compositor bind.

## Commands

```bash
purrfect            # open the window
purrfect --hidden   # start in the background
purrfect --toggle   # show or hide the window of the running app
purrfect --version  # print the version
```

The `purrfect` command is a small script. It runs the AppImage directly. When
the system has no FUSE 2, it runs the AppImage unpacked instead.

## Build it yourself

```bash
npm install
npm start           # run from source
npm run dist:linux  # make dist/Purrfect-1.0.0.AppImage
```

The installer builds from source only when there is no release. A release is
faster to install, so make one:

```bash
git tag v1.0.0
git push origin v1.0.0
```

## Make a release

Build the AppImage, push a tag, then put the file on the release:

```bash
npm run dist:linux
git tag v1.0.1
git push origin v1.0.1
gh release create v1.0.1 dist/Purrfect-1.0.0.AppImage
```

`.github/workflows/release.yml` does these steps on every tag. A token with the
`workflow` scope must add that file: `gh auth refresh -s workflow`, then commit
and push it.

Install from a fork with the repo slug set:

```bash
PURRFECT_REPO=yourname/Purrfect bash scripts/install.sh
```

## Folders

```
~/Pictures/wallpapers                 wallpapers
~/.config/purrfect/config.json        settings
~/.config/autostart/purrfect.desktop  login entry
~/.local/share/purrfect               installed AppImage
```
