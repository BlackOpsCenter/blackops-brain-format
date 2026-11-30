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

test('transcripts never go up to BlackOps, and the docs say why', () => {
  const skill = fs.readFileSync(SKILL, 'utf8')
  assert.match(skill, /Never send meeting transcripts/)
  assert.ok(!/transcripts\/` included/.test(skill), 'the skill must not send transcripts/')
  assert.match(skill, /every `transcripts\/` folder/)
  const readme = fs.readFileSync(path.join(REPO, 'README.md'), 'utf8')
  assert.match(readme, /Transcripts are local only, on purpose/)
  assert.ok(!/meeting transcripts included/.test(readme))
  for (const agents of ['starter-brain/AGENTS.md', 'examples/multi-project-brain/AGENTS.md']) {
    assert.match(fs.readFileSync(path.join(REPO, agents), 'utf8'), /Meeting transcripts stay in this folder/, agents)
  }
  const transcriptSkill = fs.readFileSync(path.join(REPO, 'starter-brain/skills/log-a-transcript/SKILL.md'), 'utf8')
  assert.match(transcriptSkill, /The transcript stays in this folder/)
})
