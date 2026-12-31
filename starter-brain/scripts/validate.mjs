#!/usr/bin/env node
// Check every note's frontmatter, its section and its [[links]], then run this brain's own checks in
// scripts/checks/. Usage: node scripts/validate.mjs
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, SECTIONS_DIR, DAILY_DIR, MAX_SECTIONS, GENERAL, readBrain, listNotes, noteTitle, buildIndexes, staleIndexFiles, taskHeadings, findProject, linkTargets, resolveLink, findLinks, parseLink, dailyTaskCopies, syncAgents } from './lib.mjs'
import { runChecks } from './run-checks.mjs'

const brain = readBrain()
const notes = listNotes()
const errors = []
const warnings = []
const DATE = /^\d{4}-\d{2}-\d{2}$/

if (brain.sections.length > MAX_SECTIONS) errors.push('brain.json: ' + brain.sections.length + ' sections, the most is ' + MAX_SECTIONS)

// Projects: each one is a section listed in brain.json, with a folder, active or archived.
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'brain.json'), 'utf8'))
if (raw.projects !== undefined && !Array.isArray(raw.projects)) errors.push('brain.json: projects must be a list')
const seenProjects = new Set()
for (const p of Array.isArray(raw.projects) ? raw.projects : []) {
  if (!p || typeof p.section !== 'string') {
    errors.push('brain.json: every project needs a "section"')
    continue
  }
  if (seenProjects.has(p.section)) errors.push('brain.json: project "' + p.section + '" is listed twice')
  seenProjects.add(p.section)
  if (!brain.sections.includes(p.section)) errors.push('brain.json: project "' + p.section + '" is not in sections')
  else if (!fs.existsSync(path.join(ROOT, SECTIONS_DIR, p.section))) errors.push('brain.json: project "' + p.section + '" has no folder sections/' + p.section + '/')
  if (p.status !== undefined && p.status !== 'active' && p.status !== 'archived') errors.push('brain.json: project "' + p.section + '" status must be active or archived')
  if (!p.name) warnings.push('brain.json: project "' + p.section + '" has no name (TASKS.md and daily notes use it as a heading)')
}
if (raw.owner !== undefined) {
  const ok = raw.owner && Array.isArray(raw.owner.names) && raw.owner.names.every((n) => typeof n === 'string' && n.trim())
  if (!ok) errors.push('brain.json: owner must look like { "names": ["Your name"] }')
}

// Update checks: { "check": true|false, "every_days": 7, ... } (see Format updates in AGENTS.md).
if (raw.updates !== undefined) {
  const u = raw.updates
  if (!u || typeof u !== 'object' || Array.isArray(u) || typeof u.check !== 'boolean') errors.push('brain.json: updates must look like { "check": true, "every_days": 7 }')
  else if (u.every_days !== undefined && !(Number.isInteger(u.every_days) && u.every_days >= 1)) errors.push('brain.json: updates.every_days must be a whole number of days, 1 or more')
}

// TASKS.md headings name a project or General.
for (const h of taskHeadings()) {
  if (h.toLowerCase() === GENERAL.toLowerCase() || findProject(brain, h)) continue
  warnings.push('TASKS.md: heading "' + h + '" is not a project in brain.json or ' + GENERAL)
}

const targets = linkTargets(notes)
// Links that name a title rather than a file: fine for an agent, a blank note in Obsidian.
const titleLinks = { links: 0, notes: 0 }

