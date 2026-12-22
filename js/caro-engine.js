/**
 * CaroEngine — Authentic Vietnamese Caro & International Gomoku rules engine.
 * Supported board sizes: 9x9, 13x13, 19x19, 21x21.
 * Supported variants:
 *   - 'vietnamese': 5+ in a row wins ONLY if NOT blocked at both ends by opponent pieces.
 *   - 'gomoku':     5+ in a row wins unconditionally.
 */
(function (global) {
  'use strict';

  const EMPTY = 0;
  const X = 1; // Quân X (Đỏ — đi trước)
  const O = 2; // Quân O (Xanh — đi sau)

  const ALLOWED_SIZES = [9, 13, 19, 21];
  const COL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTU'; // 21 columns (A..U)

  const AXES = [
    [0, 1],  // Horizontal
    [1, 0],  // Vertical
    [1, 1],  // Diagonal \
    [1, -1]  // Diagonal /
  ];

  const VARIANTS = {
    vietnamese: {
      id: 'vietnamese',
      name: 'Caro Việt Nam (Chặn 2 đầu)',
      shortName: 'Chặn 2 đầu'
    },
    gomoku: {
      id: 'gomoku',
      name: 'Gomoku Quốc tế (5 quân tự do)',
      shortName: '5 quân tự do'
    }
  };

  function opponent(side) {
    return side === X ? O : X;
  }

  function inBounds(size, r, c) {
    return r >= 0 && r < size && c >= 0 && c < size;
  }

  function formatCoord(size, r, c) {
    if (!inBounds(size, r, c)) return '—';
    return COL_LETTERS[c] + String(size - r);
  }

  /**
   * Checks whether placing `side` at `(r, c)` on `board` forms a winning line.
   * Returns an array of `{ r, c }` coordinates if winning, otherwise `null`.
   */
  function findWinningLine(board, size, r, c, side, variant) {
    const opp = opponent(side);
    const blockBothRule = variant !== 'gomoku';

    for (let a = 0; a < AXES.length; a++) {
      const dr = AXES[a][0];
      const dc = AXES[a][1];
      const cells = [{ r, c }];

      // Scan backward
      let nr = r - dr;
      let nc = c - dc;
      while (inBounds(size, nr, nc) && board[nr * size + nc] === side) {
        cells.unshift({ r: nr, c: nc });
        nr -= dr;
        nc -= dc;
      }
      const backBlocked = inBounds(size, nr, nc) && board[nr * size + nc] === opp;

      // Scan forward
      nr = r + dr;
      nc = c + dc;
      while (inBounds(size, nr, nc) && board[nr * size + nc] === side) {
        cells.push({ r: nr, c: nc });
        nr += dr;
        nc += dc;
      }
      const fwdBlocked = inBounds(size, nr, nc) && board[nr * size + nc] === opp;

      if (cells.length >= 5) {
        if (!blockBothRule || !(backBlocked && fwdBlocked)) {
          return cells;
        }
      }
    }
    return null;
  }

  class CaroGame {
    constructor(options) {
      const opts = options || {};
      const rawSize = Number(opts.size) || 19;
      this.size = ALLOWED_SIZES.indexOf(rawSize) !== -1 ? rawSize : 19;
      this.variant = opts.variant === 'gomoku' ? 'gomoku' : 'vietnamese';
      this.variantInfo = VARIANTS[this.variant];
      this.allowUndo = opts.allowUndo !== undefined ? Boolean(opts.allowUndo) : true;

      this.board = new Array(this.size * this.size).fill(EMPTY);
      this.turn = X;
      this.moveNumber = 0;
      this.phase = 'playing'; // 'playing' | 'finished'
      this.lastMove = null;
      this.winLine = null;
      this.result = null;

      this.undoStack = [];
      this.redoStack = [];
    }

    _createSnapshot() {
      return {
        board: this.board.slice(),
        turn: this.turn,
        moveNumber: this.moveNumber,
        phase: this.phase,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null,
        winLine: this.winLine ? this.winLine.map(function (p) { return { r: p.r, c: p.c }; }) : null,
        result: this.result ? Object.assign({}, this.result) : null
      };
    }

    _restoreSnapshot(snap) {
      this.board = snap.board.slice();
      this.turn = snap.turn;
      this.moveNumber = snap.moveNumber;
      this.phase = snap.phase;
      this.lastMove = snap.lastMove ? Object.assign({}, snap.lastMove) : null;
      this.winLine = snap.winLine ? snap.winLine.map(function (p) { return { r: p.r, c: p.c }; }) : null;
      this.result = snap.result ? Object.assign({}, snap.result) : null;
    }

    canUndo() {
      return this.allowUndo && this.undoStack.length > 0;
    }

    canRedo() {
      return this.allowUndo && this.redoStack.length > 0;
    }

    getCounts() {
      let xCount = 0;
      let oCount = 0;
      for (let i = 0; i < this.board.length; i++) {
        if (this.board[i] === X) xCount++;
        else if (this.board[i] === O) oCount++;
      }
      return { x: xCount, o: oCount };
    }

    playMove(r, c) {
      if (this.phase !== 'playing') {
        return { ok: false, reason: 'finished', message: 'Ván cờ đã kết thúc.' };
      }
      if (!inBounds(this.size, r, c)) {
        return { ok: false, reason: 'bounds', message: 'Vị trí ngoài bàn cờ.' };
      }
      const idx = r * this.size + c;
      if (this.board[idx] !== EMPTY) {
        return { ok: false, reason: 'occupied', message: 'Ô này đã có quân cờ.' };
      }

      this.undoStack.push(this._createSnapshot());
      this.redoStack = [];

      const mover = this.turn;
      this.board[idx] = mover;
      this.moveNumber += 1;
      this.lastMove = {
        r, c, idx,
        side: mover,
        coord: formatCoord(this.size, r, c)
      };

      const winCells = findWinningLine(this.board, this.size, r, c, mover, this.variant);
      if (winCells) {
        this.winLine = winCells;
        this.phase = 'finished';
        this.result = {
          reason: 'five_in_row',
          winner: mover,
          loser: opponent(mover)
        };
      } else if (this.moveNumber >= this.size * this.size) {
        this.phase = 'finished';
        this.result = {
          reason: 'board_full',
          winner: EMPTY
        };
      } else {
        this.turn = opponent(mover);
      }

      return {
        ok: true,
        move: this.lastMove,
        finished: this.phase === 'finished',
        result: this.result
      };
    }

    undo() {
      if (!this.allowUndo) return { ok: false, reason: 'disabled' };
      if (this.undoStack.length === 0) return { ok: false };
      this.redoStack.push(this._createSnapshot());
      this._restoreSnapshot(this.undoStack.pop());
      return { ok: true };
    }

    redo() {
      if (!this.allowUndo) return { ok: false, reason: 'disabled' };
      if (this.redoStack.length === 0) return { ok: false };
      this.undoStack.push(this._createSnapshot());
      this._restoreSnapshot(this.redoStack.pop());
      return { ok: true };
    }

    resign(side) {
      if (this.phase === 'finished') return { ok: false };
      const loser = side || this.turn;
      this.phase = 'finished';
      this.result = { reason: 'resign', winner: opponent(loser), loser };
      return { ok: true, result: this.result };
    }

    agreeDraw() {
      if (this.phase === 'finished') return { ok: false };
      this.phase = 'finished';
      this.result = { reason: 'draw_agreement', winner: EMPTY };
      return { ok: true, result: this.result };
    }

    timeout(side) {
      if (this.phase !== 'playing') return { ok: false };
      const loser = side || this.turn;
      this.phase = 'finished';
      this.result = { reason: 'timeout', winner: opponent(loser), loser };
      return { ok: true, result: this.result };
    }

    getReplayFrames() {
      const frames = [];
      for (let i = 0; i < this.undoStack.length; i++) {
        const s = this.undoStack[i];
        frames.push({
          board: s.board.slice(),
          turn: s.turn,
          moveNumber: s.moveNumber,
          lastMove: s.lastMove ? Object.assign({}, s.lastMove) : null,
          winLine: s.winLine ? s.winLine.map(function (p) { return { r: p.r, c: p.c }; }) : null
        });
      }
      frames.push({
        board: this.board.slice(),
        turn: this.turn,
        moveNumber: this.moveNumber,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null,
        winLine: this.winLine ? this.winLine.map(function (p) { return { r: p.r, c: p.c }; }) : null
      });
      return frames;
    }
  }

  global.CaroEngine = {
    EMPTY,
    X,
    O,
    ALLOWED_SIZES,
    COL_LETTERS,
    VARIANTS,
    opponent,
    inBounds,
    formatCoord,
    findWinningLine,
    CaroGame
  };
})(window);
