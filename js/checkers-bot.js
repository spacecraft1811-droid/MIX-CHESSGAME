/**
 * CheckersBot — Alpha-Beta Minimax AI for standard 10x10 (FMJD) and 8x8 Checkers.
 * 3 calibrated levels:
 *   1 star (Cơ bản): Shallow evaluation with beginner noise.
 *   2 stars (Khá): Depth-3 Alpha-Beta tactical search.
 *   3 stars (Trung cấp): Depth-5 Alpha-Beta with move ordering & time budget (<160ms).
 */
(function (global) {
  'use strict';

  const {
    EMPTY, DARK_MAN, DARK_KING, LIGHT_MAN, LIGHT_KING,
    DARK, LIGHT, opponent, generateLegalMoves, applyMoveToBoard
  } = global.CheckersEngine;

  function evaluateBoard(board, size, variant, botSide) {
    const kingVal = variant.flyingKing ? 330 : 210;
    const manVal = 100;
    const mid = (size - 1) / 2;

    let score = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const p = board[r * size + c];
        if (p === EMPTY) continue;

        const isDark = (p === DARK_MAN || p === DARK_KING);
        const sign = (isDark ? DARK : LIGHT) === botSide ? 1 : -1;
        const centerBonus = Math.max(0, 3.2 - Math.abs(c - mid)) * 3.5;

        if (p === DARK_KING || p === LIGHT_KING) {
          score += sign * (kingVal + centerBonus * 1.4);
        } else {
          // Advancement bonus toward promotion row
          const progress = isDark ? r : (size - 1 - r);
          // Back-rank guard bonus (keeps opponent from promoting easily)
          const backRank = (isDark && r === 0) || (!isDark && r === size - 1) ? 14 : 0;
          // Edge penalty slightly for men unless defending
          const edgePenalty = (c === 0 || c === size - 1) ? -3 : 0;
          score += sign * (manVal + progress * 4.5 + centerBonus + backRank + edgePenalty);
        }
      }
    }
    return score;
  }

  function orderMoves(moves) {
    return moves.slice().sort(function (a, b) {
      const sa = (a.captured.length * 40) + (a.promotes ? 30 : 0);
      const sb = (b.captured.length * 40) + (b.promotes ? 30 : 0);
      return sb - sa;
    });
  }

  function alphaBeta(board, size, variant, turn, depth, alpha, beta, botSide, deadline) {
    const moves = generateLegalMoves(board, size, variant, turn);
    if (moves.length === 0) {
      // Side to move has no legal moves -> loses!
      return turn === botSide ? (-10000 - depth * 10) : (10000 + depth * 10);
    }

    if (depth <= 0 || Date.now() >= deadline) {
      return evaluateBoard(board, size, variant, botSide);
    }

    const ordered = orderMoves(moves);
    const maximizing = (turn === botSide);

    if (maximizing) {
      let best = -Infinity;
      for (let i = 0; i < ordered.length; i++) {
        const nextBoard = applyMoveToBoard(board, ordered[i], turn);
        const val = alphaBeta(nextBoard, size, variant, opponent(turn), depth - 1, alpha, beta, botSide, deadline);
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (let i = 0; i < ordered.length; i++) {
        const nextBoard = applyMoveToBoard(board, ordered[i], turn);
        const val = alphaBeta(nextBoard, size, variant, opponent(turn), depth - 1, alpha, beta, botSide, deadline);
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
    const size = game.size;
    const variant = game.variant;
    const ordered = orderMoves(moves);

    if (level === 1) {
      // 1 star: Depth-1 greedy with friendly beginner randomness
      const scored = ordered.map(function (m) {
        const nb = applyMoveToBoard(game.board, m, botSide);
        return {
          move: m,
          score: evaluateBoard(nb, size, variant, botSide) + (Math.random() * 55 - 27.5)
        };
      });
      scored.sort(function (a, b) { return b.score - a.score; });
      return scored[0].move;
    }

    const maxDepth = level === 2 ? 3 : 5;
    const deadline = Date.now() + (level === 2 ? 90 : 170);
    const jitter = level === 2 ? 8 : 2;

    let bestMove = ordered[0];
    let bestVal = -Infinity;

    for (let i = 0; i < ordered.length; i++) {
      const m = ordered[i];
      const nextBoard = applyMoveToBoard(game.board, m, botSide);
      const val = alphaBeta(
        nextBoard,
        size,
        variant,
        opponent(botSide),
        maxDepth - 1,
        -Infinity,
        Infinity,
        botSide,
        deadline
      ) + (Math.random() * jitter - jitter / 2);

      if (val > bestVal) {
        bestVal = val;
        bestMove = m;
      }
    }

    return bestMove;
  }

  global.CheckersBot = {
    chooseMove
  };
})(window);
