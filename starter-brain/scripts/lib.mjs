// Shared helpers for this brain's scripts. Node 18+, nothing to install.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const SECTIONS_DIR = 'sections'
export const DAILY_DIR = 'daily'

export function readBrain() {
  const file = path.join(ROOT, 'brain.json')
  const brain = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!Array.isArray(brain.sections)) brain.sections = []
  return brain
}

export function today() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

export function slugify(text) {
  const slug = String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '')
  // Windows can't hold a file called con, aux, nul and so on.
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(slug)) return slug + '-note'
  return slug || 'note'
}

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

// Frontmatter is a small fixed shape: scalars, [a, b] lists and "- item" lists.
export function parseNote(text) {
  const match = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text)
  if (!match) return { data: null, body: text }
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
    const key = kv[1]
    const raw = kv[2].trim()
    if (!raw) {
      data[key] = []
      listKey = key
      continue
    }
    listKey = null
    if (raw.startsWith('[') && raw.endsWith(']')) {
      data[key] = raw.slice(1, -1).split(',').map((s) => unquote(s)).filter(Boolean)
    } else {
      data[key] = unquote(raw)
    }
  }
  return { data, body: text.slice(match[0].length) }
}

// Plain when safe, otherwise a JSON string (valid YAML). Words YAML reads as
// a boolean, null or number are quoted so a note titled "No" stays text.
function yamlValue(value) {
  const s = String(value)
  const plain = /^[\w][\w .,()&'\/-]*$/.test(s) && !/:\s/.test(s)
  const special = /^(true|false|yes|no|on|off|y|n|null|~)$/i.test(s) || /^[-+]?(\d[\d_]*(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(s) || /^0[xo]/i.test(s)
  return plain && !special ? s : JSON.stringify(s)
}

export function formatNote(data, body) {
  const lines = ['---']
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) lines.push(key + ': [' + value.map(yamlValue).join(', ') + ']')
    else if (value !== undefined && value !== null) lines.push(key + ': ' + yamlValue(value))
  }
  lines.push('---', '')
  const text = String(body || '').replace(/^\n+/, '')
  return lines.join('\n') + text + (text.endsWith('\n') ? '' : '\n')
}

function walk(dir) {
  const out = []
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (entry.name.endsWith('.md')) out.push(full)
  }
  return out
}

// Every note in the brain: section notes, then daily notes.
export function listNotes() {
  const files = [...walk(path.join(ROOT, SECTIONS_DIR)), ...walk(path.join(ROOT, DAILY_DIR))]
  return files
    .map((full) => {
      const rel = path.relative(ROOT, full).split(path.sep).join('/')
      const parts = rel.split('/')
      const folder = parts[0] === SECTIONS_DIR ? parts[1] : DAILY_DIR
      const text = fs.readFileSync(full, 'utf8')
      const { data, body } = parseNote(text)
      return { path: rel, folder, data, body }
    })
    .sort((a, b) => a.path.localeCompare(b.path))
}

export function noteTitle(note) {
  return (note.data && note.data.title) || path.basename(note.path, '.md')
}

function cell(text) {
  return String(text || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
}

export function openTasks() {
  const file = path.join(ROOT, 'TASKS.md')
  if (!fs.existsSync(file)) return []
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((line) => /^- \[ \] /.test(line))
}

// The whole INDEX.md, built from the files alone, so running it twice gives the same text.
export function buildIndex() {
  const brain = readBrain()
  const notes = listNotes()
  const sectionNotes = notes.filter((n) => n.folder !== DAILY_DIR)
  const dailyDate = (n) => String((n.data && (n.data.created || n.data.updated)) || '')
  const daily = notes
    .filter((n) => n.folder === DAILY_DIR)
    .sort((a, b) => dailyDate(b).localeCompare(dailyDate(a)) || b.path.localeCompare(a.path))
  const dates = notes.map((n) => (n.data && n.data.updated) || '').filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()
  const updated = dates.length ? dates[dates.length - 1] : String(brain.ejected_at || '').slice(0, 10)

  const out = []
  out.push('# Brain: ' + brain.name, '')
  out.push('> ' + notes.length + (notes.length === 1 ? ' note' : ' notes') + ' in ' + brain.sections.length + (brain.sections.length === 1 ? ' section' : ' sections') + '. Updated ' + updated + '.')
  out.push('> Purpose: ' + brain.purpose, '')
  out.push('## How to use this brain', '')
  out.push('Read this file first. Open the notes below that match the question and answer from them. After you add or change a note, update this file, or run: node scripts/index.mjs', '')

  out.push('## Open Tasks', '')
  const tasks = openTasks()
  out.push(...(tasks.length ? tasks : ['None.']), '')

  out.push('## Manifest', '')
  for (const section of brain.sections) {
    out.push('### ' + section, '')
    const inSection = sectionNotes.filter((n) => n.folder === section)
    if (!inSection.length) {
      out.push('_No notes yet._', '')
      continue
    }
    out.push('| Title | Path | Summary |', '|-------|------|---------|')
    for (const n of inSection) out.push('| ' + cell(noteTitle(n)) + ' | ' + n.path + ' | ' + cell(n.data && n.data.summary) + ' |')
    out.push('')
  }
  const stray = sectionNotes.filter((n) => !brain.sections.includes(n.folder))
  if (stray.length) {
    out.push('### Not in a known section', '')
    out.push('| Title | Path | Summary |', '|-------|------|---------|')
    for (const n of stray) out.push('| ' + cell(noteTitle(n)) + ' | ' + n.path + ' | ' + cell(n.data && n.data.summary) + ' |')
    out.push('')
  }

  out.push('### daily', '')
  if (!daily.length) {
    out.push('_No daily notes yet._', '')
  } else {
    out.push('| Title | Path | Summary |', '|-------|------|---------|')
    for (const n of daily.slice(0, 30)) out.push('| ' + cell(noteTitle(n)) + ' | ' + n.path + ' | ' + cell(n.data && n.data.summary) + ' |')
    if (daily.length > 30) out.push('', '_' + (daily.length - 30) + ' older daily notes are in daily/._')
    out.push('')
  }

  out.push('## Key Themes', '')
  const counts = new Map()
  for (const n of notes) {
    const tags = n.data && Array.isArray(n.data.tags) ? n.data.tags : []
    for (const t of tags) counts.set(t, (counts.get(t) || 0) + 1)
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 15)
  out.push(...(top.length ? top.map(([t, c]) => '- ' + t + ' (' + c + ')') : ['None yet.']))
  return out.join('\n') + '\n'
}

export function writeIndex() {
  const text = buildIndex()
  fs.writeFileSync(path.join(ROOT, 'INDEX.md'), text)
  return text
}
