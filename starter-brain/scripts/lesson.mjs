#!/usr/bin/env node
// Save a lesson from a correction or a mistake: one note per subject, with every time it came up.
// It finds the note for the subject (a note tagged lesson whose topic, or title, matches) and adds to it,
// or makes one, then rebuilds INDEX.md. From the second time on it says to offer the user a lasting fix.
//
// Usage: node scripts/lesson.mjs "<topic>" --lesson "<what to do from now on>" [--wrong "<what went wrong>"]
//          [--skill <skill it is about>] [--section <section or project>] [--date YYYY-MM-DD] [--json]
//        node scripts/lesson.mjs --list [--all] [--skill <skill>] [--section <section>] [--json]
//        node scripts/lesson.mjs "<topic>" --to-skill <skill> [--apply]   add the lesson to every copy of a skill
//        node scripts/lesson.mjs "<topic>" --to-check <name>              record that scripts/checks/<name>.mjs catches it
//
// With no --section a new lesson goes in the lessons section when the brain has one, otherwise in
// reference/lessons/ (or lessons/ in the first shared section). A project's go in <project>/lessons/.
// --list leaves out lessons that moved into a skill or a check; --all shows those too.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, SECTIONS_DIR, DAILY_DIR, readBrain, findProject, projectFor, listNotes, noteTitle, fileName, slugify, today, formatNote, writeIndex } from './lib.mjs'
import { SKILL_PLACES, LESSONS_HEADING, splitLessons } from './upgrade.mjs'

const USAGE =
  'Usage: node scripts/lesson.mjs "<topic>" --lesson "<what to do from now on>" [--wrong "<what went wrong>"] [--skill <skill>]\n' +
  '         [--section <section or project>] [--date YYYY-MM-DD] [--json]\n' +
  '       node scripts/lesson.mjs --list [--all] [--skill <skill>] [--section <section>] [--json]\n' +
  '       node scripts/lesson.mjs "<topic>" --to-skill <skill> [--apply]\n' +
  '       node scripts/lesson.mjs "<topic>" --to-check <name>'
const DATE = /^\d{4}-\d{2}-\d{2}$/
const LESSONS = 'lessons'
const TIMES = '## Times it came up'
// The first line under a skill's lessons: a lesson often corrects one of the skill's own steps.
const INTRO = "The user's own corrections. Where one differs from the steps above, follow the lesson."
const SWITCHES = ['--json', '--list', '--all', '--apply']
const VALUES = ['--lesson', '--wrong', '--skill', '--section', '--date', '--to-skill', '--to-check']

const args = process.argv.slice(2)
const flags = {}
const positional = []
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--help' || a === '-h') {
    console.log(USAGE)
    process.exit(0)
  }
  if (SWITCHES.includes(a)) flags[a.slice(2)] = true
  else if (VALUES.includes(a)) flags[a.slice(2)] = args[++i] === undefined ? '' : args[i]
  else if (a.startsWith('--')) fail('Unknown option ' + a + '.\n' + USAGE)
  else positional.push(a)
}

function fail(message) {
  if (flags.json) console.log(JSON.stringify({ ok: false, error: message }))
  else console.log(message)
  process.exit(1)
}

