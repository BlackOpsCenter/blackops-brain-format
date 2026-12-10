#!/usr/bin/env node
// Search the notes, ranked by title, tags, summary, headings and body. Node 18+, nothing to install.
// It stands alone (it imports nothing from this brain), so it also runs on any plain folder of Markdown.
//
// Usage: node scripts/search.mjs <words...> [options]
//
// Words:   vendor pricing      notes with more of the words rank first
//          "queue worker"      an exact phrase; a note must hold it
//          deploy*             any word that starts with deploy
//          -draft              leave out notes that hold this word
//          2026-12-01          a date or a hyphenated word counts as a phrase
//
// Options: --project <project>  only that project's notes (its section or its name)
//          --section <section>  only one section (daily for daily notes); repeat for more
//          --tag <tag>          only notes with this tag; repeat for more (a note needs all of them)
//          --since YYYY-MM-DD   only notes dated (updated, date, created or the file name) on or after it
//          --no-daily           leave out daily notes
//          --limit <n>          how many to show (default 10)
//          --json               machine-readable results, for agents
//          --dir <folder>       search another folder instead of this brain
//
// In a brain it reads sections/ and daily/. In any other folder it reads every .md file under it.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WEIGHTS = { title: 6, tags: 4, summary: 3, headings: 2, body: 1 }
const K1 = 1.2
const B = 0.75
const SKIP_DIRS = new Set(['node_modules', 'index'])

const USAGE =
  'Usage: node scripts/search.mjs <words to look for> [--project <project>] [--section <section>] [--tag <tag>]\n' +
  '       [--since YYYY-MM-DD] [--no-daily] [--limit <n>] [--json] [--dir <folder>]\n' +
  'Use "quotes" for a phrase, word* for any word that starts with it, -word to leave notes out.'

// ---- Arguments ----

// The command line as { words, options }, or { error } when it can't be read.
export function parseArgs(args) {
  const opts = { project: null, sections: [], tags: [], since: null, daily: true, limit: 10, json: false, dir: null, help: false }
  const words = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    const takes = ['--project', '--section', '--tag', '--since', '--limit', '--dir']
    if (takes.includes(a) && i + 1 >= args.length) return { error: 'Missing a value after ' + a }
    if (a === '--help' || a === '-h') opts.help = true
    else if (a === '--project') opts.project = args[++i]
    else if (a === '--section') opts.sections.push(args[++i].toLowerCase())
    else if (a === '--tag') opts.tags.push(...args[++i].split(',').map((t) => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))
    else if (a === '--since') opts.since = args[++i]
    else if (a === '--no-daily') opts.daily = false
    else if (a === '--limit') opts.limit = Math.max(1, parseInt(args[++i], 10) || 10)
    else if (a === '--json') opts.json = true
    else if (a === '--dir') opts.dir = args[++i]
    else words.push(a)
  }
  if (opts.since && !/^\d{4}-\d{2}-\d{2}$/.test(opts.since)) return { error: '--since takes a date as YYYY-MM-DD' }
  return { words, opts }
}

// ---- Words ----

