#!/usr/bin/env node
// Log a decision the user made: one note per subject, the current answer on top and older answers under History.
// It finds the note for the subject (a note tagged decision whose topic, or title, matches) or makes one,
// then rebuilds INDEX.md.
//
// Usage: node scripts/decision.mjs "<topic>" --answer "<the user's answer>" [--question "..."] [--why "..."]
//          [--asked-by "<agent or person>"] [--section <decisions or a project>] [--reason "<why it changed>"]
//          [--date YYYY-MM-DD] [--json]
//        node scripts/decision.mjs --list [--section <section>] [--json]
//
// With no --section it looks in every section. One note for the topic: that note is updated.
// None: a new note goes in decisions (or in <project>/decisions/ with --section <project>).
// More than one: it stops and asks for --section.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, SECTIONS_DIR, readBrain, findProject, listNotes, noteTitle, slugify, today, formatNote, writeIndex } from './lib.mjs'

const USAGE =
  'Usage: node scripts/decision.mjs "<topic>" --answer "<the answer>" [--question "..."] [--why "..."] [--asked-by "..."]\n' +
  '         [--section <decisions or a project>] [--reason "<why it changed>"] [--date YYYY-MM-DD] [--json]\n' +
  '       node scripts/decision.mjs --list [--section <section>] [--json]'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const DECISIONS = 'decisions'

const args = process.argv.slice(2)
const flags = {}
const positional = []
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--help' || a === '-h') {
    console.log(USAGE)
    process.exit(0)
  }
  if (a === '--json' || a === '--list') {
    flags[a.slice(2)] = true
  } else if (a.startsWith('--')) {
    flags[a.slice(2)] = args[i + 1] === undefined ? '' : args[i + 1]
    i++
  } else {
    positional.push(a)
  }
}

function fail(message) {
  if (flags.json) console.log(JSON.stringify({ ok: false, error: message }))
  else console.log(message)
  process.exit(1)
}

