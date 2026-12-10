import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { copyBrain, run, read, write, REPO } from './helpers.mjs'
import { isDue, nextCheck, checkStatus, headlines, localDate } from '../starter-brain/scripts/upgrade.mjs'

const FROM = ['--from', REPO]
const brainJson = (dir) => JSON.parse(read(dir, 'brain.json'))
const setBrain = (dir, fn) => {
  const b = brainJson(dir)
  fn(b)
  write(dir, 'brain.json', JSON.stringify(b, null, 2) + '\n')
}
const LATEST = JSON.parse(fs.readFileSync(path.join(REPO, 'upgrade/manifest.json'), 'utf8')).format_version

// A brain one version behind this repo.
function behind(updates) {
  const dir = copyBrain('starter-brain')
  setBrain(dir, (b) => {
    b.format_version = LATEST - 1
    if (updates) b.updates = updates
  })
  return dir
}

test('nextCheck and isDue follow every_days and last_checked', () => {
  assert.equal(nextCheck(undefined), null)
  assert.equal(nextCheck({ check: false }), null)
  assert.equal(isDue({ check: true }, '2026-12-10'), true)
  assert.equal(nextCheck({ check: true, last_checked: '2026-12-10' }), '2026-12-17')
  assert.equal(isDue({ check: true, last_checked: '2026-12-10' }, '2026-12-16'), false)
  assert.equal(isDue({ check: true, last_checked: '2026-12-10' }, '2026-12-17'), true)
  assert.equal(nextCheck({ check: true, last_checked: '2026-12-30', every_days: 3 }), '2027-01-02')
})

test('checkStatus: new, skipped or current', () => {
  assert.equal(checkStatus({ format_version: 2 }, 3), 'new')
  assert.equal(checkStatus({ format_version: 2, updates: { skipped_version: 3 } }, 3), 'skipped')
  assert.equal(checkStatus({ format_version: 2, updates: { skipped_version: 3 } }, 4), 'new')
  assert.equal(checkStatus({ format_version: 3 }, 3), 'current')
  assert.equal(checkStatus({}, 2), 'new')
})

test('headlines are the bold leads of What changed since a version', () => {
  const log = '## Version 3 (x)\n\n### What changed\n\n- **One thing.** more\n- plain\n\n### Files\n\n- **not this**\n\n## Version 2 (y)\n\n### What changed\n\n- **Old.** x\n'
  assert.deepEqual(headlines(log, 2), ['One thing'])
  assert.deepEqual(headlines(log, 1), ['One thing', 'Old'])
})

test('--check with no choice yet asks for one and writes nothing', () => {
  const dir = behind()
  const before = read(dir, 'brain.json')
  const r = run(dir, 'upgrade.mjs', ['--check', ...FROM])
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /Nobody has asked the user/)
  assert.equal(read(dir, 'brain.json'), before)
})

test('--updates on and off record the choice', () => {
  const dir = behind()
  let r = run(dir, 'upgrade.mjs', ['--updates', 'on'])
  assert.equal(r.code, 0, r.out)
  assert.deepEqual(brainJson(dir).updates, { check: true, every_days: 7 })
  r = run(dir, 'upgrade.mjs', ['--updates', 'on', '--every', '14'])
  assert.equal(brainJson(dir).updates.every_days, 14)
  r = run(dir, 'upgrade.mjs', ['--updates', 'off'])
  assert.equal(brainJson(dir).updates.check, false)
  r = run(dir, 'upgrade.mjs', ['--check', ...FROM])
  assert.match(r.out, /Update checks are off/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
})

test('a due check finds the new version, records the date and then waits', () => {
  const dir = behind({ check: true, every_days: 7 })
  let r = run(dir, 'upgrade.mjs', ['--check', ...FROM])
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, new RegExp('Brain format version ' + LATEST + ' is out\\. This brain is on version ' + (LATEST - 1)))
  assert.match(r.out, /What changed:\n- /)
  const u = brainJson(dir).updates
  assert.equal(u.last_checked, localDate())
  assert.equal(u.latest_seen, LATEST)
  assert.equal(brainJson(dir).format_version, LATEST - 1, 'a check never upgrades')
  r = run(dir, 'upgrade.mjs', ['--check', '--json', ...FROM])
  assert.equal(JSON.parse(r.out).status, 'not-due')
  r = run(dir, 'upgrade.mjs', ['--check', '--now', '--json', ...FROM])
  assert.equal(JSON.parse(r.out).status, 'new')
})

test('--skip keeps the newest version quiet', () => {
  const dir = behind({ check: true })
  const r = run(dir, 'upgrade.mjs', ['--skip', ...FROM])
  assert.equal(r.code, 0, r.out)
  assert.equal(brainJson(dir).updates.skipped_version, LATEST)
  const c = run(dir, 'upgrade.mjs', ['--check', '--json', ...FROM])
  assert.equal(JSON.parse(c.out).status, 'skipped')
})

test('a brain on the newest version is current', () => {
  const dir = copyBrain('starter-brain')
  setBrain(dir, (b) => (b.updates = { check: true }))
  const r = run(dir, 'upgrade.mjs', ['--check', '--json', ...FROM])
  assert.equal(JSON.parse(r.out).status, 'current')
})

test('an unreachable format records nothing', () => {
  const dir = behind({ check: true })
  const before = read(dir, 'brain.json')
  const r = run(dir, 'upgrade.mjs', ['--check', '--json', '--from', path.join(dir, 'no-such-folder')])
  assert.equal(r.code, 0, r.out)
  assert.equal(JSON.parse(r.out).status, 'unreachable')
  assert.equal(read(dir, 'brain.json'), before)
})

test('start-day puts a one-line notice at the top on a check day', () => {
  const dir = behind({ check: true })
  process.env.BRAIN_FORMAT_FROM = REPO
  try {
    const r = run(dir, 'start-day.mjs', ['2026-12-10'])
    assert.equal(r.code, 0, r.out)
  } finally {
    delete process.env.BRAIN_FORMAT_FROM
  }
  const note = read(dir, 'daily/daily-note-2026-12-10.md')
  assert.match(note, new RegExp('---\\n\\n?> Brain format version ' + LATEST + ' is out'))
  assert.equal(brainJson(dir).updates.last_checked, localDate())
})

test('start-day adds nothing when checks are off or not chosen', () => {
  for (const updates of [undefined, { check: false }]) {
    const dir = behind(updates)
    const r = run(dir, 'start-day.mjs', ['2026-12-10'])
    assert.equal(r.code, 0, r.out)
    assert.doesNotMatch(read(dir, 'daily/daily-note-2026-12-10.md'), /Brain format version/)
  }
})

test('validate rejects a malformed updates block', () => {
  const dir = copyBrain('starter-brain')
  setBrain(dir, (b) => (b.updates = { check: 'yes' }))
  let r = run(dir, 'validate.mjs')
  assert.equal(r.code, 1)
  assert.match(r.out, /updates must look like/)
  setBrain(dir, (b) => (b.updates = { check: true, every_days: 0 }))
  r = run(dir, 'validate.mjs')
  assert.match(r.out, /every_days must be/)
})
