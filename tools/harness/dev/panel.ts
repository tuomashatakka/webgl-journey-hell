// The dev panel: a vanilla-DOM control surface over one open journey. No React,
// and no state of its own that is not on screen or in the URL: every control
// asks the host for a change, the host writes the query, and the frame is drawn
// from the query, so the URL the panel shows always reproduces the canvas.
//
// Rows that are rebuilt (laps, sections, uniforms, defines) are rebuilt only
// when what they show changes, so a control the person is typing in survives
// the frames played under it.

import { CONFIG } from '𐕣/config/config'
import type { Description, Shown } from './core'
import type { Place } from '../places'

/** The query's values, as the controls show them. */
export interface PanelState {
  t:         number;
  heavy:     boolean;
  tier:      string;
  lod:       string;
  size:      string;
  build:     string;
  defines:   Record<string, string>;
  overrides: Record<string, string>;
}

/** What the controls ask of the host. */
interface PanelHandlers {
  scrub:      (t: number) => void;
  nudge:      (frames: number) => void;
  togglePlay: () => void;
  jump:       (place: Place | 'signal') => void;
  reseek:     () => void;
  set:        (key: string, value: string | null) => void;
  reset:      () => void;
  copy:       () => void;
}

export interface Panel {
  describe (description: Description): void;
  show (shown: Shown, state: PanelState, playing: boolean): void;
  note (text: string, kind?: 'info' | 'error'): void;
  status (text: string): void;
  repro (text: string): void;
}

type Child = Node | string | false | null | undefined

interface Component {
  range:  HTMLInputElement;
  number: HTMLInputElement;
  lo:     number;
  hi:     number;
}