// Lowercase words without accents, split on anything that is not a letter or a digit.
export function tokenize(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

// A light stem so "meetings" finds "meeting" and "deployed" finds "deploy". Short words and numbers stay.
export function stem(word) {
  if (word.length < 4 || /^\d+$/.test(word)) return word
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y'
  if (word.endsWith('ing') && word.length > 5) return word.slice(0, -3)
  if (word.endsWith('ed') && word.length > 4) return word.slice(0, -2)
  if (/(ss|us|is)$/.test(word)) return word
  if (/(xes|ches|shes|sses)$/.test(word)) return word.slice(0, -2)
  if (word.endsWith('s')) return word.slice(0, -1)
  return word
}

const stems = (text) => tokenize(text).map(stem)

// The query: plain terms, prefixes, phrases that must appear, and words that leave a note out.
export function parseQuery(parts) {
  const text = parts.join(' ')
  const q = { terms: [], prefixes: [], phrases: [], exclude: [] }
  const re = /(-?)"([^"]*)"|(\S+)/g
  let m
  while ((m = re.exec(text))) {
    if (m[2] !== undefined) {
      const p = stems(m[2])
      if (!p.length) continue
      if (m[1]) q.exclude.push(p)
      else if (p.length === 1) q.terms.push(p[0])
      else q.phrases.push(p)
      continue
    }
    let w = m[3]
    const neg = w.startsWith('-') && w.length > 1
    if (neg) w = w.slice(1)
    const prefix = w.endsWith('*') && w.length > 1
    if (prefix) w = w.slice(0, -1)
    const t = prefix ? tokenize(w) : stems(w)
    if (!t.length) continue
    if (neg) q.exclude.push(t)
    else if (t.length > 1) q.phrases.push(t)
    else if (prefix) q.prefixes.push(t[0])
    else if (t[0].length > 1 || /\d/.test(t[0])) q.terms.push(t[0])
  }
  q.terms = [...new Set(q.terms)]
  q.prefixes = [...new Set(q.prefixes)]
  return q
}

// ---- Notes ----

function unquote(value) {
  const v = value.trim()
  if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') {
    try {
      return String(JSON.parse(v))
    } catch {
      return v.slice(1, -1)
    }
  }
  if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") return v.slice(1, -1).replace(/''/g, "'")
  return v
}

// Frontmatter: scalars, [a, b] lists and "- item" lists. Anything else is left out.
function parseNote(text) {
  const match = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text)
  if (!match) return { data: {}, body: text, offset: 0 }
  const data = {}
  let listKey = null
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const item = /^\s*-\s+(.*)$/.exec(line)
    if (item && listKey) {
      data[listKey].push(unquote(item[1]))
      continue
    }
    const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line)
    if (!kv) continue
    const raw = kv[2].trim()
    if (!raw) {
      data[kv[1]] = []
      listKey = kv[1]
      continue
    }
    listKey = null
    data[kv[1]] = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1).split(',').map(unquote).filter(Boolean) : unquote(raw)
  }
  // offset: the lines above the body, so a hit's line number is the file's.
  return { data, body: text.slice(match[0].length), offset: match[0].split('\n').length - 1 }
}

function walk(dir) {
  const out = []
  let entries = []
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) out.push(...walk(full))
    } else if (entry.name.toLowerCase().endsWith('.md')) out.push(full)
  }
  return out
}

function readBrainJson(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, 'brain.json'), 'utf8'))
  } catch {
    return null
  }
}

