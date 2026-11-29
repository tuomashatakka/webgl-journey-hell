import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** The repository root: tools/wjh sits two levels below it. */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
