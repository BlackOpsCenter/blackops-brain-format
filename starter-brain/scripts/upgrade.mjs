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
//                          (or set BRAIN_FORMAT_FROM to that folder)
//
// Update checks (only when the user said yes to them; see "Format updates" in AGENTS.md):
//        node scripts/upgrade.mjs --check           when they're on and due, read only the format's version
//                                                   number and say whether a newer one is out; writes only
//                                                   the check date to brain.json, never upgrades anything
//        node scripts/upgrade.mjs --check --now     check even if it isn't due yet
//        node scripts/upgrade.mjs --check --json    the same, as one line of JSON (start-day.mjs reads it)
//        node scripts/upgrade.mjs --updates on      record the user's yes (weekly; add --every <days> to change it)
//        node scripts/upgrade.mjs --updates off     record the user's no
//        node scripts/upgrade.mjs --skip            the user said not now: don't raise the newest version again
//
// It only touches scripts/, the skill files and brain.json's "format_version", "skills" and "updates". Notes,
// TASKS.md, AGENTS.md and everything else you wrote stay as they are. A script or skill you changed
// yourself is listed and left alone unless you name it with --overwrite. The lines under "Lessons from this
// brain" in a skill (scripts/lesson.mjs --to-skill writes them) don't count as a change, and stay when the
// skill is updated. A skill you left out of the brain stays out. Afterwards it rebuilds INDEX.md.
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
export const SKILL_PLACES = [
  { kind: 'skills', path: (s) => 'skills/' + s + '/SKILL.md' },
  { kind: 'claude', path: (s) => '.claude/skills/' + s + '/SKILL.md' },
  { kind: 'github', path: (s) => '.github/skills/' + s + '/SKILL.md' },
  { kind: 'cursor', path: (s) => '.cursor/rules/' + s + '.mdc' },
]
const AGENT_PLACES = { all: ['github'], copilot: ['github'], 'claude-code': ['claude'], cursor: ['cursor'], codex: ['skills'] }

