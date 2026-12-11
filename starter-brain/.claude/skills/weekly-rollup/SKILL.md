---
name: "weekly-rollup"
description: "Write a weekly rollup of this brain: what was filed or changed in the last 7 days, decisions made, tasks opened and closed, and what is still open. Use when the user asks for the week, a weekly summary, or a status update."
metadata:
  version: "2"
---

# weekly-rollup

## Purpose

A one-page view of the week the user can read, or copy into a status update, without rereading every note.

## Triggers

- The user says weekly rollup, sum up the week, what happened this week, status update.

## Inputs

- **week**: the 7 days ending today unless the user names another week.

## Procedure

1. List the notes whose `updated` date falls in the week, from INDEX.md (in a large brain, its Newest notes table and the section indexes in `index/`) and the notes' frontmatter. Read each one.
2. Read the week's daily notes and TASKS.md.
3. Create the rollup with `node scripts/new-note.mjs` in section daily, title "Week <YYYY>-W<week number>", tags weekly, and a body with:
   - **Highlights**: three to five lines on what moved.
   - **Decisions**: each decision logged or changed this week (notes tagged `decision` whose `decided` date is in the week), with its current answer and a [[link]] to its note. When it replaced an earlier answer, say what it replaced.
   - **Tasks**: opened and closed this week, then what is still open.
   - **Changed notes**: a [[link]] for each.
4. In a brain with projects, split Highlights, Decisions and Tasks by project, General first, then each project that moved this week. Leave out archived projects that didn't change.
5. Write only what the notes say. Give it a one-line summary.

## Output contract

- daily/week-<yyyy>-w<nn>.md, listed in INDEX.md.

## Failure modes

- Nothing changed this week: still write the rollup and say so.
- If `node` will not run on this machine, do the same step by hand: read or edit the files directly, following the note shape in AGENTS.md.

## Tools

- `search_notes` → `node scripts/search.mjs`
- `new_note` → `node scripts/new-note.mjs`
- `rebuild_index` → `node scripts/index.mjs`
- `check_brain` → `node scripts/validate.mjs`
- `start_day` → `node scripts/start-day.mjs`
