'use strict'

const { execFileSync } = require('node:child_process')
const { existsSync, readdirSync } = require('node:fs')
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
