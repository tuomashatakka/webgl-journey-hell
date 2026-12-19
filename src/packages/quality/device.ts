import { CONFIG } from '𐕣/config/config'
import { classifyGpu, readGpuName } from './gpu'


let cached: DeviceProfile | null = null

// What kind of device this is, decided once.
//
// Coarse facts the browser will tell anyone: a touch-first pointer, the user
// agent's own claim to be mobile, the core count and (where exposed) the
// memory — and the GPU's own name (./gpu), which caps the tier whatever the CPU
// says. A raymarched journey at a phone's native resolution is several million
// fragments a frame on a GPU a tenth the size of a desktop's, so the split that
// matters is "phone or not", and within phones, "old or not".

export interface DeviceProfile {

  /** Touch-first device: a phone or a tablet. */
  mobile: boolean;

  /** Device pixel ratio, as reported. */
  dpr: number;

  /**
   * 0 a phone, a weak GPU, or any device with little memory or few cores; 1 a
   * capable tablet or a small laptop; 2 a desktop-class machine.
   */
  tier: 0 | 1 | 2;

  /** Start a journey's lite builds first: a phone, or a GPU fit only for tier 0. */
  lite: boolean;

  /** The GPU's renderer string, '' where the browser will not say. */
  gpu: string;

  /** A software rasterizer: by its name, or because the browser would not make a context without the performance caveat (𐕣/gl/context). Everything is expensive. */
  software: boolean;
}

export function detectDevice (): DeviceProfile {
  if (typeof window === 'undefined')
    return CONFIG.quality.serverProfile
  if (cached)
    return cached

  const nav    = navigator as Navigator & { deviceMemory?: number }
  const ua     = nav.userAgent || ''
  const mobile = isMobile(nav, ua)
  const gpu    = classifyGpu(readGpuName())
  const tier   = Math.min(tierOf(mobile, nav), gpu.tier ?? 2) as 0 | 1 | 2

  cached = { mobile, dpr: window.devicePixelRatio || 1, tier, lite: mobile || gpu.tier === 0, gpu: gpu.name, software: gpu.software }
  return cached
}

/**
 * The browser made the journey's context only without its performance caveat:
 * the GPU is software, whatever its name said. From here the device is tier 0
 * and starts at the lite builds.
 */
export function markSoftware (): void {
  cached = { ...detectDevice(), tier: 0, lite: true, software: true }
}

function isMobile (nav: Navigator, ua: string): boolean {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  // iPadOS reports a desktop Safari user agent; touch points give it away.
  const ipad   = (/Macintosh/).test(ua) && nav.maxTouchPoints > 1
  return coarse || ipad || (/Android|iPhone|iPad|iPod|Mobile|Silk/i).test(ua)
}

/**
 * The CPU's and the browser's verdict. (It used to rule out old Android by
 * version too, but a reduced user agent says "Android 10" whatever it runs:
 * the GPU's name does that job now.)
 */
function tierOf (mobile: boolean, nav: Navigator & { deviceMemory?: number }): 0 | 1 | 2 {
  const cores  = nav.hardwareConcurrency || 4
  const memory = nav.deviceMemory ?? (mobile ? 4 : 8)
  if (mobile)
    return cores >= 8 && memory >= 6 ? 1 : 0
  return cores <= 4 || memory <= 4 ? 1 : 2
}
