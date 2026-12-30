# Android application guidance

This directory contains the Android WebView wrapper for the public «Жизнь самурая» site. Keep the website in its own app; do not copy private admin screens into this wrapper.

- Set the HTTPS site URL only in `config/mobile.json` and keep local files, cleartext HTTP and arbitrary JavaScript bridges disabled.
- Register this directory as source only: leave `startCommand` and `previewUrl` unset, with `showInToolbar` and `shouldPublish` both false.
- Preserve Android back navigation, network retry, system insets and the configured app identity.
- Run `npm run check` for source changes. Before native compilation, verify JDK 17 and Android SDK 36; follow `README.md` for build commands.
- Keep signing credentials out of Git. Report source checks, native compilation and device verification separately.
