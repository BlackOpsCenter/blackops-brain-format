import test from 'node:test'
import assert from 'node:assert/strict'
import { copyBrain, run, read, write, exists } from './helpers.mjs'

const note = (title, section) => `---\ntitle: ${title}\nsection: ${section}\ntags: []\ncreated: 2026-11-20\nupdated: 2026-11-20\nsummary: ${title}.\n---\n\n# ${title}\n\nBody stays the same.\n`

// A one-project brain from before projects: notes spread over shared sections, to-dos under no heading.
function oldBrain() {
  const dir = copyBrain('starter-brain')
  write(dir, 'sections/meetings/weekly-sync-2026-11-20.md', note('Weekly sync 2026-11-20', 'meetings'))
  write(dir, 'sections/decisions/pick-the-queue.md', note('Pick the queue', 'decisions'))
  write(dir, 'sections/people/jane-doe.md', note('Jane Doe', 'people'))
  write(dir, 'TASKS.md', read(dir, 'TASKS.md').replace('## Open\n', '## Open\n\n- [ ] Send the rollout plan 📅 2026-12-04 ➕ 2026-11-20\n- [ ] Book the review ➕ 2026-11-21\n'))
  assert.equal(run(dir, 'index.mjs').code, 0)
  return dir
}

test('the upgrade path: start the project, move notes and to-dos in, and the brain validates', () => {
  const dir = oldBrain()
  let r = run(dir, 'new-project.mjs', ['project-alpha', 'Project Alpha'])
  assert.equal(r.code, 0, r.out)

  // Dry run by default: nothing moves.
  r = run(dir, 'move-to-project.mjs', ['project-alpha', '--from', 'meetings'])
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /Dry run/)
  assert.match(r.out, /sections\/meetings\/weekly-sync-2026-11-20\.md -> sections\/project-alpha\/meetings\/weekly-sync-2026-11-20\.md/)
  assert.ok(exists(dir, 'sections/meetings/weekly-sync-2026-11-20.md'))

  const before = read(dir, 'sections/meetings/weekly-sync-2026-11-20.md')
  r = run(dir, 'move-to-project.mjs', ['project-alpha', '--from', 'meetings', '--apply'])
  assert.equal(r.code, 0, r.out)
  assert.ok(!exists(dir, 'sections/meetings/weekly-sync-2026-11-20.md'))
  const after = read(dir, 'sections/project-alpha/meetings/weekly-sync-2026-11-20.md')
  // Only the section line changes.
  assert.equal(after, before.replace('section: meetings', 'section: project-alpha'))

  r = run(dir, 'move-to-project.mjs', ['Project Alpha', '--from', 'decisions', '--apply'])
  assert.equal(r.code, 0, r.out)
  assert.ok(exists(dir, 'sections/project-alpha/decisions/pick-the-queue.md'))

  // One project: --tasks needs no --match.
  r = run(dir, 'move-to-project.mjs', ['project-alpha', '--tasks', '--apply'])
  assert.equal(r.code, 0, r.out)
  const tasks = read(dir, 'TASKS.md')
  const open = tasks.slice(tasks.indexOf('## Open'), tasks.indexOf('## Done'))
  assert.match(open, /### General\n\n### Project Alpha\n\n- \[ \] Send the rollout plan 📅 2026-12-04 ➕ 2026-11-20\n- \[ \] Book the review ➕ 2026-11-21\n/)

  // People stayed shared; the brain is clean.
  assert.ok(exists(dir, 'sections/people/jane-doe.md'))
  r = run(dir, 'validate.mjs')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /0 errors/)
  assert.match(read(dir, 'INDEX.md'), /\| Project Alpha \| project-alpha \| active \|/)
})

test('it refuses before moving anything when a note would land on an existing file', () => {
  const dir = oldBrain()
  run(dir, 'new-project.mjs', ['project-alpha', 'Project Alpha'])
  write(dir, 'sections/project-alpha/meetings/weekly-sync-2026-11-20.md', note('Weekly sync 2026-11-20', 'project-alpha'))
  const r = run(dir, 'move-to-project.mjs', ['project-alpha', '--from', 'meetings', '--apply'])
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /Refusing: 1 note/)
  assert.ok(exists(dir, 'sections/meetings/weekly-sync-2026-11-20.md'))
})

test('--into picks the subfolder, and leftover files are named', () => {
  const dir = oldBrain()
  run(dir, 'new-project.mjs', ['project-alpha', 'Project Alpha'])
  write(dir, 'sections/meetings/whiteboard.png', 'not a note')
  const r = run(dir, 'move-to-project.mjs', ['project-alpha', '--from', 'meetings', '--into', 'meetings/2026', '--apply'])
  assert.equal(r.code, 0, r.out)
  assert.ok(exists(dir, 'sections/project-alpha/meetings/2026/weekly-sync-2026-11-20.md'))
  assert.match(r.out, /sections\/meetings\/whiteboard\.png/)
})

test('with several projects, --tasks needs --match or --all, and moves only matches', () => {
  const dir = copyBrain('examples/multi-project-brain')
  let r = run(dir, 'move-to-project.mjs', ['project-alpha', '--tasks', '--apply'])
  assert.equal(r.code, 1, r.out)
  assert.match(r.out, /--match/)
  r = run(dir, 'move-to-project.mjs', ['project-alpha', '--tasks', '--match', 'nothing like this', '--apply'])
  assert.equal(r.code, 0, r.out)
  assert.match(read(dir, 'TASKS.md'), /### General\n\n- \[ \] Renew the conference pass/)
  r = run(dir, 'move-to-project.mjs', ['project-alpha', '--tasks', '--match', 'conference', '--apply'])
  assert.equal(r.code, 0, r.out)
  const tasks = read(dir, 'TASKS.md')
  assert.ok(tasks.indexOf('Renew the conference pass') > tasks.indexOf('### Project Alpha'))
  assert.ok(tasks.indexOf('Renew the conference pass') < tasks.indexOf('### Project Beta'))
})

test('it refuses unknown projects, unknown sections and moves between projects', () => {
  const dir = copyBrain('examples/multi-project-brain')
  assert.equal(run(dir, 'move-to-project.mjs', ['project-gamma', '--tasks']).code, 1)
  assert.equal(run(dir, 'move-to-project.mjs', ['project-alpha', '--from', 'nowhere']).code, 1)
  const r = run(dir, 'move-to-project.mjs', ['project-alpha', '--from', 'project-beta'])
  assert.equal(r.code, 1)
  assert.match(r.out, /is a project/)
  assert.equal(run(dir, 'move-to-project.mjs', ['project-alpha']).code, 1)
})
