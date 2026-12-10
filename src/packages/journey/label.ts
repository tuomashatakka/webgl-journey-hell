// How every journey names where you are: structured, so nothing downstream
// parses a string. The heading reads the fields, the transport bar and the
// probe read `labelText`.

import type { Numbering } from './timeline'


const ROMAN = [ '', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII' ]

export interface SectionLabel {

  /** Laps are counted when there are laps to count (not in the ending section, not on a bare first lap). */
  word?: 'LAP' | 'LOOP';

  /** From zero, the way every simulation counts them; the label counts from one. */
  lap: number;

  /** The section's number as the heading gives it: 666 for the abyss, its place in the lap otherwise. */
  number: number;

  /** Whether and how the text form carries the number. `null` for an unnumbered section. */
  numbering: Numbering | null;

  title: string;

  /** What is happening to you, in place of the title: "THE CABLE PARTS". The number stays. */
  event?: string;

  /** A live readout (speed, depth). Never part of the heading, so it does not re-announce on every change. */
  detail?: string;
}

/** "LAP 2 · THE VIADUCT", "SECTOR 3: MARROW GROVE", "LOOP 1 · II · THE BRIDGE": what a section is called, the detail left off. */
export function labelText (label: SectionLabel): string {
  const title = label.event ?? label.title
  const parts = label.word ? [ `${label.word} ${label.lap + 1}` ] : []

  if (!label.numbering)
    parts.push(title)
  else if (label.numbering === 'ROMAN' || label.numbering === 'HOUR')
    parts.push(ROMAN[label.number] ?? String(label.number), title)
  else
    parts.push(`${label.numbering} ${label.number}: ${title}`)
  return parts.join(' · ')
}

/**
 * What the heading says under the place's name: every journey's label
 * normalised to "SECTOR 3 / ITERATION 2", but the hour alone ("VII") for a
 * journey that counts hours and not laps.
 */
export function taglineText (label: SectionLabel): string {
  if (label.numbering === 'HOUR')
    return ROMAN[label.number] ?? String(label.number)
  return `SECTOR ${label.number} / ITERATION ${label.lap + 1}`
}

/** The text with its live detail, the way the transport bar shows it. */
export function hudText (label: SectionLabel): string {
  const text = labelText(label)
  return label.detail ? `${text} · ${label.detail}` : text
}
