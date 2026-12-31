---
name: "file-a-note"
description: "File something new into this brain: pick the right section, write a note with valid frontmatter, and update INDEX.md. Use whenever the user shares a fact, decision, meeting, person or document worth keeping, or says file this, save this, note that."
metadata:
  version: "3"
---

# file-a-note

## Purpose

Keep everything the user learns in one place an agent can find again. Every note goes in a section folder with the same frontmatter, and INDEX.md lists it, so the next question can be answered from it.

## Triggers

- The user says file this, save this, remember this, note that, add this to the brain.
- The user pastes meeting notes, an email, a decision or a document and wants it kept.
- Another skill (daily note, weekly rollup) has something to file.
- Do NOT use to answer a question (use answer-from-brain), for a to-do (use tasks) for a decision the user made (use log-a-decision, which keeps one note per subject with its history), or for a correction of how you work (use learn-from-corrections).

## Inputs

- **content**: what to keep, in the user's words or pasted text.
- **section**: optional. When the user does not say, pick it from brain.json's sections.

## Procedure

1. Read brain.json for the sections and INDEX.md for what is already filed (in a large brain, the section's own index in `index/`).
2. Look for a note that already covers this with `node scripts/search.mjs` and the main words. If one does, add to it instead of making a second note: append a dated paragraph and set `updated` to today.
3. Otherwise pick the one section that fits best. When none fits, use the first section (usually inbox).
   In a brain with projects (`projects` in brain.json), first work out which project it belongs to, as AGENTS.md says under Projects, and ask when it could be more than one. A project's note goes in the project's section, in the subfolder that fits (`--folder decisions`, `--folder reference`, or none). Something used across projects goes in a shared section.
4. Create the note with `node scripts/new-note.mjs`, giving the section (and `--folder` for a subfolder), a short specific title, a one-line --summary, 1 to 5 lowercase --tags and the --body. It writes the frontmatter and updates INDEX.md for you.
5. Keep the user's facts as they gave them: names, numbers, dates and quotes exactly. Link related notes with `[[file-name|Note title]]`: the note's file name without `.md`, then its title. Obsidian finds a note by its file name, so a link to the title alone opens a blank note there. When two notes share a file name, use the path instead: `[[sections/project-alpha/meetings/weekly-sync|Weekly sync]]`.
6. If you edited a note by hand, run `node scripts/index.mjs` (or update INDEX.md yourself; once the brain has an `index/` folder, always run the script).
7. Tell the user in one line where it went: the section (or project) and the title.

## Output contract

- One new or updated Markdown file under sections/<section>/ with frontmatter title, section, tags, created, updated, summary.
- INDEX.md lists it.
- A one-line reply naming the section and title.

## Failure modes

- No section fits: file in the first section and say so.
- The content holds a password, token or key: do not save it. Tell the user and save the rest.
- If `node` will not run on this machine, do the same step by hand: read or edit the files directly, following the note shape in AGENTS.md.

## Tools

- `search_notes` → `node scripts/search.mjs`
- `new_note` → `node scripts/new-note.mjs`
- `rebuild_index` → `node scripts/index.mjs`
- `check_brain` → `node scripts/validate.mjs`
- `start_day` → `node scripts/start-day.mjs`
