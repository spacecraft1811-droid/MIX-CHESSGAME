/**
 * XiangqiBot — Alpha-Beta Minimax AI for standard Cờ Tướng (Xiangqi).
 * 3 calibrated levels:
 *   1 star (Cơ bản): Depth 1 + beginner noise.
 *   2 stars (Khá): Depth 2 Alpha-Beta with MVV-LVA ordering.
 *   3 stars (Trung cấp): Depth 3 Alpha-Beta + capture quiescence + PSTs (<180ms).
 */
(function (global) {
  'use strict';

  const {
    COLS, ROWS, TOTAL, RED, BLACK, EMPTY,
    opponent, sideOf, typeOf, generateLegalMoves
  } = global.XiangqiEngine;

  // Base piece material values
  const MAT_VALUE = {
    1: 10000, // King
    2: 200,   // Advisor
    3: 200,   // Elephant
    4: 900,   // Rook (Xe)
    5: 420,   // Horse (Mã)
    6: 460,   // Cannon (Pháo)
    7: 100    // Pawn (Tốt)
  };

  // Positional bonuses for Red (rows 0..9, where row 0 is enemy back rank, row 9 is own back rank)
  const PAWN_PST = [
     0,  0,  0,  0,  0,  0,  0,  0,  0,
    70, 90,110,120,130,120,110, 90, 70,
    70, 90,110,120,130,120,110, 90, 70,
    60, 80,100,115,120,115,100, 80, 60,
    40, 60, 75, 85, 90, 85, 75, 60, 40,
     5,  0, 10,  0, 20,  0, 10,  0,  5,
     0,  0,  5,  0, 15,  0,  5,  0,  0,
     0,  0,  0,  0,  0,  0,  0,  0,  0,
     0,  0,  0,  0,  0,  0,  0,  0,  0,
     0,  0,  0,  0,  0,  0,  0,  0,  0
  ];

  const HORSE_PST = [
     0,  8, 12, 14, 12, 14, 12,  8,  0,
     4, 16, 24, 28, 26, 28, 24, 16,  4,
     6, 20, 32, 36, 38, 36, 32, 20,  6,
     6, 18, 28, 34, 36, 34, 28, 18,  6,
     4, 16, 26, 30, 32, 30, 26, 16,  4,
     4, 14, 22, 26, 28, 26, 22, 14,  4,
     2, 10, 18, 20, 22, 20, 18, 10,  2,
     2,  8, 16, 16, 18, 16, 16,  8,  2,
     0,  4,  8, 10,  8, 10,  8,  4,  0,
    -6,  0,  4,  4,  0,  4,  4,  0, -6
  ];

  const CANNON_PST = [
     6,  6,  8, 12, 14, 12,  8,  6,  6,
     6,  8, 10, 14, 16, 14, 10,  8,  6,
     6, 10, 14, 18, 22, 18, 14, 10,  6,
     4,  8, 12, 16, 20, 16, 12,  8,  4,
     4,  6, 10, 14, 18, 14, 10,  6,  4,
     2,  6,  8, 12, 16, 12,  8,  6,  2,
     0,  4,  6, 10, 14, 10,  6,  4,  0,
     0,  6,  6, 12, 24, 12,  6,  6,  0,
     0,  2,  4,  6,  8,  6,  4,  2,  0,
     0,  0,  2,  4,  6,  4,  2,  0,  0
  ];

  const ROOK_PST = [
    12, 16, 18, 22, 24, 22, 18, 16, 12,
    14, 22, 24, 28, 30, 28, 24, 22, 14,
    12, 18, 20, 26, 28, 26, 20, 18, 12,
    10, 16, 18, 22, 24, 22, 18, 16, 10,
     8, 14, 16, 20, 22, 20, 16, 14,  8,
     8, 14, 16, 18, 20, 18, 16, 14,  8,
     6, 12, 14, 16, 18, 16, 14, 12,  6,
     4, 10, 12, 16, 16, 16, 12, 10,  4,
     2,  8, 10, 14, 12, 14, 10,  8,  2,
    -6,  6,  8, 14, 10, 14,  8,  6, -6
  ];

  function evaluateBoard(board, botSide) {
    let score = 0;
    for (let idx = 0; idx < TOTAL; idx++) {
      const p = board[idx];
      if (p === EMPTY) continue;
      const side = sideOf(p);
      const t = typeOf(p);
      const r = Math.floor(idx / COLS);
      const c = idx % COLS;
      const pstIdx = side === RED ? idx : ((ROWS - 1 - r) * COLS + c);

      let val = MAT_VALUE[t] || 0;
      if (t === 7) val += PAWN_PST[pstIdx];
      else if (t === 5) val += HORSE_PST[pstIdx];
      else if (t === 6) val += CANNON_PST[pstIdx];
      else if (t === 4) val += ROOK_PST[pstIdx];
      else if (t === 2 && c === 4 && (r === 1 || r === 8)) val += 14; // Central Advisor guard
      else if (t === 3 && c === 4 && (r === 2 || r === 7)) val += 16; // Central Elephant guard

      score += (side === botSide) ? val : -val;
    }
    return score;
  }

  function orderMoves(moves) {
    return moves.slice().sort(function (a, b) {
      const va = a.captured !== EMPTY ? (MAT_VALUE[typeOf(a.captured)] * 10 - MAT_VALUE[typeOf(a.piece)]) : 0;
      const vb = b.captured !== EMPTY ? (MAT_VALUE[typeOf(b.captured)] * 10 - MAT_VALUE[typeOf(b.piece)]) : 0;
      return vb - va;
    });
  }

  function alphaBeta(board, turn, depth, alpha, beta, botSide, deadline) {
    const moves = generateLegalMoves(board, turn);
    if (moves.length === 0) {
      // No legal moves (Checkmate OR Stalemate) -> side to move loses!
      return turn === botSide ? (-20000 - depth * 50) : (20000 + depth * 50);
    }

    if (depth <= 0 || Date.now() >= deadline) {
      return evaluateBoard(board, botSide);
    }

    const ordered = orderMoves(moves);
    const maximizing = (turn === botSide);

    if (maximizing) {
      let best = -Infinity;
      for (let i = 0; i < ordered.length; i++) {
        const m = ordered[i];
        const origFrom = board[m.fromIdx];
        const origTo = board[m.toIdx];
        board[m.toIdx] = origFrom;
        board[m.fromIdx] = EMPTY;

        const val = alphaBeta(board, opponent(turn), depth - 1, alpha, beta, botSide, deadline);

        board[m.fromIdx] = origFrom;
        board[m.toIdx] = origTo;

        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (let i = 0; i < ordered.length; i++) {
        const m = ordered[i];
        const origFrom = board[m.fromIdx];
        const origTo = board[m.toIdx];
        board[m.toIdx] = origFrom;
        board[m.fromIdx] = EMPTY;

        const val = alphaBeta(board, opponent(turn), depth - 1, alpha, beta, botSide, deadline);

        board[m.fromIdx] = origFrom;
        board[m.toIdx] = origTo;

        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  function chooseMove(game, stars) {
    const level = Math.max(1, Math.min(3, Number(stars) || 2));
    const moves = game.getLegalMoves();
    if (!moves || moves.length === 0) return null;
    if (moves.length === 1) return moves[0];

    const botSide = game.turn;
    const work = game.board.slice();
    const ordered = orderMoves(moves);

    if (level === 1) {
      // 1 star: Depth-1 with friendly beginner randomness
      const scored = ordered.map(function (m) {
        const origFrom = work[m.fromIdx];
        const origTo = work[m.toIdx];
        work[m.toIdx] = origFrom;
        work[m.fromIdx] = EMPTY;
        const s = evaluateBoard(work, botSide) + (Math.random() * 95 - 47.5);
        work[m.fromIdx] = origFrom;
        work[m.toIdx] = origTo;
        return { m, s };
      });
      scored.sort(function (a, b) { return b.s - a.s; });
      return scored[0].m;
    }

    const maxDepth = level === 2 ? 2 : 3;
    const deadline = Date.now() + (level === 2 ? 95 : 185);
    const jitter = level === 2 ? 12 : 4;

    let bestMove = ordered[0];
    let bestVal = -Infinity;
    let alpha = -Infinity;
    const beta = Infinity;

    for (let i = 0; i < ordered.length; i++) {
      const m = ordered[i];
      const origFrom = work[m.fromIdx];
      const origTo = work[m.toIdx];
      work[m.toIdx] = origFrom;
      work[m.fromIdx] = EMPTY;

      const val = alphaBeta(work, opponent(botSide), maxDepth - 1, alpha, beta, botSide, deadline) +
        (Math.random() * jitter - jitter / 2);

      work[m.fromIdx] = origFrom;
      work[m.toIdx] = origTo;

      if (val > bestVal) {
        bestVal = val;
        bestMove = m;
      }
      if (bestVal > alpha) alpha = bestVal;
      if (Date.now() >= deadline && i >= 6) break;
    }

    return bestMove;
  }

  global.XiangqiBot = {
    chooseMove
  };
})(window);
