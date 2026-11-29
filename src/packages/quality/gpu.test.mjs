import { describe, expect, test } from 'bun:test'
import { classifyGpu } from './gpu'


describe('classifyGpu', () => {
  const tierOf = name => classifyGpu(name).tier

  test('software rasterizers are tier 0 and say so', () => {
    expect(classifyGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)')).toMatchObject({ software: true, tier: 0 })
    expect(classifyGpu('llvmpipe (LLVM 15.0.7, 256 bits)').software).toBe(true)
  })

  test('weak phone GPUs and old integrated ones are tier 0', () => {
    for (const name of [ 'Mali-G52 MC2', 'Mali-G57 MC2', 'Adreno (TM) 610', 'Adreno (TM) 506', 'PowerVR Rogue GE8320',
      'ANGLE (Intel, Intel(R) HD Graphics 4000 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel(R) HD Graphics' ])
      expect(tierOf(name)).toBe(0)
  })

  test('capable phones and plain integrated laptops are tier 1 at most', () => {
    for (const name of [ 'Adreno (TM) 660', 'Adreno (TM) 740', 'Mali-G78 MC14', 'Mali-G710', 'Immortalis-G715',
      'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)' ])
      expect(tierOf(name)).toBe(1)
  })

  test('anything else leaves the verdict to the CPU', () => {
    for (const name of [ 'Apple GPU', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Apple M2', '' ])
      expect(tierOf(name)).toBeNull()
  })
})
