#!/usr/bin/env node
// Check every note's frontmatter, its section and its [[links]]. Usage: node scripts/validate.mjs
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, DAILY_DIR, readBrain, listNotes, noteTitle, buildIndex } from './lib.mjs'

const brain = readBrain()
const notes = listNotes()
const errors = []
const warnings = []
const DATE = /^\d{4}-\d{2}-\d{2}$/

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
  for (const link of links) {
    const target = link.replace(/^\[\[/, '').replace(/\]\]$/, '').split(/[#|]/)[0].trim().toLowerCase()
    if (target && !names.has(target)) warnings.push(n.path + ': link ' + link + ' points to no note')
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
