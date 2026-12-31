---
name: "log-a-decision"
description: "Log a decision the user makes, in their own words, in one note per subject: the current answer on top and the older answers under History. Use when the user answers a clarifying question you asked, picks between options, or changes an earlier decision, and it changes what gets built or done or is likely to come up again."
metadata:
  version: "2"
---

# log-a-decision

## Purpose

Keep a record of what the user decided, so no agent asks the same question twice or works from an answer the user has since changed. Each subject has one note. Its top says the current answer, the question it answered, why, who asked and when. Older answers move to a History list, so the note shows how the decision changed without ever losing the old one.

## Triggers

- You asked the user a clarifying question and they answered it, and the answer changes what gets built or done.
- The user picked between options you offered.
- The user changes or reverses something they decided before.
- Another skill (log-a-meeting, daily-note) finds a decision to file.
- Do NOT log small choices that only matter for the task in hand (a file name, the wording of one sentence) or anything you decided yourself. Do NOT log a correction of how you did the work ("don't put other people's to-dos in my list"): that's a lesson, for learn-from-corrections, and one thing is never filed as both. Do NOT log a question the user has not answered yet: ask it in the chat.

## Inputs

- **topic**: a few words that name the subject, not the answer: "Hosting", "API style", "Pricing tiers". Use the same topic every time the subject comes up.
- **answer**: the user's answer, in their own words. Quote them; do not improve the wording.
- **question**: the question they were answering, when there was one.
- **why**: the reason, only when the user gave one.
- **asked_by**: who asked: your agent name, or the person who asked.

## Procedure

1. Look for a decision on this subject first: `node scripts/decision.mjs --list` (add `--section <project>` in a brain with projects), or `node scripts/search.mjs <words> --tag decision`. Reuse its topic exactly.
2. In a brain with projects, work out which project the decision belongs to, as AGENTS.md says under Projects, and ask when it could be more than one. A decision used across projects goes in the shared decisions section.
3. Run `node scripts/decision.mjs "<topic>" --answer "<their words>" --question "<the question>" --why "<their reason>" --asked-by "<agent>"`, with `--section <project>` for a project's decision. It updates the subject's note when there is one and makes it when there isn't, then rebuilds INDEX.md.
4. When the answer replaces an earlier one, add `--reason "<why it changed>"` when the user said why. The script moves the old answer to History with its date; never delete or rewrite an old answer by hand.
5. Tell the user in one line what you logged: the topic and the answer. When it replaced an earlier answer, say what it replaced.

## Output contract

- One decision note per subject, tagged `decision`, with `topic`, `decided` and (when known) `asked_by` in its frontmatter and the current answer as its summary.
- The old answer, when there was one, is the newest line under History.
- A one-line reply naming the topic and the answer.

## Failure modes

- The script finds more than one note for the topic: show the user both and ask which one holds; merge them with tidy-brain on their yes.
- The user's answer is unclear or answers only part of the question: ask in the chat before you log anything.
- The answer holds a password, token or key: do not save it. Tell the user and save the rest.
- If `node` will not run on this machine, do the same step by hand: edit the note directly, following the decision note shape in AGENTS.md.

## Tools

- `log_decision` → `node scripts/decision.mjs`
- `search_notes` → `node scripts/search.mjs`
- `rebuild_index` → `node scripts/index.mjs`
- `check_brain` → `node scripts/validate.mjs`
