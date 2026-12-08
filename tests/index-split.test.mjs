import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { copyBrain, run, read, write, exists } from './helpers.mjs'

// The example brain with a split limit low enough that its eight notes pass it.
function splitBrain(kb = 1) {
  const dir = copyBrain('examples/multi-project-brain')
  const brain = JSON.parse(read(dir, 'brain.json'))
  brain.index_split_kb = kb
  write(dir, 'brain.json', JSON.stringify(brain, null, 2) + '\n')
  return dir
}

test('a brain under the limit keeps one INDEX.md and no index/ folder', () => {
  const dir = copyBrain('examples/multi-project-brain')
  const before = read(dir, 'INDEX.md')
  assert.equal(run(dir, 'index.mjs').code, 0)
  assert.equal(read(dir, 'INDEX.md'), before)
  assert.ok(!exists(dir, 'index'))
})

test('past the limit each section gets its own index and INDEX.md keeps the map', () => {
  const dir = splitBrain()
  const r = run(dir, 'index.mjs')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /with 6 section indexes in index\//)
  const index = read(dir, 'INDEX.md')
  assert.doesNotMatch(index, /## Manifest/)
  assert.match(index, /## Open Tasks/)
  assert.match(index, /## Sections\n\n\| Section \| Notes \| Updated \| Index \|/)
  assert.match(index, /\| people \| 1 \| [\d-]+ \| \[index\/people\.md\]\(index\/people\.md\) \|/)
  assert.match(index, /\| project-beta \(project, archived\) \| 1 \|/)
  assert.match(index, /\| daily \| 1 \| 2026-12-01 \| \[index\/daily\.md\]\(index\/daily\.md\) \|/)
  assert.match(index, /## Newest notes/)
  // Archived projects stay out of the newest notes.
  assert.doesNotMatch(index.split('## Newest notes')[1], /project-beta/)
  for (const f of ['inbox', 'people', 'reference', 'project-alpha', 'project-beta', 'daily']) assert.ok(exists(dir, 'index/' + f + '.md'), f)
  const alpha = read(dir, 'index/project-alpha.md')
  assert.match(alpha, /^# Index: Project Alpha \(project-alpha\)\n/)
  assert.match(alpha, /Built by node scripts\/index\.mjs from the notes\./)
  assert.match(alpha, /## decisions\n\n\| Title \| Path \| Summary \|/)
  assert.match(alpha, /_1 transcript in meetings\/transcripts\/\._/)
  assert.match(read(dir, 'index/project-beta.md'), /_Archived: read only\./)
  assert.match(read(dir, 'index/project-beta.md'), /project-beta-overview\.md/)
  // The same text every run, and validate is happy.
  const files = fs.readdirSync(path.join(dir, 'index')).map((f) => read(dir, 'index/' + f))
  run(dir, 'index.mjs')
  assert.deepEqual(fs.readdirSync(path.join(dir, 'index')).map((f) => read(dir, 'index/' + f)), files)
  const v = run(dir, 'validate.mjs')
  assert.equal(v.code, 0, v.out)
  assert.match(v.out, /0 warnings/)
})

test('validate warns when a section index is out of date', () => {
  const dir = splitBrain()
  run(dir, 'index.mjs')
  write(dir, 'index/people.md', read(dir, 'index/people.md') + 'edited\n')
  assert.match(run(dir, 'validate.mjs').out, /WARN {2}index\/people\.md is out of date: run node scripts\/index\.mjs/)
})

test('back under the limit, the section indexes go and a file of the user\'s in index/ stays', () => {
  const dir = splitBrain()
  run(dir, 'index.mjs')
  write(dir, 'index/my-notes.md', 'mine\n')
  const brain = JSON.parse(read(dir, 'brain.json'))
  delete brain.index_split_kb
  write(dir, 'brain.json', JSON.stringify(brain, null, 2) + '\n')
  run(dir, 'index.mjs')
  assert.deepEqual(fs.readdirSync(path.join(dir, 'index')), ['my-notes.md'])
  assert.match(read(dir, 'INDEX.md'), /## Manifest/)
  fs.rmSync(path.join(dir, 'index/my-notes.md'))
  run(dir, 'index.mjs')
  assert.ok(!exists(dir, 'index'))
})

test('new-note keeps the section indexes current', () => {
  const dir = splitBrain()
  run(dir, 'index.mjs')
  const r = run(dir, 'new-note.mjs', ['people', 'Sam Lee', '--summary', 'Runs the data team.'])
  assert.equal(r.code, 0, r.out)
  assert.match(read(dir, 'index/people.md'), /\| Sam Lee \| sections\/people\/sam-lee\.md \| Runs the data team\. \|/)
  assert.match(read(dir, 'INDEX.md'), /\| people \| 2 \|/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
})
