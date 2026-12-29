import { strict as assert } from 'node:assert'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright-core'
import { preview } from 'vite'
import { peer, startRelay } from './relayFixture'

const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const relay = await startRelay()
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false,
  proxy: { '/ws': { target: relay.url, ws: true } } }, logLevel: 'error' })
const url = server.resolvedUrls!.local[0]
let browser: Browser | undefined
const errors: string[] = []
function listen(page: Page) {
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => { if (!errors.includes(e.message)) { errors.push(e.message); console.error(e) } })
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text())
    if (msg.type() === 'error' || process.env.DEBUG_VELOX) console.log(msg.type(), msg.text().slice(0, 350))
  })
  page.on('requestfailed', r => console.log('Request failed', r.url(), r.failure()?.errorText))
}
async function shot(page: Page, name: string) {
  if (process.env.DEBUG_VELOX) await page.screenshot({ path: join(tmpdir(), 'velox-' + name + '.png') })
}
try {
  assert.ok(existsSync(chrome), 'Installed Chrome required; set CHROME_PATH to its executable.')
  browser = await chromium.launch({ headless: true, executablePath: chrome,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--enable-unsafe-swiftshader', '--disable-background-networking', '--disable-crash-reporter'] })
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  listen(page)
  const click = (name: string) => page.getByRole('button', { name, exact: true }).first().click()
  await page.goto(url)
  await page.waitForSelector('canvas')
  await page.evaluate(async () => { await navigator.serviceWorker.ready; await document.fonts.ready })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.waitForTimeout(950)
  await shot(page, 'landing')
  await click('Settings')
  for (const [arena, id] of [['Training Hall', 'hall'], ['Night Rooftop', 'roof'], ['Dark Studio', 'studio']]) {
    await click(arena)
    if (id !== 'studio') {
      await click('Close')
      await page.waitForTimeout(750)
      await shot(page, id)
      await click('Settings')
    }
  }
  await click('Table-Level (Real)')
  await click('Free Cursor')
  await click('Close')
  await click('Start Match')
  await page.getByText('Click or Space to serve').waitFor()
  await page.waitForTimeout(600)
  await shot(page, 'level')
  await page.mouse.move(1240, 380)
  await page.keyboard.press('Space')
  await page.locator('.point').waitFor({ timeout: 30000 })
  await click('Pause')
  await click('Last point')
  await click('0.4×')
  await page.waitForTimeout(650)
  await shot(page, 'replay')
  await click('Exit replay')
  await click('AI Coach')
  await click('Lost Points')
  await shot(page, 'coach')
  await click('Close')
  await click('Return to Studio')
  if (process.env.TEST_VISION) {
    for (const offline of [false, true]) {
      await context.setOffline(offline)
      if (offline) await page.reload()
      await click('Motion Workout')
      await click('Right')
      await click('Enable camera')
      const status = page.locator('.camera-guide [role="status"], .motion-setup [role="alert"]')
      await status.waitFor()
      await page.waitForFunction(() => {
        const value = document.querySelector('.camera-guide [role="status"], .motion-setup [role="alert"]')?.textContent ?? ''
        return /Show shoulders|Face a soft light|unavailable|denied|stopped|timed out|No available|No camera/.test(value)
      }, undefined, { timeout: 100000 })
      console.log('Camera', offline ? 'offline' : 'online', await status.innerText())
      const visionFiles = await page.evaluate(async () => (await (await caches.open('velox-pose-lite-v1')).keys()).map(x => x.url))
      assert.ok(visionFiles.some(file => file.endsWith('.task')) && visionFiles.some(file => file.endsWith('.wasm')))
      await page.waitForTimeout(1250)
      assert.match(await status.innerText(), /Show shoulders|Face a soft light/)
      await click('Close')
    }
    await context.setOffline(false)
  }
  await click('Motion Workout')
  await click('Right')
  await page.getByRole('switch', { name: 'Demo Pose Simulation' }).click()
  await click('Start demo')
  await page.getByText('Simulated').waitFor()
  await page.waitForTimeout(1800)
  await shot(page, 'motion')
  await click('Pause')
  await click('Finish')
  await page.getByText('Workout recap').waitFor()
  await click('Exit')
  await page.getByText('Motion Workout', { exact: true }).waitFor()
  await click('Online / Phone')
  await page.getByText('Offline / No Server Connected').waitFor()
  await page.getByText('Local Elo · 1200').waitFor()
  await click('Use local relay · /ws')
  await click('Create room')
  await page.getByText('Waiting for player two', { exact: true }).waitFor()
  const roomTitle = await page.getByRole('heading', { name: /^Room / }).innerText()
  const rival = await peer(relay.url)
  try {
    rival.send({ type: 'join', code: roomTitle.slice(5), input: 'pointer' })
    await rival.next('room')
    await page.getByText('Both players connected', { exact: true }).waitFor()
    await click('Ready')
    rival.send({ type: 'ready' })
    await page.getByText('Click or Space to serve').waitFor()
    await page.keyboard.press('Space')
    await rival.next('snapshot', s => s.phase === 'live')
    await page.getByRole('button', { name: 'Exit match', exact: true }).waitFor()
    await click('Exit match')
  } finally { await rival.close() }
  await click('Online / Phone')
  await click('Pair phone racket')
  await click('Simulate controller')
  await page.getByText('Loopback', { exact: true }).waitFor()
  await page.waitForTimeout(1350)
  await shot(page, 'pair')
  await click('Play with phone')
  await page.getByText('Tap Serve / Trigger or Space').waitFor()
  await click('Exit match')
  const phone = await context.newPage()
  listen(phone)
  const requests: string[] = []
  phone.on('request', r => requests.push(r.url()))
  await phone.setViewportSize({ width: 390, height: 844 })
  await phone.goto(url + '?relay=' + encodeURIComponent('wss://relay.example/') + '#controller=ABC234')
  await phone.getByText('Enable Motion Sensors').waitFor()
  assert.equal(await phone.locator('canvas').count(), 0)
  assert.ok(!requests.some(r => /three-core|three-webgl|fiber-/.test(r)), requests.join(' '))
  await shot(phone, 'phone')
  await phone.close()
  assert.deepEqual(errors, [])
  console.log('Browser smoke passed', browser.version())
} finally {
  await browser?.close()
  await server.close()
  await relay.close()
}
