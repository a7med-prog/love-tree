(function () {
  "use strict";

  const cfg = window.LoveTreeConfig || {};
  const theme = cfg.theme || {};
  const extras = cfg.extras || {};

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInQuad(t) {
    return t * t;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function cubicBezierPoint(p0, p1, p2, p3, t) {
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    const uuu = uu * u;
    const ttt = tt * t;
    return {
      x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
      y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
    };
  }

  function drawHeartShape(ctx, x, y, size, angle, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;

    const s = size * 0.5;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.78);
    ctx.bezierCurveTo(-s * 1.15, s * 0.05, -s * 1.05, -s * 0.95, 0, -s * 0.32);
    ctx.bezierCurveTo(s * 1.05, -s * 0.95, s * 1.15, s * 0.05, 0, s * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawSparkleShape(ctx, x, y, radius, color, alpha) {
    if (alpha <= 0.01 || radius <= 0.3) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    const inner = radius * 0.24;
    ctx.moveTo(0, -radius);
    ctx.quadraticCurveTo(inner, -inner, radius, 0);
    ctx.quadraticCurveTo(inner, inner, 0, radius);
    ctx.quadraticCurveTo(-inner, inner, -radius, 0);
    ctx.quadraticCurveTo(-inner, -inner, 0, -radius);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  class LoveTreeCanvas {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.options = options || {};

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      this.phase = "idle"; // idle | drop | ground | grow | bloom | slide | done
      this.phaseStart = 0;
      this.rafId = null;
      this.lastFrameTime = 0;
      this.onRevealReady = null;
      this.revealFired = false;

      // Tree layout coordinates
      this.groundY = 0;
      this.groundMargin = 28;
      this.startTreeX = 0;
      this.currentTreeX = 0;
      this.targetTreeX = 0;
      this.startTreeHeight = 320;
      this.currentTreeHeight = 320;
      this.targetTreeHeight = 320;

      // Seed drop state
      this.seedX = 0;
      this.seedY = 0;
      this.seedTargetY = 0;
      this.groundProgress = 0;
      this.growProgress = 0;
      this.bloomProgress = 0;
      this.nameAlpha = 0;
      this.animTime = 0;
      this.recipientName = (cfg.recipientName || "").trim();
      this.nameSparkles = [
        { ox: -0.95, oy: -0.45, r: 4.5, phase: 0.2, speed: 2.1, color: "#FFD166" },
        { ox: -0.68, oy: -0.82, r: 3.4, phase: 1.5, speed: 2.6, color: "#FF4D8D" },
        { ox: 0.92, oy: -0.42, r: 4.4, phase: 2.4, speed: 2.0, color: "#FFD166" },
        { ox: 0.70, oy: -0.84, r: 3.6, phase: 3.8, speed: 2.5, color: "#E63946" },
        { ox: -1.12, oy: 0.15, r: 3.2, phase: 4.6, speed: 1.9, color: "#FF9EBB" },
        { ox: 1.12, oy: 0.18, r: 3.3, phase: 5.3, speed: 2.2, color: "#FF9EBB" },
      ];

      // Precomputed tree data
      this.branches = this._buildBranches();
      this.canopyHearts = this._buildCanopyHearts(extras.canopyHeartsCount || 1050);
      this.fallingHearts = [];
      this.burstHearts = [];
      this.cursorHearts = [];
      this.lastCursorSpawn = 0;

      // Static offscreen cache for completed tree
      this.cacheCanvas = document.createElement("canvas");
      this.cacheDirty = true;
      this.cacheKey = "";

      this.resize();
      this._bindInteractions();
      this._startLoop();
    }

    _buildBranches() {
      // Normalized tree coordinates: base = (0, 0), upward is negative Y, full height = 1.0
      // Every branch tip stays cleanly inside the heart canopy silhouette
      return [
        // Main trunk
        {
          p0: { x: 0, y: 0 },
          p1: { x: 0.014, y: -0.13 },
          p2: { x: -0.015, y: -0.25 },
          p3: { x: 0, y: -0.38 },
          w0: 0.044,
          w1: 0.022,
          start: 0.0,
          end: 0.45,
        },
        // Lower-left primary branch
        {
          p0: { x: -0.004, y: -0.27 },
          p1: { x: -0.06, y: -0.37 },
          p2: { x: -0.14, y: -0.46 },
          p3: { x: -0.21, y: -0.58 },
          w0: 0.022,
          w1: 0.007,
          start: 0.28,
          end: 0.72,
        },
        // Lower-right primary branch
        {
          p0: { x: 0.004, y: -0.28 },
          p1: { x: 0.06, y: -0.38 },
          p2: { x: 0.14, y: -0.47 },
          p3: { x: 0.21, y: -0.58 },
          w0: 0.022,
          w1: 0.007,
          start: 0.30,
          end: 0.74,
        },
        // Upper-left primary branch
        {
          p0: { x: -0.002, y: -0.35 },
          p1: { x: -0.05, y: -0.48 },
          p2: { x: -0.11, y: -0.61 },
          p3: { x: -0.18, y: -0.76 },
          w0: 0.019,
          w1: 0.006,
          start: 0.38,
          end: 0.84,
        },
        // Upper-right primary branch
        {
          p0: { x: 0.002, y: -0.35 },
          p1: { x: 0.05, y: -0.48 },
          p2: { x: 0.11, y: -0.61 },
          p3: { x: 0.18, y: -0.76 },
          w0: 0.019,
          w1: 0.006,
          start: 0.40,
          end: 0.85,
        },
        // Center trunk extension
        {
          p0: { x: 0, y: -0.37 },
          p1: { x: -0.01, y: -0.48 },
          p2: { x: 0.01, y: -0.58 },
          p3: { x: 0, y: -0.68 },
          w0: 0.017,
          w1: 0.005,
          start: 0.42,
          end: 0.86,
        },
        // Secondary twigs tucked inside left lobe
        {
          p0: { x: -0.10, y: -0.43 },
          p1: { x: -0.17, y: -0.49 },
          p2: { x: -0.23, y: -0.57 },
          p3: { x: -0.28, y: -0.65 },
          w0: 0.011,
          w1: 0.004,
          start: 0.52,
          end: 0.90,
        },
        {
          p0: { x: -0.10, y: -0.57 },
          p1: { x: -0.17, y: -0.64 },
          p2: { x: -0.23, y: -0.71 },
          p3: { x: -0.27, y: -0.77 },
          w0: 0.01,
          w1: 0.0035,
          start: 0.58,
          end: 0.95,
        },
        {
          p0: { x: -0.11, y: -0.62 },
          p1: { x: -0.10, y: -0.70 },
          p2: { x: -0.09, y: -0.75 },
          p3: { x: -0.11, y: -0.81 },
          w0: 0.0085,
          w1: 0.003,
          start: 0.64,
          end: 0.98,
        },
        // Secondary twigs tucked inside right lobe
        {
          p0: { x: 0.10, y: -0.43 },
          p1: { x: 0.17, y: -0.49 },
          p2: { x: 0.23, y: -0.57 },
          p3: { x: 0.28, y: -0.65 },
          w0: 0.011,
          w1: 0.004,
          start: 0.54,
          end: 0.92,
        },
        {
          p0: { x: 0.10, y: -0.57 },
          p1: { x: 0.17, y: -0.64 },
          p2: { x: 0.23, y: -0.71 },
          p3: { x: 0.27, y: -0.77 },
          w0: 0.01,
          w1: 0.0035,
          start: 0.60,
          end: 0.96,
        },
        {
          p0: { x: 0.11, y: -0.62 },
          p1: { x: 0.10, y: -0.70 },
          p2: { x: 0.09, y: -0.75 },
          p3: { x: 0.11, y: -0.81 },
          w0: 0.0085,
          w1: 0.003,
          start: 0.66,
          end: 0.99,
        },
      ];
    }

    _buildCanopyHearts(count) {
      const palette = theme.canopyColors || ["#FF2E7E", "#E63946", "#FF758F", "#FFD166"];
      const hearts = [];

      // Heart center inside normalized tree coordinates
      const cy = -0.615;
      const rx = 0.415;
      const ry = 0.325;

      for (let i = 0; i < count; i++) {
        const t = Math.random() * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy =
          13 * Math.cos(t) -
          5 * Math.cos(2 * t) -
          2 * Math.cos(3 * t) -
          Math.cos(4 * t);

        const nx = hx / 15.0;
        const ny = (hy + 2.5) / 14.5;

        // 24% near the outer edge to keep the heart silhouette unmistakable
        const isBorder = i < count * 0.24;
        const radial = isBorder
          ? 0.91 + Math.random() * 0.09
          : 0.08 + 0.87 * Math.sqrt(Math.random());

        const x = nx * radial * rx;
        const y = cy - ny * radial * ry;

        // Bloom delay radiates organically from lower-center outward
        const distFromFork = Math.hypot(x, y + 0.40);
        const delay = clamp(distFromFork * 1.08 + Math.random() * 0.26, 0, 0.82);

        hearts.push({
          x,
          y,
          size: isBorder ? 0.025 + Math.random() * 0.016 : 0.027 + Math.random() * 0.024,
          angle: (Math.random() - 0.5) * 0.7,
          color: palette[Math.floor(Math.random() * palette.length)],
          alpha: isBorder ? 0.96 : 0.86 + Math.random() * 0.14,
          delay,
        });
      }

      // Draw smaller/deeper hearts first, brightest accents slightly on top
      hearts.sort((a, b) => a.delay - b.delay);
      return hearts;
    }

    _computeLayout() {
      const w = this.width;
      const h = this.height;
      const isPortrait = w < 768 || h > w * 1.15;

      this.isPortrait = isPortrait;
      this.groundY = isPortrait ? Math.min(h - 46, h * 0.915) : h * 0.91;
      this.groundMargin = isPortrait ? 20 : clamp(w * 0.04, 24, 68);

      this.startTreeX = w * 0.5;
      this.startTreeHeight = isPortrait
        ? clamp(Math.min(w * 0.85, h * 0.44), 220, 340)
        : clamp(Math.min(w * 0.48, h * 0.72), 280, 540);

      if (isPortrait) {
        this.targetTreeX = w * 0.5;
        let availableSpace = h * 0.48;
        const panelEl = document.getElementById("story-panel");
        if (panelEl) {
          const rect = panelEl.getBoundingClientRect();
          if (rect.height > 20) {
            availableSpace = this.groundY - (rect.bottom + 64);
          }
        }
        this.targetTreeHeight = clamp(Math.min(availableSpace * 0.95, w * 0.90), 195, 405);
      } else {
        this.targetTreeX = w * 0.715;
        this.targetTreeHeight = clamp(Math.min(w * 0.45, h * 0.72), 300, 545);
      }

      this.seedTargetY = this.groundY;
      this.cacheDirty = true;
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;

      this._computeLayout();

      if (this.phase === "done") {
        this.currentTreeX = this.targetTreeX;
        this.currentTreeHeight = this.targetTreeHeight;
      } else if (this.phase !== "slide") {
        this.currentTreeX = this.startTreeX;
        this.currentTreeHeight = this.startTreeHeight;
      }
    }

    start(onRevealReady) {
      this.onRevealReady = onRevealReady;
      this.revealFired = false;
      this._computeLayout();

      this.seedX = this.width * 0.5;
      this.seedY = this.height * 0.5;
      this.currentTreeX = this.startTreeX;
      this.currentTreeHeight = this.startTreeHeight;
      this.groundProgress = 0;
      this.growProgress = 0;
      this.bloomProgress = 0;
      this.nameAlpha = 0;
      this.fallingHearts = [];
      this.burstHearts = [];
      this.cacheDirty = true;

      this.phase = "drop";
      this.phaseStart = performance.now();
    }

    reset() {
      this.phase = "idle";
      this.revealFired = false;
      this.groundProgress = 0;
      this.growProgress = 0;
      this.bloomProgress = 0;
      this.nameAlpha = 0;
      this.fallingHearts = [];
      this.burstHearts = [];
      this.cursorHearts = [];
      this.cacheDirty = true;
      this._computeLayout();
    }

    _bindInteractions() {
      const spawnCursorHeart = (x, y) => {
        if (this.phase === "idle") return;
        const now = performance.now();
        if (now - this.lastCursorSpawn < 42) return;
        this.lastCursorSpawn = now;

        const palette = theme.canopyColors || ["#FF2E7E", "#FF758F", "#FFD166"];
        this.cursorHearts.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 32,
          vy: -35 - Math.random() * 40,
          size: 8 + Math.random() * 7,
          angle: (Math.random() - 0.5) * 0.6,
          color: palette[Math.floor(Math.random() * palette.length)],
          life: 1,
          decay: 1.05 + Math.random() * 0.55,
        });
      };

      if (extras.enableCursorHearts !== false) {
        this.canvas.addEventListener("pointermove", (e) => {
          if (e.pointerType === "mouse") {
            spawnCursorHeart(e.clientX, e.clientY);
          }
        });
      }

      if (extras.enableTreeClickBurst !== false) {
        this.canvas.addEventListener("pointerdown", (e) => {
          if (this.phase !== "done" && this.phase !== "slide") return;
          const x = e.clientX;
          const y = e.clientY;
          const canopyCenterX = this.currentTreeX;
          const canopyCenterY = this.groundY - 0.635 * this.currentTreeHeight;
          const hitRadius = this.currentTreeHeight * 0.44;

          if (Math.hypot(x - canopyCenterX, y - canopyCenterY) <= hitRadius) {
            this._spawnBurst(x, y, 16);
          } else if (extras.enableCursorHearts !== false) {
            this._spawnBurst(x, y, 6);
          }
        });
      }
    }

    _spawnBurst(x, y, count) {
      const palette = theme.canopyColors || ["#FF2E7E", "#FF758F", "#FFD166"];
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 36 + Math.random() * 110;
        this.burstHearts.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 45,
          gravity: 115,
          size: 9 + Math.random() * 8,
          rotation: (Math.random() - 0.5) * 1.2,
          vRot: (Math.random() - 0.5) * 3,
          color: palette[Math.floor(Math.random() * palette.length)],
          life: 1,
          decay: 0.72 + Math.random() * 0.4,
        });
      }
    }

    _spawnFallingHeart() {
      const palette = theme.canopyColors || ["#FF2E7E", "#FF758F", "#FFD166"];
      const sample = this.canopyHearts[Math.floor(Math.random() * this.canopyHearts.length)];
      const sx = this.currentTreeX + sample.x * this.currentTreeHeight;
      const sy = this.groundY + sample.y * this.currentTreeHeight;

      this.fallingHearts.push({
        x: sx,
        y: sy,
        vx: -18 - Math.random() * 28,
        vy: 34 + Math.random() * 34,
        swayAmp: 14 + Math.random() * 22,
        swayFreq: 1.5 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
        age: 0,
        size: 8 + Math.random() * 7,
        angle: (Math.random() - 0.5) * 0.9,
        vAngle: (Math.random() - 0.5) * 1.4,
        color: sample.color || palette[0],
        alpha: 0.85,
      });
    }

    _drawTaperedBranch(ctx, branch, progress, treeX, baseY, treeH) {
      if (progress <= branch.start) return;
      const localT = clamp((progress - branch.start) / (branch.end - branch.start), 0, 1);

      const toScreen = (p) => ({
        x: treeX + p.x * treeH,
        y: baseY + p.y * treeH,
      });

      const p0 = toScreen(branch.p0);
      const p1 = toScreen(branch.p1);
      const p2 = toScreen(branch.p2);
      const p3 = toScreen(branch.p3);

      const steps = 22;
      const activeSteps = Math.max(2, Math.ceil(steps * localT));
      let prev = cubicBezierPoint(p0, p1, p2, p3, 0);

      ctx.strokeStyle = theme.trunk || "#2F6F61";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (let i = 1; i <= activeSteps; i++) {
        const u = Math.min(localT, (i / activeSteps) * localT);
        const curr = cubicBezierPoint(p0, p1, p2, p3, u);
        const w = lerp(branch.w0, branch.w1, u) * treeH;

        ctx.beginPath();
        ctx.lineWidth = Math.max(1.2, w);
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();

        prev = curr;
      }
    }

    _drawTreeVector(ctx, treeX, baseY, treeH, growP, bloomP) {
      // Clip branches cleanly at baseY so trunk sits flush on the ground line
      ctx.save();
      ctx.beginPath();
      ctx.rect(treeX - treeH, 0, treeH * 2, baseY);
      ctx.clip();

      // Draw trunk & branches
      for (let i = 0; i < this.branches.length; i++) {
        this._drawTaperedBranch(ctx, this.branches[i], growP, treeX, baseY, treeH);
      }
      ctx.restore();

      // Draw blooming canopy hearts
      if (bloomP > 0) {
        for (let i = 0; i < this.canopyHearts.length; i++) {
          const h = this.canopyHearts[i];
          if (bloomP <= h.delay) continue;
          const localB = clamp((bloomP - h.delay) / 0.22, 0, 1);
          const scale = localB < 1 ? easeOutBack(localB) : 1;
          const px = treeX + h.x * treeH;
          const py = baseY + h.y * treeH;
          const size = h.size * treeH * scale;
          drawHeartShape(ctx, px, py, size, h.angle, h.color, h.alpha);
        }
      }
    }

    _ensureCache(treeH) {
      const key = `${Math.round(treeH)}_${this.dpr}`;
      if (!this.cacheDirty && this.cacheKey === key) return;

      const padW = Math.ceil(treeH * 1.15);
      const padH = Math.ceil(treeH * 1.2);
      this.cacheCanvas.width = Math.round(padW * this.dpr);
      this.cacheCanvas.height = Math.round(padH * this.dpr);
      this.cacheW = padW;
      this.cacheH = padH;
      this.cacheBaseY = padH - Math.ceil(treeH * 0.06);

      const cctx = this.cacheCanvas.getContext("2d");
      cctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      cctx.clearRect(0, 0, padW, padH);

      this._drawTreeVector(cctx, padW * 0.5, this.cacheBaseY, treeH, 1, 1);

      this.cacheDirty = false;
      this.cacheKey = key;
    }

    _update(now, dt) {
      const elapsed = (now - this.phaseStart) / 1000;
      this.animTime += dt;

      if (this.phase === "drop") {
        const dur = 0.62;
        const t = clamp(elapsed / dur, 0, 1);
        this.seedY = lerp(this.height * 0.5, this.seedTargetY, easeInQuad(t));
        if (t >= 1) {
          this.phase = "ground";
          this.phaseStart = now;
        }
      } else if (this.phase === "ground") {
        const dur = 0.48;
        const t = clamp(elapsed / dur, 0, 1);
        this.groundProgress = easeOutCubic(t);
        this.growProgress = clamp(t * 0.28, 0, 1);
        if (t >= 1) {
          this.groundProgress = 1;
          this.phase = "grow";
          this.phaseStart = now;
        }
      } else if (this.phase === "grow") {
        const dur = 1.45;
        const t = clamp(elapsed / dur, 0, 1);
        this.growProgress = 0.28 + 0.72 * easeOutCubic(t);
        if (t > 0.72) {
          this.bloomProgress = clamp((t - 0.72) / 0.28, 0, 0.14);
        }
        if (t >= 1) {
          this.growProgress = 1;
          this.phase = "bloom";
          this.phaseStart = now;
        }
      } else if (this.phase === "bloom") {
        const dur = 1.65;
        const t = clamp(elapsed / dur, 0, 1);
        this.bloomProgress = 0.14 + 0.86 * easeOutCubic(t);
        if (t >= 1) {
          this.bloomProgress = 1;
          this.cacheDirty = true;
          this.phase = "slide";
          this.phaseStart = now;
        }
      } else if (this.phase === "slide") {
        const dur = 1.05;
        const t = clamp(elapsed / dur, 0, 1);
        const eased = easeInOutCubic(t);
        this.currentTreeX = lerp(this.startTreeX, this.targetTreeX, eased);
        this.currentTreeHeight = lerp(this.startTreeHeight, this.targetTreeHeight, eased);
        this.nameAlpha = clamp((t - 0.15) / 0.85, 0, 1);

        if (Math.random() < dt * 7) {
          this._spawnFallingHeart();
        }

        if (t >= 1) {
          this.currentTreeX = this.targetTreeX;
          this.currentTreeHeight = this.targetTreeHeight;
          this.nameAlpha = 1;
          this.phase = "done";
          this.phaseStart = now;
          if (!this.revealFired) {
            this.revealFired = true;
            if (typeof this.onRevealReady === "function") {
              this.onRevealReady();
            }
          }
        }
      } else if (this.phase === "done") {
        const targetCount = extras.fallingHeartsCount || 28;
        if (this.fallingHearts.length < targetCount && Math.random() < dt * 6.5) {
          this._spawnFallingHeart();
        }
      }

      // Update falling heart petals
      for (let i = this.fallingHearts.length - 1; i >= 0; i--) {
        const f = this.fallingHearts[i];
        f.age += dt;
        f.x += f.vx * dt + Math.sin(f.age * f.swayFreq + f.phase) * f.swayAmp * dt;
        f.y += f.vy * dt;
        f.angle += f.vAngle * dt;

        if (f.y >= this.groundY - 4) {
          f.alpha -= dt * 2.2;
        }
        if (f.alpha <= 0 || f.x < -30 || f.x > this.width + 30) {
          this.fallingHearts.splice(i, 1);
        }
      }

      // Update burst hearts
      for (let i = this.burstHearts.length - 1; i >= 0; i--) {
        const b = this.burstHearts[i];
        b.vy += b.gravity * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rotation += b.vRot * dt;
        b.life -= b.decay * dt;
        if (b.life <= 0) {
          this.burstHearts.splice(i, 1);
        }
      }

      // Update cursor trail hearts
      for (let i = this.cursorHearts.length - 1; i >= 0; i--) {
        const c = this.cursorHearts[i];
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.life -= c.decay * dt;
        if (c.life <= 0) {
          this.cursorHearts.splice(i, 1);
        }
      }
    }

    _render() {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.width, this.height);

      if (this.phase === "idle") {
        return;
      }

      // Draw falling seed
      if (this.phase === "drop") {
        drawHeartShape(
          ctx,
          this.seedX,
          this.seedY,
          16,
          0,
          theme.seedHeart || "#E63946",
          0.95
        );
        return;
      }

      // Draw tree (vector during growth/bloom, cached bitmap once bloomed)
      if (this.phase === "ground" || this.phase === "grow" || this.phase === "bloom") {
        this._drawTreeVector(
          ctx,
          this.currentTreeX,
          this.groundY,
          this.currentTreeHeight,
          this.growProgress,
          this.bloomProgress
        );
      } else if (this.phase === "slide") {
        // Cache once at startTreeHeight and scale smoothly during slide for locked 60fps
        this._ensureCache(this.startTreeHeight);
        const scaleRatio = this.currentTreeHeight / Math.max(1, this.startTreeHeight);
        const drawW = this.cacheW * scaleRatio;
        const drawH = this.cacheH * scaleRatio;
        const drawX = this.currentTreeX - drawW * 0.5;
        const drawY = this.groundY - this.cacheBaseY * scaleRatio;
        ctx.drawImage(this.cacheCanvas, drawX, drawY, drawW, drawH);
      } else if (this.phase === "done") {
        this._ensureCache(this.currentTreeHeight);
        const drawX = this.currentTreeX - this.cacheW * 0.5;
        const drawY = this.groundY - this.cacheBaseY;
        ctx.drawImage(this.cacheCanvas, drawX, drawY, this.cacheW, this.cacheH);
      }

      // Draw ground line on top of trunk base so the base sits cleanly flush
      if (this.groundProgress > 0) {
        const centerX = this.width * 0.5;
        const maxHalfSpan = Math.max(0, centerX - this.groundMargin);
        const halfSpan = maxHalfSpan * this.groundProgress;

        ctx.save();
        ctx.strokeStyle = theme.ground || "#5C4033";
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(centerX - halfSpan, this.groundY);
        ctx.lineTo(centerX + halfSpan, this.groundY);
        ctx.stroke();
        ctx.restore();
      }

      // Draw crowned recipient calligraphy above the heart canopy
      if (this.recipientName && this.nameAlpha > 0.01) {
        this._drawRecipientCrown(ctx);
      }

      // Draw falling petals
      for (let i = 0; i < this.fallingHearts.length; i++) {
        const f = this.fallingHearts[i];
        drawHeartShape(ctx, f.x, f.y, f.size, f.angle, f.color, clamp(f.alpha, 0, 1));
      }

      // Draw burst hearts
      for (let i = 0; i < this.burstHearts.length; i++) {
        const b = this.burstHearts[i];
        drawHeartShape(ctx, b.x, b.y, b.size, b.rotation, b.color, clamp(b.life, 0, 1));
      }

      // Draw cursor hearts
      for (let i = 0; i < this.cursorHearts.length; i++) {
        const c = this.cursorHearts[i];
        drawHeartShape(ctx, c.x, c.y, c.size, c.angle, c.color, clamp(c.life * 0.85, 0, 1));
      }
    }

    _drawRecipientCrown(ctx) {
      const floatY = Math.sin(this.animTime * 1.7) * 3.2;
      const fontSize = clamp(this.currentTreeHeight * 0.115, 28, 52);
      const nameX = this.currentTreeX;
      const nameY = this.groundY - this.currentTreeHeight * 1.028 + floatY;

      ctx.save();
      ctx.globalAlpha = easeOutCubic(this.nameAlpha);
      ctx.font = `700 ${fontSize}px "Dancing Script", Georgia, cursive`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const metrics = ctx.measureText(this.recipientName);
      const halfW = metrics.width * 0.5;

      // Soft warm halo for contrast on cream canvas
      ctx.shadowColor = "rgba(255, 249, 243, 0.95)";
      ctx.shadowBlur = 10;
      ctx.fillStyle = "#A62B47";
      ctx.fillText(this.recipientName, nameX, nameY);
      ctx.restore();

      // Delicate flanking mini hearts
      const heartSize = clamp(fontSize * 0.34, 11, 16);
      const flankOffset = halfW + heartSize * 1.15;
      const heartAlpha = this.nameAlpha * 0.88;
      drawHeartShape(ctx, nameX - flankOffset, nameY + 1, heartSize, -0.22, "#E63946", heartAlpha);
      drawHeartShape(ctx, nameX + flankOffset, nameY + 1, heartSize, 0.22, "#E63946", heartAlpha);

      // Gentle twinkling star sparkles around the name
      for (let i = 0; i < this.nameSparkles.length; i++) {
        const sp = this.nameSparkles[i];
        const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.animTime * sp.speed + sp.phase));
        const sx = nameX + sp.ox * (halfW + 24);
        const sy = nameY + sp.oy * (fontSize * 0.58);
        drawSparkleShape(ctx, sx, sy, sp.r * (0.8 + 0.35 * pulse), sp.color, this.nameAlpha * pulse);
      }
    }

    _startLoop() {
      const step = (now) => {
        if (!this.lastFrameTime) this.lastFrameTime = now;
        const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
        this.lastFrameTime = now;

        this._update(now, dt);
        this._render();

        this.rafId = requestAnimationFrame(step);
      };
      this.rafId = requestAnimationFrame(step);
    }
  }

  window.LoveTreeCanvas = LoveTreeCanvas;
})();
