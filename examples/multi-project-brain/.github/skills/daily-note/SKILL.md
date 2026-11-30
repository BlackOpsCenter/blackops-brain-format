---
name: "daily-note"
description: "Start or close today's daily note in daily/: focus, open tasks, what changed in the brain, and a log; at the end of the day file what the log holds. Use when the user says start my day, today's note, daily note, or end of day."
metadata:
  version: "1"
---

# daily-note

## Purpose

One page per day that shows what needs attention and catches what happened, so nothing said in passing is lost.

## Triggers

- The user says start my day, daily note, today's note, what's on today.
- The user says end of day, wrap up today, file today's log.

## Inputs

- **date**: today unless the user names another day (YYYY-MM-DD).

## Procedure

### Start the day

1. Run `node scripts/start-day.mjs`. It creates daily/daily-note-<date>.md with the open tasks (overdue first) and the notes changed since the last daily note, and never overwrites one that is there. In a brain with projects, Focus and Agenda come first, then a part for General and one for each active project, each with its own Meetings, To-dos, New in this brain and Log. Then open the note.
2. Under **Focus**, write two or three lines on what matters today, from the to-dos, the new notes and anything the user said. With projects, name the project each line is about.
3. If the user pasted their meetings for the day, put them under **Agenda**, one line each: time, meeting. Offer to start a meeting note for any of them with the log-a-meeting skill, which files it under the right project.
4. Set the note's summary to one line on the day.
5. To have the note made every morning by itself, see "Start the day" in AGENTS.md. Set that up only when the user asks.

### End the day

1. Read the Log section.
2. File each item worth keeping with the file-a-note skill, and each to-do with the tasks skill. With projects, an item in a project's Log belongs to that project, and one in General's Log to no project unless it says otherwise. Leave a [[link]] in the log line to where it went.
3. Set the note's summary to one line on the day, set `updated`, then run `node scripts/index.mjs`.

## Output contract

- daily/daily-note-<date>.md with frontmatter section daily and the headings Focus, Agenda, Meetings, To-dos, New in this brain, Log. With projects: Focus and Agenda, then `## General` and `## <Project name>` for each active project, each holding `### Meetings`, `### To-dos`, `### New in this brain` and `### Log`.
- At end of day, the log's items filed and linked.

## Failure modes

- No tasks and no new notes: still create the note, with "None" under those headings.
- If `node` will not run on this machine, do the same step by hand: read or edit the files directly, following the note shape in AGENTS.md. Create daily/daily-note-<date>.md yourself with the headings above.

## Tools

- `search_notes` → `node scripts/search.mjs`
- `new_note` → `node scripts/new-note.mjs`
- `rebuild_index` → `node scripts/index.mjs`
- `check_brain` → `node scripts/validate.mjs`
- `start_day` → `node scripts/start-day.mjs`
