#!/usr/bin/env node
// Write every agent's copy of each skill from one source, so the copies never drift.
//
// Source: starter-brain/skills/<skill>/SKILL.md
// Copies: starter-brain/.claude/skills/<skill>/SKILL.md   (same text)
//         starter-brain/.github/skills/<skill>/SKILL.md   (same text)
//         starter-brain/.cursor/rules/<skill>.mdc         (Cursor frontmatter, same body)
// Every brain listed in BRAINS below gets the same copies, plus the starter brain's scripts.
// It also writes upgrade/manifest.json: every script and skill copy in starter-brain/ with its hash and the
// hashes of its older versions, which scripts/upgrade.mjs reads to bring a brain up to date.
//
// Usage: node tools/build-skills.mjs          write the copies
//        node tools/build-skills.mjs --check  exit 1 if any copy is out of date (CI runs this)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import crypto from 'node:crypto'

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const STARTER = path.join(REPO, 'starter-brain')
// Other brains in this repo that carry the starter brain's skills and scripts.
export const BRAINS = ['examples/multi-project-brain']
export const MANIFEST = 'upgrade/manifest.json'
// Eject leaves these out on purpose (transcripts stay local), so an upgrade never adds them to a brain that lacks them.
const OPTIONAL_SKILLS = ['log-a-transcript']
const OPTIONAL_SCRIPTS = ['scripts/transcript.mjs']

// The same hash scripts/upgrade.mjs uses: line endings don't count.
export function hashText(text) {
  return crypto.createHash('sha256').update(String(text).replace(/\r\n/g, '\n')).digest('hex')
}

// The upgrade manifest for the starter brain's files as they will be (files: [{ path, text }] under starter-brain/).
// A file whose hash changed keeps its old hash in "previous", so a brain still on the old copy counts as unchanged.
export function buildManifest(files, old) {
  const version = JSON.parse(fs.readFileSync(path.join(STARTER, 'brain.json'), 'utf8')).format_version
  const before = new Map(((old && old.files) || []).map((f) => [f.path, f]))
  const beforeSkills = new Map(((old && old.skills) || []).map((s) => [s.slug, s]))
  const out = []
  for (const f of files) {
    const sha256 = hashText(f.text)
    const was = before.get(f.path)
    const previous = new Set((was && was.previous) || [])
    if (was && was.sha256 !== sha256) previous.add(was.sha256)
    previous.delete(sha256)
    const skill = /^(?:skills|\.claude\/skills|\.github\/skills)\/([^/]+)\/SKILL\.md$/.exec(f.path) || /^\.cursor\/rules\/([^/]+)\.mdc$/.exec(f.path)
    const entry = { path: f.path, sha256, previous: [...previous].sort() }
    if (skill) entry.skill = skill[1]
    if (OPTIONAL_SCRIPTS.includes(f.path)) entry.optional = true
    out.push(entry)
  }
  out.sort((a, b) => a.path.localeCompare(b.path))
  const slugs = [...new Set(out.filter((f) => f.skill).map((f) => f.skill))].sort()
  const skills = slugs.map((slug) => {
    const s = { slug, since: (beforeSkills.get(slug) && beforeSkills.get(slug).since) || version }
    if (OPTIONAL_SKILLS.includes(slug)) s.optional = true
    return s
  })
  return { format_version: version, repo: 'https://github.com/BlackOpsCenter/blackops-brain-format', files: out, skills }
}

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
  // The manifest covers the starter brain's scripts and every copy of every skill, as written above.
  const starterFiles = [
    ...scripts.map((f) => ({ path: 'scripts/' + f, text: fs.readFileSync(path.join(scriptsDir, f), 'utf8') })),
    ...sources.map(({ name, text }) => ({ path: 'skills/' + name + '/SKILL.md', text })),
    ...out.filter((f) => f.path.startsWith('starter-brain/')).map((f) => ({ path: f.path.slice('starter-brain/'.length), text: f.text })),
  ]
  const manifestFile = path.join(REPO, MANIFEST)
  const old = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : null
  out.push({ path: MANIFEST, text: JSON.stringify(buildManifest(starterFiles, old), null, 2) + '\n' })
  return out
}

// CHANGELOG.md must have an entry for the format version starter-brain/brain.json is on.
export function changelogProblem() {
  const version = JSON.parse(fs.readFileSync(path.join(STARTER, 'brain.json'), 'utf8')).format_version
  if (!Number.isInteger(version) || version < 1) return 'starter-brain/brain.json needs "format_version": a whole number'
  const text = fs.existsSync(path.join(REPO, 'CHANGELOG.md')) ? fs.readFileSync(path.join(REPO, 'CHANGELOG.md'), 'utf8') : ''
  if (!new RegExp('^## Version ' + version + '\\b', 'm').test(text)) return 'CHANGELOG.md has no "## Version ' + version + '" entry for starter-brain/brain.json\'s format_version'
  return null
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
  const problem = changelogProblem()
  if (problem) {
    console.log(problem)
    process.exit(1)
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