for (const n of notes) {
  if (!n.data) {
    errors.push(n.path + ': no frontmatter (it must start with --- lines)')
    continue
  }
  if (!n.data.title) errors.push(n.path + ': missing title')
  const expected = n.folder === DAILY_DIR ? DAILY_DIR : n.folder
  if (n.folder !== DAILY_DIR && !brain.sections.includes(n.folder)) {
    errors.push(n.path + ': folder "' + n.folder + '" is not a section in brain.json (' + brain.sections.join(', ') + ')')
  }
  if (n.data.section !== expected) errors.push(n.path + ': section is "' + (n.data.section || '') + '", should be "' + expected + '"')
  for (const key of ['created', 'updated']) {
    if (!DATE.test(String(n.data[key] || ''))) errors.push(n.path + ': ' + key + ' must be a date like 2026-01-31')
  }
  if (n.data.tags !== undefined && !Array.isArray(n.data.tags)) errors.push(n.path + ': tags must be a list like [a, b]')
  if (n.data.kept !== undefined && !DATE.test(String(n.data.kept))) errors.push(n.path + ': kept must be a date like 2026-01-31')
  if (!n.data.summary) warnings.push(n.path + ': no summary (the index shows it)')
  const links = findLinks(n.body)
  // key_notes (where work lives, on a project's overview note) are links too.
  const keyNotes = n.data.key_notes === undefined ? [] : Array.isArray(n.data.key_notes) ? n.data.key_notes : [n.data.key_notes]
  for (const k of keyNotes) links.push(...findLinks(String(k)))
  let byTitle = 0
  for (const link of links) {
    const { target } = parseLink(link)
    if (!target) continue
    const found = resolveLink(target, targets)
    if (!found) warnings.push(n.path + ': link ' + link + ' points to no note')
    else if (found.how === 'title') byTitle++
    else if (found.how === 'file' && found.notes.length > 1) {
      warnings.push(n.path + ': link ' + link + ' could open ' + found.notes.map((x) => x.path).join(' or ') + ': link by the path instead')
    }
  }
  if (byTitle) {
    titleLinks.links += byTitle
    titleLinks.notes++
  }
}
if (titleLinks.links) {
  warnings.push(
    titleLinks.links + (titleLinks.links === 1 ? ' [[link]] in ' : ' [[links]] in ') + titleLinks.notes + (titleLinks.notes === 1 ? ' note' : ' notes') +
      (titleLinks.links === 1 ? ' names' : ' name') + ' a title, not a file, so Obsidian opens a blank note for ' + (titleLinks.links === 1 ? 'it' : 'them') + ': run node scripts/fix-links.mjs'
  )
}

// Two notes in different projects with the same title make [[links]] ambiguous.
if (brain.projects.length) {
  const byTitle = new Map()
  for (const n of notes) {
    if (!n.data || n.folder === DAILY_DIR) continue
    const key = noteTitle(n).toLowerCase()
    if (!byTitle.has(key)) byTitle.set(key, [])
    byTitle.get(key).push(n)
  }
  for (const list of byTitle.values()) {
    const folders = new Set(list.map((n) => n.folder))
    if (folders.size > 1 && list.some((n) => findProject(brain, n.folder))) {
      warnings.push('title "' + noteTitle(list[0]) + '" is used in more than one place (' + list.map((n) => n.path).join(', ') + '): links to it are ambiguous')
    }
  }
}

// Decisions: one note per subject in a section, so the current answer is never in doubt.
{
  const bySection = new Map()
  for (const n of notes) {
    if (!n.data || n.folder === DAILY_DIR || !Array.isArray(n.data.tags) || !n.data.tags.includes('decision')) continue
    if (n.data.decided !== undefined && !DATE.test(String(n.data.decided))) errors.push(n.path + ': decided must be a date like 2026-01-31')
    const topic = String(n.data.topic || noteTitle(n)).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    const key = n.folder + '\u0000' + topic
    if (!bySection.has(key)) bySection.set(key, [])
    bySection.get(key).push(n)
  }
  for (const list of bySection.values()) {
    if (list.length < 2) continue
    warnings.push(
      'decision "' + String(list[0].data.topic || noteTitle(list[0])) + '" has ' + list.length + ' notes in ' + list[0].folder + ' (' + list.map((n) => n.path).join(', ') +
        '): they may give different answers. Merge them into one, with the older answers under History'
    )
  }
}

