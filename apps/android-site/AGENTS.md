# Android app guidance

This directory contains the native Android client for the public «Жизнь самурая» website. Keep it separate from `apps/android-admin`; never add private admin screens or data here.

- Build native screens and use the website's public `/api/public/*` endpoints as the source of truth for prices, portfolio, reviews and homepage announcements.
- Send public lead and review submissions only to the existing website endpoints and preserve their consent, honeypot and validation fields.
- Keep the site URL in `config/mobile.json`; require HTTPS, do not add WebView, cleartext traffic, arbitrary JavaScript bridges or hard-coded production URLs.
- Public GET responses may be cached for offline reading. Never persist or automatically retry partially completed forms.
- Keep this app source-only in Amazi: `startCommand` and `previewUrl` unset, `showInToolbar` false and `shouldPublish` false.
- Preserve the app ID, brand assets and signing hygiene. Run `npm run check`; report source checks, Android compilation and on-device verification separately.
