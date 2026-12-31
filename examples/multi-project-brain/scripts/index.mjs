#!/usr/bin/env node
// Rebuild INDEX.md from the notes. Usage: node scripts/index.mjs
// A large brain also gets one index per section in index/ (see INDEX_SPLIT_KB in lib.mjs).
// Afterwards it runs this brain's own checks (scripts/checks/) and prints what they find.
import { listNotes, writeIndex, buildIndexes } from './lib.mjs'
import { printChecks } from './run-checks.mjs'

writeIndex()
const count = listNotes().length
const { split, files } = buildIndexes()
console.log('INDEX.md rebuilt: ' + count + (count === 1 ? ' note' : ' notes') + (split ? ', with ' + (files.size - 1) + ' section indexes in index/.' : '.'))
await printChecks()
