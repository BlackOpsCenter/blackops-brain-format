---
name: "tasks"
description: "Add, close and list this brain's tasks in TASKS.md, one line each in the Obsidian Tasks format. Use when the user says add a task, remind me to, what is open, or done with something."
metadata:
  version: "1"
---

# tasks

## Purpose

Keep every open to-do for this work in one file the agent and the user both read, in a format Obsidian's Tasks plugin also understands.

## Triggers

- The user says add a task, to-do, remind me to, I need to, follow up with.
- The user asks what is open, what is due, what is overdue.
- The user says a task is done.

## Inputs

- **task**: what to do, in a few words.
- **due**: optional date, YYYY-MM-DD.

## Procedure

1. Open TASKS.md.
2. To add: put one line under "## Open": `- [ ] <what to do> 📅 <due date> ➕ <today>`. Leave out the 📅 part when there is no due date. Check first that an open line with the same meaning is not already there. In a brain with projects, put it under the project's heading (`### <Project name>`), or under `### General` when it's about no project; ask when it could be more than one project.
   Only the user's own to-dos go here. When the user mentions something another person owes, offer to note it as a `Waiting on <name>: ...` line in the meeting or project note instead.
3. To close: change `- [ ]` to `- [x]`, add ` ✅ <today>` at the end, and move the line under "## Done". TASKS.md is the only place a task is ticked: daily notes and INDEX.md list open tasks as plain bullets, never as `- [ ]` copies. When the user says they did a task they saw in a daily note, close it here.
4. To list: show the open lines, overdue first, then by due date, then the rest. With projects, group them by heading (General first), or show one project's when the user names it.
5. After any change, run `node scripts/index.mjs` so the Open Tasks section of INDEX.md matches.

## Output contract

- TASKS.md holds one line per task in the format above.
- INDEX.md's Open Tasks section matches TASKS.md.
- No `- [ ]` copy of a task outside TASKS.md.

## Failure modes

- The user's words don't say which task is done and more than one fits: ask which one.
- If `node` will not run on this machine, do the same step by hand: read or edit the files directly, following the note shape in AGENTS.md.

## Tools

- `search_notes` → `node scripts/search.mjs`
- `new_note` → `node scripts/new-note.mjs`
- `rebuild_index` → `node scripts/index.mjs`
- `check_brain` → `node scripts/validate.mjs`
- `start_day` → `node scripts/start-day.mjs`