// One line, no surrounding space: answers and reasons go on a single line of the note.
const line = (s) => String(s || '').replace(/\s+/g, ' ').trim()
// Topics match whatever their case, spacing or punctuation.
const topicKey = (s) => line(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const brain = readBrain()

// The section a --section names: a section slug, or a project by its section or name.
function sectionFor(name) {
  if (!name) return ''
  if (brain.sections.includes(name)) return name
  const project = findProject(brain, name)
  if (project) return project.section
  fail('Unknown section "' + name + '". Sections: ' + brain.sections.join(', '))
}

const isDecision = (n) => n.data && Array.isArray(n.data.tags) && n.data.tags.includes('decision')
const noteTopic = (n) => line((n.data && n.data.topic) || noteTitle(n))

// The current answer in a note: its **Answer:** line, or its summary for a note in the older shape.
function currentAnswer(n) {
  const m = /^\*\*Answer:\*\*\s*(.*)$/m.exec(n.body)
  return line(m ? m[1] : n.data.summary || '')
}

const section = sectionFor(flags.section)
const decisions = listNotes().filter((n) => isDecision(n) && n.folder !== 'daily' && (!section || n.folder === section))

if (flags.list) {
  const rows = decisions.map((n) => ({ topic: noteTopic(n), answer: currentAnswer(n), decided: n.data.decided || n.data.updated || '', path: n.path }))
  if (flags.json) console.log(JSON.stringify({ ok: true, decisions: rows }, null, 2))
  else if (!rows.length) console.log('No decisions logged' + (section ? ' in ' + section : '') + '.')
  else for (const r of rows) console.log('- ' + r.topic + ': ' + r.answer + ' (' + (r.decided || 'no date') + ', ' + r.path + ')')
  process.exit(0)
}

const topic = line(positional.join(' '))
const answer = line(flags.answer)
if (!topic || !answer) fail(USAGE)
if (topic.length > 120) fail('Keep the topic short (120 characters at most): it names the subject, not the answer.')
const date = flags.date ? String(flags.date) : today()
if (!DATE.test(date)) fail('--date must look like 2026-01-31')
const askedBy = line(flags['asked-by'])

const matches = decisions.filter((n) => topicKey(noteTopic(n)) === topicKey(topic))
if (matches.length > 1) {
  fail('More than one decision note has the topic "' + topic + '": ' + matches.map((n) => n.path).join(', ') + '. Name one with --section, or merge them first.')
}

// The block at the top of a decision note: the current answer and where it came from.
function currentBlock({ question, answer, why, askedBy, date }) {
  const lines = []
  if (question) lines.push('**Question:** ' + question)
  lines.push('**Answer:** ' + answer)
  if (why) lines.push('**Why:** ' + why)
  lines.push(askedBy ? '**Asked by:** ' + askedBy + ' on ' + date : '**Decided:** ' + date)
  return lines.join('  \n') + '\n'
}

// The body split into the part before its first ## heading and its ## sections.
function splitBody(body) {
  const parts = String(body || '').split(/^(?=## )/m)
  const top = parts[0].startsWith('## ') ? '' : parts.shift()
  return { top, sections: parts }
}

function report(action, rel) {
  if (flags.json) console.log(JSON.stringify({ ok: true, action, path: rel, topic, answer }))
  else if (action === 'unchanged') console.log(rel + ' already has that answer. Nothing changed.')
  else console.log((action === 'created' ? 'Created ' : 'Updated ') + rel + ' and INDEX.md.')
}

if (!matches.length) {
  // A new note: in decisions, or in <project>/decisions/ for a project.
  const target = section || DECISIONS
  if (!brain.sections.includes(target)) fail('This brain has no ' + DECISIONS + ' section. Name one with --section.')
  const inProject = Boolean(findProject(brain, target))
  const dir = path.join(ROOT, SECTIONS_DIR, target, ...(inProject ? [DECISIONS] : []))
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, slugify(topic) + '.md')
  const rel = path.relative(ROOT, file).split(path.sep).join('/')
  if (fs.existsSync(file)) fail('A note already exists at ' + rel + ' and is not a decision about "' + topic + '". Pick another topic, or tag that note decision and give it this topic.')
  const tags = ['decision', ...String(flags.tags || '').split(',').map((t) => t.trim()).filter((t) => t && t !== 'decision')]
  const data = { title: topic.charAt(0).toUpperCase() + topic.slice(1), section: target, tags, created: date, updated: date, summary: answer, topic, decided: date }
  if (askedBy) data.asked_by = askedBy
  fs.writeFileSync(file, formatNote(data, currentBlock({ question: line(flags.question), answer, why: line(flags.why), askedBy, date })))
  writeIndex()
  report('created', rel)
  process.exit(0)
}

// An existing note: the new answer goes on top and the old one moves to History.
const note = matches[0]
const full = path.join(ROOT, note.path)
const old = currentAnswer(note)
if (old === answer) {
  report('unchanged', note.path)
  process.exit(0)
}
const { top, sections } = splitBody(note.body)
const newShape = /^\*\*Answer:\*\*/m.test(top)
const oldQuestion = (/^\*\*Question:\*\*\s*(.*)$/m.exec(top) || [])[1]
const oldWhy = line((/^\*\*Why:\*\*\s*(.*)$/m.exec(top) || [])[1]).replace(/[.\s]+$/, '')
const oldDate = note.data.decided || note.data.updated || note.data.created || 'an earlier date'
const oldBy = note.data.asked_by ? ' (asked by ' + note.data.asked_by + ')' : ''
const reason = line(flags.reason)
const entry = '- ' + oldDate + ': ' + (old.replace(/[.\s]+$/, '') || 'no answer recorded') + oldBy + (oldWhy ? '. Why: ' + oldWhy : '') + '. Replaced on ' + date + (reason ? ': ' + reason : '') + '.\n'

let earlier = ''
const rest = []
for (const s of sections) {
  if (/^## History\s*$/.test(s.split('\n')[0])) earlier += s.replace(/^## History\s*\n+/, '').replace(/\n+$/, '') + '\n'
  else rest.push(s.replace(/\n+$/, '') + '\n')
}
const history = '## History\n\n' + entry + earlier
// Anything else at the top (a note in the older shape, or lines added by hand) stays, under Earlier notes.
const extra = newShape ? top.split('\n').filter((l) => !/^\*\*(Question|Answer|Why|Asked by|Decided):\*\*/.test(l)).join('\n').trim() : top.trim()
if (extra) {
  const i = rest.findIndex((s) => /^## Earlier notes\s*$/.test(s.split('\n')[0]))
  if (i === -1) rest.unshift('## Earlier notes\n\n' + extra + '\n')
  else rest[i] = rest[i].replace(/\n+$/, '') + '\n\n' + extra + '\n'
}

const question = line(flags.question) || line(oldQuestion)
const body = [currentBlock({ question, answer, why: line(flags.why), askedBy, date }), history, ...rest].join('\n')
const data = { ...note.data, updated: date, summary: answer, topic: note.data.topic || topic, decided: date }
if (askedBy) data.asked_by = askedBy
else delete data.asked_by
if (!data.tags.includes('decision')) data.tags = ['decision', ...data.tags]
fs.writeFileSync(full, formatNote(data, body))
writeIndex()
report('updated', note.path)
