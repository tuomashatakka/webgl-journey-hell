# Design system

Small on purpose: tokens, a handful of rules, and the tooling that enforces them. If a rule is not enforced by a tool, it is a convention and is marked as one.

## Code

| rule | enforced by |
| --- | --- |
| Follow the shared lint config (`@tuomashatakka/eslint-config`): no semicolons, single quotes, a space before function parens, aligned assignments, ordered top-level definitions | `bun run lint` (0 errors; warnings are style debt, fix when touching a file) |
| No dead code: no unused file, export, type, dependency or local | `knip`, `tsc` (`noUnusedLocals`) |
| No barrel files: no `index.ts`, no `export *`; import from the defining module | `no-restricted-syntax` (`ExportAllDeclaration`) in `eslint.config.mjs` |
| `src/packages/**` never imports react, react-dom, next or `𐔆/*` | `no-restricted-imports` in `eslint.config.mjs` |
| One config file: tunables go in `CONFIG`, content stays beside its owner | convention; boundary stated in `config.ts` |
| Package modules are addressed as `𐕣/<pkg>/<module>`, app code as `𐔆/<path>` | `tsconfig` paths (`𐕣/*`, `𐔆/*`) |
| Shaders and simulations that matter have a probe baseline | `tools/journey.mjs probe --bare --json` diffed byte for byte |
| Journey modules over about 600 lines are split by concern | convention |

### State and effects

* A component has no `useState`, `useEffect`, `useLayoutEffect` or `useReducer` (`*Provider.tsx` excepted). Put them in a hook named `use-<thing>.ts` in `src/hooks/`, or in a provider. `no-restricted-imports` enforces it.
* A hook does one job and returns what the view needs: `useOpening` (the opening flags), `useJourneyKeys` (the keyboard), `useTooltip`, `useDialogFocus`, `useMounted`, `useSampled` (a slow readout), `useAssetCanvas`, `useJourneyRuntime`.
* `useEffect` is for subscribing to something outside React (a listener, an interval, a ResizeObserver) and must return its cleanup. If an effect only derives a value, compute the value instead.
* `useLatestRef` mirrors a changing value for long-lived callbacks (the engine is created once and reads settings through a ref).
* Per-frame data never goes through `setState`.
* Data flows one way: inputs go into the engine through its host, results come back through callbacks (see `docs/architecture.md`).

### Naming

* Files: `camelCase.ts` for modules in packages and journeys, `PascalCase.tsx` for components, `use-kebab-case.ts` for hooks, `kebab-case` for folders and assets.
* Journey slugs are kebab-case and are the folder name, the route and the catalog key.
* GLSL constants mirror their TS source (`${...}` interpolation), never a second hand-copied number.

## UI

### Tokens (`src/app/styles/base.css`, `:root`)

| token | value | use |
| --- | --- | --- |
| `--signal` | `#00ffaa` | the UI's own green: labels, readouts, focus rings |
| `--accent` | per journey | set inline by the shell from the journey's meta; the index tints the room with it |
| `--violet` | `#c9b6ff` | selection: the checked option, a lit control |
| `--ink` | `#f2f1f6` | text on a panel |
| `--panel`, `--panel-deep` | `#1a1e24`, `#15181f` | surfaces |
| `--line` | `#2d3139` | hairlines and control borders |
| `--hud-row` | `84px` | height reserved for the bottom transport row |
| `--font-ui` | Montserrat Light (300), self-hosted from `src/app/fonts/` | the only typeface, light throughout, no bold; the canvases set type in `CONFIG.ui.typeface` |
| `--black`, `--white`, `--sheet`, `--asset-ground`, `--mint`, `--mint-ink` | `#000`, `#fff`, `#0d0e12`, `#25242a`, `#9dffd4`, `#021` | neutrals and the index's highlight; the only place these literals are written is here |

