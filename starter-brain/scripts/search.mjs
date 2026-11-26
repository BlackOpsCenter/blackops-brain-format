#!/usr/bin/env node
// Search the notes. Usage: node scripts/search.mjs <words...>
import { listNotes, noteTitle } from './lib.mjs'

const terms = process.argv.slice(2).join(' ').toLowerCase().split(/\s+/).filter((t) => t.length > 1)
if (!terms.length) {
  console.log('Usage: node scripts/search.mjs <words to look for>')
  process.exit(1)
}

function count(text, term) {
  let n = 0
  let i = text.indexOf(term)
  while (i !== -1 && n < 20) {
    n++
    i = text.indexOf(term, i + term.length)
  }
  return n
}

const results = []
for (const note of listNotes()) {
  const title = noteTitle(note).toLowerCase()
  const tags = (note.data && Array.isArray(note.data.tags) ? note.data.tags : []).join(' ').toLowerCase()
  const summary = String((note.data && note.data.summary) || '').toLowerCase()
  const body = note.body.toLowerCase()
  let score = 0
  let matched = 0
  for (const term of terms) {
    const s = count(title, term) * 5 + count(tags, term) * 3 + count(summary, term) * 2 + count(body, term)
    if (s > 0) matched++
    score += s
  }
  if (!score) continue
  // Notes that hold every word come first.
  score += matched === terms.length ? 100 : 0
  const line = note.body.split(/\r?\n/).find((l) => terms.some((t) => l.toLowerCase().includes(t))) || ''
  results.push({ note, score, line: line.trim().slice(0, 160) })
}

results.sort((a, b) => b.score - a.score || a.note.path.localeCompare(b.note.path))
if (!results.length) {
  console.log('No notes match: ' + terms.join(' '))
} else {
  for (const r of results.slice(0, 10)) {
    console.log(r.note.path + ' | ' + noteTitle(r.note) + ' | score ' + r.score)
    if (r.line) console.log('    ' + r.line)
  }
  if (results.length > 10) console.log('(' + (results.length - 10) + ' more)')
}
