import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { copyBrain, run, write, REPO } from './helpers.mjs'
import { parseQuery, stem, tokenize } from '../starter-brain/scripts/search.mjs'

function brainWithNotes() {
  const dir = copyBrain('starter-brain')
  write(dir, 'sections/reference/runbook.md', '---\ntitle: Deploy runbook\nsection: reference\ntags: [ops, deploy]\nsummary: How we ship.\nupdated: 2026-12-02\n---\n\nRestart the queue workers after every deploy.\n')
  write(dir, 'sections/decisions/vendor-pricing.md', '---\ntitle: Vendor pricing\nsection: decisions\ntags: [pricing]\nsummary: Per seat, capped at 40.\nupdated: 2026-11-20\n---\n\nThe vendor bills per seat. A deploy of the new plan waits for finance.\n')
  write(dir, 'sections/meetings/pricing-sync-2026-12-03.md', '---\ntitle: Pricing sync\nsection: meetings\ntags: [meeting, draft]\nsummary: Talked about pricing.\nupdated: 2026-12-03\n---\n\nWe talked about vendor pricing for an hour.\n')
  write(dir, 'daily/daily-note-2026-12-03.md', '---\ntitle: Daily note 2026-12-03\n---\n\n- Pricing sync at 2.\n')
  return dir
}

test('words are lowercased, lose accents and get a light stem', () => {
  assert.deepEqual(tokenize('Café-Plans, 2026!'), ['cafe', 'plans', '2026'])
  assert.equal(stem('meetings'), 'meeting')
  assert.equal(stem('deployed'), 'deploy')
  assert.equal(stem('policies'), 'policy')
  assert.equal(stem('status'), 'status')
  assert.equal(stem('2026'), '2026')
})

test('the query reads phrases, prefixes, exclusions and hyphenated words', () => {
  const q = parseQuery(['vendor', '"queue workers"', 'dep*', '-draft', '2026-12-03'])
  assert.deepEqual(q.terms, ['vendor'])
  assert.deepEqual(q.prefixes, ['dep'])
  assert.deepEqual(q.phrases, [['queue', 'worker'], ['2026', '12', '03']])
  assert.deepEqual(q.exclude, [['draft']])
})

test('a title match ranks above a body mention, and notes with every word come first', () => {
  const dir = brainWithNotes()
  const r = run(dir, 'search.mjs', ['vendor', 'pricing'])
  assert.equal(r.code, 0, r.out)
  const paths = r.out.split('\n').filter((l) => l.includes(' | ')).map((l) => l.split(' | ')[0])
  assert.equal(paths[0], 'sections/decisions/vendor-pricing.md')
  assert.ok(paths.indexOf('sections/meetings/pricing-sync-2026-12-03.md') < paths.indexOf('daily/daily-note-2026-12-03.md'))
  assert.match(r.out, /daily-note-2026-12-03\.md \| Daily note 2026-12-03 \| score [\d.]+, 1 of 2 words/)
})

test('a phrase must appear, -word leaves notes out, and word* matches the start of a word', () => {
  const dir = brainWithNotes()
  const phrase = run(dir, 'search.mjs', ['"queue workers"'])
  assert.match(phrase.out, /runbook\.md/)
  assert.doesNotMatch(phrase.out, /vendor-pricing/)
  const without = run(dir, 'search.mjs', ['pricing', '-draft'])
  assert.doesNotMatch(without.out, /pricing-sync/)
  assert.match(without.out, /vendor-pricing/)
  const prefix = run(dir, 'search.mjs', ['depl*'])
  assert.match(prefix.out, /runbook\.md/)
  assert.match(prefix.out, /vendor-pricing\.md/)
})

