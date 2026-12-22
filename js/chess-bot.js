/**
 * ChessBot — 1★ to 3★ AI opponent for FIDE Chess (Cờ Vua).
 *   1★ (Cơ bản): Depth-2 tactical search with piece values & slight variety
 *   2★ (Khá): Depth-3 Alpha-Beta + capture quiescence + positional piece-square tables
 *   3★ (Trung cấp): Depth-4 Alpha-Beta + quiescence + MVV-LVA ordering + tapered endgame king PST
 */
(function (global) {
  'use strict';

  const {
    SIZE, TOTAL, EMPTY, BLACK, WHITE,
    KING, QUEEN, ROOK, BISHOP, KNIGHT, PAWN,
    opponent, sideOf, typeOf, isInCheck,
    applyMoveToBoard, updateCastlingRights, generateLegalMoves
  } = global.ChessEngine;

  const PIECE_VALUES = {
    [KING]: 20000,
    [QUEEN]: 920,
    [ROOK]: 500,
    [BISHOP]: 330,
    [KNIGHT]: 320,
    [PAWN]: 100
  };

  // Piece-Square Tables from WHITE's perspective (row 0 = rank 8 top, row 7 = rank 1 bottom)
  const PST_PAWN = [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    12, 12, 22, 32, 32, 22, 12, 12,
     6,  6, 12, 26, 26, 12,  6,  6,
     0,  0,  4, 22, 22,  4,  0,  0,
     4, -4, -8,  2,  2, -8, -4,  4,
     6, 10, 10,-18,-18, 10, 10,  6,
     0,  0,  0,  0,  0,  0,  0,  0
  ];

  const PST_KNIGHT = [
   -45,-35,-25,-25,-25,-25,-35,-45,
   -35,-15,  0,  4,  4,  0,-15,-35,
   -25,  4, 12, 16, 16, 12,  4,-25,
   -25,  6, 16, 22, 22, 16,  6,-25,
   -25,  4, 16, 22, 22, 16,  4,-25,
   -25,  6, 12, 16, 16, 12,  6,-25,
   -35,-15,  0,  6,  6,  0,-15,-35,
   -45,-35,-25,-25,-25,-25,-35,-45
  ];

  const PST_BISHOP = [
   -20,-10,-10,-10,-10,-10,-10,-20,
   -10,  2,  0,  0,  0,  0,  2,-10,
   -10,  4,  8, 12, 12,  8,  4,-10,
   -10,  6,  8, 14, 14,  8,  6,-10,
   -10,  4, 12, 14, 14, 12,  4,-10,
   -10, 10, 10, 12, 12, 10, 10,-10,
   -10,  8,  2,  2,  2,  2,  8,-10,
   -20,-10,-10,-10,-10,-10,-10,-20
  ];

  const PST_ROOK = [
     0,  0,  2,  4,  4,  2,  0,  0,
     8, 14, 14, 14, 14, 14, 14,  8,
    -4,  0,  0,  0,  0,  0,  0, -4,
    -4,  0,  0,  0,  0,  0,  0, -4,
    -4,  0,  0,  0,  0,  0,  0, -4,
    -4,  0,  0,  0,  0,  0,  0, -4,
    -4,  0,  0,  0,  0,  0,  0, -4,
     0,  0,  4, 10, 10,  4,  0,  0
  ];

  const PST_QUEEN = [
   -20,-10,-10, -5, -5,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  6,  6,  6,  6,  0,-10,
    -5,  0,  6,  8,  8,  6,  0, -5,
     0,  0,  6,  8,  8,  6,  0, -5,
   -10,  5,  6,  6,  6,  6,  0,-10,
   -10,  0,  4,  0,  0,  0,  0,-10,
   -20,-10,-10, -5, -5,-10,-10,-20
  ];

  const PST_KING_MID = [
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30,
   -20,-30,-30,-40,-40,-30,-30,-20,
   -10,-20,-20,-20,-20,-20,-20,-10,
    18, 20, -4, -4, -4, -4, 20, 18,
    20, 32, 12, -4,  0, 12, 32, 20
  ];

  const PST_KING_END = [
   -40,-25,-20,-15,-15,-20,-25,-40,
   -25,-10,  0,  5,  5,  0,-10,-25,
   -20,  0, 14, 18, 18, 14,  0,-20,
   -15,  5, 18, 24, 24, 18,  5,-15,
   -15,  5, 18, 24, 24, 18,  5,-15,
   -20,  0, 14, 18, 18, 14,  0,-20,
   -25,-10,  0,  5,  5,  0,-10,-25,
   -40,-25,-20,-15,-15,-20,-25,-40
  ];

  function mirrorIdx(idx) {
    const r = Math.floor(idx / SIZE);
    const c = idx % SIZE;
    return (7 - r) * SIZE + c;
  }

  function evaluateBoard(board, rootSide) {
    let whiteScore = 0;
    let blackScore = 0;
    let nonPawnMaterial = 0;
    let whiteBishops = 0;
    let blackBishops = 0;

    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      if (p === EMPTY) continue;
      const t = typeOf(p);
      if (t !== KING && t !== PAWN) nonPawnMaterial += PIECE_VALUES[t];
    }

    const isEndgame = nonPawnMaterial <= 2600;

    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      if (p === EMPTY) continue;
      const s = sideOf(p);
      const t = typeOf(p);
      const tblIdx = s === WHITE ? i : mirrorIdx(i);

      let val = PIECE_VALUES[t];
      if (t === PAWN) val += PST_PAWN[tblIdx];
      else if (t === KNIGHT) val += PST_KNIGHT[tblIdx];
      else if (t === BISHOP) {
        val += PST_BISHOP[tblIdx];
        if (s === WHITE) whiteBishops++;
        else blackBishops++;
      } else if (t === ROOK) val += PST_ROOK[tblIdx];
      else if (t === QUEEN) val += PST_QUEEN[tblIdx];
      else if (t === KING) val += isEndgame ? PST_KING_END[tblIdx] : PST_KING_MID[tblIdx];

      if (s === WHITE) whiteScore += val;
      else blackScore += val;
    }

    // Bishop pair bonus
    if (whiteBishops >= 2) whiteScore += 32;
    if (blackBishops >= 2) blackScore += 32;

    const diff = whiteScore - blackScore;
    return rootSide === WHITE ? diff : -diff;
  }

  function scoreMoveOrder(m) {
    let score = 0;
    if (m.captured !== EMPTY || m.isEnPassant) {
      const victimVal = m.isEnPassant ? PIECE_VALUES[PAWN] : (PIECE_VALUES[typeOf(m.captured)] || 100);
      const attackerVal = PIECE_VALUES[m.pieceType] || 100;
      score += 10000 + victimVal * 10 - attackerVal;
    }
    if (m.promotion) score += 8000 + (PIECE_VALUES[m.promotion] || 0);
    if (m.castle) score += 450;
    return score;
  }

  function orderMoves(moves) {
    return moves.slice().sort(function (a, b) {
      return scoreMoveOrder(b) - scoreMoveOrder(a);
    });
  }

  function nextEpIdx(move) {
    return move.isDoublePawnPush
      ? (((move.fromR + move.toR) >> 1) * SIZE + move.fromC)
      : -1;
  }

  function quiescence(board, side, castling, epIdx, alpha, beta, rootSide, qDepth) {
    const standPat = evaluateBoard(board, side);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0) return alpha;

    const legal = generateLegalMoves(board, side, castling, epIdx);
    const tactical = [];
    for (let i = 0; i < legal.length; i++) {
      const m = legal[i];
      if (m.captured !== EMPTY || m.isEnPassant || m.promotion) {
        tactical.push(m);
      }
    }
    if (tactical.length === 0) return alpha;

    const ordered = orderMoves(tactical);
    for (let i = 0; i < ordered.length; i++) {
      const m = ordered[i];
      const nextB = applyMoveToBoard(board, m);
      const nextC = updateCastlingRights(castling, m);
      const nextE = nextEpIdx(m);
      const score = -quiescence(nextB, opponent(side), nextC, nextE, -beta, -alpha, rootSide, qDepth - 1);
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function negamax(board, side, castling, epIdx, depth, alpha, beta, rootSide, ply, useQuiescence) {
    const legal = generateLegalMoves(board, side, castling, epIdx);
    if (legal.length === 0) {
      if (isInCheck(board, side)) {
        return -19000 + ply * 25; // Prefer faster checkmate
      }
      return 0; // Stalemate draw
    }

    if (depth <= 0) {
      if (useQuiescence) {
        return quiescence(board, side, castling, epIdx, alpha, beta, rootSide, 3);
      }
      return evaluateBoard(board, side);
    }

    const ordered = orderMoves(legal);
    let best = -Infinity;

    for (let i = 0; i < ordered.length; i++) {
      const m = ordered[i];
      const nextB = applyMoveToBoard(board, m);
      const nextC = updateCastlingRights(castling, m);
      const nextE = nextEpIdx(m);
      const val = -negamax(nextB, opponent(side), nextC, nextE, depth - 1, -beta, -alpha, rootSide, ply + 1, useQuiescence);
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (alpha >= beta) break;
    }

    return best;
  }

  function chooseMove(game, stars) {
    const legal = game.getLegalMoves();
    if (!legal || legal.length === 0) return null;
    if (legal.length === 1) return legal[0];

    const level = Math.max(1, Math.min(3, Number(stars) || 2));
    const rootSide = game.turn;
    const depth = level === 1 ? 2 : (level === 2 ? 3 : 4);
    const useQ = level >= 2;
    const noise = level === 1 ? 55 : (level === 2 ? 14 : 0);

    const ordered = orderMoves(legal);
    // Avoid underpromotion noise unless it somehow mates
    const filtered = ordered.filter(function (m) {
      return !m.promotion || m.promotion === QUEEN || m.promotion === KNIGHT;
    });
    const candidates = filtered.length > 0 ? filtered : ordered;

    let bestMove = candidates[0];
    let bestScore = -Infinity;
    let alpha = -Infinity;
    const beta = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const m = candidates[i];
      const nextB = applyMoveToBoard(game.board, m);
      const nextC = updateCastlingRights(game.castling, m);
      const nextE = nextEpIdx(m);

      // Avoid immediate 3-fold repetition if winning
      let repPenalty = 0;
      const rawScore = -negamax(nextB, opponent(rootSide), nextC, nextE, depth - 1, -beta, -alpha, rootSide, 1, useQ);
      if (game.positionCounts) {
        const keyPrefix = opponent(rootSide) + ':' + nextC + ':';
        const boardStr = nextB.join(',');
        if (game.positionCounts[keyPrefix + '-:' + boardStr] >= 2) {
          repPenalty = rawScore > 40 ? 120 : -40;
        }
      }

      const jitter = noise > 0 ? (Math.random() - 0.5) * noise : 0;
      const total = rawScore - repPenalty + jitter;

      if (total > bestScore) {
        bestScore = total;
        bestMove = m;
      }
      if (rawScore - repPenalty > alpha && noise === 0) {
        alpha = rawScore - repPenalty;
      }
    }

    return bestMove;
  }

  global.ChessBot = {
    chooseMove: chooseMove
  };
})(window);
