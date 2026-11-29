// Every journey folder is a whole journey: its code, its metadata, the landing
// page's preview, its entries in the catalog and the loader, its poster and its
// spec. A journey missing one of these builds and runs and is still wrong
// somewhere the site reads it, so this checks the set for every folder at once
// (docs/adding-a-journey.md is the list these checks come from).

import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONFIG } from '𑁦/config/config'
import { JOURNEYS } from './catalog'
import { loadJourney } from './load'


const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../..')

const FOLDERS = readdirSync(HERE).filter(name => statSync(path.join(HERE, name)).isDirectory()).sort()

const SHOTS = new Set(CONFIG.tools.posters.shots.map(s => s.slug))

describe('journey folders', () => {
  test('there is at least one journey folder', () => {
    expect(FOLDERS.length).toBeGreaterThan(0)
  })

  test('every journey folder is in the catalog, and every catalog entry has a folder', () => {
    const catalog = JOURNEYS.map(j => j.slug).sort()
    expect(FOLDERS).toEqual(catalog)
  })

  for (const slug of FOLDERS) {
    describe(slug, () => {
      const dir = path.join(HERE, slug)

      test('has journey.ts and meta.ts', () => {
        expect(existsSync(path.join(dir, 'journey.ts'))).toBe(true)
        expect(existsSync(path.join(dir, 'meta.ts'))).toBe(true)
      })

      test('has a preview: a preview.ts or a preview in its meta', () => {
        const meta = readFileSync(path.join(dir, 'meta.ts'), 'utf8')
        expect(existsSync(path.join(dir, 'preview.ts')) || /\bpreview\s*:/.test(meta)).toBe(true)
      })

      test('has a catalog entry with a meta preview', () => {
        const entry = JOURNEYS.find(j => j.slug === slug)
        expect(entry).toBeDefined()
        expect(typeof entry.preview).toBe('string')
      })

      test('has a loader entry that loads a definition', async () => {
        expect(await loadJourney(slug)).not.toBeNull()
      })

      test('has a poster at assets/posters/<slug>.jpg', () => {
        expect(existsSync(path.join(ROOT, 'assets/posters', `${slug}.jpg`))).toBe(true)
      })

      test('has a spec at docs/journeys/<slug>.md', () => {
        expect(existsSync(path.join(ROOT, 'docs/journeys', `${slug}.md`))).toBe(true)
      })

      test('has a poster shot in CONFIG.tools.posters.shots', () => {
        expect(SHOTS.has(slug)).toBe(true)
      })
    })
  }
})