test('filters: --section, --tag, --since and --no-daily', () => {
  const dir = brainWithNotes()
  assert.doesNotMatch(run(dir, 'search.mjs', ['pricing', '--section', 'meetings']).out, /vendor-pricing|daily-note/)
  assert.match(run(dir, 'search.mjs', ['pricing', '--section', 'daily']).out, /^daily\/daily-note-2026-12-03\.md/)
  const tagged = run(dir, 'search.mjs', ['deploy', '--tag', 'ops'])
  assert.match(tagged.out, /runbook\.md/)
  assert.doesNotMatch(tagged.out, /vendor-pricing/)
  const recent = run(dir, 'search.mjs', ['pricing', '--since', '2026-12-01'])
  assert.doesNotMatch(recent.out, /vendor-pricing/)
  assert.match(recent.out, /pricing-sync/)
  assert.doesNotMatch(run(dir, 'search.mjs', ['pricing', '--no-daily']).out, /daily-note/)
  assert.equal(run(dir, 'search.mjs', ['pricing', '--since', 'last week']).code, 1)
})

test('--json gives each result its path, title, score, line and snippet', () => {
  const dir = brainWithNotes()
  const r = run(dir, 'search.mjs', ['queue', '--json'])
  assert.equal(r.code, 0, r.out)
  const j = JSON.parse(r.out)
  assert.equal(j.total, 1)
  const hit = j.results[0]
  assert.equal(hit.path, 'sections/reference/runbook.md')
  assert.equal(hit.title, 'Deploy runbook')
  assert.equal(hit.section, 'reference')
  assert.deepEqual(hit.tags, ['ops', 'deploy'])
  assert.equal(hit.line, 9, 'the line number counts the frontmatter')
  assert.match(hit.snippet, /queue workers/)
})

test('--limit cuts the list and says how many more there are', () => {
  const dir = brainWithNotes()
  const r = run(dir, 'search.mjs', ['pricing', '--limit', '1'])
  assert.equal(r.out.split('\n').filter((l) => l.includes(' | ')).length, 1)
  assert.match(r.out, /\(2 more; add --limit 3 to see them\)/)
})

test('it stands alone and searches a plain folder of Markdown with --dir', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'search-plain-'))
  const script = path.join(tmp, 'search.mjs')
  fs.copyFileSync(path.join(REPO, 'starter-brain/scripts/search.mjs'), script)
  const vault = path.join(tmp, 'vault')
  fs.mkdirSync(path.join(vault, 'notes'), { recursive: true })
  fs.mkdirSync(path.join(vault, '.obsidian'), { recursive: true })
  fs.writeFileSync(path.join(vault, 'notes', 'runbook.md'), '# Deploy runbook\n\nRestart the queue workers.\n')
  fs.writeFileSync(path.join(vault, '.obsidian', 'cache.md'), 'queue\n')
  const r = spawnSync(process.execPath, [script, 'queue', '--dir', vault], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /^notes\/runbook\.md \| Deploy runbook \|/)
  assert.doesNotMatch(r.stdout, /obsidian/)
})

test('nothing to look for is a usage error, and no match says how many notes it searched', () => {
  const dir = brainWithNotes()
  assert.equal(run(dir, 'search.mjs', []).code, 1)
  const none = run(dir, 'search.mjs', ['zebra'])
  assert.equal(none.code, 0)
  assert.match(none.out, /No notes match: zebra \(searched 4 notes\)/)
})

test('search and upgrade run from a brain reached through a symlinked folder', { skip: process.platform === 'win32' }, () => {
  const dir = brainWithNotes()
  const link = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'search-link-')), 'brain')
  fs.symlinkSync(dir, link)
  const r = spawnSync(process.execPath, [path.join(link, 'scripts', 'search.mjs'), 'queue'], { encoding: 'utf8' })
  assert.match(r.stdout, /runbook\.md/)
  const u = spawnSync(process.execPath, [path.join(link, 'scripts', 'upgrade.mjs'), '--from', REPO], { encoding: 'utf8' })
  assert.match(u.stdout, /This brain is on format version/)
})
