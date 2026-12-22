/**
 * XiangqiBoard — High-DPI Canvas 2D handcrafted wooden Cờ Tướng (Xiangqi) renderer.
 * Features traditional river calligraphy (楚河 漢界), palace X lines, cannon/pawn crosses,
 * carved wooden pieces, check alerts, vector-crisp zoom & pan, and replay frames.
 */
(function (global) {
  'use strict';

  const {
    COLS, ROWS, RED, BLACK, EMPTY, PIECE_LABELS,
    sideOf, findKingIdx
  } = global.XiangqiEngine;

  const FILE_LETTERS = 'ABCDEFGHI';
  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 2.6;
  const ZOOM_STEP = 0.25;
  const DRAG_THRESHOLD_PX = 8;

  // Standard Xiangqi intersection cross marks (4 Cannons + 10 Pawns)
  const CROSS_MARKS = [
    [2, 1], [2, 7], [7, 1], [7, 7],
    [3, 0], [3, 2], [3, 4], [3, 6], [3, 8],
    [6, 0], [6, 2], [6, 4], [6, 6], [6, 8]
  ];

  class XiangqiBoardRenderer {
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
      this.cellSize = 52;
      this.originX = 60;
      this.originY = 40;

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
      const s = this.cssSize;
      // 9x10 intersections: 8 horizontal intervals, 9 vertical intervals.
      // Reserve ample margin so outer-row pieces (radius = 0.435*cs) never collide with coordinates.
      const padY = this.showCoords ? Math.max(33, s * 0.088) : Math.max(20, s * 0.06);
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
    // Pointer, Pinch-Zoom & Pan Events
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
          const moved = Math.hypot(dx, dy);
          if (this.zoom > 1.01 && (moved > DRAG_THRESHOLD_PX || this.gestureMode === 'pan')) {
            this.gestureMode = 'pan';
            this.didMoveBeyondThreshold = true;
            this.panX = this.panStartX + dx;
            this.panY = this.panStartY + dy;
            this._clampPan();
            this.canvas.classList.add('is-panning');
            this.render();
          } else if (moved > DRAG_THRESHOLD_PX) {
            this.didMoveBeyondThreshold = true;
          }
        }
      });

      const handleEnd = (e, isCancel) => {
        this.activePointers.delete(e.pointerId);
        this.canvas.classList.remove('is-panning');

        if (this.gestureMode === 'pinch') {
          if (this.activePointers.size === 0) this.gestureMode = 'none';
          return;
        }
        if (this.downPointerId !== e.pointerId) return;
        this.downPointerId = null;

        const wasPan = this.gestureMode === 'pan';
        const moved = this.didMoveBeyondThreshold;
        this.gestureMode = 'none';
        this.didMoveBeyondThreshold = false;

        if (isCancel || wasPan || moved) return;
        if (this.replayFrame || this.game.phase !== 'playing') return;
        if (this.callbacks.canPlay && !this.callbacks.canPlay()) return;

        const cell = this._clientToCell(e.clientX, e.clientY);
        if (!cell) return;
        this._handleCellClick(cell.idx);
      };

      this.canvas.addEventListener('pointerup', (e) => handleEnd(e, false));
      this.canvas.addEventListener('pointercancel', (e) => handleEnd(e, true));
    }

    _handleCellClick(idx) {
      // 1. If a piece is selected and user taps a legal target -> execute move
      if (this.selectedIdx !== null) {
        const targetMove = this.selectedMoves.find((m) => m.toIdx === idx);
        if (targetMove) {
          const from = this.selectedIdx;
          this.clearSelection();
          if (this.callbacks.onPlayMove) this.callbacks.onPlayMove(from, idx);
          return;
        }
      }

      // 2. Try selecting a friendly piece
      const piece = this.game.board[idx];
      if (sideOf(piece) === this.game.turn) {
        if (this.selectedIdx === idx) {
          this.clearSelection();
        } else {
          const legal = this.game.getLegalMoves().filter((m) => m.fromIdx === idx);
          this.selectedIdx = idx;
          this.selectedMoves = legal;
          if (legal.length === 0 && this.game.inCheck && this.callbacks.onHint) {
            this.callbacks.onHint('Tướng đang bị chiếu — hãy chọn nước giải chiếu!');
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
      if (!this.game || !this.ctx) return;
      const ctx = this.ctx;
      const dpr = this.dpr;
      const s = this.cssSize;
      const src = this.replayFrame || this.game;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, s, s);

      ctx.translate(this.panX, this.panY);
      ctx.scale(this.zoom, this.zoom);

      // 1. Warm Camphor / Rosewood Board Surface
      const bg = ctx.createLinearGradient(0, 0, s, s);
      bg.addColorStop(0, '#E3BE7A');
      bg.addColorStop(0.5, '#D7AB62');
      bg.addColorStop(1, '#C7974C');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);

      // Subtle vertical wood grain
      ctx.save();
      for (let i = 0; i < 42; i++) {
        const x = (i / 42) * s;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(120, 72, 24, 0.032)' : 'rgba(255, 240, 200, 0.028)';
        ctx.lineWidth = Math.max(1, s / 280);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + Math.sin(i) * 4, s);
        ctx.stroke();
      }
      ctx.restore();

      // Subtle outer walnut trim frame
      ctx.strokeStyle = 'rgba(72, 42, 16, 0.55)';
      ctx.lineWidth = Math.max(3, s * 0.01);
      ctx.strokeRect(1.5, 1.5, s - 3, s - 3);

      // 2. Grid, Palaces, River & Cross Marks
      this._drawBoardGrid(ctx);

      // 3. Coordinates
      if (this.showCoords) {
        this._drawCoordinates(ctx);
      }

      // 4. Last Move Brackets
      if (src.lastMove) {
        this._drawCornerBracket(ctx, src.lastMove.fromR, src.lastMove.fromC, 'rgba(38, 78, 61, 0.65)');
        this._drawCornerBracket(ctx, src.lastMove.toR, src.lastMove.toC, 'rgba(166, 58, 43, 0.85)');
      }

      // 5. Check Halo on Threatened General
      const inCheckFlag = this.replayFrame ? Boolean(this.replayFrame.inCheck) : this.game.inCheck;
      if (inCheckFlag) {
        const kIdx = findKingIdx(src.board, src.turn);
        if (kIdx !== -1) {
          const pt = this._coordToCanvas(Math.floor(kIdx / COLS), kIdx % COLS);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, this.cellSize * 0.49, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(186, 44, 32, 0.28)';
          ctx.fill();
          ctx.strokeStyle = '#B82C20';
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 6. Pieces
      const radius = this.cellSize * 0.435;
      for (let idx = 0; idx < src.board.length; idx++) {
        const piece = src.board[idx];
        if (piece === EMPTY) continue;
        const r = Math.floor(idx / COLS);
        const c = idx % COLS;
        const pt = this._coordToCanvas(r, c);
        const isSel = !this.replayFrame && this.selectedIdx === idx;
        this._drawPiece(ctx, pt.x, pt.y, radius, piece, isSel);
      }

      // 7. Legal Move Indicators
      if (!this.replayFrame && this.selectedIdx !== null && this.selectedMoves.length > 0) {
        for (let i = 0; i < this.selectedMoves.length; i++) {
          const mv = this.selectedMoves[i];
          const pt = this._coordToCanvas(mv.toR, mv.toC);
          if (mv.captured !== EMPTY) {
            // Capture ring around enemy piece
            ctx.save();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, radius * 1.07, 0, Math.PI * 2);
            ctx.strokeStyle = '#C43222';
            ctx.lineWidth = Math.max(2.2, this.cellSize * 0.055);
            ctx.stroke();
            ctx.restore();
          } else {
            // Quiet move dot
            ctx.save();
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, this.cellSize * 0.14, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(38, 108, 76, 0.85)';
            ctx.fill();
            ctx.strokeStyle = '#FAF7F2';
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      ctx.restore();
    }

    _drawBoardGrid(ctx) {
      const ox = this.originX;
      const oy = this.originY;
      const cs = this.cellSize;
      const gridW = cs * (COLS - 1);
      const gridH = cs * (ROWS - 1);

      ctx.strokeStyle = 'rgba(42, 26, 12, 0.84)';
      ctx.lineWidth = Math.max(0.95, this.cssSize / 520);

      // Outer decorative double border around the 9x10 grid
      const dbl = Math.max(3.5, cs * 0.085);
      ctx.strokeRect(ox - dbl, oy - dbl, gridW + dbl * 2, gridH + dbl * 2);

      // Horizontal ranks (rows 0..9)
      ctx.beginPath();
      for (let r = 0; r < ROWS; r++) {
        const y = oy + r * cs;
        ctx.moveTo(ox, y);
        ctx.lineTo(ox + gridW, y);
      }

      // Vertical files: outer files 0 & 8 span full height; interior files 1..7 break at the River
      for (let c = 0; c < COLS; c++) {
        const x = ox + c * cs;
        if (c === 0 || c === COLS - 1) {
          ctx.moveTo(x, oy);
          ctx.lineTo(x, oy + gridH);
        } else {
          ctx.moveTo(x, oy);
          ctx.lineTo(x, oy + 4 * cs);
          ctx.moveTo(x, oy + 5 * cs);
          ctx.lineTo(x, oy + 9 * cs);
        }
      }

      // Palace diagonals (Black top: cols 3..5, rows 0..2; Red bottom: cols 3..5, rows 7..9)
      ctx.moveTo(ox + 3 * cs, oy);
      ctx.lineTo(ox + 5 * cs, oy + 2 * cs);
      ctx.moveTo(ox + 5 * cs, oy);
      ctx.lineTo(ox + 3 * cs, oy + 2 * cs);

      ctx.moveTo(ox + 3 * cs, oy + 7 * cs);
      ctx.lineTo(ox + 5 * cs, oy + 9 * cs);
      ctx.moveTo(ox + 5 * cs, oy + 7 * cs);
      ctx.lineTo(ox + 3 * cs, oy + 9 * cs);
      ctx.stroke();

      // Traditional Cannon & Soldier corner crosses
      const arm = Math.max(4, cs * 0.14);
      const gap = Math.max(2.2, cs * 0.065);
      ctx.lineWidth = Math.max(0.9, this.cssSize / 560);
      ctx.beginPath();
      for (let i = 0; i < CROSS_MARKS.length; i++) {
        const r = CROSS_MARKS[i][0];
        const c = CROSS_MARKS[i][1];
        const vc = this.flipped ? (COLS - 1 - c) : c;
        const pt = this._coordToCanvas(r, c);
        const corners = [
          [-1, -1, vc > 0],
          [1, -1, vc < COLS - 1],
          [-1, 1, vc > 0],
          [1, 1, vc < COLS - 1]
        ];
        for (let k = 0; k < 4; k++) {
          if (!corners[k][2]) continue;
          const sx = corners[k][0];
          const sy = corners[k][1];
          const cx = pt.x + sx * gap;
          const cy = pt.y + sy * gap;
          ctx.moveTo(cx + sx * arm, cy);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx, cy + sy * arm);
        }
      }
      ctx.stroke();

      // River calligraphy (楚 河   漢 界)
      const riverY = oy + 4.5 * cs;
      const riverFont = Math.max(12, cs * 0.44);
      ctx.save();
      ctx.fillStyle = 'rgba(62, 38, 18, 0.56)';
      ctx.font = '600 ' + riverFont.toFixed(1) + 'px "Noto Serif", "KaiTi", "STKaiti", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.flipped ? '漢 界' : '楚 河', ox + 2.0 * cs, riverY + 1);
      ctx.fillText(this.flipped ? '楚 河' : '漢 界', ox + 6.0 * cs, riverY + 1);
      ctx.restore();
    }

    _drawCoordinates(ctx) {
      const ox = this.originX;
      const oy = this.originY;
      const cs = this.cellSize;
      const radius = cs * 0.435;
      const fontSize = Math.max(8, Math.min(11, cs * 0.20));

      ctx.save();
      ctx.fillStyle = 'rgba(56, 36, 16, 0.76)';
      ctx.font = '600 ' + fontSize.toFixed(1) + 'px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Center top/bottom letters cleanly inside the wood margin outside Row 0 / Row 9 pieces
      const topGap = Math.max(6, oy - radius);
      const yTop = topGap * 0.50;
      const yBot = this.cssSize - topGap * 0.50;
      for (let vc = 0; vc < COLS; vc++) {
        const x = ox + vc * cs;
        const fileIdx = this.flipped ? (COLS - 1 - vc) : vc;
        ctx.fillText(FILE_LETTERS[fileIdx], x, yTop);
        ctx.fillText(FILE_LETTERS[fileIdx], x, yBot);
      }

      // Place left/right rank numbers cleanly outside Col 0 / Col 8 pieces
      const sideGap = Math.max(10, ox - radius);
      const sideOffset = Math.min(sideGap * 0.48, Math.max(11, cs * 0.30));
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

    _drawCornerBracket(ctx, r, c, color) {
      const pt = this._coordToCanvas(r, c);
      const d = this.cellSize * 0.44;
      const arm = this.cellSize * 0.16;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.8, this.cellSize * 0.042);
      ctx.beginPath();
      const signs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
      for (let i = 0; i < 4; i++) {
        const sx = signs[i][0], sy = signs[i][1];
        const x = pt.x + sx * d;
        const y = pt.y + sy * d;
        ctx.moveTo(x - sx * arm, y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y - sy * arm);
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawPiece(ctx, x, y, r, piece, isSelected) {
      const isRed = sideOf(piece) === RED;
      const drawY = isSelected ? y - r * 0.08 : y;

      // Grounded wood contact shadow
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + r * 0.09, drawY + r * (isSelected ? 0.2 : 0.13), r * 1.0, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? 'rgba(20, 12, 4, 0.44)' : 'rgba(24, 14, 5, 0.34)';
      ctx.fill();
      ctx.restore();

      // Warm turned boxwood disc
      const grad = ctx.createRadialGradient(
        x - r * 0.28, drawY - r * 0.3, r * 0.08,
        x, drawY, r * 1.06
      );
      grad.addColorStop(0, '#FFFDF7');
      grad.addColorStop(0.55, '#F6ECD8');
      grad.addColorStop(0.88, '#E0CFAF');
      grad.addColorStop(1, '#C5AE86');

      ctx.beginPath();
      ctx.arc(x, drawY, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Outer rim
      ctx.strokeStyle = isSelected ? '#264E3D' : '#8A6B44';
      ctx.lineWidth = isSelected ? Math.max(2.2, r * 0.11) : Math.max(1, r * 0.055);
      ctx.stroke();

      // Carved inner calligraphy ring
      const ink = isRed ? '#A8241C' : '#1B1A18';
      ctx.beginPath();
      ctx.arc(x, drawY, r * 0.81, 0, Math.PI * 2);
      ctx.strokeStyle = isRed ? 'rgba(168, 36, 28, 0.62)' : 'rgba(27, 26, 24, 0.56)';
      ctx.lineWidth = Math.max(0.9, r * 0.05);
      ctx.stroke();

      // Carved Han character
      const glyph = PIECE_LABELS[piece] || '';
      const fontSize = r * 1.06;
      ctx.save();
      ctx.fillStyle = ink;
      ctx.font = '700 ' + fontSize.toFixed(1) + 'px "Noto Serif", "KaiTi", "STKaiti", "SimSun", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyph, x, drawY + r * 0.04);
      ctx.restore();
    }
  }

  global.XiangqiBoard = XiangqiBoardRenderer;
})(window);
