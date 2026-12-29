import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { GAME_BRAND, RUBBER } from '../core/constants'
import type { Colorway, Theme } from '../core/types'

type Context = CanvasRenderingContext2D
const cache = new Map<string, CanvasTexture>()
function texture(id: string, width: number, height: number, paint: (ctx: Context) => void) {
  const existing = cache.get(id)
  if (existing) return existing
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d')!)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  cache.set(id, map)
  return map
}
export function disposeTextures() {
  cache.forEach(map => map.dispose())
  cache.clear()
}
function grain(ctx: Context, strength: number) {
  const { width, height } = ctx.canvas
  const image = ctx.getImageData(0, 0, width, height)
  const pixels = image.data
  for (let i = 0; i < pixels.length; i += 4) {
    const n = strength * (Math.random() - 0.5)
    pixels[i] += n
    pixels[i + 1] += n
    pixels[i + 2] += n
  }
  ctx.putImageData(image, 0, 0)
}
function logo(ctx: Context, x: number, y: number, size: number, fill: string) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'italic 1000 ' + size + 'px Arial, sans-serif'
  ctx.fillStyle = fill
  ctx.fillText(GAME_BRAND, x, y)
}
export function rubber(color: Colorway) {
  return texture(color, 512, 512, c => {
    const g = c.createLinearGradient(80, 0, 220, 512)
    g.addColorStop(0, { carbon: '#26282C', crimson: '#ec1017', jade: '#17a67b', ivory: '#fffaf2' }[color])
    g.addColorStop(0.64, RUBBER[color])
    g.addColorStop(1, { carbon: '#0e0f11', crimson: '#A0060B', jade: '#004937', ivory: '#b3a986' }[color])
    c.fillStyle = g
    c.fillRect(0, 0, 512, 512)
    for (const [i, col] of ['#ffffff1e', '#00000035'].entries()) {
      logo(c, 255, 479 - i, 27, col)
      c.strokeStyle = col
      for (let j = 0; j < 16; j++) c.strokeRect(100 + j * 9, 473 - i, 7, 13)
    }
    grain(c, 9)
  })
}
export function noise() {
  const map = texture('noise', 512, 512, c => {
    c.fillStyle = '#868686'
    c.fillRect(0, 0, 512, 512)
    grain(c, 115)
  })
  map.wrapS = map.wrapT = RepeatWrapping
  return map
}
export function wood() {
  return texture('wood', 512, 512, c => {
    c.fillStyle = '#c6986e'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 1300; i++) {
      const x = Math.random() * 512
      c.strokeStyle = i % 2 ? '#a372487e' : '#e0c8a888'
      c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x + 17, 270, x - 10, 512); c.stroke()
    }
    grain(c, 24)
  })
}
export function handle() {
  return texture('handle', 256, 768, c => {
    c.fillStyle = '#b81e24'
    c.fillRect(0, 0, 256, 768)
    for (const [i, col] of ['#6f4c38','#eae6df','#1d1e21','#eae6df','#1d1e21'].entries()) {
      const y = [510, 200, 183, 149, 132][i]
      c.fillStyle = col
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, y - 125); c.lineTo(128, y); c.lineTo(256, y - 125); c.lineTo(256, 0); c.fill()
    }
    for (let i = 0; i < 2; i++) {
      c.save(); c.translate(i * 256, 0); c.scale(i ? -1 : 1, 1)
      c.fillStyle = '#6f4c38'; c.fillRect(0, 0, 25, 768)
      c.fillStyle = '#eae6df'; c.fillRect(25, 0, 5, 768)
      c.restore()
    }
    c.fillStyle = '#eae6df'; c.fillRect(108, 191, 40, 337)
    c.fillStyle = '#b81e24'; c.fillRect(115, 195, 26, 333)
    for (let i = 0; i < 1000; i++) {
      c.fillStyle = i % 2 ? '#ffffff13' : '#0000001d'
      c.fillRect(0, Math.random() * 768, 256, 1)
    }
    grain(c, 24)
  })
}
export function badge() {
  return texture('badge', 384, 128, c => {
    const g = c.createLinearGradient(32, 0, 265, 128)
    g.addColorStop(0, '#7c8288'); g.addColorStop(0.52, '#fafafa'); g.addColorStop(1, '#c8ccd0')
    c.fillStyle = g; c.fillRect(0, 0, 384, 128)
    for (let i = 0; i < 128; i++) {
      c.fillStyle = Math.random() > 0.5 ? '#ffffff30' : '#00000020'
      c.fillRect(0, i, 384, 1)
    }
    logo(c, 192, 66, 65, '#212328')
  })
}
export function band() {
  return texture('band', 1024, 48, c => {
    c.fillStyle = '#121315'; c.fillRect(0, 0, 1024, 48)
    for (let i = 0; i < 5; i++) {
      logo(c, 102 + i * 205, 26, 32, '#eceef0')
      c.fillStyle = '#eceef0'; c.fillRect(i * 205, 22, 36, 3); c.fillRect(i * 205 + 169, 22, 36, 3)
    }
  })
}
export function tabletop(theme: Theme) {
  return texture(theme, 1024, 1024, c => {
    c.fillStyle = { slate: '#17222d', navy: '#102c56', emerald: '#064437' }[theme]
    c.fillRect(0, 0, 1024, 1024)
    const light = c.createRadialGradient(292, 124, 12, 292, 124, 866)
    light.addColorStop(0, '#7a99b551'); light.addColorStop(0.39, '#6f93b438'); light.addColorStop(1, '#26486500')
    c.fillStyle = light; c.fillRect(0, 0, 1024, 1024)
    const sheen = c.createLinearGradient(0, 0, 1024, 320)
    sheen.addColorStop(0, '#0b16195c'); sheen.addColorStop(0.24, '#829dbc15'); sheen.addColorStop(0.6, '#03090e2a'); sheen.addColorStop(1, '#59789720')
    c.fillStyle = sheen; c.fillRect(0, 0, 1024, 1024)
    grain(c, 8)
    c.fillStyle = '#eaeff5'
    c.fillRect(0, 0, 13, 1024); c.fillRect(1011, 0, 13, 1024)
    c.fillRect(0, 0, 1024, 7.5); c.fillRect(0, 1016.5, 1024, 7.5)
    c.fillRect(511, 0, 2, 1024)
    const fade = c.createLinearGradient(0, 0, 0, 1024)
    fade.addColorStop(0, '#0f162721'); fade.addColorStop(0.46, '#0d131b0d'); fade.addColorStop(0.5, '#0b10173d'); fade.addColorStop(0.62, '#0b101704'); fade.addColorStop(1, '#0b10170a')
    c.fillStyle = fade; c.fillRect(0, 0, 1024, 1024)
  })
}
export function net() {
  const map = texture('net', 512, 64, c => {
    c.fillStyle = '#05090d38'; c.fillRect(0, 0, 512, 64)
    c.fillStyle = '#020407'
    for (let i = 0; i < 512; i += 8) {
      c.fillRect(i, 0, 1.8, 64); c.fillRect(0, i, 512, 1.8)
    }
  })
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(3.5, 2.5)
  return map
}
export function wordmark() {
  return texture('wordmark', 512, 104, c => {
    c.save(); c.translate(108, 16); c.scale(1.9, 1.9)
    c.fillStyle = '#e51820'; c.fill(new Path2D('M-54 0h12l10 23 15-23h7l-22 36h-7zM-28 36-6 0h8l-22 36z')); c.restore()
    logo(c, 309, 59, 100, '#eaeff5')
  })
}
export function shadow() {
  return texture('shadow', 128, 128, c => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#000000ed'); g.addColorStop(0.38, '#000000a0'); g.addColorStop(1, '#00000000')
    c.fillStyle = g; c.fillRect(0, 0, 128, 128)
  })
}
export function contactShadow() {
  return texture('contact', 64, 64, c => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, '#030407ff'); g.addColorStop(0.48, '#030508dc')
    g.addColorStop(0.65, '#02040561'); g.addColorStop(1, '#00000000')
    c.fillStyle = g; c.fillRect(0, 0, 64, 64)
  })
}
export function ballMap(orange: boolean) {
  return texture('ball' + orange, 512, 256, c => {
    c.fillStyle = orange ? '#ff7a1a' : '#f5f6f7'; c.fillRect(0, 0, 512, 256)
    c.fillStyle = '#303d508c'; c.fillRect(0, 125, 512, 6)
    c.fillStyle = orange ? '#4b2514' : '#cb2228'
    for (let x = 16; x < 512; x += 128) c.fillRect(x, 123, 39, 10)
    logo(c, 256, 82, 16, '#34383d80')
    c.fillStyle = '#34383d80'; c.fillRect(244, 94, 24, 2)
  })
}
