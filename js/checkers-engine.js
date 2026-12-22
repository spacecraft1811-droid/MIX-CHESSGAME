/**
 * CheckersEngine — Authentic standard Checkers / Draughts rules engine.
 * Supports:
 *   - 'international' (10x10 FMJD): White moves first, 20 pieces/side, men capture forward & backward,
 *     flying kings, mandatory maximum capture (majority rule), deferred removal during multi-jump,
 *     promotion only if stopping on king row.
 *   - 'english' (8x8 Standard Checkers): Black (Dark) moves first, 12 pieces/side, men capture forward only,
 *     single-step kings, mandatory capture, immediate promotion ends turn.
 */
(function (global) {
  'use strict';

  const EMPTY = 0;
  const DARK_MAN = 1;
  const DARK_KING = 2;
  const LIGHT_MAN = 3;
  const LIGHT_KING = 4;

  const DARK = 1;  // Đen / Đậm
  const LIGHT = 2; // Trắng / Sáng

  const VARIANTS = {
    international: {
      id: 'international',
      name: 'Cờ Đam Quốc tế 10×10 (FMJD)',
      shortName: 'Quốc tế 10×10',
      size: 10,
      rowsPerSide: 4,
      firstTurn: LIGHT, // White moves first in FMJD International Draughts
      flyingKing: true,
      menCaptureBackward: true,
      majorityCapture: true,
      promoteMidJump: false
    },
    english: {
      id: 'english',
      name: 'Cờ Đam chuẩn 8×8',
      shortName: 'Chuẩn 8×8',
      size: 8,
      rowsPerSide: 3,
      firstTurn: DARK, // Dark moves first in standard 8x8 Checkers
      flyingKing: false,
      menCaptureBackward: false,
      majorityCapture: false,
      promoteMidJump: true
    }
  };

  const DIAG_DIRS = [
    [-1, -1], [-1, 1],
    [1, -1],  [1, 1]
  ];

  const COL_LETTERS = 'ABCDEFGHIJ';

  function opponent(side) {
    return side === DARK ? LIGHT : DARK;
  }

  function sideOf(piece) {
    if (piece === DARK_MAN || piece === DARK_KING) return DARK;
    if (piece === LIGHT_MAN || piece === LIGHT_KING) return LIGHT;
    return 0;
  }

  function isKing(piece) {
    return piece === DARK_KING || piece === LIGHT_KING;
  }

  function isDarkSquare(r, c) {
    // Bottom-left corner (size-1, 0) is ALWAYS a dark playable square on both 10x10 and 8x8!
    return ((r + c) % 2) === 1;
  }

  function formatSquare(size, r, c) {
    if (r < 0 || r >= size || c < 0 || c >= size) return '—';
    return COL_LETTERS[c] + String(size - r);
  }

  /**
   * Standard FMJD 1..50 (for 10x10) or 1..32 (for 8x8) dark square numbering.
   */
  function squareNumber(size, r, c) {
    if (!isDarkSquare(r, c)) return 0;
    const perRow = size / 2;
    return r * perRow + Math.floor(c / 2) + 1;
  }

  function inBounds(size, r, c) {
    return r >= 0 && r < size && c >= 0 && c < size;
  }

  function getForwardRowDir(side) {
    // LIGHT starts at bottom rows (moving UP -> r decreases), DARK starts at top rows (moving DOWN -> r increases)
    return side === LIGHT ? -1 : 1;
  }

  function isPromotionRow(size, side, r) {
    return side === LIGHT ? r === 0 : r === size - 1;
  }

  /**
   * Recursive DFS to find all complete capture sequences from (r, c).
   * Respects FMJD deferred capture removal (captured pieces remain as obstacles until sequence ends)
   * and no-double-jumping the same captured piece.
   */
  function findCaptureSequencesFrom(board, size, variant, startR, startC, piece, side) {
    const sequences = [];
    const opp = opponent(side);
    const king = isKing(piece);
    const fwdDir = getForwardRowDir(side);

    function dfs(curR, curC, curPiece, curKing, capturedSet, pathSteps, capturedList) {
      let foundExtension = false;

      if (curKing && variant.flyingKing) {
        // Flying King (10x10 FMJD): slide any distance along 4 diagonals, jump 1 enemy, land on any empty beyond
        for (let d = 0; d < 4; d++) {
          const dr = DIAG_DIRS[d][0];
          const dc = DIAG_DIRS[d][1];
          let nr = curR + dr;
          let nc = curC + dc;

          // Slide over empty squares until hitting a piece
          while (inBounds(size, nr, nc) && board[nr * size + nc] === EMPTY) {
            nr += dr;
            nc += dc;
          }

          if (!inBounds(size, nr, nc)) continue;
          const midIdx = nr * size + nc;
          const midPiece = board[midIdx];
          if (sideOf(midPiece) !== opp || capturedSet.has(midIdx)) continue;

          // Land on any empty square beyond the captured enemy piece
          let lr = nr + dr;
          let lc = nc + dc;
          while (inBounds(size, lr, lc) && board[lr * size + lc] === EMPTY) {
            foundExtension = true;
            const landIdx = lr * size + lc;

            // Temporarily move piece on board (origin vacated, mid remains as FMJD obstacle)
            const origIdx = curR * size + curC;
            board[origIdx] = EMPTY;
            board[landIdx] = curPiece;
            capturedSet.add(midIdx);

            pathSteps.push({ r: lr, c: lc, idx: landIdx, capturedIdx: midIdx });
            capturedList.push(midIdx);

            dfs(lr, lc, curPiece, true, capturedSet, pathSteps, capturedList);

            capturedList.pop();
            pathSteps.pop();
            capturedSet.delete(midIdx);
            board[landIdx] = EMPTY;
            board[origIdx] = curPiece;

            lr += dr;
            lc += dc;
          }
        }
      } else {
        // Regular Man (10x10 or 8x8) or non-flying King (8x8)
        for (let d = 0; d < 4; d++) {
          const dr = DIAG_DIRS[d][0];
          const dc = DIAG_DIRS[d][1];
          if (!curKing && !variant.menCaptureBackward && dr !== fwdDir) continue;

          const mr = curR + dr;
          const mc = curC + dc;
          const lr = curR + dr * 2;
          const lc = curC + dc * 2;
          if (!inBounds(size, lr, lc)) continue;

          const midIdx = mr * size + mc;
          const landIdx = lr * size + lc;
          if (sideOf(board[midIdx]) !== opp || capturedSet.has(midIdx)) continue;
          if (board[landIdx] !== EMPTY) continue;

          foundExtension = true;
          const origIdx = curR * size + curC;
          const hitsKingRow = !curKing && isPromotionRow(size, side, lr);

          board[origIdx] = EMPTY;
          board[landIdx] = curPiece;
          capturedSet.add(midIdx);
          pathSteps.push({ r: lr, c: lc, idx: landIdx, capturedIdx: midIdx });
          capturedList.push(midIdx);

          if (hitsKingRow && variant.promoteMidJump) {
            // 8x8 English Checkers: reaching king row promotes immediately and ends the jump turn
            sequences.push({
              fromR: startR,
              fromC: startC,
              fromIdx: startR * size + startC,
              toR: lr,
              toC: lc,
              toIdx: landIdx,
              steps: pathSteps.slice(),
              captured: capturedList.slice(),
              isCapture: true,
              promotes: true
            });
          } else {
            dfs(lr, lc, curPiece, curKing, capturedSet, pathSteps, capturedList);
          }

          capturedList.pop();
          pathSteps.pop();
          capturedSet.delete(midIdx);
          board[landIdx] = EMPTY;
          board[origIdx] = curPiece;
        }
      }

      if (!foundExtension && capturedList.length > 0) {
        const lastStep = pathSteps[pathSteps.length - 1];
        const promotes = !king && isPromotionRow(size, side, lastStep.r);
        sequences.push({
          fromR: startR,
          fromC: startC,
          fromIdx: startR * size + startC,
          toR: lastStep.r,
          toC: lastStep.c,
          toIdx: lastStep.idx,
          steps: pathSteps.slice(),
          captured: capturedList.slice(),
          isCapture: true,
          promotes: promotes
        });
      }
    }

    const workBoard = board.slice();
    dfs(startR, startC, piece, king, new Set(), [], []);
    // Restore not needed on clone; note we mutated board in dfs above? Let's pass workBoard!
    return sequences;
  }

  /**
   * Safe wrapper that runs DFS strictly on a cloned board.
   */
  function getCapturesForPiece(board, size, variant, r, c) {
    const idx = r * size + c;
    const piece = board[idx];
    const side = sideOf(piece);
    if (!side) return [];

    const work = board.slice();
    return findCaptureSequencesFrom(work, size, variant, r, c, piece, side);
  }

  /**
   * Generate all legal full-turn moves for `side` on `board`.
   * Enforces mandatory capture AND FMJD majority (maximum capture) rule!
   */
  function generateLegalMoves(board, size, variant, side) {
    const allCaptures = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isDarkSquare(r, c)) continue;
        const piece = board[r * size + c];
        if (sideOf(piece) !== side) continue;
        const caps = getCapturesForPiece(board, size, variant, r, c);
        for (let i = 0; i < caps.length; i++) {
          allCaptures.push(caps[i]);
        }
      }
    }

    if (allCaptures.length > 0 && variant.mandatoryCapture !== false) {
      if (variant.majorityCapture) {
        let maxCap = 0;
        for (let i = 0; i < allCaptures.length; i++) {
          if (allCaptures[i].captured.length > maxCap) {
            maxCap = allCaptures[i].captured.length;
          }
        }
        return allCaptures.filter(function (m) { return m.captured.length === maxCap; });
      }
      return allCaptures;
    }

    // Generate simple quiet moves (either no captures available, or Free Mode allows skipping captures)
    const quietMoves = [];
    const fwdDir = getForwardRowDir(side);

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isDarkSquare(r, c)) continue;
        const idx = r * size + c;
        const piece = board[idx];
        if (sideOf(piece) !== side) continue;
        const king = isKing(piece);

        if (king && variant.flyingKing) {
          for (let d = 0; d < 4; d++) {
            const dr = DIAG_DIRS[d][0];
            const dc = DIAG_DIRS[d][1];
            let nr = r + dr;
            let nc = c + dc;
            while (inBounds(size, nr, nc) && board[nr * size + nc] === EMPTY) {
              const toIdx = nr * size + nc;
              quietMoves.push({
                fromR: r,
                fromC: c,
                fromIdx: idx,
                toR: nr,
                toC: nc,
                toIdx: toIdx,
                steps: [{ r: nr, c: nc, idx: toIdx, capturedIdx: -1 }],
                captured: [],
                isCapture: false,
                promotes: false
              });
              nr += dr;
              nc += dc;
            }
          }
        } else {
          for (let d = 0; d < 4; d++) {
            const dr = DIAG_DIRS[d][0];
            const dc = DIAG_DIRS[d][1];
            if (!king && dr !== fwdDir) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (!inBounds(size, nr, nc)) continue;
            const toIdx = nr * size + nc;
            if (board[toIdx] !== EMPTY) continue;
            quietMoves.push({
              fromR: r,
              fromC: c,
              fromIdx: idx,
              toR: nr,
              toC: nc,
              toIdx: toIdx,
              steps: [{ r: nr, c: nc, idx: toIdx, capturedIdx: -1 }],
              captured: [],
              isCapture: false,
              promotes: !king && isPromotionRow(size, side, nr)
            });
          }
        }
      }
    }

    return allCaptures.length > 0 ? allCaptures.concat(quietMoves) : quietMoves;
  }

  function applyMoveToBoard(board, move, side) {
    const next = board.slice();
    const piece = next[move.fromIdx];
    next[move.fromIdx] = EMPTY;
    for (let i = 0; i < move.captured.length; i++) {
      next[move.captured[i]] = EMPTY;
    }
    let finalPiece = piece;
    if (move.promotes) {
      finalPiece = side === DARK ? DARK_KING : LIGHT_KING;
    }
    next[move.toIdx] = finalPiece;
    return next;
  }

  function positionKey(board, turn) {
    return String(turn) + ':' + board.join('');
  }

  class CheckersGame {
    constructor(options) {
      this.reset(options || {});
    }

    reset(options) {
      const opts = options || {};
      this.variantId = opts.variant === 'english' ? 'english' : 'international';
      this.mandatoryCapture = opts.mandatoryCapture !== undefined ? Boolean(opts.mandatoryCapture) : true;
      const baseVariant = VARIANTS[this.variantId];
      this.variant = Object.assign({}, baseVariant, {
        mandatoryCapture: this.mandatoryCapture,
        majorityCapture: this.mandatoryCapture ? baseVariant.majorityCapture : false
      });
      this.size = this.variant.size;
      this.allowUndo = opts.allowUndo !== undefined ? Boolean(opts.allowUndo) : true;

      this.board = new Array(this.size * this.size).fill(EMPTY);
      const rows = this.variant.rowsPerSide;

      // Top rows: DARK pieces; Bottom rows: LIGHT pieces
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < this.size; c++) {
          if (isDarkSquare(r, c)) {
            this.board[r * this.size + c] = DARK_MAN;
          }
        }
      }
      for (let r = this.size - rows; r < this.size; r++) {
        for (let c = 0; c < this.size; c++) {
          if (isDarkSquare(r, c)) {
            this.board[r * this.size + c] = LIGHT_MAN;
          }
        }
      }

      this.turn = this.variant.firstTurn;
      this.captures = { [DARK]: 0, [LIGHT]: 0 };
      this.moveNumber = 0;
      this.lastMove = null;
      this.phase = 'playing'; // 'playing' | 'finished'
      this.result = null;
      this.kingOnlyPlies = 0;
      this.positionCounts = {};
      this.positionCounts[positionKey(this.board, this.turn)] = 1;

      this.undoStack = [];
      this.redoStack = [];
      this._legalMovesCache = generateLegalMoves(this.board, this.size, this.variant, this.turn);
    }

    _createSnapshot() {
      return {
        board: this.board.slice(),
        turn: this.turn,
        captures: { [DARK]: this.captures[DARK], [LIGHT]: this.captures[LIGHT] },
        moveNumber: this.moveNumber,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove, {
          steps: this.lastMove.steps ? this.lastMove.steps.slice() : [],
          captured: this.lastMove.captured ? this.lastMove.captured.slice() : []
        }) : null,
        phase: this.phase,
        result: this.result ? Object.assign({}, this.result) : null,
        kingOnlyPlies: this.kingOnlyPlies,
        positionCounts: Object.assign({}, this.positionCounts)
      };
    }

    _restoreSnapshot(snap) {
      this.board = snap.board.slice();
      this.turn = snap.turn;
      this.captures = { [DARK]: snap.captures[DARK], [LIGHT]: snap.captures[LIGHT] };
      this.moveNumber = snap.moveNumber;
      this.lastMove = snap.lastMove ? Object.assign({}, snap.lastMove) : null;
      this.phase = snap.phase;
      this.result = snap.result ? Object.assign({}, snap.result) : null;
      this.kingOnlyPlies = snap.kingOnlyPlies || 0;
      this.positionCounts = Object.assign({}, snap.positionCounts || {});
      this._legalMovesCache = this.phase === 'playing'
        ? generateLegalMoves(this.board, this.size, this.variant, this.turn)
        : [];
    }

    getLegalMoves() {
      return this._legalMovesCache;
    }

    hasMandatoryCapture() {
      return this.mandatoryCapture && this._legalMovesCache.length > 0 && this._legalMovesCache[0].isCapture;
    }

    getPieceCounts() {
      let dark = 0, darkKings = 0, light = 0, lightKings = 0;
      for (let i = 0; i < this.board.length; i++) {
        const p = this.board[i];
        if (p === DARK_MAN) dark++;
        else if (p === DARK_KING) { dark++; darkKings++; }
        else if (p === LIGHT_MAN) light++;
        else if (p === LIGHT_KING) { light++; lightKings++; }
      }
      return { dark, darkKings, light, lightKings };
    }

    canUndo() {
      return this.allowUndo && this.undoStack.length > 0;
    }

    canRedo() {
      return this.allowUndo && this.redoStack.length > 0;
    }

    /**
     * Execute a complete legal move object (from getLegalMoves()).
     */
    playMove(move) {
      if (this.phase !== 'playing') {
        return { ok: false, message: 'Ván cờ đã kết thúc.' };
      }

      // Match against legal move cache to strictly enforce all standard rules
      const matched = this._legalMovesCache.find(function (m) {
        if (m.fromIdx !== move.fromIdx || m.toIdx !== move.toIdx) return false;
        if (m.steps.length !== move.steps.length) return false;
        for (let i = 0; i < m.steps.length; i++) {
          if (m.steps[i].idx !== move.steps[i].idx) return false;
        }
        return true;
      });

      if (!matched) {
        return { ok: false, message: 'Nước đi không hợp lệ theo luật chuẩn.' };
      }

      this.undoStack.push(this._createSnapshot());
      this.redoStack = [];

      const mover = this.turn;
      const movingPiece = this.board[matched.fromIdx];
      const wasKing = isKing(movingPiece);

      this.board = applyMoveToBoard(this.board, matched, mover);
      this.captures[mover] += matched.captured.length;
      this.moveNumber += 1;

      // Track 25-move (50-ply) king-only no-capture draw rule
      if (wasKing && !matched.isCapture) {
        this.kingOnlyPlies += 1;
      } else {
        this.kingOnlyPlies = 0;
      }

      this.lastMove = {
        side: mover,
        fromR: matched.fromR,
        fromC: matched.fromC,
        fromIdx: matched.fromIdx,
        toR: matched.toR,
        toC: matched.toC,
        toIdx: matched.toIdx,
        steps: matched.steps.slice(),
        captured: matched.captured.slice(),
        capturedCount: matched.captured.length,
        promotes: matched.promotes,
        moveNumber: this.moveNumber
      };

      this.turn = opponent(mover);
      const key = positionKey(this.board, this.turn);
      this.positionCounts[key] = (this.positionCounts[key] || 0) + 1;

      this._legalMovesCache = generateLegalMoves(this.board, this.size, this.variant, this.turn);

      // Check win / draw conditions
      if (this._legalMovesCache.length === 0) {
        this.phase = 'finished';
        this.result = {
          reason: 'no_moves',
          winner: mover,
          loser: this.turn
        };
      } else if (this.positionCounts[key] >= 3) {
        this.phase = 'finished';
        this.result = {
          reason: 'repetition',
          winner: 0
        };
      } else if (this.kingOnlyPlies >= 50) {
        this.phase = 'finished';
        this.result = {
          reason: 'fifty_moves',
          winner: 0
        };
      }

      return {
        ok: true,
        move: this.lastMove,
        captured: matched.captured.length,
        promotes: matched.promotes,
        finished: this.phase === 'finished',
        result: this.result
      };
    }

    undo() {
      if (!this.allowUndo) return { ok: false, reason: 'disabled' };
      if (this.undoStack.length === 0) return { ok: false };
      this.redoStack.push(this._createSnapshot());
      const prev = this.undoStack.pop();
      this._restoreSnapshot(prev);
      return { ok: true };
    }

    redo() {
      if (!this.allowUndo) return { ok: false, reason: 'disabled' };
      if (this.redoStack.length === 0) return { ok: false };
      this.undoStack.push(this._createSnapshot());
      const next = this.redoStack.pop();
      this._restoreSnapshot(next);
      return { ok: true };
    }

    resign(side) {
      if (this.phase === 'finished') return { ok: false };
      const loser = side || this.turn;
      this.phase = 'finished';
      this._legalMovesCache = [];
      this.result = {
        reason: 'resign',
        winner: opponent(loser),
        loser
      };
      return { ok: true, result: this.result };
    }

    agreeDraw() {
      if (this.phase === 'finished') return { ok: false };
      this.phase = 'finished';
      this._legalMovesCache = [];
      this.result = {
        reason: 'draw_agreement',
        winner: 0
      };
      return { ok: true, result: this.result };
    }

    timeout(side) {
      if (this.phase !== 'playing') return { ok: false };
      const loser = side || this.turn;
      this.phase = 'finished';
      this._legalMovesCache = [];
      this.result = {
        reason: 'timeout',
        winner: opponent(loser),
        loser
      };
      return { ok: true, result: this.result };
    }

    getReplayFrames() {
      const frames = [];
      for (let i = 0; i < this.undoStack.length; i++) {
        const s = this.undoStack[i];
        frames.push({
          board: s.board.slice(),
          captures: { [DARK]: s.captures[DARK], [LIGHT]: s.captures[LIGHT] },
          turn: s.turn,
          moveNumber: s.moveNumber,
          lastMove: s.lastMove ? Object.assign({}, s.lastMove) : null
        });
      }
      frames.push({
        board: this.board.slice(),
        captures: { [DARK]: this.captures[DARK], [LIGHT]: this.captures[LIGHT] },
        turn: this.turn,
        moveNumber: this.moveNumber,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null
      });
      return frames;
    }
  }

  global.CheckersEngine = {
    EMPTY,
    DARK_MAN,
    DARK_KING,
    LIGHT_MAN,
    LIGHT_KING,
    DARK,
    LIGHT,
    VARIANTS,
    opponent,
    sideOf,
    isKing,
    isDarkSquare,
    formatSquare,
    squareNumber,
    generateLegalMoves,
    applyMoveToBoard,
    CheckersGame
  };
})(window);
