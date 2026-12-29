import { useEffect, useMemo } from 'react'
import { BackSide, CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { GAME_BRAND } from '../core/constants'
import type { Arena } from '../core/types'
import { noise } from './textures'
import { Studio } from './Studio'

function useBackdrop(paint: (c: CanvasRenderingContext2D) => void) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2048; canvas.height = 512
    paint(canvas.getContext('2d')!)
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 2
    map.wrapS = RepeatWrapping
    return map
  }, [paint])
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}
function randomSource() {
  let seed = 974
  return () => (seed = seed * 16807 % 2147483647) / 2147483647
}
function hall(c: CanvasRenderingContext2D) {
  const random = randomSource()
  c.fillStyle = '#9f8167'; c.fillRect(0, 0, 2048, 512)
  for (let x = 0; x < 2048; x += 32) {
    c.fillStyle = 'rgba(241,211,161,' + (random() * 0.22) + ')'
    c.fillRect(x, 0, 31, 408)
    c.fillStyle = '#3c302438'; c.fillRect(x, 0, 1.5, 408)
    for (let i = 0; i < 18; i++) {
      c.fillStyle = i % 3 ? '#71452b21' : '#f0d8aa21'
      c.fillRect(x + random() * 28, random() * 300, 0.7, random() * 220)
    }
  }
  for (let x = 0; x < 2048; x += 512) {
    const warm = c.createRadialGradient(x + 256, 65, 5, x + 256, 65, 256)
    warm.addColorStop(0, '#fff3cdd8'); warm.addColorStop(1, '#ffeac500')
    c.fillStyle = warm; c.fillRect(x, 0, 512, 330)
    c.fillStyle = '#fff6dd'; c.fillRect(x + 105, 71, 302, 6)
  }
  c.fillStyle = '#30353a'; c.fillRect(0, 286, 2048, 226)
  c.fillStyle = '#171b1e'; c.fillRect(0, 294, 2048, 3); c.fillRect(0, 490, 2048, 22)
  for (let x = 0; x < 2048; x += 128) c.fillRect(x, 299, 1, 192)
  c.font = 'italic 900 46px Arial'; c.fillStyle = '#9ca1a2'; c.textAlign = 'center'
  c.fillText(GAME_BRAND, 1024, 396)
  const fade = c.createLinearGradient(0, 0, 0, 512)
  fade.addColorStop(0, '#180f0a70'); fade.addColorStop(0.3, '#130b0710'); fade.addColorStop(1, '#100d0ba8')
  c.fillStyle = fade; c.fillRect(0, 0, 2048, 512)
}
function skyline(c: CanvasRenderingContext2D) {
  const random = randomSource()
  const sky = c.createLinearGradient(0, 0, 0, 512)
  sky.addColorStop(0, '#080f24'); sky.addColorStop(0.5, '#253657'); sky.addColorStop(0.76, '#6b5471'); sky.addColorStop(0.92, '#cf8068')
  c.fillStyle = sky; c.fillRect(0, 0, 2048, 512)
  for (let i = 0; i < 370; i++) {
    c.fillStyle = 'rgba(243,237,227,' + random() * 0.55 + ')'
    c.fillRect(random() * 2048, random() * 320, 1, 1)
  }
  for (const [layer, tint] of ['#453955','#292b48','#141d32'].entries()) {
    for (let x = 0; x < 2048;) {
      const w = 12 + Math.floor(random() * 29)
      const y = 346 + layer * 35 - Math.pow(random(), 3) * 77 + random() * 52
      c.fillStyle = tint; c.fillRect(x, y, w, 512 - y)
      if (random() > 0.66) { c.fillRect(x + w * 0.4, y - 8, w * 0.35, 9); c.fillRect(x + w * 0.5, y - 22, 1, 23) }
      for (let i = 0; i < w; i++) {
        c.fillStyle = random() > 0.35 ? '#ffa86869' : '#b5daff48'
        c.fillRect(x + Math.floor(random() * (w - 3) / 4) * 4 + 2, y + Math.floor(random() * 32) * 5 + 4, 1.6, 1)
      }
      x += w + Math.floor(random() * 6)
    }
  }
  c.fillStyle = '#080e1a'; c.fillRect(0, 466, 2048, 46)
  for (let x = 0; x < 2048; x += 256) {
    c.strokeStyle = '#101524'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, 254)
    c.quadraticCurveTo(x + 128, 334, x + 256, 254); c.stroke()
    c.fillRect(x, 251, 4, 215)
    for (let j = 0; j < 8; j++) {
      const t = (j + 0.5) / 8, u = x + t * 256, v = 258 + 160 * t * (1 - t)
      const glow = c.createRadialGradient(u, v, 0, u, v, 14)
      glow.addColorStop(0, '#fff5c7'); glow.addColorStop(0.16, '#ffd49e'); glow.addColorStop(0.27, '#e395525f'); glow.addColorStop(1, '#d9754600')
      c.fillStyle = glow; c.fillRect(u - 14, v - 14, 28, 28)
    }
    c.fillStyle = '#090d14'
  }
}
const vertexShader = `
  varying vec2 p;
  void main() {
    p = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`
