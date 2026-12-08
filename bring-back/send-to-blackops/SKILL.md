---
name: "send-to-blackops"
description: "Bring a brain folder in this format back into BlackOps Center over the BlackOps MCP server: the whole brain as one BlackOps brain, or, in a brain with projects, one project as one BlackOps brain. Use when the user says send this brain (or this project) to BlackOps, import it, or bring it back."
metadata:
  version: "3"
---

# send-to-blackops

## Purpose

Move a brain kept as files back into BlackOps Center, so every agent connected to BlackOps (Claude, Copilot, Grok, Cursor, ChatGPT) reads the same brain. In BlackOps every project gets a brain of its own, so a local brain that holds several projects goes up one project at a time. The folder is left as it is; nothing in it is deleted.

## Triggers

- The user says send this brain to BlackOps, import this brain into BlackOps, bring it back, or sync it up.
- The user says send Project Alpha to BlackOps, or bring this project back.
- Do NOT use when the BlackOps MCP server isn't connected. Tell the user to connect it first and stop.

## Inputs

- **folder**: the brain folder (the one holding `brain.json`). Default: the current folder.
- **project**: in a brain with `projects` in brain.json, the one project to send. Ask which when the user didn't say.
- **brain**: an existing BlackOps brain to add to, by name. Default: make a new one.

## Procedure

1. Read `brain.json`. Run `node scripts/validate.mjs` and fix any errors first (the tidy-brain skill helps), so nothing goes up broken.
2. Work out what goes up.
   - **No `projects` in brain.json:** the whole brain. Notes: every Markdown note under `sections/` and `daily/`. Tasks: every line under `## Open` in TASKS.md. Name: brain.json's `name`.
   - **A brain with projects:** one project. Ask which, when the user didn't say, listing the active ones. Notes: every note under `sections/<project section>/` and its subfolders, except transcripts (below). Tasks: the lines under the project's heading in TASKS.md. Name: `<brain name>: <project name>` (for example "Work: Project Alpha").
     Then ask the user once, in one message, about the three things that belong to no one project, and wait for the answers:
     - **Shared sections** (people, reference, inbox and the like): send none, all, or only the notes this project's notes link to with [[links]]. Suggest the last.
     - **General to-dos**: leave them out, or send them too. Suggest leaving them out.
     - **Daily notes**: none, or for each daily note only its Focus and Agenda plus this project's part (`## <Project name>`), sent as one note per day. Suggest none.
   - Never send `outputs/`. It holds files made for the user, not notes.
   - Never send meeting transcripts: no note in a `transcripts/` folder and no note tagged `transcript`, whole brain or one project. A transcript is other people's names and their words, word for word, and it stays in this folder on purpose. The meeting note made from it (decisions, action items, Waiting on lines) can go up; its [[link]] to the transcript just won't resolve in BlackOps. When the user asks to send a transcript anyway, say it stays local by design and don't send it.
3. Tell the user, in one line, the BlackOps brain's name, how many notes and open tasks will go up, how many transcripts stay behind, and whether that's a new brain or an existing one. Wait for their yes.
4. Unless they named an existing brain, call `create_brain` with that name and a `description`: brain.json's `purpose`, or for a project the first line of the project's overview note. Keep the brain id it returns. If a brain with that name exists, ask whether to add to it or use a new name.
5. For every note going up, call `update_brain` with that `brain_id`, `section_title` set to the note's `title`, `note_filename` set to its file name without `.md`, and `markdown_content` set to the whole file, frontmatter included. Go one note at a time.
   BlackOps brains have no subfolders, so the notes go up flat. When two notes going up share a file name, give the second a `note_filename` that starts with its subfolder (`meetings-weekly-sync-2026-11-20`). BlackOps resolves a [[link]] by file name or title, so `[[file-name|Title]]` links keep working. A link that names a path, or a file name you just changed, won't resolve there: in the copy you send, write it as `[[Title]]`. Change nothing in the local notes.
6. Skip the scaffolding: `AGENTS.md`, `CLAUDE.md`, `README.md`, `INDEX.md`, `index/`, `TASKS.md`, `brain.json`, `scripts/`, `skills/`, `outputs/`, every `transcripts/` folder, `.claude/`, `.github/`, `.cursor/` and `.vscode/`. BlackOps builds its own map and keeps its own rules.
7. For each task going up, call `open_brain_task` with the `brain_id`, `addressee` set to `owner`, the task text as `description`, and the 📅 date as `due_date` when there is one. Leave the `### ...` headings themselves out.
8. If a call is refused (for example a sanitize hold or a secret warning), stop on that note, tell the user what BlackOps said, and carry on only on their word.
9. Call `get_brain` and tell the user in one line: the brain's name, how many notes and tasks went up, and that it compiles by itself. With projects, offer to send the next project.

## Output contract

- One BlackOps brain holding the notes and open tasks that were agreed: the whole brain, or one project with what the user chose of the shared parts.
- No meeting transcript in BlackOps.
- The local folder unchanged.
- A one-line report to the user, with anything that didn't go up and why.

## Failure modes

- The user asks to send every project at once: send them one after another, each its own BlackOps brain, asking the shared-parts questions once for all of them.
- An archived project: send it only when the user names it.
- A note or task holds a password, token or key: stop on it and tell the user; don't send it.
