/**
 * CaroBoard — High-DPI Canvas 2D renderer for Vietnamese Caro / Gomoku (9x9, 13x13, 19x19, 21x21).
 * Features warm ivory paper grid with walnut wood frame, crisp vermilion X & deep indigo O,
 * hover preview, winning line highlight, vector-crisp zoom/pan, and replay frame rendering.
 */
(function (global) {
  'use strict';

  const { EMPTY, X, O, COL_LETTERS } = global.CaroEngine;

  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 2.6;
  const ZOOM_STEP = 0.25;
  const DRAG_THRESHOLD_PX = 8;

  class CaroBoardRenderer {
    constructor(canvas, frameEl, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.frameEl = frameEl;
      this.callbacks = callbacks || {};

      this.game = null;
      this.replayFrame = null;
      this.showCoords = true;
      this.hoverCell = null;

      // Zoom & Pan
      this.zoom = 1.0;
      this.panX = 0;
      this.panY = 0;

      // Pointers
      this.activePointers = new Map();
      this.gestureMode = 'none';
      this.downPointerId = null;
      this.downX = 0;
      this.downY = 0;
      this.panStartX = 0;
      this.panStartY = 0;
      this.didMoveBeyondThreshold = false;
      this.pinchStartDist = 0;
      this.pinchStartZoom = 1.0;
      this.pinchBoardAnchorX = 0;
      this.pinchBoardAnchorY = 0;

      // Geometry
      this.cssSize = 600;
      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.margin = 24;
      this.cellSize = 30;

      this._bindEvents();
    }

    setGame(game) {
      this.game = game;
      this.replayFrame = null;
      this.hoverCell = null;
      this.resetZoom(true);
      this.resize();
    }

    setReplayFrame(frame) {
      this.replayFrame = frame || null;
      if (this.replayFrame) this.hoverCell = null;
      this.render();
    }

    setOptions(opts) {
      if (opts.showCoords !== undefined) this.showCoords = Boolean(opts.showCoords);
      this._computeGeometry();
      this.render();
    }

    // =========================================================================
    // Zoom & Pan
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
      if (this.callbacks.onZoomChange) this.callbacks.onZoomChange(this.zoom);
    }

    setZoom(nextZoom, focusX, focusY, silent) {
      const clamped = Math.round(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom)) * 100) / 100;
      const fx = focusX !== undefined ? focusX : this.cssSize / 2;
      const fy = focusY !== undefined ? focusY : this.cssSize / 2;

      const bx = (fx - this.panX) / this.zoom;
      const by = (fy - this.panY) / this.zoom;

      this.zoom = clamped;
      this.panX = fx - bx * this.zoom;
      this.panY = fy - by * this.zoom;
      this._clampPan();

      if (!silent) {
        this._notifyZoom();
        this.render();
      } else {
        this.canvas.classList.toggle('is-zoomed', this.zoom > 1.01);
      }
    }

    zoomIn() {
      this.setZoom(Math.round((this.zoom + ZOOM_STEP) * 100) / 100);
    }

    zoomOut() {
      this.setZoom(Math.round((this.zoom - ZOOM_STEP) * 100) / 100);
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
    // Sizing & Hit-Testing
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
      const px = Math.round(targetSize * this.dpr);
      if (this.canvas.width !== px || this.canvas.height !== px) {
        this.canvas.width = px;
        this.canvas.height = px;
      }

      this._computeGeometry();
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
      this.margin = this.showCoords ? Math.max(19, Math.round(s * 0.044)) : Math.max(10, Math.round(s * 0.022));
      this.cellSize = (s - this.margin * 2) / size;
    }

    _clientToLocal(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    }

    _clientToCell(clientX, clientY) {
      if (!this.game) return null;
      const loc = this._clientToLocal(clientX, clientY);
      const bx = (loc.x - this.panX) / this.zoom;
      const by = (loc.y - this.panY) / this.zoom;

      const c = Math.floor((bx - this.margin) / this.cellSize);
      const r = Math.floor((by - this.margin) / this.cellSize);
      if (r < 0 || r >= this.game.size || c < 0 || c >= this.game.size) return null;
      return { r, c, idx: r * this.game.size + c };
    }

    // =========================================================================
    // Interaction (Click, Hover, Wheel Zoom, Pinch Zoom, Pan)
    // =========================================================================

    _bindEvents() {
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

        const loc = this._clientToLocal(e.clientX, e.clientY);
        this.activePointers.set(e.pointerId, { x: loc.x, y: loc.y });

        if (this.canvas.setPointerCapture) {
          try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        }

        if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          this.pinchStartDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
          this.pinchStartZoom = this.zoom;
          this.pinchBoardAnchorX = (midX - this.panX) / this.zoom;
          this.pinchBoardAnchorY = (midY - this.panY) / this.zoom;
          this.gestureMode = 'pinch';
          this.downPointerId = null;
          return;
        }

        if (this.activePointers.size > 2) return;

        this.downPointerId = e.pointerId;
        this.downX = loc.x;
        this.downY = loc.y;
        this.panStartX = this.panX;
        this.panStartY = this.panY;
        this.didMoveBeyondThreshold = false;
        this.gestureMode = 'none';
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.game) return;
        const loc = this._clientToLocal(e.clientX, e.clientY);
        if (this.activePointers.has(e.pointerId)) {
          this.activePointers.set(e.pointerId, { x: loc.x, y: loc.y });
        }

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

        if (this.downPointerId === e.pointerId) {
          const dx = loc.x - this.downX;
          const dy = loc.y - this.downY;
          if (!this.didMoveBeyondThreshold && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
            this.didMoveBeyondThreshold = true;
            if (this.zoom > 1.01) {
              this.gestureMode = 'pan';
              this.canvas.classList.add('is-panning');
            }
          }
          if (this.gestureMode === 'pan') {
            this.panX = this.panStartX + dx;
            this.panY = this.panStartY + dy;
            this._clampPan();
            this.render();
          }
          return;
        }

        // Mouse hover preview
        if (e.pointerType === 'mouse' && !this.replayFrame && this.game.phase === 'playing') {
          const cell = this._clientToCell(e.clientX, e.clientY);
          const changed = (!cell && this.hoverCell) || (cell && (!this.hoverCell || cell.idx !== this.hoverCell.idx));
          if (changed) {
            this.hoverCell = cell;
            this.render();
          }
        }
      });

      const finishPointer = (e, cancelled) => {
        this.activePointers.delete(e.pointerId);
        if (this.canvas.releasePointerCapture) {
          try { this.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        }

        if (this.gestureMode === 'pinch') {
          if (this.activePointers.size === 0) this.gestureMode = 'none';
          return;
        }

        if (this.downPointerId === e.pointerId) {
          const wasPan = this.gestureMode === 'pan';
          const moved = this.didMoveBeyondThreshold;
          this.downPointerId = null;
          this.gestureMode = 'none';
          this.canvas.classList.remove('is-panning');

          if (!cancelled && !wasPan && !moved) {
            const cell = this._clientToCell(e.clientX, e.clientY);
            if (cell) this._handleCellTap(cell);
          }
        }
      };

      this.canvas.addEventListener('pointerup', (e) => finishPointer(e, false));
      this.canvas.addEventListener('pointercancel', (e) => finishPointer(e, true));
      this.canvas.addEventListener('pointerleave', () => {
        if (this.hoverCell) {
          this.hoverCell = null;
          this.render();
        }
      });
    }

    _handleCellTap(cell) {
      if (!this.game || this.replayFrame || this.game.phase !== 'playing') return;
      if (this.callbacks.canPlay && !this.callbacks.canPlay()) return;
      if (this.game.board[cell.idx] !== EMPTY) return;
      if (this.callbacks.onPlayMove) this.callbacks.onPlayMove(cell.r, cell.c);
    }

    // =========================================================================
    // Rendering
    // =========================================================================

    render() {
      if (!this.game) return;
      const ctx = this.ctx;
      const size = this.game.size;
      const s = this.cssSize;
      const m = this.margin;
      const cs = this.cellSize;
      const src = this.replayFrame || this.game;

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, s, s);

      ctx.translate(this.panX, this.panY);
      ctx.scale(this.zoom, this.zoom);

      // 1. Warm Walnut Outer Border
      const frameGrad = ctx.createLinearGradient(0, 0, s, s);
      frameGrad.addColorStop(0, '#6B4C33');
      frameGrad.addColorStop(0.5, '#593D27');
      frameGrad.addColorStop(1, '#47301E');
      ctx.fillStyle = frameGrad;
      ctx.fillRect(0, 0, s, s);

      // 2. Warm Cream Paper Playing Field
      const fieldW = cs * size;
      const paperGrad = ctx.createLinearGradient(m, m, m + fieldW, m + fieldW);
      paperGrad.addColorStop(0, '#FBF7EE');
      paperGrad.addColorStop(0.5, '#F6EFE0');
      paperGrad.addColorStop(1, '#EFE5D1');
      ctx.fillStyle = paperGrad;
      ctx.fillRect(m, m, fieldW, fieldW);

      // Subtle inner border
      ctx.strokeStyle = 'rgba(72, 48, 28, 0.5)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(m, m, fieldW, fieldW);

      // 3. Last Move Highlight Cell
      if (src.lastMove) {
        const lm = src.lastMove;
        ctx.fillStyle = 'rgba(224, 178, 72, 0.28)';
        ctx.fillRect(m + lm.c * cs, m + lm.r * cs, cs, cs);
      }

      // 4. Winning Line Cell Background Highlight
      if (src.winLine && src.winLine.length >= 5) {
        ctx.fillStyle = 'rgba(202, 62, 44, 0.16)';
        for (let i = 0; i < src.winLine.length; i++) {
          const p = src.winLine[i];
          ctx.fillRect(m + p.c * cs, m + p.r * cs, cs, cs);
        }
      }

      // 5. Grid Lines
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(92, 72, 50, 0.34)';
      ctx.lineWidth = Math.max(0.75, 1.0 / this.zoom);
      for (let i = 1; i < size; i++) {
        const pos = m + i * cs;
        ctx.moveTo(pos, m);
        ctx.lineTo(pos, m + fieldW);
        ctx.moveTo(m, pos);
        ctx.lineTo(m + fieldW, pos);
      }
      ctx.stroke();

      // Subtle center dot
      const mid = Math.floor(size / 2);
      ctx.beginPath();
      ctx.arc(m + (mid + 0.5) * cs, m + (mid + 0.5) * cs, Math.max(2, cs * 0.085), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(92, 72, 50, 0.25)';
      ctx.fill();

      // 6. Coordinates along wooden frame
      if (this.showCoords) {
        this._drawCoordinates(ctx, size);
      }

      // 7. Hover Ghost Preview
      if (!this.replayFrame && this.hoverCell && this.game.phase === 'playing') {
        if (!this.callbacks.canPlay || this.callbacks.canPlay()) {
          if (src.board[this.hoverCell.idx] === EMPTY) {
            ctx.save();
            ctx.globalAlpha = 0.28;
            this._drawMark(ctx, this.hoverCell.r, this.hoverCell.c, this.game.turn, false);
            ctx.restore();
          }
        }
      }

      // 8. Placed X and O Marks
      const lastIdx = src.lastMove ? src.lastMove.idx : -1;
      for (let idx = 0; idx < src.board.length; idx++) {
        const side = src.board[idx];
        if (side === EMPTY) continue;
        const r = Math.floor(idx / size);
        const c = idx % size;
        this._drawMark(ctx, r, c, side, idx === lastIdx);
      }

      // 9. Winning Strike-Through Line
      if (src.winLine && src.winLine.length >= 5) {
        const first = src.winLine[0];
        const last = src.winLine[src.winLine.length - 1];
        const x1 = m + (first.c + 0.5) * cs;
        const y1 = m + (first.r + 0.5) * cs;
        const x2 = m + (last.c + 0.5) * cs;
        const y2 = m + (last.r + 0.5) * cs;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = 'rgba(214, 152, 24, 0.85)';
        ctx.lineWidth = Math.max(3.2, cs * 0.14);
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    _drawCoordinates(ctx, size) {
      const m = this.margin;
      const cs = this.cellSize;
      const fontSize = Math.max(7.2, Math.min(11, Math.min(m * 0.5, cs * 0.44)));

      ctx.save();
      ctx.fillStyle = 'rgba(244, 232, 208, 0.82)';
      ctx.font = '600 ' + fontSize.toFixed(1) + 'px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < size; i++) {
        const cx = m + (i + 0.5) * cs;
        const cy = m + (i + 0.5) * cs;
        ctx.fillText(COL_LETTERS[i], cx, m * 0.52);
        ctx.fillText(COL_LETTERS[i], cx, this.cssSize - m * 0.52);
        ctx.fillText(String(size - i), m * 0.52, cy);
        ctx.fillText(String(size - i), this.cssSize - m * 0.52, cy);
      }
      ctx.restore();
    }

    _drawMark(ctx, r, c, side, isLast) {
      const m = this.margin;
      const cs = this.cellSize;
      const cx = m + (c + 0.5) * cs;
      const cy = m + (r + 0.5) * cs;
      const pad = cs * 0.24;
      const strokeW = Math.max(1.8, cs * 0.115);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = strokeW;

      if (side === X) {
        // Vermilion Red X
        ctx.strokeStyle = isLast ? '#C92B1E' : '#B53324';
        ctx.beginPath();
        ctx.moveTo(cx - (cs / 2 - pad), cy - (cs / 2 - pad));
        ctx.lineTo(cx + (cs / 2 - pad), cy + (cs / 2 - pad));
        ctx.moveTo(cx + (cs / 2 - pad), cy - (cs / 2 - pad));
        ctx.lineTo(cx - (cs / 2 - pad), cy + (cs / 2 - pad));
        ctx.stroke();
      } else {
        // Deep Pine/Indigo O
        ctx.strokeStyle = isLast ? '#155A7A' : '#1E617D';
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2.5, cs * 0.305), 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isLast) {
        // Subtle corner frame on the latest move
        ctx.strokeStyle = 'rgba(186, 128, 22, 0.72)';
        ctx.lineWidth = Math.max(1.1, cs * 0.04);
        ctx.strokeRect(m + c * cs + 1.5, m + r * cs + 1.5, cs - 3, cs - 3);
      }

      ctx.restore();
    }
  }

  global.CaroBoard = CaroBoardRenderer;
})(window);
