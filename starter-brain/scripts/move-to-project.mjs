#!/usr/bin/env node
// Move notes and to-dos into a project. Shows what it would do unless you add --apply.
//
// Usage:
//   node scripts/move-to-project.mjs <project> --from <section> [--into <subfolder>] [--apply]
//       Move every note in sections/<section>/ into sections/<project>/<subfolder>/ (the subfolder
//       defaults to the section's name). Only each note's section: line changes.
//   node scripts/move-to-project.mjs <project> --tasks [--match <words>] [--apply]
//       Move open to-dos from General (or from under no heading) to the project's heading in
//       TASKS.md, word for word. In a brain with more than one project, say which with --match,
//       or pass --all to move every General to-do.
//
// Both can run together. Nothing changes without --apply. It refuses if a note would land on a
// file that already exists. Afterwards it rebuilds INDEX.md and runs validate.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT, SECTIONS_DIR, GENERAL, readBrain, listNotes, findProject, projectName, writeIndex } from './lib.mjs'

const args = process.argv.slice(2)
const flags = { from: null, into: null, match: null }
const positional = []
const bool = new Set()
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--apply' || a === '--dry-run' || a === '--tasks' || a === '--all') bool.add(a.slice(2))
  else if (a === '--from' || a === '--into' || a === '--match') flags[a.slice(2)] = args[++i] ?? ''
  else positional.push(a)
}
const apply = bool.has('apply') && !bool.has('dry-run')
const usage = 'Usage: node scripts/move-to-project.mjs <project> [--from <section> [--into <subfolder>]] [--tasks [--match <words> | --all]] [--apply]'

const brain = readBrain()
const project = findProject(brain, positional[0])
if (!positional[0] || (!flags.from && !bool.has('tasks'))) {
  console.log(usage)
  process.exit(1)
}
if (!project) {
  console.log('"' + positional[0] + '" is not a project in brain.json. Start it first: node scripts/new-project.mjs <section> "<Project name>"')
  process.exit(1)
}

const inGit = (() => {
  let dir = ROOT
  for (;;) {
    if (fs.existsSync(path.join(dir, '.git'))) return true
    const up = path.dirname(dir)
    if (up === dir) return false
    dir = up
  }
})()

console.log((apply ? 'Moving' : 'Dry run (nothing changes; add --apply to do it)') + ': into ' + projectName(project) + ' (sections/' + project.section + '/).')
if (inGit) console.log('This folder is in Git: commit first, so the move is one step to undo.')

let problems = 0

// Notes.
const moves = []
if (flags.from) {
  const from = flags.from
  if (from === project.section) {
    console.log('--from names the project itself; pick another section.')
    process.exit(1)
  }
  if (!brain.sections.includes(from)) {
    console.log('"' + from + '" is not a section in brain.json. Sections: ' + brain.sections.join(', '))
    process.exit(1)
  }
  if (findProject(brain, from)) {
    console.log('"' + from + '" is a project. Moving notes between projects is done by hand, on purpose.')
    process.exit(1)
  }
  const into = (flags.into ?? from).split('/').map((p) => p.trim()).filter(Boolean)
  if (into.some((p) => !/^[a-z0-9][a-z0-9-]*$/.test(p))) {
    console.log('--into takes lowercase folder names with hyphens, like meetings or meetings/transcripts.')
    process.exit(1)
  }
  for (const n of listNotes().filter((x) => x.folder === from)) {
    const rest = n.path.split('/').slice(2) // after sections/<from>/
    const to = [SECTIONS_DIR, project.section, ...into, ...rest].join('/')
    moves.push({ from: n.path, to })
  }
  // Every .md file, not only notes with frontmatter, so nothing is left behind by surprise.
  const clashes = moves.filter((m) => fs.existsSync(path.join(ROOT, m.to)))
  const targets = new Set()
  for (const m of moves) {
    if (targets.has(m.to)) clashes.push(m)
    targets.add(m.to)
  }
  console.log('')
  console.log('Notes: ' + moves.length + ' from sections/' + from + '/ to sections/' + [project.section, ...into].join('/') + '/')
  for (const m of moves) console.log('  ' + m.from + ' -> ' + m.to)
  if (clashes.length) {
    problems++
    console.log('Refusing: ' + clashes.length + ' note(s) would land on a file that already exists:')
    for (const c of clashes) console.log('  ' + c.to)
  }
}

