#!/usr/bin/env node
// Write every agent's copy of each skill from one source, so the copies never drift.
//
// Source: starter-brain/skills/<skill>/SKILL.md
// Copies: starter-brain/.claude/skills/<skill>/SKILL.md   (same text)
//         starter-brain/.github/skills/<skill>/SKILL.md   (same text)
//         starter-brain/.cursor/rules/<skill>.mdc         (Cursor frontmatter, same body)
// Every brain listed in BRAINS below gets the same copies, plus the starter brain's scripts.
//
// Usage: node tools/build-skills.mjs          write the copies
//        node tools/build-skills.mjs --check  exit 1 if any copy is out of date (CI runs this)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const STARTER = path.join(REPO, 'starter-brain')
// Other brains in this repo that carry the starter brain's skills and scripts.
export const BRAINS = ['examples/multi-project-brain']

// Cursor rules take description, globs and alwaysApply in their frontmatter, not name or metadata.
export function toCursorRule(text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text)
  if (!m) throw new Error('skill has no frontmatter')
  const desc = m[1].split('\n').find((l) => l.startsWith('description:'))
  if (!desc) throw new Error('skill has no description')
  return '---\n' + desc + '\nglobs:\nalwaysApply: false\n---\n' + text.slice(m[0].length)
}

// Every file the build owns, as { path relative to the repo, text }.
export function expectedFiles() {
  const out = []
  const skillsDir = path.join(STARTER, 'skills')
  const skills = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
  const sources = skills.map((name) => ({ name, text: fs.readFileSync(path.join(skillsDir, name, 'SKILL.md'), 'utf8') }))
  const scriptsDir = path.join(STARTER, 'scripts')
  const scripts = fs.existsSync(scriptsDir) ? fs.readdirSync(scriptsDir).filter((f) => f.endsWith('.mjs')).sort() : []

  for (const brain of ['starter-brain', ...BRAINS]) {
    for (const { name, text } of sources) {
      if (brain !== 'starter-brain') out.push({ path: brain + '/skills/' + name + '/SKILL.md', text })
      out.push({ path: brain + '/.claude/skills/' + name + '/SKILL.md', text })
      out.push({ path: brain + '/.github/skills/' + name + '/SKILL.md', text })
      out.push({ path: brain + '/.cursor/rules/' + name + '.mdc', text: toCursorRule(text) })
    }
    if (brain !== 'starter-brain') {
      for (const f of scripts) out.push({ path: brain + '/scripts/' + f, text: fs.readFileSync(path.join(scriptsDir, f), 'utf8') })
    }
  }
  return out
}

function main() {
  const check = process.argv.includes('--check')
  const stale = []
  for (const f of expectedFiles()) {
    const full = path.join(REPO, f.path)
    const current = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null
    if (current === f.text) continue
    stale.push(f.path)
    if (!check) {
      fs.mkdirSync(path.dirname(full), { recursive: true })
      fs.writeFileSync(full, f.text)
    }
  }
  if (check) {
    if (stale.length) {
      for (const p of stale) console.log('OUT OF DATE ' + p)
      console.log(stale.length + ' generated file(s) out of date: run node tools/build-skills.mjs')
      process.exit(1)
    }
    console.log('OK: every skill copy matches its source.')
  } else {
    console.log(stale.length ? 'Wrote ' + stale.length + ' file(s).' : 'Nothing to change.')
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