// Lessons: one note per subject in a section, and never the same subject as a decision there.
{
  const tagged = (n, tag) => n.data && n.folder !== DAILY_DIR && Array.isArray(n.data.tags) && n.data.tags.includes(tag)
  const keyOf = (n) => n.folder + '\u0000' + String(n.data.topic || noteTitle(n)).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const lessons = new Map()
  for (const n of notes.filter((x) => tagged(x, 'lesson'))) lessons.set(keyOf(n), [...(lessons.get(keyOf(n)) || []), n])
  for (const list of lessons.values()) {
    if (list.length > 1) warnings.push('lesson "' + String(list[0].data.topic || noteTitle(list[0])) + '" has ' + list.length + ' notes in ' + list[0].folder + ' (' + list.map((n) => n.path).join(', ') + '): merge them into one, with every time it came up')
  }
  for (const n of notes.filter((x) => tagged(x, 'decision'))) {
    const same = (lessons.get(keyOf(n)) || []).filter((x) => x !== n)
    if (same.length || tagged(n, 'lesson')) warnings.push(n.path + ': "' + String(n.data.topic || noteTitle(n)) + '" is filed as a decision and as a lesson' + (same.length ? ' (' + same.map((x) => x.path).join(', ') + ')' : '') + ': keep it in one place')
  }
}

// Daily notes that copy TASKS.md lines as checkboxes: task tools count those tasks twice.
{
  const copies = dailyTaskCopies(notes)
  const fixable = copies.filter((c) => c.kind !== 'ticked-open')
  if (fixable.length) {
    const inNotes = new Set(fixable.map((c) => c.path)).size
    warnings.push(
      fixable.length + (fixable.length === 1 ? ' to-do' : ' to-dos') + ' in ' + inNotes + (inNotes === 1 ? ' daily note' : ' daily notes') +
        (fixable.length === 1 ? ' copies a TASKS.md task as a checkbox, so task tools count it twice' : ' copy TASKS.md tasks as checkboxes, so task tools count them twice') +
        ': run node scripts/fix-daily-todos.mjs'
    )
  }
  for (const c of copies.filter((x) => x.kind === 'ticked-open')) {
    warnings.push(c.path + ': "' + c.line.trim() + '" is ticked here but still open in TASKS.md: tick it there if it is done')
  }
}

// INDEX.md, and once the brain is large, the section indexes in index/.
{
  const { files } = buildIndexes()
  const outOfDate = [...files].filter(([rel, text]) => {
    const full = path.join(ROOT, rel)
    return !fs.existsSync(full) || fs.readFileSync(full, 'utf8') !== text
  }).map(([rel]) => rel)
  const stale = staleIndexFiles(files)
  if (outOfDate.length || stale.length) {
    const names = [...outOfDate, ...stale]
    warnings.push((names.length === 1 && names[0] === 'INDEX.md' ? 'INDEX.md is' : names.slice(0, 3).join(', ') + (names.length > 3 ? ' and ' + (names.length - 3) + ' more' : '') + (names.length === 1 ? ' is' : ' are')) + ' out of date: run node scripts/index.mjs')
  }
}
const agents = syncAgents({ write: false })
if (agents.changed.length) warnings.push('AGENTS.md is out of date with brain.json (' + agents.changed.join(', ') + '): run node scripts/sync-agents.mjs --apply')

// This brain's own checks, in scripts/checks/.
{
  const own = await runChecks()
  errors.push(...own.errors)
  warnings.push(...own.warnings)
}

for (const e of errors) console.log('ERROR ' + e)
for (const w of warnings) console.log('WARN  ' + w)
console.log(
  (errors.length ? 'Problems found' : 'OK') + ': ' + notes.length + (notes.length === 1 ? ' note, ' : ' notes, ') +
    errors.length + (errors.length === 1 ? ' error, ' : ' errors, ') + warnings.length + (warnings.length === 1 ? ' warning.' : ' warnings.')
)
process.exit(errors.length ? 1 : 0)
