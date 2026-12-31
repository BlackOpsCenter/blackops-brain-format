# Skills

Thirteen skills ship with every brain. Each works offline, from the files alone. Say what you want in plain words; the agent picks the skill.

| Skill | What it does | Try saying |
| --- | --- | --- |
| [file-a-note](starter-brain/skills/file-a-note/SKILL.md) | Files a fact, decision, person or document into the right section with valid frontmatter, then updates the index. | "File this: we're going with the per-seat plan, capped at 40." |
| [answer-from-brain](starter-brain/skills/answer-from-brain/SKILL.md) | Reads INDEX.md, opens the matching notes, answers only from them and names them. | "What did we decide about vendor pricing?" |
| [daily-note](starter-brain/skills/daily-note/SKILL.md) | Starts today's note with your focus, open tasks and what changed; at the end of the day catches what today's Copilot sessions and meetings added that the note missed, files it, and tells you what you did. | "Start my day." / "End of day." / "What did I do today?" |
| [log-a-meeting](starter-brain/skills/log-a-meeting/SKILL.md) | One note per meeting (when, attendees, agenda, notes, decisions, action items), your own action items into TASKS.md and other people's as Waiting on lines, a link from that day's daily note. | "Log this meeting:" plus your notes or a transcript |
| [log-a-decision](starter-brain/skills/log-a-decision/SKILL.md) | Keeps one note per decision: your current answer on top, in your words, and the older answers under History. | "Let's go with the dedicated cluster." |
| [learn-from-corrections](starter-brain/skills/learn-from-corrections/SKILL.md) | Saves the lesson when you correct the agent, and counts each time it comes up. From the second time on, offers to put it in the skill or in a check that a script runs. | "Not like that: other people's to-dos don't go in my list." / "What have you learned here?" |
| [log-a-transcript](starter-brain/skills/log-a-transcript/SKILL.md) | Turns a Teams .vtt or .txt transcript into a meeting note with times on decisions and action items, keeps the whole transcript as its own note, and puts only your to-dos in TASKS.md; unclear ones it asks about. | "Log this transcript:" plus the .vtt |
| [tasks](starter-brain/skills/tasks/SKILL.md) | Adds, closes and lists tasks in TASKS.md. | "Add a task to send the questions Friday." / "What's open?" |
| [weekly-rollup](starter-brain/skills/weekly-rollup/SKILL.md) | What was filed or changed in the last 7 days, decisions, tasks opened and closed, what's still open. | "Weekly rollup." |
| [summarize-section](starter-brain/skills/summarize-section/SKILL.md) | A one-page brief on everything in one section. | "Summarize the decisions section." |
| [tidy-brain](starter-brain/skills/tidy-brain/SKILL.md) | Finds broken frontmatter, misfiled notes, dead links, duplicates and a stale index, and fixes what it can. Then lists the notes that are out of date, contradict a newer one or are no longer useful, with the proof for each, and changes only the ones you say yes to. | "Tidy the brain." / "What's out of date in here?" |
| [projects](starter-brain/skills/projects/SKILL.md) | Starts, lists and archives projects, and moves notes and to-dos into one after showing you the move. | "Start a project called Project Alpha." |
| [upgrade-brain](starter-brain/skills/upgrade-brain/SKILL.md) | Brings the brain's scripts and skills up to date with this repo, shows what would change first, leaves files you changed alone unless you agree, then walks the CHANGELOG.md steps since the brain's version. | "Bring this brain up to date from github.com/BlackOpsCenter/blackops-brain-format." |

## A short example

You paste meeting notes and say "log this meeting". The agent:

1. Creates `sections/meetings/vendor-sync-2026-11-26.md`:

   ```markdown
   ---
   title: Vendor sync 2026-11-26
   section: meetings
   tags: [meeting, vendor]
   created: 2026-11-26
   updated: 2026-11-26
   summary: Agreed per-seat pricing; Sam sends the contract by Friday.
   ---

   **When**
   2026-11-26, 10:00

   **Attendees**
   Sam, Priya, you

   **Decisions**
   Per-seat pricing, capped at 40 seats.

   **Action items**
   Mine:
   - [ ] Send the seat count to Sam 📅 2026-11-27

   Waiting on:
   - Waiting on Sam: the contract, by Friday
   ```

2. Adds your item, `- [ ] Send the seat count to Sam 📅 2026-11-27 ➕ 2026-11-26`, to TASKS.md. Sam's stays in the meeting note: TASKS.md only holds your own to-dos.
3. Adds `- 10:00 [[vendor-sync-2026-11-26|Vendor sync 2026-11-26]]: Agreed per-seat pricing` under Meetings in `daily/daily-note-2026-11-26.md`.
4. Runs `node scripts/index.mjs` so the next question finds it.

## Where each agent finds them

| Agent | Location |
| --- | --- |
| GitHub Copilot (VS Code, Agent mode) | `.github/skills/<skill>/SKILL.md` |
| Claude Code | `.claude/skills/<skill>/SKILL.md` |
| Cursor | `.cursor/rules/<skill>.mdc` |
| Codex, or any agent that reads AGENTS.md | `skills/<skill>/SKILL.md` |

The content is the same in each. To write your own, copy one, keep the headings (Purpose, Triggers, Inputs, Procedure, Output contract), and add it to `brain.json` and the Skills list in `AGENTS.md`.

In this repo, each skill is written once, in `starter-brain/skills/<skill>/SKILL.md`, and `node tools/build-skills.mjs` writes the other copies from it. CI fails when a copy is out of date.

## Skills in a brain with projects

When `brain.json` lists `projects`, every skill first works out which project the request is about, and asks when it could be more than one. A meeting note for Project Alpha goes in `sections/project-alpha/meetings/`, its to-dos go under `### Project Alpha` in TASKS.md, and the daily note gets a part per project. Things about no project go under General. See [Projects in SPEC.md](SPEC.md#projects).
