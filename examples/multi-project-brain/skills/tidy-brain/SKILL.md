---
name: "tidy-brain"
description: "Check this brain for broken frontmatter, notes in the wrong section, dead [[links]], duplicates and an out-of-date INDEX.md, then fix what can be fixed. Use when the user says tidy, check or clean up the brain, or once a week."
metadata:
  version: "2"
---

# tidy-brain

## Purpose

Keep the brain readable by any agent: valid frontmatter, every note in a known section, links that work, an index that matches the files.

## Triggers

- The user says tidy the brain, check the brain, clean up, fix the index.
- Another skill finds INDEX.md out of date.

## Inputs

- None.

## Procedure

1. Run `node scripts/validate.mjs` and read what it reports.
2. Fix each error: add missing frontmatter keys, set `section` to the folder the note is in (a note in a subfolder takes its top folder's section), use dates like 2026-01-31, and move a note out of an unknown folder into the section that fits. Fix `projects` errors in brain.json the way validate says. Never move a note into, out of or between projects without asking.
3. For each warning: write a missing summary from the note's first lines; fix a dead [[link]] to the right note or remove the brackets. When validate says links name a title instead of a file, run `node scripts/fix-links.mjs`, show the user what it would change, and run it with `--apply` on their yes. A link it can't settle (two notes with that title or file name) needs the path: ask the user which note they mean. When validate says daily notes copy tasks as checkboxes, run `node scripts/fix-daily-todos.mjs`, show the user, and add `--apply` on their yes; a copy ticked while its task is still open is the user's call, so ask whether to close it in TASKS.md. When validate says AGENTS.md is out of date with brain.json, run `node scripts/sync-agents.mjs --apply`: it changes only the lines that repeat brain.json.
4. When validate says a decision has more than one note in a section, read them and show the user what each says. On their yes, keep one: the newest answer goes on top (run `node scripts/decision.mjs` on the note you keep), every other answer goes under its History with its date, and the extra note is deleted. Never drop an answer.
5. Look in INDEX.md (and in a large brain, each section's index in `index/`) for two notes about the same thing. Merge them only if the user agrees.
6. Run `node scripts/index.mjs`, then `node scripts/validate.mjs` again until it reports no errors.
7. Tell the user in one or two lines what you fixed.

## Output contract

- The check reports no errors and INDEX.md is current.

## Failure modes

- A fix would change what a note says (not just its shape): ask the user first.
- If `node` will not run on this machine, do the same step by hand: read or edit the files directly, following the note shape in AGENTS.md.

## Tools

- `search_notes` → `node scripts/search.mjs`
- `log_decision` → `node scripts/decision.mjs`
- `new_note` → `node scripts/new-note.mjs`
- `rebuild_index` → `node scripts/index.mjs`
- `check_brain` → `node scripts/validate.mjs`
- `start_day` → `node scripts/start-day.mjs`
