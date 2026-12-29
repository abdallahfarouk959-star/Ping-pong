# VELOX V2 morning report

Branch: `feat/v2-velox` · Local audit completed December 29, 2026.

Phases 0–5 were preserved. The original uncommitted Phase 6 work was audited, completed and committed. Control fixes, online integration and performance polish have separate commits. Nothing was deployed or pushed.

## Commits and phases

| Phase | Result | Commit |
| --- | --- | --- |
| 0 | V1 baseline: local pointer physics, scoring, tests and offline PWA | `57ac81b` |
| 1 | Table-Level (Real) viewpoint, eye height, parallax and spin cues | `0f8ec64` |
| 2 | Pose worker and fallback, calibration, motion input, workouts and distant UI | `99bf5e5` |
| 3 | AI playstyles, procedural arenas, spatial impact sounds, daily drills and progression | `ff604e4` |
| 4 | Bounded instant replay, coach heatmaps, weakness drills and ghost challenges | `5718944` |
| 5 | Lightweight phone companion, QR pairing, sensor bridge and hybrid footwork | `322eade` |
| Playability | Mouse capture/fullscreen, phone intent and assist, motion reach and dwell repairs | `9fd68e0` |
| 6 | Authoritative relay/server, browser lobby and HUD, private rooms, matchmaking, reconnect and controller relay | `c414219` |
| 7 | Graphics budgets, telemetry, responsive grouping and expanded Chrome verification | `c8a5796` |
| Final audit | This report and final verification record | Commit containing this file: `git log -1 --format="%h %s" -- V2_MORNING_REPORT.md` |

## Real-world control bugs: findings and fixes

### Mouse

- Absolute cursor positioning allowed the OS cursor to reach the Windows taskbar and browser chrome. Active mouse play now defaults to Pointer Lock. Relative movement updates clamped virtual paddle coordinates; reversing direction responds immediately at either limit. Free Cursor remains selectable and persisted in Settings.
- There was no fullscreen control. Landing, HUD and Settings now expose a toggle; `F` also toggles fullscreen. `fullscreenchange` synchronizes the button, and rejected fullscreen requests are handled.
- Unlocking capture now clears pressed/velocity state and pauses local play. Resume requests capture within the click gesture. Menus, settings, replay and match results release capture and restore the OS cursor. Capture failures show a click-to-capture hint. Keyboard shortcuts ignore text fields.
- Expanded browser testing found a rapid Resume/unlock race: the second unlock could arrive before the queued acquisition event. Capture now records pending ownership and recognizes that unlock, and the same rapid sequence passes in Chrome.
- The custom racket cursor now receives virtual coordinates while locked instead of stale absolute `clientX/Y`. Active gameplay explicitly prevents overscroll and text selection. Event listeners and capture are released on teardown.
- Online matches remain authoritative and cannot be locally paused; Escape releases the mouse without freezing the other player's match.

### Phone as a racket

- Tilt, gyro motion and acceleration previously repositioned the paddle while the same movement generated a shot. The player could swing correctly and move the racket away from contact. Swing Assist is now ON by default: a soft, bounded prediction guides the paddle to the incoming ball's lateral band. Height is stable in assist mode. Manual Tilt remains available; hybrid mode retains webcam footwork with bounded racket reach. Online clients also apply the guide before sending input.
- Magnitude-only swing detection accepted backwards acceleration and follow-through. A shot now requires a positive forward impulse of at least `0.65` in normalized units (approximately 4.1 m/s² along negative device Z at 1× sensitivity), plus the existing swing detector. A 300 ms lockout rejects another physical gesture. During lockout the detector cannot mutate an already accepted shot; accepted gestures are copied. Forward direction assumes an upright phone with its screen facing the player. This grip convention needs physical confirmation across devices.
- Calibrate Neutral Grip, Invert Left/Right, sensitivity and tilt deadzone are explicit. Neutral grip, hand and tuning persist in `localStorage`; previously sensitivity/hand/grip were lost on reload. A default 4° deadzone suppresses resting tilt drift. Inversion changes lateral axes without reversing forward intent or vertical spin.
- Accelerometer-only orientation fallback previously overwrote valid orientation events whenever gyro data was absent. It now estimates orientation from gravity only when orientation events are actually unavailable.
- The phone shows a live orientation arrow, forward impulse meter and hit-confirmation flash; haptics remain optional. Live sensor feedback writes to DOM refs, not per-frame React state.
- Pairing now distinguishes **Host not waiting — start pairing below** from **Waiting — scan now**. Start pairing remains prominent. The pairing modal reports roll/pitch/impulse, sensor Hz and RTT. Direct LAN WebRTC defaults on; text explains `Peer` versus `Relay` and the extra internet trip through a Cloudflare relay. Opening a valid controller link automatically attempts pairing, including custom relay links.

