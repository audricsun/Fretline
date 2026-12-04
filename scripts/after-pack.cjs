'use strict'

const { existsSync } = require('node:fs')
const { join } = require('node:path')
const { adHocSign } = require('./sign-app.cjs')

/**
 * electron-builder `afterPack` hook.
 *
 * `mac.identity` is null, so electron-builder intentionally skips signing.
 * That leaves Electron's stock linker-level ad-hoc signature attached to a
 * bundle whose contents we modified, and macOS rejects it:
 *
 *   "code has no resources but signature indicates they must be present"
 *
 * Ad-hoc signing makes the bundle valid for local use. A build you hand to
 * someone else still needs a Developer ID certificate + notarization.
 */
module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return

  const { packager, appOutDir } = context
  const identity = packager.platformSpecificBuildOptions.identity

  // A real identity means electron-builder signs the app itself, after this hook.
  if (typeof identity === 'string' && identity.length > 0) {
    console.log(`[sign] ${identity} configured; leaving signing to electron-builder`)
    return
  }

  const appPath = join(appOutDir, `${packager.appInfo.productFilename}.app`)
  if (!existsSync(appPath)) {
    console.warn(`[sign] no app bundle at ${appPath}, skipping`)
    return
  }

  console.log(`[sign] ad-hoc signing ${appPath}`)
  adHocSign(appPath)
}
