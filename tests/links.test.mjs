import test from 'node:test'
import assert from 'node:assert/strict'
import { copyBrain, run, read, write } from './helpers.mjs'

const note = (title, section, body) => '---\ntitle: ' + title + '\nsection: ' + section + '\ncreated: 2026-11-26\nupdated: 2026-11-26\nsummary: x\n---\n' + body

test('validate warns about links that name a title, and fix-links points them at the file', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'sections/decisions/vendor-pricing.md', note('Vendor pricing', 'decisions', 'Per seat.\n'))
  write(
    dir,
    'sections/meetings/vendor-sync.md',
    note('Vendor sync', 'meetings', 'See [[Vendor pricing]], [[Vendor pricing#Seats]] and [[Vendor pricing|the price]].\n`[[Vendor pricing]]` in code stays.\n\n```\n[[Vendor pricing]]\n```\n![[diagram.png]]\n')
  )
  run(dir, 'index.mjs')
  const before = run(dir, 'validate.mjs')
  assert.equal(before.code, 0, before.out)
  assert.match(before.out, /3 \[\[links\]\] in 1 note name a title, not a file/)

  const dry = run(dir, 'fix-links.mjs')
  assert.equal(dry.code, 0, dry.out)
  assert.match(dry.out, /Would change 3 links in 1 note\. Nothing changed yet/)
  assert.match(read(dir, 'sections/meetings/vendor-sync.md'), /See \[\[Vendor pricing\]\],/)

  const r = run(dir, 'fix-links.mjs', ['--apply'])
  assert.equal(r.code, 0, r.out)
  const text = read(dir, 'sections/meetings/vendor-sync.md')
  assert.match(text, /See \[\[vendor-pricing\|Vendor pricing\]\], \[\[vendor-pricing#Seats\|Vendor pricing\]\] and \[\[vendor-pricing\|the price\]\]\./)
  // Code, fenced code and embeds are untouched, and so is the updated date.
  assert.match(text, /`\[\[Vendor pricing\]\]` in code stays\./)
  assert.match(text, /```\n\[\[Vendor pricing\]\]\n```/)
  assert.match(text, /!\[\[diagram\.png\]\]/)
  assert.match(text, /updated: 2026-11-26/)
  const after = run(dir, 'validate.mjs')
  assert.match(after.out, /0 errors, 0 warnings/)
  assert.match(run(dir, 'fix-links.mjs').out, /Nothing to change/)
})

test('fix-links links by path when two notes share a file name, and leaves an ambiguous link alone', () => {
  const dir = copyBrain('examples/multi-project-brain')
  write(dir, 'sections/project-alpha/meetings/weekly-sync.md', note('Alpha weekly sync', 'project-alpha', 'x\n'))
  write(dir, 'sections/project-beta/weekly-sync.md', note('Beta weekly sync', 'project-beta', 'x\n'))
  write(dir, 'sections/project-alpha/reference/glossary.md', note('Glossary', 'project-alpha', 'x\n'))
  write(dir, 'sections/inbox/links.md', note('Links', 'inbox', '[[Alpha weekly sync]] and [[Glossary]].\n'))
  run(dir, 'fix-links.mjs', ['--apply'])
  const text = read(dir, 'sections/inbox/links.md')
  assert.match(text, /\[\[sections\/project-alpha\/meetings\/weekly-sync\|Alpha weekly sync\]\]/)
  assert.match(text, /and \[\[Glossary\]\]\./)
  const v = run(dir, 'validate.mjs')
  assert.match(v.out, /link \[\[Glossary\]\] could open/)
  assert.doesNotMatch(v.out, /name a title|names a title/)
})

test('validate warns when a bare file-name link could open two notes', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'sections/meetings/sync.md', note('Meetings sync', 'meetings', 'x\n'))
  write(dir, 'sections/decisions/sync.md', note('Decisions sync', 'decisions', 'x\n'))
  write(dir, 'sections/inbox/a.md', note('A', 'inbox', '[[sync]]\n'))
  run(dir, 'index.mjs')
  assert.match(run(dir, 'validate.mjs').out, /link \[\[sync\]\] could open sections\/decisions\/sync\.md or sections\/meetings\/sync\.md/)
})

test('start-day links changed notes by file name', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'sections/decisions/vendor-pricing.md', note('Vendor pricing', 'decisions', 'Per seat.\n').replace(/2026-11-26/g, '2026-12-01'))
  run(dir, 'start-day.mjs', ['2026-12-02'])
  assert.match(read(dir, 'daily/daily-note-2026-12-02.md'), /\[\[vendor-pricing\|Vendor pricing\]\]/)
})
