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

## Version 6 (2026-12-31)

### What changed

- **Corrections that stick.** When you correct how your agent did something, or it finds its own mistake, the new learn-from-corrections skill saves the lesson: one note per subject, with a dated line for each time it came up. Agents read the open lessons once per session.
- **Repeat mistakes get a lasting fix.** The second time a lesson comes up, the agent offers to put it where nobody has to remember it: a small check that runs after each write, or a line in the skill that does the work. It shows you the line or the check first.
- **Your brain's own checks.** `scripts/checks/<name>.mjs` holds checks that belong to this brain alone. An upgrade never touches them. The lines a brain adds to a skill, under "Lessons from this brain", also stay when that skill is updated.
- **Notes that no longer hold.** tidy-brain now also looks for notes that are out of date, contradict a newer note or are no longer useful. It gives you a numbered list with the proof for each, and changes, merges or deletes only the ones you say yes to. Age alone is never a reason, and meeting notes, transcripts, daily notes and older answers to a decision are left alone. A note you choose to keep gets a `kept` date, so it isn't raised every week.
- A choice you make about the work is still a decision, in log-a-decision. The same thing is never filed as both.

Learning from corrections and pruning are inspired by [Brainmaxxing](https://github.com/poteto/brainmaxxing) by Lauren Tan (MIT), written here in this format's own way.

### Files

- `scripts/lesson.mjs`: new. Saves a lesson or adds to it, lists the open ones, and moves one into a skill (`--to-skill`) or records the check that catches it (`--to-check`).
- `scripts/run-checks.mjs`: new. Runs the brain's own checks in `scripts/checks/`. `index.mjs`, `new-note.mjs` and `validate.mjs` call it and print what it finds.
- `scripts/validate.mjs`: also warns when a lesson has two notes or is also filed as a decision, and `kept` must be a date.
- `scripts/upgrade.mjs`: keeps a skill's "Lessons from this brain" lines when it updates the skill.
- The learn-from-corrections skill: new.
- The tidy-brain skill: the review of old notes. The log-a-decision, file-a-note, daily-note and upgrade-brain skills: they send corrections to the new skill, and upgrade-brain can take a new version of a skill and put your own lines back.

### Steps

1. Check that the skill list in AGENTS.md includes learn-from-corrections. The upgrade adds it when it rebuilds the index; if it's missing, run `node scripts/sync-agents.mjs --apply`.
2. With the user's yes, add these from the starter brain's AGENTS.md (https://github.com/BlackOpsCenter/blackops-brain-format/blob/main/starter-brain/AGENTS.md, or `starter-brain/AGENTS.md` in the downloaded copy) to this brain's AGENTS.md: rule 10, the lesson note shape and the line about `kept` (after the decision example under Notes), and the `lesson.mjs` and `validate.mjs` lines under Scripts. Show them the lines first. Number the rule after their last one if they added rules of their own. If the brain has `.github/copilot-instructions.md`, add the starter brain's rule 10 to its short list too.
3. Run `node scripts/validate.mjs`.
4. Offer the user a first review of old notes with the tidy-brain skill. It only shows a list.

### Check

- `format_version` in brain.json is 6.
- `node scripts/lesson.mjs --list` says there are no lessons to remember (or lists them).

## Version 5 (2026-12-11)

### What changed

- **Decisions you can trust.** When you answer a question your agent asked, pick between options or change your mind, the agent logs it with the new log-a-decision skill: one note per subject, with your answer in your own words, the question, why, who asked and when. A new answer goes on top and the old one moves to a History list with its date; nothing is deleted.
- **Ask once.** Agents check `node scripts/decision.mjs --list` before asking something that may already be decided, and answer-from-brain gives the current answer, never one from History.
- **Conflicts show up.** `node scripts/validate.mjs` warns when two decision notes in one section share a topic, and tidy-brain merges them on your yes.
- Decision notes made before this version keep working: the title is the topic and the summary the answer. The first update keeps their text under Earlier notes.

### Files

- `scripts/decision.mjs`: new. Logs a decision in its subject's note, or lists the current answers with `--list`.
- `scripts/validate.mjs`: the duplicate-decision warning, and `decided` must be a date.
- The log-a-decision skill: new.
- The answer-from-brain, tidy-brain, weekly-rollup, daily-note, log-a-meeting and file-a-note skills: decisions go through log-a-decision, and answers and rollups use the current answer.

### Steps

1. Run `node scripts/sync-agents.mjs --apply` so the skill list in AGENTS.md includes log-a-decision.
2. With the user's yes, add rule 9 and the decision note shape (the paragraph and example under Notes) and the `decision.mjs` line under Scripts from the starter brain's AGENTS.md (https://github.com/BlackOpsCenter/blackops-brain-format/blob/main/starter-brain/AGENTS.md) to this brain's AGENTS.md. Show them the lines first. Number the rule after their last one if they added rules of their own.
3. Run `node scripts/validate.mjs`. If it warns that a decision has more than one note, offer to merge them with the tidy-brain skill.

### Check

- `format_version` in brain.json is 5.
- `node scripts/decision.mjs --list` prints this brain's decisions (or says there are none).

## Version 4 (2026-12-10)

### What changed

- **A real search.** `node scripts/search.mjs` now ranks notes the way a search engine does: a word in the title counts most, then tags, summary, headings and body, and notes that hold every word come first. It reads every note, so it finds things in a large brain whose INDEX.md is split into section indexes. The section indexes stay for browsing.
- **Search words.** `"exact phrase"`, `word*` for the start of a word, and `-word` to leave notes out. "Meetings" finds "meeting".
- **Filters and agent output.** `--section`, `--tag`, `--since YYYY-MM-DD`, `--no-daily` and `--limit` join `--project`. `--json` gives each hit's path, title, line number and snippet.
- **Runs anywhere.** The script imports nothing, so it also works copied on its own, on any folder of Markdown: `node search.mjs deploy --dir ~/vault`.
- The old `node scripts/search.mjs <words> [--project <project>]` still works the same way.

### Files

- `scripts/search.mjs`: rewritten, stands alone.
- `scripts/upgrade.mjs`: runs in a brain reached through a symlinked folder (it printed nothing there before).
- The answer-from-brain skill: phrases, `--json`, and search before section indexes.
- The upgrade-brain skill: runs a search after an upgrade to check the scripts.

### Steps

1. With the user's yes, replace the `search.mjs` line under Scripts in AGENTS.md with the starter brain's line (https://github.com/BlackOpsCenter/blackops-brain-format/blob/main/starter-brain/AGENTS.md). Show them the line first.
2. Run `node scripts/search.mjs` with a word from a recent note and check that the note comes back.
3. Run `node scripts/validate.mjs`.

### Check

- `format_version` in brain.json is 4.
- `node scripts/search.mjs --help` lists `--json` and `--since`.

## Version 3 (2026-12-10)

### What changed

- **Weekly update checks, on your yes.** The brain asks once whether to check every week for new versions of this format. With your yes, the agent runs `node scripts/upgrade.mjs --check` once per session; every 7 days it reads only the format's version number from GitHub, and when a new version is out it tells you what changed and offers the upgrade. Nothing upgrades without your yes, and "not now" keeps that version quiet. Your choice lives in `brain.json` under `updates`.
- **A heads-up in the daily note.** On a check day, `node scripts/start-day.mjs` puts one line at the top of the daily note when a new version is out.
- BlackOps Eject asks at download, with a checkbox, and now builds brains on the current format version, with `scripts/upgrade.mjs` and the upgrade-brain skill.

### Files

- `scripts/upgrade.mjs`: `--check`, `--updates on|off`, `--every <days>`, `--skip`, and `BRAIN_FORMAT_FROM` for a downloaded copy of the repo.
- `scripts/start-day.mjs`: the daily-note line.
- `scripts/validate.mjs`: checks the shape of `updates` in brain.json.
- The upgrade-brain skill: turning checks on and off, skipping a version, and asking about checks after an upgrade.

### Steps

1. With the user's yes, add the **Format updates** part to AGENTS.md, after Rules and before Notes. Show them the lines first. Copy it from `starter-brain/AGENTS.md` in this repo (https://github.com/BlackOpsCenter/blackops-brain-format/blob/main/starter-brain/AGENTS.md). Also add its line about `--check` under Scripts. If the brain has `.github/copilot-instructions.md`, add the starter brain's rule 8 to its short list.
2. If `brain.json` has no `updates`, ask the user once: "Should I check once a week for new versions of the brain format? I only look, and nothing changes without your yes." Run `node scripts/upgrade.mjs --updates on` or `--updates off` with their answer.
3. Run `node scripts/validate.mjs`.

### Check

- `format_version` in brain.json is 3, and brain.json has `updates` with `check` set to true or false.
- With checks on, `node scripts/upgrade.mjs --check --now` says the brain is on the newest version.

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
