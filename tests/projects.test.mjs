import test from 'node:test'
import assert from 'node:assert/strict'
import { copyBrain, run, read, write, exists } from './helpers.mjs'

const EXAMPLE = 'examples/multi-project-brain'

test('the multi-project example validates and its INDEX.md is current', () => {
  const dir = copyBrain(EXAMPLE)
  const before = read(dir, 'INDEX.md')
  const r = run(dir, 'validate.mjs')
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /0 errors, 0 warnings/)
  run(dir, 'index.mjs')
  assert.equal(read(dir, 'INDEX.md'), before)
})

test('INDEX.md lists projects, groups tasks by heading and collapses transcripts', () => {
  const dir = copyBrain(EXAMPLE)
  const index = read(dir, 'INDEX.md')
  assert.match(index, /\| Project Alpha \| project-alpha \| active \| 4 \| 2 \|/)
  assert.match(index, /\| Project Beta \| project-beta \| archived \| 1 \| 0 \|/)
  // General first, then projects; earliest due first inside a group.
  const open = index.slice(index.indexOf('## Open Tasks'), index.indexOf('## Manifest'))
  assert.ok(open.indexOf('### General') < open.indexOf('### Project Alpha'))
  assert.ok(open.indexOf('Send the project plan') < open.indexOf('Review the cutover checklist'))
  assert.doesNotMatch(open, /### Project Beta/)
  // Shared sections come before projects; transcripts are one line; archived projects are one line.
  assert.ok(index.indexOf('### people') < index.indexOf('### Project: Project Alpha'))
  assert.match(index, /_1 transcript in meetings\/transcripts\/\._/)
  assert.doesNotMatch(index, /kickoff-2026-12-01-transcript\.md/)
  assert.match(index, /_Archived\. 1 note in sections\/project-beta\/\._/)
  // outputs/ is never read.
  assert.doesNotMatch(index, /status-report/)
})

test('a brain without projects builds the same INDEX.md as before', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'TASKS.md', read(dir, 'TASKS.md').replace('## Open\n', '## Open\n\n- [ ] Later task\n- [ ] Due task 📅 2026-12-01\n'))
  run(dir, 'index.mjs')
  const index = read(dir, 'INDEX.md')
  // File order, no grouping, no Projects table.
  // Plain bullets: TASKS.md is the list to tick.
  assert.match(index, /## Open Tasks\n\n- Later task\n- Due task 📅 2026-12-01\n/)
  assert.doesNotMatch(index, /## Projects/)
})

test('new-project adds the section, the project, its folders, an overview and a TASKS.md heading', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'new-project.mjs', ['project-gamma', 'Project Gamma'])
  assert.equal(r.code, 0, r.out)
  const brain = JSON.parse(read(dir, 'brain.json'))
  assert.ok(brain.sections.includes('project-gamma'))
  assert.deepEqual(brain.projects, [{ section: 'project-gamma', name: 'Project Gamma', status: 'active' }])
  assert.deepEqual(Object.keys(brain).slice(0, 4), ['name', 'purpose', 'sections', 'projects'])
  for (const f of ['sections/project-gamma/project-gamma-overview.md', 'sections/project-gamma/meetings/transcripts/.gitkeep', 'sections/project-gamma/decisions/.gitkeep', 'outputs/project-gamma/.gitkeep']) {
    assert.ok(exists(dir, f), f)
  }
  const tasks = read(dir, 'TASKS.md')
  assert.match(tasks, /## Open\n\n### General\n\n### Project Gamma\n\n## Done/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
  // Running it again changes nothing.
  const again = run(dir, 'new-project.mjs', ['project-gamma', 'Project Gamma'])
  assert.match(again.out, /already set up/)
  assert.equal(read(dir, 'TASKS.md'), tasks)
})

test('new-project on an existing section only adds the project entry and the heading', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'TASKS.md', read(dir, 'TASKS.md').replace('## Open\n', '## Open\n\n- [ ] Existing task\n'))
  const r = run(dir, 'new-project.mjs', ['meetings', 'Client Work'])
  assert.equal(r.code, 0, r.out)
  assert.ok(!exists(dir, 'sections/meetings/client-work-overview.md'))
  assert.ok(!exists(dir, 'sections/meetings/decisions'))
  const tasks = read(dir, 'TASKS.md')
  // The existing task now sits under General, word for word.
  assert.match(tasks, /### General\n\n- \[ \] Existing task\n\n### Client Work\n/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
})

