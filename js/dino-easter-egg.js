/**
 * Mix-chess Secret Easter Egg — Dino Runner (@THV)
 * Stylized desert day/sunset/night endless runner with parallax scenery,
 * smooth jump/duck physics, pterodactyls, dust particles & Web Audio SFX.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY_HI = 'mix_dino_hi_v1';
  const LOGICAL_W = 860;
  const LOGICAL_H = 340;
  const GROUND_Y = 278;

  // Color palettes for smooth atmospheric day -> sunset -> night -> dawn cycle
  const PHASES = [
    // 0: Golden Desert Morning
    {
      skyTop: [108, 178, 224],
      skyMid: [195, 223, 232],
      skyBot: [248, 217, 168],
      mesa: [193, 146, 114],
      dune: [219, 165, 112],
      groundTop: [228, 178, 116],
      groundBot: [186, 130, 74],
      groundLine: [152, 99, 52],
      cloudAlpha: 0.72,
      starAlpha: 0,
      sunY: 78,
      moonAlpha: 0
    },
    // 1: Sunset Canyon
    {
      skyTop: [68, 49, 108],
      skyMid: [186, 86, 98],
      skyBot: [247, 162, 96],
      mesa: [122, 62, 78],
      dune: [161, 86, 72],
      groundTop: [182, 104, 72],
      groundBot: [124, 65, 48],
      groundLine: [98, 48, 36],
      cloudAlpha: 0.45,
      starAlpha: 0.25,
      sunY: 162,
      moonAlpha: 0.1
    },
    // 2: Starry Desert Night
    {
      skyTop: [13, 19, 44],
      skyMid: [24, 38, 76],
      skyBot: [49, 64, 108],
      mesa: [28, 36, 66],
      dune: [38, 48, 82],
      groundTop: [54, 64, 96],
      groundBot: [30, 36, 58],
      groundLine: [78, 92, 132],
      cloudAlpha: 0.14,
      starAlpha: 0.95,
      sunY: 260,
      moonAlpha: 1
    },
    // 3: Desert Dawn
    {
      skyTop: [58, 76, 132],
      skyMid: [156, 116, 152],
      skyBot: [245, 184, 142],
      mesa: [134, 94, 114],
      dune: [176, 124, 104],
      groundTop: [204, 148, 104],
      groundBot: [148, 96, 64],
      groundLine: [120, 74, 48],
      cloudAlpha: 0.55,
      starAlpha: 0.18,
      sunY: 152,
      moonAlpha: 0.08
    }
  ];

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpRgb(c1, c2, t) {
    const r = Math.round(lerp(c1[0], c2[0], t));
    const g = Math.round(lerp(c1[1], c2[1], t));
    const b = Math.round(lerp(c1[2], c2[2], t));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function pad5(n) {
    const s = String(Math.min(99999, Math.floor(n)));
    return ('00000' + s).slice(-5);
  }

  // Lightweight Web Audio SFX
  const sfx = {
    ctx: null,
    muted: false,
    ensure: function () {
      if (this.muted) return null;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) {
        try { this.ctx = new AC(); } catch (_) { return null; }
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      return this.ctx;
    },
    playJump: function () {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    },
    playMilestone: function () {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [587.33, 880];
      notes.forEach(function (freq, idx) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t = now + idx * 0.085;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.17);
      });
    },
    playCrash: function () {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.24);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.27);
    }
  };

  // Main Dino Easter Egg Controller
  const MixDino = {
    overlay: null,
    canvas: null,
    ctx: null,
    scoreEl: null,
    hiScoreEl: null,
    speedEl: null,
    muteBtn: null,
    jumpBtn: null,
    duckBtn: null,
    statusPill: null,
    isOpened: false,
    rafId: null,
    lastTs: 0,

    // Game state
    state: 'idle', // 'idle' | 'running' | 'gameover'
    score: 0,
    hiScore: 0,
    speed: 370, // logical px/sec
    distance: 0,
    milestoneFlash: 0,
    lastMilestone: 0,
    shakeTime: 0,
    nightCycle: 0,

    // Dino state
    dino: {
      x: 84,
      y: GROUND_Y,
      vy: 0,
      w: 46,
      h: 54,
      duckW: 62,
      duckH: 32,
      onGround: true,
      ducking: false,
      jumpHeld: false,
      jumpBuffer: 0,
      legPhase: 0,
      blinkTimer: 2.5,
      blinking: false
    },

    // World objects
    obstacles: [],
    spawnTimer: 0.9,
    particles: [],
    clouds: [],
    stars: [],
    shootingStar: null,
    groundDots: [],
    mesaOffset: 0,
    duneOffset: 0,
    groundOffset: 0,

    initDom: function () {
      if (this.overlay) return true;
      this.overlay = document.getElementById('dinoEasterEgg');
      this.canvas = document.getElementById('dinoCanvas');
      if (!this.overlay || !this.canvas) return false;

      this.ctx = this.canvas.getContext('2d');
      this.scoreEl = document.getElementById('dinoScore');
      this.hiScoreEl = document.getElementById('dinoHiScore');
      this.speedEl = document.getElementById('dinoSpeed');
      this.muteBtn = document.getElementById('btnDinoMute');
      this.jumpBtn = document.getElementById('btnDinoJump');
      this.duckBtn = document.getElementById('btnDinoDuck');
      this.statusPill = document.getElementById('dinoStatusPill');

      try {
        this.hiScore = parseInt(localStorage.getItem(STORAGE_KEY_HI) || '0', 10) || 0;
      } catch (_) {
        this.hiScore = 0;
      }

      this.initScenery();
      this.bindEvents();
      this.resizeCanvas();
      this.syncHud();
      return true;
    },

    initScenery: function () {
      this.clouds = [
        { x: 140, y: 58, s: 1.0, spd: 18 },
        { x: 420, y: 86, s: 0.78, spd: 13 },
        { x: 690, y: 48, s: 1.15, spd: 22 },
        { x: 880, y: 98, s: 0.65, spd: 11 }
      ];
      this.stars = [];
      for (let i = 0; i < 42; i++) {
        this.stars.push({
          x: (i * 97 + 31) % LOGICAL_W,
          y: 18 + ((i * 53 + 17) % 145),
          r: 0.9 + (i % 3) * 0.55,
          tw: (i * 0.7) % (Math.PI * 2)
        });
      }
      this.groundDots = [];
      for (let i = 0; i < 46; i++) {
        this.groundDots.push({
          x: (i * 23) % (LOGICAL_W + 40),
          y: GROUND_Y + 8 + ((i * 19) % 44),
          w: 3 + (i % 6) * 2.2,
          h: 2 + (i % 2)
        });
      }
    },

    bindEvents: function () {
      const self = this;

      const closeBtn = document.getElementById('btnDinoClose');
      if (closeBtn) {
        closeBtn.addEventListener('click', function () {
          self.close();
        });
      }

      const restartBtn = document.getElementById('btnDinoRestart');
      if (restartBtn) {
        restartBtn.addEventListener('click', function () {
          self.startOrRestart();
        });
      }

      if (this.muteBtn) {
        this.muteBtn.addEventListener('click', function () {
          sfx.muted = !sfx.muted;
          self.muteBtn.setAttribute('aria-pressed', sfx.muted ? 'true' : 'false');
          self.muteBtn.classList.toggle('is-muted', sfx.muted);
          self.muteBtn.title = sfx.muted ? 'Bật âm thanh' : 'Tắt âm thanh';
        });
      }

      // Pointer / tap directly on canvas
      this.canvas.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (self.state === 'idle' || self.state === 'gameover') {
          self.startOrRestart();
          self.triggerJump();
        } else {
          self.triggerJump();
        }
      });

      this.canvas.addEventListener('pointerup', function () {
        self.dino.jumpHeld = false;
      });

      this.canvas.addEventListener('pointercancel', function () {
        self.dino.jumpHeld = false;
      });

      // Touch buttons for mobile
      if (this.jumpBtn) {
        this.jumpBtn.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          if (self.state !== 'running') {
            self.startOrRestart();
          }
          self.triggerJump();
        });
        const endJump = function () { self.dino.jumpHeld = false; };
        this.jumpBtn.addEventListener('pointerup', endJump);
        this.jumpBtn.addEventListener('pointerleave', endJump);
        this.jumpBtn.addEventListener('pointercancel', endJump);
      }

      if (this.duckBtn) {
        this.duckBtn.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          if (self.state === 'idle') self.startOrRestart();
          self.dino.ducking = true;
        });
        const endDuck = function () { self.dino.ducking = false; };
        this.duckBtn.addEventListener('pointerup', endDuck);
        this.duckBtn.addEventListener('pointerleave', endDuck);
        this.duckBtn.addEventListener('pointercancel', endDuck);
      }

      // Keyboard controls (active only while overlay is open)
      document.addEventListener('keydown', function (e) {
        if (!self.isOpened) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          self.close();
          return;
        }
        if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          if (e.repeat) return;
          if (self.state === 'idle' || self.state === 'gameover') {
            self.startOrRestart();
            self.triggerJump();
          } else {
            self.triggerJump();
          }
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          e.preventDefault();
          if (self.state === 'idle') self.startOrRestart();
          self.dino.ducking = true;
        } else if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          self.startOrRestart();
        }
      });

      document.addEventListener('keyup', function (e) {
        if (!self.isOpened) return;
        if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          self.dino.jumpHeld = false;
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          self.dino.ducking = false;
        }
      });

      // Clicking outside card closes overlay
      this.overlay.addEventListener('click', function (e) {
        if (e.target === self.overlay) {
          self.close();
        }
      });

      window.addEventListener('resize', function () {
        if (self.isOpened) self.resizeCanvas();
      });
    },

    resizeCanvas: function () {
      if (!this.canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.round(LOGICAL_W * dpr);
      this.canvas.height = Math.round(LOGICAL_H * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    },

    isOpen: function () {
      return this.isOpened;
    },

    open: function () {
      if (!this.initDom()) return;
      this.isOpened = true;
      this.overlay.hidden = false;
      document.body.classList.add('dino-open');
      this.resetToIdle();
      this.resizeCanvas();
      this.lastTs = performance.now();
      this.loop(this.lastTs);
    },

    close: function () {
      if (!this.isOpened) return;
      this.isOpened = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.dino.ducking = false;
      this.dino.jumpHeld = false;
      if (this.overlay) this.overlay.hidden = true;
      document.body.classList.remove('dino-open');
    },

    resetToIdle: function () {
      this.state = 'idle';
      this.score = 0;
      this.speed = 370;
      this.distance = 0;
      this.milestoneFlash = 0;
      this.lastMilestone = 0;
      this.shakeTime = 0;
      this.nightCycle = 0;
      this.obstacles = [];
      this.particles = [];
      this.spawnTimer = 0.85;
      this.dino.y = GROUND_Y;
      this.dino.vy = 0;
      this.dino.onGround = true;
      this.dino.ducking = false;
      this.dino.jumpHeld = false;
      this.dino.jumpBuffer = 0;
      this.dino.legPhase = 0;
      this.syncHud();
    },

    startOrRestart: function () {
      this.resetToIdle();
      this.state = 'running';
      this.syncHud();
    },

    triggerJump: function () {
      this.dino.jumpHeld = true;
      if (this.dino.onGround) {
        this.executeJump();
      } else {
        // Input buffer so tapping right before landing feels super crisp
        this.dino.jumpBuffer = 0.13;
      }
    },

    executeJump: function () {
      this.dino.vy = -690;
      this.dino.onGround = false;
      this.dino.jumpBuffer = 0;
      sfx.playJump();
      this.emitDust(this.dino.x + 14, GROUND_Y, 8, 1);
    },

    emitDust: function (x, y, count, spread) {
      for (let i = 0; i < count; i++) {
        this.particles.push({
          x: x + (Math.random() - 0.5) * 16,
          y: y - Math.random() * 5,
          vx: -40 - Math.random() * 110 * spread,
          vy: -25 - Math.random() * 75 * spread,
          r: 2 + Math.random() * 3.5,
          life: 0.32 + Math.random() * 0.25,
          maxLife: 0.55
        });
      }
    },

    spawnObstacle: function () {
      const canPtero = this.score >= 220 && Math.random() < 0.28;
      if (canPtero) {
        const tiers = [GROUND_Y - 26, GROUND_Y - 56, GROUND_Y - 82];
        const tier = tiers[Math.floor(Math.random() * tiers.length)];
        this.obstacles.push({
          kind: 'ptero',
          x: LOGICAL_W + 30,
          y: tier,
          w: 48,
          h: 32,
          wingPhase: Math.random() * Math.PI * 2
        });
        return;
      }

      // Stylized cacti variants
      const variants = [
        { style: 'singleSmall', w: 24, h: 42 },
        { style: 'singleTall', w: 28, h: 58 },
        { style: 'double', w: 46, h: 50 },
        { style: 'triple', w: 62, h: 46 }
      ];
      const maxIdx = this.score < 80 ? 2 : variants.length;
      const v = variants[Math.floor(Math.random() * maxIdx)];
      this.obstacles.push({
        kind: 'cactus',
        style: v.style,
        x: LOGICAL_W + 30,
        y: GROUND_Y,
        w: v.w,
        h: v.h,
        hasFlower: Math.random() < 0.45
      });
    },

    syncHud: function () {
      if (this.scoreEl) {
        this.scoreEl.textContent = pad5(this.score);
        this.scoreEl.classList.toggle('is-flash', this.milestoneFlash > 0);
      }
      if (this.hiScoreEl) {
        this.hiScoreEl.textContent = 'HI ' + pad5(this.hiScore);
      }
      if (this.speedEl) {
        const mult = (this.speed / 370).toFixed(1) + 'x';
        this.speedEl.textContent = mult;
      }
      if (this.statusPill) {
        if (this.state === 'idle') this.statusPill.textContent = 'Nhấn Space / Chạm để bắt đầu';
        else if (this.state === 'running') this.statusPill.textContent = 'Đang chạy · Space nhảy · ↓ cúi';
        else this.statusPill.textContent = 'Thua rồi! Nhấn Space hoặc Chạm để chơi lại';
      }
    },

    loop: function (ts) {
      if (!this.isOpened) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;

      this.update(dt);
      this.render();

      const self = this;
      this.rafId = requestAnimationFrame(function (nextTs) {
        self.loop(nextTs);
      });
    },

    update: function (dt) {
      // Blink animation in all states
      this.dino.blinkTimer -= dt;
      if (this.dino.blinkTimer <= 0) {
        this.dino.blinking = !this.dino.blinking;
        this.dino.blinkTimer = this.dino.blinking ? 0.11 : (2.2 + Math.random() * 2.4);
      }

      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.milestoneFlash > 0) this.milestoneFlash = Math.max(0, this.milestoneFlash - dt);

      // Gentle ambient clouds even when idle
      const cloudMult = this.state === 'running' ? 1 : 0.35;
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.x -= c.spd * cloudMult * dt;
        if (c.x < -120) c.x = LOGICAL_W + 90 + Math.random() * 60;
      }

      // Update dust particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 180 * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      // Twinkle stars
      for (let i = 0; i < this.stars.length; i++) {
        this.stars[i].tw += dt * 2.4;
      }

      if (this.state !== 'running') return;

      // Speed & Score progression
      this.speed = Math.min(820, 370 + this.score * 0.28);
      this.distance += this.speed * dt;
      this.score = this.distance * 0.032;
      this.nightCycle = (this.score / 450) % PHASES.length;

      const milestone = Math.floor(this.score / 100);
      if (milestone > this.lastMilestone && milestone > 0) {
        this.lastMilestone = milestone;
        this.milestoneFlash = 0.75;
        sfx.playMilestone();
      }

      if (this.score > this.hiScore) {
        this.hiScore = Math.floor(this.score);
      }

      // Parallax offsets
      this.mesaOffset = (this.mesaOffset + this.speed * 0.12 * dt) % LOGICAL_W;
      this.duneOffset = (this.duneOffset + this.speed * 0.34 * dt) % LOGICAL_W;
      this.groundOffset = (this.groundOffset + this.speed * dt) % 48;

      for (let i = 0; i < this.groundDots.length; i++) {
        const d = this.groundDots[i];
        d.x -= this.speed * dt;
        if (d.x < -20) {
          d.x = LOGICAL_W + 10 + Math.random() * 35;
          d.y = GROUND_Y + 8 + Math.random() * 44;
        }
      }

      // Occasional shooting star during night phase
      if (this.nightCycle > 1.6 && this.nightCycle < 2.8 && !this.shootingStar && Math.random() < dt * 0.35) {
        this.shootingStar = {
          x: 260 + Math.random() * 520,
          y: 26 + Math.random() * 55,
          vx: -340,
          vy: 120,
          life: 0.45
        };
      }
      if (this.shootingStar) {
        this.shootingStar.x += this.shootingStar.vx * dt;
        this.shootingStar.y += this.shootingStar.vy * dt;
        this.shootingStar.life -= dt;
        if (this.shootingStar.life <= 0) this.shootingStar = null;
      }

      // Dino jump / gravity physics
      if (this.dino.jumpBuffer > 0) {
        this.dino.jumpBuffer = Math.max(0, this.dino.jumpBuffer - dt);
      }

      if (!this.dino.onGround) {
        let gravity = 2050;
        if (this.dino.ducking) {
          gravity = 4200; // fast-fall
        } else if (this.dino.vy < 0 && !this.dino.jumpHeld) {
          gravity = 3200; // short hop cut
        }
        this.dino.vy += gravity * dt;
        this.dino.y += this.dino.vy * dt;

        if (this.dino.y >= GROUND_Y) {
          this.dino.y = GROUND_Y;
          this.dino.vy = 0;
          this.dino.onGround = true;
          this.emitDust(this.dino.x + 16, GROUND_Y, 6, 0.85);
          if (this.dino.jumpBuffer > 0) {
            this.executeJump();
          }
        }
      } else {
        this.dino.legPhase += dt * (this.speed * 0.042);
        if (Math.random() < dt * 8) {
          this.emitDust(this.dino.x + 10, GROUND_Y, 1, 0.5);
        }
      }

      // Spawn obstacles
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnObstacle();
        const speedFactor = 370 / this.speed;
        const minGap = Math.max(0.56, 0.92 * speedFactor);
        const maxGap = Math.max(1.02, 1.72 * speedFactor);
        this.spawnTimer = minGap + Math.random() * (maxGap - minGap);
      }

      // Move obstacles & check collisions
      const isDuck = this.dino.ducking && this.dino.onGround;
      const dBox = isDuck
        ? { x: this.dino.x + 8, y: this.dino.y - this.dino.duckH + 5, w: this.dino.duckW - 14, h: this.dino.duckH - 8 }
        : { x: this.dino.x + 10, y: this.dino.y - this.dino.h + 7, w: this.dino.w - 18, h: this.dino.h - 11 };

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const ob = this.obstacles[i];
        const obSpeed = ob.kind === 'ptero' ? this.speed * 1.1 : this.speed;
        ob.x -= obSpeed * dt;
        if (ob.kind === 'ptero') ob.wingPhase += dt * 11;

        if (ob.x + ob.w < -40) {
          this.obstacles.splice(i, 1);
          continue;
        }

        const oBox = ob.kind === 'ptero'
          ? { x: ob.x + 7, y: ob.y - ob.h + 7, w: ob.w - 14, h: ob.h - 13 }
          : { x: ob.x + 5, y: ob.y - ob.h + 6, w: ob.w - 10, h: ob.h - 8 };

        if (
          dBox.x < oBox.x + oBox.w &&
          dBox.x + dBox.w > oBox.x &&
          dBox.y < oBox.y + oBox.h &&
          dBox.y + dBox.h > oBox.y
        ) {
          this.handleGameOver();
          break;
        }
      }

      this.syncHud();
    },

    handleGameOver: function () {
      this.state = 'gameover';
      this.shakeTime = 0.28;
      this.dino.ducking = false;
      this.dino.jumpHeld = false;
      sfx.playCrash();
      this.emitDust(this.dino.x + 22, this.dino.y - 16, 16, 1.6);
      try {
        localStorage.setItem(STORAGE_KEY_HI, String(Math.floor(this.hiScore)));
      } catch (_) {}
      this.syncHud();
    },

    getTheme: function () {
      const idx = Math.floor(this.nightCycle) % PHASES.length;
      const next = (idx + 1) % PHASES.length;
      const rawT = this.nightCycle - Math.floor(this.nightCycle);
      // Hold each phase for 70% of its window, smoothly transition over last 30%
      const t = rawT < 0.7 ? 0 : (rawT - 0.7) / 0.3;
      const a = PHASES[idx];
      const b = PHASES[next];
      return {
        skyTop: lerpRgb(a.skyTop, b.skyTop, t),
        skyMid: lerpRgb(a.skyMid, b.skyMid, t),
        skyBot: lerpRgb(a.skyBot, b.skyBot, t),
        mesa: lerpRgb(a.mesa, b.mesa, t),
        dune: lerpRgb(a.dune, b.dune, t),
        groundTop: lerpRgb(a.groundTop, b.groundTop, t),
        groundBot: lerpRgb(a.groundBot, b.groundBot, t),
        groundLine: lerpRgb(a.groundLine, b.groundLine, t),
        cloudAlpha: lerp(a.cloudAlpha, b.cloudAlpha, t),
        starAlpha: lerp(a.starAlpha, b.starAlpha, t),
        sunY: lerp(a.sunY, b.sunY, t),
        moonAlpha: lerp(a.moonAlpha, b.moonAlpha, t)
      };
    },

    render: function () {
      const ctx = this.ctx;
      if (!ctx) return;
      const theme = this.getTheme();

      ctx.save();
      if (this.shakeTime > 0) {
        const mag = (this.shakeTime / 0.28) * 6;
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // 1. Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      sky.addColorStop(0, theme.skyTop);
      sky.addColorStop(0.55, theme.skyMid);
      sky.addColorStop(1, theme.skyBot);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, LOGICAL_W, GROUND_Y);

      // 2. Stars & Shooting star
      if (theme.starAlpha > 0.02) {
        for (let i = 0; i < this.stars.length; i++) {
          const st = this.stars[i];
          const tw = 0.55 + 0.45 * Math.sin(st.tw);
          ctx.fillStyle = 'rgba(255, 250, 226,' + (theme.starAlpha * tw).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (this.shootingStar && theme.starAlpha > 0.3) {
        const ss = this.shootingStar;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 248, 210, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ss.x, ss.y);
        ctx.lineTo(ss.x + 36, ss.y - 13);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Sun & Crescent Moon
      if (theme.sunY < GROUND_Y - 10) {
        const sx = 685;
        const sy = theme.sunY;
        const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 68);
        glow.addColorStop(0, 'rgba(255, 244, 198, 0.95)');
        glow.addColorStop(0.35, 'rgba(255, 212, 128, 0.42)');
        glow.addColorStop(1, 'rgba(255, 190, 110, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sx, sy, 68, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFF3C4';
        ctx.beginPath();
        ctx.arc(sx, sy, 22, 0, Math.PI * 2);
        ctx.fill();
      }

      if (theme.moonAlpha > 0.03) {
        ctx.save();
        ctx.globalAlpha = theme.moonAlpha;
        const mx = 160;
        const my = 68;
        const mglow = ctx.createRadialGradient(mx, my, 6, mx, my, 46);
        mglow.addColorStop(0, 'rgba(220, 236, 255, 0.45)');
        mglow.addColorStop(1, 'rgba(180, 210, 255, 0)');
        ctx.fillStyle = mglow;
        ctx.beginPath();
        ctx.arc(mx, my, 46, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#EEF5FF';
        ctx.beginPath();
        ctx.arc(mx, my, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.skyTop;
        ctx.beginPath();
        ctx.arc(mx + 7, my - 4, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Clouds
      for (let i = 0; i < this.clouds.length; i++) {
        this.drawCloud(ctx, this.clouds[i], theme.cloudAlpha);
      }

      // 5. Far Parallax Mesas
      this.drawMesas(ctx, theme.mesa);

      // 6. Mid Parallax Sand Dunes
      this.drawDunes(ctx, theme.dune);

      // 7. Ground
      const gGrad = ctx.createLinearGradient(0, GROUND_Y, 0, LOGICAL_H);
      gGrad.addColorStop(0, theme.groundTop);
      gGrad.addColorStop(1, theme.groundBot);
      ctx.fillStyle = gGrad;
      ctx.fillRect(0, GROUND_Y, LOGICAL_W, LOGICAL_H - GROUND_Y);

      ctx.fillStyle = theme.groundLine;
      ctx.fillRect(0, GROUND_Y, LOGICAL_W, 3);

      // Ground texture pebbles
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      for (let i = 0; i < this.groundDots.length; i++) {
        const d = this.groundDots[i];
        ctx.fillRect(d.x, d.y, d.w, d.h);
      }

      // 8. Obstacles
      for (let i = 0; i < this.obstacles.length; i++) {
        const ob = this.obstacles[i];
        if (ob.kind === 'ptero') this.drawPtero(ctx, ob);
        else this.drawCactus(ctx, ob);
      }

      // 9. Dust particles
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const a = Math.max(0, p.life / p.maxLife) * 0.55;
        ctx.fillStyle = 'rgba(246, 222, 182,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 10. Dino character
      this.drawDino(ctx);

      // 11. Milestone +100 celebration badge
      if (this.milestoneFlash > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.milestoneFlash * 1.6);
        ctx.font = '700 18px "JetBrains Mono", monospace';
        ctx.fillStyle = '#FFF5C2';
        ctx.textAlign = 'center';
        ctx.fillText('★ ' + (this.lastMilestone * 100) + ' ĐIỂM!', LOGICAL_W / 2, 54 - (0.75 - this.milestoneFlash) * 20);
        ctx.restore();
      }

      // 12. Subtle in-canvas prompt for idle / gameover
      if (this.state === 'idle') {
        this.drawCenterOverlay(ctx, 'KHỦNG LONG SA MẠC', 'Nhấn Space / ↑ hoặc chạm màn hình để nhảy');
      } else if (this.state === 'gameover') {
        this.drawCenterOverlay(ctx, 'GAME OVER', 'Điểm: ' + pad5(this.score) + '  ·  Chạm hoặc nhấn Space để chơi lại');
      }

      ctx.restore();
    },

    drawCloud: function (ctx, c, alpha) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(c.s, c.s);
      ctx.fillStyle = 'rgba(255, 252, 245,' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.arc(18, -6, 22, 0, Math.PI * 2);
      ctx.arc(40, -2, 17, 0, Math.PI * 2);
      ctx.arc(54, 4, 12, 0, Math.PI * 2);
      ctx.arc(-14, 4, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },

    drawMesas: function (ctx, color) {
      ctx.fillStyle = color;
      for (let rep = 0; rep < 2; rep++) {
        const ox = rep * LOGICAL_W - this.mesaOffset;
        ctx.beginPath();
        ctx.moveTo(ox, GROUND_Y);
        ctx.lineTo(ox + 45, GROUND_Y - 56);
        ctx.lineTo(ox + 135, GROUND_Y - 56);
        ctx.lineTo(ox + 175, GROUND_Y - 22);
        ctx.lineTo(ox + 260, GROUND_Y - 22);
        ctx.lineTo(ox + 310, GROUND_Y - 74);
        ctx.lineTo(ox + 415, GROUND_Y - 74);
        ctx.lineTo(ox + 465, GROUND_Y - 30);
        ctx.lineTo(ox + 575, GROUND_Y - 48);
        ctx.lineTo(ox + 675, GROUND_Y - 48);
        ctx.lineTo(ox + 730, GROUND_Y - 18);
        ctx.lineTo(ox + LOGICAL_W, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      }
    },

    drawDunes: function (ctx, color) {
      ctx.fillStyle = color;
      for (let rep = 0; rep < 2; rep++) {
        const ox = rep * LOGICAL_W - this.duneOffset;
        ctx.beginPath();
        ctx.moveTo(ox, GROUND_Y);
        ctx.quadraticCurveTo(ox + 140, GROUND_Y - 46, ox + 290, GROUND_Y - 14);
        ctx.quadraticCurveTo(ox + 440, GROUND_Y - 52, ox + 610, GROUND_Y - 12);
        ctx.quadraticCurveTo(ox + 740, GROUND_Y - 38, ox + LOGICAL_W, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      }
    },

    drawCactus: function (ctx, ob) {
      const drawSingle = function (cx, baseY, w, h, hasFlower) {
        const r = w * 0.42;
        const trunkW = w * 0.48;
        const tx = cx + (w - trunkW) / 2;

        // Ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.beginPath();
        ctx.ellipse(cx + w / 2, baseY + 2, w * 0.45, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Main trunk
        ctx.fillStyle = '#2B7A52';
        ctx.beginPath();
        ctx.roundRect(tx, baseY - h, trunkW, h, [r, r, 2, 2]);
        ctx.fill();

        // Left arm
        const armW = trunkW * 0.68;
        ctx.beginPath();
        ctx.roundRect(cx, baseY - h * 0.64, armW, h * 0.3, 5);
        ctx.roundRect(cx, baseY - h * 0.42, tx - cx + 4, armW, 4);
        ctx.fill();

        // Right arm
        ctx.beginPath();
        ctx.roundRect(cx + w - armW, baseY - h * 0.74, armW, h * 0.28, 5);
        ctx.roundRect(tx + trunkW - 4, baseY - h * 0.54, (cx + w) - (tx + trunkW) + 4, armW, 4);
        ctx.fill();

        // Sunlit highlight ridge
        ctx.fillStyle = '#48A874';
        ctx.beginPath();
        ctx.roundRect(tx + 2, baseY - h + 4, Math.max(2, trunkW * 0.26), h - 8, 2);
        ctx.fill();

        // Tiny desert flower on top
        if (hasFlower) {
          ctx.fillStyle = '#F6B93B';
          ctx.beginPath();
          ctx.arc(tx + trunkW * 0.5, baseY - h - 2, 3.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#E55039';
          ctx.beginPath();
          ctx.arc(tx + trunkW * 0.5, baseY - h - 2, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      if (ob.style === 'singleSmall' || ob.style === 'singleTall') {
        drawSingle(ob.x, ob.y, ob.w, ob.h, ob.hasFlower);
      } else if (ob.style === 'double') {
        drawSingle(ob.x, ob.y, 24, ob.h, ob.hasFlower);
        drawSingle(ob.x + 22, ob.y, 24, ob.h * 0.78, false);
      } else {
        drawSingle(ob.x, ob.y, 22, ob.h * 0.78, false);
        drawSingle(ob.x + 20, ob.y, 24, ob.h, ob.hasFlower);
        drawSingle(ob.x + 42, ob.y, 20, ob.h * 0.72, false);
      }
    },

    drawPtero: function (ctx, ob) {
      const flap = Math.sin(ob.wingPhase);
      const x = ob.x;
      const y = ob.y - ob.h * 0.5;

      ctx.save();
      ctx.translate(x + ob.w * 0.5, y);

      // Wing (behind)
      ctx.fillStyle = '#7E4B8B';
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(10, -2 - flap * 20);
      ctx.lineTo(18, 2);
      ctx.closePath();
      ctx.fill();

      // Body
      ctx.fillStyle = '#9D62AD';
      ctx.beginPath();
      ctx.ellipse(2, 2, 16, 7, -0.08, 0, Math.PI * 2);
      ctx.fill();

      // Head & crest & beak (facing left)
      ctx.fillStyle = '#B87AC9';
      ctx.beginPath();
      ctx.moveTo(-10, -3);
      ctx.lineTo(-26, 2);
      ctx.lineTo(-10, 6);
      ctx.closePath();
      ctx.fill();

      // Crest
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-2, -11);
      ctx.lineTo(-4, -1);
      ctx.closePath();
      ctx.fill();

      // Eye
      ctx.fillStyle = '#FFF7D6';
      ctx.beginPath();
      ctx.arc(-13, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E1426';
      ctx.beginPath();
      ctx.arc(-13.6, 0, 1.1, 0, Math.PI * 2);
      ctx.fill();

      // Front wing
      ctx.fillStyle = '#C48CE0';
      ctx.beginPath();
      ctx.moveTo(-2, 0);
      ctx.lineTo(6, -4 + flap * 22);
      ctx.lineTo(15, 2);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    },

    drawDino: function (ctx) {
      const d = this.dino;
      const isDuck = d.ducking && d.onGround;
      const dead = this.state === 'gameover';
      const bob = (this.state === 'running' && d.onGround) ? Math.abs(Math.sin(d.legPhase)) * 2.5 : 0;

      // Ground shadow (scales with jump height)
      const heightRatio = Math.max(0.35, 1 - (GROUND_Y - d.y) / 190);
      ctx.fillStyle = 'rgba(0,0,0,' + (0.22 * heightRatio).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(d.x + (isDuck ? 28 : 22), GROUND_Y + 3, (isDuck ? 28 : 20) * heightRatio, 4.5 * heightRatio, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(d.x, d.y - bob);

      const mainCol = dead ? '#C85A53' : '#268C7C';
      const lightCol = dead ? '#E37C75' : '#3AB39E';
      const bellyCol = '#F5E4B8';
      const spineCol = dead ? '#9E3E39' : '#1A6358';

      const legSwing = (this.state === 'running' && d.onGround) ? Math.sin(d.legPhase) : 0;

      if (isDuck) {
        // Legs
        ctx.fillStyle = spineCol;
        ctx.beginPath();
        ctx.roundRect(14 + legSwing * 6, -12, 8, 12, 3);
        ctx.fill();
        ctx.fillStyle = mainCol;
        ctx.beginPath();
        ctx.roundRect(26 - legSwing * 6, -12, 8, 12, 3);
        ctx.fill();

        // Tail
        ctx.fillStyle = mainCol;
        ctx.beginPath();
        ctx.moveTo(10, -24);
        ctx.lineTo(-8, -28);
        ctx.lineTo(10, -14);
        ctx.closePath();
        ctx.fill();

        // Low aerodynamic body
        ctx.beginPath();
        ctx.roundRect(8, -29, 34, 19, 9);
        ctx.fill();

        // Belly highlight
        ctx.fillStyle = bellyCol;
        ctx.beginPath();
        ctx.roundRect(14, -17, 24, 6, 3);
        ctx.fill();

        // Forward head
        ctx.fillStyle = lightCol;
        ctx.beginPath();
        ctx.roundRect(36, -32, 26, 17, 7);
        ctx.fill();

        // Dorsal spines
        ctx.fillStyle = spineCol;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(16 + i * 8, -30, 3, Math.PI, 0);
          ctx.fill();
        }

        // Eye
        this.drawDinoEye(ctx, 51, -25, dead, d.blinking);
      } else {
        // Back leg
        ctx.fillStyle = spineCol;
        ctx.beginPath();
        ctx.roundRect(12 + legSwing * 6, -15, 9, 15, 3);
        ctx.fill();

        // Tail
        ctx.fillStyle = mainCol;
        ctx.beginPath();
        ctx.moveTo(10, -28);
        ctx.lineTo(-7, -36);
        ctx.lineTo(8, -16);
        ctx.closePath();
        ctx.fill();

        // Torso
        ctx.fillStyle = mainCol;
        ctx.beginPath();
        ctx.roundRect(7, -36, 26, 24, 10);
        ctx.fill();

        // Cream belly
        ctx.fillStyle = bellyCol;
        ctx.beginPath();
        ctx.roundRect(22, -31, 10, 16, 5);
        ctx.fill();

        // Front leg
        ctx.fillStyle = lightCol;
        ctx.beginPath();
        ctx.roundRect(21 - legSwing * 6, -15, 9, 15, 3);
        ctx.fill();

        // Tiny T-Rex arm
        ctx.fillStyle = lightCol;
        ctx.beginPath();
        ctx.roundRect(30, -29, 9, 5, 2.5);
        ctx.fill();

        // Head
        ctx.fillStyle = lightCol;
        ctx.beginPath();
        ctx.roundRect(17, -54, 29, 21, 8);
        ctx.fill();

        // Smile / jaw accent
        ctx.fillStyle = spineCol;
        ctx.fillRect(32, -38, 12, 2);

        // Dorsal spines
        ctx.fillStyle = spineCol;
        ctx.beginPath();
        ctx.arc(15, -45, 3.2, Math.PI * 0.5, Math.PI * 1.5);
        ctx.arc(12, -37, 3.2, Math.PI * 0.5, Math.PI * 1.5);
        ctx.arc(9, -29, 3, Math.PI * 0.5, Math.PI * 1.5);
        ctx.fill();

        // Eye
        this.drawDinoEye(ctx, 34, -46, dead, d.blinking);
      }

      ctx.restore();
    },

    drawDinoEye: function (ctx, x, y, dead, blinking) {
      if (dead) {
        ctx.strokeStyle = '#FFFDF5';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x - 3.5, y - 3.5);
        ctx.lineTo(x + 3.5, y + 3.5);
        ctx.moveTo(x + 3.5, y - 3.5);
        ctx.lineTo(x - 3.5, y + 3.5);
        ctx.stroke();
        return;
      }
      if (blinking) {
        ctx.strokeStyle = '#15342E';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 3.5, y);
        ctx.lineTo(x + 3.5, y);
        ctx.stroke();
        return;
      }
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#132622';
      ctx.beginPath();
      ctx.arc(x + 1.1, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x + 1.8, y - 1, 0.9, 0, Math.PI * 2);
      ctx.fill();
    },

    drawCenterOverlay: function (ctx, title, subtitle) {
      ctx.save();
      const boxW = 430;
      const boxH = 74;
      const bx = (LOGICAL_W - boxW) / 2;
      const by = 92;

      ctx.fillStyle = 'rgba(18, 22, 34, 0.62)';
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 232, 184, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFF4D6';
      ctx.font = '700 20px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText(title, LOGICAL_W / 2, by + 31);

      ctx.fillStyle = 'rgba(244, 236, 222, 0.88)';
      ctx.font = '500 13px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText(subtitle, LOGICAL_W / 2, by + 55);
      ctx.restore();
    }
  };

  global.MixDino = MixDino;
})(window);
