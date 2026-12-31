/* Vermillion Sentinel. Adapted from Crimson ASCII Eye.
MIT License

Copyright (c) 2026 larp.archive

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

(() => {
  const canvas = document.getElementById("sentinel-eye");
  const ctx = canvas.getContext("2d", { alpha: false });

  if (!ctx) return;
  const control = document.getElementById("sentinel-pause");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let running = !motion.matches, visible = true, pending = 0;
  function schedule() {
    if (visible && !document.hidden && !pending) pending = requestAnimationFrame(frame);
  }
  function syncButton() {
    control.textContent = running ? "Pause" : "Play";
    control.setAttribute("aria-label", control.textContent + " Sentinel animation");
  }
  function setRunning(active) {
    running = active;
    if (!active) {
      blinkT = -1; clickPulse = glitchPulse = 0;
      yaw = pitch = vyaw = vpitch = 0;
    }
    syncButton();
    schedule();
  }
  const cfg = {
    accent: [0.90, 0.10, 0.16], // deep muted gothic oxblood-crimson (matches original ink aesthetic)
    asciiDetail: 110,           // mobile rendering density
    eyeSize: 1.05,              // balanced sleek eye scale relative to monitor
    mouseSens: 1.0,
    autoBlink: true,
    blinkSpeed: 0.55,           // slower, heavier, hypnotic natural blink by default
    blinkInterval: 8.0,         // seconds between natural blinks

    showCodeBg: false,
    antiFlicker: false,         // calm smooth mode: minimal glyph ramp, zero jitter, gentler contrast
  };

  // Rich 57-char raw code/ink ramp + silky eye-friendly minimal ramp for Soft / No-Flicker Mode
  const RAMP_RAW  = " .'`^,:;i!l><~+-_?][}{1)(|/tfjrxnvczXJCLQ0OZmwq*#MW&8%B@$";
  const RAMP_SOFT = " .·:-=+*#%@";
  let activeRamp = RAMP_RAW;
  let activeRampLen = activeRamp.length;

  const CODE_BG = [
    "class CrimsonEyeEngine(SphericalASCII):",
    "    def project(self, nx, ny, nz, yaw, pitch):",
    "        x1 = nx * cos(-yaw) + nz * sin(-yaw)",
    "        z1 = -nx * sin(-yaw) + nz * cos(-yaw)",
    "        y2 = ny * cos(pitch) - z1 * sin(pitch)",
    "        rad = hypot(u - 0.5, v - 0.5)",
    "        pupil_r = 0.132 * self.pupil_scale",
    "        veins = abs(sin(ang*16 + sin(rad*26)*2.4))**10",
    "        return ascii_ramp[density * 56]",
  ];

  // GPU-friendly pre-rendered glyph atlas (57 glyphs x 48 tonal palette rows)
  const PAL_GRAY = 16;   // rows 0..15: chalk-white & sclera grayscale
  const PAL_ACC  = 16;   // rows 16..31: rich accent/crimson tones
  const PAL_MIX  = 16;   // rows 32..47: bright accent-to-white blend (iris fibers, veins)
  const PAL_TOTAL = PAL_GRAY + PAL_ACC + PAL_MIX;
  const atlasCanvas = document.createElement("canvas");
  const atlasCtx = atlasCanvas.getContext("2d");
  let atlasCellW = 6, atlasCellH = 9;

  function buildGlyphAtlas() {
    activeRamp = cfg.antiFlicker ? RAMP_SOFT : RAMP_RAW;
    activeRampLen = activeRamp.length;
    atlasCellW = Math.max(4, Math.ceil(CELL_W));
    atlasCellH = Math.max(6, Math.ceil(CELL_H));
    atlasCanvas.width = activeRampLen * atlasCellW;
    atlasCanvas.height = PAL_TOTAL * atlasCellH;

    atlasCtx.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height);
    atlasCtx.font = `${cfg.antiFlicker ? "" : "bold "}${FONT_SIZE}px Consolas, "Courier New", monospace`;
    atlasCtx.textBaseline = "top";
    atlasCtx.textAlign = "left";

    const [ar, ag, ab] = cfg.accent;
    const dim = cfg.antiFlicker ? 0.78 : 1.0;

    for (let p = 0; p < PAL_TOTAL; p++) {
      let r = 0, g = 0, b = 0;
      if (p < PAL_GRAY) {
        // Cold xerox chalk-silver grayscale (gentler in Soft Mode)
        const k = (0.16 + (p / (PAL_GRAY - 1)) * 0.78) * dim;
        r = k * 0.95; g = k * 0.96; b = k * 0.99;
      } else if (p < PAL_GRAY + PAL_ACC) {
        // Deep, moody dried-blood crimson (no neon overboost!)
        const idx = p - PAL_GRAY;
        const k = (0.14 + (idx / (PAL_ACC - 1)) * 0.88) * (cfg.antiFlicker ? 0.86 : 1.0);
        r = Math.min(1, ar * k);
        g = Math.min(1, (ag + 0.015) * k);
        b = Math.min(1, (ab + 0.020) * k);
      } else {
        // Clean muted crimson -> cold chalk-silver transition
        const idx = p - (PAL_GRAY + PAL_ACC);
        const m = idx / (PAL_MIX - 1);
        r = Math.min(1, (ar * 0.94 * (1 - m) + 0.88 * m) * dim);
        g = Math.min(1, ((ag + 0.02) * (1 - m) + 0.89 * m) * dim);
        b = Math.min(1, ((ab + 0.025) * (1 - m) + 0.92 * m) * dim);
      }

      atlasCtx.fillStyle = `rgb(${(r * 255) | 0},${(g * 255) | 0},${(b * 255) | 0})`;
      const py = p * atlasCellH;
      for (let i = 1; i < activeRampLen; i++) {
        atlasCtx.fillText(activeRamp[i], i * atlasCellW, py);
      }
    }
  }

  // 100% procedural gothic xerox iris & skin texture (512x512 RGBA, zero external images!)
  const texW = 512, texH = 512;
  const texData = new Uint8ClampedArray(texW * texH * 4);
  (() => {
    function hn(x, y, s) {
      return 0.5 + 0.5 * (
        Math.sin(x * 2.3 + y * 3.1 + s) * 0.45 +
        Math.cos(x * 5.7 - y * 4.9 + s * 1.6) * 0.30 +
        Math.sin(x * 13.1 + y * 11.7 - s * 2.1) * 0.15 +
        Math.cos(x * 27.3 - y * 23.9 + s * 0.7) * 0.10
      );
    }
    function ss(e0, e1, x) {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0 + 1e-6)));
      return t * t * (3 - 2 * t);
    }
    for (let y = 0; y < texH; y++) {
      const v = y / (texH - 1);
      const dv = v - 0.50;
      for (let x = 0; x < texW; x++) {
        const u = x / (texW - 1);
        const du = u - 0.50;
        const rad = Math.hypot(du, dv);
        const ang = Math.atan2(dv, du);

        const n1 = hn(u * 6.5, v * 6.5, 1.3);
        const n2 = hn(u * 14.0, v * 14.0, 3.7);
        const n3 = hn(u * 29.0, v * 29.0, 7.1);
        const fbm = 0.52 * n1 + 0.32 * n2 + 0.16 * n3;

        const rays =
          0.48 * Math.pow(Math.abs(Math.sin(ang * 8.0 + n1 * 1.4)), 3.0) +
          0.36 * Math.pow(Math.abs(Math.cos(ang * 15.0 - rad * 18.0)), 4.0) +
          0.28 * Math.pow(Math.abs(Math.sin(ang * 27.0 + Math.sin(rad * 22.0) * 1.8)), 2.0);
        const dMid = rad - 0.17;
        const irisPatch = Math.max(0, Math.min(1, 0.28 + 0.52 * fbm + 0.42 * rays - 0.38 * Math.exp(-(dMid * dMid) / 0.008)));
        const irR = Math.min(1, 0.42 + 0.58 * irisPatch);
        const irG = Math.max(0, Math.min(1, (irisPatch - 0.24) * 1.05));
        const irB = Math.max(0, Math.min(1, (irisPatch - 0.22) * 1.08));

        const duC = u - 0.26, dvC = v - 0.78;
        const duB = u - 0.72, dvB = v - 0.22;
        const cheekBias = Math.exp(-(duC * duC / 0.08 + dvC * dvC / 0.06)) * 0.42;
        const browBias = Math.exp(-(duB * duB / 0.10 + dvB * dvB / 0.05)) * 0.24;
        const skinV = Math.max(0, Math.min(1, fbm * 0.88 + cheekBias + browBias - 0.16));
        const skR = Math.min(1, skinV * 1.12);
        const skG = Math.max(0, Math.min(1, (skinV - 0.28) * 1.25));
        const skB = Math.max(0, Math.min(1, (skinV - 0.26) * 1.25));

        const inIris = ss(0.38, 0.30, rad);
        const p = (y * texW + x) * 4;
        texData[p]     = ((irR * inIris + skR * (1 - inIris)) * 255) | 0;
        texData[p + 1] = ((irG * inIris + skG * (1 - inIris)) * 255) | 0;
        texData[p + 2] = ((irB * inIris + skB * (1 - inIris)) * 255) | 0;
        texData[p + 3] = 255;
      }
    }
  })();

  // Precomputed full-screen per-cell geometry tables
  let W = 0, H = 0, eyeCols = 300, eyeRows = 120;
  let CELL_W = 6, CELL_H = 9, FONT_SIZE = 9, offX = 0, offY = 0;
  let grain, tAx, tAy, tNx, tNy, tNz, tTiltX, tTiltY, tArch, tSkinN, tLashU, tLashL, tVignette, tPullMask;
  let rowShift = new Int16Array(400);

  function hashNoise(x, y, seed) {
    return 0.5 + 0.5 * (
      Math.sin(x * 2.3 + y * 3.1 + seed) * 0.45 +
      Math.cos(x * 5.7 - y * 4.9 + seed * 1.6) * 0.30 +
      Math.sin(x * 13.1 + y * 11.7 - seed * 2.1) * 0.15 +
      Math.cos(x * 27.3 - y * 23.9 + seed * 0.7) * 0.10
    );
  }

  function smoothstep(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0 + 1e-6)));
    return t * t * (3 - 2 * t);
  }

  function resize() {
    const dpr = Math.max(1.5, Math.min(window.devicePixelRatio || 1, 2.25));
    W = Math.floor(canvas.clientWidth * dpr);
    H = Math.floor(canvas.clientHeight * dpr);
    if (!W || !H) return;
    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = false;

    // 100% full-screen seamless ASCII grid (zero vertical black cutoff bars on 16:9 / 21:9!)
    eyeCols = Math.max(72, Math.min(cfg.asciiDetail, Math.floor(W / 4.2)));
    CELL_W = W / eyeCols;
    CELL_H = CELL_W * 1.46; // crisp monospace terminal aspect
    eyeRows = Math.max(40, Math.ceil(H / CELL_H));
    FONT_SIZE = Math.max(6, Math.round(CELL_H * 1.08));
    offX = 0;
    offY = Math.floor((H - eyeRows * CELL_H) * 0.5);

    const n = eyeCols * eyeRows;
    grain = new Float32Array(n);
    tAx = new Float32Array(n);
    tAy = new Float32Array(n);
    tNx = new Float32Array(n);
    tNy = new Float32Array(n);
    tNz = new Float32Array(n);
    tTiltX = new Float32Array(n);
    tTiltY = new Float32Array(n);
    tArch = new Float32Array(n);
    tSkinN = new Float32Array(n);
    tLashU = new Float32Array(n);
    tLashL = new Float32Array(n);
    tVignette = new Float32Array(n);
    tPullMask = new Float32Array(n);
    rowShift = new Int16Array(eyeRows + 4);

    // Isotropic eye coordinate scaling controlled by cfg.eyeSize (clean breathing room on desktop!)
    const unitPx = Math.min(W * 0.5625, H) * 0.50 * cfg.eyeSize;
    const invUnit = 1.0 / Math.max(10, unitPx);
    const halfW = W * 0.5, halfH = H * 0.5;
    const rSphere = 1.18, rSphere2 = rSphere * rSphere, invR = 1.0 / rSphere;
    let s = 6661337;

    for (let r = 0; r < eyeRows; r++) {
      const py = offY + (r + 0.5) * CELL_H;
      const ay = (py - halfH) * invUnit;
      const nyScreen = (py - halfH) / Math.max(1, halfH);
      for (let c = 0; c < eyeCols; c++) {
        const idx = r * eyeCols + c;
        const px = (c + 0.5) * CELL_W;
        const ax = (px - halfW) * invUnit;
        const nxScreen = (px - halfW) / Math.max(1, halfW);

        tAx[idx] = ax;
        tAy[idx] = ay;
        tNx[idx] = ax * invR;
        tNy[idx] = ay * invR;
        const r2 = ax * ax + ay * ay;
        tNz[idx] = r2 < rSphere2 ? Math.sqrt(rSphere2 - r2) * invR : 0.0;

        const tx = ax * 0.97 + ay * 0.20;
        const ty = -ax * 0.20 + ay * 0.97;
        tTiltX[idx] = tx;
        tTiltY[idx] = ty;
        const abx = Math.abs(tx);
        if (abx < 1.46) {
          const u = 1.0 - (tx / 1.46) * (tx / 1.46);
          // Exponent 0.86 creates crisp, sharp almond corners where upper & lower lids meet cleanly!
          tArch[idx] = Math.pow(Math.max(0, u), 0.86);
        } else {
          tArch[idx] = 0.0;
        }

        // Smooth skin blink-pull mask: only skin directly above/below the eyelid moves during blinks (zero side seams!)
        tPullMask[idx] = smoothstep(1.68, 0.95, abx) * smoothstep(1.55, 0.35, Math.abs(ty));

        // Organic radial screen fade so grunge dissolves smoothly near monitor edges with zero box cutoff
        const ed = Math.hypot(nxScreen * 0.92, nyScreen * 0.96);
        tVignette[idx] = 1.0 - smoothstep(0.68, 1.18, ed) * 0.82;

        tSkinN[idx] = hashNoise(ax * 7.8, ay * 8.8, 2.4);
        tLashU[idx] =
          Math.sin(tx * 28.0 + Math.sin(ty * 17.0) * 2.2) +
          0.62 * Math.cos(tx * 53.0 - ty * 12.0) +
          0.25 * Math.sin(tx * 89.0 + ty * 7.0);
        tLashL[idx] =
          Math.sin(tx * 24.0 - Math.cos(ty * 15.0) * 1.9) +
          0.55 * Math.cos(tx * 47.0 + ty * 11.0);

        s = (s * 1664525 + 1013904223) >>> 0;
        grain[idx] = ((s / 4294967296) - 0.5) * 0.14;
      }
    }

    buildGlyphAtlas();
  }


  // Pointer tracking (mouse + touch)
  let targetMX = 0.0, targetMY = 0.0;
  let lastMoveTime = performance.now() * 0.001;
  let clickPulse = 0.0, glitchPulse = 0.0;
  let blinkT = -1.0, nextBlink = 5.5;

  function updatePointer(clientX, clientY) {
    if (!running || !visible) return;
    const rect = canvas.getBoundingClientRect();
    targetMX = Math.max(-1, Math.min(1, (clientX - rect.left - rect.width/2) / (rect.width * .82)));
    targetMY = Math.max(-1, Math.min(1, (clientY - rect.top - rect.height/2) / (rect.height * .95)));
    lastMoveTime = performance.now() * 0.001;
  }
  window.addEventListener("pointermove", e => updatePointer(e.clientX,e.clientY), {passive:true});
  canvas.addEventListener("pointerdown", e => {
    if (!running) return;
    updatePointer(e.clientX,e.clientY);
    blinkT = 0; clickPulse = 1; glitchPulse = .34;
  }, {passive:true});

  // Gaze spring physics state
  let yaw = 0, pitch = 0, vyaw = 0, vpitch = 0, pupilScale = 1.0;
  let prevTime = performance.now() * 0.001;

  // Fast bilinear texture lookup (zero allocations)
  let sr = 0.35, sg = 0.08, sb = 0.09;
  function sampleTexBilinear(u, v) {
    if (!texData) { sr = 0.35; sg = 0.08; sb = 0.09; return; }
    const fx = Math.max(0, Math.min(texW - 1.001, u * (texW - 1)));
    const fy = Math.max(0, Math.min(texH - 1.001, v * (texH - 1)));
    const x0 = fx | 0, y0 = fy | 0;
    const dx = fx - x0, dy = fy - y0;
    const w00 = (1 - dx) * (1 - dy), w10 = dx * (1 - dy);
    const w01 = (1 - dx) * dy,       w11 = dx * dy;
    const p00 = (y0 * texW + x0) * 4;
    const p10 = p00 + 4;
    const p01 = p00 + texW * 4;
    const p11 = p01 + 4;
    const inv = 1 / 255;
    sr = (texData[p00] * w00 + texData[p10] * w10 + texData[p01] * w01 + texData[p11] * w11) * inv;
    sg = (texData[p00 + 1] * w00 + texData[p10 + 1] * w10 + texData[p01 + 1] * w01 + texData[p11 + 1] * w11) * inv;
    sb = (texData[p00 + 2] * w00 + texData[p10 + 2] * w10 + texData[p01 + 2] * w01 + texData[p11 + 2] * w11) * inv;
  }

  let lastRenderMs = -Infinity;
  function frame(nowMs) {
    pending = 0;
    if (!visible || document.hidden || !W || !H) return;
    if (running && nowMs - lastRenderMs < 39) { schedule(); return; }
    lastRenderMs = nowMs;
    const t = nowMs * 0.001;
    const dt = Math.min(0.05, Math.max(0.001, t - prevTime));
    prevTime = t;

    // Gentle organic idle gaze if cursor hasn't moved for 6+ seconds
    let mx = targetMX, my = targetMY;
    if (t - lastMoveTime > 6.0) {
      mx = Math.sin(t * 0.45) * 0.46 + Math.cos(t * 0.95) * 0.14;
      my = Math.cos(t * 0.36) * 0.28;
    }

    // Customizable slow, organic blink that seals 100% cleanly shut
    if (running && cfg.autoBlink && t > nextBlink && blinkT < 0) {
      blinkT = 0.0;
      const jitter = (Math.sin(t * 1.9) * 0.5 + 0.5) * (cfg.blinkInterval * 0.45);
      nextBlink = t + cfg.blinkInterval + jitter;
    }
    let manualBlink = 0.0;
    if (blinkT >= 0) {
      const blinkDur = 0.25 / Math.max(0.15, cfg.blinkSpeed);
      blinkT += dt;
      if (blinkT < blinkDur) {
        const u = blinkT / blinkDur;
        // Smooth close (0..0.34), tiny natural hold shut (0.34..0.44), heavier slow open (0.44..1.0)
        if (u < 0.34) {
          manualBlink = Math.sin((u / 0.34) * Math.PI * 0.5);
        } else if (u < 0.44) {
          manualBlink = 1.0;
        } else {
          manualBlink = Math.sin((1.0 - (u - 0.44) / 0.56) * Math.PI * 0.5);
        }
      } else {
        blinkT = -1.0;
      }
    }

    clickPulse = Math.max(0, clickPulse - dt * 2.2);
    glitchPulse = Math.max(0, glitchPulse - dt * 3.5);

    // Gentle calm micro-motion (zero buzzing jitter in Soft / No-Flicker Mode!)
    const saccX = cfg.antiFlicker ? 0.0 : (0.005 * Math.sin(t * 2.1) + 0.0025 * Math.cos(t * 4.7));
    const saccY = cfg.antiFlicker ? 0.0 : (0.004 * Math.cos(t * 1.9) + 0.0020 * Math.sin(t * 4.1));
    const sens = cfg.mouseSens;
    const desYaw = Math.max(-0.62, Math.min(0.62, mx * 0.56 * sens + saccX));
    const desPitch = Math.max(-0.46, Math.min(0.46, my * 0.44 * sens + saccY));

    const stiff = cfg.antiFlicker ? 38.0 : 72.0;
    const damp  = cfg.antiFlicker ? 13.0 : 15.0;
    vyaw += ((desYaw - yaw) * stiff - vyaw * damp) * dt;
    vpitch += ((desPitch - pitch) * stiff - vpitch * damp) * dt;
    yaw += vyaw * dt;
    pitch += vpitch * dt;

    const distC = Math.hypot(mx, my);
    const proximity = Math.max(0, Math.min(1, 1.0 - distC / 0.85));
    const threat = Math.min(1.25, proximity * 0.85 + clickPulse * 0.9 + 0);

    const desPupil = 1.12 - 0.46 * proximity - 0.25 * clickPulse;
    pupilScale += (desPupil - pupilScale) * Math.min(1.0, dt * 10.0);

    const baseOpen = 0.72 - 0.14 * clickPulse - 0.06 * proximity;
    // Closes all the way to 0.0 (no peeking gap during blink!)
    const lidOpen = Math.max(0.0, Math.min(0.88, baseOpen * (1.0 - manualBlink)));
    const openFactor = Math.min(1.0, lidOpen / 0.30);

    ctx.fillStyle = "#030304";
    ctx.fillRect(0, 0, W, H);

    if (cfg.showCodeBg) {
      ctx.font = `${Math.max(12, Math.round(H * 0.013))}px Consolas, monospace`;
      ctx.fillStyle = "rgba(92, 86, 88, 0.20)";
      const lh = Math.round(H * 0.023);
      for (let y = lh; y < H; y += lh) {
        const line = CODE_BG[((y / lh) | 0) % CODE_BG.length];
        ctx.fillText(line, Math.round(W * 0.028), y);
      }
    }

    rowShift.fill(0);
    if (!cfg.antiFlicker && glitchPulse > 0.05) {
      let seed = ((t * 48) | 0) * 2654435761;
      const count = (6 + glitchPulse * 18) | 0;
      for (let k = 0; k < count; k++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const rr = 2 + (seed % (eyeRows - 4));
        seed = (seed * 1664525 + 1013904223) >>> 0;
        rowShift[rr] = ((seed % 41) - 20);
      }
    }

    const cy = Math.cos(-yaw), sy = Math.sin(-yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const irisOuter = 0.34;
    const pupilR = 0.132 * pupilScale;
    const gazeLidShift = pitch * 0.30;
    const cornerY = gazeLidShift * 0.22; // exact shared baseline so corners ALWAYS meet cleanly!
    const invPupilFactor = (1.0 / Math.max(0.48, pupilScale) - 1.0) * 0.52;
    const cw = atlasCellW, ch = atlasCellH;
    const blinkPull = (0.72 - lidOpen) * 0.20;

    for (let r = 0; r < eyeRows; r++) {
      const py = (offY + r * CELL_H) | 0;
      const shC = rowShift[r];
      const rowOff = r * eyeCols;
      const rowBoost = (glitchPulse > 0.05 && shC !== 0 && (r % 3 === 0)) ? glitchPulse * 0.45 : 0.0;

      for (let c = 0; c < eyeCols; c++) {
        const sc = shC === 0 ? c : (c - shC + eyeCols) % eyeCols;
        const idx = rowOff + sc;

        const ax = tAx[idx], ay = tAy[idx];
        const tiltX = tTiltX[idx], tiltY = tTiltY[idx];
        const absTiltX = Math.abs(tiltX);
        const arch = tArch[idx];

        // Upper & lower lids share cornerY and meet 100% seamlessly at the corners AND when fully shut!
        const midShift = gazeLidShift * 0.38 * arch * openFactor;
        const upperY = cornerY + midShift - lidOpen * 0.90 * arch;
        const lowerY = cornerY + midShift + lidOpen * 0.78 * arch;
        const insideLids = (lidOpen > 0.012) && (tiltY > upperY) && (tiltY < lowerY) && (absTiltX < 1.46);

        let toneMode = 0;
        let lum = 0.02;
        let mixWhite = 0.0;

        if (insideLids) {
          const nx = tNx[idx], ny = tNy[idx], nz = tNz[idx];
          const x1 = nx * cy + nz * sy;
          const z1 = -nx * sy + nz * cy;
          const y2 = ny * cp - z1 * sp;
          const z2 = ny * sp + z1 * cp;

          const proj = 0.54 / Math.max(0.35, z2 + 0.50);
          const uIris = 0.50 + x1 * proj;
          const vIris = 0.50 + y2 * proj;
          const du = uIris - 0.50, dv = vIris - 0.50;
          const rad = Math.hypot(du, dv);
          const ang = Math.atan2(dv, du);

          if (rad >= irisOuter) {
            const mainVeins = Math.pow(Math.abs(Math.sin(ang * 15.0 + Math.sin(rad * 24.0) * 2.3)), 10.0);
            const microVeins = 0.55 * Math.pow(Math.abs(Math.sin(ang * 31.0 - Math.cos(rad * 36.0) * 1.9)), 12.0);
            const veins = Math.min(1.0, (mainVeins + microVeins) * smoothstep(irisOuter, irisOuter + 0.18, rad));

            const splat = hashNoise(uIris * 28.0, vIris * 28.0, 3.1);
            const scratch = (Math.abs(Math.sin(vIris * 120.0 + Math.cos(uIris * 18.0))) > 0.965) && (splat > 0.60);
            if (splat > 0.88 || scratch) {
              lum = 0.02;
            } else {
              const sh = Math.max(0.18, Math.min(0.88, 0.86 - (rad - irisOuter) * 1.18 - 0.22 * (1.0 - nz)));
              if (veins > 0.26) {
                toneMode = 1;
                lum = Math.min(0.85, sh * 0.80 + veins * 0.32);
              } else if (veins > 0.14) {
                toneMode = 2;
                lum = sh * 0.90;
                mixWhite = Math.max(0.0, 1.0 - veins * 2.4);
              } else {
                toneMode = 0;
                lum = sh;
              }
            }
          } else if (rad < pupilR) {
            lum = 0.01;
          } else {
            const warpZ = smoothstep(irisOuter, 0.06, rad);
            const radW = rad * (1.0 + warpZ * invPupilFactor);
            sampleTexBilinear(0.50 + Math.cos(ang) * radW, 0.50 + Math.sin(ang) * radW);
            const refLum = 0.30 * sr + 0.59 * sg + 0.11 * sb;

            const shard =
              Math.pow(Math.abs(Math.sin(ang * 7.0 + 0.35)), 11.0) * 0.82 +
              Math.pow(Math.abs(Math.cos(ang * 15.0 - 0.8)), 14.0) * 0.68 +
              Math.pow(Math.abs(Math.sin(ang * 29.0 + rad * 24.0)), 7.0) * 0.52 +
              Math.pow(Math.abs(Math.cos(ang * 54.0 - rad * 18.0)), 9.0) * 0.32;

            const dCol = rad - (pupilR + 0.045);
            const collarette = Math.exp(-(dCol * dCol) / 0.00055) * (0.45 + 0.55 * Math.sin(ang * 22.0 + rad * 40.0));

            const dRim = rad - (irisOuter - 0.052);
            const rimF = Math.exp(-(dRim * dRim) / 0.0018) * (0.45 + 0.85 * hashNoise(ang * 6.0, rad * 26.0, 1.7));

            const iWhite = Math.min(1.0, (refLum > 0.39 ? 0.90 : 0.0) + shard * 0.78 + rimF * 0.85 + collarette * 0.40);
            // Crisp dark-crimson radial spokes radiating from the pupil (matching reference screenshot!)
            const spokes =
              Math.pow(Math.abs(Math.sin(ang * 9.0 + 0.25)), 6.0) * 0.72 +
              Math.pow(Math.abs(Math.cos(ang * 17.0 - 0.6)), 8.0) * 0.45;
            const innerSpokeMask = smoothstep(irisOuter - 0.02, pupilR + 0.03, rad);
            const iFib = 0.36 + 0.64 * Math.abs(Math.sin(ang * 42.0 + Math.sin(rad * 34.0) * 1.8));
            const iAcc = Math.min(0.95, (0.38 + 0.48 * sr + 0.32 * iFib + spokes * innerSpokeMask * 0.55) * (1.0 + 0.28 * threat));

            // Keep outer iris & shards crisp cold silver-white, while red spokes stay rich deep oxblood!
            if (iWhite >= 0.62 && (spokes * innerSpokeMask < 0.46)) {
              toneMode = 0;
              lum = Math.min(0.94, 0.55 + iWhite * 0.38);
            } else if (iWhite > 0.36 && (spokes * innerSpokeMask < 0.52)) {
              toneMode = 2;
              lum = Math.max(iAcc, iWhite * 0.88);
              mixWhite = Math.min(1.0, (iWhite - 0.28) * 1.35);
            } else {
              toneMode = 1;
              lum = iAcc * 0.86;
            }

            if (rad >= irisOuter - 0.030) {
              lum *= 0.20;
              toneMode = 1;
            }
          }

          const s1dx = ax + 0.18 - yaw * 0.45, s1dy = ay + 0.16 - pitch * 0.45;
          const s2dx = ax - 0.24 - yaw * 0.35, s2dy = ay - 0.12 - pitch * 0.35;
          const glint = Math.min(1.0,
            Math.exp(-(s1dx * s1dx + s1dy * s1dy) / 0.0040) +
            0.88 * Math.exp(-(s2dx * s2dx + s2dy * s2dy) / 0.0016)
          );
          if (glint > 0.28) {
            toneMode = 0;
            lum = Math.min(1.0, Math.max(lum, glint * 1.05));
          }

          const lidSh = smoothstep(0.0, 0.14, tiltY - upperY) * smoothstep(0.0, 0.06, lowerY - tiltY);
          lum *= 0.26 + 0.74 * lidSh;
        } else {
          // Outer Gothic Xerox skin + crisp tangled lashes + unified closed-blink crease
          let inkBlack = false;
          if (absTiltX < 1.48) {
            const rimScale = 0.65 + 0.35 * arch; // cleanly tapers at eye corners!
            if (Math.abs(tiltY - upperY) < 0.042 * rimScale || Math.abs(tiltY - lowerY) < 0.032 * rimScale) {
              inkBlack = true;
            } else if (tiltY <= upperY + 0.04 && tiltY > upperY - 0.38 * (0.35 + 0.65 * arch) && absTiltX < 1.42) {
              if (tLashU[idx] > 0.28 + (upperY - tiltY) * 1.95) inkBlack = true;
            } else if (tiltY >= lowerY - 0.03 && tiltY < lowerY + 0.30 * (0.35 + 0.65 * arch) && absTiltX < 1.40) {
              if (tLashL[idx] > 0.38 + (tiltY - lowerY) * 2.25) inkBlack = true;
            }
          }
          if (!inkBlack) {
            const vig = tVignette[idx];
            // Only sample reference skin texture near the eye; far desktop corners blend cleanly via procedural xerox noise!
            const nearEye = smoothstep(2.45, 1.35, Math.abs(ax)) * smoothstep(1.85, 0.95, Math.abs(ay));
            let sLum = 0.0;
            if (nearEye > 0.01) {
              const midLid = (upperY + lowerY) * 0.5;
              const pullSign = Math.tanh((tiltY - midLid) * 8.0); // smooth, zero hard jump!
              const vShift = blinkPull * pullSign * tPullMask[idx];
              sampleTexBilinear(
                Math.max(0.02, Math.min(0.98, 0.50 + ax * 0.30)),
                Math.max(0.02, Math.min(0.98, 0.50 + ay * 0.40 + vShift))
              );
              const refSkin = 0.35 * sr + 0.50 * sg + 0.35 * tSkinN[idx];
              const outerSkin = tSkinN[idx] * 0.54;
              sLum = Math.min(1.0, (refSkin * nearEye + outerSkin * (1.0 - nearEye)) * vig);
            } else {
              sLum = Math.min(1.0, tSkinN[idx] * 0.52 * vig);
            }

            if (sLum > 0.63) {
              // Stark cold chalk-white xerox patches around the lower/upper lids
              toneMode = 0;
              lum = 0.86 * vig;
            } else if (sLum > 0.27) {
              // Deep, muted dried-blood crimson outer shadow (never bright neon red!)
              toneMode = 1;
              lum = Math.max(0.16, Math.min(0.62, sLum * 0.76 * (1.0 + 0.16 * threat)));
            }
          }
        }

        if (rowBoost > 0) {
          lum = Math.min(1.0, lum + rowBoost);
          if (toneMode === 0) { toneMode = 2; mixWhite = 0.55; }
        }

        const grainAmt = cfg.antiFlicker ? 0.14 : 0.62;
        const density = Math.max(0, Math.min(1, lum + grain[idx] * grainAmt));
        if (density <= 0.10) continue;

        const chIdx = (density * (activeRampLen - 1)) | 0;
        if (chIdx === 0) continue;

        let palIdx = 0;
        if (toneMode === 0) {
          palIdx = Math.max(0, Math.min(PAL_GRAY - 1, (lum * (PAL_GRAY - 1)) | 0));
        } else if (toneMode === 1 || lum < 0.48) {
          palIdx = PAL_GRAY + Math.max(0, Math.min(PAL_ACC - 1, (lum * (PAL_ACC - 1)) | 0));
        } else {
          const effMix = mixWhite * Math.min(1.0, (lum - 0.35) / 0.65);
          palIdx = PAL_GRAY + PAL_ACC + Math.max(0, Math.min(PAL_MIX - 1, (effMix * (PAL_MIX - 1)) | 0));
        }

        ctx.drawImage(
          atlasCanvas,
          chIdx * cw, palIdx * ch, cw, ch,
          (offX + c * CELL_W) | 0, py, cw, ch
        );
      }
    }

    if (running) schedule();
  }
  function refresh(){ resize(); schedule(); }
  if ("ResizeObserver" in window) new ResizeObserver(refresh).observe(canvas);
  else window.addEventListener("resize",refresh);
  if ("IntersectionObserver" in window) new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible) schedule();
  }).observe(canvas);
  document.addEventListener("visibilitychange",schedule);
  control.hidden = false;
  control.addEventListener("click",()=>setRunning(!running));
  if (motion.addEventListener) motion.addEventListener("change",()=>setRunning(!motion.matches));
  syncButton();
  refresh();
})();
