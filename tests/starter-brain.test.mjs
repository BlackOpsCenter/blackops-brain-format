import test from 'node:test'
import assert from 'node:assert/strict'
import { copyBrain, run, read, write, exists } from './helpers.mjs'

test('the starter brain validates as shipped', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'validate.mjs')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /OK: 0 notes, 0 errors, 0 warnings\./)
})

test('the shipped INDEX.md is what index.mjs builds, and building it twice gives the same text', () => {
  const dir = copyBrain('starter-brain')
  const before = read(dir, 'INDEX.md')
  assert.equal(run(dir, 'index.mjs').code, 0)
  const once = read(dir, 'INDEX.md')
  assert.equal(once, before)
  run(dir, 'index.mjs')
  assert.equal(read(dir, 'INDEX.md'), once)
})

test('new-note writes valid frontmatter, updates the index and refuses a second note with the same title', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'new-note.mjs', ['decisions', 'Vendor pricing', '--summary', 'Per seat, capped at 40.', '--tags', 'pricing,vendor'])
  assert.equal(r.code, 0, r.out)
  const note = read(dir, 'sections/decisions/vendor-pricing.md')
  assert.match(note, /^---\ntitle: Vendor pricing\nsection: decisions\ntags: \[pricing, vendor\]\n/)
  assert.match(read(dir, 'INDEX.md'), /\| Vendor pricing \| sections\/decisions\/vendor-pricing\.md \| Per seat, capped at 40\. \|/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
  const again = run(dir, 'new-note.mjs', ['decisions', 'Vendor pricing'])
  assert.equal(again.code, 1)
  assert.match(again.out, /already exists/)
})

test('new-note refuses an unknown section', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'new-note.mjs', ['nowhere', 'Anything'])
  assert.equal(r.code, 1)
  assert.match(r.out, /Unknown section/)
})

test('start-day writes daily/daily-note-<date>.md once and never overwrites it', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'TASKS.md', read(dir, 'TASKS.md').replace('## Open\n', '## Open\n\n- [ ] Send the questions 📅 2026-12-01\n- [ ] Book the room 📅 2026-11-20\n'))
  const r = run(dir, 'start-day.mjs', ['2026-12-02'])
  assert.equal(r.code, 0, r.out)
  const rel = 'daily/daily-note-2026-12-02.md'
  assert.ok(exists(dir, rel))
  const text = read(dir, rel)
  assert.match(text, /section: daily/)
  // Overdue first.
  assert.ok(text.indexOf('Book the room') < text.indexOf('Send the questions'))
  assert.match(text, /\n- Book the room 📅 2026-11-20 \(overdue\)\n/)
  // The to-dos are plain bullets: the checkboxes stay in TASKS.md.
  assert.doesNotMatch(text, /- \[ \]/)
  assert.match(text, /Tick them off in \[TASKS\.md\]\(\.\.\/TASKS\.md\)\./)
  write(dir, rel, text + 'kept\n')
  run(dir, 'start-day.mjs', ['2026-12-02'])
  assert.match(read(dir, rel), /kept\n$/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
})

test('validate fails on a note whose section is not its folder', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'sections/inbox/stray.md', '---\ntitle: Stray\nsection: decisions\ncreated: 2026-11-26\nupdated: 2026-11-26\nsummary: x\n---\n')
  run(dir, 'index.mjs')
  const r = run(dir, 'validate.mjs')
  assert.equal(r.code, 1)
  assert.match(r.out, /section is "decisions", should be "inbox"/)
})

test('a note in a subfolder belongs to its top folder', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'sections/meetings/2026/kickoff.md', '---\ntitle: Kickoff\nsection: meetings\ncreated: 2026-11-26\nupdated: 2026-11-26\nsummary: Started.\n---\n')
  run(dir, 'index.mjs')
  assert.equal(run(dir, 'validate.mjs').code, 0)
  assert.match(read(dir, 'INDEX.md'), /sections\/meetings\/2026\/kickoff\.md/)
})

test('search finds a note by a word in its body', () => {
  const dir = copyBrain('starter-brain')
  run(dir, 'new-note.mjs', ['reference', 'Runbook', '--summary', 'How we deploy.', '--body', 'Restart the queue worker after a deploy.'])
  const r = run(dir, 'search.mjs', ['queue', 'worker'])
  assert.equal(r.code, 0)
  assert.match(r.out, /sections\/reference\/runbook\.md \| Runbook/)
})
