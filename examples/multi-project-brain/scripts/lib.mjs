// Shared helpers for this brain's scripts. Node 18+, nothing to install.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const SECTIONS_DIR = 'sections'
export const DAILY_DIR = 'daily'
export const OUTPUTS_DIR = 'outputs'
export const MAX_SECTIONS = 30
export const GENERAL = 'General'

// brain.json, with sections and projects always lists. A brain with no "projects" works exactly as before.
export function readBrain() {
  const file = path.join(ROOT, 'brain.json')
  const brain = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!Array.isArray(brain.sections)) brain.sections = []
  if (!Array.isArray(brain.projects)) brain.projects = []
  brain.projects = brain.projects.filter((p) => p && typeof p.section === 'string')
  return brain
}

// brain.json exactly as written, for scripts that change it.
export function readBrainRaw() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'brain.json'), 'utf8'))
}

export function writeBrainRaw(raw) {
  fs.writeFileSync(path.join(ROOT, 'brain.json'), JSON.stringify(raw, null, 2) + '\n')
}

export function projectName(project) {
  return (project && (project.name || project.section)) || GENERAL
}

export function isArchived(project) {
  return Boolean(project && project.status === 'archived')
}

// The project a section is, or null for a shared section.
export function projectFor(brain, section) {
  return brain.projects.find((p) => p.section === section) || null
}

// A project named by its section slug or its display name, any case.
export function findProject(brain, nameOrSection) {
  const key = String(nameOrSection || '').trim().toLowerCase()
  return brain.projects.find((p) => p.section.toLowerCase() === key || String(p.name || '').toLowerCase() === key) || null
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
      // The folders between the section and the file: organization only.
      const subfolder = parts[0] === SECTIONS_DIR ? parts.slice(2, -1).join('/') : ''
      const text = fs.readFileSync(full, 'utf8')
      const { data, body } = parseNote(text)
      return { path: rel, folder, subfolder, data, body }
    })
    .sort((a, b) => a.path.localeCompare(b.path))
}

export function noteTitle(note) {
  return (note.data && note.data.title) || path.basename(note.path, '.md')
}

// [[Links]]. Obsidian, Foam and BlackOps find a note by its file name, so a link names the file
// and shows the title: [[vendor-pricing|Vendor pricing]]. A link that names only a title,
// [[Vendor pricing]], works for an agent but opens a new blank note in Obsidian.
export function fileName(note) {
  return path.basename(note.path, '.md')
}

// The note's path from the brain folder without .md: the link target when two notes share a file name.
export function notePathKey(note) {
  return note.path.replace(/\.md$/, '')
}

// '[[target#Heading|shown]]' split into its parts. heading keeps its '#'; alias is null when there is none.
export function parseLink(link) {
  const inner = link.replace(/^!?\[\[/, '').replace(/\]\]$/, '')
  const pipe = inner.indexOf('|')
  const left = pipe < 0 ? inner : inner.slice(0, pipe)
  const hash = left.indexOf('#')
  return {
    target: (hash < 0 ? left : left.slice(0, hash)).trim(),
    heading: hash < 0 ? '' : left.slice(hash),
    alias: pipe < 0 ? null : inner.slice(pipe + 1),
  }
}

// Every [[link]] in a piece of Markdown, outside code. Embeds (![[...]]) are files, not links, and are left out.
export function findLinks(text) {
  const out = []
  mapLinks(text, (link) => {
    out.push(link)
    return link
  })
  return out
}

// Replace each [[link]] outside fenced and inline code with fn(link). Embeds pass through untouched.
export function mapLinks(text, fn) {
  let fence = null
  return String(text)
    .split('\n')
    .map((line) => {
      const f = /^\s*(`{3,}|~{3,})/.exec(line)
      if (f) {
        if (!fence) fence = f[1][0]
        else if (f[1][0] === fence) fence = null
        return line
      }
      if (fence) return line
      return line
        .split(/(`[^`]*`)/)
        .map((part, i) => (i % 2 ? part : part.replace(/(!?)\[\[[^\]\n]+?\]\]/g, (m, bang) => (bang ? m : fn(m)))))
        .join('')
    })
    .join('\n')
}

