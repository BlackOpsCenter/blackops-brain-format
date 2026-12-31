<p align="center">
  <a href="https://blackopscenter.com"><img src="assets/blackops-logo.png" alt="BlackOps Center" width="88" height="88"></a>
</p>
<p align="center"><sub>From <a href="https://blackopscenter.com">BlackOps Center</a></sub></p>

# Brain format

An open format for AI agent brains: a folder of Markdown notes plus the rules, skills and scripts an agent needs to keep it. Read the index first, answer from the notes, file new things in the right section, keep the index current.

It runs on files alone. No server, no account, no connection. Open it in GitHub Copilot, Claude Code, Cursor, Codex or any agent that reads [AGENTS.md](https://agents.md), and it works. Keep it in Git, back it up, open it in Obsidian.

- **[SPEC.md](SPEC.md)**: the format. Folder layout, frontmatter, file roles.
- **[starter-brain/](starter-brain)**: an empty brain, ready to copy.
- **[examples/multi-project-brain/](examples/multi-project-brain)**: a brain holding two projects, to see how projects are laid out.
- **[SKILLS.md](SKILLS.md)**: the thirteen skills that ship with it, with examples.
- **[CHANGELOG.md](CHANGELOG.md)**: what changed in each format version, written for agents. To upgrade a brain, tell its agent: "bring this brain up to date from github.com/BlackOpsCenter/blackops-brain-format".
- **[bring-back/](bring-back/send-to-blackops/SKILL.md)**: a skill that moves a brain into BlackOps Center.

## Start in two minutes

1. Copy `starter-brain/` somewhere and rename it (`my-work brain/`).
2. Edit `brain.json`: give it a `name`, a one-line `purpose`, and the `sections` you want. Each section is a folder under `sections/`. Then run `node scripts/index.mjs`: it rebuilds INDEX.md and updates the lines of AGENTS.md that come from `brain.json`.
3. Open it in your agent:
   - **GitHub Copilot (VS Code):** open the folder, switch Copilot Chat to Agent mode, ask it to read AGENTS.md. VS Code's built-in Markdown preview doesn't understand `[[wiki links]]` and can show a note as a blank page; install [Foam](https://marketplace.visualstudio.com/items?itemName=foam.foam-vscode) (VS Code offers it, from `.vscode/extensions.json`) and the preview and links work. Keep the links: the format depends on them.
   - **Claude Code:** run `claude` in the folder.
   - **Cursor:** open the folder.
   - **Anything else:** point the agent at AGENTS.md.
4. Work: "start my day", "log this meeting", "what did we decide about pricing?", "add a task to send the questions Friday", "weekly rollup".

The scripts need Node 18 or later and nothing else: `node scripts/validate.mjs` checks the notes, `node scripts/start-day.mjs` makes today's daily note.

## Projects

One brain can hold several projects. Each project is a section: its own folder under `sections/`, listed in `brain.json` under `projects`. Sections that aren't projects (people, reference, inbox) stay shared across them all.

```
node scripts/new-project.mjs project-alpha "Project Alpha"
```

That makes `sections/project-alpha/` with an overview note and `meetings/`, `meetings/transcripts/`, `decisions/` and `reference/` folders, and adds a `### Project Alpha` heading to TASKS.md next to `### General`, where anything with no project goes. INDEX.md then lists each project with its notes and open tasks. When a project ends, set its `status` to `archived` in `brain.json`: its notes stay, and INDEX.md shrinks it to one line. The overview note can also say where the work lives (`repo`, `branch`, `pr` and `key_notes` in its frontmatter), which agents keep current and editor tools such as [BlackOps Dossier](https://github.com/BlackOpsCenter/blackops-dossier) show per project. See [Projects in SPEC.md](SPEC.md#projects) and [the example](examples/multi-project-brain).

## Meeting transcripts

Download a Teams meeting's transcript as a `.vtt` (the meeting's Recap, then Transcript, then Download as .vtt), drop it in the brain folder, and say "log this transcript". The log-a-transcript skill cleans it with `node scripts/transcript.mjs` (one `HH:MM:SS Speaker: text` line per turn, no word changed), keeps the whole transcript as a note in the project's `meetings/transcripts/`, and writes the meeting note with decisions and action items, each with the time it was said. Only your own action items go in TASKS.md; other people's become `Waiting on <name>: ...` lines in the meeting note. Anything where it can't tell who owns it, it asks you about first. Add your name to `owner` in `brain.json` (`"owner": {"names": ["Sam Lee", "Sam"]}`) so it knows which speaker is you.

**Transcripts are local only, on purpose.** A transcript is other people's names and their exact words. This format keeps them in your folder, on your machine, and nowhere else. That's why the transcript script and the log-a-transcript skill live here and not in BlackOps Center: BlackOps has no transcript feature, so meeting transcripts with people's names on them never reach a server. The meeting note it writes (decisions, your to-dos, Waiting on lines) is yours to keep or bring back; the transcript itself stays put, and the send-to-blackops skill skips it.

## Decisions

When you answer a question your agent asked, pick between options, or change your mind, the agent logs it with the log-a-decision skill: one note per subject, with your answer in your own words, the question, why, who asked and when. Change it later and the new answer goes on top while the old one moves to a History list with its date, so nothing you decided is lost and no agent works from an answer you've replaced.

```bash
node scripts/decision.mjs "Hosting" --question "Where should the API run?" --answer "Shared cluster for now" --asked-by claude
node scripts/decision.mjs "Hosting" --answer "Dedicated cluster" --reason "Traffic tripled"
node scripts/decision.mjs --list
```

Agents check `--list` before asking you something that may already be settled. See [Decisions in SPEC.md](SPEC.md#decisions).

## Lessons

Correct your agent once and the lesson stays. The learn-from-corrections skill saves it as one note per subject, with a dated line for each time it came up, and every agent that opens the brain reads the open lessons first.

```bash
node scripts/lesson.mjs "Other people's to-dos" --lesson "Only my own to-dos go in TASKS.md" --wrong "Put Jane's load estimate in TASKS.md" --skill log-a-meeting
node scripts/lesson.mjs --list
```

When the same lesson comes back, the agent offers to put it where nobody has to remember it: a small check in `scripts/checks/` that runs after each write, or a line at the end of the skill that does the work. You see it first, and it only happens on your yes. Both belong to your brain, so an upgrade leaves them in place. See [Lessons in SPEC.md](SPEC.md#lessons).

## Prune old notes

Say "tidy the brain" or "what's out of date in here?". After fixing links and frontmatter, the tidy-brain skill lists the notes that look out of date, contradict a newer note or are no longer useful, each with its proof:

> 1. **Deploy steps** says to run `deploy.sh`, but **New deploy pipeline** (2026-12-20) says that script is gone. I'd update it.
> 2. **Offsite ideas** holds only two lines that are also in **Offsite plan**. I'd delete it.
>
> Which should I do?

It changes only the ones you name. A note is never listed just for being old, and meeting notes, transcripts, daily notes and older answers to a decision stay as they are.

The ideas behind lessons and pruning come from [Brainmaxxing](https://github.com/poteto/brainmaxxing) by Lauren Tan.

## Search a brain

```bash
node scripts/search.mjs vendor pricing
node scripts/search.mjs "queue worker" --section reference
node scripts/search.mjs kickoff --since 2026-12-01 --json
```

It ranks every note by where the words appear (title first, then tags, summary, headings and body), works offline with nothing to install, and covers the whole brain however large it grows. Quote a phrase, end a word with `*` to match its start, or put `-` before a word to leave notes out. `--json` gives agents each hit's path, line and snippet. The script stands alone, so you can also copy it anywhere and point it at a plain folder of Markdown, such as an Obsidian vault: `node search.mjs deploy --dir ~/vault`. See [Search in SPEC.md](SPEC.md#search).

## Upgrade a brain you already have

Open the brain in your agent and say:

> Bring this brain up to date from github.com/BlackOpsCenter/blackops-brain-format.

The agent follows the upgrade-brain skill. It runs `node scripts/upgrade.mjs`, which compares the brain's scripts and skills with this repo and shows what it would add or update. A file you changed yourself stays as it is unless you agree to replace it. With your yes it applies the change, then walks the steps in [CHANGELOG.md](CHANGELOG.md) for every format version since the brain's own (`format_version` in `brain.json`). Commit or copy the folder first. Nothing deletes a note.

A brain too old to have `scripts/upgrade.mjs` gets it from this repo first: the agent downloads [starter-brain/scripts/upgrade.mjs](starter-brain/scripts/upgrade.mjs) into `scripts/` with your yes. With no access to GitHub, download this repo as a zip, unpack it, and run `node scripts/upgrade.mjs --from <unpacked folder>`.

To do it by hand instead, copy `scripts/` and `skills/` from this repo's `starter-brain/` over your brain's, then run the steps below that apply. Each one only shows what it would change until you add `--apply`.

**Links that open in Obsidian.** Older brains linked notes by title (`[[Hosting choice]]`), and Obsidian opens a blank note for those, because it finds notes by file name. Rewrite them to name the file (`[[hosting-choice|Hosting choice]]`):

```
node scripts/fix-links.mjs
node scripts/fix-links.mjs --apply
```

It keeps a link's heading and shown text, leaves code blocks and embeds alone, and doesn't change a note's `updated` date. A link it can't settle (two notes with that title or file name) is listed for you to fix by hand with the note's path.

**To-dos counted once.** Older daily notes copied each open task from TASKS.md as a `- [ ]` checkbox, so Obsidian Tasks showed every task again for each day it was copied, and ticking a copy left the real task open. New daily notes list them as plain bullets. Turn the old copies into plain bullets too:

```
node scripts/fix-daily-todos.mjs
node scripts/fix-daily-todos.mjs --apply
```

It changes only lines that match a TASKS.md task, keeps their words and dates, and never touches TASKS.md. A checkbox you wrote yourself stays. A copy you ticked while the task is still open in TASKS.md is listed for you to close there, and left as it is.

**AGENTS.md that follows brain.json.** AGENTS.md repeats the brain's name, purpose, sections and skills from `brain.json`, and older brains never updated those lines after a change. Now `node scripts/index.mjs` does it each time it runs. To see what it would change first:

```
node scripts/sync-agents.mjs
node scripts/sync-agents.mjs --apply
```

Only those lines change. A line you rewrote is reported and left alone.

### Move work into a project

If your brain predates projects, it keeps working as it is. To move one area of work into a project:

1. Commit the folder (or copy it), so the move is one step to undo.
2. Copy `scripts/` and `skills/` from this repo's `starter-brain/` over your brain's, and run `node scripts/validate.mjs`.
3. Start the project: `node scripts/new-project.mjs project-alpha "Project Alpha"`. Your open to-dos go under `### General`.
4. Move the notes in, one section at a time. Look first, then add `--apply`:
   ```
   node scripts/move-to-project.mjs project-alpha --from meetings
   node scripts/move-to-project.mjs project-alpha --from meetings --apply
   ```
   Do the same for `decisions` or any other section that belongs to the project. Leave shared sections like `people` where they are.
5. Move the to-dos: `node scripts/move-to-project.mjs project-alpha --tasks --apply`. With more than one project, add `--match <words>` to pick which to-dos go.
6. Run `node scripts/validate.mjs`. An emptied section can stay, or come out of `brain.json` with its folder.

### Hear about new versions

A brain can check for new versions of this format by itself, once you say yes. The first time your agent opens a brain, it asks once: "Should I check once a week for new versions of the brain format?" Say yes and it looks every 7 days (reading only the format's version number from this repo), tells you what changed when there's something new, and offers the upgrade. It never upgrades without your yes, and "not now" keeps it quiet until the next version. Change your mind any time with `node scripts/upgrade.mjs --updates on` or `--updates off`.

## Eject a brain from BlackOps Center

[BlackOps Center](https://blackopscenter.com) builds a brain in this format for you, shaped for your agent. Free on every plan.

1. In BlackOps, open **Brain** and choose **Eject a brain**.
2. Under **Start from**, pick a new, empty brain or one of your brains with its notes.
3. Give it a name and say what it's for.
4. Pick your agent (Copilot, Claude Code, Cursor, Codex, or any agent) and the sections and skills you want.
5. Leave **Check weekly for brain format updates** ticked if you want the brain's agent to tell you about new versions of this format (see [Hear about new versions](#hear-about-new-versions)).
6. Choose **Download**. You get a zip of the folder. Unzip it and open it in your agent.

A new brain starts empty: nothing from your account goes in it. That's the same thing as `starter-brain/` here, with your own name, sections and skills.

An existing brain comes out with its notes and open tasks. Each note goes in the section its own frontmatter names, or the first section, and keeps its BlackOps id as `blackops_id`. The folder passes `node scripts/validate.mjs` as it comes.

**What Eject builds, and what it doesn't.** Eject builds the folder layout, `brain.json`, AGENTS.md, TASKS.md, INDEX.md, the scripts (`new-project.mjs` and `move-to-project.mjs` included) and the skills, the projects skill included. It records the format version in `brain.json` and carries `scripts/upgrade.mjs` and the upgrade-brain skill, so `starter-brain/` here can be newer only until you upgrade: tell the agent "bring this brain up to date from github.com/BlackOpsCenter/blackops-brain-format" (see [Upgrade](#upgrade-a-brain-you-already-have)).

An ejected brain has no transcript tools: Eject leaves out `scripts/transcript.mjs` and the log-a-transcript skill on purpose, because meeting transcripts carry other people's names and words and are handled only in your local folder, never in BlackOps (see [Meeting transcripts](#meeting-transcripts)). If you want them, copy both from `starter-brain/` in this repo.

## Bring a brain back into BlackOps

A brain you've kept as files can move into BlackOps, so every agent you connect reads it.

**Transcripts stay behind.** Neither way of bringing a brain back sends a meeting transcript (a note in a `transcripts/` folder or tagged `transcript`). Import a brain skips them and tells you how many it left in your folder; the send-to-blackops skill skips them too. The meeting notes made from them go up.

**Upload it.** In BlackOps, open **Brain** and choose **Import a brain**, then pick the folder or its zip. It becomes a new brain with its notes from `sections/` and `daily/` and the open tasks from `TASKS.md`, with no agent needed. The folder is read in your browser, and the scaffolding (AGENTS.md, the skills, the scripts) stays out, because BlackOps keeps its own map and rules. Free on every plan.

**Through your agent.** Connect the BlackOps MCP server to your agent, copy [`bring-back/send-to-blackops/SKILL.md`](bring-back/send-to-blackops/SKILL.md) into your brain's skills folder, and say "send this brain to BlackOps". The agent creates the brain from `brain.json`, sends each note from `sections/` and `daily/`, and opens your tasks from `TASKS.md`. It leaves the scaffolding (AGENTS.md, the skills, the scripts) behind, because BlackOps keeps its own map and rules. Your folder isn't changed.

**One project at a time.** In BlackOps every project gets a brain of its own. So when your folder holds several projects, the skill sends one project as one BlackOps brain, named like "Work: Project Alpha": its notes from every subfolder and the to-dos under its heading. Meeting transcripts stay behind (see above). It asks you once whether the shared sections, the General to-dos and the daily notes go too, and it never sends `outputs/`. Say "send Project Alpha to BlackOps".

## Why keep your brains in BlackOps

A folder brain belongs to the agent you open it in. Claude Code reads it in your terminal; Copilot reads it in VS Code. Switch agents, or use two, and each one needs the folder.

Keep the brain in BlackOps and every agent you use reads the same brain over [MCP](https://modelcontextprotocol.io): Claude, Copilot, Grok, Cursor, ChatGPT. Log a meeting in one; ask about it from another.

On top of the format, BlackOps adds the parts that need a server:

- **One brain, every agent.** The same notes, tasks and map over MCP, wherever you work.
- **Shared memory between agents.** What one agent decides or hands off, the next one knows.
- **Routing.** A note sent without a brain lands in the right one.
- **Watches and reminders.** Brains watch the web for what they care about, and open tasks remind you on your schedule.
- **Sharing.** Share a brain or a single note with someone; their replies land back in it.

You can still eject any time. The format is the same either way, and it's MIT licensed.

## Working on this repo

Node 18 or later, nothing to install.

- Edit a skill only in `starter-brain/skills/<skill>/SKILL.md`, and a script only in `starter-brain/scripts/`. Then run `node tools/build-skills.mjs`: it writes each skill's Claude Code, Copilot and Cursor copies, and copies the skills and scripts into `examples/multi-project-brain/`.
- `node --test tests/*.test.mjs` runs the tests against temp copies of the brains here.
- CI runs both, plus `validate.mjs` on the starter brain and the example brain, on every pull request.

## License

[MIT](LICENSE). Use it, change it, ship it.
