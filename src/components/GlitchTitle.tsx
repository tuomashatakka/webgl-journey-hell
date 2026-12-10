'use client'

// Glitching type over a journey: the opening title card, and the section
// headings, which share its look. See 𐕣/web/glitchTitle for the renderer.
//
// Each runs on its own requestAnimationFrame rather than the shared frame loop:
// it has nothing to do with the journey's clock (neither the speed setting nor
// a pause may stretch it), and it unmounts itself — completely, not faded to a
// ghost — when it is done.

import { pretitleText, taglineText } from '𐕣/journey/label'
import type { SectionLabel } from '𐕣/journey/label'
import type { GlitchTitleOptions } from '𐕣/web/glitchTitle'
import { useGlitchTitle, useHeadingFontScale } from '𐔆/hooks/use-glitch-title'


interface CanvasProps extends Omit<GlitchTitleOptions, 'calm'> {
  id: string;

  /** A tap, a click or a key cuts straight to the tear-out. */
  skippable?: boolean;

  /** Cap on backing pixels per CSS pixel. */
  maxScale?: number;

  onDone: () => void;
  onOut?: () => void;
}

interface TitleCardProps {
  title:     string;
  subtitle?: string;
  accent:    string;
  onDone:    () => void;

  /** The card has started tearing away: the journey's clock may run. */
  onOut?: () => void;
}

interface SectionHeadingProps {

  /** The section announced: the name as the heading's title, where it is as its tagline. */
  label:  SectionLabel;
  accent: string;
  onDone: () => void;
}

function GlitchTitleCanvas ({ id, skippable, maxScale = 2, onDone, onOut, ...options }: CanvasProps) {
  const canvasRef = useGlitchTitle(options, { skippable, maxScale, onDone, onOut })

  // Black until the card's first frame when it has a backdrop: the journey's
  // compile can hold that frame up, and the card has to cover it.
  return <canvas
    ref={ canvasRef }
    className={ `${id} ${options.backdrop === false ? 'gt-clear' : 'gt-black'}` }
    id={ id }
    aria-hidden="true" />
}

/** The card every journey opens on: out of black, held, torn away. */
export function TitleCard (props: TitleCardProps) {
  return <GlitchTitleCanvas id="journey-title-intro" skippable { ...props } />
}

/**
 * The card's type, smaller and quicker, over the running journey: no
 * backdrop, no skip, and gone entirely once it has torn out.
 */
export function SectionHeading ({ label, accent, onDone }: SectionHeadingProps) {
  const fontScale = useHeadingFontScale()

  return <GlitchTitleCanvas
    id="journey-section-heading"
    accent={ accent }
    backdrop={ false }
    fontScale={ fontScale }
    timing={{ in: 0.55, hold: 2.4, out: 3.3 }}
    maxScale={ 1.5 }
    title={ (label.event ?? label.title).toUpperCase() }
    pretitle={ pretitleText(label) }
    subtitle={ taglineText(label) }
    onDone={ onDone } />
}
