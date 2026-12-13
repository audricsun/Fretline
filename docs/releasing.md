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
longer update.

A release is not update-eligible until it is published and contains `latest.json`.
Background checks are silent; failures are recorded in `updater.log` in the app
data directory.

## Update channels

The app can follow either channel from Settings → Updates:

- **Stable**:
  `https://github.com/audricsun/Fretline/releases/latest/download/latest.json`
  GitHub's `releases/latest` alias excludes prereleases.
- **Development**:
  `https://audricsun.github.io/Fretline/dev/latest.json`

The release workflow deploys `dev/latest.json` to GitHub Pages after every
release. That manifest always points at the most recently published artifacts,
so development users also pick up stable releases when no newer prerelease
exists. Installers stay on the versioned GitHub Release; Pages only hosts the
channel manifest.

Pages must use **GitHub Actions** as its source. The `deploy-updates` job calls
`publish-dev-manifest.yml`, which publishes `site/dev/latest.json` through
`actions/deploy-pages`, so there is no extra channel tag or manifest-only GitHub
Release.

The manifest workflow can also be dispatched manually for an existing release,
which is useful for seeding or repairing the channel:

```bash
gh workflow run publish-dev-manifest.yml -f tag=v1.1.0-dev.2
```

The channel is stored in the app data directory and read by both the settings UI
and the background update check. Switching channels clears any pending update and
runs a fresh check; the updater never downgrades automatically.

## Manual workflow run

Running the workflow manually from the Actions tab builds all four artifact sets
without creating a release.

See [development](development.md) for local packaging commands and signing details.

[Back to the README](../README.md)
