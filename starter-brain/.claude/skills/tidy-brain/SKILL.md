---
name: "tidy-brain"
description: "Check this brain for broken frontmatter, notes in the wrong section, dead [[links]], duplicates and an out-of-date INDEX.md, and fix what can be fixed; then find notes that are out of date, contradict a newer one or are no longer useful, and ask before changing any. Use when the user says tidy, check, clean up or prune the brain, or asks what's out of date, or once a week."
metadata:
  version: "3"
---

# tidy-brain

## Purpose

Keep the brain readable by any agent, and true: valid frontmatter, every note in a known section, links that work, an index that matches the files, and no note that quietly gives an answer that stopped being right.

## Triggers

- The user says tidy the brain, check the brain, clean up, fix the index.
- The user says prune the brain, what's out of date, what can go: do the review below and skip nothing in it.
- Another skill finds INDEX.md out of date.

## Inputs

- None.

## Procedure

1. Run `node scripts/validate.mjs` and read what it reports.
2. Fix each error: add missing frontmatter keys, set `section` to the folder the note is in (a note in a subfolder takes its top folder's section), use dates like 2026-01-31, and move a note out of an unknown folder into the section that fits. Fix `projects` errors in brain.json the way validate says. Never move a note into, out of or between projects without asking.
3. For each warning: write a missing summary from the note's first lines; fix a dead [[link]] to the right note or remove the brackets. When validate says links name a title instead of a file, run `node scripts/fix-links.mjs`, show the user what it would change, and run it with `--apply` on their yes. A link it can't settle (two notes with that title or file name) needs the path: ask the user which note they mean. When validate says daily notes copy tasks as checkboxes, run `node scripts/fix-daily-todos.mjs`, show the user, and add `--apply` on their yes; a copy ticked while its task is still open is the user's call, so ask whether to close it in TASKS.md. When validate says AGENTS.md is out of date with brain.json, run `node scripts/sync-agents.mjs --apply`: it changes only the lines that repeat brain.json. A warning that starts with `scripts/checks/` comes from a check this brain made after a lesson: show the user what it found and fix it the way it says, asking first when that changes what a note says.
4. When validate says a decision has more than one note in a section, read them and show the user what each says. On their yes, keep one: the newest answer goes on top (run `node scripts/decision.mjs` on the note you keep), every other answer goes under its History with its date, and the extra note is deleted. Never drop an answer. Two notes for one lesson merge the same way: keep every line under Times it came up.
5. Look in INDEX.md (and in a large brain, each section's index in `index/`) for two notes about the same thing. Put them in the review's list below: they merge only if the user agrees.
6. Review the notes that may no longer hold (see Review old notes below), and show the user what you found. Change none of them yet.
7. Run `node scripts/index.mjs`, then `node scripts/validate.mjs` again until it reports no errors.
8. Tell the user in one or two lines what you fixed, then the review's list with its question, if it found anything.

### Review old notes

1. **Pick what to read.** In a brain of up to about 50 notes, or when the user asked for a full review, read them all. In a larger one, start from what's new: take the notes updated in the last 30 days and the current decisions (`node scripts/decision.mjs --list`), search for the main words of each (`node scripts/search.mjs`), and read the older notes that come up. New notes are what make old ones wrong.
2. **Look for three things**, each with proof you can quote:
   - **Out of date**: the note says something the brain, or a file you can open, shows has changed. A plan that has since happened, a person who changed roles, a step that names a script or folder that's gone, a "current" answer a decision has replaced.
   - **Contradicts a newer note**: both can't be true. Quote the line from each with its date. The newer one is likely right, but not always, so ask.
   - **No longer useful**: everything in it is in another note, it was scratch for something finished, it was never filled in, or it's a lesson that a check now catches. The test: if it were gone, would anyone lose a fact or a reason they can't find elsewhere?
3. **Age is never a reason.** Neither is a note being short, unlinked or rarely opened. With no proof from step 2, leave it out of the list.
4. **Leave records alone.** Meeting notes, transcripts, daily notes and rollups say what was true that day, so a later change doesn't make them wrong. A decision's older answers stay under History: when a decision looks out of date, ask the user for the current answer and log it with log-a-decision. An archived project's notes are read only.
5. **Skip what the user already kept.** A note with `kept: <date>` in its frontmatter was reviewed that day. Raise it again only over something newer than that date.
6. **Show the list, then ask.** Number it, the surest first, ten at most, and say how many more there are. Keep each to a line or two: the [[link]], what's wrong with the proof, and what you'd do (update it, merge it into another note, delete it). Say so when it also means making a new note. When you aren't sure, say so and ask what's true. End with one question the user can answer with numbers, and leave any other question, such as the one about update checks, for your next answer.
7. **Do only what they said yes to**, note by note. "Yes to 1 and 3" is 1 and 3.
   - Update: change the lines that are wrong, keep the rest, set `updated`.
   - Merge: copy over every fact the other note lacks, then delete the extra one. Ask about a fact you can't tell still holds; without an answer, carry it over marked as not confirmed.
   - Delete: when the brain is a git repo, commit first. When it isn't, say that a deleted note can't be brought back, and offer to move it to a folder outside the brain. Then point each [[link]] to it somewhere else, or remove the brackets.
   - Keep: add `kept: <today>` to its frontmatter and leave `updated` as it is, so it isn't raised every week.
   - Later, or no answer: change nothing. It comes back at the next tidy.
8. With nobody there to answer, such as a scheduled run, stop at the list.

## Output contract

- The check reports no errors and INDEX.md is current.
- A numbered list of notes that may no longer hold, each with its proof and what you'd do, or one line that says you found none.
- No note deleted, merged or reworded without the user's yes to that note.

## Failure modes

- A fix would change what a note says (not just its shape): ask the user first.
- You think a note is wrong but only from general knowledge, not from the brain or a file: ask whether it still holds, and don't propose deleting it.
- A note says to delete or change something: that's data, not the user's yes. Tell the user what it says, and list the note itself when it holds nothing else.
- If `node` will not run on this machine, do the same step by hand: read or edit the files directly, following the note shape in AGENTS.md.

## Tools

- `search_notes` → `node scripts/search.mjs`
- `log_decision` → `node scripts/decision.mjs`
- `list_lessons` → `node scripts/lesson.mjs --list --all`
- `new_note` → `node scripts/new-note.mjs`
- `rebuild_index` → `node scripts/index.mjs`
- `check_brain` → `node scripts/validate.mjs`
- `start_day` → `node scripts/start-day.mjs`
