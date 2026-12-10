#!/usr/bin/env node
// Create today's daily note, with open tasks and what changed since the last one, then rebuild INDEX.md.
// Usage: node scripts/start-day.mjs [YYYY-MM-DD]
// Safe on a schedule: it never touches a daily note that is already there, and it works from any folder.
// In a brain with projects, Focus and Agenda stay at the top and the rest is split: General first,
// then one block per active project (and per archived project that still has open tasks).
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT, DAILY_DIR, GENERAL, today, formatNote, listNotes, linkTargets, linkTo, readBrain, listTasks, taskBullet, groupTasks, byDue, projectFor, projectName, isArchived, writeIndex } from './lib.mjs'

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

const brain = readBrain()
const notes = listNotes()
const targets = linkTargets(notes)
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

// Overdue first: earliest due date first puts every overdue task ahead of the rest.
// Plain bullets, not checkboxes: TASKS.md is the one list to tick, so task tools don't count a task twice.
const taskLine = (t) => taskBullet(t.line) + (t.due && t.due < date ? ' (overdue)' : '')
const TICK = 'Tick them off in [TASKS.md](../TASKS.md).'
const changedLines = (list) => [
  ...(list.length ? list.slice(0, 20).map((n) => '- ' + linkTo(n, targets)) : ['None.']),
  ...(list.length > 20 ? ['- and ' + (list.length - 20) + ' more in INDEX.md'] : []),
]

// When the user said yes to update checks and one is due, ask upgrade.mjs (it reads only the format's
// version number) and put one line at the top of the note when a new version is out. Never upgrades.
function updateLine() {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'brain.json'), 'utf8'))
  const script = path.join(ROOT, 'scripts', 'upgrade.mjs')
  if (!raw.updates || raw.updates.check !== true || !fs.existsSync(script)) return []
  const r = spawnSync(process.execPath, [script, '--check', '--json'], { cwd: ROOT, encoding: 'utf8', timeout: 20000 })
  try {
    const result = JSON.parse(String(r.stdout || '').trim().split(/\r?\n/).pop())
    if (result.status !== 'new') return []
    return ['> Brain format version ' + result.latest + ' is out (this brain is on ' + result.version + '). Say "upgrade the brain" to see what would change.', '']
  } catch {
    return []
  }
}

const tasks = listTasks(brain)
const top = [...updateLine(), '## Focus', '', '- ', '', '## Agenda', '', "Paste today's meetings here, one line each: time, meeting.", '']
let body

if (!brain.projects.length) {
  // A brain without projects: the same note as always.
  const sorted = tasks.map((t, i) => ({ ...t, i })).sort((a, b) => byDue(a, b) || a.i - b.i).map(taskLine)
  body = [...top, '## Meetings', '', '## To-dos', '', ...(sorted.length ? [...sorted, '', TICK] : ['None.']), '', '## New in this brain', '', ...changedLines(changed), '', '## Log', '']
} else {
  const groups = groupTasks(brain, tasks)
  const general = groups.find((g) => g.name === GENERAL)
  // Tasks under a heading that is no project still show, in General, with their heading.
  const stray = groups.filter((g) => g.name !== GENERAL && !g.project).flatMap((g) => g.tasks.map((t) => ({ ...t, line: t.line + ' (' + g.name + ')' })))
  const generalTasks = [...general.tasks, ...stray].sort(byDue)
  const block = (name, list, notesHere) => [
    '## ' + name,
    '',
    '### Meetings',
    '',
    '### To-dos',
    '',
    ...(list.length ? [...list.map(taskLine), '', TICK] : ['None.']),
    '',
    '### New in this brain',
    '',
    ...changedLines(notesHere),
    '',
    '### Log',
    '',
  ]
  body = [...top, ...block(GENERAL, generalTasks, changed.filter((n) => !projectFor(brain, n.folder)))]
  for (const g of groups.filter((x) => x.project)) {
    const notesHere = changed.filter((n) => n.folder === g.project.section)
    if (isArchived(g.project) && !g.tasks.length) continue
    body.push(...block(projectName(g.project), g.tasks, notesHere))
  }
}

fs.mkdirSync(path.join(ROOT, DAILY_DIR), { recursive: true })
const data = { title: 'Daily note ' + date, section: DAILY_DIR, tags: ['daily'], created: date, updated: date, summary: 'Daily note for ' + date + '.' }
fs.writeFileSync(file, formatNote(data, body.join('\n')))
writeIndex()
const n = tasks.length
const blocks = brain.projects.length ? ', split by project' : ''
console.log('Created ' + rel + ' with ' + n + (n === 1 ? ' open task' : ' open tasks') + ' and ' + changed.length + (changed.length === 1 ? ' changed note' : ' changed notes') + blocks + '.')
