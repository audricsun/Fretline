#!/usr/bin/env node
// Common pre-commit checks for staged text files: trims trailing whitespace,
// normalizes the final newline, and rejects merge conflict markers or very
// large files. lint-staged passes the staged file paths as arguments.

import { readFile, stat, writeFile } from 'node:fs/promises'

const MAX_BYTES = 1024 * 1024
const BINARY_FILE =
  /\.(?:png|jpe?g|gif|webp|avif|ico|icns|bmp|tiff?|woff2?|ttf|otf|eot|mp3|wav|ogg|flac|m4a|mp4|mov|pdf|zip|gz|tgz|bz2|xz|7z|dmg|exe|msi|dll|so|dylib|a|rlib)$/i
const CONFLICT_MARKER = /^(?:<{7}|={7}|>{7})(?: .*)?$/m

let failed = false

for (const file of process.argv.slice(2)) {
  let info
  try {
    info = await stat(file)
  } catch {
    continue
  }
  if (!info.isFile()) continue

  if (info.size > MAX_BYTES) {
    console.error(`✖ ${file}: ${(info.size / 1024 / 1024).toFixed(1)} MB exceeds the 1 MB limit`)
    failed = true
    continue
  }
  if (BINARY_FILE.test(file)) continue

  const text = await readFile(file, 'utf8')
  if (CONFLICT_MARKER.test(text)) {
    console.error(`✖ ${file}: merge conflict marker found`)
    failed = true
    continue
  }
  if (text.length === 0) continue

  const fixed = text
    .replace(/[ \t]+$/gm, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n*$/, '\n')
  if (fixed !== text) {
    await writeFile(file, fixed)
    console.log(`✚ fixed whitespace in ${file}`)
  }
}

if (failed) process.exit(1)
