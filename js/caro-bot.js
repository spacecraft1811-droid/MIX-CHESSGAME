/**
 * CaroBot — 1★ to 3★ tactical Gomoku / Vietnamese Caro AI.
 * Fast candidate pruning + pattern scoring (open 4, half-open 4, open 3, forks) + 2-ply lookahead for 3★.
 */
(function (global) {
  'use strict';

  const { EMPTY, X, O, opponent, inBounds, findWinningLine } = global.CaroEngine;

  const AXES = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];

  const LEVEL_INFO = {
    1: { stars: 1, starsText: '★☆☆', name: 'Cơ bản', description: 'Bot 1 sao: Biết chặn 4 quân và đánh cơ bản.' },
    2: { stars: 2, starsText: '★★☆', name: 'Khá', description: 'Bot 2 sao: Biết tạo nước đôi, chặn 3 mở và tấn công linh hoạt.' },
    3: { stars: 3, starsText: '★★★', name: 'Trung cấp', description: 'Bot 3 sao: Tính trước nhiều lớp, công thủ toàn diện và săn nước thắng.' }
  };

  function getLevelInfo(stars) {
    const s = Math.max(1, Math.min(3, Number(stars) || 2));
    return LEVEL_INFO[s];
  }

  function getCandidates(board, size, radius) {
    const rad = radius || 2;
    const seen = new Uint8Array(size * size);
    const list = [];
    let hasPiece = false;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (board[r * size + c] === EMPTY) continue;
        hasPiece = true;
        const rMin = Math.max(0, r - rad);
        const rMax = Math.min(size - 1, r + rad);
        const cMin = Math.max(0, c - rad);
        const cMax = Math.min(size - 1, c + rad);
        for (let nr = rMin; nr <= rMax; nr++) {
          for (let nc = cMin; nc <= cMax; nc++) {
            const idx = nr * size + nc;
            if (board[idx] === EMPTY && !seen[idx]) {
              seen[idx] = 1;
              list.push({ r: nr, c: nc, idx });
            }
          }
        }
      }
    }

    if (!hasPiece) {
      const mid = Math.floor(size / 2);
      return [{ r: mid, c: mid, idx: mid * size + mid }];
    }
    return list;
  }

  /**
   * Evaluates how strong placing `side` at empty cell `(r, c)` is along all 4 axes.
   */
  function scoreCellForSide(board, size, r, c, side, variant) {
    const opp = opponent(side);
    const blockBothRule = variant !== 'gomoku';
    let total = 0;
    let openThrees = 0;
    let fours = 0;

    for (let a = 0; a < 4; a++) {
      const dr = AXES[a][0];
      const dc = AXES[a][1];

      // Count contiguous stones + inspect 1 cell beyond each end
      let count = 1;
      let openEnds = 0;
      let oppBlocks = 0;

      // Forward
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(size, nr, nc) && board[nr * size + nc] === side) {
        count++;
        nr += dr;
        nc += dc;
      }
      if (inBounds(size, nr, nc)) {
        if (board[nr * size + nc] === EMPTY) openEnds++;
        else if (board[nr * size + nc] === opp) oppBlocks++;
      }

      // Backward
      nr = r - dr;
      nc = c - dc;
      while (inBounds(size, nr, nc) && board[nr * size + nc] === side) {
        count++;
        nr -= dr;
        nc -= dc;
      }
      if (inBounds(size, nr, nc)) {
        if (board[nr * size + nc] === EMPTY) openEnds++;
        else if (board[nr * size + nc] === opp) oppBlocks++;
      }

      if (count >= 5) {
        if (!blockBothRule || oppBlocks < 2) {
          return 1000000;
        }
        total += 5;
        continue;
      }

      if (count === 4) {
        if (openEnds === 2) {
          total += 90000;
          fours++;
        } else if (openEnds === 1 && (!blockBothRule || oppBlocks === 0)) {
          total += 12000;
          fours++;
        } else if (openEnds === 1) {
          total += 4500;
          fours++;
        }
      } else if (count === 3) {
        if (openEnds === 2) {
          total += 6500;
          openThrees++;
        } else if (openEnds === 1) {
          total += 750;
        }
      } else if (count === 2) {
        if (openEnds === 2) total += 480;
        else if (openEnds === 1) total += 90;
      } else if (count === 1) {
        if (openEnds === 2) total += 28;
      }
    }

    // Fork bonuses (double-3, 4-3, double-4)
    if (fours >= 2) total += 80000;
    else if (fours >= 1 && openThrees >= 1) total += 60000;
    else if (openThrees >= 2) total += 28000;

    // Slight preference for central control
    const mid = (size - 1) / 2;
    const dist = Math.abs(r - mid) + Math.abs(c - mid);
    total += Math.max(0, 18 - dist);

    return total;
  }

  function rankCandidates(board, size, mySide, variant, limit) {
    const opp = opponent(mySide);
    const cands = getCandidates(board, size, 2);
    const scored = new Array(cands.length);

    for (let i = 0; i < cands.length; i++) {
      const m = cands[i];
      const atk = scoreCellForSide(board, size, m.r, m.c, mySide, variant);
      const def = scoreCellForSide(board, size, m.r, m.c, opp, variant);
      // Immediate win beats immediate block; otherwise balance attack & defense
      let score;
      if (atk >= 1000000) score = 2000000;
      else if (def >= 1000000) score = 1800000;
      else score = atk * 1.06 + def * 0.96;

      scored[i] = { r: m.r, c: m.c, idx: m.idx, score, atk, def };
    }

    scored.sort(function (a, b) { return b.score - a.score; });
    return limit ? scored.slice(0, limit) : scored;
  }

  function chooseMove(game, stars) {
    if (!game || game.phase !== 'playing') return null;
    const level = Math.max(1, Math.min(3, Number(stars) || 2));
    const size = game.size;
    const variant = game.variant;
    const mySide = game.turn;
    const opp = opponent(mySide);
    const board = game.board.slice();

    const ranked = rankCandidates(board, size, mySide, variant, level === 3 ? 12 : 8);
    if (ranked.length === 0) return null;

    // Always take immediate win or block immediate loss at all levels
    if (ranked[0].atk >= 1000000 || ranked[0].def >= 1000000) {
      return { r: ranked[0].r, c: ranked[0].c };
    }

    if (level === 1) {
      // Beginner: pick among top 4 with slight randomness
      const pool = ranked.slice(0, Math.min(4, ranked.length));
      const pick = pool[Math.floor(Math.random() * pool.length)];
      return { r: pick.r, c: pick.c };
    }

    if (level === 2) {
      // Intermediate: pick top move or very close second
      if (ranked.length > 1 && ranked[1].score >= ranked[0].score * 0.94 && Math.random() < 0.25) {
        return { r: ranked[1].r, c: ranked[1].c };
      }
      return { r: ranked[0].r, c: ranked[0].c };
    }

    // Level 3: 2-ply tactical lookahead (try each of top 10 moves, see opponent's best reply)
    let bestMove = ranked[0];
    let bestVal = -Infinity;
    const topK = Math.min(10, ranked.length);

    for (let i = 0; i < topK; i++) {
      const cand = ranked[i];
      board[cand.idx] = mySide;

      if (findWinningLine(board, size, cand.r, cand.c, mySide, variant)) {
        board[cand.idx] = EMPTY;
        return { r: cand.r, c: cand.c };
      }

      const oppReplies = rankCandidates(board, size, opp, variant, 4);
      let worstForMe = cand.score;
      if (oppReplies.length > 0) {
        const oppBest = oppReplies[0];
        if (oppBest.atk >= 1000000) {
          worstForMe = -1500000;
        } else {
          // Evaluate our follow-up after opponent's strongest reply
          board[oppBest.idx] = opp;
          const myNext = rankCandidates(board, size, mySide, variant, 1);
          const followScore = myNext.length > 0 ? myNext[0].atk * 0.45 : 0;
          board[oppBest.idx] = EMPTY;
          worstForMe = cand.atk * 1.1 - oppBest.atk * 0.95 + followScore;
        }
      }

      board[cand.idx] = EMPTY;

      if (worstForMe > bestVal) {
        bestVal = worstForMe;
        bestMove = cand;
      }
    }

    return { r: bestMove.r, c: bestMove.c };
  }

  global.CaroBot = {
    getLevelInfo,
    chooseMove
  };
})(window);
