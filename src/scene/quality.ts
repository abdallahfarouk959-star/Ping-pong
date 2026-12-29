export const graphicsModes = ['Auto', 'Performance', 'Balanced', 'Quality'] as const
export type GraphicsMode = typeof graphicsModes[number]
export type GraphicsTier = Exclude<GraphicsMode, 'Auto'>
export interface GraphicsProfile {
  dpr: number
  shadowDetail: 0 | 1 | 2
  trailSegments: number
  ringCap: number
  ringSegments: number
}
export const graphicsProfiles: Record<GraphicsTier, GraphicsProfile> = {
  Performance: { dpr: 1, shadowDetail: 0, trailSegments: 4, ringCap: 1, ringSegments: 20 },
  Balanced: { dpr: 1.25, shadowDetail: 1, trailSegments: 8, ringCap: 2, ringSegments: 32 },
  Quality: { dpr: 1.5, shadowDetail: 2, trailSegments: 12, ringCap: 4, ringSegments: 48 },
}
export function autoGraphics(memory?: number, cores?: number): GraphicsTier {
  return memory !== undefined && memory <= 8 || cores !== undefined && cores <= 4 ? 'Performance' : 'Balanced'
}
export function resolveGraphics(mode: GraphicsMode): GraphicsProfile {
  const device = typeof navigator === 'undefined' ? undefined : navigator as Navigator & { deviceMemory?: number }
  return graphicsProfiles[mode === 'Auto' ? autoGraphics(device?.deviceMemory, device?.hardwareConcurrency) : mode]
}
