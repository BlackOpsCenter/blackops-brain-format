---
name: "projects"
description: "Start, list, archive and reorganize the projects in this brain, each a section of its own with its notes and its heading in TASKS.md. Use when the user says start a project, new project, what projects are there, archive or close a project, or move these notes into a project."
metadata:
  version: "1"
---

# projects

## Purpose

Keep several areas of work in one brain without mixing them up: each project has its own folder, its own to-dos and its own part of the daily note, while people and reference stay shared.

## Triggers

- The user says start a project, new project, set up a project for.
- The user asks what projects there are, or how one is going.
- The user says archive, close or finish a project, or bring one back.
- The user says move these notes, this section or these to-dos into a project.
- The user says where a project's work is (a repo, a branch, a pull request), or work moves to a new branch or a pull request opens or merges.
- Do NOT use to file one note in a project (use file-a-note) or to add one to-do (use tasks).

## Inputs

- **project**: its name as the user says it ("Project Alpha"). Its section is the name in lowercase with hyphens (`project-alpha`), unless the user picks another.
- **what to move** (for a move): a section, some notes, or to-dos.

## Procedure

### Start a project

1. Read brain.json. Check the name isn't a project already and isn't General.
2. Run `node scripts/new-project.mjs <section> "<Project name>"`, adding `--repo`, `--branch` or `--pr` when the user named one. It adds the section and the project to brain.json, makes `sections/<section>/` with an overview note and the `meetings/`, `meetings/transcripts/`, `decisions/` and `reference/` folders, makes `outputs/<section>/`, adds the `### <Project name>` heading to TASKS.md next to `### General`, and rebuilds INDEX.md.
3. Ask the user for a line or two on what the project is for and put it in the overview note. Set its `updated` and summary.
4. Tell the user in one line that it's set up and where its notes go.

### List projects

1. Read the Projects table in INDEX.md and say each project's name, status, number of notes and open to-dos.
2. For "how is it going", open the project's overview note, its newest notes and its to-dos, and answer from them.

### Archive or bring back a project

1. Confirm which project with the user.
2. Set its `status` to `archived` (or back to `active`) in brain.json. Its notes and to-dos stay where they are. Never delete a project's notes.
3. Mention any open to-dos under its heading, and ask whether to close them, move them to General, or leave them.
4. Run `node scripts/index.mjs`. An archived project shows as one line in INDEX.md and leaves the daily note unless it still has open to-dos.

### Keep where work lives current

1. A project's overview note can carry `repo`, `branch`, `pr` and `key_notes` in its frontmatter (see Where work lives in SPEC.md). Each takes one value or a list; `key_notes` are quoted `[[links]]` that name the file, like `"[[hosting-choice|Hosting choice]]"`.
2. When the user names a repo, branch or pull request for a project, or you open a pull request or switch branches for it, set the field on the overview note and its `updated` date. Change nothing else in the note.
3. When a pull request merges or closes, take it out of `pr`, and clear `branch` if that work is done.
4. Add a note to `key_notes` only when the user calls it one to start from.

### Move notes or to-dos into a project

1. Never move anything without the user's yes. Moving is a step they should see first.
2. Run the move without `--apply` first and show the user what it would do:
   - a section: `node scripts/move-to-project.mjs <project> --from <section>` (add `--into <subfolder>` to choose where in the project they go)
   - to-dos from General: `node scripts/move-to-project.mjs <project> --tasks --match <words>`
3. On the user's yes, run the same command with `--apply`. It refuses if a note would land on a file that already exists; then rename one of the two with the user.
4. To move single notes, move the file into the project's folder and change only its `section:` line to the project's section, then run `node scripts/index.mjs`.
5. Run `node scripts/validate.mjs` and tell the user in one line what moved.

## Output contract

- brain.json lists every project under `projects` with `section`, `name` and `status`.
- Each project has its folder under `sections/` and its heading in TASKS.md.
- INDEX.md is rebuilt after every change.

## Failure modes

- The name would clash with a section that's in use for something else: ask for another name.
- The brain already has 30 sections: say so and offer to archive a project or merge two sections.
- If `node` will not run on this machine, do the same step by hand: edit brain.json, make the folders, add the TASKS.md heading and update INDEX.md yourself.

## Tools

- `search_notes` → `node scripts/search.mjs`
- `new_note` → `node scripts/new-note.mjs`
- `new_project` → `node scripts/new-project.mjs`
- `move_to_project` → `node scripts/move-to-project.mjs`
- `rebuild_index` → `node scripts/index.mjs`
- `check_brain` → `node scripts/validate.mjs`
