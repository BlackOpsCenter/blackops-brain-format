#!/usr/bin/env node
// Create a note with valid frontmatter, then rebuild INDEX.md.
// Usage: node scripts/new-note.mjs <section> "<title>" [--folder <subfolder>] [--summary "..."] [--tags a,b] [--body "..."]
// --folder puts the note in a subfolder of the section (for example meetings); its section stays the top folder.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, SECTIONS_DIR, DAILY_DIR, readBrain, slugify, today, formatNote, writeIndex } from './lib.mjs'
import { printChecks } from './run-checks.mjs'

const args = process.argv.slice(2)
const flags = {}
const positional = []
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) {
    flags[args[i].slice(2)] = args[i + 1] === undefined ? '' : args[i + 1]
    i++
  } else {
    positional.push(args[i])
  }
}

const [section, ...titleParts] = positional
const title = titleParts.join(' ').trim()
const brain = readBrain()
if (!section || !title) {
  console.log('Usage: node scripts/new-note.mjs <section> "<title>" [--folder <subfolder>] [--summary "..."] [--tags a,b] [--body "..."]')
  console.log('Sections: ' + brain.sections.join(', ') + ', daily')
  process.exit(1)
}
if (section !== DAILY_DIR && !brain.sections.includes(section)) {
  console.log('Unknown section "' + section + '". Sections: ' + brain.sections.join(', ') + ', daily')
  process.exit(1)
}

// A subfolder is one or more plain folder names, like meetings or meetings/transcripts.
const folder = String(flags.folder || '').split('/').map((p) => p.trim()).filter(Boolean)
if (folder.length && section === DAILY_DIR) {
  console.log('Daily notes have no subfolders: leave out --folder.')
  process.exit(1)
}
if (folder.some((p) => !/^[a-z0-9][a-z0-9-]*$/.test(p))) {
  console.log('--folder takes lowercase folder names with hyphens, like meetings or meetings/transcripts.')
  process.exit(1)
}
const dir = section === DAILY_DIR ? path.join(ROOT, DAILY_DIR) : path.join(ROOT, SECTIONS_DIR, section, ...folder)
fs.mkdirSync(dir, { recursive: true })
const file = path.join(dir, slugify(title) + '.md')
const rel = path.relative(ROOT, file).split(path.sep).join('/')
if (fs.existsSync(file)) {
  console.log('A note already exists at ' + rel + '. Open it and add to it instead.')
  process.exit(1)
}

const date = today()
const tags = String(flags.tags || '').split(',').map((t) => t.trim()).filter(Boolean)
const data = { title, section, tags, created: date, updated: date, summary: flags.summary || '' }
fs.writeFileSync(file, formatNote(data, flags.body ? flags.body + '\n' : ''))
writeIndex()
console.log('Created ' + rel + ' and updated INDEX.md.')
await printChecks()