### Webcam and Motion Workout

- **Touchless dwell was completely broken:** `TouchlessButton` created a button ref but never attached it. Its timer therefore returned before hit-testing. The ref is now attached. Hit zones are enlarged without overlapping adjacent pause-menu rows; dwell takes 0.8 seconds and displays radial progress. Inert controls cannot activate.
- The hand cursor is now a luminous off-white/cyan ring with a dark outline and glow. Its slight smoothing is shared with dwell hit-testing so the visible location and activation location agree.
- Pause, Resume, Rematch and Finish/Exit have large dwell targets. The Motion Pause menu explicitly separates analysis and Settings under **At laptop · click these tools**, so click-only tools do not pretend to support hover navigation.
- Wrist and elbow tracking previously required a narrow inside-frame margin and the same confidence as calibration. A normal wide swing could mark the whole player untracked and eventually pause. Gameplay now accepts modest edge extension and lower arm confidence while still requiring visible torso landmarks. Calibration retains the stricter full-body guide.
- Arm reach was hard-clamped to 0.315 table units. Reach now adds a bounded allowance controlled by Swing Assist / Forgiveness, default 65%, while retaining body movement for wide corners. The same setting adds up to 115 mm of contact forgiveness and 55 ms of late-swing allowance locally. Pointer collision radii, local pointer timing and network fairness are unaffected.
- Stale/out-of-order pose timestamps are ignored before they can change paddle position or create a velocity spike. Tracking-loss text explains how to recover and only a sustained 2.5-second loss pauses active local play.
- Optional Motion Debug Overlay draws the hand velocity vector and torso midline, and displays Forehand/Backhand, swing-window status, tracking confidence, camera FPS and inference time. Toggle it in Settings.
- Coordinate mirroring was traced through mirrored camera pixels, anatomical label correction and positive game X. Upward motion already produces positive game Y/topspin, and downward motion produces Slice/backspin. Those conventions were retained and covered by synthetic regressions; no speculative extra X or Y inversion was added.
- One Euro stationary-jitter suppression and fast-reach response passed existing 2D/3D tests; existing filter tuning was retained. Reach and tracking validity, rather than extra filtering lag, caused the verified edge failures.
- Cardio Rally was exercised through repeated misses, automatic feeds, pause/resume and the 30 Hz demo; no serve deadlock reproduced. A separate verified workout defect was fixed: HIIT discarded elapsed time crossing a work/rest boundary. It now carries the remainder into the next phase and ignores nonfinite deltas.
- Camera fallback initialization now closes a model that finishes creating after cancellation. Existing worker termination, image bitmap closing, stream-track stopping and model/blob URL cleanup were checked.

## Phase 6 audit

- The relay owns physics and both seats. Browser clients send validated input and render bounded prediction; they do not send scores or ball positions.
- The 140 ms online arrival grace is gated by network seats. The local pointer route still uses its existing swept collision path. Side-relative spin, coordinates, serving and dual-seat sampling were reviewed; all V1 physics tests pass.
- Private room/invitation flow, strict pointer versus motion/phone queues, mutually opted-in Any Input matchmaking, readiness/rematch, ping, 15-second reconnect and phone relay are present. Elo is a device-local display, not a server-verified competitive rating.
- `server` and `preview` both preserve `allowedHosts: ['.trycloudflare.com']` and `/ws` → `ws://127.0.0.1:8787` with `ws: true`. `changeOrigin` was unnecessary. Chrome room play passed through the preview proxy; this is a real WebSocket upgrade test.
- `server/node_modules/` and `server/dist/` are explicitly ignored in addition to the existing recursive ignore rules. Neither directory is tracked.

## Phase 7 performance and disposal

| Setting | DPR cap | Decorative shadow detail | Ball-trail segments | Impact-ring cap / segments |
| --- | ---: | --- | ---: | ---: |
| Performance | 1.0 | Base contact shading | 4 | 1 / 20 |
| Balanced | 1.25 | Table/net and foot detail | 8 | 2 / 32 |
| Quality | 1.5 | Full decorative detail | 12 | 4 / 48 |
| Auto | Resolves to a preset | Performance for reported memory ≤8 GB or logical cores ≤4; otherwise Balanced | As preset | As preset |

Auto is a conservative hardware hint, not an FPS guarantee or an adaptive benchmark. Browsers that expose neither hint start at Balanced. Impact objects are pooled and bounded; reduced-motion mode caps the ring count at one. Existing inexpensive contact shading stays readable on Performance.