const fragmentShader = `
  varying vec2 p;
  uniform sampler2D grain;
  uniform bool birch;
  uniform float shadowDetail;
  void main() {
    float seams = abs(fract(p.x * 6.) - .5);
    float row = floor(p.x * 6.);
    float joints = abs(fract(p.y * .58 + row * .38) - .5);
    float n = texture2D(grain, vec2(p.x*.44, p.y*.043)).r;
    float board = .86 + .09 * sin(row*23.1) + n*.32;
    board *= .7 + .3*smoothstep(.0,.012,seams);
    board *= .83 + .17*smoothstep(.0,.002,joints);
    vec3 base = birch ? vec3(.60,.455,.325) * board : vec3(.095,.117,.18) * (.95 + .13*n);
    vec2 q = abs(p);
    float border = 1. - smoothstep(.008,.02,abs(max(q.x-2.3,q.y-3.45)));
    base += border * (birch ? vec3(.21,.22,.22) : vec3(.06,.12,.16));
    vec2 feet = (q-vec2(.59,.91))*7.;
    vec2 under = p*vec2(1.08,.65);
    vec2 stance = (p-vec2(0.,1.74))*vec2(1.8,3.7);
    base *= (1.-exp(-dot(feet,feet))*.9*step(1.,shadowDetail)) * (1.-exp(-dot(under*under,under*under))*.8) * (1.-exp(-dot(stance,stance))*.4*step(2.,shadowDetail));
    gl_FragColor = vec4(base * (.3 + .85*exp(-.049*dot(p,p))), 1.);
  }
`
function Court({ birch, shadowDetail }: { birch: boolean; shadowDetail: number }) {
  const backdrop = useBackdrop(birch ? hall : skyline)
  const uniforms = useMemo(() => ({ grain: { value: noise() }, birch: { value: birch }, shadowDetail: { value: shadowDetail } }), [birch, shadowDetail])
  return <group>
    <mesh rotation-x={-Math.PI / 2}>
      <planeGeometry args={[28, 28]} />
      <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} />
    </mesh>
    {birch ? <>
      {[0,1,2,3].map(i => <group key={i} rotation-y={i * Math.PI / 2}>
        <mesh position={[0, 2.4, -6]}><planeGeometry args={[12, 4.8]} /><meshBasicMaterial map={backdrop} /></mesh>
        <mesh position={[0, 3.6, -2.5]} rotation-x={Math.PI / 2}>
          <boxGeometry args={[3.75, 0.09, 0.06]} /><meshBasicMaterial color="#ffeed2" />
        </mesh>
      </group>)}
      <mesh rotation-x={Math.PI / 2} position-y={4.8}><planeGeometry args={[12, 12]} /><meshBasicMaterial color="#393534" /></mesh>
    </> : <>
      <mesh position-y={3.4}>
        <cylinderGeometry args={[9, 9, 8.4, 64, 1, true]} />
        <meshBasicMaterial map={backdrop} side={BackSide} />
      </mesh>
      <mesh><sphereGeometry args={[13, 24, 12]} /><meshBasicMaterial color="#080f24" side={BackSide} /></mesh>
    </>}
  </group>
}
export function Arenas({ arena, shadowDetail }: { arena: Arena; shadowDetail: number }) {
  return arena === 'Dark Studio' ? <Studio shadowDetail={shadowDetail} /> : <Court birch={arena === 'Training Hall'} shadowDetail={shadowDetail} />
}
