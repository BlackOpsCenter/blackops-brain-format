#!/usr/bin/env node
// Bring this brain's scripts and skills up to date with the open brain format on GitHub
// (github.com/BlackOpsCenter/blackops-brain-format), then list the steps each new version asks for.
//
// Usage: node scripts/upgrade.mjs                   show what would change; nothing is written
//        node scripts/upgrade.mjs --apply           do it
//        node scripts/upgrade.mjs --show <path>     print the format's copy of one file (to compare with yours)
//        node scripts/upgrade.mjs --apply --overwrite <path>[,<path>]  also replace files you changed
//        node scripts/upgrade.mjs --apply --overwrite-all              replace every file you changed
//        --from <folder>   read the format from a downloaded copy of the repo instead of GitHub
//
// It only touches scripts/, the skill files and brain.json's "format_version" and "skills". Notes,
// TASKS.md, AGENTS.md and everything else you wrote stay as they are. A script or skill you changed
// yourself is listed and left alone unless you name it with --overwrite. A skill you left out of the
// brain stays out. Afterwards it rebuilds INDEX.md.
//
// This file stands alone (it imports nothing from lib.mjs), so an older brain can download just this
// file into scripts/ and run it.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const REPO = 'https://github.com/BlackOpsCenter/blackops-brain-format'
const RAW = 'https://raw.githubusercontent.com/BlackOpsCenter/blackops-brain-format/main/'
// Where each agent keeps skills. A brain gets a copy only in the places it already uses.
const SKILL_PLACES = [
  { kind: 'skills', path: (s) => 'skills/' + s + '/SKILL.md' },
  { kind: 'claude', path: (s) => '.claude/skills/' + s + '/SKILL.md' },
  { kind: 'github', path: (s) => '.github/skills/' + s + '/SKILL.md' },
  { kind: 'cursor', path: (s) => '.cursor/rules/' + s + '.mdc' },
]
const AGENT_PLACES = { all: ['github'], copilot: ['github'], 'claude-code': ['claude'], cursor: ['cursor'], codex: ['skills'] }

function args(argv) {
  const out = { apply: false, overwrite: new Set(), overwriteAll: false, from: null, show: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--apply') out.apply = true
    else if (a === '--overwrite-all') out.overwriteAll = true
    else if (a === '--overwrite') for (const p of String(argv[++i] || '').split(',')) p.trim() && out.overwrite.add(p.trim())
    else if (a === '--from') out.from = argv[++i]
    else if (a === '--show') out.show = argv[++i]
    else fail('Unknown option ' + a + '. See the top of scripts/upgrade.mjs.')
  }
  return out
}

function fail(message) {
  console.log(message)
  process.exit(1)
}

// The same file on Windows and Mac: line endings don't count as a change.
export function hash(text) {
  return crypto.createHash('sha256').update(String(text).replace(/\r\n/g, '\n')).digest('hex')
}

async function source(from) {
  if (from) {
    const dir = path.resolve(from)
    const get = (rel) => {
      const full = path.join(dir, rel)
      if (!fs.existsSync(full)) throw new Error(rel + ' is not in ' + dir + ' (point --from at the root of the blackops-brain-format folder)')
      return fs.readFileSync(full, 'utf8')
    }
    return { where: dir, get: async (rel) => get(rel) }
  }
  if (typeof fetch !== 'function') fail('This Node has no fetch. Download ' + REPO + ' and run again with --from <that folder>.')
  return {
    where: REPO,
    get: async (rel) => {
      const res = await fetch(RAW + rel)
      if (!res.ok) throw new Error('GitHub answered ' + res.status + ' for ' + rel)
      return res.text()
    },
  }
}

