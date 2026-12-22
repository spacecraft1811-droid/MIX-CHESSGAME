/**
 * CommanderBoard — High-DPI Canvas 2D renderer for Vietnamese Commander Chess (Cờ Tư Lệnh, 11x12).
 * Reference: https://www.cotulenh.vn/guide
 *
 * Terrain:
 *   - water (Biển): files a, b
 *   - mixed (Ô hỗn hợp / Bờ biển & ven sông): file c + d6, e6, d7, e7
 *   - bridge (Cầu): f6, f7, h6, h7
 *   - HQ bases: f2, h2 (Red), f11, h11 (Blue)
 *
 * Pieces: Rendered with crisp standard military branch vector logos (Canvas 2D) instead of text abbreviations.
 */
(function (global) {
  'use strict';

  const {
    COLS, ROWS, RED, BLUE,
    T_CMD, T_HQ, T_INF, T_MIL, T_ENG, T_TANK, T_ART, T_AA, T_MIS, T_AIR, T_NAVY,
    HQ_BASE_COORDS,
    terrainAt, findCommanderIdx
  } = global.CommanderEngine;

  const FILE_LABELS = 'abcdefghijk';
  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 2.6;
  const ZOOM_STEP = 0.25;
  const DRAG_THRESHOLD_PX = 8;

  class CommanderBoardRenderer {
    constructor(canvas, frameEl, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.frameEl = frameEl;
      this.callbacks = callbacks || {};

      this.game = null;
      this.replayFrame = null;
      this.showCoords = true;
      this.flipped = false;

      this.selectedIdx = null;
      this.selectedMoves = [];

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
      this.cellSize = 44;
      this.originX = 56;
      this.originY = 42;

      this._bindEvents();
    }

    setGame(game) {
      this.game = game;
      this.replayFrame = null;
      this.clearSelection();
      this.resetZoom(true);
      this.resize();
    }

    setReplayFrame(frame) {
      this.replayFrame = frame || null;
      if (this.replayFrame) this.clearSelection();
      this.render();
    }

    setOptions(opts) {
      if (opts.showCoords !== undefined) this.showCoords = Boolean(opts.showCoords);
      if (opts.flipped !== undefined) this.flipped = Boolean(opts.flipped);
      this._computeGeometry();
      this.render();
    }

    setFlipped(flipped) {
      const next = Boolean(flipped);
      if (this.flipped === next) return;
      this.flipped = next;
      this.render();
    }

    clearSelection() {
      this.selectedIdx = null;
      this.selectedMoves = [];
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

    zoomIn() { this.setZoom(Math.round((this.zoom + ZOOM_STEP) * 100) / 100); }
    zoomOut() { this.setZoom(Math.round((this.zoom - ZOOM_STEP) * 100) / 100); }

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
      const s = this.cssSize;
      const padY = this.showCoords ? Math.max(30, s * 0.082) : Math.max(18, s * 0.055);
      const availH = s - padY * 2;
      this.cellSize = availH / (ROWS - 1);
      const gridW = this.cellSize * (COLS - 1);
      const gridH = this.cellSize * (ROWS - 1);
      this.originX = (s - gridW) / 2;
      this.originY = (s - gridH) / 2;
    }

    _coordToCanvas(r, c) {
      const vr = this.flipped ? (ROWS - 1 - r) : r;
      const vc = this.flipped ? (COLS - 1 - c) : c;
      return {
        x: this.originX + vc * this.cellSize,
        y: this.originY + vr * this.cellSize
      };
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
      const vc = Math.round((bx - this.originX) / this.cellSize);
      const vr = Math.round((by - this.originY) / this.cellSize);
      if (vr < 0 || vr >= ROWS || vc < 0 || vc >= COLS) return null;
      const r = this.flipped ? (ROWS - 1 - vr) : vr;
      const c = this.flipped ? (COLS - 1 - vc) : vc;
      const center = this._coordToCanvas(r, c);
      if (Math.hypot(bx - center.x, by - center.y) > this.cellSize * 0.56) return null;
      return { r, c, idx: r * COLS + c };
    }

    // =========================================================================
    // Interaction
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
        }
      });

      const endPtr = (e, cancelled) => {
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
            if (cell) this._handleTap(cell);
          }
        }
      };

      this.canvas.addEventListener('pointerup', (e) => endPtr(e, false));
      this.canvas.addEventListener('pointercancel', (e) => endPtr(e, true));
    }

    _handleTap(cell) {
      if (!this.game || this.replayFrame || this.game.phase !== 'playing') return;
      if (this.callbacks.canPlay && !this.callbacks.canPlay()) return;

      if (this.selectedIdx !== null && this.selectedMoves.length > 0) {
        const hit = this.selectedMoves.find((m) => m.toIdx === cell.idx);
        if (hit) {
          const fromIdx = this.selectedIdx;
          this.clearSelection();
          if (this.callbacks.onPlayMove) this.callbacks.onPlayMove(fromIdx, hit.toIdx);
          return;
        }
      }

      const p = this.game.board[cell.idx];
      if (p && p.side === this.game.turn) {
        if (this.selectedIdx === cell.idx) {
          this.clearSelection();
        } else {
          const moves = this.game.getLegalMovesFrom(cell.idx);
          if (moves.length > 0) {
            this.selectedIdx = cell.idx;
            this.selectedMoves = moves;
          } else {
            this.clearSelection();
            if (this.callbacks.onHint) {
              this.callbacks.onHint(p.type === T_HQ
                ? 'Sở Chỉ Huy là căn cứ cố định, không thể di chuyển.'
                : 'Quân này hiện không có nước đi hợp lệ.');
            }
          }
        }
        this.render();
        return;
      }

      if (this.selectedIdx !== null) {
        this.clearSelection();
        this.render();
      }
    }

    // =========================================================================
    // Rendering
    // =========================================================================

    render() {
      if (!this.game) return;
      const ctx = this.ctx;
      const s = this.cssSize;
      const ox = this.originX;
      const oy = this.originY;
      const cs = this.cellSize;
      const gridW = cs * (COLS - 1);
      const gridH = cs * (ROWS - 1);
      const src = this.replayFrame || this.game;

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, s, s);
      ctx.translate(this.panX, this.panY);
      ctx.scale(this.zoom, this.zoom);

      // 1. Tactical Map Frame Background
      const bgGrad = ctx.createLinearGradient(0, 0, s, s);
      bgGrad.addColorStop(0, '#D7CBB2');
      bgGrad.addColorStop(0.5, '#CBBFA4');
      bgGrad.addColorStop(1, '#BEB092');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, s, s);

      // 2. Terrain Base — Land parchment across full grid
      const landGrad = ctx.createLinearGradient(ox, oy, ox + gridW, oy + gridH);
      landGrad.addColorStop(0, '#EFE6CE');
      landGrad.addColorStop(0.5, '#E7DCB9');
      landGrad.addColorStop(1, '#DECFA5');
      ctx.fillStyle = landGrad;
      ctx.fillRect(ox, oy, gridW, gridH);

      // 3. Draw per-intersection terrain zones (exact cotulenh.vn map!)
      //    - water (a, b): deep sea blue
      //    - mixed (c, d6, e6, d7, e7): turquoise coastal / river-mouth
      //    - river strip between ranks 6 & 7 across land
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const t = terrainAt(r, c);
          if (t !== 'water' && t !== 'mixed') continue;
          const pt = this._coordToCanvas(r, c);
          const left = Math.max(ox, pt.x - cs * 0.5);
          const right = Math.min(ox + gridW, pt.x + cs * 0.5);
          const top = Math.max(oy, pt.y - cs * 0.5);
          const bottom = Math.min(oy + gridH, pt.y + cs * 0.5);
          if (t === 'water') {
            ctx.fillStyle = '#8DB7CE';
          } else {
            ctx.fillStyle = '#B8D4DA';
          }
          ctx.fillRect(left, top, right - left, bottom - top);
        }
      }

      // Subtle River water band running between rank 6 (r=6) and rank 7 (r=5)
      const r6Y = this._coordToCanvas(6, 0).y;
      const r7Y = this._coordToCanvas(5, 0).y;
      const riverTop = Math.min(r6Y, r7Y);
      const riverH = Math.abs(r6Y - r7Y);
      const riverStartX = this.flipped ? ox : ox + 2 * cs;
      const riverW = 8 * cs;
      ctx.fillStyle = 'rgba(104, 162, 196, 0.42)';
      ctx.fillRect(riverStartX, riverTop, riverW, riverH);

      // Wave ripples inside sea zone (files a, b)
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = Math.max(0.8, cs * 0.028);
      for (let wr = 0; wr < ROWS; wr++) {
        const ptA = this._coordToCanvas(wr, 0.4);
        const ptB = this._coordToCanvas(wr, 1.35);
        const wx = Math.min(ptA.x, ptB.x);
        const wy = ptA.y;
        ctx.beginPath();
        ctx.moveTo(wx - cs * 0.16, wy);
        ctx.quadraticCurveTo(wx, wy - cs * 0.08, wx + cs * 0.16, wy);
        ctx.quadraticCurveTo(wx + cs * 0.32, wy + cs * 0.08, wx + cs * 0.48, wy);
        ctx.stroke();
      }
      ctx.restore();

      // 4. Bridges at f6-f7 and h6-h7 (files 5 & 7, between ranks 6 & 7)
      [5, 7].forEach((bCol) => {
        const p6 = this._coordToCanvas(6, bCol);
        const p7 = this._coordToCanvas(5, bCol);
        const bx = p6.x;
        const bTop = Math.min(p6.y, p7.y) - cs * 0.14;
        const bH = Math.abs(p6.y - p7.y) + cs * 0.28;
        const bW = cs * 0.54;

        ctx.save();
        ctx.fillStyle = '#C9A46E';
        ctx.fillRect(bx - bW / 2, bTop, bW, bH);
        ctx.strokeStyle = '#6B4922';
        ctx.lineWidth = Math.max(1.2, cs * 0.036);
        ctx.strokeRect(bx - bW / 2, bTop, bW, bH);

        // Wooden deck planks
        ctx.strokeStyle = 'rgba(107, 73, 34, 0.42)';
        ctx.lineWidth = 0.9;
        for (let k = 1; k < 5; k++) {
          const py = bTop + (bH * k) / 5;
          ctx.beginPath();
          ctx.moveTo(bx - bW / 2 + 2, py);
          ctx.lineTo(bx + bW / 2 - 2, py);
          ctx.stroke();
        }
        ctx.restore();
      });

      // 5. Grid Lines
      ctx.strokeStyle = 'rgba(54, 42, 26, 0.62)';
      ctx.lineWidth = Math.max(0.85, s / 640);
      ctx.beginPath();
      for (let r = 0; r < ROWS; r++) {
        const y = oy + r * cs;
        ctx.moveTo(ox, y);
        ctx.lineTo(ox + gridW, y);
      }
      for (let c = 0; c < COLS; c++) {
        const x = ox + c * cs;
        ctx.moveTo(x, oy);
        ctx.lineTo(x, oy + gridH);
      }
      ctx.stroke();

      // Emphasize coastline boundary (file c = 2)
      const coastX = ox + (this.flipped ? 8 : 2) * cs;
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 88, 120, 0.72)';
      ctx.lineWidth = Math.max(1.4, cs * 0.038);
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(coastX, oy);
      ctx.lineTo(coastX, oy + gridH);
      ctx.stroke();
      ctx.restore();

      // Outer border
      ctx.strokeStyle = 'rgba(48, 34, 18, 0.85)';
      ctx.lineWidth = Math.max(1.5, s / 440);
      ctx.strokeRect(ox, oy, gridW, gridH);

      // 6. Strategic HQ base brackets at f2, h2, f11, h11
      this._drawHQBaseMarkers(ctx, cs);

      // 7. Coordinates
      if (this.showCoords) {
        this._drawCoordinates(ctx);
      }

      // 8. Last Move Highlight
      if (src.lastMove) {
        const lm = src.lastMove;
        this._drawSquareHalo(ctx, lm.fromR, lm.fromC, 'rgba(38, 108, 76, 0.58)');
        const destColor = lm.trade
          ? 'rgba(202, 54, 32, 0.85)'
          : (lm.stayInPlace ? 'rgba(212, 120, 22, 0.82)' : 'rgba(214, 152, 28, 0.88)');
        this._drawSquareHalo(ctx, lm.toR, lm.toC, destColor);
      }

      // 9. Check Halo on Commander
      if (src.inCheck) {
        const cmdIdx = findCommanderIdx(src.board, src.turn);
        if (cmdIdx !== -1) {
          const pt = this._coordToCanvas(Math.floor(cmdIdx / COLS), cmdIdx % COLS);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, cs * 0.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(214, 48, 36, 0.34)';
          ctx.fill();
          ctx.strokeStyle = '#C8261A';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 10. Pieces
      const radius = cs * 0.43;
      for (let i = 0; i < src.board.length; i++) {
        const p = src.board[i];
        if (!p) continue;
        const r = Math.floor(i / COLS);
        const c = i % COLS;
        const pt = this._coordToCanvas(r, c);
        const isSel = !this.replayFrame && this.selectedIdx === i;
        this._drawPiece(ctx, pt.x, pt.y, radius, p, isSel);
      }

      // 11. Legal Move Indicators
      if (!this.replayFrame && this.selectedIdx !== null && this.selectedMoves.length > 0) {
        for (let i = 0; i < this.selectedMoves.length; i++) {
          const mv = this.selectedMoves[i];
          const pt = this._coordToCanvas(mv.toR, mv.toC);
          if (mv.captured) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, radius * 1.1, 0, Math.PI * 2);
            ctx.strokeStyle = mv.trade ? '#E05A00' : (mv.stayInPlace ? '#D48312' : '#C82B1E');
            ctx.lineWidth = Math.max(2.2, cs * 0.056);
            if (mv.stayInPlace || mv.trade) ctx.setLineDash([4, 3]);
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.save();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, cs * 0.145, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(38, 108, 76, 0.88)';
            ctx.fill();
            ctx.strokeStyle = '#FAF7F2';
            ctx.lineWidth = 1.3;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      ctx.restore();
    }

    _drawHQBaseMarkers(ctx, cs) {
      const sides = [RED, BLUE];
      for (let s = 0; s < sides.length; s++) {
        const side = sides[s];
        const coords = HQ_BASE_COORDS[side];
        const color = side === RED ? 'rgba(168, 34, 26, 0.45)' : 'rgba(22, 74, 110, 0.45)';
        for (let i = 0; i < coords.length; i++) {
          const [hr, hc] = coords[i];
          const pt = this._coordToCanvas(hr, hc);
          const d = cs * 0.44;
          const k = cs * 0.13;
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(1.4, cs * 0.04);
          ctx.beginPath();
          // Top-left bracket
          ctx.moveTo(pt.x - d, pt.y - d + k); ctx.lineTo(pt.x - d, pt.y - d); ctx.lineTo(pt.x - d + k, pt.y - d);
          // Top-right bracket
          ctx.moveTo(pt.x + d - k, pt.y - d); ctx.lineTo(pt.x + d, pt.y - d); ctx.lineTo(pt.x + d, pt.y - d + k);
          // Bottom-left bracket
          ctx.moveTo(pt.x - d, pt.y + d - k); ctx.lineTo(pt.x - d, pt.y + d); ctx.lineTo(pt.x - d + k, pt.y + d);
          // Bottom-right bracket
          ctx.moveTo(pt.x + d - k, pt.y + d); ctx.lineTo(pt.x + d, pt.y + d); ctx.lineTo(pt.x + d, pt.y + d - k);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    _drawSquareHalo(ctx, r, c, color) {
      const pt = this._coordToCanvas(r, c);
      const d = this.cellSize * 0.45;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.8, this.cellSize * 0.045);
      ctx.strokeRect(pt.x - d, pt.y - d, d * 2, d * 2);
      ctx.restore();
    }

    _drawCoordinates(ctx) {
      const ox = this.originX;
      const oy = this.originY;
      const cs = this.cellSize;
      const radius = cs * 0.43;
      const fontSize = Math.max(7.5, Math.min(10.5, cs * 0.22));

      ctx.save();
      ctx.fillStyle = 'rgba(54, 40, 22, 0.8)';
      ctx.font = '600 ' + fontSize.toFixed(1) + 'px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const topGap = Math.max(6, oy - radius);
      const yTop = topGap * 0.50;
      const yBot = this.cssSize - topGap * 0.50;
      for (let vc = 0; vc < COLS; vc++) {
        const x = ox + vc * cs;
        const fIdx = this.flipped ? (COLS - 1 - vc) : vc;
        ctx.fillText(FILE_LABELS[fIdx].toUpperCase(), x, yTop);
        ctx.fillText(FILE_LABELS[fIdx].toUpperCase(), x, yBot);
      }

      const sideGap = Math.max(10, ox - radius);
      const sideOffset = Math.min(sideGap * 0.48, Math.max(10, cs * 0.30));
      const xLeft = ox - radius - sideOffset;
      const xRight = ox + (COLS - 1) * cs + radius + sideOffset;
      for (let vr = 0; vr < ROWS; vr++) {
        const y = oy + vr * cs;
        const label = String(this.flipped ? (vr + 1) : (ROWS - vr));
        ctx.fillText(label, xLeft, y);
        ctx.fillText(label, xRight, y);
      }
      ctx.restore();
    }

    _drawPiece(ctx, x, y, r, piece, isSelected) {
      const isRed = piece.side === RED;
      const isCmd = piece.type === T_CMD;

      ctx.save();
      if (isSelected) {
        ctx.beginPath();
        ctx.arc(x, y, r * 1.15, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(38, 128, 86, 0.28)';
        ctx.fill();
      }

      // Drop shadow
      ctx.beginPath();
      ctx.arc(x + r * 0.06, y + r * 0.11, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(20, 14, 6, 0.38)';
      ctx.fill();

      // Token body
      const grad = ctx.createRadialGradient(x - r * 0.25, y - r * 0.28, r * 0.1, x, y, r);
      if (isRed) {
        grad.addColorStop(0, '#FFF8F0');
        grad.addColorStop(0.7, '#F5E3CC');
        grad.addColorStop(1, '#DDBF98');
      } else {
        grad.addColorStop(0, '#F2F7FB');
        grad.addColorStop(0.7, '#D8E5F0');
        grad.addColorStop(1, '#B4C9DE');
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Outer & inner military ring
      const ink = isRed ? '#A81E16' : '#14496E';
      ctx.strokeStyle = isSelected ? '#1E7A50' : ink;
      ctx.lineWidth = Math.max(1.5, r * (isCmd ? 0.145 : 0.1));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, r * 0.81, 0, Math.PI * 2);
      ctx.strokeStyle = isRed ? 'rgba(168, 30, 22, 0.35)' : 'rgba(20, 73, 110, 0.35)';
      ctx.lineWidth = Math.max(0.7, r * 0.045);
      ctx.stroke();

      // Draw Standard Military Branch Logo (vector Canvas 2D)
      this._drawUnitLogo(ctx, x, y, r * 0.68, piece.type, ink);

      // Heroic (Quân Anh Hùng) golden star badge at top-right rim
      if (piece.heroic) {
        const bx = x + r * 0.68;
        const by = y - r * 0.68;
        const br = Math.max(4.5, r * 0.34);
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fillStyle = '#E09F1F';
        ctx.fill();
        ctx.strokeStyle = '#FFF7DF';
        ctx.lineWidth = 1;
        ctx.stroke();
        this._drawStarPath(ctx, bx, by, 5, br * 0.72, br * 0.32);
        ctx.fillStyle = '#FFFDF5';
        ctx.fill();
      }

      ctx.restore();
    }

    _drawStarPath(ctx, cx, cy, spikes, outerR, innerR) {
      let rot = (Math.PI / 2) * 3;
      const step = Math.PI / spikes;
      ctx.beginPath();
      ctx.moveTo(cx, cy - outerR);
      for (let i = 0; i < spikes; i++) {
        ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
        rot += step;
        ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
        rot += step;
      }
      ctx.closePath();
    }

    /**
     * Crisp vector silhouettes representing standard Cờ Tư Lệnh military branches.
     * Normalized inside a circle centered at (cx, cy) with radius `s`.
     */
    _drawUnitLogo(ctx, cx, cy, s, type, ink) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = ink;
      ctx.strokeStyle = ink;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      switch (type) {
        case T_CMD: {
          // Tư lệnh / Chỉ huy: Bold 5-pointed star inside thin laurel circle
          ctx.lineWidth = Math.max(1, s * 0.09);
          ctx.beginPath();
          ctx.arc(0, 0, s * 0.88, 0, Math.PI * 2);
          ctx.stroke();
          this._drawStarPath(ctx, 0, 0, 5, s * 0.78, s * 0.33);
          ctx.fill();
          break;
        }

        case T_HQ: {
          // Sở Chỉ Huy: Command bunker/base with flag pole and waving pennant
          ctx.lineWidth = Math.max(1.1, s * 0.11);
          // Flag pole
          ctx.beginPath();
          ctx.moveTo(-s * 0.18, s * 0.42);
          ctx.lineTo(-s * 0.18, -s * 0.78);
          ctx.stroke();
          // Flag pennant
          ctx.beginPath();
          ctx.moveTo(-s * 0.18, -s * 0.76);
          ctx.lineTo(s * 0.62, -s * 0.48);
          ctx.lineTo(-s * 0.18, -s * 0.18);
          ctx.closePath();
          ctx.fill();
          // Fortified bunker dome
          ctx.beginPath();
          ctx.arc(0, s * 0.46, s * 0.56, Math.PI, 0, false);
          ctx.lineTo(s * 0.72, s * 0.68);
          ctx.lineTo(-s * 0.72, s * 0.68);
          ctx.closePath();
          ctx.fill();
          // Small inner star cutout / window slit
          ctx.fillStyle = '#FFF7EA';
          ctx.fillRect(-s * 0.28, s * 0.32, s * 0.56, s * 0.13);
          break;
        }

        case T_INF: {
          // Bộ binh: Classic crossed rifles (standard infantry emblem)
          ctx.lineWidth = Math.max(1.3, s * 0.13);
          // Rifle 1 (bottom-left to top-right)
          ctx.beginPath();
          ctx.moveTo(-s * 0.68, s * 0.62);
          ctx.lineTo(s * 0.62, -s * 0.62);
          ctx.stroke();
          // Rifle 2 (bottom-right to top-left)
          ctx.beginPath();
          ctx.moveTo(s * 0.68, s * 0.62);
          ctx.lineTo(-s * 0.62, -s * 0.62);
          ctx.stroke();
          // Stocks (thicker butt ends)
          ctx.lineWidth = Math.max(2, s * 0.22);
          ctx.beginPath();
          ctx.moveTo(-s * 0.74, s * 0.68);
          ctx.lineTo(-s * 0.42, s * 0.38);
          ctx.moveTo(s * 0.74, s * 0.68);
          ctx.lineTo(s * 0.42, s * 0.38);
          ctx.stroke();
          // Center small star
          this._drawStarPath(ctx, 0, -s * 0.38, 5, s * 0.22, s * 0.1);
          ctx.fill();
          break;
        }

        case T_MIL: {
          // Dân quân: Iconic Vietnamese conical hat (Nón lá) with star
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.58);
          ctx.lineTo(s * 0.86, s * 0.28);
          ctx.quadraticCurveTo(0, s * 0.46, -s * 0.86, s * 0.28);
          ctx.closePath();
          ctx.fill();
          // Brim highlight line
          ctx.strokeStyle = '#FFF7EA';
          ctx.lineWidth = Math.max(0.9, s * 0.075);
          ctx.beginPath();
          ctx.moveTo(-s * 0.52, s * 0.02);
          ctx.quadraticCurveTo(0, s * 0.16, s * 0.52, s * 0.02);
          ctx.stroke();
          // Center star inside hat
          this._drawStarPath(ctx, 0, -s * 0.02, 5, s * 0.24, s * 0.11);
          ctx.fillStyle = '#FFF7EA';
          ctx.fill();
          // Chin strap arc
          ctx.strokeStyle = ink;
          ctx.lineWidth = Math.max(1.1, s * 0.09);
          ctx.beginPath();
          ctx.arc(0, s * 0.25, s * 0.34, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
          break;
        }

        case T_ENG: {
          // Công binh: Crossed wrench/spanner & pickaxe-hammer over bridge arc
          ctx.lineWidth = Math.max(1.4, s * 0.16);
          // Pickaxe handle (left-bottom to top-right)
          ctx.beginPath();
          ctx.moveTo(-s * 0.58, s * 0.58);
          ctx.lineTo(s * 0.46, -s * 0.46);
          ctx.stroke();
          // Pickaxe curved head
          ctx.lineWidth = Math.max(1.3, s * 0.14);
          ctx.beginPath();
          ctx.arc(s * 0.28, -s * 0.28, s * 0.36, -Math.PI * 0.9, -Math.PI * 0.05);
          ctx.stroke();
          // Shovel/hammer handle (right-bottom to top-left)
          ctx.lineWidth = Math.max(1.4, s * 0.16);
          ctx.beginPath();
          ctx.moveTo(s * 0.58, s * 0.58);
          ctx.lineTo(-s * 0.42, -s * 0.42);
          ctx.stroke();
          // Shovel blade
          ctx.beginPath();
          ctx.moveTo(-s * 0.28, -s * 0.28);
          ctx.lineTo(-s * 0.62, -s * 0.16);
          ctx.lineTo(-s * 0.72, -s * 0.54);
          ctx.lineTo(-s * 0.38, -s * 0.66);
          ctx.closePath();
          ctx.fill();
          break;
        }

        case T_TANK: {
          // Xe tăng: Classic side-profile battle tank silhouette
          // Main cannon barrel
          ctx.lineWidth = Math.max(1.6, s * 0.16);
          ctx.beginPath();
          ctx.moveTo(s * 0.05, -s * 0.22);
          ctx.lineTo(s * 0.88, -s * 0.22);
          ctx.stroke();
          // Turret dome
          ctx.beginPath();
          ctx.moveTo(-s * 0.42, -s * 0.02);
          ctx.lineTo(-s * 0.28, -s * 0.40);
          ctx.lineTo(s * 0.22, -s * 0.40);
          ctx.lineTo(s * 0.38, -s * 0.02);
          ctx.closePath();
          ctx.fill();
          // Armored hull
          ctx.beginPath();
          ctx.moveTo(-s * 0.78, s * 0.20);
          ctx.lineTo(-s * 0.58, -s * 0.04);
          ctx.lineTo(s * 0.56, -s * 0.04);
          ctx.lineTo(s * 0.76, s * 0.20);
          ctx.closePath();
          ctx.fill();
          // Treads rounded pill
          const trY = s * 0.18;
          const trH = s * 0.34;
          ctx.beginPath();
          ctx.roundRect(-s * 0.80, trY, s * 1.60, trH, trH / 2);
          ctx.fill();
          // Inner road wheels (light dots)
          ctx.fillStyle = '#FFF7EA';
          for (let wx = -0.5; wx <= 0.51; wx += 0.33) {
            ctx.beginPath();
            ctx.arc(s * wx, trY + trH / 2, s * 0.085, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }

        case T_ART: {
          // Pháo binh: Side-view field cannon / howitzer on spoked wheel
          // Barrel pointing up-right
          ctx.lineWidth = Math.max(2.0, s * 0.21);
          ctx.beginPath();
          ctx.moveTo(-s * 0.25, -s * 0.02);
          ctx.lineTo(s * 0.78, -s * 0.52);
          ctx.stroke();
          // Rear trail leg
          ctx.lineWidth = Math.max(1.4, s * 0.14);
          ctx.beginPath();
          ctx.moveTo(-s * 0.05, s * 0.18);
          ctx.lineTo(-s * 0.78, s * 0.48);
          ctx.stroke();
          // Gun shield
          ctx.beginPath();
          ctx.moveTo(s * 0.14, -s * 0.34);
          ctx.lineTo(s * 0.28, s * 0.16);
          ctx.lineWidth = Math.max(1.3, s * 0.13);
          ctx.stroke();
          // Big spoked wheel
          ctx.lineWidth = Math.max(1.4, s * 0.12);
          ctx.beginPath();
          ctx.arc(s * 0.08, s * 0.26, s * 0.32, 0, Math.PI * 2);
          ctx.fillStyle = '#FFF7EA';
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = ink;
          ctx.beginPath();
          ctx.arc(s * 0.08, s * 0.26, s * 0.11, 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case T_AA: {
          // Phòng không / Cao xạ: Twin upward-angled barrels on swivel base
          // Twin barrels pointing up-right
          ctx.lineWidth = Math.max(1.5, s * 0.14);
          ctx.beginPath();
          ctx.moveTo(-s * 0.24, s * 0.14);
          ctx.lineTo(s * 0.46, -s * 0.68);
          ctx.moveTo(-s * 0.02, s * 0.22);
          ctx.lineTo(s * 0.68, -s * 0.58);
          ctx.stroke();
          // Recoil cross-brace
          ctx.lineWidth = Math.max(1.2, s * 0.10);
          ctx.beginPath();
          ctx.moveTo(s * 0.16, -s * 0.32);
          ctx.lineTo(s * 0.38, -s * 0.22);
          ctx.stroke();
          // Pedestal / turret base
          ctx.beginPath();
          ctx.arc(-s * 0.10, s * 0.34, s * 0.34, Math.PI, 0, false);
          ctx.lineTo(s * 0.52, s * 0.58);
          ctx.lineTo(-s * 0.68, s * 0.58);
          ctx.closePath();
          ctx.fill();
          // Base track bar
          ctx.fillRect(-s * 0.72, s * 0.50, s * 1.44, s * 0.16);
          break;
        }

        case T_MIS: {
          // Tên lửa: Sleek angled rocket/missile pointing top-right with tail fins
          ctx.save();
          ctx.rotate(-Math.PI / 4);
          // Rocket body + nosecone
          ctx.beginPath();
          ctx.moveTo(s * 0.80, 0);
          ctx.quadraticCurveTo(s * 0.48, -s * 0.24, s * 0.24, -s * 0.22);
          ctx.lineTo(-s * 0.52, -s * 0.22);
          ctx.lineTo(-s * 0.52, s * 0.22);
          ctx.lineTo(s * 0.24, s * 0.22);
          ctx.quadraticCurveTo(s * 0.48, s * 0.24, s * 0.80, 0);
          ctx.closePath();
          ctx.fill();
          // Tail fins
          ctx.beginPath();
          ctx.moveTo(-s * 0.22, -s * 0.20);
          ctx.lineTo(-s * 0.56, -s * 0.50);
          ctx.lineTo(-s * 0.52, -s * 0.18);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-s * 0.22, s * 0.20);
          ctx.lineTo(-s * 0.56, s * 0.50);
          ctx.lineTo(-s * 0.52, s * 0.18);
          ctx.closePath();
          ctx.fill();
          // Window / band stripe
          ctx.fillStyle = '#FFF7EA';
          ctx.fillRect(s * 0.08, -s * 0.12, s * 0.12, s * 0.24);
          ctx.restore();
          break;
        }

        case T_AIR: {
          // Không quân / Máy bay: Top-down swept-wing fighter jet silhouette
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.86); // Nose
          ctx.lineTo(s * 0.18, -s * 0.26);
          ctx.lineTo(s * 0.86, s * 0.26); // Right main wing tip
          ctx.lineTo(s * 0.86, s * 0.40);
          ctx.lineTo(s * 0.18, s * 0.18);
          ctx.lineTo(s * 0.14, s * 0.56);
          ctx.lineTo(s * 0.42, s * 0.74); // Right tailplane
          ctx.lineTo(s * 0.42, s * 0.84);
          ctx.lineTo(0, s * 0.70);
          ctx.lineTo(-s * 0.42, s * 0.84); // Left tailplane
          ctx.lineTo(-s * 0.42, s * 0.74);
          ctx.lineTo(-s * 0.14, s * 0.56);
          ctx.lineTo(-s * 0.18, s * 0.18);
          ctx.lineTo(-s * 0.86, s * 0.40); // Left main wing tip
          ctx.lineTo(-s * 0.86, s * 0.26);
          ctx.lineTo(-s * 0.18, -s * 0.26);
          ctx.closePath();
          ctx.fill();
          break;
        }

        case T_NAVY: {
          // Hải quân: Naval warship silhouette over wave arcs
          // Superstructure / bridge
          ctx.fillRect(-s * 0.22, -s * 0.34, s * 0.44, s * 0.32);
          ctx.fillRect(-s * 0.08, -s * 0.60, s * 0.16, s * 0.28);
          // Forward turret dot
          ctx.beginPath();
          ctx.moveTo(s * 0.26, -s * 0.14);
          ctx.lineTo(s * 0.56, -s * 0.24);
          ctx.lineWidth = Math.max(1.2, s * 0.11);
          ctx.stroke();
          // Hull
          ctx.beginPath();
          ctx.moveTo(-s * 0.76, -s * 0.02);
          ctx.lineTo(s * 0.82, -s * 0.02);
          ctx.lineTo(s * 0.60, s * 0.32);
          ctx.lineTo(-s * 0.64, s * 0.32);
          ctx.closePath();
          ctx.fill();
          // Wave line below hull
          ctx.lineWidth = Math.max(1.1, s * 0.10);
          ctx.beginPath();
          ctx.moveTo(-s * 0.74, s * 0.56);
          ctx.quadraticCurveTo(-s * 0.38, s * 0.40, 0, s * 0.56);
          ctx.quadraticCurveTo(s * 0.38, s * 0.72, s * 0.74, s * 0.56);
          ctx.stroke();
          break;
        }

        default: {
          this._drawStarPath(ctx, 0, 0, 5, s * 0.5, s * 0.22);
          ctx.fill();
          break;
        }
      }

      ctx.restore();
    }
  }

  global.CommanderBoard = CommanderBoardRenderer;
})(window);
