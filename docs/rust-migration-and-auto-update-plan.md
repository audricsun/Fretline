# Fretline: Electron → Rust/Tauri migration + GitHub Releases auto-update

Status: in progress — the Tauri 2 shell, Rust library backend, and updater plumbing
are implemented in this worktree under `src-tauri/`. The migration version is
`1.1.0-dev.0`; the Electron runtime and its build path have been removed.
Date: 2026-12-05
Scope: replace the Electron shell with Tauri 2 (Rust core), keep the existing React
renderer, and add signed auto-updates served from GitHub Releases.

## TL;DR

**Recommendation: migrate to Tauri 2 while keeping the React/VexFlow/Tone.js/alphaTab
renderer.** Replace the Electron main process and preload bridge with Rust commands,
then use `tauri-plugin-updater` with a static `latest.json` published on GitHub Releases.

This removes the Electron runtime and moves all privileged code to Rust without
rewriting the hardest parts of the app: music notation engraving, sample playback,
microphone pitch detection, and Guitar Pro/MIDI parsing.

Do **not** start with a fully native Rust UI (`egui`/`iced`). That is a multi-month
rewrite of the notation, audio, and file-format layers with little user-visible
benefit. If "Rust stack" means "no web UI at all", this plan changes substantially
(see [Decision needed](#decisions-needed-before-phase-0)).

Rough effort for the recommended path: **8–13 weeks for 1–2 engineers**, with a
30–50% buffer for Linux WebKitGTK and Guitar Pro parsing surprises.

If you need auto-update before the Tauri migration ships, add `electron-updater` to
the current Electron app as a stopgap. It will not migrate users to Tauri; a final
Electron release would need a custom bridge to download and launch the Tauri
installer. Only do that if the Tauri migration is more than ~3 months away.

## Current implementation status

Implemented in this worktree:

- `src-tauri/` Tauri 2 shell with Rust commands for the app info, library store,
  scan/import/remove, MIDI metadata, Guitar Pro metadata with a safe fallback,
  dialogs, folder opening, resource paths, microphone permission, and updater.
- Legacy-compatible app-data discovery (`fretline` / `Fretline`), stable folder
  IDs, and a one-time reader for an Electron `settings-export.json` produced by an
  older Electron build, so the Tauri build can import favorites, theme, playback
  settings, and per-track settings once.
- Renderer boundary in `src/renderer/src/lib/desktop.ts`; no Electron API calls
  remain in the renderer.
- Sample playback through Tauri's asset protocol, with `createUpdaterArtifacts`
  kept in `src-tauri/tauri.release.conf.json`.
- Updater check/download/install commands, Rust background checks, progress events,
  and an in-app update banner.
- Tauri release workflow and `scripts/generate-latest-json.mjs`.
- Tauri build targets in the Makefile and README; app version `1.1.0-dev.0`.

Validated locally on macOS arm64 so far:

- `pnpm dev` launches the Tauri + Vite app.
- Tauri's asset protocol serves the MP3 samples correctly; a dev probe decoded
  `A2.mp3` with `status=200`, `type=audio/mpeg`, and the expected duration.
- `pnpm tauri build --debug --bundles app` produces a signed debug bundle.
- A signed updater `.app.tar.gz` + `.sig` was generated with the release config.
- `cargo test --lib`, `cargo clippy --all-targets`, both TypeScript projects, and
  the Web build pass.
- The library scans the real 43-file collection, preserves Chinese GP track names,
  and includes files the Rust GP parser cannot read through the metadata fallback.
- An existing Electron profile's `settings-export.json` is imported once by the
  Tauri build; Electron is no longer part of this repository's build.
- Cross-playback matrix: **50 library tracks × 6 sounds = 300 combinations**, all
  parsed and produced measurable output. Failures: 0. The tested range included
  both MIDI and Guitar Pro, guitar and ukulele tab modes, and all six samplers
  (steel, electric, nylon, bass, ukulele, piano).

Still to validate before stable:

- Windows and Linux runtime/audio/microphone tests.
- Guitar Pro parser parity; files the Rust parser cannot read still appear in the
  library through the fallback and are rendered by alphaTab in the renderer.
- Replace the updater public-key placeholder and configure CI signing secrets.
- Verify the Electron→Tauri settings bridge on a real Electron profile.

---

## 1. Why Tauri 2 is the right shell

| Option                                           | What changes                                                         | Effort       | Risk        | Verdict         |
| ------------------------------------------------ | -------------------------------------------------------------------- | ------------ | ----------- | --------------- |
| **Tauri 2 + existing React renderer**            | Electron main/preload become Rust commands; UI stays React           | 8–13 weeks   | Medium      | **Recommended** |
| Tauri 2, then move audio/pitch/parsers into Rust | Same as above, progressively fewer JS runtime dependencies           | +4–10 weeks  | Medium/high | Optional later  |
| Dioxus/Leptos desktop                            | Rust UI framework, but still a WebView; rewrite all React components | 3–4 months   | High        | Not worth it    |
| `egui`/`iced` native                             | Rewrite UI, notation, audio, parsing, file pickers                   | 6–12+ months | Very high   | Not recommended |

Tauri 2 uses the system WebView: WKWebView on macOS, WebView2 on Windows, and
WebKitGTK 4.1 on Linux. It is not Chromium, so the main migration risk is not the
Rust backend — it is proving that the existing Web Audio, microphone, canvas/SVG,
and alphaTab code behaves consistently in all three WebViews.

The current app already has the right shape for this migration:

- `src/main/index.ts` is 909 lines of privileged code: filesystem, library store,
  scanning, MIDI/Guitar Pro inspection, dialogs, custom protocol, microphone
  permission, and window lifecycle. This is exactly what Rust should own.
- `src/preload/index.ts` is a 31-line typed bridge. It can be replaced by a thin
  TypeScript wrapper around Tauri `invoke`.
- The renderer is where the product value lives: 8k lines of React, VexFlow,
  Tone.js, alphaTab, and the pitch detector. Keep it.

---

## 2. Current architecture and migration surface

| Current file/module                    | Lines | Target                                                            | Disposition                        |
| -------------------------------------- | ----: | ----------------------------------------------------------------- | ---------------------------------- |
| `src/main/index.ts`                    |   909 | `src-tauri/src/commands/`, `library/`, `protocol.rs`, `window.rs` | Port to Rust                       |
| `src/preload/index.ts`                 |    31 | `src/renderer/src/lib/desktop.ts`                                 | Replace with Tauri invoke wrappers |
| `src/shared/types.ts`                  |    83 | `src-tauri/src/model.rs` + generated TS                           | Share types via `specta`/`ts-rs`   |
| `src/shared/difficulty.ts`             |    67 | `src-tauri/src/difficulty.rs`                                     | Port + golden tests                |
| `src/renderer/src/lib/score.ts`        |   995 | unchanged                                                         | Keep alphaTab + `@tonejs/midi`     |
| `src/renderer/src/lib/notation.ts`     |   371 | unchanged                                                         | Keep VexFlow                       |
| `src/renderer/src/lib/audio.ts`        |   369 | unchanged initially                                               | Keep Tone.js; spike WebKitGTK      |
| `src/renderer/src/lib/listener.ts`     |   285 | unchanged initially                                               | Keep Web Audio/YIN; spike mic      |
| `src/renderer/src/components/*`        |   ~3k | unchanged                                                         | Keep React/lucide                  |
| `src/renderer/src/App.tsx`             |  1181 | mostly unchanged                                                  | Replace `window.api` calls         |
| `resources/samples`, `resources/demos` |     — | `bundle.resources`                                                | Bundle as resources                |
| `.github/workflows/release.yml`        |   187 | new Tauri release workflow                                        | Rewrite build/release jobs         |

The main process responsibilities to port:

1. App paths: user data, home, resources, packaged vs dev.
2. Library store: `library.json`, atomic writes, legacy compatibility.
3. Folder discovery, recursive scan, natural sort, extension filtering.
4. MIDI metadata/difficulty inspection.
5. Guitar Pro metadata/difficulty inspection.
6. Import/remove files, copy into app data, dialogs, open folder.
7. Demo manifest and bundled demo difficulty cache.
8. `fretline://samples/...` protocol for audio samples.
9. Microphone permission preflight (macOS).
10. Single-instance lock, window creation, external link handling, about panel.
11. Screenshot helper used by `pnpm screenshot` (dev only).

---

## 3. Target architecture

```text
┌──────────────────────────────────────────────────────────────┐
│ React renderer (mostly unchanged)                            │
│ App.tsx, Sidebar, ScoreView, VexFlow, Tone.js, alphaTab,     │
│ YIN pitch detector, theme/localStorage UI                    │
└───────────────────────────┬──────────────────────────────────┘
                            │ src/renderer/src/lib/desktop.ts
                            │ typed invoke() / event listeners
┌───────────────────────────▼──────────────────────────────────┐
│ Tauri 2 Rust core                                            │
│                                                              │
│ commands/                                                    │
│   app_info, library_list, library_read, library_import...    │
│   update_check, update_download, update_install              │
│                                                              │
│ services/                                                    │
│   paths, store, scan, inspect_midi, inspect_guitarpro,       │
│   resources/protocol, updater, legacy_migration              │
│                                                              │
│ plugins: dialog, opener, single-instance, process, updater   │
└───────────────────────────┬──────────────────────────────────┘
                            │
                OS filesystem, app data, system WebView
```

Suggested Rust crates:

- `tauri` 2, `tauri-plugin-dialog`, `tauri-plugin-opener`,
  `tauri-plugin-single-instance`, `tauri-plugin-process`,
  `tauri-plugin-updater`, `tauri-plugin-log`
- `tokio` (fs + spawn_blocking), `serde`, `serde_json`, `thiserror`
- `walkdir` or `ignore`, `natord`, `sha1`, `uuid`
- `midly` for MIDI metadata
- `guitarpro` (and/or another parser) for Guitar Pro metadata
- `directories` or Tauri path APIs for legacy-compatible app data paths
- `specta` + `tauri-specta`, or `ts-rs`, to generate TypeScript types from Rust

Suggested frontend tooling:

- plain Vite instead of `electron-vite`
- `@tauri-apps/api` and plugin JS packages only where needed
- Vitest for existing pure logic and the new `desktop.ts` boundary

---

## 4. Migration principles

1. **Strangler pattern, not a big bang.** Keep Electron working on `main` while
   `src-tauri` is developed on a feature branch. Both shells should be able to run
   the same renderer during the transition.
2. **Keep the expensive renderer code.** VexFlow, Tone.js, alphaTab, and the YIN
   detector are not the problem. Replacing them in Rust is a separate, optional
   project.
3. **Put a typed boundary in front of Electron now.** Introduce
   `src/renderer/src/lib/desktop.ts` before Tauri exists. Replace every
   `window.api` call with this module. Then the Tauri implementation is one file,
   not a refactor scattered across the UI.
4. **Preserve stable IDs and user data.** Existing library IDs are derived from
   file paths and UUIDs. Favorites, play history, and per-track settings are keyed
   by those IDs. Do not change the ID scheme during migration.
5. **Golden tests before porting behavior.** Capture the current Electron output
   for a fixture set (library entries, difficulty stars, parsed score JSON) and
   compare the Rust/Tauri implementation against it.
6. **No Node sidecar.** If a Rust parser cannot match alphaTab, parse Guitar Pro
   metadata in the renderer (where alphaTab already lives) and cache it through a
   Tauri command. Do not reintroduce a Node process.
7. **Updater signing is not OS code signing.** Tauri's minisign key protects update
   integrity. Apple/Windows signing protects the installer and the user experience.
   Plan for both.

---

## 5. Phased plan

### Phase 0 — Feasibility spikes and go/no-go gates (1–2 weeks)

Build a throwaway Tauri 2 shell that loads the existing Vite renderer. Do not port
the whole backend yet. The goal is to discover platform blockers early.

**Spike A — WebView feature parity**

- VexFlow score rendering and measure hit-testing.
- alphaTab Guitar Pro import in the renderer (including any worker/WASM assets).
- Tone.js sample loading and playback from bundled resources.
- Metronome timing and transport sync.
- `getUserMedia` microphone capture and the YIN detector.
- Test on macOS (arm64 + Intel if available), Windows 11, Ubuntu 22.04/24.04.

**Spike B — Guitar Pro parsing parity**

- Build a small corpus of `.gp3/.gp4/.gp5/.gpx/.gp` files.
- Compare alphaTab metadata with the Rust candidate parser: BPM, duration, key,
  time signature, note count, capo, authored-position flag, track name, difficulty
  inputs.
- If parity is poor for `.gp` (GP7/8), choose the fallback: parse metadata in the
  renderer on demand and cache it in Rust.

**Spike C — Auto-update end-to-end**

- Generate a Tauri signing key.
- Build two versions of a test app.
- Serve a local `latest.json` + artifact over localhost.
- Update macOS, Windows, and Linux test builds.
- Verify signature rejection, offline behavior, and relaunch behavior.

**Gate:** if Linux audio/microphone or Guitar Pro parity is unacceptable, decide the
fallback before committing to the rest of the plan:

- convert samples to a WebKitGTK-safe format, or move playback to Rust;
- parse GP metadata in the renderer and cache it in Rust;
- narrow supported Linux distributions or keep Linux on Electron longer.

**Deliverables:** spike findings, performance numbers, go/no-go note, updated risk
list.

### Phase 1 — Decouple the renderer from Electron (1 week)

- Add `src/renderer/src/lib/desktop.ts` with the same shape as the current
  `GuitarCoachApi` (`app.info`, `library.*`, `media.*`, `pathForFile`, `platform`).
- Replace all `window.api.*` calls with `desktop.*`.
- Add a `settings.ts` abstraction for the current `localStorage` keys (see
  [Data migration](#7-data-migration)).
- Add Vitest coverage for `score.ts`, `difficulty.ts`, `fingering.ts`, and
  `notation.ts` helpers where practical.
- Capture Electron golden outputs for a fixture library so the Rust port can be
  compared.

**Exit criteria:** Electron still runs unchanged, but the renderer no longer talks
to Electron APIs directly.

### Phase 2 — Port the Electron main process to Rust (2–3 weeks)

Create `src-tauri/` and implement the commands behind `desktop.ts`.

Suggested module layout:

```text
src-tauri/src/
  main.rs
  state.rs
  error.rs
  model.rs              # LibraryEntry, MidiFolderInfo, ...
  commands/
    app.rs
    library.rs
    media.rs
    updater.rs
  library/
    store.rs            # library.json, atomic writes
    scan.rs             # folder discovery, walkdir, natural sort
    inspect.rs          # dispatch by extension
    midi.rs             # midly-based metadata + difficulty
    guitarpro.rs        # GP metadata + difficulty
    demos.rs            # bundled demo manifest
    ids.rs              # stable sha1(path)[:16] IDs
  paths.rs              # legacy-compatible app data + resources
  protocol.rs           # sample/resource serving
  migration.rs          # Electron data import
```

Important details:

- Use `#[serde(rename_all = "camelCase")]` on models so the TS boundary stays
  unchanged.
- Use atomic writes for `library.json` (write temp + rename) and keep the existing
  JSON schema.
- Preserve `LIBRARY_METADATA_VERSION = 3` initially; bump only when inspection
  logic changes.
- Keep the same folder discovery order and depth limit (4 levels).
- Keep the same natural sort and dotfile skipping.
- Keep the same ID scheme: `folder-<sha1(path)[:16]>` and `import-<uuid>`.
- Run CPU-heavy parsing in `spawn_blocking`; do not block the Tauri event loop.
- Return serializable errors; keep the frontend `cleanError` behavior.
- For `library:read`, return `tauri::ipc::Response` (raw bytes) so the frontend
  receives an `ArrayBuffer`. A plain `Vec<u8>` return is JSON-serialized as an
  array of numbers and is far too slow for MIDI/Guitar Pro files.
- Add Tauri capabilities for only the commands/plugins actually used.

**Exit criteria:** Tauri app can list, scan, import, remove, read, and open the
library with the same entries as Electron for the fixture set.

### Phase 3 — Renderer and runtime parity (1–2 weeks)

- Switch from `electron.vite.config.ts` to a plain `vite.config.ts`.
- Replace preload types with `desktop.ts` types generated from Rust.
- Replace sample URLs with a cross-platform asset URL helper
  (`convertFileSrc`/asset protocol) or a registered `fretline` protocol.
  Update the CSP for the chosen scheme.
- Port drag-and-drop. Tauri delivers dropped file paths through its drag-drop event;
  HTML5 `File` objects do not expose full paths.
- Replace `dialog.showOpenDialog` with `tauri-plugin-dialog`.
- Replace `shell.openPath` / `shell.openExternal` with `tauri-plugin-opener`.
- Replace single-instance lock with `tauri-plugin-single-instance`.
- Implement macOS `NSMicrophoneUsageDescription` and any required microphone
  entitlement. Remove the Electron `systemPreferences` preflight unless testing
  shows WKWebView does not prompt correctly.
- Match the window chrome: hidden inset title bar, traffic-light position, minimum
  size, background color, and external-link policy.
- Replace the screenshot helper with a dev-only script or accept a manual
  screenshot workflow.
- Run the smoke matrix on all three platforms and record any WebView differences.

**Exit criteria:** feature parity checklist passes on macOS, Windows, and Linux.

### Phase 4 — Packaging and signing (1–2 weeks)

- Configure `bundle.targets`: macOS `dmg` + `app`, Windows `nsis`, Linux
  `AppImage` + `deb`.
- Bundle `resources/samples` and `resources/demos`.
- Add macOS `Info.plist` entries: microphone and documents-folder usage strings.
- Decide the macOS signing path:
  - short term: ad-hoc (`signingIdentity: "-"`) like today;
  - before stable auto-update: Developer ID Application + notarization.
- Windows: use per-user NSIS install (`installMode: "currentUser"` equivalent) so
  updates do not require elevation; add Authenticode if budget allows.
- Linux: keep AppImage as the primary auto-update target and `.deb` as a manual
  install/fallback.
- Update the Makefile, README, and release notes for Tauri commands.

**Exit criteria:** installers build in CI for all four target combinations and
launch cleanly.

### Phase 5 — Auto-update (1–2 weeks)

Implement the updater as described in [section 6](#6-auto-update-design).

**Exit criteria:** an installed N-1 build updates to N on macOS arm64/x64, Windows
x64, and Linux x64, with signature verification and a clean relaunch.

### Phase 6 — Data migration and beta (1–2 weeks)

- Detect legacy Electron app-data directories and import `library.json` and the
  `midi/` folder.
- Export/import the renderer's `localStorage` settings from the last Electron build
  (or read a JSON export produced by it).
- Run a beta channel with real users and collect update/launch failures.
- Keep Electron builds available for one or two stable Tauri releases.

**Exit criteria:** a real user can move from Electron to Tauri without losing
library entries, favorites, play history, theme, or per-track settings.

### Phase 7 — Stable rollout (1 week)

- Publish the stable Tauri release.
- Make the Tauri build the default download.
- Keep the Electron release notes pointing to the migration instructions.
- After 1–2 stable Tauri releases, archive the Electron build path and remove
  `electron`, `electron-builder`, and `electron-vite` from the repo.

---

## 6. Auto-update design

### 6.1 Pieces

**Confirmed:** Tauri's official first-party updater plugin supports exactly this
flow. The current `tauri-plugin-updater` (2.14.x) explicitly supports a static
GitHub Release endpoint such as
`https://github.com/user/repo/releases/latest/download/latest.json`.

- **Tauri updater plugin** in the Rust core.
- **Static `latest.json`** attached to each GitHub Release.
- **Minisign keypair**: private key in CI secrets, public key in
  `tauri.conf.json`.
- **GitHub Actions matrix**: build each target, sign the updater artifact, upload
  it, then publish one complete release.
- **UI**: non-blocking update banner, progress, release notes, restart prompt.

Use a Rust-driven updater rather than calling the JS plugin directly. The check
should not depend on the WebView being ready, and it avoids CSP/CORS concerns.

Background checks are deliberately silent. A missing/invalid release manifest
(`ReleaseNotFound`) is treated as "no update" rather than a user-facing error.
Diagnostics are appended to `updater.log` in the app data directory (for example
`~/Library/Application Support/fretline/updater.log` on macOS). The current
`v1.0.6` release predates the Tauri updater and has no `latest.json`; the first
Tauri release must include it before updates become live.

Minimal Rust shape:

```rust
use tauri_plugin_updater::{Update, UpdaterExt};

pub async fn check_for_update(app: &tauri::AppHandle) -> Result<Option<Update>, String> {
    let updater = app.updater().map_err(|error| error.to_string())?;
    updater.check().await.map_err(|error| error.to_string())
}

// `download` verifies the minisign signature before returning bytes;
// `install` verifies again before replacing the app.
pub async fn download_and_install(
    update: Update,
    on_progress: impl FnMut(usize, Option<u64>) + 'static,
) -> Result<(), String> {
    update
        .download_and_install(on_progress, || {})
        .await
        .map_err(|error| error.to_string())
}
```

Operational facts:

- The updater fetches `latest.json` directly from the release asset, not the
  GitHub API, so a public repo does not hit the API rate limit and needs no token.
- `download` and `install` verify the signature against the embedded public key.
  A tampered artifact is rejected before installation.
- There are no delta updates: each update downloads the full bundle. With the
  current ~19 MB sample library, expect a several-tens-of-MB download per update.
- The updater only updates apps that already contain the Tauri updater. An existing
  Electron install will not be auto-upgraded into Tauri; that requires a one-time
  manual install or a custom Electron→Tauri bridge release.

**Local validation (2026-12-05):** a minimal Tauri 2.13.0 app using
`tauri-plugin-updater` 2.14.1 on macOS arm64 generated a signed `.app.tar.gz` and
`.sig`. A 0.1.0 build read a local `latest.json` advertising 0.2.0, downloaded the
artifact, and passed signature verification. Flipping one byte in the artifact made
verification fail with `The signature verification failed`. This confirms update
detection, download, and artifact verification. Full install/relaunch and the
Windows/Linux matrix still belong in the Phase 0 spike.

### 6.2 Signing keys

```bash
pnpm tauri signer generate -w ~/.tauri/fretline.key
```

- Put the public key in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`),
  or inject it into the generated CI release config.
- Put the private key and password in GitHub Actions secrets:
  `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
- Put the public key in `TAURI_UPDATER_PUBKEY` so the release workflow can generate
  the `createUpdaterArtifacts` config without committing a key.
- Back up the private key offline. **If it is lost, existing installs cannot update
  again** without a manual reinstall. A key rotation only works if the old key is
  still available to sign the bridge release that embeds the new public key.
- The updater signature is separate from Apple/Windows code signing. You need both
  for a polished release.
- `createUpdaterArtifacts: true` makes release builds require the private key. Keep
  `tauri dev` key-free; set the key only in CI or in a local release environment.

### 6.3 Tauri configuration sketch

```json
{
  "productName": "Fretline",
  "version": "1.1.0",
  "identifier": "studio.fretline.app",
  "bundle": {
    "createUpdaterArtifacts": true,
    "targets": ["dmg", "app", "nsis", "appimage", "deb"],
    "resources": {
      "resources/samples": "samples",
      "resources/demos": "demos"
    },
    "macOS": {
      "signingIdentity": "-"
    },
    "windows": {
      "nsis": {
        "installMode": "currentUser"
      }
    },
    "linux": {
      "appimage": {},
      "deb": {}
    }
  },
  "plugins": {
    "updater": {
      "pubkey": "CONTENT_OF_PUBLIC_KEY",
      "requireSignedVersion": true,
      "endpoints": ["https://github.com/audricsun/Fretline/releases/latest/download/latest.json"],
      "windows": {
        "installMode": "passive"
      }
    }
  }
}
```

Add `updater:default` and `process:allow-restart` to
`src-tauri/capabilities/default.json` if the frontend ever needs to call the
updater directly. Prefer exposing only your own Rust commands.

### 6.4 `latest.json` manifest

Tauri validates the entire manifest before checking the version, so include every
platform you ship. A complete file looks like this:

```json
{
  "version": "1.1.0",
  "notes": "What changed in this release.",
  "pub_date": "2026-12-05T12:00:00Z",
  "platforms": {
    "darwin-aarch64-app": {
      "signature": "contents of Fretline_1.1.0_aarch64.app.tar.gz.sig",
      "url": "https://github.com/audricsun/Fretline/releases/download/v1.1.0/Fretline_1.1.0_aarch64.app.tar.gz"
    },
    "darwin-x86_64-app": {
      "signature": "contents of Fretline_1.1.0_x64.app.tar.gz.sig",
      "url": "https://github.com/audricsun/Fretline/releases/download/v1.1.0/Fretline_1.1.0_x64.app.tar.gz"
    },
    "linux-x86_64-appimage": {
      "signature": "contents of Fretline_1.1.0_amd64.AppImage.sig",
      "url": "https://github.com/audricsun/Fretline/releases/download/v1.1.0/Fretline_1.1.0_amd64.AppImage"
    },
    "linux-x86_64-deb": {
      "signature": "contents of Fretline_1.1.0_amd64.deb.sig",
      "url": "https://github.com/audricsun/Fretline/releases/download/v1.1.0/Fretline_1.1.0_amd64.deb"
    },
    "windows-x86_64-nsis": {
      "signature": "contents of Fretline_1.1.0_x64-setup.exe.sig",
      "url": "https://github.com/audricsun/Fretline/releases/download/v1.1.0/Fretline_1.1.0_x64-setup.exe"
    }
  }
}
```

Key rules:

- The updater looks up `{os}-{arch}-{installer}` first, then falls back to
  `{os}-{arch}` (`darwin-aarch64`, `linux-x86_64`, etc.). If you ship only one
  bundle type per OS, the generic key is enough. If you ship both AppImage and
  `.deb`, include **both** `linux-x86_64-appimage` and `linux-x86_64-deb`;
  a generic key would make one of them try to install the wrong artifact.
- `requireSignedVersion: true` binds the signed artifact to the version advertised
  in `latest.json`. Enable it from the first release; it prevents a tampered
  manifest from pairing a newer version number with an older signed artifact.

- macOS updater artifact is the `.app.tar.gz`, **not** the `.dmg` or `.zip`.
- Windows updater artifact is the NSIS `-setup.exe` (or MSI if you choose MSI).
- Linux updater artifact is the `.AppImage`; `.deb` support exists in newer updater
  plugin versions but must be tested on the target distributions.
- `signature` is the _contents_ of the `.sig` file, not a path or URL.
- Do not hard-code asset filenames in the app. Generate URLs from actual CI output.
- Publish the release only after `latest.json` and every referenced artifact are
  uploaded. A draft release is invisible to `/releases/latest`.
- Do not overwrite updater artifacts on an existing tag. Versioned, immutable
  assets avoid CDN caching and signature/version confusion; publish a new version
  instead.

### 6.5 Release workflow changes

The current workflow builds four artifact sets in parallel and publishes one
release. Keep that structure:

1. **Build jobs** (macOS arm64, macOS x64, Linux x64, Windows x64):
   - install Rust + frontend dependencies;
   - write `tauri-release.generated.json` from `TAURI_UPDATER_PUBKEY` and run
     `pnpm tauri build` with `TAURI_SIGNING_PRIVATE_KEY`;
   - upload installers **and** updater artifacts (`.app.tar.gz`, `.AppImage`,
     `-setup.exe`) plus their `.sig` files.
2. **Release job**:
   - download all artifacts;
   - verify the tag matches `package.json`, `src-tauri/tauri.conf.json`, and
     `src-tauri/Cargo.toml`;
   - generate `latest.json` from the actual file names and `.sig` contents;
   - create a **draft** GitHub Release, upload all assets, then publish it;
   - fail if any expected platform asset or signature is missing.

Using `tauri-apps/tauri-action@v1` per matrix job is possible, but this repo already
assembles one release from four jobs. A final manifest-generation job is easier to
reason about and avoids four jobs racing to write `latest.json`. If you do use
`tauri-action`, set `updaterJsonPreferNsis: true` for Windows and ensure only one job
owns the final `latest.json`.

Add a small, tested script, e.g. `scripts/generate-latest-json.mjs`, so manifest
generation is not fragile inline shell.

### 6.6 App update UX

Recommended flow:

- Check 10 seconds after startup, then every 6 hours.
- Skip checks in development builds.
- If an update exists, show a non-blocking banner or settings row:
  "Fretline 1.1.0 is available", release notes, "Download" / "Later".
- Default to downloading in the background after the user accepts (or automatically,
  if you want a more aggressive policy), with a progress indicator.
- When ready, offer "Restart now" and "Install on quit".
- On Windows, Tauri exits the app automatically during install; save settings
  before starting the install. On macOS/Linux, install and relaunch.
- If the install fails (read-only location, permission denied, signature error),
  show the error and a link to the release page.
- Add a "Check for updates" button in settings and show the current version,
  channel, and last check time.

Rust command/event surface:

```text
update_check() -> UpdateInfo | null
update_download() -> progress events
update_install() -> restart/quit
events: update://available, update://progress, update://ready, update://error
```

### 6.7 Platform-specific notes

| Platform    | Updater artifact  | Install location / caveat                                                                                                                                                     |
| ----------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS arm64 | `*.app.tar.gz`    | Must be in a writable location; `/Applications` may require elevation. Ad-hoc signing works for integrity but notarization is strongly recommended before stable auto-update. |
| macOS x64   | `*.app.tar.gz`    | Same. Keep the Intel build separate unless you switch to a universal binary.                                                                                                  |
| Windows x64 | NSIS `-setup.exe` | Use per-user install to avoid UAC. Tauri exits the app before installing. Authenticode avoids SmartScreen warnings but is not required for updater signature verification.    |
| Linux x64   | `*.AppImage`      | AppImage must be writable and `$APPIMAGE` must point at it. If the user installed via `.deb`, either test newer updater deb support or fall back to opening the release page. |

Other notes:

- **macOS Gatekeeper:** an ad-hoc signed app can still trigger the
  "unidentified developer" flow on first install. The updater itself verifies the
  Tauri signature, but a notarized Developer ID build is the reliable long-term
  answer.
- **Windows install mode:** set NSIS to current-user and updater to `passive` for a
  quiet, no-UAC update. A per-machine install will require elevation.
- **Linux AppImage:** if the app is launched from a read-only path, self-update
  cannot replace it. Detect this and show a manual-download message.
- **Linux `.deb`:** do not promise automatic `.deb` updates until you have tested
  the exact updater plugin version on Ubuntu/Debian. AppImage is the safe default.

### 6.8 Channels and rollback

- **Stable:** `releases/latest/download/latest.json` (only non-prerelease releases
  are returned by `latest`).
- **Beta:** use a separate endpoint, e.g. a rolling `beta` release asset or a
  static host. Do not rely on `/releases/latest` for prereleases.
- **Rollback:** Tauri normally only installs versions greater than the current one.
  For an emergency rollback, publish a new higher version containing the old code.
  Alternatively, use a custom version comparator behind an explicit admin/flag path;
  do not enable downgrades globally.
- **Staged rollout:** GitHub static manifests cannot target a percentage. Use the
  beta channel, smoke tests, then promote. If percentage rollout becomes a
  requirement, move the endpoint to a dynamic update server or CDN that returns
  `204 No Content` or a per-user manifest.

### 6.9 Updater test plan

Automated:

- Manifest parser: missing platform, bad signature, bad SemVer, bad date, incomplete
  release.
- Version comparison: older/equal/newer, prerelease ordering.
- Legacy data migration: fixture app-data directories.
- Library inspection parity: MIDI and Guitar Pro fixtures.
- Release script: generate `latest.json`, verify URLs and signatures.

Manual, per platform:

- N-1 → N update, including relaunch and library load.
- Fresh install → update.
- Offline check.
- Corrupted/tampered artifact → signature rejected.
- Interrupted download → retry.
- Read-only install location → clear error.
- Update while playing audio → no crash, settings saved.
- Second instance during update → single-instance behavior.
- macOS Intel and Apple Silicon; Windows 10/11; Ubuntu 22.04/24.04.

### 6.10 Security checklist

- [ ] Updater artifacts are signed and the public key is pinned in the app.
- [ ] HTTPS is enforced; never enable insecure transport in production.
- [ ] Release job has `contents: write`; build jobs do not.
- [ ] Stable releases are protected by a GitHub environment/reviewer if possible.
- [ ] Tag protection prevents moving/deleting release tags.
- [ ] Private signing keys live only in secret storage and an offline backup.
- [ ] `latest.json` is published atomically after all assets.
- [ ] Old releases are retained for rollback and support.
- [ ] CI verifies tag/version consistency across `package.json`, `tauri.conf.json`,
      and `Cargo.toml`.
- [ ] Actions are pinned to versions or SHAs; dependency audits are run.

---

## 7. Data migration

This is easy to underestimate. The Tauri app must not look like a fresh install to
existing users.

### 7.1 App data

Electron's `app.getPath('userData')` is roughly:

- macOS: `~/Library/Application Support/Fretline` (or `fretline`)
- Windows: `%APPDATA%\Fretline`
- Linux: `~/.config/Fretline`

Tauri's default `app_data_dir()` uses the bundle identifier and may resolve to a
different directory (e.g. `~/Library/Application Support/studio.fretline.app`).
On Linux, Tauri's data dir is usually `~/.local/share/...` while Electron uses
`~/.config/...`, so resolve the legacy path explicitly instead of using
`app_data_dir()` blindly. In Rust, resolve a legacy-compatible root:

1. If a Tauri/legacy-compatible `Fretline` directory exists, use it.
2. Otherwise, detect both `Fretline` and `fretline` variants.
3. Otherwise, create the new data directory.

Migrate/keep in place:

- `library.json`
- `midi/` imported files
- any user-selected music folder path stored in `library.json`

Keep IDs stable so favorites, play history, and per-track settings continue to
match.

### 7.2 Renderer settings

The renderer stores these keys in `localStorage`:

- `fretline:v1:favorites`
- `fretline:v1:last-played`
- `fretline:v1:library-prefs`
- `fretline:v1:score-zoom`
- `fretline:v1:tab-text-scale`
- `fretline:v1:theme`
- `fretline:v1:tuner-instrument`
- `fretline:v1:track-settings:<id>`
- `fretline:v2:metronome`
- `fretline:v2:speed`
- `fretline:v2:volume`
- `fretline:v4:arrangement`
- `fretline:v4:arrangement-chosen`
- `fretline:v4:instrument`
- `fretline:v4:instrument-chosen`

Tauri WebView storage is separate from Electron's Chromium profile, so this data
will not appear automatically. Options:

- **Recommended:** in the final Electron release, export these keys to
  `settings-export.json` in the app-data directory. On first Tauri launch, import
  them into the new WebView's `localStorage` (or a Rust-owned `settings.json`).
- **Interim:** keep the keys in `localStorage` and write one migration function in
  `desktop.ts` that runs before the app renders.
- **Long term:** move settings ownership to Rust (`settings.json`) so future WebView
  changes do not lose user preferences.

---

## 8. Risks and mitigations

| Risk                                         | Impact   | Mitigation                                                                                         |
| -------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------- |
| Linux WebKitGTK audio/microphone differences | High     | Phase 0 spike; test MP3/WAV decode, latency, PipeWire; fallback to WAV assets or a Rust audio path |
| Guitar Pro Rust parser parity                | High     | Corpus test; fallback to alphaTab metadata in the renderer with a Rust cache                       |
| macOS ad-hoc signing/Gatekeeper              | High     | Developer ID + notarization before stable auto-update; test update from `/Applications`            |
| Windows SmartScreen/UAC                      | Medium   | Per-user NSIS; Authenticode; test silent/passive install                                           |
| Linux AppImage read-only location            | Medium   | Detect `$APPIMAGE` and writability; show manual download                                           |
| `.deb` auto-update uncertainty               | Medium   | Treat AppImage as primary; test deb or link to release page                                        |
| Data/localStorage migration loss             | High     | One-time export from final Electron build; fixture tests                                           |
| Updater private key loss                     | Critical | Offline backup; document key rotation; never commit key                                            |
| Draft/incomplete release served as latest    | High     | Atomic publish: draft → upload → manifest → publish                                                |
| GitHub private-repo auth                     | Medium   | Keep repo public or proxy releases; do not embed tokens                                            |
| WebView rendering/perf regressions           | Medium   | Screenshot/diff tests, smoke matrix, beta channel                                                  |
| Build time/cache                             | Low      | Rust cache, pnpm cache, matrix parallelization                                                     |

---

## 9. Acceptance criteria

Feature parity:

- [ ] Library scan, folder selection, rescan, import, remove, open folder.
- [ ] MIDI and Guitar Pro metadata, difficulty stars, authored tab/capo/tuning.
- [ ] Score + tab rendering, zoom, tab text scale, themes.
- [ ] Playback, tempo, metronome, volume, loop, scrub, seek.
- [ ] Tuner, Auto Follow, microphone permission.
- [ ] Keyboard shortcuts, settings, about/version.
- [ ] Drag-and-drop import.
- [ ] Demo library works on a clean machine with no user files.

Migration:

- [ ] Existing library entries, imported files, favorites, play history, settings,
      and per-track settings survive.
- [ ] Stable IDs are unchanged.

Release/update:

- [ ] macOS arm64/x64, Windows x64, Linux x64 installers build from CI.
- [ ] N-1 → N update works on every platform.
- [ ] `latest.json` includes every bundle-specific target (AppImage and `.deb`, NSIS, macOS `.app`).
- [ ] Tampered artifact or mismatched signed version is rejected.
- [ ] Offline and read-only install failures are handled gracefully.
- [ ] No Electron runtime remains in the shipped bundle.

Performance:

- [ ] Startup, memory, and binary size are measured against Electron.
- [ ] Audio latency and metronome drift are acceptable on all platforms.
- [ ] Scanning a large library does not block the UI.

---

## 10. Suggested first PRs

1. `docs/`: this plan + spike checklist.
2. `src/renderer/src/lib/desktop.ts`: typed Electron bridge implementation with no
   behavior change; replace `window.api` call sites.
3. `src-tauri/`: scaffold Tauri 2 with the existing Vite renderer; dev window only.
4. `src-tauri/src/paths.rs` + `migration.rs`: legacy app-data detection and tests.
5. `src-tauri/src/library/*`: store, scan, IDs, MIDI inspection; golden tests.
6. `src-tauri/src/library/guitarpro.rs`: parser spike + parity report.
7. `src/renderer`: sample URL helper and asset protocol; audio/mic smoke test.
8. `src-tauri/src/commands/*`: full library command surface; Tauri feature parity.
9. `.github/workflows/release.yml`: Tauri build matrix + draft release.
10. `src-tauri/src/updater.rs` + UI banner: update check/download/install.
11. `scripts/generate-latest-json.mjs`: tested manifest generator.
12. Beta release + data migration validation; then remove Electron.

---

## 11. Decisions needed before Phase 0

1. **What does "Rust stack" mean?** Tauri (Rust core, existing React UI) is the
   recommended path. A fully native Rust UI (`egui`/`iced`) is a different,
   much larger project. If native widgets are required, stop and write a separate
   plan.
2. **Is there an installed Electron user base?** If yes, decide whether to ship a
   one-time migration bridge or require a manual download. The current app has no
   auto-updater, so a manual one-time switch may be acceptable.
3. **Code-signing budget?** Apple Developer ($99/year) and a Windows
   Authenticode certificate are strongly recommended for reliable auto-updates and
   a warning-free install.
4. **Linux support policy?** Is AppImage auto-update enough, or must `.deb` users
   self-update? This affects the updater matrix and support docs.
5. **Beta channel?** Recommended for a migration of this size, but it adds a second
   release path and endpoint.
6. **Minimum OS versions and Linux distributions?** These determine WebKitGTK
   versions and the test matrix.

---

## Appendix A — Electron → Tauri API mapping

| Electron                              | Tauri equivalent                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `app.getVersion()`                    | `app.package_info().version` / `getVersion()`                                 |
| `app.getPath('userData')`             | custom legacy-compatible path via `directories`/Tauri paths                   |
| `app.getPath('home')`                 | `app.path().home_dir()`                                                       |
| `app.getPath('appData')`              | `app.path().data_dir()`                                                       |
| `app.isPackaged`                      | `cfg!(not(debug_assertions))` or resource resolution                          |
| `process.resourcesPath`               | `app.path().resource_dir()`                                                   |
| `ipcMain.handle`                      | `#[tauri::command]` + `invoke`                                                |
| `contextBridge` / preload             | `src/renderer/src/lib/desktop.ts` wrappers                                    |
| `dialog.showOpenDialog`               | `tauri-plugin-dialog`                                                         |
| `shell.openPath`                      | `tauri-plugin-opener`                                                         |
| `shell.openExternal`                  | `tauri-plugin-opener` with https validation                                   |
| `app.requestSingleInstanceLock`       | `tauri-plugin-single-instance`                                                |
| `protocol.handle('fretline')`         | `register_uri_scheme_protocol` or asset protocol                              |
| `systemPreferences.askForMediaAccess` | `getUserMedia` + `NSMicrophoneUsageDescription` (or native AVFoundation call) |
| `webUtils.getPathForFile`             | Tauri drag-drop event paths + dialog plugin                                   |
| `BrowserWindow.capturePage`           | dev-only screenshot flow / platform screenshot tool                           |
| `electron-updater`                    | `tauri-plugin-updater`                                                        |

## Appendix B — Data migration checklist

- [ ] Detect Electron data dirs: `Fretline`, `fretline`.
- [ ] Import `library.json` and keep `midi/` files in place.
- [ ] Preserve library IDs.
- [ ] Export/import localStorage keys listed in section 7.2.
- [ ] Verify a real profile: favorites, play history, theme, instrument, per-track
      key/octave settings.
- [ ] Verify a clean install still creates `~/Documents/Fretline`.
- [ ] Verify the app still works when the music folder is missing or empty.