// To-dos.
let tasksText = null
let taskMoves = []
if (bool.has('tasks')) {
  const file = path.join(ROOT, 'TASKS.md')
  const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : []
  const open = lines.findIndex((l) => /^## Open\s*$/.test(l))
  const endOfOpen = (ls) => {
    const o = ls.findIndex((l) => /^## Open\s*$/.test(l))
    const i = ls.findIndex((l, j) => j > o && /^##\s/.test(l) && !/^###/.test(l))
    return i === -1 ? ls.length : i
  }
  if (open === -1) {
    console.log('TASKS.md has no "## Open" heading.')
    process.exit(1)
  }
  if (brain.projects.length > 1 && flags.match === null && !bool.has('all')) {
    console.log('This brain has ' + brain.projects.length + ' projects: say which General to-dos move with --match <words>, or --all for every one.')
    process.exit(1)
  }
  const words = String(flags.match || '').toLowerCase().split(/\s+/).filter(Boolean)
  let heading = GENERAL
  const picked = []
  for (let i = open + 1; i < endOfOpen(lines); i++) {
    const h = /^###\s+(.+?)\s*$/.exec(lines[i])
    if (h) {
      heading = h[1].toLowerCase() === GENERAL.toLowerCase() ? GENERAL : h[1]
      continue
    }
    if (heading !== GENERAL || !/^- \[ \] /.test(lines[i])) continue
    const low = lines[i].toLowerCase()
    if (words.every((w) => low.includes(w))) picked.push(i)
  }
  taskMoves = picked.map((i) => lines[i])
  console.log('')
  console.log('To-dos: ' + taskMoves.length + ' from General to "### ' + projectName(project) + '" in TASKS.md, word for word')
  for (const t of taskMoves) console.log('  ' + t)

  // Build the new TASKS.md: take the lines out, make sure General and the project heading exist, put them under it.
  const next = lines.filter((_, i) => !picked.includes(i))
  const o = next.findIndex((l) => /^## Open\s*$/.test(l))
  const has = (h) => next.slice(o, endOfOpen(next)).findIndex((l) => new RegExp('^###\\s+' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i').test(l))
  if (has(GENERAL) === -1) next.splice(o + 1, 0, '', '### ' + GENERAL)
  let at = has(projectName(project))
  if (at === -1) at = has(project.section)
  if (at === -1) {
    let end = endOfOpen(next)
    while (end > o + 1 && next[end - 1].trim() === '') end--
    next.splice(end, 0, '', '### ' + projectName(project))
    at = end + 1
  } else {
    at = o + at
  }
  // After the heading's own tasks.
  let end = at + 1
  const stop = endOfOpen(next)
  while (end < stop && !/^#{2,3}\s/.test(next[end])) end++
  while (end > at + 1 && next[end - 1].trim() === '') end--
  const block = taskMoves.length ? (end === at + 1 ? ['', ...taskMoves] : taskMoves) : []
  next.splice(end, 0, ...block)
  tasksText = next.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n*$/, '\n')
}

if (problems) process.exit(1)
if (!apply) {
  console.log('')
  console.log('Nothing changed. Run again with --apply to do it.')
  process.exit(0)
}

for (const m of moves) {
  const src = path.join(ROOT, m.from)
  const dst = path.join(ROOT, m.to)
  const text = fs.readFileSync(src, 'utf8')
  // Change only the section: line inside the frontmatter.
  const fm = /^(﻿?---\r?\n)([\s\S]*?)(\r?\n---)/.exec(text)
  let out = text
  if (fm) {
    const inner = /^section\s*:.*$/m.test(fm[2]) ? fm[2].replace(/^section\s*:.*$/m, 'section: ' + project.section) : fm[2] + '\nsection: ' + project.section
    out = fm[1] + inner + fm[3] + text.slice(fm[0].length)
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.writeFileSync(dst, out)
  fs.unlinkSync(src)
}
if (tasksText !== null) fs.writeFileSync(path.join(ROOT, 'TASKS.md'), tasksText)

writeIndex()
console.log('')
console.log('Done: ' + moves.length + ' note(s) and ' + taskMoves.length + ' to-do(s) moved. INDEX.md rebuilt.')
if (flags.from) {
  const left = []
  const walkAll = (dir) => {
    for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
      const full = path.join(dir, e.name)
      if (e.isDirectory()) walkAll(full)
      else if (e.name !== '.gitkeep') left.push(path.relative(ROOT, full).split(path.sep).join('/'))
    }
  }
  walkAll(path.join(ROOT, SECTIONS_DIR, flags.from))
  if (left.length) {
    console.log('Still in sections/' + flags.from + '/ (not notes, so not moved): ' + left.length + ' file(s). Move them by hand if they belong to the project:')
    for (const f of left) console.log('  ' + f)
  } else {
    console.log('sections/' + flags.from + '/ is empty now. Keep it, or take "' + flags.from + '" out of brain.json and delete the folder.')
  }
}
const v = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'validate.mjs')], { encoding: 'utf8' })
process.stdout.write(v.stdout || '')
process.exit(v.status === 0 ? 0 : 1)
