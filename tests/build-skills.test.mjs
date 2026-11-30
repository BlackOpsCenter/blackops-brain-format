import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { REPO } from './helpers.mjs'
import { toCursorRule } from '../tools/build-skills.mjs'

test('every agent copy of every skill matches its source', () => {
  const r = spawnSync(process.execPath, [path.join(REPO, 'tools', 'build-skills.mjs'), '--check'], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stdout + r.stderr)
})

test('a Cursor rule keeps the description and body and drops name and metadata', () => {
  const skill = '---\nname: "x"\ndescription: "Does x."\nmetadata:\n  version: "1"\n---\n\n# x\n\nBody.\n'
  assert.equal(toCursorRule(skill), '---\ndescription: "Does x."\nglobs:\nalwaysApply: false\n---\n\n# x\n\nBody.\n')
})
