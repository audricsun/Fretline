#!/usr/bin/env node
// Runs Clippy for the Rust shell. lint-staged appends the staged file paths,
// which this script intentionally ignores.

import { spawnSync } from 'node:child_process'

const result = spawnSync(
  'cargo',
  ['clippy', '--manifest-path', 'src-tauri/Cargo.toml', '--all-targets', '--', '-D', 'warnings'],
  { stdio: 'inherit' }
)

process.exit(result.status ?? 1)