// Lookups for resolving links: by file name, by path, by title (all lowercase).
export function linkTargets(notes) {
  const add = (map, key, n) => {
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(n)
  }
  const byFile = new Map()
  const byPath = new Map()
  const byTitle = new Map()
  for (const n of notes) {
    add(byFile, fileName(n).toLowerCase(), n)
    byPath.set(notePathKey(n).toLowerCase(), n)
    add(byTitle, noteTitle(n).toLowerCase(), n)
  }
  return { byFile, byPath, byTitle }
}

// What a link target points to: { how, notes }. how is 'path' or 'file' (works everywhere) or
// 'title' (works only for agents: Obsidian opens a blank note); null when it points to no note.
export function resolveLink(target, targets) {
  const key = String(target).trim().toLowerCase().replace(/\.md$/, '')
  if (!key) return null
  if (targets.byPath.has(key)) return { how: 'path', notes: [targets.byPath.get(key)] }
  const leaf = key.split('/').pop()
  if (targets.byFile.has(leaf)) return { how: 'file', notes: targets.byFile.get(leaf) }
  if (targets.byTitle.has(key)) return { how: 'title', notes: targets.byTitle.get(key) }
  return null
}

// The link to write to a note: [[file-name|Title]], or [[path/to/file-name|Title]] when another
// note has the same file name. shown replaces the title as the text the link shows.
export function linkTo(note, targets, shown, heading = '') {
  const file = fileName(note)
  const target = (targets.byFile.get(file.toLowerCase()) || []).length > 1 ? notePathKey(note) : file
  const label = shown === undefined || shown === null ? noteTitle(note) : shown
  return '[[' + target + heading + (label && label !== target ? '|' + label : '') + ']]'
}

