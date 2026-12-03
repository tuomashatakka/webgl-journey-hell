'use client'

// The late broadcast: the ten journeys as one night on the index's set
// (hooks/use-broadcast). Each programme is the journey's own page; over it, the
// channel it is on, and — once its signal has been going a while — the way on,
// which waits for the viewer.

import { CONFIG } from '𑁦/config/config'
import type { JourneyMeta, SeamCue } from '𑁦/journey/definition'
import { useBroadcast } from '✦/hooks/use-broadcast'
import JourneyShell, { JourneyPending } from './JourneyShell'


interface NextProps {
  next:      JourneyMeta;
  channel:   number;
  going:     boolean;
  onProceed: () => void;
}

type ChannelProps = { channel: number; count: number }
type SeamProps = { cue: SeamCue; going: boolean }

const channelNumber = (i: number) => String(i + 1).padStart(2, '0')

/** The journey's own colour, as the seam's wash takes it: linear 0..1 channels to sRGB. */
const srgb = (c: number) => Math.round(255 * c ** (1 / 2.2))

/**
 * The seam out of the programme, in the colour and shape its journey leaves
 * in (`cues.seam`): a wash over the picture that comes up as the tape runs
 * off into noise, as thick as the cue's fog.
 */
function Seam ({ cue, going }: SeamProps) {
  const [ r, g, b ] = cue.colour.map(srgb)
  const paint       = (el: HTMLDivElement | null) => {
    el?.style.setProperty('--seam-colour', `rgb(${r} ${g} ${b})`)
    el?.style.setProperty('--seam-fog', String(cue.fog))
    el?.style.setProperty('--seam-ms', `${CONFIG.broadcast.seamMs}ms`)
  }
  return <div ref={ paint } className="broadcast-seam" aria-hidden="true" data-shape={ cue.shape } data-going={ going } />
}

/** The channel this programme is on, under the toolbar. */
function Channel ({ channel, count }: ChannelProps) {
  return <p className="hud broadcast-channel" aria-live="polite">CH {channelNumber(channel)} / {channelNumber(count - 1)}</p>
}

/** The way on: offered once the signal has been going a while, and only taken by hand. */
function NextProgramme ({ next, channel, going, onProceed }: NextProps) {
  return <button className="broadcast-next" type="button" disabled={ going } onClick={ onProceed }>
    <span className="bn-label">{going ? 'TUNING' : 'NEXT PROGRAMME'} · CH {channelNumber(channel)}</span>
    <span className="bn-title">▶ {next.title}</span>
  </button>
}

export default function Broadcast () {
  const b = useBroadcast()
  if (!b.programme)
    return <JourneyPending meta={ b.meta } />

  const following = (b.channel + 1) % b.count
  return <JourneyShell
    key={ b.programme.index }
    definition={ b.programme.definition }
    start={ b.programme.start }
    unmuted={ !b.muted }
    seam={ b.seam }
    onMarks={ b.onMarks }
    onMuted={ b.setMuted }>
    <Channel channel={ b.channel } count={ b.count } />
    {b.seamCue && <Seam cue={ b.seamCue } going={ b.going } />}
    {b.offered && <NextProgramme next={ b.next } channel={ following } going={ b.going } onProceed={ b.proceed } />}
  </JourneyShell>
}
