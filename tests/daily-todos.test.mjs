import test from 'node:test'
import assert from 'node:assert/strict'
import { copyBrain, run, read, write } from './helpers.mjs'

const daily = (date, todos) =>
  '---\ntitle: Daily note ' + date + '\nsection: daily\ntags: [daily]\ncreated: ' + date + '\nupdated: ' + date + '\nsummary: x\n---\n## To-dos\n\n' + todos + '\n## Log\n'

function brainWithCopies() {
  const dir = copyBrain('starter-brain')
  write(
    dir,
    'TASKS.md',
    read(dir, 'TASKS.md')
      .replace('## Open\n', '## Open\n\n- [ ] Book the room 📅 2026-11-20 ➕ 2026-11-01\n- [ ] Call the vendor ➕ 2026-11-02\n')
      .replace(/## Done\n/, '## Done\n\n- [x] Send the questions 📅 2026-11-18 ✅ 2026-11-19\n')
  )
  write(
    dir,
    'daily/daily-note-2026-11-21.md',
    daily(
      '2026-11-21',
      '- [ ] Book the room 📅 2026-11-20 ➕ 2026-11-01 (overdue)\n- [x] Send the questions 📅 2026-11-18\n- [x] Call the vendor ➕ 2026-11-02\n- [ ] Water the plants\n\n```\n- [ ] Book the room\n```\n'
    )
  )
  run(dir, 'index.mjs')
  return dir
}

test('validate warns about to-dos a daily note copied from TASKS.md', () => {
  const dir = brainWithCopies()
  const r = run(dir, 'validate.mjs')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /2 to-dos in 1 daily note copy TASKS\.md tasks as checkboxes.*fix-daily-todos/)
  assert.match(r.out, /"- \[x\] Call the vendor ➕ 2026-11-02" is ticked here but still open in TASKS\.md/)
})

test('fix-daily-todos turns copies into plain bullets and leaves everything else alone', () => {
  const dir = brainWithCopies()
  const tasksBefore = read(dir, 'TASKS.md')
  const dry = run(dir, 'fix-daily-todos.mjs')
  assert.match(dry.out, /Would change 2 copied to-dos in 1 daily note/)
  assert.match(dry.out, /still open in TASKS\.md[\s\S]*Call the vendor/)
  assert.match(read(dir, 'daily/daily-note-2026-11-21.md'), /- \[ \] Book the room 📅 2026-11-20 ➕/)

  const r = run(dir, 'fix-daily-todos.mjs', ['--apply'])
  assert.equal(r.code, 0, r.out)
  const text = read(dir, 'daily/daily-note-2026-11-21.md')
  assert.match(text, /\n- Book the room 📅 2026-11-20 \(overdue\)\n/)
  assert.match(text, /\n- Send the questions 📅 2026-11-18\n/)
  // Ticked here but open in TASKS.md, the user's own checkbox, and code: unchanged.
  assert.match(text, /\n- \[x\] Call the vendor ➕ 2026-11-02\n/)
  assert.match(text, /\n- \[ \] Water the plants\n/)
  assert.match(text, /```\n- \[ \] Book the room\n```/)
  assert.match(text, /updated: 2026-11-21/)
  assert.equal(read(dir, 'TASKS.md'), tasksBefore)
  assert.match(run(dir, 'fix-daily-todos.mjs').out, /Nothing to change/)
  assert.doesNotMatch(run(dir, 'validate.mjs').out, /fix-daily-todos/)
})