// Every note to search, with its fields as words. A brain is a folder with sections/.
export function loadNotes(root) {
  const isBrain = fs.existsSync(path.join(root, 'sections'))
  const files = isBrain ? [...walk(path.join(root, 'sections')), ...walk(path.join(root, 'daily'))] : walk(root)
  const notes = []
  for (const full of files) {
    let text
    try {
      text = fs.readFileSync(full, 'utf8')
    } catch {
      continue
    }
    const rel = path.relative(root, full).split(path.sep).join('/')
    if (!isBrain && rel.toLowerCase() === 'index.md') continue
    const parts = rel.split('/')
    let section
    if (isBrain) section = parts[0] === 'sections' ? parts[1] : 'daily'
    else section = parts.length > 1 ? parts[0] : ''
    const { data, body, offset } = parseNote(text)
    const heading = /^#\s+(.+)$/m.exec(body)
    const title = String(data.title || (heading && heading[1].trim()) || path.basename(rel, path.extname(rel)))
    const rawTags = Array.isArray(data.tags) ? data.tags : data.tags ? String(data.tags).split(',') : []
    const tags = rawTags.map((t) => String(t).trim().replace(/^#/, '')).filter(Boolean)
    const summary = String(data.summary || data.description || '')
    const headings = body
      .split(/\r?\n/)
      .filter((l) => /^#{1,6}\s/.test(l))
      .join('\n')
    const dated = /(\d{4}-\d{2}-\d{2})/.exec(path.basename(rel))
    const date = String(data.updated || data.date || data.created || (dated && dated[1]) || '').slice(0, 10)
    notes.push({
      path: rel,
      section,
      title,
      tags,
      summary,
      date,
      body,
      offset,
      fields: { title: stems(title), tags: stems(tags.join(' ')), summary: stems(summary), headings: stems(headings), body: stems(body) },
    })
  }
  return { notes, isBrain }
}

// ---- Ranking ----

function countIn(tokens, term, prefix) {
  let n = 0
  for (const t of tokens) if (prefix ? t.startsWith(term) : t === term) n++
  return n
}

function hasPhrase(tokens, phrase) {
  outer: for (let i = 0; i + phrase.length <= tokens.length; i++) {
    for (let j = 0; j < phrase.length; j++) if (tokens[i + j] !== phrase[j]) continue outer
    return true
  }
  return false
}

const inAnyField = (note, phrase) => Object.values(note.fields).some((f) => hasPhrase(f, phrase))

// BM25 over the fields together: a word in the title counts six times a word in the body, and a long
// body counts each word for less. Notes that hold more of the query's words always come first.
export function rank(notes, q) {
  const N = notes.length || 1
  const avgBody = notes.reduce((s, n) => s + n.fields.body.length, 0) / N || 1
  const units = [...q.terms.map((t) => ({ t, prefix: false })), ...q.prefixes.map((t) => ({ t, prefix: true }))]
  const df = units.map((u) => notes.filter((n) => Object.values(n.fields).some((f) => countIn(f, u.t, u.prefix) > 0)).length)
  const phraseDf = q.phrases.map((p) => notes.filter((n) => inAnyField(n, p)).length)
  const idf = (d) => Math.log(1 + (N - d + 0.5) / (d + 0.5))
  const total = units.length + q.phrases.length
  const results = []
  for (const note of notes) {
    if (q.exclude.some((p) => inAnyField(note, p))) continue
    if (!q.phrases.every((p) => inAnyField(note, p))) continue
    const norm = 1 - B + (B * note.fields.body.length) / avgBody
    let score = 0
    let matched = 0
    units.forEach((u, i) => {
      let tf = 0
      for (const [field, w] of Object.entries(WEIGHTS)) {
        const c = countIn(note.fields[field], u.t, u.prefix)
        tf += field === 'body' ? (w * c) / norm : w * c
      }
      if (tf > 0) {
        matched++
        score += idf(df[i]) * ((tf * (K1 + 1)) / (tf + K1))
      }
    })
    q.phrases.forEach((p, i) => {
      matched++
      score += idf(phraseDf[i]) * (hasPhrase(note.fields.title, p) ? 3 : 1.5)
    })
    if (!matched) continue
    // Every word of the query in the title: the note is most likely about exactly this.
    if (units.length && units.every((u) => countIn(note.fields.title, u.t, u.prefix) > 0)) score *= 1.5
    results.push({ note, score, matched, total })
  }
  results.sort(
    (a, b) =>
      b.matched - a.matched || b.score - a.score || (b.note.date || '').localeCompare(a.note.date || '') || a.note.path.localeCompare(b.note.path),
  )
  return results
}

// The body line (numbered as in the file) that holds the most of the query's words, cut to about 160 characters around the first one.
export function bestLine(note, q) {
  const wanted = [...q.terms.map((t) => [t, false]), ...q.prefixes.map((t) => [t, true]), ...q.phrases.map((p) => [p[0], false])]
  let best = null
  note.body.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const toks = stems(line)
    const hits = wanted.filter(([t, prefix]) => countIn(toks, t, prefix) > 0).length
    if (hits && (!best || hits > best.hits)) best = { hits, line, n: note.offset + i + 1 }
  })
  if (!best) return null
  let text = best.line.trim().replace(/\s+/g, ' ')
  if (text.length > 160) {
    const lower = text.toLowerCase()
    const first = wanted.map(([t]) => lower.indexOf(t)).filter((x) => x >= 0).sort((a, b) => a - b)[0] || 0
    const start = Math.max(0, Math.min(first - 40, text.length - 157))
    text = (start > 0 ? '...' : '') + text.slice(start, start + 157).trim() + '...'
  }
  return { line: best.n, text }
}

// ---- Run ----

function main() {
  const parsed = parseArgs(process.argv.slice(2))
  if (parsed.error) {
    console.log(parsed.error)
    process.exit(1)
  }
  const { words, opts } = parsed
  if (opts.help) {
    console.log(USAGE)
    return
  }
  const q = parseQuery(words)
  if (!q.terms.length && !q.prefixes.length && !q.phrases.length) {
    console.log(USAGE)
    process.exit(1)
  }

  const root = opts.dir ? path.resolve(opts.dir) : HERE
  if (!fs.existsSync(root)) {
    console.log('No folder ' + root)
    process.exit(1)
  }
  const brain = readBrainJson(root)
  const projects = brain && Array.isArray(brain.projects) ? brain.projects.filter((p) => p && typeof p.section === 'string') : []
  let { notes } = loadNotes(root)

  let projectName = null
  if (opts.project !== null) {
    const key = String(opts.project).trim().toLowerCase()
    const p = projects.find((x) => x.section.toLowerCase() === key || String(x.name || '').toLowerCase() === key)
    if (!p) {
      console.log('No project "' + opts.project + '". Projects: ' + (projects.map((x) => x.section).join(', ') || 'none'))
      process.exit(1)
    }
    projectName = p.name || p.section
    notes = notes.filter((n) => n.section === p.section)
  }
  if (opts.sections.length) notes = notes.filter((n) => opts.sections.includes(n.section.toLowerCase()))
  if (!opts.daily) notes = notes.filter((n) => n.section !== 'daily')
  if (opts.tags.length) notes = notes.filter((n) => opts.tags.every((t) => n.tags.some((x) => x.toLowerCase() === t)))
  if (opts.since) notes = notes.filter((n) => n.date && n.date >= opts.since)

  const results = rank(notes, q)
  const shown = results.slice(0, opts.limit)
  const projectOf = (section) => {
    const p = projects.find((x) => x.section === section)
    return p ? p.name || p.section : null
  }
  const round = (n) => Math.round(n * 10) / 10

  if (opts.json) {
    const out = {
      query: words.join(' '),
      project: projectName,
      searched: notes.length,
      total: results.length,
      results: shown.map((r) => {
        const hit = bestLine(r.note, q)
        return {
          path: r.note.path,
          title: r.note.title,
          section: r.note.section,
          project: projectOf(r.note.section),
          summary: r.note.summary,
          tags: r.note.tags,
          date: r.note.date || null,
          score: round(r.score),
          matched: r.matched,
          of: r.total,
          line: hit ? hit.line : null,
          snippet: hit ? hit.text : null,
        }
      }),
    }
    console.log(JSON.stringify(out, null, 2))
    return
  }

  if (!results.length) {
    console.log('No notes match: ' + words.join(' ') + ' (searched ' + notes.length + ' notes)')
    return
  }
  for (const r of shown) {
    const partial = r.matched < r.total ? ', ' + r.matched + ' of ' + r.total + ' words' : ''
    console.log(r.note.path + ' | ' + r.note.title + ' | score ' + round(r.score) + partial)
    const hit = bestLine(r.note, q)
    if (hit) console.log('    L' + hit.line + ': ' + hit.text)
    else if (r.note.summary) console.log('    ' + r.note.summary.slice(0, 160))
  }
  if (results.length > shown.length) console.log('(' + (results.length - shown.length) + ' more; add --limit ' + results.length + ' to see them)')
}

// True when node runs this file, not when a test imports it. Node resolves symlinks for the file it runs,
// so compare real paths: a brain under a symlinked folder (macOS /var, a synced drive) still runs.
function isMain() {
  try {
    return fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

// Run only when called as a script, so tests can import the ranking.
if (process.argv[1] && isMain()) main()
