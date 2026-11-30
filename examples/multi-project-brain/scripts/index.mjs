#!/usr/bin/env node
// Rebuild INDEX.md from the notes. Usage: node scripts/index.mjs
import { listNotes, writeIndex } from './lib.mjs'

writeIndex()
const count = listNotes().length
console.log('INDEX.md rebuilt: ' + count + (count === 1 ? ' note.' : ' notes.'))
