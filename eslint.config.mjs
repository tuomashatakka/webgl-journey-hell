import shared from '@tuomashatakka/eslint-config'


/**
 * Effects live in src/hooks by design (AGENTS.md, "State"): each one is a
 * custom hook in a module of its own — exactly where prefer-no-use-effect
 * sends them. Flagging them there as well would only flag the remedy.
 */
const hooks = {
  files: [ 'src/hooks/**/*.ts' ],
  rules: { 'react-strict/prefer-no-use-effect': 'off' },
}

/**
 * Journey content — integrators, set dressing, mesh and audio-graph builders
 * under src/journeys — reads top to bottom as one authored sequence, and
 * splitting it into helpers to satisfy a branch count scatters the piece of
 * the world it describes. Everything shared (packages, hooks, components,
 * tools) keeps the house limits.
 */
const journeyContent = {
  files: [ 'src/journeys/**/*.ts' ],
  rules: {
    'complexity':     'off',
    'max-statements': 'off',
  },
}

/** No barrels: every import names the module that defines the symbol (design-system.md). */
const noExportAll = {
  selector: 'ExportAllDeclaration',
  message:  'No barrels: re-export from the defining module by name, never `export *` (docs/design-system.md).',
}

/**
 * The simulation is deterministic: the same inputs give the same frames, so a
 * probe can be diffed byte for byte and `?t=` can seek. Randomness comes from
 * 𑁦/math/rng and time from the simulation's own clock (gotchas.md, "Runtime").
 */
const clockAndRandom = [
  {
    selector: 'MemberExpression[object.name="Math"][property.name="random"]',
    message:  'Simulation is deterministic: use 𑁦/math/rng, never Math.random (gotchas.md).',
  },
  {
    selector: 'CallExpression[callee.object.name="Date"][callee.property.name="now"]',
    message:  'Simulation is deterministic: step on the simulation clock, never Date.now (gotchas.md).',
  },
  {
    selector: 'CallExpression[callee.object.name="performance"][callee.property.name="now"]',
    message:  'Simulation is deterministic: step on the simulation clock, never performance.now (gotchas.md).',
  },
]

/** src/packages is generic code: no React, no Next, no app modules (AGENTS.md, "Layers"). */
const packages = {
  files: [ 'src/packages/**/*.ts' ],
  rules: {
    'no-restricted-imports': [ 'error', {
      patterns: [{
        group:   [ 'react', 'react/*', 'react-dom', 'react-dom/*', 'next', 'next/*', '✦/*' ],
        message: 'src/packages is generic: no react, react-dom, next or app (✦) imports (AGENTS.md, "Layers").',
      }],
    }],
  },
}

/** Components render; state and effects live in src/hooks or a provider (AGENTS.md, "State"). */
const components = {
  files:   [ 'src/components/**/*.tsx' ],
  ignores: [ 'src/components/**/*Provider.tsx' ],
  rules:   {
    'no-restricted-imports': [ 'error', {
      paths: [{
        name:        'react',
        importNames: [ 'useState', 'useEffect', 'useLayoutEffect', 'useReducer' ],
        message:     'Components render. Move state and effects into a use-<thing> hook in src/hooks/ (or a *Provider.tsx).',
      }],
    }],
  },
}

const simulation = {
  files: [
    'src/journeys/**/kinematics*.ts',
    'src/journeys/**/kinematics/**/*.ts',
    'src/journeys/**/physics*.ts',
    'src/journeys/**/physics/**/*.ts',
    'src/journeys/**/route*.ts',
    'src/journeys/**/timeline*.ts',
  ],
  rules: {
    'no-restricted-syntax': [ 'error', noExportAll, ...clockAndRandom ],
  },
}

const barrels = {
  files: [ 'src/**/*.{ts,tsx,mjs}', 'tools/**/*.{ts,mjs}' ],
  rules: { 'no-restricted-syntax': [ 'error', noExportAll ]},
}

export default [ ...shared, hooks, journeyContent, packages, components, simulation, barrels ]
