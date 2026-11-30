#!/usr/bin/env node
// Clean a meeting transcript into one line per turn: HH:MM:SS Speaker: text
// Reads a Teams .vtt (WEBVTT with <v Name> voice tags) or a .txt transcript. Never changes the words:
// it only drops cue numbers, timing lines and markup, and joins a speaker's back-to-back cues into one turn.
//
// Usage:
//   node scripts/transcript.mjs <file.vtt|file.txt>               cleaned lines to the screen
//   node scripts/transcript.mjs <file> --out <file.md>             cleaned lines to a file
//   node scripts/transcript.mjs <file> --json [--out <file.json>]  duration, speakers, lines and
//                                                                   commitment candidates, for an agent
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
let input = null
let out = null
let json = false
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') json = true
  else if (args[i] === '--out') out = args[++i]
  else if (!input) input = args[i]
}
if (!input || out === '' || (args.includes('--out') && !out)) {
  console.log('Usage: node scripts/transcript.mjs <file.vtt|file.txt> [--json] [--out <file>]')
  process.exit(1)
}
if (!fs.existsSync(input)) {
  console.log('No such file: ' + input)
  process.exit(1)
}

const pad = (n) => String(n).padStart(2, '0')
// 1:02:03.456, 02:03.456, 2:03 or 00:02:03 -> seconds.
function seconds(stamp) {
  const parts = String(stamp).trim().split('.')[0].split(':').map(Number)
  if (parts.some((n) => Number.isNaN(n))) return null
  return parts.reduce((total, n) => total * 60 + n, 0)
}
const hms = (s) => (s === null || s === undefined ? '' : pad(Math.floor(s / 3600)) + ':' + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60))

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ', '&lrm;': '', '&rlm;': '' }
const decode = (t) => t.replace(/&(amp|lt|gt|quot|#39|apos|nbsp|lrm|rlm);/g, (m) => ENTITIES[m])
const squash = (t) => t.replace(/\s+/g, ' ').trim()

// Cues: { start, end, speaker, text }.
function parseVtt(text) {
  const cues = []
  const blocks = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim() !== '')
    const t = lines.findIndex((l) => /-->/.test(l))
    if (t === -1) continue // WEBVTT header, NOTE, STYLE, REGION
    const [a, b] = lines[t].split('-->')
    const start = seconds(a)
    const end = seconds(String(b).trim().split(/\s+/)[0])
    const payload = lines.slice(t + 1).join('\n')
    // One cue can hold several voices: <v Jane>...</v><v Sam>...</v>
    const voices = [...payload.matchAll(/<v(?:\.[^\s>]+)?\s+([^>]+)>([\s\S]*?)(?:<\/v>|(?=<v[\s.])|$)/g)]
    if (voices.length) {
      for (const v of voices) cues.push({ start, end, speaker: squash(decode(v[1])), text: clean(v[2]) })
    } else {
      // No voice tag: Teams sometimes writes "Name: text" instead.
      const m = /^([^:<>\n]{1,60}):\s+([\s\S]+)$/.exec(payload)
      if (m && !/^\d/.test(m[1])) cues.push({ start, end, speaker: squash(m[1]), text: clean(m[2]) })
      else cues.push({ start, end, speaker: 'Unknown', text: clean(payload) })
    }
  }
  return cues.filter((c) => c.text)
}
// Drop markup (<c>, <i>, <b>, <u>, <lang>, timestamps like <00:00:01.000>), keep every word.
const clean = (t) => squash(decode(t.replace(/<\/?(?:c|i|b|u|v|ruby|rt|lang)(?:[.\s][^>]*)?>/g, ' ').replace(/<\d[\d:.]*>/g, ' ')))