test('new-project refuses a reserved or badly formed section and the name General', () => {
  const dir = copyBrain('starter-brain')
  assert.equal(run(dir, 'new-project.mjs', ['daily', 'Daily']).code, 1)
  assert.equal(run(dir, 'new-project.mjs', ['Project Alpha', 'Alpha']).code, 1)
  assert.equal(run(dir, 'new-project.mjs', ['project-alpha', 'General']).code, 1)
})

test('new-note --folder files into a subfolder and keeps the section as the top folder', () => {
  const dir = copyBrain(EXAMPLE)
  const r = run(dir, 'new-note.mjs', ['project-alpha', 'Project Alpha standup 2026-12-02', '--folder', 'meetings', '--summary', 'Quick check-in.'])
  assert.equal(r.code, 0, r.out)
  const note = read(dir, 'sections/project-alpha/meetings/project-alpha-standup-2026-12-02.md')
  assert.match(note, /section: project-alpha/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
  assert.equal(run(dir, 'new-note.mjs', ['project-alpha', 'X', '--folder', '../escape']).code, 1)
})

test('search --project keeps only that project', () => {
  const dir = copyBrain(EXAMPLE)
  const all = run(dir, 'search.mjs', ['project'])
  assert.match(all.out, /project-beta/)
  const alpha = run(dir, 'search.mjs', ['project', '--project', 'Project Alpha'])
  assert.equal(alpha.code, 0)
  assert.match(alpha.out, /project-alpha/)
  assert.doesNotMatch(alpha.out, /project-beta|people/)
  assert.equal(run(dir, 'search.mjs', ['x', '--project', 'nope']).code, 1)
})

test('validate catches project mistakes', () => {
  const dir = copyBrain(EXAMPLE)
  const brain = JSON.parse(read(dir, 'brain.json'))
  brain.projects.push({ section: 'project-gamma', name: 'Gamma', status: 'paused' })
  write(dir, 'brain.json', JSON.stringify(brain, null, 2))
  write(dir, 'TASKS.md', read(dir, 'TASKS.md').replace('### Project Beta', '### Project Delta'))
  write(dir, 'sections/project-beta/hosting-choice.md', '---\ntitle: Hosting choice\nsection: project-beta\ncreated: 2026-11-01\nupdated: 2026-11-01\nsummary: x\n---\n')
  run(dir, 'index.mjs')
  const r = run(dir, 'validate.mjs')
  assert.equal(r.code, 1)
  assert.match(r.out, /project "project-gamma" is not in sections/)
  assert.match(r.out, /project "project-gamma" status must be active or archived/)
  assert.match(r.out, /TASKS\.md: heading "Project Delta" is not a project/)
  assert.match(r.out, /title "Hosting choice" is used in more than one place/)
})

test('validate allows up to 30 sections', () => {
  const dir = copyBrain('starter-brain')
  const brain = JSON.parse(read(dir, 'brain.json'))
  brain.sections = Array.from({ length: 30 }, (_, i) => 's' + i)
  write(dir, 'brain.json', JSON.stringify(brain))
  run(dir, 'index.mjs')
  assert.equal(run(dir, 'validate.mjs').code, 0)
  brain.sections.push('s30')
  write(dir, 'brain.json', JSON.stringify(brain))
  run(dir, 'index.mjs')
  assert.match(run(dir, 'validate.mjs').out, /31 sections, the most is 30/)
})

test('start-day splits the daily note by project in a brain with projects', () => {
  const dir = copyBrain(EXAMPLE)
  const r = run(dir, 'start-day.mjs', ['2026-12-02'])
  assert.equal(r.code, 0, r.out)
  const note = read(dir, 'daily/daily-note-2026-12-02.md')
  const at = (s) => note.indexOf(s)
  // Focus and Agenda first, then General, then the active project.
  assert.ok(at('## Focus') < at('## Agenda'))
  assert.ok(at('## Agenda') < at('## General'))
  assert.ok(at('## General') < at('## Project Alpha'))
  // The archived project with no open tasks gets no part.
  assert.equal(at('## Project Beta'), -1)
  const general = note.slice(at('## General'), at('## Project Alpha'))
  const alpha = note.slice(at('## Project Alpha'))
  for (const part of [general, alpha]) for (const h of ['### Meetings', '### To-dos', '### New in this brain', '### Log']) assert.ok(part.includes(h), h)
  assert.match(general, /Renew the conference pass/)
  assert.doesNotMatch(general, /Send the project plan/)
  // Overdue first, inside the project.
  assert.match(alpha, /### To-dos\n\n- Send the project plan 📅 2026-12-04\n- Review the cutover checklist\n\nTick them off in \[TASKS\.md\]\(\.\.\/TASKS\.md\)\./)
  assert.doesNotMatch(note, /- \[ \]/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
})

test('start-day marks overdue tasks in a project and shows an archived project that still has tasks', () => {
  const dir = copyBrain(EXAMPLE)
  write(dir, 'TASKS.md', read(dir, 'TASKS.md').replace('### Project Beta\n', '### Project Beta\n\n- [ ] Close the old tickets ➕ 2026-11-01\n'))
  run(dir, 'start-day.mjs', ['2026-12-10'])
  const note = read(dir, 'daily/daily-note-2026-12-10.md')
  assert.match(note, /- Send the project plan 📅 2026-12-04 \(overdue\)/)
  assert.match(note, /## Project Beta\n[\s\S]*Close the old tickets/)
})

test('a brain without projects gets the same daily note as before', () => {
  const dir = copyBrain('starter-brain')
  run(dir, 'start-day.mjs', ['2026-12-02'])
  const note = read(dir, 'daily/daily-note-2026-12-02.md')
  assert.match(note, /## Focus\n\n- \n\n## Agenda\n\nPaste today's meetings here, one line each: time, meeting.\n\n## Meetings\n\n## To-dos\n\nNone.\n\n## New in this brain\n\nNone.\n\n## Log\n/)
  assert.doesNotMatch(note, /## General/)
})

test('every skill in brain.json has a source, and the projects skill ships', () => {
  for (const rel of ['starter-brain', EXAMPLE]) {
    const brain = JSON.parse(read(rel === EXAMPLE ? copyBrain(EXAMPLE) : copyBrain(rel), 'brain.json'))
    assert.ok(brain.skills.includes('projects'))
    for (const s of brain.skills) assert.ok(exists(copyBrain(rel), 'skills/' + s + '/SKILL.md'), s)
  }
})

test('new-project writes --repo, --branch and --pr into the overview note', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'new-project.mjs', ['project-gamma', 'Project Gamma', '--repo', 'https://github.com/acme/gamma', '--branch', 'feature/start', '--pr', 'https://github.com/acme/gamma/pull/7'])
  assert.equal(r.code, 0, r.out)
  const note = read(dir, 'sections/project-gamma/project-gamma-overview.md')
  assert.match(note, /\nrepo: "https:\/\/github.com\/acme\/gamma"\n/)
  assert.match(note, /\nbranch: feature\/start\n/)
  assert.match(note, /\npr: "https:\/\/github.com\/acme\/gamma\/pull\/7"\n/)
  assert.equal(run(dir, 'validate.mjs').code, 0)
  // Without the flags the fields are left out.
  run(dir, 'new-project.mjs', ['project-delta', 'Project Delta'])
  assert.doesNotMatch(read(dir, 'sections/project-delta/project-delta-overview.md'), /^(repo|branch|pr):/m)
})

test('validate warns when a key_notes link points to no note', () => {
  const dir = copyBrain(EXAMPLE)
  const file = 'sections/project-alpha/project-alpha-overview.md'
  write(dir, file, read(dir, file).replace('  - "[[hosting-choice|Hosting choice]]"', '  - "[[hosting-choice|Hosting choice]]"\n  - "[[No such note]]"'))
  const r = run(dir, 'validate.mjs')
  assert.match(r.out, /link \[\[No such note\]\] points to no note/)
  assert.doesNotMatch(r.out, /Hosting choice\]\] points to no note/)
})
