/**
 * CheckersBoard — High-DPI Canvas 2D Walnut & Maple Draughts renderer.
 * Supports step-by-step multi-jumps, mandatory capture highlights, vector-crisp zoom & pan, and replay frames.
 */
(function (global) {
  'use strict';

  const {
    EMPTY, DARK_MAN, DARK_KING, LIGHT_MAN, LIGHT_KING,
    DARK, LIGHT, sideOf, isKing, isDarkSquare, squareNumber
  } = global.CheckersEngine;

  const COL_LETTERS = 'ABCDEFGHIJ';
  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 2.6;
  const ZOOM_STEP = 0.25;
  const DRAG_THRESHOLD_PX = 8;

  class CheckersBoardRenderer {
    constructor(canvas, frameEl, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.frameEl = frameEl;
      this.callbacks = callbacks || {};

      this.game = null;
      this.replayFrame = null;
      this.showCoords = true;
      this.flipped = false;

      // Selection & interactive multi-jump state
      this.selectedIdx = null;
      this.activeCandidates = []; // legal moves matching current selection & step prefix
      this.stepDepth = 0;         // how many hops taken in current multi-jump
      this.partialPosIdx = null;  // current piece square during mid-multi-jump
      this.partialCaptured = new Set();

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

      // Layout geometry
      this.cssSize = 600;
      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.margin = 24;
      this.sqSize = 55;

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

    _visualPos(r, c, size) {
      return {
        vr: this.flipped ? (size - 1 - r) : r,
        vc: this.flipped ? (size - 1 - c) : c
      };
    }

    _squareCenter(r, c, size) {
      const vp = this._visualPos(r, c, size);
      return {
        x: this.margin + (vp.vc + 0.5) * this.sqSize,
        y: this.margin + (vp.vr + 0.5) * this.sqSize
      };
    }

    clearSelection() {
      this.selectedIdx = null;
      this.activeCandidates = [];
      this.stepDepth = 0;
      this.partialPosIdx = null;
      this.partialCaptured = new Set();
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
    // Layout & Hit-testing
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
      const size = this.game ? this.game.size : 10;
      const s = this.cssSize;
      this.margin = this.showCoords ? Math.max(18, Math.round(s * 0.044)) : Math.max(10, Math.round(s * 0.022));
      this.sqSize = (s - this.margin * 2) / size;
    }

    _clientToLocal(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    }

    _clientToSquare(clientX, clientY) {
      if (!this.game) return null;
      const loc = this._clientToLocal(clientX, clientY);
      const bx = (loc.x - this.panX) / this.zoom;
      const by = (loc.y - this.panY) / this.zoom;

      const vc = Math.floor((bx - this.margin) / this.sqSize);
      const vr = Math.floor((by - this.margin) / this.sqSize);
      if (vr < 0 || vr >= this.game.size || vc < 0 || vc >= this.game.size) return null;
      const r = this.flipped ? (this.game.size - 1 - vr) : vr;
      const c = this.flipped ? (this.game.size - 1 - vc) : vc;
      return { r, c, idx: r * this.game.size + c };
    }

    // =========================================================================
    // Interaction (Select, Step-by-step Multi-jump, Zoom & Pan)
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

        const sq = this._clientToSquare(e.clientX, e.clientY);
        if (!sq) return;
        this._handleSquareClick(sq.r, sq.c, sq.idx);
      };

      this.canvas.addEventListener('pointerup', (e) => handleEnd(e, false));
      this.canvas.addEventListener('pointercancel', (e) => handleEnd(e, true));
    }

    _handleSquareClick(r, c, idx) {
      const legalMoves = this.game.getLegalMoves();

      // 1. If a piece is already selected, check if clicked square is a valid next step (or direct final destination)
      if (this.selectedIdx !== null && this.activeCandidates.length > 0) {
        // Check next step match
        const nextMatching = this.activeCandidates.filter((m) => {
          return m.steps[this.stepDepth] && m.steps[this.stepDepth].idx === idx;
        });

        if (nextMatching.length > 0) {
          const stepInfo = nextMatching[0].steps[this.stepDepth];
          const isComplete = nextMatching.length === 1 && nextMatching[0].steps.length === this.stepDepth + 1;

          if (isComplete) {
            const moveToCommit = nextMatching[0];
            this.clearSelection();
            if (this.callbacks.onPlayMove) this.callbacks.onPlayMove(moveToCommit);
            return;
          }

          // Advance one hop in multi-jump sequence!
          this.activeCandidates = nextMatching;
          this.partialPosIdx = idx;
          if (stepInfo.capturedIdx >= 0) this.partialCaptured.add(stepInfo.capturedIdx);
          this.stepDepth += 1;

          // If all remaining candidates are complete right here (edge case)
          if (this.activeCandidates.length === 1 && this.activeCandidates[0].steps.length === this.stepDepth) {
            const moveToCommit = this.activeCandidates[0];
            this.clearSelection();
            if (this.callbacks.onPlayMove) this.callbacks.onPlayMove(moveToCommit);
            return;
          }

          if (this.callbacks.onMidJump) this.callbacks.onMidJump();
          this.render();
          return;
        }

        // Also allow clicking directly on a unique final destination of a multi-jump sequence (if stepDepth === 0)
        if (this.stepDepth === 0) {
          const directFinal = this.activeCandidates.filter((m) => m.toIdx === idx);
          if (directFinal.length === 1) {
            const moveToCommit = directFinal[0];
            this.clearSelection();
            if (this.callbacks.onPlayMove) this.callbacks.onPlayMove(moveToCommit);
            return;
          }
        }
      }

      // 2. If in the middle of a multi-jump (stepDepth > 0), clicking elsewhere cancels back to start of turn
      if (this.stepDepth > 0) {
        this.clearSelection();
        this.render();
        return;
      }

      // 3. Otherwise try selecting a friendly piece at idx
      const piece = this.game.board[idx];
      if (sideOf(piece) === this.game.turn) {
        const pieceMoves = legalMoves.filter((m) => m.fromIdx === idx);
        if (pieceMoves.length > 0) {
          if (this.selectedIdx === idx) {
            this.clearSelection();
          } else {
            this.selectedIdx = idx;
            this.activeCandidates = pieceMoves;
            this.stepDepth = 0;
            this.partialPosIdx = idx;
            this.partialCaptured = new Set();
          }
          this.render();
          return;
        } else if (this.game.hasMandatoryCapture()) {
          if (this.callbacks.onHint) {
            this.callbacks.onHint(
              this.game.variant.majorityCapture
                ? 'Luật chuẩn FMJD: Bắt buộc ăn quân và chọn đường ăn nhiều quân nhất!'
                : 'Luật chuẩn: Bắt buộc phải ăn quân đối phương!'
            );
          }
          return;
        }
      }

      // Clicking empty unrelated square clears selection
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
      const size = this.game.size;
      const s = this.cssSize;
      const m = this.margin;
      const sq = this.sqSize;
      const src = this.replayFrame || this.game;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, s, s);

      ctx.translate(this.panX, this.panY);
      ctx.scale(this.zoom, this.zoom);

      // 1. Warm Mahogany/Walnut Outer Frame
      const frameGrad = ctx.createLinearGradient(0, 0, s, s);
      frameGrad.addColorStop(0, '#5A3E2A');
      frameGrad.addColorStop(0.5, '#4A3220');
      frameGrad.addColorStop(1, '#3B2618');
      ctx.fillStyle = frameGrad;
      ctx.fillRect(0, 0, s, s);

      // Subtle inner brass/wood hairline around playing field
      ctx.strokeStyle = 'rgba(240, 214, 170, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(m - 1, m - 1, sq * size + 2, sq * size + 2);

      // 2. Board Squares (Maple light + Walnut dark)
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const x = m + c * sq;
          const y = m + r * sq;
          const dark = isDarkSquare(r, c);
          ctx.fillStyle = dark ? '#78563A' : '#EDE0C8';
          ctx.fillRect(x, y, sq + 0.4, sq + 0.4);

          // Subtle natural wood sheen on dark squares
          if (dark) {
            ctx.fillStyle = ((r + c) % 4 === 1) ? 'rgba(255, 240, 210, 0.03)' : 'rgba(20, 10, 0, 0.04)';
            ctx.fillRect(x, y, sq, sq);
          }
        }
      }

      // 3. Last Move Highlight
      if (src.lastMove) {
        const lm = src.lastMove;
        this._highlightSquare(ctx, lm.fromR, lm.fromC, 'rgba(235, 198, 92, 0.34)');
        this._highlightSquare(ctx, lm.toR, lm.toC, 'rgba(235, 198, 92, 0.44)');
      }

      // 4. Selected Piece Square Highlight
      if (!this.replayFrame && this.partialPosIdx !== null) {
        const sr = Math.floor(this.partialPosIdx / size);
        const sc = this.partialPosIdx % size;
        this._highlightSquare(ctx, sr, sc, 'rgba(38, 128, 92, 0.42)');
      }

      // 5. Coordinates along frame
      if (this.showCoords) {
        this._drawCoordinates(ctx, size);
      }

      // 6. Mandatory capture piece indicators (when playing & nothing mid-jump)
      const mandatorySources = new Set();
      if (!this.replayFrame && this.game.phase === 'playing' && this.game.hasMandatoryCapture() && this.stepDepth === 0) {
        if (!this.callbacks.canPlay || this.callbacks.canPlay()) {
          const moves = this.game.getLegalMoves();
          for (let i = 0; i < moves.length; i++) {
            mandatorySources.add(moves[i].fromIdx);
          }
        }
      }

      // 7. Build display board (reflects partial mid-multi-jump smoothly)
      const displayBoard = src.board.slice();
      if (!this.replayFrame && this.stepDepth > 0 && this.selectedIdx !== null && this.partialPosIdx !== null) {
        const movingPiece = displayBoard[this.selectedIdx];
        displayBoard[this.selectedIdx] = EMPTY;
        displayBoard[this.partialPosIdx] = movingPiece;
      }

      // 8. Draw Pieces
      const radius = sq * 0.395;
      for (let idx = 0; idx < displayBoard.length; idx++) {
        const piece = displayBoard[idx];
        if (piece === EMPTY) continue;
        const r = Math.floor(idx / size);
        const c = idx % size;
        const pt = this._squareCenter(r, c, size);
        const cx = pt.x;
        const cy = pt.y;
        const isPendingCaptured = !this.replayFrame && this.partialCaptured.has(idx);

        ctx.save();
        if (isPendingCaptured) ctx.globalAlpha = 0.35;
        this._drawPiece(ctx, cx, cy, radius, piece);
        ctx.restore();

        // Mandatory capture pulse ring
        if (mandatorySources.has(idx) && idx !== this.selectedIdx) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 1.12, 0, Math.PI * 2);
          ctx.strokeStyle = '#E06045';
          ctx.lineWidth = Math.max(2, sq * 0.045);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 9. Legal Destination Dots & Multi-Jump Previews
      if (!this.replayFrame && this.selectedIdx !== null && this.activeCandidates.length > 0) {
        const nextTargets = new Map();
        const finalTargets = new Set();

        for (let i = 0; i < this.activeCandidates.length; i++) {
          const mv = this.activeCandidates[i];
          const nextStep = mv.steps[this.stepDepth];
          if (nextStep) {
            const prevCap = nextTargets.get(nextStep.idx) === true;
            nextTargets.set(nextStep.idx, prevCap || mv.isCapture);
          }
          if (mv.steps.length > this.stepDepth + 1) {
            finalTargets.add(mv.toIdx);
          }
        }

        // Faint dotted lines for multi-jump paths
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 244, 214, 0.55)';
        ctx.lineWidth = Math.max(1.4, sq * 0.035);
        ctx.setLineDash([4, 4]);
        for (let i = 0; i < this.activeCandidates.length; i++) {
          const mv = this.activeCandidates[i];
          if (mv.steps.length <= this.stepDepth + 1) continue;
          const startIdx = this.partialPosIdx !== null ? this.partialPosIdx : mv.fromIdx;
          const startPt = this._squareCenter(Math.floor(startIdx / size), startIdx % size, size);
          ctx.beginPath();
          ctx.moveTo(startPt.x, startPt.y);
          for (let sIdx = this.stepDepth; sIdx < mv.steps.length; sIdx++) {
            const st = mv.steps[sIdx];
            const stPt = this._squareCenter(st.r, st.c, size);
            ctx.lineTo(stPt.x, stPt.y);
          }
          ctx.stroke();
        }
        ctx.restore();

        // Next hop target markers
        nextTargets.forEach((isCaptureMove, tIdx) => {
          const tr = Math.floor(tIdx / size);
          const tc = tIdx % size;
          const pt = this._squareCenter(tr, tc, size);
          const cx = pt.x;
          const cy = pt.y;

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, sq * 0.19, 0, Math.PI * 2);
          ctx.fillStyle = isCaptureMove ? 'rgba(218, 74, 52, 0.88)' : 'rgba(40, 128, 86, 0.88)';
          ctx.fill();
          ctx.strokeStyle = '#FAF7F2';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        });

        // Subtle ring on final destination if multi-jump has further hops
        finalTargets.forEach((fIdx) => {
          if (nextTargets.has(fIdx)) return;
          const fr = Math.floor(fIdx / size);
          const fc = fIdx % size;
          const pt = this._squareCenter(fr, fc, size);
          const cx = pt.x;
          const cy = pt.y;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, sq * 0.14, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 240, 200, 0.85)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        });
      }

      ctx.restore();
    }

    _highlightSquare(ctx, r, c, fill) {
      const size = this.game ? this.game.size : 10;
      const vp = this._visualPos(r, c, size);
      const x = this.margin + vp.vc * this.sqSize;
      const y = this.margin + vp.vr * this.sqSize;
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, this.sqSize, this.sqSize);
    }

    _drawCoordinates(ctx, size) {
      const m = this.margin;
      const sq = this.sqSize;
      const fontSize = Math.max(8.5, Math.min(11.5, m * 0.52));

      ctx.fillStyle = 'rgba(242, 228, 202, 0.78)';
      ctx.font = '600 ' + fontSize.toFixed(1) + 'px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < size; i++) {
        const cx = m + (i + 0.5) * sq;
        const cy = m + (i + 0.5) * sq;
        const colIdx = this.flipped ? (size - 1 - i) : i;
        const rankNum = this.flipped ? (i + 1) : (size - i);
        ctx.fillText(COL_LETTERS[colIdx], cx, m * 0.52);
        ctx.fillText(COL_LETTERS[colIdx], cx, this.cssSize - m * 0.52);
        ctx.fillText(String(rankNum), m * 0.52, cy);
        ctx.fillText(String(rankNum), this.cssSize - m * 0.52, cy);
      }

      // Subtle FMJD dark square numbers in top-left corner of dark squares when zoomed or on desktop
      if (sq * this.zoom >= 44) {
        const numSize = Math.max(7.5, Math.min(10, sq * 0.18));
        ctx.fillStyle = 'rgba(245, 232, 208, 0.34)';
        ctx.font = '500 ' + numSize.toFixed(1) + 'px "JetBrains Mono", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (!isDarkSquare(r, c)) continue;
            const vp = this._visualPos(r, c, size);
            const num = squareNumber(size, r, c);
            ctx.fillText(String(num), m + vp.vc * sq + 3, m + vp.vr * sq + 2.5);
          }
        }
      }
    }

    _drawPiece(ctx, x, y, r, piece) {
      const isDark = (piece === DARK_MAN || piece === DARK_KING);
      const king = isKing(piece);

      // Soft physical drop shadow
      ctx.save();
      ctx.beginPath();
      ctx.arc(x + r * 0.08, y + r * 0.14, r * 1.0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(18, 10, 4, 0.42)';
      ctx.fill();
      ctx.restore();

      // Base turned disc
      const grad = ctx.createRadialGradient(
        x - r * 0.28, y - r * 0.3, r * 0.08,
        x, y, r * 1.06
      );
      if (isDark) {
        grad.addColorStop(0, '#4E443C');
        grad.addColorStop(0.32, '#27221E');
        grad.addColorStop(0.8, '#151210');
        grad.addColorStop(1, '#0A0908');
      } else {
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.55, '#F4ECDD');
        grad.addColorStop(0.86, '#DECFA8');
        grad.addColorStop(1, '#C2AF8B');
      }

      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = isDark ? 'rgba(255, 240, 215, 0.16)' : 'rgba(110, 88, 58, 0.45)';
      ctx.lineWidth = Math.max(0.9, r * 0.05);
      ctx.stroke();

      // Authentic turned wooden concentric rings
      ctx.beginPath();
      ctx.arc(x, y, r * 0.76, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? 'rgba(255, 240, 215, 0.13)' : 'rgba(128, 104, 72, 0.25)';
      ctx.lineWidth = Math.max(0.8, r * 0.045);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, r * 0.56, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? 'rgba(0, 0, 0, 0.42)' : 'rgba(128, 104, 72, 0.2)';
      ctx.lineWidth = Math.max(0.8, r * 0.04);
      ctx.stroke();

      // Promoted King Crown Emblem (crisp brass/gold)
      if (king) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r * 0.52, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? 'rgba(206, 160, 74, 0.2)' : 'rgba(180, 128, 38, 0.16)';
        ctx.fill();

        const cw = r * 0.62;
        const ch = r * 0.42;
        const baseY = y + ch * 0.42;
        const topY = y - ch * 0.56;

        ctx.beginPath();
        ctx.moveTo(x - cw * 0.5, baseY);
        ctx.lineTo(x - cw * 0.56, topY + ch * 0.15);
        ctx.lineTo(x - cw * 0.2, y + ch * 0.02);
        ctx.lineTo(x, topY);
        ctx.lineTo(x + cw * 0.2, y + ch * 0.02);
        ctx.lineTo(x + cw * 0.56, topY + ch * 0.15);
        ctx.lineTo(x + cw * 0.5, baseY);
        ctx.closePath();

        ctx.fillStyle = isDark ? '#E4B85A' : '#A86F16';
        ctx.fill();
        ctx.strokeStyle = isDark ? '#FFF2C6' : '#6A4409';
        ctx.lineWidth = Math.max(0.8, r * 0.045);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  global.CheckersBoard = CheckersBoardRenderer;
})(window);
