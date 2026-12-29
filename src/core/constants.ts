export const GAME_BRAND = 'VELOX'
export const SUBTITLE = 'TABLE TENNIS'
export const TABLE = { width: 1.525, length: 2.74, top: 0.76, net: 0.1525 } as const
export const HALF_W = TABLE.width / 2
export const HALF_L = TABLE.length / 2
export const RADIUS = 0.02
export const BASELINE = 1.49
export const STEP = 1 / 240
export const AIR = { gravity: 9.81, drag: 0.115, magnus: 0.0055, decay: 0.32 }
export const RUBBER = { crimson: '#D80810', carbon: '#141517', jade: '#09745B', ivory: '#F1E8D4' } as const
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi))
