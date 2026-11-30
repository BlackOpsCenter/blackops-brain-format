// Test helpers: copy a brain into a temp folder and run its scripts there.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// A fresh copy of a brain in this repo (for example 'starter-brain'), so tests never touch the real one.
export function copyBrain(rel) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brain-test-'))
  fs.cpSync(path.join(REPO, rel), dir, { recursive: true })
  return dir
}

// Run node scripts/<script> in a brain folder. Returns { code, out } with stdout and stderr together.
export function run(dir, script, args = []) {
  const r = spawnSync(process.execPath, [path.join(dir, 'scripts', script), ...args], { cwd: dir, encoding: 'utf8' })
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }
}

export function read(dir, rel) {
  return fs.readFileSync(path.join(dir, rel), 'utf8')
}

export function write(dir, rel, text) {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
  fs.writeFileSync(path.join(dir, rel), text)
}

export function exists(dir, rel) {
  return fs.existsSync(path.join(dir, rel))
}
