'use client'

// The late broadcast: the eleven journeys as one night on the index's set
// (hooks/use-broadcast). Each programme is the journey's own page; over it, the
// channel it is on, and — once its signal has been going a while — the way on,
// which waits for the viewer. The seam and the wearing tape are the CRT pass's,
// not DOM: the hook hands them to the page as `seam` and `wear`.

import type { JourneyMeta } from '𑁦/journey/definition'
import { useBroadcast } from '✦/hooks/use-broadcast'
import JourneyShell, { JourneyPending } from './JourneyShell'


interface NextProps {
  next:      JourneyMeta;
  channel:   number;
  going:     boolean;
  onProceed: () => void;
}

type ChannelProps = { channel: number; count: number }

const channelNumber = (i: number) => String(i + 1).padStart(2, '0')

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
    wear={ b.wear }
    onMarks={ b.onMarks }
    onMuted={ b.setMuted }>
    <Channel channel={ b.channel } count={ b.count } />
    {b.offered && <NextProgramme next={ b.next } channel={ following } going={ b.going } onProceed={ b.proceed } />}
  </JourneyShell>
}
