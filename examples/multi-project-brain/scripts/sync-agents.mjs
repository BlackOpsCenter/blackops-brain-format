#!/usr/bin/env node
// Bring the parts of AGENTS.md that come from brain.json up to date: the brain's name, its purpose,
// the sections, the projects, the skill list and the scheduled task's name. The heading of
// .github/copilot-instructions.md follows the name too. Nothing else in either file changes.
// Usage: node scripts/sync-agents.mjs          show what is out of date
//        node scripts/sync-agents.mjs --apply  update it
// node scripts/index.mjs (and every script that rebuilds the index) does the same by itself.
import { syncAgents } from './lib.mjs'

const apply = process.argv.includes('--apply')
const { changed, missing } = syncAgents({ write: apply })
if (missing.length) console.log('Not found in AGENTS.md, so left as it is (update it by hand if it should follow brain.json): ' + missing.join(', ') + '.')
if (!changed.length) console.log('AGENTS.md matches brain.json. Nothing to change.')
else if (apply) console.log('Updated from brain.json: ' + changed.join(', ') + '.')
else console.log('Out of date with brain.json: ' + changed.join(', ') + '. Nothing changed yet: add --apply.')
