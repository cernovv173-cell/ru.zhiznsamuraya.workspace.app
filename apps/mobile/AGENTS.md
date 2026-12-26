# Application guidance

Read README.md and inspect both platform projects before editing.

- Set the HTTPS website URL once in `config/mobile.json`. Android and iOS package the same file. Keep the website in its own app.
- Leave `startCommand` and `previewUrl` unset and both `showInToolbar` and `shouldPublish` false for the wrapper.
- Preserve HTTPS-only navigation, retry and back behavior. Only add permissions or a JavaScript bridge if a requested feature requires them.
- Run `npm run check` for source changes. Follow README.md for native builds. Check for JDK 17 and Android SDK 36 before Android compilation. iOS builds need macOS and Xcode.
- Preserve existing identifiers and signing identities. Keep signing credentials out of Git. Report source checks, native compilation and device verification separately.