Stats is optional and shows averaged render FPS/frame interval, vision FPS/inference time when active, and online RTT. Frame sampling uses mutable counters, with text refreshed twice per second. There are no per-frame React state updates.

Landing groups Quick Match above Motion Workout, Drills & Coach and Online / Phone, while retaining the immediate live preview and racket cursor. Chrome checks and screenshots covered 1280×720, 1440×900 and 390×844; primary controls stayed inside each viewport.

Disposal review covered Fiber-owned `useFrame` subscriptions and JSX geometries/materials; explicit disposal of replacement ball-trail geometries; arena and cached textures; UI intervals/animation frames/listeners; fullscreen/pointer-lock listeners; vision workers/models/bitmaps/MediaStreams; SoundEngine nodes/AudioContext; and both WebSocket clients/WebRTC channels. Automated sessions close the browser, preview and relay in teardown. This was source review plus lifecycle smoke testing, not a long-duration heap/GPU leak benchmark.

## Verification

All checks ran sequentially. npm cache, TEMP/TMP and Playwright's browser path were set under `D:\DevCache\`. Installed Google Chrome **158.0.8127.108** was used through `playwright-core`; no Chromium download was performed.

### Passed Locally (Automated/Simulated)

| Check | Result |
| --- | --- |
| Root `npx tsc --noEmit` | Pass; strict typing, no `any` in app/server/test source |
| Full root test suite | **52/52 pass**, including V1 physics, motion/workout, phone/control and performance tests |
| Server typecheck and build | Pass; bundled Node server ~47.2 kB |
| Dedicated multiplayer suite | **5/5 pass**: validation, private room/rally/reconnect/ping, queues, controller relay and real 15-second abandoned-room expiry |
| Loopback RTT | Approximately 15–16 ms including test polling; not an internet measurement |
| Root production build | Pass; PWA generated successfully |
| Installed Chrome browser smoke | Pass; no page/console errors |
| Fullscreen | Button entry and `F` exit pass; state synchronized |
| Pointer Lock | Match-start capture, relative cursor update, unlock→pause and rapid Resume/relock/unlock pass |
| Graphics/Stats | All four modes switch; render stats update |
| Responsive primary controls | Pass at all three requested sizes; screenshots inspected |
| Online UI and actual proxy | Offline / No Server Connected, local Elo 1200, real room join/ready/serve/HUD/exit pass through preview `/ws` |
| Motion and phone | Demo workout plus simulated controller flows pass; physical sensors not simulated as proof of hardware behavior |
| Offline reload | Pass after service-worker installation; cached canvas app and Settings load with browser context offline |
| PWA binary exclusion | Cached precache requests and generated manifest exclude `.task` and `.wasm`; models/WASM remain opt-in runtime cache downloads |
| Fresh mobile controller route | Isolated browser context with service workers blocked: no canvas and no `three-core`, `three-webgl` or Fiber requests |
| Process cleanup | Chrome profiles closed, preview/relay stopped; no task-owned Vite/relay/Chrome processes left |
| Temporary artifact deletion | Blocked by automatic approval review; the two task directories below remain outside the repository |

Chrome reports a non-failing `THREE.Clock` deprecation warning from the existing rendering dependency. No vendor patch or warning suppression was added.

Automatic approval review rejected deletion of `D:\DevCache\temp\velox-v2-audit` and `D:\DevCache\temp\velox-v2-smoke`, including a separate attempt to remove only the baseline dependency junction. The only stated reason was **blocked by policy**. Those directories remain for manual cleanup; the first contains a junction at `baseline\node_modules` pointing to the workspace dependencies, so remove that junction itself before recursively deleting the audit directory. The smoke directory contains task screenshots. No repository files or existing dependency directories were deleted. This cleanup limitation is separate from the passing functional checks.

### Needs Physical Testing

| Test | What to verify |
| --- | --- |
| Real-room webcam | Left/right correspondence for both hands; topspin/backspin; ordinary and edge reaches at 1.8–2.5 m, varied lighting and clothing; tracking-loss recovery |
| Distant dwell UX | Comfortably hit Pause and resume/rematch/finish from ~2 m; no accidental dwell during real swings; tune forgiveness/deadzone to preference |
| Phone sensors over HTTPS | iOS/Android permission prompts, upright neutral grip, negative-Z forward convention, sensitivity/inversion, swing power/spin and 300 ms lockout |
| Direct LAN WebRTC | Two real Wi-Fi devices establish `Peer`; compare RTT and feel against `Relay`; real-device haptics |
| Cloudflare/internet | Actual public tunnel hostname, HTTPS sensors, two remote players, variable latency/jitter and network interruption recovery |
| Intel UHD 620 live FPS | Native GPU rendering with Stats visible on each preset, then webcam inference active; headless Chrome uses software WebGL and is not a GPU performance benchmark |
| Windows/browser shell | Physical mouse sweeps cannot reach taskbar/chrome under capture; natural Esc behavior and fullscreen recovery across alt-tab/display changes |
| Long-duration stability | Extended webcam, arena switching, phone reconnect and replay sessions with GPU/heap monitoring |

