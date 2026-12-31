// Run this brain's own checks: each scripts/checks/<name>.mjs exports a function that gets { root, brain, notes, tasks }
// and returns a list of problems. They come from lessons (the learn-from-corrections skill), and an upgrade never
// touches them. validate.mjs, index.mjs and new-note.mjs call this, so a mistake shows up right after the write.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { ROOT, readBrain, listNotes, listTasks } from './lib.mjs'

// { warnings: what the checks found, errors: checks that failed to run }
export async function runChecks() {
  const out = { warnings: [], errors: [] }
  const dir = path.join(ROOT, 'scripts', 'checks')
  if (!fs.existsSync(dir)) return out
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.mjs')).sort()) {
    const rel = 'scripts/checks/' + f
    try {
      const brain = readBrain()
      const check = (await import(pathToFileURL(path.join(dir, f)).href)).default
      for (const problem of (await check({ root: ROOT, brain, notes: listNotes(), tasks: listTasks(brain) })) || []) out.warnings.push(rel + ': ' + problem)
    } catch (e) {
      out.errors.push(rel + ': the check itself failed (' + e.message + ')')
    }
  }
  return out
}

export async function printChecks() {
  const { warnings, errors } = await runChecks()
  for (const e of errors) console.log('ERROR ' + e)
  for (const w of warnings) console.log('WARN  ' + w)
}
