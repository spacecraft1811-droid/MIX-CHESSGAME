/**
 * GoBoard — High-DPI Canvas 2D Kaya Wood Goban renderer & precision pointer/touch controller.
 * Supports vector-crisp zoom (1.0x–2.6x), pinch-to-zoom, wheel zoom, and smooth panning.
 */
(function (global) {
  'use strict';

  const { EMPTY, BLACK, WHITE, COORD_LETTERS, getStarPoints } = global.GoEngine;

  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 2.6;
  const ZOOM_STEP = 0.25;
  const DRAG_THRESHOLD_PX = 8;

  class GobanRenderer {
    constructor(canvas, frameEl, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.frameEl = frameEl;
      this.callbacks = callbacks || {};

      this.game = null;
      this.scoreSnapshot = null;
      this.replayFrame = null;

      this.showCoords = true;
      this.showMoveNumbers = false;
      this.confirmMode = false;

      // Zoom & Pan state (in CSS pixel coordinates)
      this.zoom = 1.0;
      this.panX = 0;
      this.panY = 0;

      // Pointer & Multi-touch tracking
      this.activePointers = new Map();
      this.hoverCell = null;
      this.stagedCell = null;
      this.lastPointerType = 'mouse';

      this.gestureMode = 'none'; // 'none' | 'pan' | 'aim' | 'pinch'
      this.downPointerId = null;
      this.downX = 0;
      this.downY = 0;
      this.panStartX = 0;
      this.panStartY = 0;
      this.didMoveBeyondThreshold = false;
      this.suppressNextTap = false;

      // Pinch tracking
      this.pinchStartDist = 0;
      this.pinchStartZoom = 1.0;
      this.pinchBoardAnchorX = 0;
      this.pinchBoardAnchorY = 0;

      // Layout geometry (CSS pixels)
      this.cssSize = 600;
      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.cellSize = 30;
      this.gridOrigin = 32;

      // Offscreen cached wood texture
      this.woodCanvas = null;
      this.woodCacheSize = 0;

      this._bindEvents();
    }

    setGame(game) {
      this.game = game;
      this.hoverCell = null;
      this.stagedCell = null;
      this.scoreSnapshot = null;
      this.replayFrame = null;
      this.resetZoom(true);
      this.resize();
    }

    setReplayFrame(frame) {
      this.replayFrame = frame || null;
      if (this.replayFrame) {
        this.hoverCell = null;
        this.clearStaged();
      }
      this.render();
    }

    setScoreSnapshot(score) {
      this.scoreSnapshot = score || null;
      this.render();
    }

    setOptions(opts) {
      if (opts.showCoords !== undefined) this.showCoords = Boolean(opts.showCoords);
      if (opts.showMoveNumbers !== undefined) this.showMoveNumbers = Boolean(opts.showMoveNumbers);
      if (opts.confirmMode !== undefined) {
        this.confirmMode = Boolean(opts.confirmMode);
        if (!this.confirmMode) {
          this.clearStaged();
        }
      }
      this._computeGeometry();
      this.render();
    }

    clearStaged() {
      if (this.stagedCell !== null) {
        this.stagedCell = null;
        if (this.callbacks.onStageChange) this.callbacks.onStageChange(null);
        this.render();
      }
    }

    getStaged() {
      return this.stagedCell;
    }

    // =========================================================================
    // Zoom & Pan API
    // =========================================================================

    getZoom() {
      return this.zoom;
    }

    _clampPan() {
      if (this.zoom <= 1.001) {
        this.zoom = 1.0;
        this.panX = 0;
        this.panY = 0;
        return;
      }
      const minPan = this.cssSize * (1 - this.zoom);
      this.panX = Math.max(minPan, Math.min(0, this.panX));
      this.panY = Math.max(minPan, Math.min(0, this.panY));
    }

    _notifyZoom() {
      this.canvas.classList.toggle('is-zoomed', this.zoom > 1.01);
      if (this.callbacks.onZoomChange) {
        this.callbacks.onZoomChange(this.zoom);
      }
    }

    /**
     * Set zoom level anchored around a canvas CSS coordinate (focusX, focusY).
     */
    setZoom(nextZoom, focusX, focusY, silent) {
      const clamped = Math.round(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom)) * 100) / 100;
      const fx = focusX !== undefined ? focusX : this.cssSize / 2;
      const fy = focusY !== undefined ? focusY : this.cssSize / 2;

      const boardX = (fx - this.panX) / this.zoom;
      const boardY = (fy - this.panY) / this.zoom;

      this.zoom = clamped;
      this.panX = fx - boardX * this.zoom;
      this.panY = fy - boardY * this.zoom;
      this._clampPan();

      if (!silent) {
        this._notifyZoom();
        this.render();
      } else {
        this.canvas.classList.toggle('is-zoomed', this.zoom > 1.01);
      }
    }

    zoomIn() {
      const next = Math.round((this.zoom + ZOOM_STEP) * 100) / 100;
      this.setZoom(next);
    }

    zoomOut() {
      const next = Math.round((this.zoom - ZOOM_STEP) * 100) / 100;
      this.setZoom(next);
    }

    resetZoom(silent) {
      this.zoom = 1.0;
      this.panX = 0;
      this.panY = 0;
      this.canvas.classList.remove('is-zoomed');
      if (!silent) {
        this._notifyZoom();
        this.render();
      }
    }

    // =========================================================================
    // Sizing & Geometry
    // =========================================================================

    resize() {
      const stage = this.frameEl.parentElement;
      if (!stage) return;

      const prevSize = this.cssSize || 600;
      const stageRect = stage.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isDesktop = vw >= 980 && vh >= 620;
      const isShortLandscape = vh <= 540 && vw > vh && vw < 980;

      let targetSize;
      if (isDesktop) {
        const reservedH = this._getExtraStageHeight();
        const maxH = Math.max(260, stageRect.height - reservedH);
        const maxW = Math.max(260, stageRect.width);
        targetSize = Math.floor(Math.min(maxW, maxH, 760));
      } else if (isShortLandscape) {
        const reservedH = this._getExtraStageHeight();
        const maxH = Math.max(200, vh - 46 - 16 - reservedH);
        const maxW = Math.max(200, stageRect.width);
        targetSize = Math.floor(Math.min(maxW, maxH));
      } else {
        const availW = Math.max(240, stageRect.width);
        targetSize = Math.floor(Math.min(availW, 620));
      }

      // Scale pan proportionally if frame size changed while zoomed
      if (prevSize > 0 && targetSize !== prevSize && this.zoom > 1) {
        const ratio = targetSize / prevSize;
        this.panX *= ratio;
        this.panY *= ratio;
      }

      this.cssSize = targetSize;
      this.frameEl.style.width = targetSize + 'px';
      this.frameEl.style.height = targetSize + 'px';

      this._clampPan();

      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      const pixelSize = Math.round(targetSize * this.dpr);

      if (this.canvas.width !== pixelSize || this.canvas.height !== pixelSize) {
        this.canvas.width = pixelSize;
        this.canvas.height = pixelSize;
      }

      this._computeGeometry();
      this._ensureWoodTexture(pixelSize);
      this.render();
    }

    _getExtraStageHeight() {
      let h = 0;
      const stage = this.frameEl.parentElement;
      if (!stage) return 0;
      for (let i = 0; i < stage.children.length; i++) {
        const child = stage.children[i];
        if (child !== this.frameEl && !child.hidden) {
          h += child.getBoundingClientRect().height + 10;
        }
      }
      return h;
    }

    _computeGeometry() {
      const size = this.game ? this.game.size : 19;
      const s = this.cssSize;
      const coordFactor = this.showCoords ? 0.072 : 0.048;
      const minPad = this.showCoords ? Math.max(20, s * coordFactor) : Math.max(14, s * coordFactor);
      const gridSpan = s - minPad * 2;
      this.cellSize = gridSpan / (size - 1);
      const actualSpan = this.cellSize * (size - 1);
      this.gridOrigin = (s - actualSpan) / 2;
    }

    _ensureWoodTexture(pixelSize) {
      if (this.woodCanvas && this.woodCacheSize === pixelSize) return;

      const off = document.createElement('canvas');
      off.width = pixelSize;
      off.height = pixelSize;
      const octx = off.getContext('2d');

      const bg = octx.createLinearGradient(0, 0, pixelSize, pixelSize);
      bg.addColorStop(0, '#E1B970');
      bg.addColorStop(0.45, '#D7A95B');
      bg.addColorStop(1, '#C9984B');
      octx.fillStyle = bg;
      octx.fillRect(0, 0, pixelSize, pixelSize);

      octx.save();
      const grainLines = 95;
      for (let i = 0; i < grainLines; i++) {
        const ratio = i / grainLines;
        const baseY = ratio * pixelSize;
        const waveAmp = (pixelSize * 0.004) * (0.6 + Math.sin(i * 1.7) * 0.4);
        const freq = 0.004 + (i % 5) * 0.001;
        const alpha = 0.025 + ((i * 17) % 10) * 0.0038;

        octx.beginPath();
        octx.strokeStyle = i % 3 === 0
          ? 'rgba(122, 78, 28, ' + alpha.toFixed(4) + ')'
          : 'rgba(255, 236, 194, ' + (alpha * 0.65).toFixed(4) + ')';
        octx.lineWidth = Math.max(1, (pixelSize / 380) * (1 + (i % 4) * 0.55));

        const steps = 28;
        for (let st = 0; st <= steps; st++) {
          const x = (st / steps) * pixelSize;
          const y = baseY + Math.sin(x * freq + i * 0.85) * waveAmp + Math.cos(x * freq * 0.4 - i) * waveAmp * 0.5;
          if (st === 0) octx.moveTo(x, y);
          else octx.lineTo(x, y);
        }
        octx.stroke();
      }
      octx.restore();

      const vig = octx.createRadialGradient(
        pixelSize * 0.48, pixelSize * 0.45, pixelSize * 0.15,
        pixelSize * 0.5, pixelSize * 0.5, pixelSize * 0.78
      );
      vig.addColorStop(0, 'rgba(255, 245, 220, 0.06)');
      vig.addColorStop(1, 'rgba(92, 56, 16, 0.11)');
      octx.fillStyle = vig;
      octx.fillRect(0, 0, pixelSize, pixelSize);

      const bevel = Math.max(2, pixelSize * 0.005);
      octx.strokeStyle = 'rgba(255, 242, 212, 0.45)';
      octx.lineWidth = bevel;
      octx.beginPath();
      octx.moveTo(0, pixelSize);
      octx.lineTo(0, 0);
      octx.lineTo(pixelSize, 0);
      octx.stroke();

      octx.strokeStyle = 'rgba(95, 60, 20, 0.38)';
      octx.lineWidth = bevel;
      octx.beginPath();
      octx.moveTo(pixelSize, 0);
      octx.lineTo(pixelSize, pixelSize);
      octx.lineTo(0, pixelSize);
      octx.stroke();

      this.woodCanvas = off;
      this.woodCacheSize = pixelSize;
    }

    _coordToCanvas(r, c) {
      return {
        x: this.gridOrigin + c * this.cellSize,
        y: this.gridOrigin + r * this.cellSize
      };
    }

    _clientToLocal(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: clientX - rect.left,
        y: clientY - rect.top
      };
    }

    _clientToCell(clientX, clientY) {
      if (!this.game) return null;
      const loc = this._clientToLocal(clientX, clientY);
      const bx = (loc.x - this.panX) / this.zoom;
      const by = (loc.y - this.panY) / this.zoom;

      const c = Math.round((bx - this.gridOrigin) / this.cellSize);
      const r = Math.round((by - this.gridOrigin) / this.cellSize);

      if (r < 0 || r >= this.game.size || c < 0 || c >= this.game.size) {
        return null;
      }

      const center = this._coordToCanvas(r, c);
      const dist = Math.hypot(bx - center.x, by - center.y);
      if (dist > this.cellSize * 0.62) {
        return null;
      }

      return { r, c };
    }

    // =========================================================================
    // Pointer, Pinch-Zoom, Pan & Wheel Events
    // =========================================================================

    _bindEvents() {
      // Mouse wheel zoom centered on cursor
      this.canvas.addEventListener('wheel', (e) => {
        if (!this.game) return;
        e.preventDefault();
        const loc = this._clientToLocal(e.clientX, e.clientY);
        const factor = e.deltaY < 0 ? 1.14 : (1 / 1.14);
        this.setZoom(this.zoom * factor, loc.x, loc.y);
      }, { passive: false });

      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.game) return;
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

        this.lastPointerType = e.pointerType || 'mouse';
        const loc = this._clientToLocal(e.clientX, e.clientY);
        this.activePointers.set(e.pointerId, { x: loc.x, y: loc.y });

        if (this.canvas.setPointerCapture) {
          try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        }

        // Two-finger pinch-to-zoom & pan
        if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          this.pinchStartDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
          this.pinchStartZoom = this.zoom;
          this.pinchBoardAnchorX = (midX - this.panX) / this.zoom;
          this.pinchBoardAnchorY = (midY - this.panY) / this.zoom;
          this.gestureMode = 'pinch';
          this.suppressNextTap = true;
          this.downPointerId = null;
          return;
        }

        if (this.activePointers.size > 2) return;

        // Single pointer start
        this.downPointerId = e.pointerId;
        this.downX = loc.x;
        this.downY = loc.y;
        this.panStartX = this.panX;
        this.panStartY = this.panY;
        this.didMoveBeyondThreshold = false;
        this.suppressNextTap = false;
        this.gestureMode = 'none';

        // Unzoomed confirm-mode: stage immediately on pointerdown for snappy crosshair aiming
        if (
          this.zoom <= 1.01 &&
          this.confirmMode &&
          this.game.phase === 'playing' &&
          (!this.callbacks.canPlay || this.callbacks.canPlay())
        ) {
          this.gestureMode = 'aim';
          const cell = this._clientToCell(e.clientX, e.clientY);
          if (cell) {
            if (this.stagedCell && this.stagedCell.r === cell.r && this.stagedCell.c === cell.c) {
              // Wait for pointerup without drag to confirm double-tap on same cell
            } else {
              this._stageCell(cell);
              this.suppressNextTap = true; // First tap stages, don't immediately commit on up
            }
          }
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.game) return;
        this.lastPointerType = e.pointerType || 'mouse';
        const loc = this._clientToLocal(e.clientX, e.clientY);

        if (this.activePointers.has(e.pointerId)) {
          this.activePointers.set(e.pointerId, { x: loc.x, y: loc.y });
        }

        // Active 2-finger pinch zoom + pan
        if (this.gestureMode === 'pinch' && this.activePointers.size >= 2) {
          const pts = Array.from(this.activePointers.values());
          const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;

          const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.pinchStartZoom * (dist / this.pinchStartDist)));
          this.zoom = Math.round(nextZoom * 100) / 100;
          this.panX = midX - this.pinchBoardAnchorX * this.zoom;
          this.panY = midY - this.pinchBoardAnchorY * this.zoom;
          this._clampPan();
          this._notifyZoom();
          this.render();
          return;
        }

        // Single-pointer drag tracking
        if (this.downPointerId === e.pointerId) {
          const dx = loc.x - this.downX;
          const dy = loc.y - this.downY;
          const moved = Math.hypot(dx, dy);

          if (this.zoom > 1.01) {
            // When zoomed in, dragging smoothly pans the board
            if (moved > DRAG_THRESHOLD_PX || this.gestureMode === 'pan') {
              this.gestureMode = 'pan';
              this.didMoveBeyondThreshold = true;
              this.panX = this.panStartX + dx;
              this.panY = this.panStartY + dy;
              this._clampPan();
              this.canvas.classList.add('is-panning');
              this.render();
              return;
            }
          } else if (this.gestureMode === 'aim') {
            // Unzoomed confirm mode: drag moves crosshair smoothly
            if (moved > DRAG_THRESHOLD_PX) {
              this.didMoveBeyondThreshold = true;
              this.suppressNextTap = true;
            }
            const cell = this._clientToCell(e.clientX, e.clientY);
            if (cell && (!this.stagedCell || this.stagedCell.r !== cell.r || this.stagedCell.c !== cell.c)) {
              this._stageCell(cell);
            }
            return;
          } else if (moved > DRAG_THRESHOLD_PX) {
            this.didMoveBeyondThreshold = true;
          }
          return;
        }

        // Desktop hover ghost stone
        if (e.pointerType === 'mouse') {
          if (this.callbacks.canPlay && !this.callbacks.canPlay()) {
            if (this.hoverCell !== null) {
              this.hoverCell = null;
              this.render();
            }
            return;
          }
          const cell = this._clientToCell(e.clientX, e.clientY);
          const changed =
            (cell === null) !== (this.hoverCell === null) ||
            (cell && this.hoverCell && (cell.r !== this.hoverCell.r || cell.c !== this.hoverCell.c));
          if (changed) {
            this.hoverCell = cell;
            this.render();
          }
        }
      });

      const handlePointerEnd = (e, isCancel) => {
        this.activePointers.delete(e.pointerId);
        this.canvas.classList.remove('is-panning');

        if (this.gestureMode === 'pinch') {
          if (this.activePointers.size === 0) {
            this.gestureMode = 'none';
            this.suppressNextTap = false;
          }
          return;
        }

        if (this.downPointerId !== e.pointerId) return;
        this.downPointerId = null;

        const wasPan = this.gestureMode === 'pan';
        const moved = this.didMoveBeyondThreshold;
        const suppressed = this.suppressNextTap;
        this.gestureMode = 'none';
        this.didMoveBeyondThreshold = false;
        this.suppressNextTap = false;

        if (isCancel || wasPan || moved || suppressed) return;

        const cell = this._clientToCell(e.clientX, e.clientY);
        if (!cell) return;

        if (this.game.phase === 'scoring') {
          if (this.callbacks.onScoringClick) this.callbacks.onScoringClick(cell.r, cell.c);
          return;
        }

        if (this.game.phase !== 'playing') return;
        if (this.callbacks.canPlay && !this.callbacks.canPlay()) return;

        if (this.confirmMode) {
          if (this.stagedCell && this.stagedCell.r === cell.r && this.stagedCell.c === cell.c) {
            this._commitCell(cell.r, cell.c);
          } else {
            this._stageCell(cell);
          }
        } else {
          this._commitCell(cell.r, cell.c);
        }
      };

      this.canvas.addEventListener('pointerup', (e) => handlePointerEnd(e, false));
      this.canvas.addEventListener('pointercancel', (e) => handlePointerEnd(e, true));

      this.canvas.addEventListener('pointerleave', () => {
        if (this.hoverCell !== null) {
          this.hoverCell = null;
          this.render();
        }
      });
    }

    _stageCell(cell) {
      if (!this.game) return;
      const check = this.game.checkMove(cell.r, cell.c);
      if (!check.ok) {
        if (check.reason === 'ko' || check.reason === 'suicide' || check.reason === 'superko') {
          if (this.callbacks.onInvalidMove) this.callbacks.onInvalidMove(check);
        }
        return;
      }
      this.stagedCell = { r: cell.r, c: cell.c };
      if (this.callbacks.onStageChange) this.callbacks.onStageChange(this.stagedCell);
      this.render();
    }

    _commitCell(r, c) {
      this.stagedCell = null;
      if (this.callbacks.onStageChange) this.callbacks.onStageChange(null);
      if (this.callbacks.onPlayMove) this.callbacks.onPlayMove(r, c);
    }

    confirmStagedMove() {
      if (!this.stagedCell) return;
      const { r, c } = this.stagedCell;
      this._commitCell(r, c);
    }

    // =========================================================================
    // Rendering (Vector-Crisp Zoom Transform)
    // =========================================================================

    render() {
      if (!this.game || !this.ctx) return;
      const ctx = this.ctx;
      const dpr = this.dpr;
      const size = this.game.size;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, this.cssSize, this.cssSize);

      // Apply Pan & Zoom in CSS pixel space (vector elements remain crisp at any zoom)
      ctx.translate(this.panX, this.panY);
      ctx.scale(this.zoom, this.zoom);

      // 1. Draw cached Kaya wood surface
      if (this.woodCanvas) {
        ctx.drawImage(this.woodCanvas, 0, 0, this.cssSize, this.cssSize);
      } else {
        ctx.fillStyle = '#D7A95B';
        ctx.fillRect(0, 0, this.cssSize, this.cssSize);
      }

      // 2. Grid lines
      this._drawGrid(ctx, size);

      // 3. Coordinates
      if (this.showCoords) {
        this._drawCoordinates(ctx, size);
      }

      // 4. Star points (Hoshi)
      this._drawStarPoints(ctx, size);

      // 5. Forbidden Ko marker
      const activeKo = this.replayFrame ? this.replayFrame.koPoint : this.game.koPoint;
      if ((this.replayFrame || this.game.phase === 'playing') && activeKo !== null) {
        const kr = Math.floor(activeKo / size);
        const kc = activeKo % size;
        this._drawKoMarker(ctx, kr, kc);
      }

      // 6. Aiming crosshair (confirm mode)
      if (!this.replayFrame && this.game.phase === 'playing' && this.stagedCell) {
        this._drawAimCrosshair(ctx, this.stagedCell.r, this.stagedCell.c, size);
      }

      // 7. Stones on board
      this._drawStones(ctx, size);

      // 8. Scoring territory markers
      const activeScore = this.replayFrame
        ? this.replayFrame.score
        : ((this.game.phase === 'scoring' || (this.game.phase === 'finished' && this.game.result && this.game.result.reason === 'score'))
          ? this.scoreSnapshot
          : null);
      if (activeScore && activeScore.territory) {
        this._drawTerritoryMarkers(ctx, size, activeScore.territory);
      }

      // 9. Ghost stone preview
      if (!this.replayFrame && this.game.phase === 'playing') {
        if (this.stagedCell) {
          this._drawGhostStone(ctx, this.stagedCell.r, this.stagedCell.c, this.game.turn, true);
        } else if (this.hoverCell && this.lastPointerType === 'mouse') {
          const check = this.game.checkMove(this.hoverCell.r, this.hoverCell.c);
          if (check.ok) {
            this._drawGhostStone(ctx, this.hoverCell.r, this.hoverCell.c, this.game.turn, false);
          }
        }
      }

      ctx.restore();
    }

    _drawGrid(ctx, size) {
      const origin = this.gridOrigin;
      const step = this.cellSize;
      const end = origin + (size - 1) * step;

      ctx.strokeStyle = 'rgba(28, 21, 13, 0.84)';
      ctx.lineCap = 'square';

      ctx.lineWidth = Math.max(0.75, Math.min(1.2, this.cssSize / 580));
      ctx.beginPath();
      for (let i = 1; i < size - 1; i++) {
        const pos = origin + i * step;
        ctx.moveTo(origin, pos);
        ctx.lineTo(end, pos);
        ctx.moveTo(pos, origin);
        ctx.lineTo(pos, end);
      }
      ctx.stroke();

      ctx.lineWidth = Math.max(1.25, Math.min(1.9, this.cssSize / 360));
      ctx.strokeRect(origin, origin, end - origin, end - origin);
    }

    _drawStarPoints(ctx, size) {
      const points = getStarPoints(size);
      const radius = Math.max(2.2, Math.min(4.4, this.cellSize * 0.115));
      ctx.fillStyle = 'rgba(26, 20, 12, 0.9)';

      for (let i = 0; i < points.length; i++) {
        const pt = this._coordToCanvas(points[i][0], points[i][1]);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawCoordinates(ctx, size) {
      const origin = this.gridOrigin;
      const step = this.cellSize;
      const end = origin + (size - 1) * step;
      const fontSize = Math.max(8.5, Math.min(12.5, this.gridOrigin * 0.42));

      ctx.fillStyle = 'rgba(54, 38, 19, 0.72)';
      ctx.font = '600 ' + fontSize.toFixed(1) + 'px "JetBrains Mono", "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const offset = Math.max(10, this.gridOrigin * 0.52);

      for (let i = 0; i < size; i++) {
        const x = origin + i * step;
        const y = origin + i * step;
        const colLabel = COORD_LETTERS[i];
        const rowLabel = String(size - i);

        ctx.fillText(colLabel, x, origin - offset);
        ctx.fillText(colLabel, x, end + offset);
        ctx.fillText(rowLabel, origin - offset, y);
        ctx.fillText(rowLabel, end + offset, y);
      }
    }

    _drawKoMarker(ctx, r, c) {
      const pt = this._coordToCanvas(r, c);
      const half = Math.max(4, this.cellSize * 0.2);
      ctx.save();
      ctx.strokeStyle = '#A63A2B';
      ctx.lineWidth = Math.max(1.5, this.cellSize * 0.065);
      ctx.strokeRect(pt.x - half, pt.y - half, half * 2, half * 2);
      ctx.restore();
    }

    _drawAimCrosshair(ctx, r, c, size) {
      const pt = this._coordToCanvas(r, c);
      const origin = this.gridOrigin;
      const end = origin + (size - 1) * this.cellSize;

      ctx.save();
      ctx.strokeStyle = 'rgba(166, 58, 43, 0.55)';
      ctx.lineWidth = 1.4 / Math.sqrt(this.zoom);
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(origin, pt.y);
      ctx.lineTo(end, pt.y);
      ctx.moveTo(pt.x, origin);
      ctx.lineTo(pt.x, end);
      ctx.stroke();
      ctx.restore();
    }

    _drawStones(ctx, size) {
      const src = this.replayFrame || this.game;
      const board = src.board;
      const moveNumbers = src.moveNumbers;
      const radius = this.cellSize * 0.476;
      const last = src.lastMove;
      const deadSet = src.deadStones || new Set();
      const showDead = this.replayFrame
        ? Boolean(this.replayFrame.isFinal && this.replayFrame.score)
        : (this.game.phase === 'scoring' || (this.game.phase === 'finished' && this.game.result && this.game.result.reason === 'score'));

      for (let idx = 0; idx < board.length; idx++) {
        const val = board[idx];
        if (val === EMPTY) continue;

        const r = Math.floor(idx / size);
        const c = idx % size;
        const pt = this._coordToCanvas(r, c);
        const isDead = showDead && deadSet.has(idx);

        ctx.save();
        if (isDead) {
          ctx.globalAlpha = 0.36;
        }

        this._drawSingleStone(ctx, pt.x, pt.y, radius, val, idx);
        ctx.restore();

        if (isDead) {
          const crossR = radius * 0.38;
          ctx.save();
          ctx.strokeStyle = '#A63A2B';
          ctx.lineWidth = Math.max(1.8, radius * 0.14);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pt.x - crossR, pt.y - crossR);
          ctx.lineTo(pt.x + crossR, pt.y + crossR);
          ctx.moveTo(pt.x + crossR, pt.y - crossR);
          ctx.lineTo(pt.x - crossR, pt.y + crossR);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        const isLast = last && last.type === 'play' && last.idx === idx;
        if (this.showMoveNumbers && moveNumbers[idx] > 0) {
          const num = moveNumbers[idx];
          const numFont = Math.max(8, Math.min(radius * 0.98, num >= 100 ? radius * 0.78 : radius * 0.92));
          ctx.save();
          ctx.font = '600 ' + numFont.toFixed(1) + 'px "JetBrains Mono", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (isLast) {
            ctx.fillStyle = val === BLACK ? '#F3B49F' : '#A63A2B';
          } else {
            ctx.fillStyle = val === BLACK ? '#EFEAE0' : '#1E1B18';
          }
          ctx.fillText(String(num), pt.x, pt.y + 0.5);
          ctx.restore();
        } else if (isLast && (this.replayFrame || this.game.phase === 'playing')) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, radius * 0.36, 0, Math.PI * 2);
          ctx.strokeStyle = val === BLACK ? 'rgba(250, 245, 234, 0.92)' : '#A63A2B';
          ctx.lineWidth = Math.max(1.5, radius * 0.125);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    _drawSingleStone(ctx, x, y, r, color, seed) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + r * 0.09, y + r * 0.12, r * 0.99, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(24, 15, 5, 0.34)';
      ctx.fill();
      ctx.restore();

      if (color === BLACK) {
        const grad = ctx.createRadialGradient(
          x - r * 0.32, y - r * 0.32, r * 0.06,
          x, y, r * 1.04
        );
        grad.addColorStop(0, '#524E4A');
        grad.addColorStop(0.28, '#262422');
        grad.addColorStop(0.75, '#121110');
        grad.addColorStop(1, '#080707');

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      } else {
        const grad = ctx.createRadialGradient(
          x - r * 0.32, y - r * 0.34, r * 0.08,
          x + r * 0.08, y + r * 0.08, r * 1.08
        );
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.55, '#F6F2EA');
        grad.addColorStop(0.86, '#E4DDD0');
        grad.addColorStop(1, '#CBC2B2');

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        if (r * this.zoom >= 10) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(x, y, r - 0.5, 0, Math.PI * 2);
          ctx.clip();
          const angle = ((seed * 37) % 180) * (Math.PI / 180);
          ctx.translate(x, y);
          ctx.rotate(angle);
          ctx.strokeStyle = 'rgba(182, 172, 154, 0.16)';
          ctx.lineWidth = 0.8;
          for (let offset = -r * 0.7; offset <= r * 0.7; offset += r * 0.32) {
            ctx.beginPath();
            ctx.moveTo(-r, offset);
            ctx.quadraticCurveTo(0, offset + r * 0.14, r, offset);
            ctx.stroke();
          }
          ctx.restore();
        }

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(116, 102, 82, 0.36)';
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }
    }

    _drawGhostStone(ctx, r, c, color, isStaged) {
      const pt = this._coordToCanvas(r, c);
      const radius = this.cellSize * 0.476;

      ctx.save();
      ctx.globalAlpha = isStaged ? 0.72 : 0.42;
      this._drawSingleStone(ctx, pt.x, pt.y, radius, color, r * 31 + c);
      ctx.restore();

      if (isStaged) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius * 1.12, 0, Math.PI * 2);
        ctx.strokeStyle = '#A63A2B';
        ctx.lineWidth = 2 / Math.sqrt(this.zoom);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawTerritoryMarkers(ctx, size, territory) {
      const boxSize = Math.max(4.5, this.cellSize * 0.28);
      const half = boxSize / 2;

      for (let idx = 0; idx < territory.length; idx++) {
        const owner = territory[idx];
        if (owner === EMPTY) continue;

        const r = Math.floor(idx / size);
        const c = idx % size;
        const pt = this._coordToCanvas(r, c);

        ctx.save();
        if (owner === BLACK) {
          ctx.fillStyle = '#1C1917';
          ctx.fillRect(pt.x - half, pt.y - half, boxSize, boxSize);
          ctx.strokeStyle = 'rgba(255, 250, 240, 0.55)';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(pt.x - half, pt.y - half, boxSize, boxSize);
        } else {
          ctx.fillStyle = '#FAF7F2';
          ctx.fillRect(pt.x - half, pt.y - half, boxSize, boxSize);
          ctx.strokeStyle = 'rgba(29, 26, 23, 0.72)';
          ctx.lineWidth = 1;
          ctx.strokeRect(pt.x - half, pt.y - half, boxSize, boxSize);
        }
        ctx.restore();
      }
    }
  }

  global.GoBoard = GobanRenderer;
})(window);
