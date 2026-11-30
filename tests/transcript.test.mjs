import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { REPO, copyBrain, run, read, write, exists } from './helpers.mjs'

const fixture = (name) => path.join(REPO, 'tests', 'fixtures', name)
const words = (t) => t.match(/[A-Za-z0-9'&]+/g) || []

test('a Teams .vtt becomes one line per turn, same-speaker cues joined, entities decoded', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'transcript.mjs', [fixture('kickoff.vtt')])
  assert.equal(r.code, 0, r.out)
  assert.equal(
    r.out,
    [
      "00:00:01 Sam Lee: Thanks for joining. Let's start with the cutover. I'll send the project plan by Friday.",
      '00:00:08 Jane Doe: Sounds good. Can you also share the cutover checklist? I can get you a load estimate & the sizing by next Wednesday.',
      '00:01:02 Sam Lee: Great, that works.',
      '',
    ].join('\n'),
  )
})

test('no word is changed, dropped or added', () => {
  const dir = copyBrain('starter-brain')
  const source = read(path.dirname(fixture('x')), 'kickoff.vtt')
  const spoken = [...source.matchAll(/<v [^>]+>([^<]*)<\/v>/g)].map((m) => m[1].replace(/&amp;/g, '&')).join(' ')
  const out = run(dir, 'transcript.mjs', [fixture('kickoff.vtt')]).out
  const said = out.split('\n').filter(Boolean).map((l) => l.replace(/^\d\d:\d\d:\d\d [^:]+: /, '')).join(' ')
  assert.deepEqual(words(said), words(spoken))
})

test('several voices in one cue, a cue with no voice tag, markup and mm:ss times', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'transcript.mjs', [fixture('mixed.vtt')])
  assert.equal(r.code, 0, r.out)
  assert.equal(r.out, '00:00:00 Jane Doe: One cue,\n00:00:00 Sam Lee: two voices. No voice tag here, just a name. Styled words stay.\n')
})

test('a .txt transcript: Teams export headers and [time] Name: lines', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'transcript.mjs', [fixture('export.txt')])
  assert.equal(r.code, 0, r.out)
  assert.equal(r.out, "00:00:01 Sam Lee: Thanks for joining. Let's start.\n00:00:08 Jane Doe: I will send the notes tomorrow.\n00:00:20 Sam Lee: Could you book the room?\n")
})

test('--json gives duration, speakers, lines and commitment candidates with their own times', () => {
  const dir = copyBrain('starter-brain')
  const j = JSON.parse(run(dir, 'transcript.mjs', [fixture('kickoff.vtt'), '--json']).out)
  assert.equal(j.format, 'vtt')
  assert.equal(j.duration, '00:01:05')
  assert.deepEqual(j.speakers.map((s) => [s.name, s.turns]), [['Jane Doe', 1], ['Sam Lee', 2]])
  assert.equal(j.lines.length, 3)
  assert.deepEqual(
    j.commitments.map((c) => [c.time, c.speaker, c.kinds.join(',')]),
    [
      ['00:00:04', 'Sam Lee', 'self,deadline'],
      ['00:00:08', 'Jane Doe', 'ask'],
      ['00:00:12', 'Jane Doe', 'self,deadline'],
    ],
  )
})

test('--out writes the file; bad input exits 1', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'transcript.mjs', [fixture('kickoff.vtt'), '--out', path.join(dir, 'clean', 'kickoff.md')])
  assert.equal(r.code, 0, r.out)
  assert.ok(exists(dir, 'clean/kickoff.md'))
  assert.match(read(dir, 'clean/kickoff.md'), /^00:00:01 Sam Lee: /)
  assert.equal(run(dir, 'transcript.mjs', []).code, 1)
  assert.equal(run(dir, 'transcript.mjs', [path.join(dir, 'missing.vtt')]).code, 1)
  write(dir, 'empty.vtt', 'WEBVTT\n\n')
  assert.equal(run(dir, 'transcript.mjs', [path.join(dir, 'empty.vtt')]).code, 1)
})

test('the log-a-transcript skill ships and log-a-meeting hands transcripts to it', () => {
  const dir = copyBrain('starter-brain')
  const skill = read(dir, 'skills/log-a-transcript/SKILL.md')
  assert.match(skill, /node scripts\/transcript\.mjs <file> --json/)
  assert.match(skill, /Only the user's own action items in TASKS\.md/)
  assert.match(read(dir, 'skills/log-a-meeting/SKILL.md'), /use log-a-transcript/)
  assert.ok(JSON.parse(read(dir, 'brain.json')).skills.includes('log-a-transcript'))
})
