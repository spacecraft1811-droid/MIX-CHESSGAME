/**
 * CommanderBot — 1★ to 3★ tactical Alpha-Beta AI for Vietnamese Commander Chess (Cờ Tư Lệnh).
 */
(function (global) {
  'use strict';

  const {
    COLS, ROWS, TOTAL, RED, BLUE, T_CMD, UNIT_META,
    opponent, generateLegalMoves, applyMoveToBoard
  } = global.CommanderEngine;

  function evaluateBoard(board, botSide) {
    let score = 0;
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      if (!p) continue;
      const meta = UNIT_META[p.type];
      const base = meta ? meta.value : 150;
      const heroBonus = p.heroic ? 110 : 0;

      const r = Math.floor(i / COLS);
      const c = i % COLS;
      // Forward advancement bonus toward enemy half
      const adv = p.type === T_CMD ? 0 : (p.side === RED ? (ROWS - 1 - r) * 4 : r * 4);
      const centerBonus = Math.max(0, 4 - Math.abs(c - 6)) * 3;
      const total = base + heroBonus + adv + centerBonus;

      score += p.side === botSide ? total : -total;
    }
    return score;
  }

  function orderMoves(moves) {
    return moves.slice().sort(function (a, b) {
      const capVal = function (m) {
        if (!m.captured) return 0;
        const target = UNIT_META[m.captured.type] ? UNIT_META[m.captured.type].value : 100;
        const selfLoss = m.trade && UNIT_META[m.piece.type] ? UNIT_META[m.piece.type].value * 0.95 : 0;
        return target - selfLoss + (m.stayInPlace ? 40 : 0);
      };
      return capVal(b) - capVal(a);
    });
  }

  function alphaBeta(board, turn, depth, alpha, beta, botSide, deadline) {
    const moves = generateLegalMoves(board, turn);
    if (moves.length === 0) {
      return turn === botSide ? (-20000 - depth * 10) : (20000 + depth * 10);
    }
    if (depth <= 0 || Date.now() >= deadline) {
      return evaluateBoard(board, botSide);
    }

    const ordered = orderMoves(moves).slice(0, 18);
    const maximizing = turn === botSide;

    if (maximizing) {
      let best = -Infinity;
      for (let i = 0; i < ordered.length; i++) {
        const mv = ordered[i];
        if (mv.captured && mv.captured.type === T_CMD) return 25000 + depth * 10;
        const next = applyMoveToBoard(board, mv);
        const val = alphaBeta(next, opponent(turn), depth - 1, alpha, beta, botSide, deadline);
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (let i = 0; i < ordered.length; i++) {
        const mv = ordered[i];
        if (mv.captured && mv.captured.type === T_CMD) return -25000 - depth * 10;
        const next = applyMoveToBoard(board, mv);
        const val = alphaBeta(next, opponent(turn), depth - 1, alpha, beta, botSide, deadline);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  function chooseMove(game, stars) {
    if (!game || game.phase !== 'playing') return null;
    const moves = game.getLegalMoves();
    if (!moves || moves.length === 0) return null;
    if (moves.length === 1) return moves[0];

    const level = Math.max(1, Math.min(3, Number(stars) || 2));
    const botSide = game.turn;
    const ordered = orderMoves(moves);

    // Immediate Commander capture
    for (let i = 0; i < ordered.length; i++) {
      if (ordered[i].captured && ordered[i].captured.type === T_CMD) return ordered[i];
    }

    if (level === 1) {
      const scored = ordered.slice(0, 20).map(function (mv) {
        const next = applyMoveToBoard(game.board, mv);
        return { mv, val: evaluateBoard(next, botSide) + (Math.random() - 0.5) * 220 };
      });
      scored.sort(function (a, b) { return b.val - a.val; });
      return scored[0].mv;
    }

    const depth = level === 3 ? 2 : 1;
    const budgetMs = level === 3 ? 130 : 60;
    const deadline = Date.now() + budgetMs;
    const pool = ordered.slice(0, level === 3 ? 22 : 18);

    let bestMove = pool[0];
    let bestVal = -Infinity;

    for (let i = 0; i < pool.length; i++) {
      const mv = pool[i];
      const next = applyMoveToBoard(game.board, mv);
      let val = alphaBeta(next, opponent(botSide), depth - 1, -Infinity, Infinity, botSide, deadline);
      if (level === 2) val += (Math.random() - 0.5) * 18;
      if (val > bestVal) {
        bestVal = val;
        bestMove = mv;
      }
      if (Date.now() >= deadline) break;
    }

    return bestMove;
  }

  global.CommanderBot = {
    chooseMove
  };
})(window);
