import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from './helpers.mjs'

const SKILL = path.join(REPO, 'bring-back/send-to-blackops/SKILL.md')

test('the bring-back skill has its frontmatter and covers one project to one brain', () => {
  const text = fs.readFileSync(SKILL, 'utf8')
  assert.match(text, /^---\nname: "send-to-blackops"\ndescription: ".+"\nmetadata:\n  version: "\d+"\n---\n/)
  for (const h of ['## Purpose', '## Triggers', '## Inputs', '## Procedure', '## Output contract']) assert.ok(text.includes(h), h)
  // One project becomes one BlackOps brain; outputs never go up; the shared parts are asked about once.
  assert.match(text, /<brain name>: <project name>/)
  assert.match(text, /Never send `outputs\/`/)
  assert.match(text, /Shared sections/)
  assert.match(text, /General to-dos/)
  assert.match(text, /Daily notes/)
  // It always waits for the user's yes before anything goes up.
  assert.match(text, /Wait for their yes/)
})
