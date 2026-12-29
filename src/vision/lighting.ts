export type Lighting = 'Good' | 'Too dark' | 'Backlit' | 'Too bright'

export function lighting(pixels: Uint8ClampedArray, width: number): Lighting {
  const bins = new Uint32Array(16)
  const height = pixels.length / (4 * width)
  let middle = 0, count = 0, samples = 0
  for (let y = 0; y < height; y += 3) {
    for (let x = 0; x < width; x += 3) {
      const i = (y * width + x) * 4
      const luma = (54 * pixels[i] + 183 * pixels[i + 1] + 19 * pixels[i + 2]) / 256
      bins[Math.floor(luma / 16)]++
      samples++
      if (Math.abs(x / width - 0.5) < 0.17 && y / height < 0.7) { middle += luma; count++ }
    }
  }
  if ((bins[13] + bins[14] + bins[15]) > samples * 0.2 && middle / count < 88) return 'Backlit'
  if (bins[0] + bins[1] + bins[2] > samples * 0.71 || middle / count < 43) return 'Too dark'
  if (bins[15] > samples * 0.6 || middle / count > 241) return 'Too bright'
  return 'Good'
}
