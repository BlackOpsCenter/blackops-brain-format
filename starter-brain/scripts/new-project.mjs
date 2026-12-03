#!/usr/bin/env node
// Start a project: a section marked as a project in brain.json, with its folder, an overview note,
// the recommended subfolders and a heading in TASKS.md. Then rebuild INDEX.md.
// Usage: node scripts/new-project.mjs <section> "<Project name>" [--status active|archived] [--repo <url>] [--branch <name>] [--pr <url>]
// --repo, --branch and --pr go in the overview note's frontmatter: where the project's work lives.
// On a section that already exists it only adds what's missing: the project entry, its folder and
// its TASKS.md heading. It never moves, renames or rewrites a note.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, SECTIONS_DIR, OUTPUTS_DIR, MAX_SECTIONS, GENERAL, readBrainRaw, writeBrainRaw, slugify, today, formatNote, writeIndex } from './lib.mjs'

const RESERVED = ['daily', 'scripts', 'skills', 'outputs']
const SUBFOLDERS = ['meetings', 'meetings/transcripts', 'decisions', 'reference']

const args = process.argv.slice(2)
const flags = {}
const positional = []
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) flags[args[i].slice(2)] = args[++i] || ''
  else positional.push(args[i])
}
const [section, ...nameParts] = positional
const name = nameParts.join(' ').trim()
const status = flags.status || 'active'
if (!section || !name) {
  console.log('Usage: node scripts/new-project.mjs <section> "<Project name>" [--status active|archived] [--repo <url>] [--branch <name>] [--pr <url>]')
  process.exit(1)
}
if (!/^[a-z0-9][a-z0-9-]*$/.test(section) || RESERVED.includes(section)) {
  console.log('The section must be a lowercase slug with hyphens (like project-alpha), and not ' + RESERVED.join(', ') + '.')
  process.exit(1)
}
if (status !== 'active' && status !== 'archived') {
  console.log('--status is active or archived.')
  process.exit(1)
}
if (name.toLowerCase() === GENERAL.toLowerCase()) {
  console.log('"' + GENERAL + '" is the heading for to-dos with no project; pick another name.')
  process.exit(1)
}

const raw = readBrainRaw()
const sections = Array.isArray(raw.sections) ? raw.sections : []
const projects = Array.isArray(raw.projects) ? raw.projects : []
const done = []
const existingSection = sections.includes(section)
const clash = projects.find((p) => p.section !== section && String(p.name || '').toLowerCase() === name.toLowerCase())
if (clash) {
  console.log('Project "' + clash.section + '" already has the name "' + name + '".')
  process.exit(1)
}

if (!existingSection) {
  if (sections.length >= MAX_SECTIONS) {
    console.log('brain.json already has ' + MAX_SECTIONS + ' sections, the most a brain can have.')
    process.exit(1)
  }
  sections.push(section)
  done.push('added "' + section + '" to sections')
}
let project = projects.find((p) => p.section === section)
if (!project) {
  project = { section, name, status }
  projects.push(project)
  done.push('marked it as the project "' + name + '"')
}

// Keep brain.json's key order, with projects right after sections.
const next = {}
for (const [k, v] of Object.entries(raw)) {
  if (k === 'projects') continue
  next[k] = k === 'sections' ? sections : v
  if (k === 'sections') next.projects = projects
}
if (!('sections' in next)) {
  next.sections = sections
  next.projects = projects
}
writeBrainRaw(next)

const dir = path.join(ROOT, SECTIONS_DIR, section)
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true })
  done.push('created sections/' + section + '/')
}
if (!existingSection) {
  for (const sub of SUBFOLDERS) {
    const full = path.join(dir, sub)
    if (fs.existsSync(full)) continue
    fs.mkdirSync(full, { recursive: true })
    fs.writeFileSync(path.join(full, '.gitkeep'), '')
  }
  const title = name + ' overview'
  const file = path.join(dir, slugify(title) + '.md')
  if (!fs.existsSync(file)) {
    const date = today()
    const body = ['## Goal', '', 'None yet.', '', '## People', '', 'None yet.', '', '## Status', '', 'Started ' + date + '.', ''].join('\n')
    const data = { title, section, tags: ['project', 'overview'], created: date, updated: date, summary: 'What ' + name + ' is, who is on it and where it stands.' }
    for (const key of ['repo', 'branch', 'pr']) if (flags[key]) data[key] = flags[key]
    fs.writeFileSync(file, formatNote(data, body))
    done.push('wrote the overview note')
  }
  const outputs = path.join(ROOT, OUTPUTS_DIR, section)
  if (!fs.existsSync(outputs)) {
    fs.mkdirSync(outputs, { recursive: true })
    fs.writeFileSync(path.join(outputs, '.gitkeep'), '')
  }
}

// TASKS.md: a ### General heading first under ## Open, then one ### heading per project.
const tasksFile = path.join(ROOT, 'TASKS.md')
let lines = fs.existsSync(tasksFile) ? fs.readFileSync(tasksFile, 'utf8').split('\n') : ['# Tasks', '', '## Open', '', '## Done', '']
let open = lines.findIndex((l) => /^## Open\s*$/.test(l))
if (open === -1) {
  const doneAt = lines.findIndex((l) => /^## Done\s*$/.test(l))
  const at = doneAt === -1 ? lines.length : doneAt
  lines.splice(at, 0, '## Open', '')
  open = at
}
const endOfOpen = () => {
  const i = lines.findIndex((l, j) => j > open && /^##\s/.test(l) && !/^###/.test(l))
  return i === -1 ? lines.length : i
}
const hasHeading = (h) => lines.slice(open, endOfOpen()).some((l) => new RegExp('^###\\s+' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i').test(l))
if (!hasHeading(GENERAL)) {
  lines.splice(open + 1, 0, '', '### ' + GENERAL)
  done.push('added a ' + GENERAL + ' heading to TASKS.md')
}
const projectHeading = project.name || name
if (!hasHeading(projectHeading) && !hasHeading(section)) {
  let at = endOfOpen()
  while (at > open + 1 && lines[at - 1].trim() === '') at--
  lines.splice(at, 0, '', '### ' + projectHeading)
  done.push('added a ' + projectHeading + ' heading to TASKS.md')
}
// One blank line between blocks, ending with a newline.
const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n*$/, '\n')
fs.writeFileSync(tasksFile, text)

writeIndex()
console.log(done.length ? 'Project "' + (project.name || name) + '": ' + done.join(', ') + '. INDEX.md rebuilt.' : 'Project "' + (project.name || name) + '" was already set up. Nothing to add.')