## V1 versus V2 bundle and PWA sizes

V1 source was rebuilt from `57ac81b` in an isolated `D:\DevCache\temp\` directory using the same installed build toolchain. The working branch and existing V2 history were not changed. Sizes below are build outputs, not initial network transfer or live RAM usage.

| Metric | V1 baseline | V2 final polish |
| --- | ---: | ---: |
| All emitted asset JavaScript | 1,355,844 bytes / 1,324.07 KiB | 1,820,531 bytes / 1,777.86 KiB |
| Sum of gzip-compressed JS assets | 376.70 KiB | 520.65 KiB |
| Entry JS file | 256.64 KiB | 216.98 KiB |
| Emitted CSS | 21.22 KiB | 35.26 KiB |
| Workbox reported precache | 18 entries / 1,431.95 KiB | 25 entries / 1,899.26 KiB |
| Unique precache files / bytes | 15 / 1,466,312 | 22 / 1,944,843 |
| Pose model/WASM in precache | None | None |

The raw Workbox manifest repeats generated icon/manifest entries; unique file totals above avoid double counting. V2 adds about **467.31 KiB** to precache (+32.6%), including the lazy vision worker/runtime JavaScript, controller and online code. The external Pose Lite model and WASM binaries still download only when camera tracking is enabled. The fresh phone route was checked independently from the desktop service worker so its no-Three.js result is not obscured by desktop precaching.

## Exact PowerShell run commands

Use the following environment block in **each new terminal** before npm commands. These variables are process-local.

```powershell
Set-Location 'D:\Abdallah Projects\Ping-Pong'
$env:npm_config_cache = 'D:\DevCache\npm-cache'
$env:TEMP = 'D:\DevCache\temp'
$env:TMP = 'D:\DevCache\temp'
$env:PLAYWRIGHT_BROWSERS_PATH = 'D:\DevCache\ms-playwright'
New-Item -ItemType Directory -Force -Path $env:npm_config_cache, $env:TEMP, $env:PLAYWRIGHT_BROWSERS_PATH | Out-Null
```

Development app, terminal 1:

```powershell
npm run dev -- --host 0.0.0.0 --port 5173 --strictPort
```

Relay, terminal 2 (run the environment block first):

```powershell
# Dependencies are already installed locally. Use npm --prefix server ci on a fresh checkout.
npm --prefix server run build
npm --prefix server run serve
```

The relay binds to `127.0.0.1:8787` by default; Vite proxies `/ws`. In Online / Phone, choose **Use local relay · /ws**, then Create room/Join/Quick Matchmaking or Start pairing. For another device, use the app's HTTPS tunnel URL. There is no need to expose port 8787 separately.

Production/offline preview, terminal 1 in place of the development server:

```powershell
npm run build
npm run preview -- --host 0.0.0.0 --port 4173 --strictPort
```

Open `http://localhost:4173/` online once, allow the service worker to install, then reload with the browser offline. Mouse play remains available. Webcam offline use additionally requires one successful online camera-model download on that device. Online multiplayer and a server-relayed phone connection require connectivity.

Cloudflare HTTPS tunnel, terminal 3, with `cloudflared` installed and on PATH:

```powershell
# For the development server:
cloudflared tunnel --url http://localhost:5173

# Or, instead, for production preview:
cloudflared tunnel --url http://localhost:4173
```

Open the printed `https://…trycloudflare.com` URL on both devices, start host pairing, then scan its QR code. Both Vite modes allow that hostname and proxy WebSockets. The Cloudflare executable was not available on PATH during this audit; no external tunnel was launched or claimed as tested.

Sequential verification commands (run the environment block first):

```powershell
npx tsc --noEmit
npm test
npm --prefix server run typecheck
npm --prefix server run build
npm run test:online
npm run build
$env:CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm run smoke
```

`npm run smoke` starts and stops its own preview and loopback relay. It uses installed Chrome and never requests a browser download. Stop manually launched dev/preview/relay/tunnel processes with `Ctrl+C` in their respective terminals.
