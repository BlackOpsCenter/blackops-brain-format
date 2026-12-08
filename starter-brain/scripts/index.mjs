#!/usr/bin/env node
// Rebuild INDEX.md from the notes. Usage: node scripts/index.mjs
// A large brain also gets one index per section in index/ (see INDEX_SPLIT_KB in lib.mjs).
import { listNotes, writeIndex, buildIndexes } from './lib.mjs'

writeIndex()
const count = listNotes().length
const { split, files } = buildIndexes()
console.log('INDEX.md rebuilt: ' + count + (count === 1 ? ' note' : ' notes') + (split ? ', with ' + (files.size - 1) + ' section indexes in index/.' : '.'))
