/**
 * XiangqiEngine — Authentic standard Cờ Tướng (Xiangqi) rules engine.
 * 9x10 board, Red (1) moves first, Black (2) moves second.
 * Enforces all official WXF / Vietnam Xiangqi rules:
 *   - Palace constraints for King & Advisor
 *   - Blocked Elephant Eye & River crossing ban for Elephant
 *   - Hobbling Horse Leg for Horse
 *   - Cannon screen jump for captures & unobstructed slide for quiet moves
 *   - Soldier forward-only before river, forward+sideways after river
 *   - Flying General (Lộ mặt Tướng) prohibition
 *   - Check, Checkmate (Chiếu bí), Stalemate loss (Khốn bí = thua),
 *     3-fold repetition draw, 60-move (120-ply) no-capture draw, and insufficient material draw.
 */
(function (global) {
  'use strict';

  const COLS = 9;
  const ROWS = 10;
  const TOTAL = COLS * ROWS;

  const RED = 1;   // Đỏ (Tiên - đi trước, phía dưới rows 5..9)
  const BLACK = 2; // Đen (Hậu - đi sau, phía trên rows 0..4)

  // Piece codes: 0 = empty; Red = 1..7; Black = 11..17
  const EMPTY = 0;
  const R_KING = 1,  R_ADV = 2,  R_ELE = 3,  R_ROOK = 4,  R_HORSE = 5,  R_CANNON = 6,  R_PAWN = 7;
  const B_KING = 11, B_ADV = 12, B_ELE = 13, B_ROOK = 14, B_HORSE = 15, B_CANNON = 16, B_PAWN = 17;

  const PIECE_LABELS = {
    [R_KING]: '帥', [R_ADV]: '仕', [R_ELE]: '相', [R_ROOK]: '俥', [R_HORSE]: '傌', [R_CANNON]: '炮', [R_PAWN]: '兵',
    [B_KING]: '將', [B_ADV]: '士', [B_ELE]: '象', [B_ROOK]: '車', [B_HORSE]: '馬', [B_CANNON]: '砲', [B_PAWN]: '卒'
  };

  const PIECE_VI_NAMES = {
    1: 'Tướng', 2: 'Sĩ', 3: 'Tượng', 4: 'Xe', 5: 'Mã', 6: 'Pháo', 7: 'Tốt'
  };

  const FILE_LETTERS = 'ABCDEFGHI';

  function opponent(side) {
    return side === RED ? BLACK : RED;
  }

  function sideOf(piece) {
    if (piece >= 1 && piece <= 7) return RED;
    if (piece >= 11 && piece <= 17) return BLACK;
    return 0;
  }

  function typeOf(piece) {
    if (piece >= 11) return piece - 10;
    return piece;
  }

  function inBounds(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
  }

  function inPalace(side, r, c) {
    if (c < 3 || c > 5) return false;
    return side === RED ? (r >= 7 && r <= 9) : (r >= 0 && r <= 2);
  }

  function formatCoord(r, c) {
    if (!inBounds(r, c)) return '—';
    return FILE_LETTERS[c] + String(ROWS - r);
  }

  function pieceName(piece) {
    return PIECE_VI_NAMES[typeOf(piece)] || '';
  }

  function createInitialBoard() {
    const b = new Array(TOTAL).fill(EMPTY);
    // Black top (rows 0..3)
    const bBack = [B_ROOK, B_HORSE, B_ELE, B_ADV, B_KING, B_ADV, B_ELE, B_HORSE, B_ROOK];
    for (let c = 0; c < COLS; c++) b[c] = bBack[c];
    b[2 * COLS + 1] = B_CANNON;
    b[2 * COLS + 7] = B_CANNON;
    for (let c = 0; c < COLS; c += 2) b[3 * COLS + c] = B_PAWN;

    // Red bottom (rows 6..9)
    for (let c = 0; c < COLS; c += 2) b[6 * COLS + c] = R_PAWN;
    b[7 * COLS + 1] = R_CANNON;
    b[7 * COLS + 7] = R_CANNON;
    const rBack = [R_ROOK, R_HORSE, R_ELE, R_ADV, R_KING, R_ADV, R_ELE, R_HORSE, R_ROOK];
    for (let c = 0; c < COLS; c++) b[9 * COLS + c] = rBack[c];

    return b;
  }

  function findKingIdx(board, side) {
    const target = side === RED ? R_KING : B_KING;
    const rStart = side === RED ? 7 : 0;
    const rEnd = side === RED ? 9 : 2;
    for (let r = rStart; r <= rEnd; r++) {
      for (let c = 3; c <= 5; c++) {
        const idx = r * COLS + c;
        if (board[idx] === target) return idx;
      }
    }
    return -1;
  }

  /**
   * Flying General check: true if both Kings share a file with 0 pieces between them.
   */
  function areKingsFacing(board) {
    const rk = findKingIdx(board, RED);
    const bk = findKingIdx(board, BLACK);
    if (rk === -1 || bk === -1) return false;
    const rc = rk % COLS;
    const bc = bk % COLS;
    if (rc !== bc) return false;
    const rr = Math.floor(rk / COLS);
    const br = Math.floor(bk / COLS);
    for (let r = br + 1; r < rr; r++) {
      if (board[r * COLS + rc] !== EMPTY) return false;
    }
    return true;
  }

  /**
   * Check whether `side`'s King is currently attacked by any enemy piece (or facing enemy King).
   */
  function isInCheck(board, side) {
    if (areKingsFacing(board)) return true;
    const kIdx = findKingIdx(board, side);
    if (kIdx === -1) return true;
    const kr = Math.floor(kIdx / COLS);
    const kc = kIdx % COLS;
    const opp = opponent(side);

    // 1. Orthogonal rays: Rook (0 screens) & Cannon (1 screen)
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (let d = 0; d < 4; d++) {
      const dr = dirs[d][0];
      const dc = dirs[d][1];
      let r = kr + dr;
      let c = kc + dc;
      let screens = 0;
      while (inBounds(r, c)) {
        const p = board[r * COLS + c];
        if (p !== EMPTY) {
          if (screens === 0) {
            if (sideOf(p) === opp && typeOf(p) === 4) return true; // Enemy Rook
            screens = 1;
          } else {
            if (sideOf(p) === opp && typeOf(p) === 6) return true; // Enemy Cannon
            break;
          }
        }
        r += dr;
        c += dc;
      }
    }

    // 2. Enemy Horse attacking King (reverse check: leg is diagonally adjacent to King!)
    const horseChecks = [
      [-2, -1, -1, -1], [-2, 1, -1, 1],
      [2, -1, 1, -1],   [2, 1, 1, 1],
      [-1, -2, -1, -1], [1, -2, 1, -1],
      [-1, 2, -1, 1],   [1, 2, 1, 1]
    ];
    for (let i = 0; i < horseChecks.length; i++) {
      const hr = kr + horseChecks[i][0];
      const hc = kc + horseChecks[i][1];
      if (!inBounds(hr, hc)) continue;
      const p = board[hr * COLS + hc];
      if (sideOf(p) === opp && typeOf(p) === 5) {
        // Leg adjacent to horse in the direction toward King:
        const legR = hr + (Math.abs(horseChecks[i][0]) === 2 ? -Math.sign(horseChecks[i][0]) : 0);
        const legC = hc + (Math.abs(horseChecks[i][1]) === 2 ? -Math.sign(horseChecks[i][1]) : 0);
        if (board[legR * COLS + legC] === EMPTY) return true;
      }
    }

    // 3. Enemy Pawn attacking King
    // Red pawn moves UP (dr = -1) so a Red pawn attacks Black king from (kr+1, kc) or sideways (kr, kc±1)
    // Black pawn moves DOWN (dr = +1) so a Black pawn attacks Red king from (kr-1, kc) or sideways (kr, kc±1)
    const pawnFromRow = side === RED ? kr - 1 : kr + 1;
    if (inBounds(pawnFromRow, kc)) {
      const p = board[pawnFromRow * COLS + kc];
      if (sideOf(p) === opp && typeOf(p) === 7) return true;
    }
    const sideCols = [kc - 1, kc + 1];
    for (let i = 0; i < 2; i++) {
      const sc = sideCols[i];
      if (!inBounds(kr, sc)) continue;
      const p = board[kr * COLS + sc];
      if (sideOf(p) === opp && typeOf(p) === 7) {
        // Enemy pawn can only attack sideways if it has already crossed the river (always true inside our palace!)
        return true;
      }
    }

    return false;
  }

  /**
   * Generate pseudo-legal moves for piece at (r, c), then filter for king safety.
   */
  function generatePseudoMovesForPiece(board, r, c, out) {
    const idx = r * COLS + c;
    const piece = board[idx];
    const side = sideOf(piece);
    const t = typeOf(piece);
    if (!side) return;

    function pushIfNotFriendly(nr, nc) {
      if (!inBounds(nr, nc)) return;
      const toIdx = nr * COLS + nc;
      const target = board[toIdx];
      if (sideOf(target) === side) return;
      out.push({
        fromR: r, fromC: c, fromIdx: idx,
        toR: nr, toC: nc, toIdx: toIdx,
        piece: piece,
        captured: target
      });
    }

    if (t === 1) {
      // King: 1 orthogonal inside palace
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (let i = 0; i < 4; i++) {
        const nr = r + dirs[i][0], nc = c + dirs[i][1];
        if (inPalace(side, nr, nc)) pushIfNotFriendly(nr, nc);
      }
    } else if (t === 2) {
      // Advisor: 1 diagonal inside palace
      const dirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
      for (let i = 0; i < 4; i++) {
        const nr = r + dirs[i][0], nc = c + dirs[i][1];
        if (inPalace(side, nr, nc)) pushIfNotFriendly(nr, nc);
      }
    } else if (t === 3) {
      // Elephant: 2 diagonal, own side of river, eye must be empty
      const dirs = [[-2, -2], [-2, 2], [2, -2], [2, 2]];
      for (let i = 0; i < 4; i++) {
        const nr = r + dirs[i][0], nc = c + dirs[i][1];
        if (!inBounds(nr, nc)) continue;
        if (side === RED && nr < 5) continue;
        if (side === BLACK && nr > 4) continue;
        const eyeR = r + dirs[i][0] / 2;
        const eyeC = c + dirs[i][1] / 2;
        if (board[eyeR * COLS + eyeC] !== EMPTY) continue; // Blocked elephant eye
        pushIfNotFriendly(nr, nc);
      }
    } else if (t === 4) {
      // Rook: orthogonal slide
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (let d = 0; d < 4; d++) {
        let nr = r + dirs[d][0], nc = c + dirs[d][1];
        while (inBounds(nr, nc)) {
          const toIdx = nr * COLS + nc;
          const target = board[toIdx];
          if (target === EMPTY) {
            out.push({ fromR: r, fromC: c, fromIdx: idx, toR: nr, toC: nc, toIdx: toIdx, piece: piece, captured: EMPTY });
          } else {
            if (sideOf(target) !== side) {
              out.push({ fromR: r, fromC: c, fromIdx: idx, toR: nr, toC: nc, toIdx: toIdx, piece: piece, captured: target });
            }
            break;
          }
          nr += dirs[d][0];
          nc += dirs[d][1];
        }
      }
    } else if (t === 5) {
      // Horse: L-shape with leg-blocking check
      const hops = [
        [-2, -1, -1, 0], [-2, 1, -1, 0],
        [2, -1, 1, 0],   [2, 1, 1, 0],
        [-1, -2, 0, -1], [1, -2, 0, -1],
        [-1, 2, 0, 1],   [1, 2, 0, 1]
      ];
      for (let i = 0; i < 8; i++) {
        const nr = r + hops[i][0], nc = c + hops[i][1];
        if (!inBounds(nr, nc)) continue;
        const legR = r + hops[i][2], legC = c + hops[i][3];
        if (board[legR * COLS + legC] !== EMPTY) continue; // Hobbling horse leg
        pushIfNotFriendly(nr, nc);
      }
    } else if (t === 6) {
      // Cannon: slide over empties; jump exactly 1 screen to capture enemy
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (let d = 0; d < 4; d++) {
        let nr = r + dirs[d][0], nc = c + dirs[d][1];
        let jumped = false;
        while (inBounds(nr, nc)) {
          const toIdx = nr * COLS + nc;
          const target = board[toIdx];
          if (!jumped) {
            if (target === EMPTY) {
              out.push({ fromR: r, fromC: c, fromIdx: idx, toR: nr, toC: nc, toIdx: toIdx, piece: piece, captured: EMPTY });
            } else {
              jumped = true;
            }
          } else if (target !== EMPTY) {
            if (sideOf(target) !== side) {
              out.push({ fromR: r, fromC: c, fromIdx: idx, toR: nr, toC: nc, toIdx: toIdx, piece: piece, captured: target });
            }
            break;
          }
          nr += dirs[d][0];
          nc += dirs[d][1];
        }
      }
    } else if (t === 7) {
      // Pawn: forward 1; sideways 1 if crossed river
      const fwd = side === RED ? -1 : 1;
      pushIfNotFriendly(r + fwd, c);
      const crossed = side === RED ? r <= 4 : r >= 5;
      if (crossed) {
        pushIfNotFriendly(r, c - 1);
        pushIfNotFriendly(r, c + 1);
      }
    }
  }

  function applyMoveToBoard(board, move) {
    const next = board.slice();
    next[move.toIdx] = next[move.fromIdx];
    next[move.fromIdx] = EMPTY;
    return next;
  }

  function generateLegalMoves(board, side) {
    const pseudo = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (sideOf(board[r * COLS + c]) === side) {
          generatePseudoMovesForPiece(board, r, c, pseudo);
        }
      }
    }

    const legal = [];
    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      const origFrom = board[m.fromIdx];
      const origTo = board[m.toIdx];
      board[m.toIdx] = origFrom;
      board[m.fromIdx] = EMPTY;
      const safe = !isInCheck(board, side);
      board[m.fromIdx] = origFrom;
      board[m.toIdx] = origTo;
      if (safe) legal.push(m);
    }
    return legal;
  }

  function hasOnlyDefensivePieces(board) {
    for (let i = 0; i < TOTAL; i++) {
      const t = typeOf(board[i]);
      if (t === 4 || t === 5 || t === 6 || t === 7) return false;
    }
    return true;
  }

  function positionKey(board, turn) {
    return String(turn) + ':' + board.join(',');
  }

  class XiangqiGame {
    constructor(options) {
      this.reset(options || {});
    }

    reset(options) {
      const opts = options || {};
      this.cols = COLS;
      this.rows = ROWS;
      this.allowUndo = opts.allowUndo !== undefined ? Boolean(opts.allowUndo) : true;

      this.board = createInitialBoard();
      this.turn = RED; // Red moves first in standard Xiangqi
      this.captures = { [RED]: 0, [BLACK]: 0 };
      this.capturedPieces = { [RED]: [], [BLACK]: [] };
      this.moveNumber = 0;
      this.lastMove = null;
      this.phase = 'playing'; // 'playing' | 'finished'
      this.result = null;
      this.noCapturePlies = 0;
      this.positionCounts = {};
      this.positionCounts[positionKey(this.board, this.turn)] = 1;

      this.undoStack = [];
      this.redoStack = [];
      this._legalMovesCache = generateLegalMoves(this.board, this.turn);
      this.inCheck = false;
    }

    _createSnapshot() {
      return {
        board: this.board.slice(),
        turn: this.turn,
        captures: { [RED]: this.captures[RED], [BLACK]: this.captures[BLACK] },
        capturedPieces: { [RED]: this.capturedPieces[RED].slice(), [BLACK]: this.capturedPieces[BLACK].slice() },
        moveNumber: this.moveNumber,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null,
        phase: this.phase,
        result: this.result ? Object.assign({}, this.result) : null,
        noCapturePlies: this.noCapturePlies,
        positionCounts: Object.assign({}, this.positionCounts),
        inCheck: this.inCheck
      };
    }

    _restoreSnapshot(snap) {
      this.board = snap.board.slice();
      this.turn = snap.turn;
      this.captures = { [RED]: snap.captures[RED], [BLACK]: snap.captures[BLACK] };
      this.capturedPieces = {
        [RED]: snap.capturedPieces ? snap.capturedPieces[RED].slice() : [],
        [BLACK]: snap.capturedPieces ? snap.capturedPieces[BLACK].slice() : []
      };
      this.moveNumber = snap.moveNumber;
      this.lastMove = snap.lastMove ? Object.assign({}, snap.lastMove) : null;
      this.phase = snap.phase;
      this.result = snap.result ? Object.assign({}, snap.result) : null;
      this.noCapturePlies = snap.noCapturePlies || 0;
      this.positionCounts = Object.assign({}, snap.positionCounts || {});
      this.inCheck = Boolean(snap.inCheck);
      this._legalMovesCache = this.phase === 'playing'
        ? generateLegalMoves(this.board, this.turn)
        : [];
    }

    getLegalMoves() {
      return this._legalMovesCache;
    }

    getPieceCounts() {
      let red = 0, black = 0;
      for (let i = 0; i < TOTAL; i++) {
        const s = sideOf(this.board[i]);
        if (s === RED) red++;
        else if (s === BLACK) black++;
      }
      return { red, black };
    }

    canUndo() {
      return this.allowUndo && this.undoStack.length > 0;
    }

    canRedo() {
      return this.allowUndo && this.redoStack.length > 0;
    }

    playMove(fromIdx, toIdx) {
      if (this.phase !== 'playing') {
        return { ok: false, message: 'Ván cờ đã kết thúc.' };
      }

      const matched = this._legalMovesCache.find(function (m) {
        return m.fromIdx === fromIdx && m.toIdx === toIdx;
      });

      if (!matched) {
        return { ok: false, message: 'Nước đi không hợp lệ theo luật Cờ Tướng chuẩn.' };
      }

      this.undoStack.push(this._createSnapshot());
      this.redoStack = [];

      const mover = this.turn;
      this.board = applyMoveToBoard(this.board, matched);
      this.moveNumber += 1;

      const didCapture = matched.captured !== EMPTY;
      if (didCapture) {
        this.captures[mover] += 1;
        this.capturedPieces[mover].push(matched.captured);
        this.noCapturePlies = 0;
      } else {
        this.noCapturePlies += 1;
      }

      this.turn = opponent(mover);
      this.inCheck = isInCheck(this.board, this.turn);
      this._legalMovesCache = generateLegalMoves(this.board, this.turn);

      this.lastMove = {
        side: mover,
        fromR: matched.fromR,
        fromC: matched.fromC,
        fromIdx: matched.fromIdx,
        toR: matched.toR,
        toC: matched.toC,
        toIdx: matched.toIdx,
        piece: matched.piece,
        captured: matched.captured,
        didCapture: didCapture,
        givesCheck: this.inCheck,
        moveNumber: this.moveNumber
      };

      const key = positionKey(this.board, this.turn);
      this.positionCounts[key] = (this.positionCounts[key] || 0) + 1;

      // Standard Xiangqi end conditions:
      // 1. No legal moves (Checkmate OR Stalemate/Khốn bí) -> mover WINS!
      if (this._legalMovesCache.length === 0) {
        this.phase = 'finished';
        this.result = {
          reason: this.inCheck ? 'checkmate' : 'stalemate_loss',
          winner: mover,
          loser: this.turn
        };
      } else if (hasOnlyDefensivePieces(this.board)) {
        this.phase = 'finished';
        this.result = { reason: 'insufficient_material', winner: 0 };
      } else if (this.positionCounts[key] >= 3) {
        this.phase = 'finished';
        this.result = { reason: 'repetition', winner: 0 };
      } else if (this.noCapturePlies >= 120) {
        this.phase = 'finished';
        this.result = { reason: 'sixty_moves', winner: 0 };
      }

      return {
        ok: true,
        move: this.lastMove,
        captured: didCapture ? 1 : 0,
        givesCheck: this.inCheck,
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
      this._legalMovesCache = [];
      this.result = { reason: 'resign', winner: opponent(loser), loser };
      return { ok: true, result: this.result };
    }

    agreeDraw() {
      if (this.phase === 'finished') return { ok: false };
      this.phase = 'finished';
      this._legalMovesCache = [];
      this.result = { reason: 'draw_agreement', winner: 0 };
      return { ok: true, result: this.result };
    }

    timeout(side) {
      if (this.phase !== 'playing') return { ok: false };
      const loser = side || this.turn;
      this.phase = 'finished';
      this._legalMovesCache = [];
      this.result = { reason: 'timeout', winner: opponent(loser), loser };
      return { ok: true, result: this.result };
    }

    getReplayFrames() {
      const frames = [];
      for (let i = 0; i < this.undoStack.length; i++) {
        const s = this.undoStack[i];
        frames.push({
          board: s.board.slice(),
          captures: { [RED]: s.captures[RED], [BLACK]: s.captures[BLACK] },
          turn: s.turn,
          moveNumber: s.moveNumber,
          inCheck: Boolean(s.inCheck),
          lastMove: s.lastMove ? Object.assign({}, s.lastMove) : null
        });
      }
      frames.push({
        board: this.board.slice(),
        captures: { [RED]: this.captures[RED], [BLACK]: this.captures[BLACK] },
        turn: this.turn,
        moveNumber: this.moveNumber,
        inCheck: this.inCheck,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null
      });
      return frames;
    }
  }

  global.XiangqiEngine = {
    COLS,
    ROWS,
    TOTAL,
    RED,
    BLACK,
    EMPTY,
    R_KING, R_ADV, R_ELE, R_ROOK, R_HORSE, R_CANNON, R_PAWN,
    B_KING, B_ADV, B_ELE, B_ROOK, B_HORSE, B_CANNON, B_PAWN,
    PIECE_LABELS,
    opponent,
    sideOf,
    typeOf,
    inBounds,
    inPalace,
    formatCoord,
    pieceName,
    findKingIdx,
    areKingsFacing,
    isInCheck,
    generateLegalMoves,
    applyMoveToBoard,
    XiangqiGame
  };
})(window);
