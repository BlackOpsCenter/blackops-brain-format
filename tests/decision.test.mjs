import test from 'node:test'
import assert from 'node:assert/strict'
import { copyBrain, run, read, write, exists } from './helpers.mjs'

test('decision makes one note per subject and moves an older answer to History', () => {
  const dir = copyBrain('starter-brain')
  let r = run(dir, 'decision.mjs', ['Hosting', '--question', 'Where should the API run?', '--answer', 'Shared cluster for now', '--why', 'Cheaper until traffic grows', '--asked-by', 'claude', '--date', '2026-12-01'])
  assert.equal(r.code, 0, r.out)
  const first = read(dir, 'sections/decisions/hosting.md')
  assert.match(first, /^---\ntitle: Hosting\nsection: decisions\ntags: \[decision\]\n/)
  assert.match(first, /\ntopic: Hosting\ndecided: 2026-12-01\nasked_by: claude\n/)
  assert.match(first, /\*\*Answer:\*\* Shared cluster for now/)
  assert.match(read(dir, 'INDEX.md'), /\| Hosting \| sections\/decisions\/hosting\.md \| Shared cluster for now \|/)

  // Another case and spacing of the topic finds the same note.
  r = run(dir, 'decision.mjs', ['hosting ', '--answer', 'Dedicated cluster', '--reason', 'Traffic tripled', '--asked-by', 'codex', '--date', '2026-12-11'])
  assert.equal(r.code, 0, r.out)
  const second = read(dir, 'sections/decisions/hosting.md')
  assert.match(second, /summary: Dedicated cluster\n/)
  assert.match(second, /decided: 2026-12-11\nasked_by: codex\n/)
  assert.match(second, /\*\*Question:\*\* Where should the API run\?/)
  assert.match(second, /\*\*Answer:\*\* Dedicated cluster/)
  assert.match(second, /## History\n\n- 2026-12-01: Shared cluster for now \(asked by claude\)\. Why: Cheaper until traffic grows\. Replaced on 2026-12-11: Traffic tripled\.\n/)
  assert.doesNotMatch(second.split('## History')[0], /Shared cluster/)

  // The same answer again changes nothing.
  r = run(dir, 'decision.mjs', ['Hosting', '--answer', 'Dedicated cluster'])
  assert.equal(r.code, 0)
  assert.match(r.out, /Nothing changed/)
  assert.equal(read(dir, 'sections/decisions/hosting.md'), second)

  // A third answer puts the newest replaced answer first.
  run(dir, 'decision.mjs', ['Hosting', '--answer', 'Back to shared', '--date', '2026-12-12'])
  const third = read(dir, 'sections/decisions/hosting.md')
  assert.ok(third.indexOf('- 2026-12-11: Dedicated cluster') < third.indexOf('- 2026-12-01: Shared cluster'))

  const list = JSON.parse(run(dir, 'decision.mjs', ['--list', '--json']).out)
  assert.deepEqual(list.decisions.map((d) => [d.topic, d.answer, d.decided]), [['Hosting', 'Back to shared', '2026-12-12']])
  assert.equal(run(dir, 'validate.mjs').code, 0)
})

test('decision puts a project decision in its decisions folder and keeps an older note\'s text', () => {
  const dir = copyBrain('examples/multi-project-brain')
  let r = run(dir, 'decision.mjs', ['API style', '--section', 'Project Alpha', '--answer', 'REST', '--date', '2026-12-11'])
  assert.equal(r.code, 0, r.out)
  assert.ok(exists(dir, 'sections/project-alpha/decisions/api-style.md'))
  assert.match(read(dir, 'sections/project-alpha/decisions/api-style.md'), /section: project-alpha\n/)

  // A decision note in the shape before version 5: its title is its topic and its summary its answer.
  write(dir, 'sections/project-beta/decisions/vendor.md', '---\ntitle: Vendor\nsection: project-beta\ntags: [decision]\ncreated: 2026-11-01\nupdated: 2026-11-01\nsummary: Acme.\n---\n\nPicked at the kickoff.\n')
  r = run(dir, 'decision.mjs', ['Vendor', '--answer', 'Globex', '--date', '2026-12-11'])
  assert.equal(r.code, 0, r.out)
  const note = read(dir, 'sections/project-beta/decisions/vendor.md')
  assert.match(note, /\*\*Answer:\*\* Globex/)
  assert.match(note, /## History\n\n- 2026-11-01: Acme\. Replaced on 2026-12-11\.\n/)
  assert.match(note, /## Earlier notes\n\nPicked at the kickoff\.\n/)

  // Lines added by hand under the answer are kept too.
  write(dir, 'sections/project-beta/decisions/vendor.md', read(dir, 'sections/project-beta/decisions/vendor.md').replace('**Decided:** 2026-12-11\n', '**Decided:** 2026-12-11\n\nContract signed in December.\n'))
  r = run(dir, 'decision.mjs', ['Vendor', '--answer', 'Initech', '--date', '2026-12-12'])
  assert.equal(r.code, 0, r.out)
  const again = read(dir, 'sections/project-beta/decisions/vendor.md')
  assert.match(again, /## Earlier notes\n\nPicked at the kickoff\.\n\nContract signed in December\.\n/)
  assert.equal(again.match(/## Earlier notes/g).length, 1)

  // No decisions section and no --section: it asks for one.
  r = run(dir, 'decision.mjs', ['Office', '--answer', 'Remote'])
  assert.equal(r.code, 1)
  assert.match(r.out, /no decisions section/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
})

test('validate warns when two decision notes in a section share a topic, and decision refuses to pick one', () => {
  const dir = copyBrain('starter-brain')
  run(dir, 'decision.mjs', ['Pricing', '--answer', 'Per seat'])
  write(dir, 'sections/decisions/pricing-2.md', '---\ntitle: Pricing again\nsection: decisions\ntags: [decision]\ncreated: 2026-12-01\nupdated: 2026-12-01\nsummary: Flat fee\ntopic: pricing\ndecided: 2026-12-01\n---\n**Answer:** Flat fee\n')
  run(dir, 'index.mjs')
  const v = run(dir, 'validate.mjs')
  assert.match(v.out, /WARN {2}decision "pricing" has 2 notes in decisions/i)
  const r = run(dir, 'decision.mjs', ['Pricing', '--answer', 'Usage based'])
  assert.equal(r.code, 1)
  assert.match(r.out, /More than one decision note/)
})

test('validate flags a decided field that is not a date', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'sections/decisions/x.md', '---\ntitle: X\nsection: decisions\ntags: [decision]\ncreated: 2026-12-01\nupdated: 2026-12-01\nsummary: Yes\ndecided: last week\n---\n**Answer:** Yes\n')
  run(dir, 'index.mjs')
  const v = run(dir, 'validate.mjs')
  assert.equal(v.code, 1)
  assert.match(v.out, /decided must be a date/)
})
