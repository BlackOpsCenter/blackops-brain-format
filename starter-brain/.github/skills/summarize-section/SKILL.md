---
name: "summarize-section"
description: "Write or refresh a one-page summary of one section of this brain, saved as that section's summary note. Use when the user asks to summarize a section, catch up on a topic, or get a brief on everything filed there."
metadata:
  version: "1"
---

# summarize-section

## Purpose

Turn a section that has grown long into one page someone can read first, with links to the notes behind it.

## Triggers

- The user says summarize <section>, brief me on <section>, what do we have on <topic>.

## Inputs

- **section**: one of brain.json's sections.

## Procedure

1. Read every note in sections/<section>/ except the summary itself, sections/<section>/<section>-summary.md. A project is a section: "summarize Project Alpha" means its section, subfolders included. Read meeting notes rather than the raw transcripts in `transcripts/` folders.
2. If sections/<section>/<section>-summary.md exists, rewrite its body. Otherwise create it with `node scripts/new-note.mjs` in that section, title "<section> summary" (for example "decisions summary", which becomes decisions-summary.md), tags summary.
3. The body has: **Overview** (a short paragraph), **Key points** (bullets, each with a [[link]] to its note), **Open questions**.
4. Write only what the notes say. Set `updated` to today and the summary line, then run `node scripts/index.mjs`.

## Output contract

- sections/<section>/<section>-summary.md, listed in INDEX.md.

## Failure modes

- The section is empty: say so and write nothing.
- If `node` will not run on this machine, do the same step by hand: read or edit the files directly, following the note shape in AGENTS.md.

## Tools

- `search_notes` → `node scripts/search.mjs`
- `new_note` → `node scripts/new-note.mjs`
- `rebuild_index` → `node scripts/index.mjs`
- `check_brain` → `node scripts/validate.mjs`
- `start_day` → `node scripts/start-day.mjs`
