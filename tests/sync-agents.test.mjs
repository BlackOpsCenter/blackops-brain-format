import test from 'node:test'
import assert from 'node:assert/strict'
import { copyBrain, run, read, write } from './helpers.mjs'

function editBrain(dir, fn) {
  const brain = JSON.parse(read(dir, 'brain.json'))
  fn(brain)
  write(dir, 'brain.json', JSON.stringify(brain, null, 2) + '\n')
}

test('validate warns when AGENTS.md is behind brain.json, and sync-agents brings it up to date', () => {
  const dir = copyBrain('starter-brain')
  const before = read(dir, 'AGENTS.md')
  editBrain(dir, (b) => {
    b.name = 'Acme'
    b.purpose = 'Everything about the Acme account.'
    b.sections.push('vendors')
    b.skills = b.skills.filter((s) => s !== 'weekly-rollup').concat('send-invoices')
  })
  const v = run(dir, 'validate.mjs')
  assert.match(v.out, /AGENTS\.md is out of date with brain\.json \(name, purpose, sections, skills, scheduled task\)/)

  const dry = run(dir, 'sync-agents.mjs')
  assert.match(dry.out, /Nothing changed yet: add --apply/)
  assert.equal(read(dir, 'AGENTS.md'), before)

  run(dir, 'sync-agents.mjs', ['--apply'])
  const text = read(dir, 'AGENTS.md')
  assert.match(text, /^# Acme brain\n/)
  assert.match(text, /\n> Everything about the Acme account\.\n/)
  assert.match(text, /Sections \(from `brain\.json`\): `inbox`, `reference`, `decisions`, `meetings`, `people`, `vendors`\. Each is a folder under `sections\/`\./)
  assert.doesNotMatch(text, /Weekly rollup/)
  // The file's order is kept (Log a decision, Learn from corrections, then Log a transcript, after Log a meeting); a new skill goes last.
  assert.match(text, /- \*\*Log a meeting\*\*: `\.github\/skills\/log-a-meeting\/SKILL\.md`\n- \*\*Log a decision\*\*: `\.github\/skills\/log-a-decision\/SKILL\.md`\n- \*\*Learn from corrections\*\*: `\.github\/skills\/learn-from-corrections\/SKILL\.md`\n- \*\*Log a transcript\*\*/)
  assert.match(text, /- \*\*Projects\*\*: `\.github\/skills\/projects\/SKILL\.md`\n- \*\*Upgrade the brain\*\*: `\.github\/skills\/upgrade-brain\/SKILL\.md`\n- \*\*Send invoices\*\*: `\.github\/skills\/send-invoices\/SKILL\.md`\n/)
  assert.match(text, /\/TN "Acme brain start day"/)
  assert.match(read(dir, '.github/copilot-instructions.md'), /^# Acme brain\n/)
  // Nothing else moved: the rules are as they were.
  const rules = (t) => t.slice(t.indexOf('## Rules'), t.indexOf('## Notes'))
  assert.equal(rules(text), rules(before))
  assert.match(run(dir, 'sync-agents.mjs').out, /matches brain\.json/)
  assert.doesNotMatch(run(dir, 'validate.mjs').out, /AGENTS\.md is out of date/)
})

test('index.mjs syncs AGENTS.md by itself, and the projects line follows brain.json', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'new-project.mjs', ['project-alpha', 'Project Alpha'])
  assert.equal(r.code, 0, r.out)
  assert.match(read(dir, 'AGENTS.md'), /`people`, `project-alpha`\. Each is a folder[^\n]*\n\nProjects \(from `brain\.json`\): Project Alpha \(`project-alpha`\)\.\n/)
  editBrain(dir, (b) => {
    b.projects[0].status = 'archived'
  })
  run(dir, 'index.mjs')
  assert.match(read(dir, 'AGENTS.md'), /Project Alpha \(`project-alpha`, archived\)\./)
  editBrain(dir, (b) => {
    delete b.projects
  })
  const out = run(dir, 'index.mjs').out
  assert.match(out, /AGENTS\.md updated from brain\.json: projects/)
  assert.doesNotMatch(read(dir, 'AGENTS.md'), /Projects \(from/)
  assert.doesNotMatch(run(dir, 'validate.mjs').out, /AGENTS\.md is out of date/)
})

test('sync-agents leaves a part the user rewrote alone and says so', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'AGENTS.md', read(dir, 'AGENTS.md').replace(/Sections \(from `brain\.json`\): [^\n]*/, 'Our sections are listed in brain.json.'))
  editBrain(dir, (b) => b.sections.push('vendors'))
  const r = run(dir, 'sync-agents.mjs', ['--apply'])
  assert.match(r.out, /Not found in AGENTS\.md[^\n]*sections/)
  assert.match(read(dir, 'AGENTS.md'), /Our sections are listed in brain\.json\./)
})
