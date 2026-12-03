// `wjh new` keeps working: the scaffold is written into a copy of the repository
// and that copy is typechecked and linted, and its contract test is run. An
// interface change (a simulation that must snapshot, a program that must take
// its chunks) fails here, not in the next person's scaffold.
//
// The copy holds src/, the configs and the next-env declarations; node_modules
// and assets/ are links to the repository's own, so the copy costs little.

import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { scaffold } from './commands/new.ts'
import { journeyFiles, namesOf } from './scaffold.ts'


const REPO    = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SLUG    = 'wjh-test-journey'
const TIMEOUT = 900_000

/** The repository's files a scaffolded copy needs to typecheck and run its contract test. */
const COPIED = [ 'src', 'tsconfig.json', 'package.json', 'next-env.d.ts', 'eslint.config.mjs' ]
const LINKED = [ 'node_modules', 'assets' ]

function copyOf () {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'wjh-scaffold-'))
  for (const name of COPIED)
    cpSync(path.join(REPO, name), path.join(dir, name), { recursive: true })
  for (const name of LINKED)
    symlinkSync(path.join(REPO, name), path.join(dir, name))
  return dir
}

describe('the scaffold templates', () => {
  test('the simulation snapshots and restores, and the shader is a program', () => {
    const files = journeyFiles(namesOf(SLUG, 'WJH TEST'))
    expect(files['kinematics.ts']).toContain('JourneySimulation<WalkState, WalkView>')
    expect(files['kinematics.ts']).toContain('snapshot: () =>')
    expect(files['kinematics.ts']).toContain('restore (saved)')
    expect(files['shader.ts']).toContain('program({')
  })
})

describe('a scaffolded journey in a copy of the repository', () => {
  test('typechecks, lints, and passes the contract test', () => {
    const copy = copyOf()
    try {
      scaffold(copy, SLUG, 'WJH TEST', { poster: false, lint: true })

      const tsc = spawnSync(path.join(REPO, 'node_modules/.bin/tsc'), [ '--noEmit', '-p', path.join(copy, 'tsconfig.json') ], { cwd: copy, encoding: 'utf8' })
      expect(tsc.stdout + tsc.stderr).toBe('')
      expect(tsc.status).toBe(0)

      // A JUnit report names every case, so the assertions are about the scaffold's own cases.
      const report   = path.join(copy, 'contract.xml')
      const contract = spawnSync('bun', [ 'test', 'src/journeys/contract.test.mjs', '--reporter=junit', `--reporter-outfile=${report}` ], { cwd: copy, encoding: 'utf8' })
      expect(contract.status, (contract.stdout + contract.stderr).slice(-3000)).toBe(0)

      // The scaffold's own suite: it ran, its cases are there, and none failed.
      const suite = readFileSync(report, 'utf8').split(`<testsuite name="${SLUG}"`)[1]?.split('</testsuite>')[0] ?? ''
      expect(suite).toContain('failures="0"')
      expect(suite).toContain('marks stay in range and move forward')
      expect(suite).toContain('a seek through snapshots is a seek from zero')
    }
    finally {
      rmSync(copy, { recursive: true, force: true })
    }
  }, TIMEOUT)
})