// The CHANGELOG.md entries newer than a version: "## Version <n> ..." up to the next one.
export function changesSince(changelog, version) {
  const out = []
  let keep = false
  for (const line of changelog.split(/\r?\n/)) {
    const m = /^## Version (\d+)\b/.exec(line)
    if (m) keep = Number(m[1]) > version
    else if (/^## /.test(line)) keep = false
    if (keep) out.push(line)
  }
  return out.join('\n').trim()
}

// What to do with each file: { add, update, current, changed, skipped }.
export function plan(manifest, brain, has, localHash, opts = {}) {
  const version = Number(brain.format_version) || 1
  const listed = Array.isArray(brain.skills) ? brain.skills : null
  const newSkills = manifest.skills.filter((s) => s.since > version && !s.optional && !(listed || []).includes(s.slug)).map((s) => s.slug)
  // The places this brain keeps skills: wherever it has one already, otherwise where its agent looks.
  let places = SKILL_PLACES.filter((p) => manifest.skills.some((s) => has(p.path(s.slug)))).map((p) => p.kind)
  if (!places.length) places = AGENT_PLACES[brain.agent] || AGENT_PLACES.all
  const wanted = (slug) => (listed ? listed.includes(slug) : manifest.skills.some((s) => s.slug === slug && SKILL_PLACES.some((p) => has(p.path(slug))))) || newSkills.includes(slug)
  const out = { add: [], update: [], current: [], changed: [], skipped: [], newSkills, version }
  for (const f of manifest.files) {
    if (f.skill) {
      const place = SKILL_PLACES.find((p) => p.path(f.skill) === f.path)
      if (!place || !places.includes(place.kind) || !wanted(f.skill)) {
        out.skipped.push(f.path)
        continue
      }
    } else if (f.optional && !has(f.path)) {
      out.skipped.push(f.path)
      continue
    }
    if (!has(f.path)) {
      out.add.push(f.path)
      continue
    }
    const h = localHash(f.path)
    if (h === f.sha256) out.current.push(f.path)
    else if ((f.previous || []).includes(h) || opts.overwriteAll || (opts.overwrite && opts.overwrite.has(f.path))) out.update.push(f.path)
    else out.changed.push(f.path)
  }
  return out
}

async function main() {
  const opts = args(process.argv.slice(2))
  const brainFile = path.join(ROOT, 'brain.json')
  if (!fs.existsSync(brainFile)) fail('No brain.json here. Run this from inside a brain folder.')
  const raw = JSON.parse(fs.readFileSync(brainFile, 'utf8'))
  const src = await source(opts.from)
  let manifest, changelog
  try {
    manifest = JSON.parse(await src.get('upgrade/manifest.json'))
    changelog = await src.get('CHANGELOG.md')
  } catch (e) {
    fail('Could not read the format from ' + src.where + ': ' + e.message + '\nIf this computer cannot reach GitHub, download the repo as a zip, unzip it, and run again with --from <that folder>.')
  }

  if (opts.show) {
    const f = manifest.files.find((x) => x.path === opts.show)
    if (!f) fail(opts.show + ' is not a file the format keeps. Paths look like scripts/lib.mjs or .claude/skills/tasks/SKILL.md.')
    process.stdout.write(await src.get('starter-brain/' + f.path))
    return
  }

  const has = (rel) => fs.existsSync(path.join(ROOT, rel))
  const localHash = (rel) => hash(fs.readFileSync(path.join(ROOT, rel), 'utf8'))
  const p = plan(manifest, raw, has, localHash, opts)
  const target = manifest.format_version

  console.log('This brain is on format version ' + p.version + (raw.format_version ? '' : ' (no format_version in brain.json, so it predates versions)') + '. The format is on version ' + target + ' (' + src.where + ').')
  const list = (title, items) => items.length && console.log('\n' + title + ':\n' + items.map((x) => '  ' + x).join('\n'))
  list('New files', p.add)
  list('Files to update', p.update)
  list('Changed here, so left alone (compare with --show <path>; replace with --overwrite <path>)', p.changed)
  if (p.newSkills.length) console.log('\nNew skills, added to brain.json: ' + p.newSkills.join(', '))
  if (!p.add.length && !p.update.length && !p.newSkills.length && p.version >= target) console.log('\nScripts and skills are up to date.')

  const steps = changesSince(changelog, p.version)
  if (steps) console.log('\nWhat changed since version ' + p.version + ', from CHANGELOG.md. Do the steps after the files are updated:\n\n' + steps)

  if (!opts.apply) {
    console.log('\nNothing changed yet: add --apply.')
    return
  }

  for (const rel of [...p.add, ...p.update]) {
    const f = manifest.files.find((x) => x.path === rel)
    const text = await src.get('starter-brain/' + rel)
    if (hash(text) !== f.sha256) fail('Stopped: the copy of ' + rel + ' from ' + src.where + ' does not match the format manifest. Nothing more was written; run again in a minute.')
    const full = path.join(ROOT, rel)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, text)
  }
  const skills = Array.isArray(raw.skills) ? [...raw.skills, ...p.newSkills.filter((s) => !raw.skills.includes(s))] : raw.skills
  const next = { ...raw, skills, format_version: Math.max(target, p.version) }
  if (!Array.isArray(raw.skills)) delete next.skills
  fs.writeFileSync(brainFile, JSON.stringify(next, null, 2) + '\n')
  console.log('\nWrote ' + (p.add.length + p.update.length) + ' file(s). brain.json is on format version ' + next.format_version + '.')
  if (p.changed.length) console.log(p.changed.length + ' file(s) you changed were left alone (listed above).')
  if (has('scripts/index.mjs')) {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'index.mjs')], { cwd: ROOT, encoding: 'utf8' })
    process.stdout.write(r.stdout || '')
    process.stdout.write(r.stderr || '')
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => fail('Upgrade stopped: ' + e.message))
}
