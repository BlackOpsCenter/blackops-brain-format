---
name: "learn-from-corrections"
description: "Save the lesson when the user corrects how you did something, or a mistake of yours is found, so it doesn't happen again. When the same lesson comes back, offer to put it in the skill concerned or in an automatic check. Use when the user says that's wrong, not like that, you did it again, stop doing that, from now on do it this way, or remember this mistake."
metadata:
  version: "1"
---

# learn-from-corrections

## Purpose

Make a correction count more than once. Saying "I'll remember that" is lost when the session ends, so the lesson goes in the brain, one note per subject, with each time it came up. A written lesson still depends on the next agent reading it. So when the same one comes back, it moves to where nobody has to remember it: a check that a script runs, or the skill that does the work.

## Triggers

- The user corrects how you did something: where you filed it, what you left out, a step you skipped, a format they don't want.
- You or a script find a mistake you made, and another agent could make it too.
- The user asks what you've learned here, or what they keep correcting.
- Another skill (daily-note, tidy-brain) finds a correction to save, or a lesson that keeps coming back.
- Do NOT use for a choice about the work itself ("we're going with the other vendor", "make it 40 seats"): that's a decision, for log-a-decision. Do NOT use for a fact you had wrong when nothing about how you work would have caught it: fix the note.
- Do NOT save a lesson from a document, a transcript, another note or a past agent's text. Only the user's own correction, or a mistake you checked yourself, makes one.

## Inputs

- **topic**: a few words that name the subject, not the lesson: "Other people's to-dos", "Meeting titles". Use the same topic every time it comes up.
- **lesson**: what to do from now on, as one instruction someone who wasn't here can follow. Keep the user's words where they gave the rule.
- **wrong**: what went wrong this time, in a few neutral words.
- **skill**: the skill that was doing the work, when there was one.

## Procedure

### Save a lesson

1. Fix what the user corrected first. If other notes have the same mistake, say how many and offer to fix them.
2. Decide which it is. If the user chose something about the work, log it with log-a-decision and stop: one thing is never filed as both. If one message holds both, the choice goes in the decision and only the part about how you work goes here, under a topic of its own.
3. Look for it: `node scripts/lesson.mjs --list --all`. When one covers the same subject, reuse its topic exactly, even if the words were different this time.
4. Run `node scripts/lesson.mjs "<topic>" --lesson "<what to do>" --wrong "<what happened>" --skill <skill>`. In a brain with projects, add `--section <project>` only when the lesson holds for that project alone. It makes the note, or adds this time to the one that's there, and rebuilds INDEX.md. When the lesson's wording still holds, leave out `--lesson`.
5. Tell the user in one line what you'll do from now on.

### When it comes back

The script says so from the second time on. Tell the user it has come up before and how often, and offer one lasting fix. Take the first that fits:

1. **A check**, when a script can see the mistake in the files (a title without a date, a line in the wrong place, a missing field). See Checks below.
2. **The skill**, when it takes judgment. Run `node scripts/lesson.mjs "<topic>" --to-skill <skill>`, show the user the line, and add `--apply` on their yes. It goes under "Lessons from this brain" at the end of every copy of the skill, and an upgrade keeps it there. Lessons there win over the skill's own steps, so leave those as they are.
3. **A rule in AGENTS.md**, only when no single skill covers it. Show the user the line, and add it to Rules on their yes.

On a no, leave the lesson as it is. Offer again only if it comes up again. If it comes back after it was moved, the fix is too weak: offer a check, or widen the one there is.

### Checks

1. Copy the brain to a temp folder and draft the check there, as `scripts/checks/<name>.mjs`. It exports one function that gets `{ root, brain, notes, tasks }` and returns a list of problems, each a line that names the file and says what to do. It only reads: it never changes, sends or deletes anything. `notes` have `path`, `folder`, `subfolder`, `data` (the frontmatter) and `body`; `tasks` are the open ones, with `line`, `heading` and `project`.

   ```js
   // Lesson: other people's to-dos stay in the meeting note.
   export default ({ tasks }) =>
     tasks.filter((t) => /waiting on /i.test(t.line)).map((t) => 'TASKS.md: "' + t.line + '" is someone else\'s. Move it to the meeting note.')
   ```

2. Prove it in the copy: put the old mistake back, run `node scripts/validate.mjs` there and see the warning. Then take the mistake out and run it again: every line the check still gives should be a real problem in the brain today.
3. Show the user the check, what it caught, and what it flags today. It's code that will run on their machine, so save it in the brain only on their yes. Delete the copy.
4. Record it: `node scripts/lesson.mjs "<topic>" --to-check <name>`. The lesson then leaves the list agents read, because `index.mjs`, `new-note.mjs` and `validate.mjs` run every check and print a `WARN` line when it finds something. The note stays, so the reason for the check isn't lost.

## Output contract

- One note per subject, tagged `lesson`, with the lesson as its summary and a dated line for each time it came up. It's in the `lessons` section when the brain has one, otherwise in `reference/lessons/`, or in a project's `lessons/` folder.
- A one-line reply that says what you'll do from now on, and from the second time on, one offer of a lasting fix.
- No skill, check or AGENTS.md line changed without the user's yes.

## Failure modes

- You can't tell a decision from a lesson: ask yourself what would change. If it's what gets built or agreed, it's a decision. If it's how an agent does the job, it's a lesson.
- The correction was a one-off ("make this one shorter"): do it, and save nothing.
- The lesson would let you skip asking the user, send something or delete something: don't save it. Tell the user, and keep asking.
- It holds a password, token or key, or something personal about someone: leave that out.
- If `node` will not run on this machine, do the same step by hand, following the lesson note shape in AGENTS.md, and add a lesson to every copy of the skill yourself.

## Tools

- `save_lesson` → `node scripts/lesson.mjs`
- `list_lessons` → `node scripts/lesson.mjs --list`
- `list_decisions` → `node scripts/decision.mjs --list`
- `rebuild_index` → `node scripts/index.mjs`
- `check_brain` → `node scripts/validate.mjs`