/** A DOM node: `on*` keys are listeners, the properties below are set as properties, the rest attributes. */
function h (tag: string, attrs: Record<string, string | number | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement {
  const node = document.createElement(tag)
  for (const [ key, value ] of Object.entries(attrs))
    if (typeof value === 'function')
      node.addEventListener(key.slice(2), value)
    else if ([ 'value', 'checked', 'selected', 'disabled', 'min', 'max', 'step' ].includes(key))
      (node as unknown as Record<string, unknown>)[key] = value
    else
      node.setAttribute(key, String(value))
  node.append(...kids.filter((k): k is Node | string => k !== false && k !== null && k !== undefined))
  return node
}

/** The slider range of a uniform's component: [0, 1] for a unit value, else a span around it. */
function rangeOf (v: number): [ number, number ] {
  if (v >= 0 && v <= 1)
    return [ 0, 1 ]

  const span = Math.max(1, Math.abs(v))
  return [ v - span, v + span ]
}

export function createPanel (root: HTMLElement, handlers: PanelHandlers): Panel {
  const title   = h('div', { class: 'title' })
  const readout = h('div', { class: 'readout' })
  const status  = h('div', { class: 'status' })
  const log     = h('ol', { class: 'log' })
  const repro   = h('pre', { class: 'repro' })

  const play     = h('button', { class: 'play', title: 'play / pause (space)', onclick: () => handlers.togglePlay() }, '▶')
  const scrub    = h('input', { type: 'range', min: 0, max: CONFIG.tools.dev.scrubSeconds, step: 0.01, value: 0, class: 'scrub', oninput: (e: Event) => handlers.scrub(Number((e.target as HTMLInputElement).value)) }) as HTMLInputElement
  const timeIn   = h('input', { type: 'number', step: 0.01, value: 0, class: 'time', onchange: (e: Event) => handlers.scrub(Number((e.target as HTMLInputElement).value)) }) as HTMLInputElement
  const lapBar   = h('div', { class: 'row' })
  const secBar   = h('div', { class: 'row wrap' })
  const uniRows  = h('div', { class: 'uniforms' })
  const settings = h('div', { class: 'settings' })
  const defRows  = h('div', { class: 'defines' })

  let description: Description | null                 = null
  let lapKey                                          = ''
  let uniformKeys: string | null                      = null
  let settingsKey                                     = ''
  let defineKey                                       = ''
  let uniforms: { key: string; comps: Component[] }[] = []

  root.replaceChildren(
    h('div', { class: 'head' }, title, readout, status),
    h('section', {}, h('div', { class: 'row' }, play, h('button', { title: 'one frame back', onclick: () => handlers.nudge(-1) }, '◂ f'), h('button', { title: 'one frame forward', onclick: () => handlers.nudge(1) }, 'f ▸'), timeIn), h('div', { class: 'row' }, scrub)),
    h('section', {}, h('h3', {}, 'jump'), lapBar, secBar, h('div', { class: 'row' }, h('button', { onclick: () => handlers.jump('signal') }, 'signal loss'), h('button', { title: 'replay the run from zero to the same t', onclick: () => handlers.reseek() }, 're-seek'))),
    h('section', {}, h('h3', {}, 'uniforms'), uniRows, h('div', { class: 'row' }, h('button', { onclick: () => handlers.reset() }, 'reset overrides'))),
    h('section', {}, h('h3', {}, 'render'), settings),
    h('section', {}, h('h3', {}, 'defines (?def.NAME)'), defRows),
    h('section', {}, h('h3', {}, 'repro'), h('div', { class: 'row' }, h('button', { onclick: () => handlers.copy() }, 'copy repro')), repro),
    h('section', {}, h('h3', {}, 'log'), log),
  )

  const renderLaps = (shown: Shown) => {
    const d   = description
    const key = `${shown.marks.lap}`
    if (!d || key === lapKey)
      return
    lapKey = key
    lapBar.replaceChildren(
      h('button', { title: 'previous lap', onclick: () => handlers.jump({ lap: Math.max(0, shown.marks.lap - 1), section: 0, progress: 0 }) }, '◂ lap'),
      h('span', { class: 'mono' }, `${d.word ?? 'lap'} ${shown.marks.lap + 1}`),
      h('button', { title: 'next lap', onclick: () => handlers.jump({ lap: shown.marks.lap + 1, section: 0, progress: 0 }) }, 'lap ▸'),
    )
    secBar.replaceChildren(...d.sections.map((s, i) => h('button', { title: `section ${i + 1} of this lap`, onclick: () => handlers.jump({ lap: shown.marks.lap, section: i, progress: 0 }) }, s.name)))
    if (d.hasEnding)
      secBar.append(h('button', { onclick: () => handlers.jump({ lap: shown.marks.lap, section: d.sections.length, progress: 0 }) }, 'ending'))
  }

  const buildUniforms = (keys: string[], values: Shown['uniforms']) => {
    uniforms = keys.map(key => {
      const value              = values[key]
      const list               = Array.isArray(value) ? value : [ value ]
      const comps: Component[] = []
      const apply              = () => handlers.set(`u.${key}`, comps.map(c => c.number.value).join(','))
      list.forEach((v, i) => {
        const [ lo, hi ] = rangeOf(v)
        const range      = h('input', { type:    'range',
          min:     lo,
          max:     hi,
          step:    (hi - lo) / 1000,
          class:   'slider',
          oninput: (e: Event) => {
            comps[i].number.value = (e.target as HTMLInputElement).value; apply()
          } }) as HTMLInputElement
        const number     = h('input', { type: 'number', step: 'any', class: 'num', onchange: apply }) as HTMLInputElement
        comps.push({ range, number, lo, hi })
      })
      return { key, comps }
    })
    uniRows.replaceChildren(...uniforms.map(u => h('div', { class: 'uniform' }, h('div', { class: 'mono' }, u.key),
                                                   ...u.comps.map((c, i) => h('div', { class: 'comp' }, u.comps.length > 1 ? h('span', { class: 'mono' }, `[${i}]`) : false, c.range, c.number)))))
    if (!uniforms.length)
      uniRows.replaceChildren(h('div', { class: 'muted' }, 'no numeric uniforms at this instant'))
  }

  const renderUniforms = (values: Shown['uniforms'], state: PanelState) => {
    const keys = Object.keys(values)
    const key  = keys.join('|')
    if (key !== uniformKeys) {
      uniformKeys = key
      buildUniforms(keys, values)
    }
    for (const u of uniforms) {
      const v          = values[u.key]
      const list       = Array.isArray(v) ? v : [ v ]
      const overridden = `u.${u.key}` in state.overrides
      u.comps.forEach((c, i) => {
        const x = list[i] ?? 0
        if (x < c.lo || x > c.hi) {
          c.lo        = Math.min(c.lo, x)
          c.hi        = Math.max(c.hi, x)
          c.range.min = String(c.lo)
          c.range.max = String(c.hi)
        }
        if (document.activeElement !== c.number)
          c.number.value = String(+x.toFixed(5))
        if (document.activeElement !== c.range)
          c.range.value = String(x)
        c.number.classList.toggle('overridden', overridden)
      })
    }
  }

  const renderSettings = (state: PanelState, builds: string[]) => {
    const key = `${builds.length}|${state.heavy}|${state.tier}|${state.lod}|${state.size}|${state.build}`
    if (key === settingsKey)
      return
    settingsKey = key

    const sizes = [ '640x360', '960x540', '1280x720', '1920x1080' ]
    settings.replaceChildren(
      h('label', {}, h('input', { type: 'checkbox', checked: state.heavy, onchange: (e: Event) => handlers.set('heavy', (e.target as HTMLInputElement).checked ? '1' : '0') }), ' heavy effects'),
      h('label', {}, 'tier ', h('select', { onchange: (e: Event) => handlers.set('tier', (e.target as HTMLSelectElement).value || null) },
                                ...[[ '', 'auto' ], [ '0', '0 phone' ], [ '1', '1 mid' ], [ '2', '2 desktop' ]].map(([ v, t ]) => h('option', { value: v, selected: state.tier === v }, t)))),
      h('label', {}, 'lod ', h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: state.lod || 1, oninput: (e: Event) => handlers.set('lod', (e.target as HTMLInputElement).value) })),
      h('label', {}, 'size ', h('select', { onchange: (e: Event) => {
        const [ w, hh ] = (e.target as HTMLSelectElement).value.split('x'); handlers.set('w', w); handlers.set('h', hh)
      } },
                                ...sizes.map(s => h('option', { value: s, selected: state.size === s }, s)))),
      ...builds.length
        ? [ h('label', {}, 'build ', h('select', { onchange: (e: Event) => handlers.set('build', (e.target as HTMLSelectElement).value || null) },
                                       h('option', { value: '' }, 'default'),
                                       ...builds.map((b, i) => h('option', { value: String(i), selected: state.build === String(i) }, b)))) ]
        : [],
    )
  }

  const renderDefines = (state: PanelState) => {
    const key = JSON.stringify(state.defines)
    if (key === defineKey)
      return
    defineKey = key

    const name  = h('input', { placeholder: 'NAME', class: 'mono' }) as HTMLInputElement
    const value = h('input', { placeholder: 'value', class: 'mono' }) as HTMLInputElement
    const add   = () => {
      const n = name.value.trim()
      if (n)
        handlers.set(`def.${n}`, value.value)
    }
    defRows.replaceChildren(
      ...Object.entries(state.defines).map(([ k, v ]) => h('div', { class: 'row' }, h('span', { class: 'mono' }, `${k} = ${v || '(empty)'}`), h('button', { title: 'remove', onclick: () => handlers.set(`def.${k}`, null) }, '×'))),
      h('div', { class: 'row' }, name, value, h('button', { onclick: add }, 'add')),
      h('div', { class: 'muted' }, 'every fragment shader the page builds; rebuilds the renderer'),
    )
  }

  return {
    describe (d) {
      description       = d
      title.textContent = d.slug
    },

    show (shown, state, playing) {
      readout.textContent = shown.label

      const { marks }    = shown
      status.textContent = `lap ${marks.lap + 1} · section ${marks.section + 1}/${marks.sectionCount} · ${Math.round(marks.progress * 100)}%` +
        `${marks.signalAge > 0 ? ' · signal failing' : ''}${shown.ready ? '' : ' · loading'}`
      play.textContent = playing ? '❚❚' : '▶'
      if (shown.t > Number(scrub.max))
        scrub.max = String(Math.ceil(shown.t * 1.2))
      if (document.activeElement !== scrub)
        scrub.value = String(shown.t)
      if (document.activeElement !== timeIn)
        timeIn.value = shown.t.toFixed(3)
      renderLaps(shown)
      renderUniforms(shown.uniforms, state)
      renderSettings(state, description?.builds ?? [])
      renderDefines(state)
    },

    note (text, kind = 'info') {
      log.prepend(h('li', { class: kind }, `${new Date().toLocaleTimeString()}  ${text}`))
      while (log.childElementCount > 80)
        log.lastElementChild?.remove()
    },

    status (text) {
      status.textContent = text
    },

    repro (text) {
      repro.textContent = text
    },
  }
}
