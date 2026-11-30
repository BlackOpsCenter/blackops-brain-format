#!/usr/bin/env node
// Create today's daily note, with open tasks and what changed since the last one, then rebuild INDEX.md.
// Usage: node scripts/start-day.mjs [YYYY-MM-DD]
// Safe on a schedule: it never touches a daily note that is already there, and it works from any folder.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, DAILY_DIR, today, formatNote, listNotes, noteTitle, openTasks, writeIndex } from './lib.mjs'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const arg = process.argv[2]
if (arg && !DATE.test(arg)) {
  console.log('Usage: node scripts/start-day.mjs [YYYY-MM-DD]')
  process.exit(1)
}
const date = arg || today()
const rel = DAILY_DIR + '/daily-note-' + date + '.md'
const file = path.join(ROOT, rel)
if (fs.existsSync(file)) {
  console.log('The daily note for ' + date + ' is already there: ' + rel)
  process.exit(0)
}

function daysBefore(day, n) {
  const d = new Date(day + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

const notes = listNotes()
const earlier = notes
  .map((n) => /^daily-note-(\d{4}-\d{2}-\d{2})\.md$/.exec(path.basename(n.path)))
  .filter((m) => m && m[1] < date)
  .map((m) => m[1])
  .sort()
// What changed since the last daily note, or in the last week when there is none.
const since = earlier.length ? earlier[earlier.length - 1] : daysBefore(date, 7)
const changed = notes
  .filter((n) => n.folder !== DAILY_DIR && n.data)
  .filter((n) => {
    const u = String(n.data.updated || '')
    return DATE.test(u) && u >= since && u <= date
  })
  .sort((a, b) => String(b.data.updated).localeCompare(String(a.data.updated)) || a.path.localeCompare(b.path))

const due = (line) => {
  const m = /\u{1F4C5}\s*(\d{4}-\d{2}-\d{2})/u.exec(line)
  return m ? m[1] : ''
}
const tasks = openTasks()
  .map((line) => ({ line, due: due(line) }))
  .sort((a, b) => (a.due && b.due ? a.due.localeCompare(b.due) : a.due ? -1 : b.due ? 1 : 0))
  .map((t) => (t.due && t.due < date ? t.line + ' (overdue)' : t.line))

const body = [
  '## Focus',
  '',
  '- ',
  '',
  '## Agenda',
  '',
  "Paste today's meetings here, one line each: time, meeting.",
  '',
  '## Meetings',
  '',
  '## To-dos',
  '',
  ...(tasks.length ? tasks : ['None.']),
  '',
  '## New in this brain',
  '',
  ...(changed.length ? changed.slice(0, 20).map((n) => '- [[' + noteTitle(n) + ']]') : ['None.']),
  ...(changed.length > 20 ? ['- and ' + (changed.length - 20) + ' more in INDEX.md'] : []),
  '',
  '## Log',
  '',
].join('\n')

fs.mkdirSync(path.join(ROOT, DAILY_DIR), { recursive: true })
const data = { title: 'Daily note ' + date, section: DAILY_DIR, tags: ['daily'], created: date, updated: date, summary: 'Daily note for ' + date + '.' }
fs.writeFileSync(file, formatNote(data, body))
writeIndex()
console.log('Created ' + rel + ' with ' + tasks.length + (tasks.length === 1 ? ' open task' : ' open tasks') + ' and ' + changed.length + (changed.length === 1 ? ' changed note.' : ' changed notes.'))
