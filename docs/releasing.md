# Releasing

Tags drive the release. Bump `version` in `package.json` so it matches the tag, add
the release to [CHANGELOG.md](../CHANGELOG.md), then push both:

```bash
git tag -a v1.0.5 -m "Fretline v1.0.5" -m "What changed in this release."
git push origin main v1.0.5
```

`.github/workflows/release.yml` builds native installers in parallel:

- macOS Apple Silicon (`.dmg`, `.zip`) on `macos-latest`
- macOS Intel (`.dmg`, `.zip`) on `macos-15-intel`
- Ubuntu / Linux x86_64 (`.AppImage`, `.deb`) on `ubuntu-latest`
- Windows x86_64 (NSIS `.exe`) on `windows-latest`

A final job downloads all four builds and creates one GitHub Release with every
installer attached. The macOS jobs ad-hoc sign their app bundles, and the build
fails if the tag and `package.json` version disagree.

Running the workflow manually from the Actions tab builds all four artifact sets
without creating a release.

See [development](development.md) for local packaging commands and signing details.

[Back to the README](../README.md)
