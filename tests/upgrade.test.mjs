import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { copyBrain, run, read, write, exists, REPO } from './helpers.mjs'
import { changesSince, plan, hash } from '../starter-brain/scripts/upgrade.mjs'

const FROM = ['--from', REPO]
const brainJson = (dir) => JSON.parse(read(dir, 'brain.json'))
const setBrain = (dir, fn) => {
  const b = brainJson(dir)
  fn(b)
  write(dir, 'brain.json', JSON.stringify(b, null, 2) + '\n')
}
const remove = (dir, rel) => fs.rmSync(path.join(dir, rel), { recursive: true, force: true })

// The starter brain as an older brain sees it: no format_version, no upgrade-brain skill.
function olderBrain() {
  const dir = copyBrain('starter-brain')
  setBrain(dir, (b) => {
    delete b.format_version
    b.skills = b.skills.filter((s) => s !== 'upgrade-brain')
  })
  for (const p of ['skills', '.claude/skills', '.github/skills']) remove(dir, p + '/upgrade-brain')
  remove(dir, '.cursor/rules/upgrade-brain.mdc')
  return dir
}

test('the changelog entries newer than a version are the ones printed', () => {
  const log = '# Changelog\n\nIntro\n\n## Version 3 (x)\n\nthree\n\n## Version 2 (y)\n\ntwo\n\n## Version 1\n\none\n'
  assert.equal(changesSince(log, 1), '## Version 3 (x)\n\nthree\n\n## Version 2 (y)\n\ntwo')
  assert.equal(changesSince(log, 3), '')
})

test('line endings do not count as a change', () => {
  assert.equal(hash('a\r\nb\n'), hash('a\nb\n'))
})

test('a dry run writes nothing and lists the new skill and the steps', () => {
  const dir = olderBrain()
  const before = read(dir, 'brain.json')
  const r = run(dir, 'upgrade.mjs', FROM)
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /on format version 1 \(no format_version/)
  assert.match(r.out, /New files:\n[\s\S]*skills\/upgrade-brain\/SKILL\.md/)
  assert.match(r.out, /New skills, added to brain\.json: upgrade-brain/)
  assert.match(r.out, /## Version 2 /)
  assert.match(r.out, /Nothing changed yet: add --apply\./)
  assert.equal(read(dir, 'brain.json'), before)
  assert.ok(!exists(dir, 'skills/upgrade-brain/SKILL.md'))
})

test('--apply adds the new skill, sets format_version and leaves a file the user changed alone', () => {
  const dir = olderBrain()
  write(dir, '.claude/skills/tasks/SKILL.md', read(dir, '.claude/skills/tasks/SKILL.md') + '\nMy own rule.\n')
  const r = run(dir, 'upgrade.mjs', [...FROM, '--apply'])
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /Changed here, so left alone[^\n]*\n {2}\.claude\/skills\/tasks\/SKILL\.md/)
  assert.equal(brainJson(dir).format_version, JSON.parse(fs.readFileSync(path.join(REPO, 'upgrade/manifest.json'), 'utf8')).format_version)
  assert.ok(brainJson(dir).skills.includes('upgrade-brain'))
  for (const p of ['skills/upgrade-brain/SKILL.md', '.claude/skills/upgrade-brain/SKILL.md', '.github/skills/upgrade-brain/SKILL.md', '.cursor/rules/upgrade-brain.mdc']) assert.ok(exists(dir, p), p)
  assert.match(read(dir, '.claude/skills/tasks/SKILL.md'), /My own rule\./)
  assert.match(read(dir, 'AGENTS.md'), /\*\*Upgrade the brain\*\*/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
  // --overwrite takes the format's copy.
  run(dir, 'upgrade.mjs', [...FROM, '--apply', '--overwrite', '.claude/skills/tasks/SKILL.md'])
  assert.doesNotMatch(read(dir, '.claude/skills/tasks/SKILL.md'), /My own rule\./)
})

test('a brain keeps its own skill folders, its left-out skills and its left-out transcript tools', () => {
  const dir = olderBrain()
  // A Codex brain: skills/ only, without weekly-rollup or the transcript tools.
  for (const p of ['.claude', '.github/skills', '.cursor']) remove(dir, p)
  for (const s of ['weekly-rollup', 'log-a-transcript']) remove(dir, 'skills/' + s)
  remove(dir, 'scripts/transcript.mjs')
  setBrain(dir, (b) => {
    b.agent = 'codex'
    b.skills = b.skills.filter((s) => s !== 'weekly-rollup' && s !== 'log-a-transcript')
  })
  const r = run(dir, 'upgrade.mjs', [...FROM, '--apply'])
  assert.equal(r.code, 0, r.out)
  assert.ok(exists(dir, 'skills/upgrade-brain/SKILL.md'))
  assert.ok(!exists(dir, '.claude'))
  assert.ok(!exists(dir, '.cursor'))
  assert.ok(!exists(dir, 'skills/weekly-rollup'))
  assert.ok(!exists(dir, 'skills/log-a-transcript'))
  assert.ok(!exists(dir, 'scripts/transcript.mjs'))
  assert.ok(!brainJson(dir).skills.includes('weekly-rollup'))
})

test('the starter and example brains are up to date with the manifest', () => {
  for (const b of ['starter-brain', 'examples/multi-project-brain']) {
    const dir = copyBrain(b)
    const r = run(dir, 'upgrade.mjs', FROM)
    assert.equal(r.code, 0, r.out)
    assert.match(r.out, /Scripts and skills are up to date\./, b + '\n' + r.out)
    assert.doesNotMatch(r.out, /Changed here/, b)
  }
})

test('plan() puts skills where the agent looks when the brain has none yet', () => {
  const manifest = { format_version: 2, skills: [{ slug: 'a', since: 1 }], files: [{ path: 'skills/a/SKILL.md', sha256: 'x', skill: 'a' }, { path: '.claude/skills/a/SKILL.md', sha256: 'x', skill: 'a' }] }
  const p = plan(manifest, { agent: 'claude-code', skills: ['a'], format_version: 2 }, () => false, () => '')
  assert.deepEqual(p.add, ['.claude/skills/a/SKILL.md'])
})