// .txt: "Jane Doe   0:03" headers (Teams export) followed by text, or "[00:00:03] Jane Doe: text",
// "00:00:03 Jane Doe: text", or "Jane Doe: text". Other lines belong to the turn above them.
function parseTxt(text) {
  const cues = []
  let current = null
  for (const raw of text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    let m
    if ((m = /^\[?(\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?)\]?\s+([^:]{1,60}?):\s+(.+)$/.exec(line))) {
      current = { start: seconds(m[1]), end: null, speaker: squash(m[2]), text: squash(m[3]) }
      cues.push(current)
    } else if ((m = /^(.{1,60}?)\s{2,}(\d{1,2}:\d{2}(?::\d{2})?)$/.exec(line)) || (m = /^(.{1,60}?)\s+(\d{1,2}:\d{2}:\d{2})$/.exec(line))) {
      current = { start: seconds(m[2]), end: null, speaker: squash(m[1]), text: '' }
      cues.push(current)
    } else if ((m = /^([A-Z][^:]{0,59}):\s+(.+)$/.exec(line)) && !/^(https?|note|re|fw|fwd)$/i.test(m[1])) {
      current = { start: current ? current.start : null, end: null, speaker: squash(m[1]), text: squash(m[2]) }
      cues.push(current)
    } else if (current) {
      current.text = squash(current.text + ' ' + line)
    } else {
      current = { start: null, end: null, speaker: 'Unknown', text: squash(line) }
      cues.push(current)
    }
  }
  return cues.filter((c) => c.text)
}

const text = fs.readFileSync(input, 'utf8')
const isVtt = /\.vtt$/i.test(input) || /^﻿?WEBVTT/.test(text)
const cues = isVtt ? parseVtt(text) : parseTxt(text)
if (!cues.length) {
  console.log('No transcript lines found in ' + input + '. Is it a Teams .vtt or a .txt transcript?')
  process.exit(1)
}

// One turn per run of the same speaker.
const turns = []
for (const c of cues) {
  const last = turns[turns.length - 1]
  if (last && last.speaker === c.speaker) {
    last.text = last.text + ' ' + c.text
    if (c.end !== null) last.end = c.end
  } else {
    turns.push({ ...c })
  }
}

const wordCount = (t) => (t.match(/\S+/g) || []).length
const lineOf = (t) => (t.start === null ? '' : hms(t.start) + ' ') + t.speaker + ': ' + t.text

let result
if (!json) {
  result = turns.map(lineOf).join('\n') + '\n'
} else {
  const last = cues.reduce((m, c) => Math.max(m, c.end ?? c.start ?? 0), 0)
  const speakers = []
  for (const t of turns) {
    let s = speakers.find((x) => x.name === t.speaker)
    if (!s) speakers.push((s = { name: t.speaker, turns: 0, words: 0 }))
    s.turns++
    s.words += wordCount(t.text)
  }
  speakers.sort((a, b) => b.words - a.words)
  // Sentences that may be commitments, for the agent to judge. "self": the speaker takes something on.
  // "ask": the speaker asks someone else. "deadline": a day or date is named. Nothing here is decided.
  const SELF = /\b(I'll|I will|I'm going to|I am going to|I can|I'll take|let me|I'll send|I'll follow up|we'll|we will|I owe)\b/i
  const ASK = /\b(can you|could you|would you|will you|please|you'll need to|you need to|action item)\b/i
  const WHEN = /\b(today|tomorrow|tonight|this week|next week|end of (the )?(day|week|month)|EOD|EOW|by (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|(on )?(Monday|Tuesday|Wednesday|Thursday|Friday)|\d{1,2}\/\d{1,2}|\d{4}-\d{2}-\d{2})\b/i
  const commitments = []
  // From the cues, not the joined turns, so each one keeps the time it was said.
  for (const t of cues) {
    for (const sentence of t.text.match(/[^.!?]+[.!?]*/g) || []) {
      const s = sentence.trim()
      const kinds = [SELF.test(s) && 'self', ASK.test(s) && 'ask', WHEN.test(s) && 'deadline'].filter(Boolean)
      if (kinds.length && (kinds.includes('self') || kinds.includes('ask'))) commitments.push({ time: hms(t.start), speaker: t.speaker, text: s, kinds })
    }
  }
  result = JSON.stringify(
    {
      source: path.basename(input),
      format: isVtt ? 'vtt' : 'txt',
      duration: hms(last),
      speakers,
      lines: turns.map((t) => ({ time: hms(t.start), speaker: t.speaker, text: t.text })),
      commitments,
    },
    null,
    2,
  ) + '\n'
}

if (out) {
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
  fs.writeFileSync(out, result)
  console.log('Wrote ' + out + ': ' + turns.length + ' turns from ' + cues.length + ' cues.')
} else {
  process.stdout.write(result)
}