Add a token before adding a literal colour: `stylelint` (`color-no-hex`, `bun run lint:css`) rejects a hex literal in any stylesheet but `base.css`. Spacing is multiples of 4 px; the HUD uses 8, 12, 18.

### Stylesheets (`src/app/styles/`)

One file per concern, imported in cascade order by `layout.tsx`: `base` (page, canvas, title card, loader), `debug`, `settings` (the panel), `index` (the CRT room), `toolbar`, `transport` (the deck, fullscreen), `broadcast` (the channel and the way on), `assets`. A class or id exists in CSS if and only if a component uses it; there are no orphaned stylesheets.

### Components

| component | role |
| --- | --- |
| `JourneyRoute`, `JourneyShell` | the journey page: loads the journey by slug, then canvas, HUD, overlays |
| `Broadcast` | the whole night: each programme in a `JourneyShell`, the channel it is on, and the way on (`use-broadcast`) |
| `JourneyTransport` | the tape deck; chapters, laps, scrubbing |
| `JourneyLoader`, `GlitchTitle` | the opening: the bar, the title card, section headings (small type, wide tracking; every journey's label normalised to the place's name over "SECTOR x / ITERATION y": the label's own section number where it gives one, else the marks' index + 1, and the marks' lap + 1; a journey that counts hours, `numbering: 'HOUR'`, has no tagline: its hour is a pre-title above the name, `at VIIth hour` in roman, `pretitleText`, in the same small type and drawn as written, and never part of the title) |
| `SettingsProvider` | graphics settings state, persisted |
| `JourneyToolbar`, `ToolbarButton` | the top bar and its icon buttons with tooltips |
| `SettingsButton`, `SettingsView` | the settings panel (an aside over a backdrop) and its trigger |
| `JourneyKeys`, `JourneyRuntimeContext` | the keyboard, and the runtime for everything under the shell |
| `CrtIndex` | the index: a CRT in a dark room, one journey per channel, a menu of all of them (`hooks/use-crt-room`, `packages/web/crtRoom`) |
| `AssetBrowser` | the Δ page |
| `JourneyDebugPanel` | the `?debug=1` overlay |

### Chrome rules

* The toolbar is at the top. Its buttons are icon-only inline SVG (`lucide-react` renders inline SVG, never an icon font), each with an `aria-label` and a tooltip; add a control by adding a `ToolbarButton`, not by writing a new absolutely positioned button.
* A modal panel is an `<aside role="dialog" aria-modal>` over a fixed backdrop, portalled to the body, with its focus contract from `use-dialog-focus`.
* Components under the journey shell read the runtime from `JourneyRuntimeContext` instead of taking it as props.

* All chrome carries the `hud` class: it fades in fullscreen (until the pointer moves: `data-awake`) and under `?hud=0`, and takes no pointer events while hidden.
* Controls are real `<button>` and `<a>` elements, with an accessible name, a visible `:focus-visible` ring and a hit area a finger can reach.
* Fullscreen is the picture alone; keyboard focus brings a control back; Esc brings everything back.

## Tooling that gives the rules teeth

* `no-restricted-imports` and `no-restricted-syntax` in `eslint.config.mjs`: react, react-dom, next and `𐔆/*` out of `src/packages/**`; `useState`, `useEffect`, `useLayoutEffect`, `useReducer` out of `src/components/**` (`*Provider.tsx` excepted); `export *` everywhere; `Math.random`, `Date.now` and `performance.now` in simulation files (`kinematics*`, `physics*`, `route*`, `timeline*`).
* `stylelint` (`bun run lint:css`): `color-no-hex` everywhere but `base.css`.
* `tools/docs-paths.ts` (in `bun run check`): every repo path that `docs/`, `README.md`, `AGENTS.md` and `gotchas.md` name, and every `𐕣/<pkg>/<module>`, must exist.

Still a convention: a CI step running `bun run check` and `probe --bare --json` against a committed baseline.
