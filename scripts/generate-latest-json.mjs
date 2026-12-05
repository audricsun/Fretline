#!/usr/bin/env node
/**
 * Assemble Tauri's static updater manifest from a directory of release assets.
 *
 * Usage:
 *   node scripts/generate-latest-json.mjs \
 *     --dir artifacts \
 *     --version 1.1.0 \
 *     --repo audricsun/Fretline \
 *     --tag v1.1.0 \
 *     --notes-file notes.md \
 *     --out artifacts/latest.json
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`)
  if (index === -1) return fallback
  const value = process.argv[index + 1]
  if (!value) throw new Error(`Missing value for --${name}`)
  return value
}

const dir = arg('dir', 'artifacts')
const version = arg('version', '').replace(/^v/, '')
const repo = arg('repo')
const tag = arg('tag', `v${version}`)
const notesFile = arg('notes-file', null)
const out = arg('out', join(dir, 'latest.json'))
const baseUrl = arg('base-url', `https://github.com/${repo}/releases/download/${tag}`)

if (!version) throw new Error('--version is required')
if (!repo) throw new Error('--repo is required')

function walk(directory) {
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...walk(path))
    else files.push(path)
  }
  return files
}

const files = walk(dir)
const byName = new Map(files.map((file) => [basename(file), file]))

function signatureFor(file) {
  const signature = `${file}.sig`
  if (!byName.has(basename(signature))) return null
  return readFileSync(signature, 'utf8').trim()
}

function pick(predicate) {
  return files
    .filter((file) => predicate(basename(file)))
    .sort((a, b) => basename(a).localeCompare(basename(b)))
}

const asset = (file) => ({
  signature: signatureFor(file),
  url: `${baseUrl}/${encodeURIComponent(basename(file))}`
})

const platforms = {}

const dmgArm = pick((name) => /aarch64.*\.app\.tar\.gz$/.test(name) && !name.endsWith('.sig'))
const dmgX64 = pick(
  (name) =>
    /(x64|x86_64).*\.app\.tar\.gz$/.test(name) && !name.endsWith('.sig')
)
const appImages = pick((name) => name.endsWith('.AppImage') && !name.endsWith('.sig'))
const debs = pick((name) => name.endsWith('.deb') && !name.endsWith('.sig'))
const nsis = pick((name) => name.endsWith('-setup.exe') && !name.endsWith('.sig'))

if (dmgArm[0] && signatureFor(dmgArm[0])) platforms['darwin-aarch64-app'] = asset(dmgArm[0])
if (dmgX64[0] && signatureFor(dmgX64[0])) platforms['darwin-x86_64-app'] = asset(dmgX64[0])
if (appImages[0] && signatureFor(appImages[0])) {
  platforms['linux-x86_64-appimage'] = asset(appImages[0])
}
if (debs[0] && signatureFor(debs[0])) platforms['linux-x86_64-deb'] = asset(debs[0])
if (nsis[0] && signatureFor(nsis[0])) platforms['windows-x86_64-nsis'] = asset(nsis[0])

if (Object.keys(platforms).length === 0) {
  throw new Error(`No signed updater artifacts found in ${dir}`)
}

for (const [target, entry] of Object.entries(platforms)) {
  if (!entry.signature) throw new Error(`Missing signature for ${target}`)
  if (!entry.url) throw new Error(`Missing URL for ${target}`)
}

const notes = notesFile ? readFileSync(notesFile, 'utf8').trim() : `Fretline ${version}`
const manifest = {
  version,
  notes,
  pub_date: new Date().toISOString(),
  platforms
}

writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`Wrote ${out}`)
for (const [target, entry] of Object.entries(platforms)) {
  console.log(`  ${target}: ${basename(entry.url)}`)
}
