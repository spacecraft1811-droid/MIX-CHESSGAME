/**
 * ChessBoard — High-DPI Canvas 2D FIDE Chess (Cờ Vua) board & custom Staunton vector piece renderer.
 * Features:
 *   - Classic walnut & maple tournament squares with mahogany coordinate frame
 *   - Handcrafted vector Staunton chess pieces (crisp at 100%-260% zoom on all OS/devices)
 *   - Interactive in-canvas Pawn Promotion Picker (Queen, Rook, Bishop, Knight)
 *   - Castling, En Passant, Check glow, 180° board flipping, zoom/pan & replay support.
 */
(function (global) {
  'use strict';

  const {
    SIZE, EMPTY, BLACK, WHITE,
    KING, QUEEN, ROOK, BISHOP, KNIGHT, PAWN,
    makePiece, sideOf, typeOf, findKingIdx
  } = global.ChessEngine;

  const FILE_LETTERS = 'abcdefgh';
  const PROMO_CHOICES = [
    { type: QUEEN, label: 'Hậu' },
    { type: ROOK, label: 'Xe' },
    { type: BISHOP, label: 'Tượng' },
    { type: KNIGHT, label: 'Mã' }
  ];

  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 2.6;
  const ZOOM_STEP = 0.25;
  const DRAG_THRESHOLD_PX = 8;

  class ChessBoardRenderer {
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
      this.pendingPromotion = null; // { fromIdx, toIdx, side }

      // Zoom & Pan
      this.zoom = 1.0;
      this.panX = 0;
      this.panY = 0;

      // Pointer & Touch Gesture State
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
      this.cellSize = 64;
      this.originX = 44;
      this.originY = 44;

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
      this.pendingPromotion = null;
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
      if (!silent) this._notifyZoom();
      this.render();
    }

    zoomIn() {
      this.setZoom(this.zoom + ZOOM_STEP);
    }

    zoomOut() {
      this.setZoom(this.zoom - ZOOM_STEP);
    }

    resetZoom(silent) {
      this.zoom = 1.0;
      this.panX = 0;
      this.panY = 0;
      this.canvas.classList.remove('is-zoomed', 'is-panning');
      if (!silent) this._notifyZoom();
      this.render();
    }

    resize() {
      if (!this.frameEl) return;
      const parent = this.frameEl.parentElement;
      if (!parent) return;

      const rect = parent.getBoundingClientRect();
      const avail = Math.floor(Math.min(rect.width, rect.height));
      if (avail <= 40) return;

      const size = Math.min(avail, 760);
      this.frameEl.style.width = size + 'px';
      this.frameEl.style.height = size + 'px';

      this.cssSize = size;
      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.canvas.width = Math.round(size * this.dpr);
      this.canvas.height = Math.round(size * this.dpr);

      this._computeGeometry();
      this._clampPan();
      this.render();
    }

    _computeGeometry() {
      const pad = this.showCoords
        ? Math.max(22, Math.round(this.cssSize * 0.052))
        : Math.max(12, Math.round(this.cssSize * 0.026));
      const inner = this.cssSize - pad * 2;
      this.cellSize = inner / SIZE;
      this.originX = pad;
      this.originY = pad;
    }

    _screenToBoard(sx, sy) {
      return {
        x: (sx - this.panX) / this.zoom,
        y: (sy - this.panY) / this.zoom
      };
    }

    _boardToRC(bx, by) {
      const vc = Math.floor((bx - this.originX) / this.cellSize);
      const vr = Math.floor((by - this.originY) / this.cellSize);
      if (vr < 0 || vr >= SIZE || vc < 0 || vc >= SIZE) return null;
      const r = this.flipped ? (SIZE - 1 - vr) : vr;
      const c = this.flipped ? (SIZE - 1 - vc) : vc;
      return { r: r, c: c, idx: r * SIZE + c };
    }

    _rcToVisualTopLeft(r, c) {
      const vr = this.flipped ? (SIZE - 1 - r) : r;
      const vc = this.flipped ? (SIZE - 1 - c) : c;
      return {
        x: this.originX + vc * this.cellSize,
        y: this.originY + vr * this.cellSize
      };
    }

    _getPromotionPickerRects() {
      if (!this.pendingPromotion) return null;
      const cell = this.cellSize;
      const cardPad = Math.max(6, cell * 0.12);
      const itemSize = Math.max(44, Math.min(72, cell * 1.02));
      const gap = Math.max(5, cell * 0.09);
      const totalW = cardPad * 2 + itemSize * 4 + gap * 3;
      const totalH = cardPad * 2 + itemSize + 20;

      const toR = Math.floor(this.pendingPromotion.toIdx / SIZE);
      const toC = this.pendingPromotion.toIdx % SIZE;
      const anchor = this._rcToVisualTopLeft(toR, toC);

      let boxX = anchor.x + cell / 2 - totalW / 2;
      boxX = Math.max(10, Math.min(this.cssSize - totalW - 10, boxX));

      let boxY = anchor.y < this.cssSize / 2 ? (anchor.y + cell + 8) : (anchor.y - totalH - 8);
      boxY = Math.max(10, Math.min(this.cssSize - totalH - 10, boxY));

      const items = [];
      for (let i = 0; i < PROMO_CHOICES.length; i++) {
        items.push({
          type: PROMO_CHOICES[i].type,
          label: PROMO_CHOICES[i].label,
          x: boxX + cardPad + i * (itemSize + gap),
          y: boxY + cardPad + 16,
          w: itemSize,
          h: itemSize
        });
      }

      return { boxX: boxX, boxY: boxY, boxW: totalW, boxH: totalH, items: items };
    }

    // =========================================================================
    // Input & Gesture Handling
    // =========================================================================

    _canInteract() {
      if (!this.game || this.replayFrame || this.game.phase !== 'playing') return false;
      if (this.callbacks.canPlay && !this.callbacks.canPlay()) return false;
      return true;
    }

    _bindEvents() {
      const c = this.canvas;

      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        const rect = c.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP;
        this.setZoom(this.zoom + delta, sx, sy);
      }, { passive: false });

      c.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        c.setPointerCapture(e.pointerId);
        const rect = c.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        this.activePointers.set(e.pointerId, { x: sx, y: sy });

        if (this.activePointers.size === 2) {
          const pts = Array.from(this.activePointers.values());
          this.gestureMode = 'pinch';
          this.didMoveBeyondThreshold = true;
          this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
          this.pinchStartZoom = this.zoom;
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;
          this.pinchBoardAnchorX = (midX - this.panX) / this.zoom;
          this.pinchBoardAnchorY = (midY - this.panY) / this.zoom;
          return;
        }

        if (this.activePointers.size === 1) {
          this.gestureMode = 'single';
          this.downPointerId = e.pointerId;
          this.downX = sx;
          this.downY = sy;
          this.panStartX = this.panX;
          this.panStartY = this.panY;
          this.didMoveBeyondThreshold = false;
        }
      });

      c.addEventListener('pointermove', (e) => {
        const rect = c.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;

        if (this.activePointers.has(e.pointerId)) {
          this.activePointers.set(e.pointerId, { x: sx, y: sy });
        }

        if (this.gestureMode === 'pinch' && this.activePointers.size >= 2) {
          const pts = Array.from(this.activePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
          const rawZoom = this.pinchStartZoom * (dist / this.pinchStartDist);
          const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, rawZoom));
          const midX = (pts[0].x + pts[1].x) / 2;
          const midY = (pts[0].y + pts[1].y) / 2;

          this.zoom = Math.round(nextZoom * 100) / 100;
          this.panX = midX - this.pinchBoardAnchorX * this.zoom;
          this.panY = midY - this.pinchBoardAnchorY * this.zoom;
          this._clampPan();
          this._notifyZoom();
          this.render();
          return;
        }

        if (this.gestureMode === 'single' && e.pointerId === this.downPointerId) {
          const dx = sx - this.downX;
          const dy = sy - this.downY;
          if (!this.didMoveBeyondThreshold && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
            this.didMoveBeyondThreshold = true;
            if (this.zoom > 1.01) c.classList.add('is-panning');
          }
          if (this.didMoveBeyondThreshold && this.zoom > 1.01) {
            this.panX = this.panStartX + dx;
            this.panY = this.panStartY + dy;
            this._clampPan();
            this.render();
          }
        }
      });

      const finishPointer = (e, cancelled) => {
        this.activePointers.delete(e.pointerId);
        c.classList.remove('is-panning');

        if (!cancelled && this.gestureMode === 'single' && e.pointerId === this.downPointerId && !this.didMoveBeyondThreshold) {
          const rect = c.getBoundingClientRect();
          const sx = e.clientX - rect.left;
          const sy = e.clientY - rect.top;
          const bPt = this._screenToBoard(sx, sy);
          this._handleTap(bPt.x, bPt.y);
        }

        if (this.activePointers.size === 0) {
          this.gestureMode = 'none';
          this.downPointerId = null;
        }
      };

      c.addEventListener('pointerup', (e) => finishPointer(e, false));
      c.addEventListener('pointercancel', (e) => finishPointer(e, true));
    }

    _handleTap(bx, by) {
      if (!this._canInteract()) return;

      // 1. If Promotion Picker is open, check hit on promotion buttons first
      if (this.pendingPromotion) {
        const picker = this._getPromotionPickerRects();
        if (picker) {
          for (let i = 0; i < picker.items.length; i++) {
            const it = picker.items[i];
            if (bx >= it.x && bx <= it.x + it.w && by >= it.y && by <= it.y + it.h) {
              const fromIdx = this.pendingPromotion.fromIdx;
              const toIdx = this.pendingPromotion.toIdx;
              const promoType = it.type;
              this.clearSelection();
              this.render();
              if (this.callbacks.onPlayMove) {
                this.callbacks.onPlayMove(fromIdx, toIdx, promoType);
              }
              return;
            }
          }
        }
        // Tapped outside picker -> cancel pending promotion
        this.pendingPromotion = null;
        this.render();
        return;
      }

      const sq = this._boardToRC(bx, by);
      if (!sq) {
        this.clearSelection();
        this.render();
        return;
      }

      const turn = this.game.turn;
      const piece = this.game.board[sq.idx];

      // 2. If a piece is already selected, check if tapped square is a legal destination
      if (this.selectedIdx !== null) {
        if (sq.idx === this.selectedIdx) {
          this.clearSelection();
          this.render();
          return;
        }

        const matching = this.selectedMoves.filter(function (m) {
          return m.toIdx === sq.idx;
        });

        // Convenience: tapping own Rook during castling also castles!
        if (matching.length === 0 && piece !== EMPTY && sideOf(piece) === turn && typeOf(piece) === ROOK) {
          const castleMove = this.selectedMoves.find(function (m) {
            if (!m.castle) return false;
            if ((m.castle === 'WK' && sq.idx === 63) || (m.castle === 'WQ' && sq.idx === 56)) return true;
            if ((m.castle === 'BK' && sq.idx === 7) || (m.castle === 'BQ' && sq.idx === 0)) return true;
            return false;
          });
          if (castleMove) {
            const fromIdx = this.selectedIdx;
            const toIdx = castleMove.toIdx;
            this.clearSelection();
            this.render();
            if (this.callbacks.onPlayMove) this.callbacks.onPlayMove(fromIdx, toIdx, 0);
            return;
          }
        }

        if (matching.length > 0) {
          // If pawn promotion (4 choices), open interactive Promotion Picker!
          if (matching.length > 1 && matching[0].promotion) {
            this.pendingPromotion = {
              fromIdx: this.selectedIdx,
              toIdx: sq.idx,
              side: turn
            };
            this.render();
            return;
          }

          const fromIdx = this.selectedIdx;
          const promo = matching[0].promotion || 0;
          this.clearSelection();
          this.render();
          if (this.callbacks.onPlayMove) {
            this.callbacks.onPlayMove(fromIdx, sq.idx, promo);
          }
          return;
        }

        // Switch selection to another own piece
        if (piece !== EMPTY && sideOf(piece) === turn) {
          this._selectPiece(sq.idx);
          return;
        }

        // Illegal move tap -> give helpful feedback if in check
        if (this.game.inCheck && this.callbacks.onHint) {
          this.callbacks.onHint('Vua đang bị chiếu — hãy chọn nước giải chiếu hợp lệ!');
        }
        this.clearSelection();
        this.render();
        return;
      }

      // 3. No piece selected yet -> select own piece
      if (piece !== EMPTY && sideOf(piece) === turn) {
        this._selectPiece(sq.idx);
      }
    }

    _selectPiece(idx) {
      const moves = this.game.getMovesFrom(idx);
      this.selectedIdx = idx;
      this.selectedMoves = moves;
      this.pendingPromotion = null;
      if (moves.length === 0 && this.callbacks.onHint) {
        this.callbacks.onHint(
          this.game.inCheck
            ? 'Quân này không có nước giải chiếu hợp lệ.'
            : 'Quân này hiện chưa có nước đi hợp lệ.'
        );
      }
      this.render();
    }

    // =========================================================================
    // Rendering
    // =========================================================================

    render() {
      const ctx = this.ctx;
      if (!ctx || !this.game) return;

      const src = this.replayFrame || this.game;
      const board = src.board;
      const lastMove = src.lastMove;
      const inCheck = Boolean(src.inCheck);
      const turn = src.turn;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);
      ctx.clearRect(0, 0, this.cssSize, this.cssSize);

      ctx.translate(this.panX, this.panY);
      ctx.scale(this.zoom, this.zoom);

      // 1. Mahogany outer frame
      const frameGrad = ctx.createLinearGradient(0, 0, this.cssSize, this.cssSize);
      frameGrad.addColorStop(0, '#4E3423');
      frameGrad.addColorStop(0.5, '#3D2719');
      frameGrad.addColorStop(1, '#2D1C11');
      ctx.fillStyle = frameGrad;
      ctx.fillRect(0, 0, this.cssSize, this.cssSize);

      const ox = this.originX;
      const oy = this.originY;
      const cell = this.cellSize;
      const boardPx = cell * SIZE;

      // Subtle gold inner trim around 8x8 playing field
      ctx.strokeStyle = 'rgba(232, 198, 142, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox - 1.5, oy - 1.5, boardPx + 3, boardPx + 3);

      // 2. Squares (Light Maple #F0D9B5 & Rich Walnut #B58863)
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const pos = this._rcToVisualTopLeft(r, c);
          const isLight = (r + c) % 2 === 0;
          ctx.fillStyle = isLight ? '#F0D9B5' : '#B58863';
          ctx.fillRect(pos.x, pos.y, cell, cell);
        }
      }

      // 3. Last-move highlight
      if (lastMove) {
        const fromPos = this._rcToVisualTopLeft(lastMove.fromR, lastMove.fromC);
        const toPos = this._rcToVisualTopLeft(lastMove.toR, lastMove.toC);
        ctx.fillStyle = 'rgba(205, 210, 106, 0.56)';
        ctx.fillRect(fromPos.x, fromPos.y, cell, cell);
        ctx.fillStyle = 'rgba(186, 202, 68, 0.66)';
        ctx.fillRect(toPos.x, toPos.y, cell, cell);
      }

      // 4. Selected piece highlight
      if (this.selectedIdx !== null && !this.replayFrame) {
        const sr = Math.floor(this.selectedIdx / SIZE);
        const sc = this.selectedIdx % SIZE;
        const spos = this._rcToVisualTopLeft(sr, sc);
        ctx.fillStyle = 'rgba(46, 154, 118, 0.48)';
        ctx.fillRect(spos.x, spos.y, cell, cell);
        ctx.strokeStyle = 'rgba(245, 255, 250, 0.75)';
        ctx.lineWidth = 2;
        ctx.strokeRect(spos.x + 1, spos.y + 1, cell - 2, cell - 2);
      }

      // 5. Check alert glow under King
      if (inCheck) {
        const kIdx = findKingIdx(board, turn);
        if (kIdx !== -1) {
          const kr = Math.floor(kIdx / SIZE);
          const kc = kIdx % SIZE;
          const kpos = this._rcToVisualTopLeft(kr, kc);
          const cx = kpos.x + cell / 2;
          const cy = kpos.y + cell / 2;
          const rg = ctx.createRadialGradient(cx, cy, cell * 0.08, cx, cy, cell * 0.56);
          rg.addColorStop(0, 'rgba(235, 45, 45, 0.92)');
          rg.addColorStop(0.6, 'rgba(210, 32, 32, 0.52)');
          rg.addColorStop(1, 'rgba(190, 20, 20, 0)');
          ctx.fillStyle = rg;
          ctx.fillRect(kpos.x, kpos.y, cell, cell);
        }
      }

      // 6. Coordinates (a-h & 1-8)
      if (this.showCoords) {
        const fontSize = Math.max(10, Math.round(cell * 0.21));
        ctx.font = '600 ' + fontSize + 'px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(242, 224, 194, 0.85)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const padHalfX = ox / 2;
        const padHalfY = oy / 2;

        for (let vc = 0; vc < SIZE; vc++) {
          const fileIdx = this.flipped ? (SIZE - 1 - vc) : vc;
          const ch = FILE_LETTERS[fileIdx];
          const x = ox + vc * cell + cell / 2;
          ctx.fillText(ch, x, this.cssSize - padHalfY);
          ctx.fillText(ch, x, padHalfY);
        }

        for (let vr = 0; vr < SIZE; vr++) {
          const r = this.flipped ? (SIZE - 1 - vr) : vr;
          const rankLabel = String(SIZE - r);
          const y = oy + vr * cell + cell / 2;
          ctx.fillText(rankLabel, padHalfX, y);
          ctx.fillText(rankLabel, this.cssSize - padHalfX, y);
        }
      }

      // 7. Pieces
      for (let idx = 0; idx < SIZE * SIZE; idx++) {
        const p = board[idx];
        if (p === EMPTY) continue;
        const r = Math.floor(idx / SIZE);
        const c = idx % SIZE;
        const pos = this._rcToVisualTopLeft(r, c);
        this._drawStauntonPiece(ctx, pos.x + cell / 2, pos.y + cell / 2, cell, sideOf(p), typeOf(p));
      }

      // 8. Legal move markers (deduplicated by target square for promotions)
      if (this.selectedMoves.length > 0 && !this.replayFrame) {
        const drawnTargets = new Set();
        for (let i = 0; i < this.selectedMoves.length; i++) {
          const m = this.selectedMoves[i];
          if (drawnTargets.has(m.toIdx)) continue;
          drawnTargets.add(m.toIdx);

          const pos = this._rcToVisualTopLeft(m.toR, m.toC);
          const cx = pos.x + cell / 2;
          const cy = pos.y + cell / 2;
          const isCap = m.captured !== EMPTY || m.isEnPassant;

          if (isCap) {
            ctx.save();
            ctx.strokeStyle = 'rgba(32, 138, 102, 0.85)';
            ctx.lineWidth = Math.max(3, cell * 0.085);
            ctx.beginPath();
            ctx.arc(cx, cy, cell * 0.41, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else if (m.castle) {
            ctx.save();
            ctx.fillStyle = 'rgba(32, 138, 102, 0.42)';
            ctx.beginPath();
            ctx.arc(cx, cy, cell * 0.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(32, 138, 102, 0.85)';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.fillStyle = 'rgba(24, 96, 72, 0.36)';
            ctx.beginPath();
            ctx.arc(cx, cy, cell * 0.16, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 9. Pawn Promotion Picker Popup
      if (this.pendingPromotion && !this.replayFrame) {
        this._drawPromotionPicker(ctx);
      }

      ctx.restore();
    }

    _drawPromotionPicker(ctx) {
      const picker = this._getPromotionPickerRects();
      if (!picker) return;

      ctx.save();
      // Dim board slightly
      ctx.fillStyle = 'rgba(12, 10, 8, 0.42)';
      ctx.fillRect(0, 0, this.cssSize, this.cssSize);

      // Card container
      ctx.fillStyle = 'rgba(26, 23, 20, 0.96)';
      ctx.beginPath();
      ctx.roundRect(picker.boxX, picker.boxY, picker.boxW, picker.boxH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 194, 126, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Title
      ctx.fillStyle = '#F5E4C3';
      ctx.font = '700 11.5px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CHỌN QUÂN PHONG CẤP', picker.boxX + picker.boxW / 2, picker.boxY + 13);

      // 4 piece buttons
      for (let i = 0; i < picker.items.length; i++) {
        const it = picker.items[i];
        ctx.fillStyle = 'rgba(240, 217, 181, 0.16)';
        ctx.beginPath();
        ctx.roundRect(it.x, it.y, it.w, it.h, 9);
        ctx.fill();
        ctx.strokeStyle = 'rgba(240, 217, 181, 0.32)';
        ctx.lineWidth = 1;
        ctx.stroke();

        this._drawStauntonPiece(
          ctx,
          it.x + it.w / 2,
          it.y + it.h * 0.44,
          it.w * 0.82,
          this.pendingPromotion.side,
          it.type
        );

        ctx.fillStyle = '#F8ECD4';
        ctx.font = '600 10.5px "Be Vietnam Pro", system-ui, sans-serif';
        ctx.fillText(it.label, it.x + it.w / 2, it.y + it.h - 7);
      }

      ctx.restore();
    }

    /**
     * Handcrafted Staunton vector chess silhouettes normalized to a [-50..50, -50..50] unit box.
     */
    _drawStauntonPiece(ctx, cx, cy, cellSize, side, pieceType) {
      const scale = (cellSize * 0.82) / 100;
      const isWhite = side === WHITE;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      // Drop shadow on square
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 41, 33, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ivory gradient for White; Obsidian charcoal gradient for Black
      const fillGrad = ctx.createLinearGradient(-28, -42, 28, 42);
      if (isWhite) {
        fillGrad.addColorStop(0, '#FFFDF8');
        fillGrad.addColorStop(0.55, '#F5EBCD');
        fillGrad.addColorStop(1, '#D8C59B');
      } else {
        fillGrad.addColorStop(0, '#4A4E57');
        fillGrad.addColorStop(0.45, '#262930');
        fillGrad.addColorStop(1, '#121418');
      }

      const strokeCol = isWhite ? '#231C14' : '#0B0C0E';
      const detailCol = isWhite ? 'rgba(42, 32, 22, 0.58)' : 'rgba(235, 240, 250, 0.62)';

      ctx.fillStyle = fillGrad;
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (pieceType === PAWN) {
        // Base + bell body
        ctx.beginPath();
        ctx.moveTo(-26, 39);
        ctx.quadraticCurveTo(-26, 31, -18, 29);
        ctx.quadraticCurveTo(-10, 14, -9, 1);
        ctx.lineTo(9, 1);
        ctx.quadraticCurveTo(10, 14, 18, 29);
        ctx.quadraticCurveTo(26, 31, 26, 39);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Collar
        ctx.beginPath();
        ctx.roundRect(-13, -5, 26, 6.5, 3);
        ctx.fill();
        ctx.stroke();

        // Spherical head
        ctx.beginPath();
        ctx.arc(0, -18, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (pieceType === ROOK) {
        // Pedestal + column + battlements
        ctx.beginPath();
        ctx.moveTo(-30, 39);
        ctx.lineTo(-27, 30);
        ctx.lineTo(-19, 26);
        ctx.lineTo(-16, -12);
        ctx.lineTo(-23, -17);
        ctx.lineTo(-23, -34);
        ctx.lineTo(-13, -34);
        ctx.lineTo(-13, -25);
        ctx.lineTo(-5, -25);
        ctx.lineTo(-5, -34);
        ctx.lineTo(5, -34);
        ctx.lineTo(5, -25);
        ctx.lineTo(13, -25);
        ctx.lineTo(13, -34);
        ctx.lineTo(23, -34);
        ctx.lineTo(23, -17);
        ctx.lineTo(16, -12);
        ctx.lineTo(19, 26);
        ctx.lineTo(27, 30);
        ctx.lineTo(30, 39);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Architectural trim lines
        ctx.strokeStyle = detailCol;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-16, -12);
        ctx.lineTo(16, -12);
        ctx.moveTo(-19, 26);
        ctx.lineTo(19, 26);
        ctx.stroke();
      } else if (pieceType === KNIGHT) {
        // Base
        ctx.beginPath();
        ctx.roundRect(-29, 30, 58, 9, 4);
        ctx.fill();
        ctx.stroke();

        // Sculpted Staunton horse head & mane
        ctx.beginPath();
        ctx.moveTo(-22, 30);
        ctx.quadraticCurveTo(-24, 10, -14, -4);
        ctx.quadraticCurveTo(-24, -8, -28, -4);
        ctx.quadraticCurveTo(-33, -1, -33, -9);
        ctx.quadraticCurveTo(-32, -18, -17, -25);
        ctx.lineTo(-14, -37); // Ear
        ctx.lineTo(-5, -30);
        ctx.quadraticCurveTo(14, -32, 22, -16);
        ctx.quadraticCurveTo(28, -2, 21, 30);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Eye & nostril & mane ridge
        ctx.fillStyle = isWhite ? '#231C14' : '#EAEFF8';
        ctx.beginPath();
        ctx.arc(-13, -18, 2.7, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = detailCol;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -23);
        ctx.quadraticCurveTo(14, -13, 13, 18);
        ctx.stroke();
      } else if (pieceType === BISHOP) {
        // Base
        ctx.beginPath();
        ctx.roundRect(-29, 31, 58, 8.5, 4);
        ctx.fill();
        ctx.stroke();

        // Lower stem
        ctx.beginPath();
        ctx.moveTo(-21, 31);
        ctx.quadraticCurveTo(-13, 18, -12, 6);
        ctx.lineTo(12, 6);
        ctx.quadraticCurveTo(13, 18, 21, 31);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Mitre dome
        ctx.beginPath();
        ctx.moveTo(-12, 4);
        ctx.bezierCurveTo(-23, -8, -18, -26, 0, -34);
        ctx.bezierCurveTo(18, -26, 23, -8, 12, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Top finial ball
        ctx.beginPath();
        ctx.arc(0, -39, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Bishop diagonal mitre slit / cross
        ctx.strokeStyle = detailCol;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-5, -15);
        ctx.lineTo(6, -24);
        ctx.moveTo(-3, -22);
        ctx.lineTo(4, -15);
        ctx.stroke();
      } else if (pieceType === QUEEN) {
        // Base
        ctx.beginPath();
        ctx.roundRect(-31, 31, 62, 8.5, 4);
        ctx.fill();
        ctx.stroke();

        // 5-point royal coronet
        ctx.beginPath();
        ctx.moveTo(-22, 31);
        ctx.lineTo(-29, -20);
        ctx.lineTo(-15, -4);
        ctx.lineTo(-14, -27);
        ctx.lineTo(-4, -7);
        ctx.lineTo(0, -31);
        ctx.lineTo(4, -7);
        ctx.lineTo(14, -27);
        ctx.lineTo(15, -4);
        ctx.lineTo(29, -20);
        ctx.lineTo(22, 31);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 5 pearls on crown tips
        const tips = [[-29, -23], [-14, -30], [0, -34], [14, -30], [29, -23]];
        for (let i = 0; i < tips.length; i++) {
          ctx.beginPath();
          ctx.arc(tips[i][0], tips[i][1], 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Crown band
        ctx.strokeStyle = detailCol;
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(-20, 21);
        ctx.quadraticCurveTo(0, 17, 20, 21);
        ctx.stroke();
      } else if (pieceType === KING) {
        // Cross on top
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.moveTo(0, -45);
        ctx.lineTo(0, -27);
        ctx.moveTo(-8, -38);
        ctx.lineTo(8, -38);
        ctx.stroke();

        ctx.strokeStyle = isWhite ? '#FFFDF6' : '#646A78';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, -44);
        ctx.lineTo(0, -28);
        ctx.moveTo(-7, -38);
        ctx.lineTo(7, -38);
        ctx.stroke();

        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 3.2;

        // Base
        ctx.beginPath();
        ctx.roundRect(-31, 31, 62, 8.5, 4);
        ctx.fill();
        ctx.stroke();

        // Royal arched crown body
        ctx.beginPath();
        ctx.moveTo(-22, 31);
        ctx.quadraticCurveTo(-27, 4, -28, -13);
        ctx.bezierCurveTo(-28, -27, -8, -28, 0, -17);
        ctx.bezierCurveTo(8, -28, 28, -27, 28, -13);
        ctx.quadraticCurveTo(27, 4, 22, 31);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Center seam & crown band
        ctx.strokeStyle = detailCol;
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(0, 21);
        ctx.moveTo(-21, 22);
        ctx.quadraticCurveTo(0, 18, 21, 22);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  global.ChessBoard = ChessBoardRenderer;
})(window);
