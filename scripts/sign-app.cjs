'use strict'

const { execFileSync } = require('node:child_process')
const {
  existsSync,
  lstatSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  unlinkSync
} = require('node:fs')
const { join } = require('node:path')

function sign(target) {
  execFileSync('codesign', ['--force', '--sign', '-', target], { stdio: 'inherit' })
}

function findDylibs(dir, found = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) findDylibs(path, found)
    else if (entry.name.endsWith('.dylib')) found.push(path)
  }
  return found
}

/**
 * Restore the symlink farm inside a versioned framework.
 *
 * Some unzip/copy paths (notably extract-zip on newer macOS runners) replace
 * `Versions/Current` and the top-level framework entries with real
 * directories. codesign then sees both `Contents` and `Versions` and rejects
 * the framework with "bundle format is ambiguous (could be app or framework)".
 */
function normalizeFramework(frameworkPath) {
  const versionsDir = join(frameworkPath, 'Versions')
  if (!existsSync(versionsDir)) return

  const versions = readdirSync(versionsDir).filter((name) => {
    const path = join(versionsDir, name)
    return name !== 'Current' && lstatSync(path).isDirectory()
  })
  if (versions.length !== 1) return

  const version = versions[0]
  const current = join(versionsDir, 'Current')
  const currentStat = lstatSync(current, { throwIfNoEntry: false })
  if (currentStat?.isSymbolicLink()) {
    if (readlinkSync(current) !== version) {
      unlinkSync(current)
      symlinkSync(version, current)
    }
  } else {
    rmSync(current, { recursive: true, force: true })
    symlinkSync(version, current)
  }

  const versionRoot = join(versionsDir, version)
  for (const name of readdirSync(versionRoot)) {
    const top = join(frameworkPath, name)
    const topStat = lstatSync(top, { throwIfNoEntry: false })
    if (topStat?.isSymbolicLink()) continue
    rmSync(top, { recursive: true, force: true })
    symlinkSync(join('Versions', 'Current', name), top)
  }
}

/**
 * Ad-hoc sign a finished macOS .app bundle, inside out.
 *
 * Electron ships linker-signed (adhoc) libraries. Once the surrounding bundle
 * is signed by codesign, macOS validates those libraries individually and
 * rejects the linker-only signatures ("Unrecoverable CT signature issue"), so
 * every nested library must get a real codesign signature before the bundles
 * that contain it are sealed.
 */
function adHocSign(appPath) {
  if (!existsSync(appPath)) {
    throw new Error(`no app bundle at ${appPath}`)
  }

  const frameworksDir = join(appPath, 'Contents', 'Frameworks')
  if (existsSync(frameworksDir)) {
    for (const name of readdirSync(frameworksDir)) {
      if (name.endsWith('.framework')) {
        normalizeFramework(join(frameworksDir, name))
      }
    }

    // Deepest code first, bundles last.
    for (const dylib of findDylibs(frameworksDir)) sign(dylib)

    const crashpad = join(
      frameworksDir,
      'Electron Framework.framework',
      'Versions',
      'A',
      'Helpers',
      'chrome_crashpad_handler'
    )
    if (existsSync(crashpad)) sign(crashpad)

    const entries = readdirSync(frameworksDir)
    for (const name of entries) {
      if (name.endsWith('.framework')) sign(join(frameworksDir, name))
    }
    for (const name of entries) {
      if (name.endsWith('.app')) sign(join(frameworksDir, name))
    }
  }

  // The main bundle seals everything above it, so it goes last.
  sign(appPath)
  execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], { stdio: 'inherit' })
}

module.exports = { adHocSign }

if (require.main === module) {
  const appPath = process.argv[2]
  if (!appPath) {
    console.error('usage: node scripts/sign-app.cjs <path/to/App.app>')
    process.exit(1)
  }
  console.log(`[sign] ad-hoc signing ${appPath}`)
  adHocSign(appPath)
  console.log(`[sign] ok ${appPath}`)
}
