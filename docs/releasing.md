# Releasing

Tags drive the release. Bump the version in all three places so they match the tag:

- `package.json`
- `src-tauri/tauri.conf.json`
- `src-tauri/Cargo.toml`

Add the release to [CHANGELOG.md](../CHANGELOG.md), then push both:

```bash
git tag -a v1.1.0 -m "Fretline v1.1.0" -m "What changed in this release."
git push origin main v1.1.0
```

`.github/workflows/release.yml` builds native installers in parallel:

- macOS Apple Silicon (`.app`, `.dmg`, `.app.tar.gz` updater) on `macos-latest`
- macOS Intel (`.app`, `.dmg`, `.app.tar.gz` updater) on `macos-15-intel`
- Ubuntu / Linux x86_64 (`.AppImage`, `.deb`) on `ubuntu-22.04`
- Windows x86_64 (NSIS `.exe` updater) on `windows-latest`

A final job downloads all builds, generates `latest.json`, uploads everything to a
draft GitHub Release, then publishes it. The build fails if the tag and the three
version files disagree.

## Updater secrets

The release jobs need:

- `TAURI_SIGNING_PRIVATE_KEY`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
- `TAURI_UPDATER_PUBKEY` — the matching public key; the workflow injects it into
  the generated release config

Keep the private key backed up offline. Losing it means existing installs can no
longer update. The updater consumes:

```text
https://github.com/audricsun/Fretline/releases/latest/download/latest.json
```

A release is not update-eligible until it is published and contains `latest.json`.
Background checks are silent; failures are recorded in `updater.log` in the app
data directory.

## Manual workflow run

Running the workflow manually from the Actions tab builds all four artifact sets
without creating a release.

See [development](development.md) for local packaging commands and signing details.

[Back to the README](../README.md)
