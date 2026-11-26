---
name: "send-to-blackops"
description: "Bring a brain folder in this format back into BlackOps Center as a brain, note by note, over the BlackOps MCP server. Use when the user says send this brain to BlackOps, import this brain, or bring it back."
metadata:
  version: "1"
---

# send-to-blackops

## Purpose

Move a brain kept as files back into BlackOps Center, so every agent connected to BlackOps (Claude, Copilot, Grok, Cursor, ChatGPT) reads the same brain. The folder is left as it is; nothing in it is deleted.

## Triggers

- The user says send this brain to BlackOps, import this brain into BlackOps, bring it back, or sync it up.
- Do NOT use when the BlackOps MCP server isn't connected. Tell the user to connect it first and stop.

## Inputs

- **folder**: the brain folder (the one holding `brain.json`). Default: the current folder.
- **brain**: an existing BlackOps brain to add to, by name. Default: make a new one named after `brain.json`'s `name`.

## Procedure

1. Read `brain.json`. Run `node scripts/validate.mjs` and fix any errors first (the tidy-brain skill helps), so nothing goes up broken.
2. Tell the user, in one line, the brain's name, how many notes and open tasks will go up, and whether that's a new brain or an existing one. Wait for their yes.
3. Unless they named an existing brain, call `create_brain` with `name` from brain.json and `description` from `purpose`. Keep the brain id it returns. If a brain with that name exists, ask whether to add to it or use a new name.
4. For every note under `sections/` and `daily/` (Markdown files with frontmatter; skip `.gitkeep`), call `update_brain` with that `brain_id`, `section_title` set to the note's `title`, `note_filename` set to its file name without `.md`, and `markdown_content` set to the whole file, frontmatter included. Go one note at a time.
5. Skip the scaffolding: `AGENTS.md`, `CLAUDE.md`, `README.md`, `INDEX.md`, `TASKS.md`, `brain.json`, `scripts/`, `skills/`, `.claude/`, `.github/`, `.cursor/` and `.vscode/`. BlackOps builds its own map and keeps its own rules.
6. For each line under `## Open` in `TASKS.md`, call `open_brain_task` with the `brain_id`, `addressee` set to `owner`, the task text as `description`, and the 📅 date as `due_date` when there is one.
7. If a call is refused (for example a sanitize hold or a secret warning), stop on that note, tell the user what BlackOps said, and carry on only on their word.
8. Call `get_brain` and tell the user in one line: the brain's name, how many notes and tasks went up, and that it compiles by itself.

## Output contract

- One BlackOps brain holding every note from `sections/` and `daily/`, and every open task from `TASKS.md`.
- The local folder unchanged.
- A one-line report to the user, with anything that didn't go up and why.
