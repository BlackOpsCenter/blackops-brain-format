#!/usr/bin/env node
// Check every note's frontmatter, its section and its [[links]]. Usage: node scripts/validate.mjs
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, SECTIONS_DIR, DAILY_DIR, MAX_SECTIONS, GENERAL, readBrain, listNotes, noteTitle, buildIndex, taskHeadings, findProject } from './lib.mjs'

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

// TASKS.md headings name a project or General.
for (const h of taskHeadings()) {
  if (h.toLowerCase() === GENERAL.toLowerCase() || findProject(brain, h)) continue
  warnings.push('TASKS.md: heading "' + h + '" is not a project in brain.json or ' + GENERAL)
}

const names = new Set()
for (const n of notes) {
  names.add(noteTitle(n).toLowerCase())
  names.add(path.basename(n.path, '.md').toLowerCase())
}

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
  if (!n.data.summary) warnings.push(n.path + ': no summary (the index shows it)')
  const links = n.body.match(/\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/g) || []
  // key_notes (where work lives, on a project's overview note) are links too.
  const keyNotes = n.data.key_notes === undefined ? [] : Array.isArray(n.data.key_notes) ? n.data.key_notes : [n.data.key_notes]
  for (const k of keyNotes) links.push(...(String(k).match(/\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/g) || []))
  for (const link of links) {
    const target = link.replace(/^\[\[/, '').replace(/\]\]$/, '').split(/[#|]/)[0].trim().toLowerCase()
    if (target && !names.has(target)) warnings.push(n.path + ': link ' + link + ' points to no note')
  }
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

const indexFile = path.join(ROOT, 'INDEX.md')
const current = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : ''
if (current !== buildIndex()) warnings.push('INDEX.md is out of date: run node scripts/index.mjs')

for (const e of errors) console.log('ERROR ' + e)
for (const w of warnings) console.log('WARN  ' + w)
console.log(
  (errors.length ? 'Problems found' : 'OK') + ': ' + notes.length + (notes.length === 1 ? ' note, ' : ' notes, ') +
    errors.length + (errors.length === 1 ? ' error, ' : ' errors, ') + warnings.length + (warnings.length === 1 ? ' warning.' : ' warnings.')
)
process.exit(errors.length ? 1 : 0)
