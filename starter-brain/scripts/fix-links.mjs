#!/usr/bin/env node
// Point every [[link]] at its note's file name, so links open the right note in Obsidian and Foam.
// Usage: node scripts/fix-links.mjs          show what would change
//        node scripts/fix-links.mjs --apply  change it
//
// [[Vendor pricing]] names a title; Obsidian looks for a file called "Vendor pricing.md", finds none
// and opens a new blank note. This rewrites it as [[vendor-pricing|Vendor pricing]]: the file name to
// follow, the title to show. A heading or a shown text the link already has is kept. Only the links
// change: every other character of a note, its `updated` date included, stays as it was. Links that
// already name a file, links to no note and links whose title two notes share are left alone and listed.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, listNotes, linkTargets, resolveLink, linkTo, parseLink, mapLinks, writeIndex } from './lib.mjs'

const apply = process.argv.includes('--apply')
const notes = listNotes()
const targets = linkTargets(notes)
const changes = []
const ambiguous = []
const dead = []

for (const n of notes) {
  const full = path.join(ROOT, n.path)
  const text = fs.readFileSync(full, 'utf8')
  let count = 0
  const next = mapLinks(text, (link) => {
    const { target, heading, alias } = parseLink(link)
    const found = resolveLink(target, targets)
    if (!found) {
      dead.push(n.path + ': ' + link)
      return link
    }
    if (found.how !== 'title') return link
    if (found.notes.length > 1) {
      ambiguous.push(n.path + ': ' + link + ' (' + found.notes.map((x) => x.path).join(', ') + ')')
      return link
    }
    const note = found.notes[0]
    // [[Title]] shows the title as written; [[Title|shown]] keeps its shown text.
    const fixed = linkTo(note, targets, alias === null ? target : alias, heading)
    if (fixed === link) return link
    count++
    if (changes.length < 40) console.log('  ' + n.path + ': ' + link + ' -> ' + fixed)
    return fixed
  })
  if (count) {
    changes.push({ path: n.path, count })
    if (apply) fs.writeFileSync(full, next)
  }
}

const total = changes.reduce((s, c) => s + c.count, 0)
if (total > 40) console.log('  ... and ' + (total - 40) + ' more')
if (ambiguous.length) {
  console.log('Left alone, two notes have this title (link to the one you mean by its file name):')
  for (const a of ambiguous) console.log('  ' + a)
}
if (dead.length) {
  console.log('Left alone, these point to no note (the tidy-brain skill fixes them):')
  for (const d of dead.slice(0, 20)) console.log('  ' + d)
  if (dead.length > 20) console.log('  ... and ' + (dead.length - 20) + ' more')
}
const what = total + (total === 1 ? ' link' : ' links') + ' in ' + changes.length + (changes.length === 1 ? ' note' : ' notes')
if (!total) console.log('Every link already names a file. Nothing to change.')
else if (!apply) console.log('Would change ' + what + '. Nothing changed yet: add --apply.')
else {
  writeIndex()
  console.log('Changed ' + what + '. Run node scripts/validate.mjs to check.')
}
