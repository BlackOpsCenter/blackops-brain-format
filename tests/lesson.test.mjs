import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { copyBrain, run, read, write, exists, REPO } from './helpers.mjs'
import { hash, splitLessons } from '../starter-brain/scripts/upgrade.mjs'

const NOTE = 'sections/reference/lessons/other-people-s-to-dos.md'
const TOPIC = "Other people's to-dos"
const COPIES = ['skills/tasks/SKILL.md', '.claude/skills/tasks/SKILL.md', '.github/skills/tasks/SKILL.md', '.cursor/rules/tasks.mdc']
const json = (dir, args) => JSON.parse(run(dir, 'lesson.mjs', [...args, '--json']).out)

function brainWithLesson() {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'lesson.mjs', [TOPIC, '--lesson', 'Only my own to-dos go in TASKS.md.', '--wrong', "Added Jane's item.", '--skill', 'tasks', '--date', '2026-12-10'])
  assert.equal(r.code, 0, r.out)
  return dir
}

test('lesson makes one note per subject, counts each time and offers a lasting fix from the second', () => {
  const dir = brainWithLesson()
  const first = read(dir, NOTE)
  assert.match(first, /section: reference\ntags: \[lesson\]\n/)
  assert.match(first, /\*\*Lesson:\*\* Only my own to-dos go in TASKS\.md\.\n\n## Times it came up\n\n- 2026-12-10: Added Jane's item\.\n$/)
  assert.match(read(dir, 'INDEX.md'), /reference\/lessons\/other-people-s-to-dos\.md \| Only my own to-dos go in TASKS\.md\./)

  // The same subject in another case: the same note, this time on top, the wording kept.
  const again = run(dir, 'lesson.mjs', ["other peoples' TO-DOS".replace("peoples'", "people's"), '--wrong', 'Added $& for Sam.', '--date', '2026-12-31'])
  assert.equal(again.code, 0, again.out)
  assert.match(again.out, /It came up 2 times\. Offer the user a lasting fix/)
  assert.match(read(dir, NOTE), /## Times it came up\n\n- 2026-12-31: Added \$& for Sam\.\n- 2026-12-10: Added Jane's item\.\n$/)

  // Saying the same thing twice changes nothing (end of day after the correction was already saved).
  const before = read(dir, NOTE)
  assert.match(run(dir, 'lesson.mjs', [TOPIC, '--wrong', 'Added $& for Sam.', '--date', '2026-12-31']).out, /Nothing changed/)
  assert.equal(read(dir, NOTE), before)

  // New wording replaces the lesson and the old wording stays in the line for that day.
  run(dir, 'lesson.mjs', [TOPIC, '--lesson', 'TASKS.md is only for me.', '--date', '2027-01-02'])
  assert.match(read(dir, NOTE), /summary: TASKS\.md is only for me\.\n/)
  assert.match(read(dir, NOTE), /- 2027-01-02: Came up again\. The lesson said: Only my own to-dos go in TASKS\.md\.\n/)
  assert.equal(json(dir, ['--list']).lessons[0].times, 3)
  assert.equal(run(dir, 'validate.mjs').code, 0)
  assert.match(run(dir, 'validate.mjs').out, /0 warnings/)
})

test('a lesson goes where the brain has room for it', () => {
  // A lessons section, when there is one.
  let dir = copyBrain('starter-brain')
  const b = JSON.parse(read(dir, 'brain.json'))
  b.sections.push('lessons')
  write(dir, 'brain.json', JSON.stringify(b, null, 2) + '\n')
  assert.equal(json(dir, ['Titles', '--lesson', 'Add the date']).path, 'sections/lessons/titles.md')
  // No reference section: the first shared one.
  dir = copyBrain('starter-brain')
  write(dir, 'brain.json', JSON.stringify({ ...JSON.parse(read(dir, 'brain.json')), sections: ['notes'] }, null, 2) + '\n')
  assert.equal(json(dir, ['Titles', '--lesson', 'Add the date']).path, 'sections/notes/lessons/titles.md')
  // A project's own.
  dir = copyBrain('examples/multi-project-brain')
  assert.equal(json(dir, ['Titles', '--lesson', 'Add the date', '--section', 'Project Alpha']).path, 'sections/project-alpha/lessons/titles.md')
  assert.equal(run(dir, 'validate.mjs').code, 0)
})

test('one subject is never a decision and a lesson', () => {
  const dir = copyBrain('starter-brain')
  run(dir, 'decision.mjs', ['Hosting', '--answer', 'Shared cluster'])
  const r = run(dir, 'lesson.mjs', ['hosting', '--lesson', 'Use the shared cluster'])
  assert.equal(r.code, 1)
  assert.match(r.out, /already a decision \(sections\/decisions\/hosting\.md\)/)
  assert.ok(!exists(dir, 'sections/reference/lessons'))
  // Filed by hand all the same: validate says so.
  write(dir, 'sections/decisions/lessons/hosting.md', '---\ntitle: Hosting\nsection: decisions\ntags: [lesson]\ncreated: 2026-12-01\nupdated: 2026-12-01\nsummary: Shared\n---\n')
  assert.match(run(dir, 'validate.mjs').out, /"Hosting" is filed as a decision and as a lesson/)
})

test('--to-skill shows the line first, then adds it once to every copy of the skill', () => {
  const dir = brainWithLesson()
  const before = COPIES.map((p) => read(dir, p))
  const dry = run(dir, 'lesson.mjs', [TOPIC, '--to-skill', 'tasks'])
  assert.match(dry.out, /Would add to [\s\S]*Only my own to-dos[\s\S]*Nothing changed yet/)
  assert.deepEqual(COPIES.map((p) => read(dir, p)), before)

  for (let i = 0; i < 2; i++) assert.equal(run(dir, 'lesson.mjs', [TOPIC, '--to-skill', 'tasks', '--apply']).code, 0)
  COPIES.forEach((p, i) => assert.equal(read(dir, p), before[i] + '\n## Lessons from this brain\n\nThe user\'s own corrections. Where one differs from the steps above, follow the lesson.\n\n- Only my own to-dos go in TASKS.md. (lesson: other-people-s-to-dos)\n', p))
  assert.match(read(dir, NOTE), /moved_to: the tasks skill\n/)
  assert.match(run(dir, 'lesson.mjs', ['--list']).out, /No lessons to remember\.\n1 more is in a skill or a check by now/)
  assert.match(run(dir, 'lesson.mjs', ['--list', '--all']).out, /now in the tasks skill/)
  assert.match(run(dir, 'lesson.mjs', [TOPIC, '--wrong', 'Again.']).out, /already in the tasks skill and still came up/)
  assert.equal(run(dir, 'lesson.mjs', [TOPIC, '--to-skill', 'nope']).code, 1)
  // A second lesson joins the first, under one opening line.
  run(dir, 'lesson.mjs', ['Due dates', '--lesson', 'Ask for a due date.'])
  run(dir, 'lesson.mjs', ['Due dates', '--to-skill', 'tasks', '--apply'])
  assert.match(read(dir, COPIES[0]), /follow the lesson\.\n\n- Only my own[^\n]*\n- Ask for a due date\. \(lesson: due-dates\)\n$/)
  assert.equal(read(dir, COPIES[0]).match(/follow the lesson/g).length, 1)
})

test('an upgrade updates a skill and keeps the lessons in it', () => {
  const dir = brainWithLesson()
  // The brain has an older copy of the skill, with a lesson at the end, and a copy the user also rewrote.
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO, 'upgrade/manifest.json'), 'utf8'))
  const format = fs.mkdtempSync(path.join(path.dirname(dir), 'format-'))
  fs.cpSync(path.join(REPO, 'starter-brain'), path.join(format, 'starter-brain'), { recursive: true })
  fs.cpSync(path.join(REPO, 'CHANGELOG.md'), path.join(format, 'CHANGELOG.md'))
  for (const f of manifest.files.filter((x) => x.skill === 'tasks')) {
    const text = read(format, 'starter-brain/' + f.path) + '\nA newer line.\n'
    write(format, 'starter-brain/' + f.path, text)
    f.previous.push(f.sha256)
    f.sha256 = hash(text)
  }
  write(format, 'upgrade/manifest.json', JSON.stringify(manifest))
  run(dir, 'lesson.mjs', [TOPIC, '--to-skill', 'tasks', '--apply'])
  write(dir, '.claude/skills/tasks/SKILL.md', read(dir, '.claude/skills/tasks/SKILL.md').replace('# tasks', '# my tasks'))

  const r = run(dir, 'upgrade.mjs', ['--from', format, '--apply'])
  assert.equal(r.code, 0, r.out)
  assert.match(r.out, /Changed here, so left alone[^\n]*\n {2}\.claude\/skills\/tasks\/SKILL\.md\n/)
  assert.match(r.out, /Kept the lessons from this brain in /)
  const text = read(dir, 'skills/tasks/SKILL.md')
  assert.match(text, /\nA newer line\.\n\n## Lessons from this brain\n\nThe user's own corrections\.[^\n]*\n\n- Only my own to-dos/)
  // With the user's yes, the rewritten copy is replaced and still keeps its lessons.
  run(dir, 'upgrade.mjs', ['--from', format, '--apply', '--overwrite', '.claude/skills/tasks/SKILL.md'])
  assert.doesNotMatch(read(dir, '.claude/skills/tasks/SKILL.md'), /# my tasks/)
  assert.match(read(dir, '.claude/skills/tasks/SKILL.md'), /A newer line\.\n\n## Lessons from this brain\n/)
  assert.match(run(dir, 'upgrade.mjs', ['--from', format]).out, /up to date/)
})

test('splitLessons counts CRLF files the same and leaves a skill with no lessons whole', () => {
  assert.deepEqual(splitLessons('a\r\n\r\n## Lessons from this brain\r\n\r\n- b\r\n'), { base: 'a\n', lessons: '## Lessons from this brain\n\n- b\n' })
  assert.deepEqual(splitLessons('a\nSee "## Lessons from this brain" below.\n'), { base: 'a\nSee "## Lessons from this brain" below.\n', lessons: '' })
})

test("validate runs the brain's own checks, and --to-check records one that exists", () => {
  const dir = brainWithLesson()
  assert.match(run(dir, 'lesson.mjs', [TOPIC, '--to-check', 'other-peoples-to-dos']).out, /There is no scripts\/checks\/other-peoples-to-dos\.mjs yet/)
  // The example in the skill, word for word.
  const code = /```js\n([\s\S]*?)```/.exec(read(dir, 'skills/learn-from-corrections/SKILL.md'))[1].replace(/^ {3}/gm, '')
  assert.ok(fs.readFileSync(path.join(REPO, 'SPEC.md'), 'utf8').replace(/^ {2}/gm, '').includes(code), 'SPEC.md shows the same example')
  write(dir, 'scripts/checks/other-peoples-to-dos.mjs', code)
  assert.match(run(dir, 'validate.mjs').out, /0 warnings/)
  write(dir, 'TASKS.md', read(dir, 'TASKS.md').replace('## Open\n', '## Open\n\n- [ ] Waiting on Jane: the load estimate\n'))
  // The warning shows right after a write, not only when someone runs validate.
  assert.match(run(dir, 'index.mjs').out, /WARN {2}scripts\/checks\/other-peoples-to-dos\.mjs: /)
  assert.match(run(dir, 'new-note.mjs', ['inbox', 'Anything', '--summary', 'x']).out, /Created [\s\S]*WARN {2}scripts\/checks\//)
  const v = run(dir, 'validate.mjs')
  assert.equal(v.code, 0)
  assert.match(v.out, /WARN {2}scripts\/checks\/other-peoples-to-dos\.mjs: TASKS\.md: "- \[ \] Waiting on Jane: the load estimate" is someone else's/)
  assert.equal(run(dir, 'lesson.mjs', [TOPIC, '--to-check', 'other-peoples-to-dos']).code, 0)
  assert.match(read(dir, NOTE), /moved_to: scripts\/checks\/other-peoples-to-dos\.mjs\n/)
  // A check that breaks is an error, not a crash, and the rest still runs.
  write(dir, 'scripts/checks/broken.mjs', 'export default () => { throw new Error("oops") }\n')
  const broken = run(dir, 'validate.mjs')
  assert.equal(broken.code, 1)
  assert.match(broken.out, /ERROR scripts\/checks\/broken\.mjs: the check itself failed \(oops\)/)
  assert.match(broken.out, /is someone else's/)
})

test('kept must be a date', () => {
  const dir = copyBrain('starter-brain')
  write(dir, 'sections/inbox/x.md', '---\ntitle: X\nsection: inbox\ncreated: 2026-12-01\nupdated: 2026-12-01\nsummary: Yes\nkept: 2026-12-31\n---\n')
  assert.equal(run(dir, 'validate.mjs').code, 0)
  write(dir, 'sections/inbox/x.md', read(dir, 'sections/inbox/x.md').replace('kept: 2026-12-31', 'kept: always'))
  assert.match(run(dir, 'validate.mjs').out, /kept must be a date/)
})

test('a wrong option is refused, so a typo never saves a half-made lesson', () => {
  const dir = copyBrain('starter-brain')
  const r = run(dir, 'lesson.mjs', ['Titles', '--lesson', 'Add the date', '--wrnog', 'x'])
  assert.equal(r.code, 1)
  assert.match(r.out, /Unknown option --wrnog/)
  assert.ok(!exists(dir, 'sections/reference/lessons'))
})