// One line, no surrounding space: everything here goes on a single line of the note.
const line = (s) => String(s || '').replace(/\s+/g, ' ').trim()
// Topics match whatever their case, spacing or punctuation.
const topicKey = (s) => line(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const noteTopic = (n) => line(n.data.topic || noteTitle(n))
const hasTag = (n, tag) => Array.isArray(n.data.tags) && n.data.tags.includes(tag)

// How many times it came up: the dated lines under "## Times it came up", up to the next heading.
function lessonTimes(n) {
  const lines = n.body.split('\n')
  const start = lines.indexOf(TIMES)
  let times = 0
  for (let i = start + 1; start >= 0 && i < lines.length && !lines[i].startsWith('## '); i++) if (/^- \d{4}-\d{2}-\d{2}/.test(lines[i])) times++
  return Math.max(1, times)
}

const brain = readBrain()

function sectionFor(name) {
  if (!name) return ''
  if (brain.sections.includes(name)) return name
  const project = findProject(brain, name)
  if (project) return project.section
  fail('Unknown section "' + name + '". Sections: ' + brain.sections.join(', '))
}

function currentLesson(n) {
  const m = /^\*\*Lesson:\*\*\s*(.*)$/m.exec(n.body)
  return line(m ? m[1] : n.data.summary)
}

const section = sectionFor(flags.section)
const notes = listNotes().filter((n) => n.data && n.folder !== DAILY_DIR).map((n) => ({ ...n, body: n.body.replace(/\r\n/g, '\n') }))
const lessons = notes.filter((n) => hasTag(n, 'lesson') && (!section || n.folder === section))

if (flags.list) {
  const rows = lessons
    .map((n) => ({ topic: noteTopic(n), lesson: currentLesson(n), times: lessonTimes(n), skill: line(n.data.skill), moved_to: line(n.data.moved_to), path: n.path }))
    .filter((r) => (flags.all || !r.moved_to) && (!flags.skill || r.skill === flags.skill))
  if (flags.json) console.log(JSON.stringify({ ok: true, lessons: rows }, null, 2))
  else if (!rows.length) console.log('No lessons ' + (flags.all ? 'saved' : 'to remember') + (section ? ' in ' + section : '') + (flags.skill ? ' about ' + flags.skill : '') + '.')
  else for (const r of rows) console.log('- ' + r.topic + ': ' + r.lesson + ' (' + (r.skill ? r.skill + ', ' : '') + 'came up ' + (r.times === 1 ? 'once' : r.times + ' times') + (r.moved_to ? ', now in ' + r.moved_to : '') + ', ' + r.path + ')')
  const moved = flags.all || flags.json ? 0 : lessons.filter((n) => line(n.data.moved_to) && (!flags.skill || line(n.data.skill) === flags.skill)).length
  if (moved) console.log((moved === 1 ? '1 more is' : moved + ' more are') + ' in a skill or a check by now (--all shows ' + (moved === 1 ? 'it' : 'them') + ').')
  process.exit(0)
}

const topic = line(positional.join(' '))
if (!topic) fail(USAGE)
if (topic.length > 120) fail('Keep the topic short (120 characters at most): it names the subject, not the lesson.')
const date = flags.date ? String(flags.date) : today()
if (!DATE.test(date)) fail('--date must look like 2026-01-31')

const matches = lessons.filter((n) => topicKey(noteTopic(n)) === topicKey(topic))
if (matches.length > 1) {
  fail('More than one lesson has the topic "' + topic + '": ' + matches.map((n) => n.path).join(', ') + '. Name one with --section, or merge them first.')
}
const note = matches[0]

// writeIndex() can say that it updated AGENTS.md: with --json, only the JSON is printed.
function reindex() {
  const log = console.log
  if (flags.json) console.log = () => {}
  writeIndex()
  console.log = log
}

function save(n, data, body) {
  fs.writeFileSync(path.join(ROOT, n.path), formatNote(data, body))
  reindex()
}

// --- Move a lesson somewhere nobody has to remember it ---------------------------------------------
if (flags['to-skill'] !== undefined || flags['to-check'] !== undefined) {
  if (!note) fail('No lesson has the topic "' + topic + '". Run node scripts/lesson.mjs --list --all to see them.')

  if (flags['to-check'] !== undefined) {
    const name = String(flags['to-check']).replace(/^scripts\/checks\//, '').replace(/\.mjs$/, '')
    const rel = 'scripts/checks/' + name + '.mjs'
    if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) fail('--to-check takes a name in lowercase with hyphens, for scripts/checks/<name>.mjs.')
    if (!fs.existsSync(path.join(ROOT, rel))) fail('There is no ' + rel + ' yet. Write the check first (see Checks in the learn-from-corrections skill), then record it here.')
    save(note, { ...note.data, updated: date, moved_to: rel }, note.body)
    if (flags.json) console.log(JSON.stringify({ ok: true, action: 'moved', path: note.path, moved_to: rel }))
    else console.log(note.path + ' now says ' + rel + ' catches it.')
    process.exit(0)
  }

  const skill = String(flags['to-skill'])
  if (!/^[a-z0-9][a-z0-9-]*$/.test(skill)) fail('--to-skill takes a skill name, like tasks.')
  const copies = SKILL_PLACES.map((p) => p.path(skill)).filter((rel) => fs.existsSync(path.join(ROOT, rel)))
  if (!copies.length) fail('This brain has no skill called "' + skill + '". Skills: ' + (brain.skills || []).join(', '))
  // The mark at the end names the lesson's note, so moving it again replaces the line instead of adding a second one.
  const mark = '(lesson: ' + fileName(note) + ')'
  const want = '- ' + currentLesson(note) + ' ' + mark
  if (!flags.json) console.log((flags.apply ? 'Added to' : 'Would add to') + ' ' + copies.join(', ') + ', under ' + LESSONS_HEADING.replace('## ', '') + ':\n  ' + want)
  if (!flags.apply) {
    if (flags.json) console.log(JSON.stringify({ ok: true, action: 'would-move', path: note.path, files: copies, line: want }))
    else console.log('Nothing changed yet: add --apply.')
    process.exit(0)
  }
  for (const rel of copies) {
    const { base, lessons: part } = splitLessons(fs.readFileSync(path.join(ROOT, rel), 'utf8'))
    const kept = part.split('\n').filter((l) => l.trim() && l !== LESSONS_HEADING && l !== INTRO && !l.endsWith(mark))
    fs.writeFileSync(path.join(ROOT, rel), base.replace(/\n*$/, '\n') + '\n' + [LESSONS_HEADING, '', INTRO, '', ...kept, want].join('\n') + '\n')
  }
  const moved = 'the ' + skill + ' skill'
  save(note, { ...note.data, updated: date, skill, moved_to: moved }, note.body)
  if (flags.json) console.log(JSON.stringify({ ok: true, action: 'moved', path: note.path, moved_to: moved, files: copies, line: want }))
  process.exit(0)
}

// --- Save a lesson ---------------------------------------------------------------------------------
const lesson = line(flags.lesson)
const wrong = line(flags.wrong)
if (!note && !lesson) fail(USAGE)

// A choice the user made is a decision, not a lesson: one subject lives in one place.
const decision = notes.find((n) => hasTag(n, 'decision') && topicKey(noteTopic(n)) === topicKey(topic) && (!section || n.folder === section))
if (!note && decision) {
  fail('"' + topic + '" is already a decision (' + decision.path + '). If the user changed their answer, log it with node scripts/decision.mjs. If this is about how you work, give the lesson a topic of its own.')
}

function report(action, rel, times, movedTo, text) {
  const next =
    times < 2
      ? ''
      : movedTo
        ? 'It is already in ' + movedTo + ' and still came up. Offer the user a stronger fix: ' + (movedTo.startsWith('scripts/') ? 'the check misses this case.' : 'a check in scripts/checks/, if a script can spot it.')
        : 'It came up ' + times + ' times. Offer the user a lasting fix: a check in scripts/checks/ if a script can spot it, otherwise a line in the skill (--to-skill).'
  if (flags.json) return console.log(JSON.stringify({ ok: true, action, path: rel, topic, lesson: text, times, moved_to: movedTo || null, next: next || null }))
  if (action === 'unchanged') console.log(rel + ' already has that for this day. Nothing changed. If it did happen again, say in --wrong what was different this time.')
  else console.log((action === 'created' ? 'Created ' : 'Updated ') + rel + ' and INDEX.md.')
  if (next && action !== 'unchanged') console.log(next)
}

if (!note) {
  const shared = brain.sections.filter((s) => !projectFor(brain, s))
  const target = section || [LESSONS, 'reference'].find((s) => shared.includes(s)) || shared[0]
  if (!target) fail('This brain has no shared section to keep lessons in. Name a project with --section.')
  const dir = path.join(ROOT, SECTIONS_DIR, target, ...(target === LESSONS ? [] : [LESSONS]))
  const file = path.join(dir, slugify(topic) + '.md')
  const rel = path.relative(ROOT, file).split(path.sep).join('/')
  if (fs.existsSync(file)) fail('A note already exists at ' + rel + ' and is not a lesson about "' + topic + '". Pick another topic.')
  const data = { title: topic.charAt(0).toUpperCase() + topic.slice(1), section: target, tags: ['lesson'], created: date, updated: date, summary: lesson, topic }
  if (flags.skill) data.skill = line(flags.skill)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(file, formatNote(data, '**Lesson:** ' + lesson + '\n\n' + TIMES + '\n\n- ' + date + ': ' + (wrong || 'First saved.') + '\n'))
  reindex()
  report('created', rel, 1, '', lesson)
  process.exit(0)
}

// The subject came up before: add this time, newest first, and take the new wording if there is one.
const old = currentLesson(note)
const text = lesson || old
const entry = '- ' + date + ': ' + (wrong || 'Came up again.') + (text !== old ? ' The lesson said: ' + old : '')
const movedTo = line(note.data.moved_to)
if (text === old && note.body.split('\n').includes(entry)) {
  report('unchanged', note.path, lessonTimes(note), movedTo, text)
  process.exit(0)
}
let body = /^\*\*Lesson:\*\*/m.test(note.body) ? note.body.replace(/^\*\*Lesson:\*\*.*$/m, () => '**Lesson:** ' + text) : '**Lesson:** ' + text + '\n\n' + note.body.replace(/^\n+/, '')
if (body.split('\n').includes(TIMES)) body = body.replace(new RegExp('^' + TIMES + '\\n+', 'm'), () => TIMES + '\n\n' + entry + '\n')
else body = body.replace(/\n*$/, '\n\n') + TIMES + '\n\n' + entry + '\n'
const data = { ...note.data, updated: date, summary: text, topic: note.data.topic || topic }
if (flags.skill) data.skill = line(flags.skill)
save(note, data, body)
report('updated', note.path, lessonTimes({ body }), movedTo, text)
