/**
 * ChessEngine — Authentic FIDE Standard Chess (Cờ Vua) rules engine.
 * 8x8 board. Side encoding matches Mix-chess convention:
 *   BLACK = 1 (Quân Đen — đi sau, hàng 8 & 7 ở phía trên rows 0..1)
 *   WHITE = 2 (Quân Trắng — đi trước, hàng 1 & 2 ở phía dưới rows 6..7)
 *
 * Full FIDE rules enforced:
 *   - All piece movements (King, Queen, Rook, Bishop, Knight, Pawn)
 *   - Castling kingside (O-O) & queenside (O-O-O) with full attack/path/right checks
 *   - En passant capture (including horizontal pin legality validation)
 *   - Pawn promotion to Queen, Rook, Bishop, or Knight
 *   - Check, Checkmate, Stalemate (draw), Threefold repetition (draw),
 *     50-move rule (draw), and Insufficient material (draw).
 */
(function (global) {
  'use strict';

  const SIZE = 8;
  const TOTAL = 64;

  const EMPTY = 0;
  const BLACK = 1; // Đen (đi sau)
  const WHITE = 2; // Trắng (đi trước)

  // Piece types
  const KING = 1;
  const QUEEN = 2;
  const ROOK = 3;
  const BISHOP = 4;
  const KNIGHT = 5;
  const PAWN = 6;

  // Encoded pieces on board: Black = 1..6, White = 11..16
  const B_KING = 1, B_QUEEN = 2, B_ROOK = 3, B_BISHOP = 4, B_KNIGHT = 5, B_PAWN = 6;
  const W_KING = 11, W_QUEEN = 12, W_ROOK = 13, W_BISHOP = 14, W_KNIGHT = 15, W_PAWN = 16;

  // Castling bitmask
  const CASTLE_WK = 1; // White O-O   (e1 -> g1, h1 -> f1)
  const CASTLE_WQ = 2; // White O-O-O (e1 -> c1, a1 -> d1)
  const CASTLE_BK = 4; // Black O-O   (e8 -> g8, h8 -> f8)
  const CASTLE_BQ = 8; // Black O-O-O (e8 -> c8, a8 -> d8)
  const CASTLE_ALL = CASTLE_WK | CASTLE_WQ | CASTLE_BK | CASTLE_BQ;

  const PIECE_VI_NAMES = {
    1: 'Vua',
    2: 'Hậu',
    3: 'Xe',
    4: 'Tượng',
    5: 'Mã',
    6: 'Tốt'
  };

  const PIECE_SAN = {
    1: 'K',
    2: 'Q',
    3: 'R',
    4: 'B',
    5: 'N',
    6: ''
  };

  const FILE_LETTERS = 'abcdefgh';

  const KNIGHT_DELTAS = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2],  [1, 2],  [2, -1],  [2, 1]
  ];
  const KING_DELTAS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],           [0, 1],
    [1, -1],  [1, 0],  [1, 1]
  ];
  const ORTHO_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const QUEEN_DIRS = ORTHO_DIRS.concat(DIAG_DIRS);

  function opponent(side) {
    return side === WHITE ? BLACK : WHITE;
  }

  function makePiece(side, type) {
    return side === WHITE ? (type + 10) : type;
  }

  function sideOf(piece) {
    if (piece >= 1 && piece <= 6) return BLACK;
    if (piece >= 11 && piece <= 16) return WHITE;
    return 0;
  }

  function typeOf(piece) {
    if (piece >= 11) return piece - 10;
    return piece;
  }

  function inBounds(r, c) {
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
  }

  function formatSquare(r, c) {
    if (!inBounds(r, c)) return '—';
    return FILE_LETTERS[c] + String(SIZE - r);
  }

  function pieceName(pieceOrType) {
    const t = pieceOrType >= 11 ? pieceOrType - 10 : pieceOrType;
    return PIECE_VI_NAMES[t] || '';
  }

  function createInitialBoard() {
    const b = new Array(TOTAL).fill(EMPTY);
    const backTypes = [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK];
    for (let c = 0; c < SIZE; c++) {
      b[c] = makePiece(BLACK, backTypes[c]);           // Row 0 = Rank 8
      b[SIZE + c] = B_PAWN;                            // Row 1 = Rank 7
      b[6 * SIZE + c] = W_PAWN;                        // Row 6 = Rank 2
      b[7 * SIZE + c] = makePiece(WHITE, backTypes[c]); // Row 7 = Rank 1
    }
    return b;
  }

  function findKingIdx(board, side) {
    const target = side === WHITE ? W_KING : B_KING;
    for (let i = 0; i < TOTAL; i++) {
      if (board[i] === target) return i;
    }
    return -1;
  }

  /**
   * True if square (r, c) is attacked by any piece belonging to `bySide`.
   */
  function isSquareAttacked(board, r, c, bySide) {
    // 1. Pawn attacks
    // White pawns move up (r decreases), so a White pawn attacking (r, c) sits at (r + 1, c ± 1).
    // Black pawns move down (r increases), so a Black pawn attacking (r, c) sits at (r - 1, c ± 1).
    const pawnRow = bySide === WHITE ? r + 1 : r - 1;
    const enemyPawn = bySide === WHITE ? W_PAWN : B_PAWN;
    if (pawnRow >= 0 && pawnRow < SIZE) {
      if (c > 0 && board[pawnRow * SIZE + (c - 1)] === enemyPawn) return true;
      if (c < 7 && board[pawnRow * SIZE + (c + 1)] === enemyPawn) return true;
    }

    // 2. Knight attacks
    const enemyKnight = makePiece(bySide, KNIGHT);
    for (let i = 0; i < KNIGHT_DELTAS.length; i++) {
      const nr = r + KNIGHT_DELTAS[i][0];
      const nc = c + KNIGHT_DELTAS[i][1];
      if (inBounds(nr, nc) && board[nr * SIZE + nc] === enemyKnight) return true;
    }

    // 3. King attacks
    const enemyKing = makePiece(bySide, KING);
    for (let i = 0; i < KING_DELTAS.length; i++) {
      const nr = r + KING_DELTAS[i][0];
      const nc = c + KING_DELTAS[i][1];
      if (inBounds(nr, nc) && board[nr * SIZE + nc] === enemyKing) return true;
    }

    // 4. Rook / Queen orthogonal rays
    const enemyRook = makePiece(bySide, ROOK);
    const enemyQueen = makePiece(bySide, QUEEN);
    for (let d = 0; d < ORTHO_DIRS.length; d++) {
      let nr = r + ORTHO_DIRS[d][0];
      let nc = c + ORTHO_DIRS[d][1];
      while (inBounds(nr, nc)) {
        const p = board[nr * SIZE + nc];
        if (p !== EMPTY) {
          if (p === enemyRook || p === enemyQueen) return true;
          break;
        }
        nr += ORTHO_DIRS[d][0];
        nc += ORTHO_DIRS[d][1];
      }
    }

    // 5. Bishop / Queen diagonal rays
    const enemyBishop = makePiece(bySide, BISHOP);
    for (let d = 0; d < DIAG_DIRS.length; d++) {
      let nr = r + DIAG_DIRS[d][0];
      let nc = c + DIAG_DIRS[d][1];
      while (inBounds(nr, nc)) {
        const p = board[nr * SIZE + nc];
        if (p !== EMPTY) {
          if (p === enemyBishop || p === enemyQueen) return true;
          break;
        }
        nr += DIAG_DIRS[d][0];
        nc += DIAG_DIRS[d][1];
      }
    }

    return false;
  }

  function isInCheck(board, side) {
    const kIdx = findKingIdx(board, side);
    if (kIdx === -1) return false;
    return isSquareAttacked(board, Math.floor(kIdx / SIZE), kIdx % SIZE, opponent(side));
  }

  function applyMoveToBoard(board, move) {
    const next = board.slice();
    const movingPiece = next[move.fromIdx];
    next[move.fromIdx] = EMPTY;

    if (move.isEnPassant) {
      next[move.epCaptureIdx] = EMPTY;
    }

    if (move.promotion) {
      next[move.toIdx] = makePiece(move.side, move.promotion);
    } else {
      next[move.toIdx] = movingPiece;
    }

    if (move.castle) {
      if (move.castle === 'WK') {
        next[61] = next[63]; // h1 -> f1
        next[63] = EMPTY;
      } else if (move.castle === 'WQ') {
        next[59] = next[56]; // a1 -> d1
        next[56] = EMPTY;
      } else if (move.castle === 'BK') {
        next[5] = next[7];   // h8 -> f8
        next[7] = EMPTY;
      } else if (move.castle === 'BQ') {
        next[3] = next[0];   // a8 -> d8
        next[0] = EMPTY;
      }
    }

    return next;
  }

  function updateCastlingRights(rights, move) {
    let r = rights;
    // Moving King or Rook from original square
    if (move.fromIdx === 60) r &= ~(CASTLE_WK | CASTLE_WQ);
    if (move.fromIdx === 4)  r &= ~(CASTLE_BK | CASTLE_BQ);
    if (move.fromIdx === 63 || move.toIdx === 63) r &= ~CASTLE_WK;
    if (move.fromIdx === 56 || move.toIdx === 56) r &= ~CASTLE_WQ;
    if (move.fromIdx === 7  || move.toIdx === 7)  r &= ~CASTLE_BK;
    if (move.fromIdx === 0  || move.toIdx === 0)  r &= ~CASTLE_BQ;
    return r;
  }

  function generatePseudoMoves(board, side, castling, epIdx) {
    const moves = [];
    const opp = opponent(side);

    const pushMove = function (fromR, fromC, toR, toC, piece, extra) {
      const fromIdx = fromR * SIZE + fromC;
      const toIdx = toR * SIZE + toC;
      const captured = (extra && extra.isEnPassant) ? board[extra.epCaptureIdx] : board[toIdx];
      moves.push({
        side: side,
        fromR: fromR,
        fromC: fromC,
        fromIdx: fromIdx,
        toR: toR,
        toC: toC,
        toIdx: toIdx,
        piece: piece,
        pieceType: typeOf(piece),
        captured: captured,
        promotion: (extra && extra.promotion) || 0,
        castle: (extra && extra.castle) || null,
        isEnPassant: Boolean(extra && extra.isEnPassant),
        epCaptureIdx: (extra && extra.epCaptureIdx !== undefined) ? extra.epCaptureIdx : -1,
        isDoublePawnPush: Boolean(extra && extra.isDoublePawnPush)
      });
    };

    for (let idx = 0; idx < TOTAL; idx++) {
      const p = board[idx];
      if (p === EMPTY || sideOf(p) !== side) continue;
      const r = Math.floor(idx / SIZE);
      const c = idx % SIZE;
      const t = typeOf(p);

      if (t === PAWN) {
        const dir = side === WHITE ? -1 : 1;
        const startRow = side === WHITE ? 6 : 1;
        const promoRow = side === WHITE ? 0 : 7;
        const nr = r + dir;

        if (inBounds(nr, c) && board[nr * SIZE + c] === EMPTY) {
          if (nr === promoRow) {
            pushMove(r, c, nr, c, p, { promotion: QUEEN });
            pushMove(r, c, nr, c, p, { promotion: ROOK });
            pushMove(r, c, nr, c, p, { promotion: BISHOP });
            pushMove(r, c, nr, c, p, { promotion: KNIGHT });
          } else {
            pushMove(r, c, nr, c, p, null);
            const nnr = r + dir * 2;
            if (r === startRow && board[nnr * SIZE + c] === EMPTY) {
              pushMove(r, c, nnr, c, p, { isDoublePawnPush: true });
            }
          }
        }

        // Diagonal captures & en passant
        for (let dc = -1; dc <= 1; dc += 2) {
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const tIdx = nr * SIZE + nc;
          const target = board[tIdx];
          if (target !== EMPTY && sideOf(target) === opp) {
            if (nr === promoRow) {
              pushMove(r, c, nr, nc, p, { promotion: QUEEN });
              pushMove(r, c, nr, nc, p, { promotion: ROOK });
              pushMove(r, c, nr, nc, p, { promotion: BISHOP });
              pushMove(r, c, nr, nc, p, { promotion: KNIGHT });
            } else {
              pushMove(r, c, nr, nc, p, null);
            }
          } else if (epIdx !== -1 && tIdx === epIdx) {
            const epCapIdx = r * SIZE + nc;
            if (board[epCapIdx] === makePiece(opp, PAWN)) {
              pushMove(r, c, nr, nc, p, { isEnPassant: true, epCaptureIdx: epCapIdx });
            }
          }
        }
      } else if (t === KNIGHT) {
        for (let i = 0; i < KNIGHT_DELTAS.length; i++) {
          const nr = r + KNIGHT_DELTAS[i][0];
          const nc = c + KNIGHT_DELTAS[i][1];
          if (!inBounds(nr, nc)) continue;
          const target = board[nr * SIZE + nc];
          if (target === EMPTY || sideOf(target) === opp) {
            pushMove(r, c, nr, nc, p, null);
          }
        }
      } else if (t === KING) {
        for (let i = 0; i < KING_DELTAS.length; i++) {
          const nr = r + KING_DELTAS[i][0];
          const nc = c + KING_DELTAS[i][1];
          if (!inBounds(nr, nc)) continue;
          const target = board[nr * SIZE + nc];
          if (target === EMPTY || sideOf(target) === opp) {
            pushMove(r, c, nr, nc, p, null);
          }
        }

        // Castling
        if (side === WHITE && r === 7 && c === 4) {
          if ((castling & CASTLE_WK) && board[61] === EMPTY && board[62] === EMPTY && board[63] === W_ROOK) {
            if (!isSquareAttacked(board, 7, 4, BLACK) && !isSquareAttacked(board, 7, 5, BLACK) && !isSquareAttacked(board, 7, 6, BLACK)) {
              pushMove(7, 4, 7, 6, p, { castle: 'WK' });
            }
          }
          if ((castling & CASTLE_WQ) && board[59] === EMPTY && board[58] === EMPTY && board[57] === EMPTY && board[56] === W_ROOK) {
            if (!isSquareAttacked(board, 7, 4, BLACK) && !isSquareAttacked(board, 7, 3, BLACK) && !isSquareAttacked(board, 7, 2, BLACK)) {
              pushMove(7, 4, 7, 2, p, { castle: 'WQ' });
            }
          }
        } else if (side === BLACK && r === 0 && c === 4) {
          if ((castling & CASTLE_BK) && board[5] === EMPTY && board[6] === EMPTY && board[7] === B_ROOK) {
            if (!isSquareAttacked(board, 0, 4, WHITE) && !isSquareAttacked(board, 0, 5, WHITE) && !isSquareAttacked(board, 0, 6, WHITE)) {
              pushMove(0, 4, 0, 6, p, { castle: 'BK' });
            }
          }
          if ((castling & CASTLE_BQ) && board[3] === EMPTY && board[2] === EMPTY && board[1] === EMPTY && board[0] === B_ROOK) {
            if (!isSquareAttacked(board, 0, 4, WHITE) && !isSquareAttacked(board, 0, 3, WHITE) && !isSquareAttacked(board, 0, 2, WHITE)) {
              pushMove(0, 4, 0, 2, p, { castle: 'BQ' });
            }
          }
        }
      } else {
        const dirs = t === ROOK ? ORTHO_DIRS : (t === BISHOP ? DIAG_DIRS : QUEEN_DIRS);
        for (let d = 0; d < dirs.length; d++) {
          let nr = r + dirs[d][0];
          let nc = c + dirs[d][1];
          while (inBounds(nr, nc)) {
            const target = board[nr * SIZE + nc];
            if (target === EMPTY) {
              pushMove(r, c, nr, nc, p, null);
            } else {
              if (sideOf(target) === opp) pushMove(r, c, nr, nc, p, null);
              break;
            }
            nr += dirs[d][0];
            nc += dirs[d][1];
          }
        }
      }
    }

    return moves;
  }

  function generateLegalMoves(board, side, castling, epIdx) {
    const pseudo = generatePseudoMoves(board, side, castling, epIdx);
    const legal = [];
    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      const next = applyMoveToBoard(board, m);
      if (!isInCheck(next, side)) {
        legal.push(m);
      }
    }
    return legal;
  }

  /**
   * FIDE Insufficient Material Draw check:
   *   - K vs K
   *   - K+N vs K
   *   - K+B vs K
   *   - K+B vs K+B (all bishops on same square color)
   */
  function isInsufficientMaterial(board) {
    let knights = 0;
    let lightBishops = 0;
    let darkBishops = 0;

    for (let idx = 0; idx < TOTAL; idx++) {
      const p = board[idx];
      if (p === EMPTY) continue;
      const t = typeOf(p);
      if (t === KING) continue;
      if (t === PAWN || t === ROOK || t === QUEEN) return false;
      if (t === KNIGHT) {
        knights++;
        if (knights > 1) return false;
      } else if (t === BISHOP) {
        const r = Math.floor(idx / SIZE);
        const c = idx % SIZE;
        if ((r + c) % 2 === 0) lightBishops++;
        else darkBishops++;
      }
    }

    if (knights === 1 && (lightBishops + darkBishops) === 0) return true;
    if (knights === 0 && (lightBishops === 0 || darkBishops === 0)) return true;
    return false;
  }

  function positionKey(board, turn, castling, epIdx, legalMoves) {
    let epPart = '-';
    if (epIdx !== -1 && Array.isArray(legalMoves)) {
      for (let i = 0; i < legalMoves.length; i++) {
        if (legalMoves[i].isEnPassant) {
          epPart = String(epIdx);
          break;
        }
      }
    }
    return turn + ':' + castling + ':' + epPart + ':' + board.join(',');
  }

  function buildMoveNotation(move, givesCheck, isMate) {
    let s = '';
    if (move.castle === 'WK' || move.castle === 'BK') {
      s = 'O-O';
    } else if (move.castle === 'WQ' || move.castle === 'BQ') {
      s = 'O-O-O';
    } else {
      const prefix = PIECE_SAN[move.pieceType] || '';
      const cap = (move.captured !== EMPTY || move.isEnPassant) ? 'x' : '';
      const pawnFile = (move.pieceType === PAWN && cap) ? FILE_LETTERS[move.fromC] : '';
      s = prefix + pawnFile + cap + formatSquare(move.toR, move.toC);
      if (move.promotion) {
        s += '=' + (PIECE_SAN[move.promotion] || 'Q');
      }
    }
    if (isMate) s += '#';
    else if (givesCheck) s += '+';
    return s;
  }

  // ===========================================================================
  // Stateful ChessGame Controller
  // ===========================================================================

  class ChessGame {
    constructor(options) {
      const opts = options || {};
      this.allowUndo = opts.allowUndo !== undefined ? Boolean(opts.allowUndo) : true;
      this.reset();
    }

    reset() {
      this.board = createInitialBoard();
      this.turn = WHITE; // White moves first in FIDE Chess
      this.phase = 'playing'; // 'playing' | 'finished'
      this.moveNumber = 0;
      this.castling = CASTLE_ALL;
      this.epIdx = -1;
      this.halfmoveClock = 0; // 100 plies = 50-move draw
      this.captures = { [BLACK]: 0, [WHITE]: 0 };
      this.capturedPieces = { [BLACK]: [], [WHITE]: [] };
      this.lastMove = null;
      this.inCheck = false;
      this.result = null;
      this.undoStack = [];
      this.redoStack = [];
      this._legalMovesCache = generateLegalMoves(this.board, this.turn, this.castling, this.epIdx);
      this.positionCounts = {};
      const initKey = positionKey(this.board, this.turn, this.castling, this.epIdx, this._legalMovesCache);
      this.positionCounts[initKey] = 1;
    }

    getAt(r, c) {
      return this.board[r * SIZE + c];
    }

    getPieceCounts() {
      let white = 0;
      let black = 0;
      for (let i = 0; i < TOTAL; i++) {
        const s = sideOf(this.board[i]);
        if (s === WHITE) white++;
        else if (s === BLACK) black++;
      }
      return { white: white, black: black };
    }

    getLegalMoves() {
      if (this.phase !== 'playing') return [];
      if (!this._legalMovesCache) {
        this._legalMovesCache = generateLegalMoves(this.board, this.turn, this.castling, this.epIdx);
      }
      return this._legalMovesCache;
    }

    getMovesFrom(idx) {
      return this.getLegalMoves().filter(function (m) { return m.fromIdx === idx; });
    }

    canUndo() {
      return this.allowUndo && this.undoStack.length > 0;
    }

    canRedo() {
      return this.allowUndo && this.redoStack.length > 0;
    }

    _createSnapshot() {
      return {
        board: this.board.slice(),
        turn: this.turn,
        phase: this.phase,
        moveNumber: this.moveNumber,
        castling: this.castling,
        epIdx: this.epIdx,
        halfmoveClock: this.halfmoveClock,
        captures: { [BLACK]: this.captures[BLACK], [WHITE]: this.captures[WHITE] },
        capturedPieces: {
          [BLACK]: this.capturedPieces[BLACK].slice(),
          [WHITE]: this.capturedPieces[WHITE].slice()
        },
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null,
        inCheck: this.inCheck,
        result: this.result ? Object.assign({}, this.result) : null,
        positionCounts: Object.assign({}, this.positionCounts)
      };
    }

    _restoreSnapshot(snap) {
      this.board = snap.board.slice();
      this.turn = snap.turn;
      this.phase = snap.phase;
      this.moveNumber = snap.moveNumber;
      this.castling = snap.castling;
      this.epIdx = snap.epIdx;
      this.halfmoveClock = snap.halfmoveClock;
      this.captures = { [BLACK]: snap.captures[BLACK], [WHITE]: snap.captures[WHITE] };
      this.capturedPieces = {
        [BLACK]: snap.capturedPieces[BLACK].slice(),
        [WHITE]: snap.capturedPieces[WHITE].slice()
      };
      this.lastMove = snap.lastMove ? Object.assign({}, snap.lastMove) : null;
      this.inCheck = snap.inCheck;
      this.result = snap.result ? Object.assign({}, snap.result) : null;
      this.positionCounts = Object.assign({}, snap.positionCounts);
      this._legalMovesCache = this.phase === 'playing'
        ? generateLegalMoves(this.board, this.turn, this.castling, this.epIdx)
        : [];
    }

    /**
     * Play a move from `fromIdx` to `toIdx`, with optional `promotionType` (QUEEN=2, ROOK=3, BISHOP=4, KNIGHT=5).
     */
    playMove(fromIdx, toIdx, promotionType) {
      if (this.phase !== 'playing') {
        return { ok: false, reason: 'finished', message: 'Ván đấu đã kết thúc.' };
      }

      const candidates = this.getLegalMoves().filter(function (m) {
        return m.fromIdx === fromIdx && m.toIdx === toIdx;
      });

      if (candidates.length === 0) {
        const pseudo = generatePseudoMoves(this.board, this.turn, this.castling, this.epIdx);
        const leavesCheck = pseudo.some(function (m) {
          return m.fromIdx === fromIdx && m.toIdx === toIdx;
        });
        if (leavesCheck) {
          return {
            ok: false,
            reason: 'in_check',
            message: this.inCheck
              ? 'Vua đang bị chiếu — bạn phải chọn nước giải chiếu!'
              : 'Nước đi không hợp lệ vì làm Vua của bạn bị chiếu.'
          };
        }
        return { ok: false, reason: 'illegal', message: 'Nước đi không hợp lệ theo luật Cờ Vua.' };
      }

      let matched = candidates[0];
      if (candidates.length > 1) {
        const wanted = Number(promotionType) || QUEEN;
        const found = candidates.find(function (m) { return m.promotion === wanted; });
        matched = found || candidates[0];
      }

      this.undoStack.push(this._createSnapshot());
      this.redoStack = [];

      const mover = this.turn;
      this.board = applyMoveToBoard(this.board, matched);
      this.castling = updateCastlingRights(this.castling, matched);
      this.epIdx = matched.isDoublePawnPush
        ? (((matched.fromR + matched.toR) >> 1) * SIZE + matched.fromC)
        : -1;
      this.moveNumber += 1;

      const didCapture = matched.captured !== EMPTY || matched.isEnPassant;
      if (didCapture) {
        this.captures[mover] += 1;
        this.capturedPieces[mover].push(matched.captured);
      }

      if (didCapture || matched.pieceType === PAWN) {
        this.halfmoveClock = 0;
      } else {
        this.halfmoveClock += 1;
      }

      this.turn = opponent(mover);
      this.inCheck = isInCheck(this.board, this.turn);
      this._legalMovesCache = generateLegalMoves(this.board, this.turn, this.castling, this.epIdx);

      const isMate = this._legalMovesCache.length === 0 && this.inCheck;
      const san = buildMoveNotation(matched, this.inCheck, isMate);

      this.lastMove = {
        side: mover,
        fromR: matched.fromR,
        fromC: matched.fromC,
        fromIdx: matched.fromIdx,
        toR: matched.toR,
        toC: matched.toC,
        toIdx: matched.toIdx,
        piece: matched.piece,
        pieceType: matched.pieceType,
        captured: matched.captured,
        didCapture: didCapture,
        promotion: matched.promotion,
        castle: matched.castle,
        isEnPassant: matched.isEnPassant,
        givesCheck: this.inCheck,
        san: san,
        moveNumber: this.moveNumber
      };

      const key = positionKey(this.board, this.turn, this.castling, this.epIdx, this._legalMovesCache);
      this.positionCounts[key] = (this.positionCounts[key] || 0) + 1;

      // FIDE endgame checks
      if (this._legalMovesCache.length === 0) {
        this.phase = 'finished';
        if (this.inCheck) {
          this.result = {
            reason: 'checkmate',
            winner: mover,
            loser: this.turn
          };
        } else {
          this.result = {
            reason: 'stalemate_draw',
            winner: 0
          };
        }
      } else if (isInsufficientMaterial(this.board)) {
        this.phase = 'finished';
        this.result = { reason: 'insufficient_material', winner: 0 };
      } else if (this.positionCounts[key] >= 3) {
        this.phase = 'finished';
        this.result = { reason: 'repetition', winner: 0 };
      } else if (this.halfmoveClock >= 100) {
        this.phase = 'finished';
        this.result = { reason: 'chess_fifty_moves', winner: 0 };
      }

      return {
        ok: true,
        move: this.lastMove,
        captured: didCapture ? 1 : 0,
        promotion: matched.promotion,
        castle: matched.castle,
        isEnPassant: matched.isEnPassant,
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
      this.result = { reason: 'resign', winner: opponent(loser), loser: loser };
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
      this.result = { reason: 'timeout', winner: opponent(loser), loser: loser };
      return { ok: true, result: this.result };
    }

    getReplayFrames() {
      const frames = [];
      for (let i = 0; i < this.undoStack.length; i++) {
        const s = this.undoStack[i];
        frames.push({
          board: s.board.slice(),
          captures: { [BLACK]: s.captures[BLACK], [WHITE]: s.captures[WHITE] },
          turn: s.turn,
          moveNumber: s.moveNumber,
          inCheck: Boolean(s.inCheck),
          lastMove: s.lastMove ? Object.assign({}, s.lastMove) : null
        });
      }
      frames.push({
        board: this.board.slice(),
        captures: { [BLACK]: this.captures[BLACK], [WHITE]: this.captures[WHITE] },
        turn: this.turn,
        moveNumber: this.moveNumber,
        inCheck: this.inCheck,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null
      });
      return frames;
    }
  }

  global.ChessEngine = {
    SIZE,
    TOTAL,
    EMPTY,
    BLACK,
    WHITE,
    KING, QUEEN, ROOK, BISHOP, KNIGHT, PAWN,
    B_KING, B_QUEEN, B_ROOK, B_BISHOP, B_KNIGHT, B_PAWN,
    W_KING, W_QUEEN, W_ROOK, W_BISHOP, W_KNIGHT, W_PAWN,
    CASTLE_WK, CASTLE_WQ, CASTLE_BK, CASTLE_BQ, CASTLE_ALL,
    opponent,
    makePiece,
    sideOf,
    typeOf,
    inBounds,
    formatSquare,
    pieceName,
    findKingIdx,
    isSquareAttacked,
    isInCheck,
    applyMoveToBoard,
    updateCastlingRights,
    generateLegalMoves,
    isInsufficientMaterial,
    ChessGame
  };
})(window);
