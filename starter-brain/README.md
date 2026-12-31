# Starter brain

A brain you run on your own machine. It is a folder of Markdown notes plus the rules and skills an AI agent needs to keep it: read the index first, answer from the notes, file new things in the right section, keep the index current.

It needs no account, server or connection, and it started empty: nothing from anywhere else is in it.

## Open it

- **GitHub Copilot (VS Code):** open this folder in VS Code, switch Copilot Chat to Agent mode, and ask it to read AGENTS.md. Copilot reads `.github/copilot-instructions.md` and the skills in `.github/skills` by itself. VS Code's built-in Markdown preview doesn't understand `[[wiki links]]` and can show a note as a blank page; install [Foam](https://marketplace.visualstudio.com/items?itemName=foam.foam-vscode) (VS Code offers it, from `.vscode/extensions.json`) and the preview and links work. Keep the links: the format depends on them.
- **Claude Code:** run `claude` in this folder. It reads CLAUDE.md and the skills in `.claude/skills`.
- **Cursor:** open this folder. The skills are rules in `.cursor/rules`.
- **Anything else:** point the agent at AGENTS.md.

Then just work: "start my day", "log this meeting", "what did we decide about pricing?", "add a task to send the questions Friday", "weekly rollup".

To have today's daily note waiting every morning, schedule `node scripts/start-day.mjs`: AGENTS.md has the line for Mac, Linux and Windows. Where your machine doesn't allow scheduled jobs, say "start my day". To get your meetings in, paste your day's agenda; a calendar connection (an MCP server) only works where your employer allows it.

## What's here

- `AGENTS.md`: the rules every agent follows.
- `INDEX.md`: the map of every note. The agent keeps it current. Once the brain is large, each section gets its own index in `index/` and INDEX.md keeps the map.
- `TASKS.md`: open tasks.
- `sections/`: your notes, one folder per section. `daily/`: daily notes and weekly rollups.
- `scripts/`: optional Node helpers (search, new note, log a decision, save a lesson, start a project, move notes into a project, clean a meeting transcript, start the day, rebuild the index, check the notes). Node 18 or later, nothing to install.
- `brain.json`: the brain's name, purpose and sections. To add a section, add it here, create its folder under `sections/`, and run `node scripts/index.mjs`, which updates INDEX.md and the lines of AGENTS.md that list the sections.

## Keep it up to date

To get the newest scripts and skills from the open brain format, say "bring the brain up to date" (the upgrade-brain skill), or run `node scripts/upgrade.mjs`. It shows what it would change first and never touches your notes.

## Not included

Things that need a server stay out: automatic routing between brains, BlackOps's scheduled runs and reminders, sharing, sync, and shared agent memory. Everything here is plain files you can keep in Git, back up, or open in Obsidian.

Made with BlackOps Center.