function args(argv) {
  const out = { apply: false, overwrite: new Set(), overwriteAll: false, from: process.env.BRAIN_FORMAT_FROM || null, show: null, check: false, now: false, json: false, updates: null, every: null, skip: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--apply') out.apply = true
    else if (a === '--overwrite-all') out.overwriteAll = true
    else if (a === '--overwrite') for (const p of String(argv[++i] || '').split(',')) p.trim() && out.overwrite.add(p.trim())
    else if (a === '--from') out.from = argv[++i]
    else if (a === '--show') out.show = argv[++i]
    else if (a === '--check') out.check = true
    else if (a === '--now') out.now = true
    else if (a === '--json') out.json = true
    else if (a === '--skip') out.skip = true
    else if (a === '--updates') {
      out.updates = String(argv[++i] || '').toLowerCase()
      if (out.updates !== 'on' && out.updates !== 'off') fail('Use --updates on or --updates off.')
    } else if (a === '--every') {
      out.every = Number(argv[++i])
      if (!Number.isInteger(out.every) || out.every < 1) fail('--every takes a whole number of days, 1 or more.')
    }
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

// A skill can end with the lessons this brain taught it. They are the brain's own: splitLessons gives the
// format's part (base) and the brain's part (lessons, from its heading to the end, or '' when there is none).
export const LESSONS_HEADING = '## Lessons from this brain'
export function splitLessons(text) {
  const t = String(text).replace(/\r\n/g, '\n')
  const i = t.indexOf('\n' + LESSONS_HEADING + '\n')
  return i < 0 ? { base: t, lessons: '' } : { base: t.slice(0, i), lessons: t.slice(i + 1) }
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

// --- Update checks -------------------------------------------------------------------------------
// brain.json "updates": { "check": true|false, "every_days": 7, "last_checked": "YYYY-MM-DD",
//                         "latest_seen": <n>, "skipped_version": <n> }. No "updates" means nobody asked yet.
export const EVERY_DAYS = 7

export function localDate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

function addDays(day, n) {
  const d = new Date(day + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function everyDays(updates) {
  const n = Number(updates && updates.every_days)
  return Number.isInteger(n) && n >= 1 ? n : EVERY_DAYS
}

// The day the next check is due, or null when checks are off or nobody asked yet.
export function nextCheck(updates) {
  if (!updates || updates.check !== true) return null
  const last = /^\d{4}-\d{2}-\d{2}$/.test(String(updates.last_checked || '')) ? updates.last_checked : null
  return last ? addDays(last, everyDays(updates)) : '0000-00-00'
}

export function isDue(updates, day) {
  const next = nextCheck(updates)
  return next !== null && day >= next
}

// What a check found: 'new' (tell the user), 'skipped' (newer, but they said not now), or 'current'.
export function checkStatus(brain, latest) {
  const version = Number(brain.format_version) || 1
  if (!(latest > version)) return 'current'
  const skipped = Number(brain.updates && brain.updates.skipped_version) || 0
  return latest <= skipped ? 'skipped' : 'new'
}

// The bold lead of each "What changed" bullet in the entries newer than a version, for a short summary.
export function headlines(changelog, version) {
  const out = []
  let inWhat = false
  for (const line of changesSince(changelog, version).split(/\r?\n/)) {
    if (/^## Version /.test(line)) inWhat = false
    else if (/^### /.test(line)) inWhat = /^### What changed/.test(line)
    else if (inWhat) {
      const m = /^- \*\*(.+?)\*\*/.exec(line)
      if (m) out.push(m[1].replace(/[.:]$/, ''))
    }
  }
  return out
}

function writeBrainJson(file, brain) {
  fs.writeFileSync(file, JSON.stringify(brain, null, 2) + '\n')
}

async function updateCommands(opts, raw, brainFile) {
  const updates = raw.updates && typeof raw.updates === 'object' ? { ...raw.updates } : null

  if (opts.updates) {
    const next = { ...(updates || {}), check: opts.updates === 'on', every_days: opts.every || everyDays(updates) }
    writeBrainJson(brainFile, { ...raw, updates: next })
    if (next.check) console.log('Update checks are on: every ' + next.every_days + ' day(s), an agent looks for a new version of the brain format and asks before changing anything.')
    else console.log('Update checks are off. Nobody will ask again; run node scripts/upgrade.mjs --updates on to turn them on.')
    return
  }

  const version = Number(raw.format_version) || 1
  const say = (result, text) => (opts.json ? console.log(JSON.stringify(result)) : console.log(text))

  if (opts.skip) {
    let latest = Number(updates && updates.latest_seen) || 0
    if (!(latest > version)) {
      try {
        latest = JSON.parse(await (await source(opts.from)).get('upgrade/manifest.json')).format_version
      } catch (e) {
        fail('Could not read the format version: ' + e.message)
      }
    }
    if (!(latest > version)) return console.log('This brain is already on the newest format version (' + version + '). Nothing to skip.')
    writeBrainJson(brainFile, { ...raw, updates: { ...(updates || {}), latest_seen: latest, skipped_version: latest } })
    return console.log('Skipped format version ' + latest + '. The weekly check stays quiet until a newer version is out; the upgrade-brain skill can still upgrade any time.')
  }

  // --check
  if (!updates || typeof updates.check !== 'boolean') {
    return say(
      { status: 'not-asked', version },
      'Nobody has asked the user about update checks for this brain yet. Ask once whether to check every week for new versions of the brain format, then run node scripts/upgrade.mjs --updates on or --updates off.'
    )
  }
  if (!updates.check) return say({ status: 'off', version }, 'Update checks are off for this brain.')
  const day = localDate()
  if (!opts.now && !isDue(updates, day)) {
    return say({ status: 'not-due', version, next_check: nextCheck(updates) }, 'Checked on ' + updates.last_checked + '. The next check is due on ' + nextCheck(updates) + '.')
  }

  let latest, changelog
  try {
    const src = await source(opts.from)
    latest = JSON.parse(await src.get('upgrade/manifest.json')).format_version
    if (latest > version) changelog = await src.get('CHANGELOG.md')
  } catch (e) {
    // Offline or GitHub unreachable: record nothing, so the next session tries again.
    return say({ status: 'unreachable', version, error: e.message }, 'Could not reach the brain format (' + e.message + '). Nothing was recorded; the next check tries again.')
  }
  writeBrainJson(brainFile, { ...raw, updates: { ...updates, last_checked: day, latest_seen: latest } })
  const status = checkStatus(raw, latest)
  if (status === 'current') return say({ status, version, latest }, 'This brain is on the newest format version (' + version + '). Next check on ' + addDays(day, everyDays(updates)) + '.')
  if (status === 'skipped') return say({ status, version, latest }, 'Format version ' + latest + ' is out, and the user chose to skip it. Say nothing about it.')
  const changes = headlines(changelog || '', version)
  say(
    { status, version, latest, changes },
    'Brain format version ' +
      latest +
      ' is out. This brain is on version ' +
      version +
      '.' +
      (changes.length ? '\nWhat changed:\n' + changes.map((c) => '- ' + c).join('\n') : '') +
      '\n\nTell the user in a line or two and offer the upgrade (the upgrade-brain skill). Nothing changes without their yes.' +
      '\nIf they say not now: node scripts/upgrade.mjs --skip'
  )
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
  if (opts.check || opts.updates || opts.skip) return updateCommands(opts, raw, brainFile)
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
  const localHash = (rel) => hash(splitLessons(fs.readFileSync(path.join(ROOT, rel), 'utf8')).base)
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

  const kept = []
  for (const rel of [...p.add, ...p.update]) {
    const f = manifest.files.find((x) => x.path === rel)
    const text = await src.get('starter-brain/' + rel)
    if (hash(text) !== f.sha256) fail('Stopped: the copy of ' + rel + ' from ' + src.where + ' does not match the format manifest. Nothing more was written; run again in a minute.')
    const full = path.join(ROOT, rel)
    const lessons = f.skill && fs.existsSync(full) ? splitLessons(fs.readFileSync(full, 'utf8')).lessons : ''
    if (lessons) kept.push(rel)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, lessons ? text + '\n' + lessons : text)
  }
  const skills = Array.isArray(raw.skills) ? [...raw.skills, ...p.newSkills.filter((s) => !raw.skills.includes(s))] : raw.skills
  const next = { ...raw, skills, format_version: Math.max(target, p.version) }
  if (!Array.isArray(raw.skills)) delete next.skills
  fs.writeFileSync(brainFile, JSON.stringify(next, null, 2) + '\n')
  console.log('\nWrote ' + (p.add.length + p.update.length) + ' file(s). brain.json is on format version ' + next.format_version + '.')
  if (kept.length) console.log('Kept the lessons from this brain in ' + kept.join(', ') + '.')
  if (p.changed.length) console.log(p.changed.length + ' file(s) you changed were left alone (listed above).')
  if (has('scripts/index.mjs')) {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'index.mjs')], { cwd: ROOT, encoding: 'utf8' })
    process.stdout.write(r.stdout || '')
    process.stdout.write(r.stderr || '')
  }
}

// True when node runs this file, not when a test imports it. Node resolves symlinks for the file it runs,
// so compare real paths: a brain under a symlinked folder (macOS /var, a synced drive) still runs.
function isMain() {
  try {
    return fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (process.argv[1] && isMain()) {
  main().catch((e) => fail('Upgrade stopped: ' + e.message))
}
