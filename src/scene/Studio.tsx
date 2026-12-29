import { useMemo } from 'react'
import { noise } from './textures'

const vertexShader = `
  varying vec2 world;
  void main() {
    world = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`
const fragmentShader = `
  uniform sampler2D grain;
  uniform float shadowDetail;
  varying vec2 world;
  void main() {
    vec2 p = world;
    float light = exp(-0.115 * dot(p,p));
    float mottling = texture2D(grain, p * .35).r + texture2D(grain, p * .058).r * .65 + texture2D(grain, p * .013).r * .44;
    vec2 grid = abs(fract(p / 1.6 + .5) - .5);
    float seam = smoothstep(.0003, .002, min(grid.x, grid.y));
    vec2 feet = (abs(p) - vec2(.59,.91)) * 7.;
    float base = exp(-dot(feet,feet)) * .94;
    vec2 stance = (p - vec2(0.,1.73)) * vec2(1.85,3.9);
    float opponent = exp(-dot(stance,stance)) * .48;
    vec2 d = p * vec2(1.16,.74);
    float table = exp(-dot(d*d,d*d)) * .89;
    float line = 1. - smoothstep(.006,.014, abs(max(abs(p.x)-1.82, abs(p.y)-2.8)));
    vec3 color = vec3(.118,.141,.166) * (.67 + mottling * .55 + line * .85) * (.83 + .17 * seam);
    color *= (1.-base * step(1.,shadowDetail))*(1.-table)*(1.-opponent * step(2.,shadowDetail));
    gl_FragColor = vec4(color, smoothstep(.0,.65,light));
  }
`
export function Studio({ shadowDetail }: { shadowDetail: number }) {
  const uniforms = useMemo(() => ({ grain: { value: noise() }, shadowDetail: { value: shadowDetail } }), [shadowDetail])
  return <mesh renderOrder={-2} rotation-x={-Math.PI / 2}>
    <planeGeometry args={[22, 22]} />
    <shaderMaterial transparent uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} />
  </mesh>
}