function cell(text) {
  return String(text || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
}

export function openTasks() {
  return listTasks().map((t) => t.line)
}

export function dueDate(line) {
  const m = /\u{1F4C5}\s*(\d{4}-\d{2}-\d{2})/u.exec(line)
  return m ? m[1] : ''
}

// A task as a plain bullet, for a daily note or INDEX.md: no checkbox and no created date, so Obsidian
// Tasks and other task tools don't count it a second time. TASKS.md stays the one list to tick.
export function taskBullet(line) {
  return '- ' + line.replace(/^\s*- \[[ xX]\] /, '').replace(/\s*➕\s*\d{4}-\d{2}-\d{2}/gu, '').trim()
}

// What identifies a task across copies: its words before the first Tasks emoji, without "(overdue)",
// in lower case. "- [ ] Book the room 📅 2026-11-20 (overdue)" and "- [x] Book the room ➕ 2026-11-01" match.
const TASK_EMOJI = /[\u{1F4C5}➕✅⏳\u{1F6EB}\u{1F501}⏫\u{1F53C}\u{1F53D}\u{1F53A}❌]/u
export function taskKey(line) {
  return line
    .replace(/^\s*[-*] (\[[ xX]\] )?/, '')
    .split(TASK_EMOJI)[0]
    .replace(/\(overdue\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

// Every task line in TASKS.md, open and done, by key. An open task wins over a done one with the same words.
export function taskKeys() {
  const file = path.join(ROOT, 'TASKS.md')
  const keys = new Map()
  if (!fs.existsSync(file)) return keys
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*- \[([ xX])\] /.exec(line)
    if (!m) continue
    const key = taskKey(line)
    if (!key) continue
    const open = m[1] === ' '
    if (!keys.has(key) || open) keys.set(key, { open, line })
  }
  return keys
}

// Checkbox lines in daily notes that copy a TASKS.md task. kind is 'open' (an unticked copy),
// 'done' (ticked, and done in TASKS.md too) or 'ticked-open' (ticked here, still open in TASKS.md).
// Checkboxes the user wrote that match no task are theirs and are left out. Fenced code is skipped.
export function dailyTaskCopies(notes = listNotes(), keys = taskKeys()) {
  const out = []
  for (const n of notes.filter((x) => x.folder === DAILY_DIR)) {
    const lines = fs.readFileSync(path.join(ROOT, n.path), 'utf8').split('\n')
    let fence = null
    lines.forEach((line, i) => {
      const f = /^\s*(```|~~~)/.exec(line)
      if (f) {
        if (!fence) fence = f[1]
        else if (f[1] === fence) fence = null
        return
      }
      if (fence) return
      const m = /^(\s*)- \[([ xX])\] /.exec(line)
      if (!m) return
      const key = taskKey(line)
      // start-day adds "(Heading)" after a task from a heading that is no project.
      const twin = keys.get(key) || keys.get(key.replace(/\s*\([^)]*\)$/, ''))
      if (!twin) return
      const ticked = m[2] !== ' '
      out.push({ path: n.path, index: i, line, kind: !ticked ? 'open' : twin.open ? 'ticked-open' : 'done' })
    })
  }
  return out
}

// The ### headings in TASKS.md, in order, with the project each one names.
// A heading names a project by its display name or section; "General" (or no heading) is no project.
export function taskHeadings() {
  const file = path.join(ROOT, 'TASKS.md')
  if (!fs.existsSync(file)) return []
  const out = []
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^###\s+(.+?)\s*$/.exec(line)
    if (m) out.push(m[1])
  }
  return out
}

// Every open task, { line, due, heading, project }. heading is the ### heading it sits under
// (General when none); project is that project's section, or null for General or an unknown heading.
export function listTasks(brain = readBrain()) {
  const file = path.join(ROOT, 'TASKS.md')
  if (!fs.existsSync(file)) return []
  const out = []
  let heading = GENERAL
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (/^##\s/.test(line) && !/^###/.test(line)) {
      heading = GENERAL
      continue
    }
    const h = /^###\s+(.+?)\s*$/.exec(line)
    if (h) {
      const p = findProject(brain, h[1])
      heading = p ? projectName(p) : h[1].toLowerCase() === GENERAL.toLowerCase() ? GENERAL : h[1]
      continue
    }
    if (!/^- \[ \] /.test(line)) continue
    const p = heading === GENERAL ? null : findProject(brain, heading)
    out.push({ line, due: dueDate(line), heading, project: p ? p.section : null })
  }
  return out
}

// Earliest due date first, undated last, file order otherwise. The same every run, so INDEX.md stays stable.
export function byDue(a, b) {
  if (a.due && b.due) return a.due.localeCompare(b.due)
  return a.due ? -1 : b.due ? 1 : 0
}

// Open tasks grouped for display: General, then each project in brain.json order, then any other heading.
export function groupTasks(brain, tasks) {
  const groups = [{ name: GENERAL, project: null, tasks: [] }]
  for (const p of brain.projects) groups.push({ name: projectName(p), project: p, tasks: [] })
  for (const t of tasks) {
    let g = groups.find((x) => x.name === t.heading)
    if (!g) {
      g = { name: t.heading, project: null, tasks: [] }
      groups.push(g)
    }
    g.tasks.push(t)
  }
  for (const g of groups) g.tasks = g.tasks.map((t, i) => ({ ...t, i })).sort((a, b) => byDue(a, b) || a.i - b.i)
  return groups
}

// True when the folder holds meeting transcripts: they get one line in INDEX.md, not a row each.
export function isTranscriptFolder(subfolder) {
  return subfolder.split('/').includes('transcripts')
}

// INDEX.md grows with every note, and an agent reads it first. Once the whole file would pass this
// size, each section's notes move to a file of their own in index/, and INDEX.md keeps the map:
// the projects, the open tasks, one line per section and the newest notes. brain.json can set
// "index_split_kb" to change the size for one brain.
export const INDEX_DIR = 'index'
export const INDEX_SPLIT_KB = 32
// How many daily notes INDEX.md lists, and how many index/daily.md lists once the index is split.
export const DAILY_IN_INDEX = 30
export const DAILY_IN_DAILY_INDEX = 90
export const NEWEST_IN_INDEX = 20
// The line every file in index/ carries, so the script only ever removes files it wrote.
export const INDEX_MARK = 'Built by node scripts/index.mjs from the notes. Do not edit it by hand.'
const STRAY_INDEX = '_not-in-a-section'

export function indexSplitBytes(brain = readBrain()) {
  const kb = Number(brain.index_split_kb)
  return Math.round((Number.isFinite(kb) && kb > 0 ? kb : INDEX_SPLIT_KB) * 1024)
}

// Where a section's own index lives once the index is split, from the brain folder.
export function sectionIndexPath(section) {
  return INDEX_DIR + '/' + section + '.md'
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many)

function noteTable(list) {
  const out = ['| Title | Path | Summary |', '|-------|------|---------|']
  for (const n of list) out.push('| ' + cell(noteTitle(n)) + ' | ' + n.path + ' | ' + cell(n.data && n.data.summary) + ' |')
  out.push('')
  return out
}

function latestUpdate(list) {
  const dates = list.map((n) => String((n.data && n.data.updated) || '')).filter((d) => DATE_ONLY.test(d)).sort()
  return dates.length ? dates[dates.length - 1] : ''
}

// The notes of one section, as INDEX.md lists them: a table, or one per subfolder in a project.
// sub is the heading level for a project's subfolders.
// full lists an archived project's notes too, under a read-only line (a section index has room for them).
function sectionBody(brain, section, list, sub, full = false) {
  const out = []
  const p = projectFor(brain, section)
  if (p && isArchived(p) && full && list.length) out.push('_Archived: read only. Its notes stay as they were._', '')
  else if (p && isArchived(p)) return ['_Archived. ' + plural(list.length, 'note', 'notes') + ' in sections/' + section + '/._', '']
  if (!list.length) return ['_No notes yet._', '']
  if (!p) return noteTable(list)
  const subfolders = [...new Set(list.map((n) => n.subfolder))].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)))
  for (const s of subfolders) {
    const inSub = list.filter((n) => n.subfolder === s)
    if (isTranscriptFolder(s)) {
      out.push('_' + plural(inSub.length, 'transcript', 'transcripts') + ' in ' + s + '/._', '')
      continue
    }
    if (s) out.push(sub + ' ' + s, '')
    out.push(...noteTable(inSub))
  }
  return out
}

// Every section in INDEX.md order: shared sections, then projects, then notes in no known section.
function indexSections(brain, sectionNotes) {
  const projectSections = new Set(brain.projects.map((p) => p.section))
  const out = []
  for (const s of brain.sections) if (!projectSections.has(s)) out.push({ section: s, project: null, notes: sectionNotes.filter((n) => n.folder === s) })
  for (const p of brain.projects) {
    if (!brain.sections.includes(p.section)) continue
    out.push({ section: p.section, project: p, notes: sectionNotes.filter((n) => n.folder === p.section) })
  }
  const stray = sectionNotes.filter((n) => !brain.sections.includes(n.folder))
  if (stray.length) out.push({ section: null, project: null, notes: stray })
  return out
}

function indexHeading(s) {
  if (!s.section) return 'Not in a known section'
  return s.project ? 'Project: ' + projectName(s.project) + ' (' + s.section + ')' : s.section
}

// Every index file, built from the files alone, so running it twice gives the same text:
// { split, files } where files maps a path from the brain folder to its text. INDEX.md is always
// there; index/<section>.md and index/daily.md only once the index is split.
export function buildIndexes() {
  const brain = readBrain()
  const notes = listNotes()
  const sectionNotes = notes.filter((n) => n.folder !== DAILY_DIR)
  const dailyDate = (n) => String((n.data && (n.data.created || n.data.updated)) || '')
  const daily = notes
    .filter((n) => n.folder === DAILY_DIR)
    .sort((a, b) => dailyDate(b).localeCompare(dailyDate(a)) || b.path.localeCompare(a.path))
  const updated = latestUpdate(notes) || String(brain.ejected_at || '').slice(0, 10)
  const sections = indexSections(brain, sectionNotes)
  const tasks = listTasks(brain)

  const head = (howTo) => {
    const out = []
    out.push('# Brain: ' + brain.name, '')
    out.push('> ' + plural(notes.length, 'note', 'notes') + ' in ' + plural(brain.sections.length, 'section', 'sections') + '. Updated ' + updated + '.')
    out.push('> Purpose: ' + brain.purpose, '')
    out.push('## How to use this brain', '')
    out.push(howTo, '')
    if (brain.projects.length) {
      out.push('## Projects', '')
      out.push('| Project | Section | Status | Notes | Open tasks |', '|---------|---------|--------|-------|------------|')
      for (const p of brain.projects) {
        const count = sectionNotes.filter((n) => n.folder === p.section).length
        const open = tasks.filter((t) => t.project === p.section).length
        out.push('| ' + cell(projectName(p)) + ' | ' + p.section + ' | ' + (p.status || 'active') + ' | ' + count + ' | ' + open + ' |')
      }
      out.push('')
    }
    out.push('## Open Tasks', '')
    if (!brain.projects.length) {
      out.push(...(tasks.length ? tasks.map((t) => taskBullet(t.line)) : ['None.']), '')
    } else {
      if (!tasks.length) out.push('None.', '')
      for (const g of groupTasks(brain, tasks)) {
        if (!g.tasks.length) continue
        out.push('### ' + g.name, '', ...g.tasks.map((t) => taskBullet(t.line)), '')
      }
    }
    return out
  }

  const themes = () => {
    const counts = new Map()
    for (const n of notes) {
      const tags = n.data && Array.isArray(n.data.tags) ? n.data.tags : []
      for (const t of tags) counts.set(t, (counts.get(t) || 0) + 1)
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 15)
    return ['## Key Themes', '', ...(top.length ? top.map(([t, c]) => '- ' + t + ' (' + c + ')') : ['None yet.'])]
  }

  const dailyTable = (limit) => {
    if (!daily.length) return ['_No daily notes yet._', '']
    const out = noteTable(daily.slice(0, limit))
    if (daily.length > limit) {
      out.pop()
      out.push('', '_' + (daily.length - limit) + ' older daily notes are in daily/._', '')
    }
    return out
  }

  // One file, every note in it.
  const single = head('Read this file first. Open the notes below that match the question and answer from them. After you add or change a note, update this file, or run: node scripts/index.mjs')
  single.push('## Manifest', '')
  for (const s of sections) single.push('### ' + indexHeading(s), '', ...sectionBody(brain, s.section, s.notes, '####'))
  single.push('### daily', '', ...dailyTable(DAILY_IN_INDEX))
  single.push(...themes())
  const singleText = single.join('\n') + '\n'
  if (Buffer.byteLength(singleText, 'utf8') <= indexSplitBytes(brain)) return { split: false, files: new Map([['INDEX.md', singleText]]) }

  // Split: INDEX.md keeps the map, and each section's notes go in index/<section>.md.
  const files = new Map()
  const mark = (line) => ['> ' + line, '> ' + INDEX_MARK + ' Paths are from the brain folder. [INDEX.md](../INDEX.md) has the open tasks and every section.', '']
  const rows = []
  for (const s of sections) {
    const file = s.section ? sectionIndexPath(s.section) : INDEX_DIR + '/' + STRAY_INDEX + '.md'
    const where = s.section ? 'sections/' + s.section + '/' : 'folders that are not a section in brain.json'
    const text = [
      '# Index: ' + indexHeading(s).replace(/^Project: /, ''),
      '',
      ...mark('Brain: ' + brain.name + '. ' + plural(s.notes.length, 'note', 'notes') + ' in ' + where + '.' + (latestUpdate(s.notes) ? ' Updated ' + latestUpdate(s.notes) + '.' : '')),
      ...sectionBody(brain, s.section, s.notes, '##', true),
    ]
    files.set(file, text.join('\n').replace(/\n+$/, '') + '\n')
    const name = s.section ? s.section + (s.project ? ' (project' + (isArchived(s.project) ? ', archived' : '') + ')' : '') : 'not in a known section'
    rows.push('| ' + cell(name) + ' | ' + s.notes.length + ' | ' + (latestUpdate(s.notes) || '-') + ' | [' + file + '](' + file + ') |')
  }
  const dailyFile = INDEX_DIR + '/daily.md'
  files.set(dailyFile, ['# Index: daily', '', ...mark('Brain: ' + brain.name + '. ' + plural(daily.length, 'daily note', 'daily notes') + ' in daily/, newest first.'), ...dailyTable(DAILY_IN_DAILY_INDEX)].join('\n').replace(/\n+$/, '') + '\n')
  rows.push('| daily | ' + daily.length + ' | ' + (daily.length ? dailyDate(daily[0]).slice(0, 10) || '-' : '-') + ' | [' + dailyFile + '](' + dailyFile + ') |')

  const map = head(
    'Read this file first. This brain is large, so each section lists its notes in a file of its own in `index/`. Pick the sections that match the question from the Sections table below, open their index files, then open the notes they point to and answer from them. After you add or change a note, run: node scripts/index.mjs (it rebuilds this file and the files in `index/`; do not edit them by hand).'
  )
  map.push('## Sections', '', '| Section | Notes | Updated | Index |', '|---------|-------|---------|-------|', ...rows, '')
  map.push('## Newest notes', '')
  const archived = new Set(brain.projects.filter(isArchived).map((p) => p.section))
  const newest = sectionNotes
    .filter((n) => !archived.has(n.folder))
    .sort((a, b) => String((b.data && b.data.updated) || '').localeCompare(String((a.data && a.data.updated) || '')) || a.path.localeCompare(b.path))
    .slice(0, NEWEST_IN_INDEX)
  if (!newest.length) map.push('_No notes yet._', '')
  else {
    map.push('| Title | Path | Updated | Summary |', '|-------|------|---------|---------|')
    for (const n of newest) map.push('| ' + cell(noteTitle(n)) + ' | ' + n.path + ' | ' + cell(n.data && n.data.updated) + ' | ' + cell(n.data && n.data.summary) + ' |')
    map.push('')
  }
  map.push(...themes())
  files.set('INDEX.md', map.join('\n') + '\n')
  return { split: true, files: new Map([['INDEX.md', files.get('INDEX.md')], ...[...files].filter(([k]) => k !== 'INDEX.md')]) }
}

// INDEX.md alone, as buildIndexes() makes it.
export function buildIndex() {
  return buildIndexes().files.get('INDEX.md')
}

// Files in index/ that this script wrote and that the current notes no longer call for.
export function staleIndexFiles(files = buildIndexes().files) {
  const dir = path.join(ROOT, INDEX_DIR)
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md'))
    .map((e) => INDEX_DIR + '/' + e.name)
    .filter((rel) => !files.has(rel) && fs.readFileSync(path.join(ROOT, rel), 'utf8').includes(INDEX_MARK))
    .sort()
}

export function writeIndex() {
  const { files } = buildIndexes()
  for (const [rel, text] of files) {
    const full = path.join(ROOT, rel)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    if (!fs.existsSync(full) || fs.readFileSync(full, 'utf8') !== text) fs.writeFileSync(full, text)
  }
  // Take away the section indexes this script wrote before and no longer needs. Anything else in index/ stays.
  for (const rel of staleIndexFiles(files)) fs.unlinkSync(path.join(ROOT, rel))
  const dir = path.join(ROOT, INDEX_DIR)
  if (fs.existsSync(dir) && !fs.readdirSync(dir).length) fs.rmdirSync(dir)
  // AGENTS.md repeats a few things from brain.json; keep them in step whenever the index is rebuilt.
  const agents = syncAgents()
  if (agents.changed.length) console.log('AGENTS.md updated from brain.json: ' + agents.changed.join(', ') + '.')
  return files.get('INDEX.md')
}

// The parts of AGENTS.md (and .github/copilot-instructions.md) that come from brain.json: the name, the
// purpose, the sections, the projects, the skill list and the scheduled task's name. Everything else in
// those files is the user's and is never touched. Each part is found by its shape; a part that isn't
// there (the user rewrote it) is reported in `missing` and left alone.
const SKILL_LABELS = {
  'file-a-note': 'File a note',
  'answer-from-brain': 'Answer from the brain',
  'daily-note': 'Daily note',
  'log-a-meeting': 'Log a meeting',
  'log-a-transcript': 'Log a transcript',
  tasks: 'Tasks',
  'weekly-rollup': 'Weekly rollup',
  'summarize-section': 'Summarize a section',
  'tidy-brain': 'Tidy the brain',
  projects: 'Projects',
  'upgrade-brain': 'Upgrade the brain',
}
const SKILL_PATHS = {
  all: '.github/skills/{s}/SKILL.md',
  copilot: '.github/skills/{s}/SKILL.md',
  'claude-code': '.claude/skills/{s}/SKILL.md',
  cursor: '.cursor/rules/{s}.mdc',
  codex: 'skills/{s}/SKILL.md',
}
const SKILL_LINE = /^- \*\*(.+?)\*\*: `([^`]+)`\s*$/
const SECTIONS_LINE = /^Sections \(from `brain\.json`\): .*?\.(?= |$)/
const PROJECTS_LINE = /^Projects \(from `brain\.json`\): /

function sectionRange(lines, heading) {
  const start = lines.findIndex((l) => l.trim() === heading)
  if (start < 0) return null
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l))
  if (end < 0) end = lines.length
  return [start + 1, end]
}

export function agentsText(text, brain = readBrain()) {
  const lines = text.split('\n')
  const changed = []
  const missing = []
  const set = (i, line, part) => {
    if (lines[i] !== line) {
      lines[i] = line
      if (!changed.includes(part)) changed.push(part)
    }
  }
  const name = String(brain.name || '').trim()

  // # <name> brain
  const h1 = lines.findIndex((l) => /^# .+ brain\s*$/.test(l))
  if (h1 >= 0 && name) set(h1, '# ' + name + ' brain', 'name')
  else if (name) missing.push('name')

  // The purpose, quoted under "What this brain is for".
  const what = sectionRange(lines, '## What this brain is for')
  const q = what ? lines.findIndex((l, i) => i >= what[0] && i < what[1] && l.startsWith('>')) : -1
  if (q >= 0 && brain.purpose) {
    let end = q
    while (end + 1 < lines.length && lines[end + 1].startsWith('>')) end++
    const want = String(brain.purpose).trim().split(/\r?\n/).map((l) => ('> ' + l).trimEnd())
    if (lines.slice(q, end + 1).join('\n') !== want.join('\n')) {
      lines.splice(q, end - q + 1, ...want)
      changed.push('purpose')
    }
  } else if (brain.purpose) missing.push('purpose')

  // Sections (from `brain.json`): `a`, `b`. ...
  const sec = lines.findIndex((l) => SECTIONS_LINE.test(l))
  if (sec >= 0) {
    const list = brain.sections.map((x) => '`' + x + '`').join(', ')
    set(sec, lines[sec].replace(SECTIONS_LINE, 'Sections (from `brain.json`): ' + list + '.'), 'sections')
  } else missing.push('sections')

  // Projects (from `brain.json`): ..., a paragraph of its own after the sections line, only when there are projects.
  const pro = lines.findIndex((l) => PROJECTS_LINE.test(l))
  if (brain.projects.length) {
    const want = 'Projects (from `brain.json`): ' + brain.projects.map((p) => projectName(p) + ' (`' + p.section + '`' + (isArchived(p) ? ', archived' : '') + ')').join(', ') + '.'
    if (pro >= 0) set(pro, want, 'projects')
    else if (sec >= 0) {
      lines.splice(sec + 1, 0, '', want)
      changed.push('projects')
    } else missing.push('projects')
  } else if (pro >= 0) {
    lines.splice(lines[pro - 1] === '' ? pro - 1 : pro, lines[pro - 1] === '' ? 2 : 1)
    changed.push('projects')
  }

  // The skill list under "## Skills": one line per skill in brain.json.
  const sk = sectionRange(lines, '## Skills')
  const first = sk ? lines.findIndex((l, i) => i >= sk[0] && i < sk[1] && SKILL_LINE.test(l)) : -1
  const skills = Array.isArray(brain.skills) ? brain.skills : []
  if (first >= 0 && skills.length) {
    let last = first
    while (last + 1 < lines.length && SKILL_LINE.test(lines[last + 1])) last++
    const existing = lines.slice(first, last + 1).map((l) => {
      const m = SKILL_LINE.exec(l)
      const slug = skills.find((x) => m[2].includes('/' + x + '/') || m[2].endsWith('/' + x + '.mdc'))
      return { slug, label: m[1], path: m[2] }
    })
    // Keep the path style the file already uses; otherwise go by the agent the brain was made for.
    const sample = existing.find((e) => e.slug)
    const template = sample ? sample.path.replace(sample.slug, '{s}') : SKILL_PATHS[brain.agent] || SKILL_PATHS.all
    const label = (x) => {
      const e = existing.find((y) => y.slug === x)
      return e ? e.label : SKILL_LABELS[x] || x.charAt(0).toUpperCase() + x.slice(1).replace(/-/g, ' ')
    }
    // The order the file has, then any new skill in brain.json order.
    const order = [...existing.map((e) => e.slug).filter((x) => x && skills.includes(x)), ...skills.filter((x) => !existing.some((e) => e.slug === x))]
    const want = [...new Set(order)].map((x) => '- **' + label(x) + '**: `' + template.replace('{s}', x) + '`')
    if (lines.slice(first, last + 1).join('\n') !== want.join('\n')) {
      lines.splice(first, last - first + 1, ...want)
      changed.push('skills')
    }
  } else if (skills.length) missing.push('skills')

  // The scheduled task's name in "Start the day".
  for (let i = 0; i < lines.length; i++) {
    if (/\/TN "[^"]* brain start day"/.test(lines[i]) && name) set(i, lines[i].replace(/\/TN "[^"]* brain start day"/, '/TN "' + name + ' brain start day"'), 'scheduled task')
  }

  return { text: lines.join('\n'), changed, missing }
}

export function syncAgents({ write = true } = {}) {
  const brain = readBrain()
  const changed = []
  const missing = []
  const file = path.join(ROOT, 'AGENTS.md')
  if (fs.existsSync(file)) {
    const before = fs.readFileSync(file, 'utf8')
    const r = agentsText(before, brain)
    changed.push(...r.changed)
    missing.push(...r.missing)
    if (write && r.text !== before) fs.writeFileSync(file, r.text)
  } else missing.push('AGENTS.md')
  // Copilot's instructions open with the same "# <name> brain" heading.
  const copilot = path.join(ROOT, '.github', 'copilot-instructions.md')
  if (fs.existsSync(copilot) && brain.name) {
    const before = fs.readFileSync(copilot, 'utf8')
    const after = before.replace(/^# .+ brain[ \t]*$/m, '# ' + String(brain.name).trim() + ' brain')
    if (after !== before) {
      if (!changed.includes('name')) changed.push('name')
      if (write) fs.writeFileSync(copilot, after)
    }
  }
  return { changed, missing }
}
