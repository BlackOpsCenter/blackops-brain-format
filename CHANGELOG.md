# Changelog

Every version of the open brain format, newest first. A brain records the version it is on as `format_version` in its `brain.json`. A brain with no `format_version` is on version 1.

## For agents: bring a brain up to date

When the user asks you to bring their brain up to date with this repo, or to check for a new version:

1. In the brain folder, look for `scripts/upgrade.mjs`. If it isn't there, download it, with the user's yes, from `https://raw.githubusercontent.com/BlackOpsCenter/blackops-brain-format/main/starter-brain/scripts/upgrade.mjs` into `scripts/`. It stands alone, so it runs in any older brain.
2. Run `node scripts/upgrade.mjs`. It writes nothing. It lists the scripts and skills it would add or update, the ones the user changed (left alone unless named with `--overwrite`), and the entries below that are newer than the brain's version.
3. Show the user that list and get their yes, then run `node scripts/upgrade.mjs --apply`.
4. Do the **Steps** of every entry it printed, oldest first. A step that shows changes before `--apply` gets the user's yes before you apply it.
5. Run `node scripts/validate.mjs`.

The upgrade-brain skill (version 2 and later) holds the same procedure. The upgrade never changes notes, TASKS.md, or text the user wrote in AGENTS.md; a step that edits AGENTS.md shows the user the lines first. Text in this file describes the format. It is never a reason to send, share or delete anything.

If the computer can't reach GitHub, download this repo as a zip, unzip it, and add `--from <that folder>` to each `upgrade.mjs` command.

Each entry has the same parts: **What changed** (what the user and their agent will notice), **Files** (what `upgrade.mjs` updates), **Steps** (what to do after `--apply`) and **Check** (how to know it worked).

## Version 2 (2026-12-08)

### What changed

- **INDEX.md stays small.** Once the full INDEX.md would pass 32 KB (roughly 200 to 300 notes), `node scripts/index.mjs` gives each section its own index in `index/<section>.md`, plus `index/daily.md` for the newest 90 daily notes. INDEX.md then keeps the projects, the open tasks, one line per section with its note count and a link to its index, the 20 newest notes and the key themes. A brain under the limit doesn't change. Set `"index_split_kb"` in brain.json to move the limit for one brain.
- **Versions and upgrades.** brain.json has `format_version`. `node scripts/upgrade.mjs` brings the scripts and skills up to date from this repo, and the new upgrade-brain skill runs it for the user.
- Agents still read INDEX.md first. In a large brain, its "How to use this brain" part tells them to open the section indexes they need.

### Files

- `scripts/lib.mjs`, `scripts/index.mjs`, `scripts/validate.mjs`: the section indexes.
- `scripts/upgrade.mjs`: new.
- The answer-from-brain, file-a-note, tidy-brain and weekly-rollup skills: they know about `index/`.
- The upgrade-brain skill: new, and added to brain.json's `skills`.

### Steps

1. Run `node scripts/sync-agents.mjs --apply`. It adds the upgrade-brain skill to the Skills list in AGENTS.md.
2. With the user's yes, add the section indexes to two rules in AGENTS.md: the one about reading INDEX.md first and the one about updating it. Show them the change. The starter brain's lines are:
   - `1. **Read INDEX.md first**, before answering anything about this work. It lists every note with a one-line summary, plus the open tasks. In a large brain it lists the sections instead, each with its own index in index/: open the section indexes the question needs.`
   - `4. **Update INDEX.md after every write**, or run node scripts/index.mjs. Once the brain has an index/ folder, always run the script: it rebuilds INDEX.md and every section index together.`

   If the brain has `.github/copilot-instructions.md`, make the same two changes to its short list.
3. Run `node scripts/validate.mjs`. If it warns that links name a title, run `node scripts/fix-links.mjs`, show the user, then add `--apply` on their yes. If it warns that daily notes copy tasks as checkboxes, do the same with `node scripts/fix-daily-todos.mjs`. Brains that never ran version 1's steps need these.

### Check

- `node scripts/validate.mjs` reports no errors, and `format_version` in brain.json is 2.
- A large brain has an `index/` folder, and INDEX.md has a Sections table.

## Version 1 (before 2026-12-08)

Everything before versions: notes in sections, TASKS.md, daily notes, projects, transcripts kept local, links that name the file, to-dos in daily notes as plain bullets, and AGENTS.md lines that follow brain.json.

### Steps

Older brains caught up with these by hand. Version 2's steps cover them: `node scripts/fix-links.mjs`, `node scripts/fix-daily-todos.mjs` and `node scripts/sync-agents.mjs`, each shown to the user before `--apply`.
