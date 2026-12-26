# Application guidance

Read README.md and inspect the routes and native components before editing.

- Use Expo Router under `src/app`. Keep shared providers, the portal host and notifications in `src/app/_layout.tsx`. Add feature code under `src/features/<feature>` and shared hooks in `src/hooks`.
- Reuse the editable native kit from `@/components/ui`. Nest the kit's `Text` inside `Button`, `Badge` and `TabsTrigger`. Keep horizontal scrolling inside `Table`. Keep required markers beside their label text.
- Use Uniwind tokens in `src/index.css` and the native palette in `src/lib/theme.ts`. Use `Reveal` inside an `IOScrollView` for entrances. Keep primary controls immediately available.
- Reuse `@/lib/queryClient` and `@/lib/fetchJson`. Use absolute HTTPS URLs reachable from devices and forward cancellation signals. Keep secrets off the client.
- Preserve Expo web Preview. Use focused checks and format the changed files. Distinguish web and JavaScript exports from native builds and device verification. Preserve signing identities and native changes.
