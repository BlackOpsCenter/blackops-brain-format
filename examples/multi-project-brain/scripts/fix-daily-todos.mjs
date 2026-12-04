#!/usr/bin/env node
// Turn the to-dos that daily notes copied from TASKS.md into plain bullets, so each task is counted once.
// Usage: node scripts/fix-daily-todos.mjs          show what would change
//        node scripts/fix-daily-todos.mjs --apply  change it
//
// Older daily notes copied each open task as "- [ ] ...". Obsidian Tasks (and any tool that reads
// checkboxes) then shows every task once for TASKS.md and once more for each daily note it was copied
// into, and ticking a copy leaves the real task open. This keeps the words and the dates and drops
// only the checkbox and the created date. TASKS.md is not touched, and neither is any other line:
// a checkbox you wrote yourself in a daily note, one that matches no task, stays a checkbox.
// A copy ticked in a daily note while the task is still open in TASKS.md is listed and left alone,
// so you can decide whether the task is done.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, listNotes, taskKeys, dailyTaskCopies, taskBullet } from './lib.mjs'

const apply = process.argv.includes('--apply')
const copies = dailyTaskCopies(listNotes(), taskKeys())
const fix = copies.filter((c) => c.kind !== 'ticked-open')
const ticked = copies.filter((c) => c.kind === 'ticked-open')

const byNote = new Map()
for (const c of fix) {
  if (!byNote.has(c.path)) byNote.set(c.path, [])
  byNote.get(c.path).push(c)
}
let shown = 0
for (const [rel, list] of byNote) {
  const full = path.join(ROOT, rel)
  const lines = fs.readFileSync(full, 'utf8').split('\n')
  for (const c of list) {
    const indent = /^\s*/.exec(c.line)[0]
    const next = indent + taskBullet(c.line)
    if (shown++ < 40) console.log('  ' + rel + ': ' + c.line.trim() + ' -> ' + next.trim())
    lines[c.index] = next
  }
  if (apply) fs.writeFileSync(full, lines.join('\n'))
}
if (fix.length > 40) console.log('  ... and ' + (fix.length - 40) + ' more')

if (ticked.length) {
  console.log('Left alone, ticked in a daily note but still open in TASKS.md (tick it there if it is done):')
  for (const c of ticked) console.log('  ' + c.path + ': ' + c.line.trim())
}

const notes = byNote.size
const what = fix.length + (fix.length === 1 ? ' copied to-do' : ' copied to-dos') + ' in ' + notes + (notes === 1 ? ' daily note' : ' daily notes')
if (!fix.length) console.log('No daily note copies a task from TASKS.md. Nothing to change.')
else if (apply) console.log('Changed ' + what + ' to plain bullets. TASKS.md is unchanged.')
else console.log('Would change ' + what + ' to plain bullets. Nothing changed yet: add --apply.')
