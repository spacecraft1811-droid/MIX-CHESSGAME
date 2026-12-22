/**
 * GoBot — Local Go (Baduk / Weiqi) AI engine with 3 calibrated difficulty levels:
 *   1 star (Cơ bản): Basic captures, eye safety, natural opening with beginner noise.
 *   2 stars (Khá): Tactical atari/capture/save, shape & cutting patterns, 1-ply blunder check.
 *   3 stars (Trung cấp): 2-ply tactical lookahead + influence/territory evaluation + guided rollouts.
 */
(function (global) {
  'use strict';

  const { EMPTY, BLACK, WHITE, opponent, getStarPoints } = global.GoEngine;

  function getNeighbors(size, idx) {
    const r = Math.floor(idx / size);
    const c = idx % size;
    const out = [];
    if (r > 0) out.push(idx - size);
    if (r < size - 1) out.push(idx + size);
    if (c > 0) out.push(idx - 1);
    if (c < size - 1) out.push(idx + 1);
    return out;
  }

  function getDiagonals(size, idx) {
    const r = Math.floor(idx / size);
    const c = idx % size;
    const out = [];
    if (r > 0 && c > 0) out.push(idx - size - 1);
    if (r > 0 && c < size - 1) out.push(idx - size + 1);
    if (r < size - 1 && c > 0) out.push(idx + size - 1);
    if (r < size - 1 && c < size - 1) out.push(idx + size + 1);
    return out;
  }

  function getGroupFast(board, size, startIdx) {
    const color = board[startIdx];
    const stones = [];
    const libs = new Set();
    if (color === EMPTY) return { color: EMPTY, stones, libs };

    const visited = new Uint8Array(size * size);
    const stack = [startIdx];
    visited[startIdx] = 1;

    while (stack.length > 0) {
      const idx = stack.pop();
      stones.push(idx);
      const r = Math.floor(idx / size);
      const c = idx % size;

      if (r > 0) {
        const n = idx - size;
        if (board[n] === EMPTY) libs.add(n);
        else if (board[n] === color && !visited[n]) { visited[n] = 1; stack.push(n); }
      }
      if (r < size - 1) {
        const n = idx + size;
        if (board[n] === EMPTY) libs.add(n);
        else if (board[n] === color && !visited[n]) { visited[n] = 1; stack.push(n); }
      }
      if (c > 0) {
        const n = idx - 1;
        if (board[n] === EMPTY) libs.add(n);
        else if (board[n] === color && !visited[n]) { visited[n] = 1; stack.push(n); }
      }
      if (c < size - 1) {
        const n = idx + 1;
        if (board[n] === EMPTY) libs.add(n);
        else if (board[n] === color && !visited[n]) { visited[n] = 1; stack.push(n); }
      }
    }
    return { color, stones, libs };
  }

  /**
   * True eye check: avoids filling our own eyes.
   */
  function isTrueEye(board, size, idx, color) {
    if (board[idx] !== EMPTY) return false;
    const neighbors = getNeighbors(size, idx);
    for (let i = 0; i < neighbors.length; i++) {
      if (board[neighbors[i]] !== color) return false;
    }

    const opp = opponent(color);
    const diags = getDiagonals(size, idx);
    let oppDiags = 0;
    for (let i = 0; i < diags.length; i++) {
      if (board[diags[i]] === opp) oppDiags++;
    }

    // On edge or corner (diags.length < 4), any enemy diagonal can falsify the eye
    if (diags.length < 4) return oppDiags === 0;
    return oppDiags <= 1;
  }

  /**
   * Lightweight board move simulator (returns null if illegal).
   */
  function simulateMove(board, size, idx, color, koPoint, ruleset, historyHashes) {
    if (board[idx] !== EMPTY) return null;
    if (koPoint !== null && koPoint === idx) return null;

    const opp = opponent(color);
    const next = board.slice();
    next[idx] = color;

    const neighbors = getNeighbors(size, idx);
    const captured = [];
    const checkedOpp = new Set();

    for (let i = 0; i < neighbors.length; i++) {
      const nIdx = neighbors[i];
      if (next[nIdx] === opp && !checkedOpp.has(nIdx)) {
        const grp = getGroupFast(next, size, nIdx);
        for (let j = 0; j < grp.stones.length; j++) checkedOpp.add(grp.stones[j]);
        if (grp.libs.size === 0) {
          for (let j = 0; j < grp.stones.length; j++) {
            captured.push(grp.stones[j]);
            next[grp.stones[j]] = EMPTY;
          }
        }
      }
    }

    const ownGroup = getGroupFast(next, size, idx);
    if (ownGroup.libs.size === 0) return null;

    if (ruleset === 'chinese' && historyHashes) {
      if (historyHashes.has(next.join(''))) return null;
    }

    let nextKo = null;
    if (captured.length === 1 && ownGroup.stones.length === 1 && ownGroup.libs.size === 1) {
      nextKo = captured[0];
    }

    return {
      board: next,
      captured,
      ownGroup,
      nextKo
    };
  }

  /**
   * Fast 2-pass influence diffusion field (+ for BLACK, - for WHITE).
   */
  function computeInfluence(board, size) {
    const total = size * size;
    let field = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      if (board[i] === BLACK) field[i] = 16;
      else if (board[i] === WHITE) field[i] = -16;
    }

    for (let pass = 0; pass < 3; pass++) {
      const next = new Float32Array(total);
      for (let idx = 0; idx < total; idx++) {
        let sum = field[idx] * 0.5;
        const r = Math.floor(idx / size);
        const c = idx % size;
        let count = 0;
        if (r > 0) { sum += field[idx - size]; count++; }
        if (r < size - 1) { sum += field[idx + size]; count++; }
        if (c > 0) { sum += field[idx - 1]; count++; }
        if (c < size - 1) { sum += field[idx + 1]; count++; }
        next[idx] = sum / (0.5 + count);
        if (board[idx] === BLACK) next[idx] = Math.max(next[idx], 14);
        else if (board[idx] === WHITE) next[idx] = Math.min(next[idx], -14);
      }
      field = next;
    }
    return field;
  }

  /**
   * Check whether a candidate intersection is deep inside already-settled own territory.
   */
  function isDeepInsideOwnTerritory(board, size, idx, color, influence) {
    const sign = color === BLACK ? 1 : -1;
    const inf = influence[idx] * sign;
    if (inf < 7.2) return false;

    const opp = opponent(color);
    const r = Math.floor(idx / size);
    const c = idx % size;
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        if (board[nr * size + nc] === opp) return false;
      }
    }
    return true;
  }

  /**
   * Precompute group map on current board for fast tactical evaluation.
   */
  function analyzeBoardGroups(board, size) {
    const total = size * size;
    const groupIdOf = new Int32Array(total).fill(-1);
    const groups = [];

    for (let i = 0; i < total; i++) {
      if (board[i] === EMPTY || groupIdOf[i] !== -1) continue;
      const g = getGroupFast(board, size, i);
      const id = groups.length;
      for (let j = 0; j < g.stones.length; j++) {
        groupIdOf[g.stones[j]] = id;
      }
      groups.push(g);
    }

    return { groupIdOf, groups };
  }

  /**
   * Check if placing color at idx creates a bad empty triangle (no enemy stone in the crook).
   */
  function createsEmptyTriangle(board, size, r, c, color) {
    const opp = opponent(color);
    const offsets = [
      [[-1, 0], [0, -1], [-1, -1]],
      [[-1, 0], [0, 1], [-1, 1]],
      [[1, 0], [0, -1], [1, -1]],
      [[1, 0], [0, 1], [1, 1]]
    ];
    for (let i = 0; i < offsets.length; i++) {
      const [a, b, diag] = offsets[i];
      const ar = r + a[0], ac = c + a[1];
      const br = r + b[0], bc = c + b[1];
      const dr = r + diag[0], dc = c + diag[1];
      if (ar < 0 || ar >= size || ac < 0 || ac >= size) continue;
      if (br < 0 || br >= size || bc < 0 || bc >= size) continue;
      const va = board[ar * size + ac];
      const vb = board[br * size + bc];
      const vd = board[dr * size + dc];
      // Case 1: two orthogonal neighbors are ours and diagonal is empty
      if (va === color && vb === color && vd === EMPTY) return true;
      // Case 2: one orthogonal + diagonal are ours, other orthogonal is empty (L-shape with empty crook)
      if (va === color && vd === color && vb === EMPTY) {
        // Only bad if no enemy stone nearby justifying the bend
        if (board[br * size + bc] !== opp) return true;
      }
      if (vb === color && vd === color && va === EMPTY) {
        if (board[ar * size + ac] !== opp) return true;
      }
    }
    return false;
  }

  /**
   * Core heuristic move evaluator for a candidate intersection.
   */
  function evaluateCandidate(game, idx, level, ctx) {
    const size = game.size;
    const board = game.board;
    const color = game.turn;
    const opp = opponent(color);
    const r = Math.floor(idx / size);
    const c = idx % size;

    // Never fill a true eye
    if (isTrueEye(board, size, idx, color)) {
      return null;
    }

    const sim = simulateMove(board, size, idx, color, game.koPoint, game.ruleset, game.historyHashes);
    if (!sim) return null;

    const { groupIdOf, groups } = ctx.analysis;
    const influence = ctx.influence;
    const moveRatio = game.moveNumber / (size * size);

    let score = 0;
    const ownLibs = sim.ownGroup.libs.size;
    const capturedCount = sim.captured.length;

    // 1. Capturing opponent stones
    if (capturedCount > 0) {
      score += 48 + capturedCount * 28;
    }

    // 2. Inspect adjacent groups BEFORE the move
    const neighbors = getNeighbors(size, idx);
    const adjOwnIds = new Set();
    const adjOppIds = new Set();

    for (let i = 0; i < neighbors.length; i++) {
      const nIdx = neighbors[i];
      const gid = groupIdOf[nIdx];
      if (gid === -1) continue;
      if (board[nIdx] === color) adjOwnIds.add(gid);
      else if (board[nIdx] === opp) adjOppIds.add(gid);
    }

    // 3. Saving friendly groups in Atari (1 liberty -> >= 2 liberties)
    let savedStones = 0;
    let connectedWeak = 0;
    adjOwnIds.forEach(function (gid) {
      const g = groups[gid];
      if (g.libs.size === 1) {
        if (ownLibs >= 2) {
          savedStones += g.stones.length;
          score += 44 + g.stones.length * 24 + (ownLibs >= 3 ? 10 : 0);
        } else if (capturedCount === 0) {
          // Extending a 1-liberty group into still 1 liberty is usually futile
          score -= 32;
        }
      } else if (g.libs.size === 2 && ownLibs >= 3) {
        connectedWeak += g.stones.length;
        score += 12 + Math.min(20, g.stones.length * 3.5);
      }
    });

    // Connecting two separate friendly groups
    if (adjOwnIds.size >= 2) {
      score += (level >= 2 ? 18 : 9) + (connectedWeak > 0 ? 12 : 0);
    }

    // 4. Attacking / putting opponent groups in Atari or reducing liberties
    let putEnemyInAtari = 0;
    let oppAttackBonus = 0;
    adjOppIds.forEach(function (gid) {
      const g = groups[gid];
      if (g.libs.size === 2) {
        // Now drops to 1 liberty (Atari!)
        putEnemyInAtari += g.stones.length;
        if (ownLibs >= 2) {
          oppAttackBonus += 24 + Math.min(48, g.stones.length * 10);
        } else {
          // Throw-in only useful if sacrificing 1 stone to falsify eye
          oppAttackBonus -= 8;
        }
      } else if (g.libs.size === 3 && ownLibs >= 2) {
        oppAttackBonus += 8 + Math.min(18, g.stones.length * 2.5);
      } else if (g.libs.size === 4 && ownLibs >= 2) {
        oppAttackBonus += 3.5;
      }
    });
    score += oppAttackBonus * (level === 1 ? 0.6 : 1.0);

    // Cutting two separate opponent groups
    if (adjOppIds.size >= 2 && ownLibs >= 2) {
      score += level >= 2 ? 20 : 8;
    }

    // 5. Self-atari penalty (critical to avoid beginner blunders at level 2 & 3)
    if (ownLibs === 1 && capturedCount === 0) {
      score -= level === 1 ? 26 : 62;
    } else if (ownLibs === 2 && adjOwnIds.size === 0 && adjOppIds.size >= 1 && capturedCount === 0) {
      score -= 4;
    }

    // 6. Avoid filling opponent's true eye unless capturing
    if (capturedCount === 0 && isTrueEye(board, size, idx, opp)) {
      score -= 40;
    }

    // 7. Avoid useless moves deep inside completely settled own territory
    if (capturedCount === 0 && savedStones === 0 && isDeepInsideOwnTerritory(board, size, idx, color, influence)) {
      score -= 55;
    }

    // 8. Local shape & contact play (level >= 2)
    if (level >= 2) {
      if (capturedCount === 0 && savedStones === 0 && createsEmptyTriangle(board, size, r, c, color)) {
        score -= 7.5;
      }

      // Bonus for tiger's mouth / diagonal defense / hane near opponent stones
      const diags = getDiagonals(size, idx);
      let ownDiags = 0;
      let oppDiags = 0;
      for (let i = 0; i < diags.length; i++) {
        if (board[diags[i]] === color) ownDiags++;
        else if (board[diags[i]] === opp) oppDiags++;
      }
      if (ownDiags >= 1 && oppDiags >= 1 && adjOwnIds.size === 0 && ownLibs >= 3) {
        score += 6.5; // Kosumi / diagonal fight
      }
      if (ownDiags === 2 && adjOwnIds.size === 0 && ownLibs >= 2) {
        score += 5.5; // Tiger's mouth / eye shape
      }
    }

    // 9. Edge line & Opening (Fuseki) sense
    const distEdge = Math.min(r, size - 1 - r, c, size - 1 - c);
    if (distEdge === 0) {
      // 1st line: generally bad unless tactical capture/save/endgame contact
      if (capturedCount === 0 && savedStones === 0 && putEnemyInAtari === 0) {
        score -= (moveRatio < 0.45 ? 18 : 6);
      }
    } else if (distEdge === 1) {
      // 2nd line: avoid in early opening unless tactical
      if (moveRatio < 0.25 && capturedCount === 0 && savedStones === 0 && adjOppIds.size === 0) {
        score -= 9;
      }
    } else if (distEdge === 2 || distEdge === 3) {
      // 3rd & 4th line: prime territory + influence lines
      if (moveRatio < 0.4) {
        score += (size === 9 && distEdge === 2) ? 9 : 7.5;
      }
    }

    // Star points & classic corner opening preference in early game
    if (game.moveNumber < (size === 9 ? 8 : size === 13 ? 14 : 22)) {
      if (ctx.starSet.has(idx)) {
        score += 11;
      }
      // Corner 3-4 / 4-3 points on 13x13 & 19x19
      if (size >= 13 && ctx.komokuSet.has(idx)) {
        score += 9.5;
      }
      // Encourage open corner play when corner quadrant is empty
      const localStones = countStonesInBox(board, size, r, c, 2);
      if (localStones === 0 && (distEdge === 2 || distEdge === 3)) {
        score += 7;
      }
    }

    // 10. Influence frontier / territory expansion (midgame & endgame)
    const sign = color === BLACK ? 1 : -1;
    const inf = influence[idx] * sign;
    // Sweet spot: contested boundary where |influence| is moderate
    if (inf > -6.5 && inf < 5.5) {
      score += (6.5 - Math.abs(inf + 0.5)) * (level >= 2 ? 1.45 : 0.8);
    } else if (inf >= 8.5 && capturedCount === 0 && savedStones === 0) {
      score -= 16;
    }

    // 11. Local responsiveness to opponent's last move (tenuki vs local fight)
    if (game.lastMove && game.lastMove.type === 'play') {
      const distLast = Math.abs(r - game.lastMove.r) + Math.abs(c - game.lastMove.c);
      if (distLast === 1) score += 4.5;
      else if (distLast === 2) score += 5.0;
      else if (distLast === 3) score += 2.5;
    }

    // Small spacing bonus on 19x19 & 13x13 to avoid clumping uselessly
    if (moveRatio < 0.35 && adjOwnIds.size >= 2 && adjOppIds.size === 0 && capturedCount === 0 && savedStones === 0) {
      score -= 6;
    }

    return { idx, r, c, score, sim, capturedCount, savedStones };
  }

  function countStonesInBox(board, size, r, c, radius) {
    let count = 0;
    const r0 = Math.max(0, r - radius);
    const r1 = Math.min(size - 1, r + radius);
    const c0 = Math.max(0, c - radius);
    const c1 = Math.min(size - 1, c + radius);
    for (let rr = r0; rr <= r1; rr++) {
      for (let cc = c0; cc <= c1; cc++) {
        if (board[rr * size + cc] !== EMPTY) count++;
      }
    }
    return count;
  }

  /**
   * 1-ply opponent tactical reply check (used by 2-star and 3-star bot).
   * Detects if playing cand leaves the bot vulnerable to immediate capture or fatal atari.
   */
  function opponentReplyPenalty(game, cand) {
    const size = game.size;
    const opp = opponent(game.turn);
    const nextBoard = cand.sim.board;
    const nextKo = cand.sim.nextKo;
    const ownGroup = cand.sim.ownGroup;

    let worstLoss = 0;

    // 1. Check if opponent can immediately capture our newly played group (e.g., 1-liberty group)
    if (ownGroup.libs.size === 1) {
      const onlyLib = ownGroup.libs.values().next().value;
      const oppSim = simulateMove(nextBoard, size, onlyLib, opp, nextKo, game.ruleset, null);
      if (oppSim && oppSim.captured.length > 0) {
        worstLoss = Math.max(worstLoss, 45 + oppSim.captured.length * 26);
      }
    }

    // 2. Check if opponent can atari our new group when it has 2 liberties and only 1 stone
    if (ownGroup.libs.size === 2) {
      ownGroup.libs.forEach(function (libIdx) {
        const oppSim = simulateMove(nextBoard, size, libIdx, opp, nextKo, game.ruleset, null);
        if (oppSim && oppSim.ownGroup.libs.size >= 2) {
          // Check if our group can escape from the remaining liberty
          const remLib = Array.from(ownGroup.libs).find(function (x) { return x !== libIdx; });
          const escapeSim = simulateMove(oppSim.board, size, remLib, game.turn, oppSim.nextKo, game.ruleset, null);
          if (!escapeSim || escapeSim.ownGroup.libs.size <= 1) {
            worstLoss = Math.max(worstLoss, 24 + ownGroup.stones.length * 14);
          }
        }
      });
    }

    // 3. Check local tactical urgency: did we ignore a huge enemy capture nearby?
    const oppNeighbors = getNeighbors(size, cand.idx);
    for (let i = 0; i < oppNeighbors.length; i++) {
      const n = oppNeighbors[i];
      if (nextBoard[n] === opp) {
        const oppGrp = getGroupFast(nextBoard, size, n);
        if (oppGrp.libs.size === 1) {
          // Opponent could capture our adjacent stone? Already covered if connected; check if opp can escape easily
          const esc = oppGrp.libs.values().next().value;
          const escSim = simulateMove(nextBoard, size, esc, opp, nextKo, game.ruleset, null);
          if (escSim && escSim.captured.length > 0) {
            worstLoss = Math.max(worstLoss, 30 + escSim.captured.length * 20);
          }
        }
      }
    }

    return worstLoss;
  }

  /**
   * Fast guided random rollout from a board position (used by 3-star bot on 9x9 & 13x13,
   * and bounded-depth tactical rollouts on 19x19) to estimate win probability.
   */
  function runGuidedPlayout(startBoard, size, startTurn, startKo, komi, botColor, maxPlies) {
    const total = size * size;
    const board = startBoard.slice();
    let turn = startTurn;
    let ko = startKo;
    let passes = 0;

    // Track empty cells list for fast sampling
    const empties = [];
    for (let i = 0; i < total; i++) {
      if (board[i] === EMPTY) empties.push(i);
    }

    let lastIdx = -1;

    for (let ply = 0; ply < maxPlies && passes < 2 && empties.length > 0; ply++) {
      let chosen = -1;

      // 45% of the time, try a quick local tactical response near last move
      if (lastIdx !== -1 && Math.random() < 0.45) {
        const local = getNeighbors(size, lastIdx).concat(getDiagonals(size, lastIdx));
        for (let k = local.length - 1; k > 0; k--) {
          const j = Math.floor(Math.random() * (k + 1));
          const tmp = local[k]; local[k] = local[j]; local[j] = tmp;
        }
        for (let i = 0; i < local.length; i++) {
          const candIdx = local[i];
          if (board[candIdx] !== EMPTY || candIdx === ko) continue;
          if (isTrueEye(board, size, candIdx, turn)) continue;
          const sim = simulateMove(board, size, candIdx, turn, ko, 'japanese', null);
          if (sim && (sim.captured.length > 0 || sim.ownGroup.libs.size >= 2)) {
            chosen = candIdx;
            applyPlayoutSim(board, sim, empties);
            ko = sim.nextKo;
            break;
          }
        }
      }

      // Otherwise sample from empty intersections
      if (chosen === -1) {
        const tries = Math.min(empties.length, 18);
        for (let t = 0; t < tries; t++) {
          const pickPos = Math.floor(Math.random() * empties.length);
          const candIdx = empties[pickPos];
          if (board[candIdx] !== EMPTY) {
            empties[pickPos] = empties[empties.length - 1];
            empties.pop();
            continue;
          }
          if (candIdx === ko || isTrueEye(board, size, candIdx, turn)) continue;
          const sim = simulateMove(board, size, candIdx, turn, ko, 'japanese', null);
          if (!sim) continue;
          if (sim.ownGroup.libs.size === 1 && sim.captured.length === 0) continue;

          chosen = candIdx;
          applyPlayoutSim(board, sim, empties);
          ko = sim.nextKo;
          break;
        }
      }

      if (chosen === -1) {
        passes++;
        ko = null;
      } else {
        passes = 0;
        lastIdx = chosen;
      }
      turn = opponent(turn);
    }

    // Fast Chinese-style area score approximation (matches winner closely for both rulesets!)
    let blackArea = 0;
    let whiteArea = komi;
    for (let i = 0; i < total; i++) {
      const v = board[i];
      if (v === BLACK) {
        blackArea++;
      } else if (v === WHITE) {
        whiteArea++;
      } else {
        const ns = getNeighbors(size, i);
        let bTouch = false;
        let wTouch = false;
        for (let k = 0; k < ns.length; k++) {
          if (board[ns[k]] === BLACK) bTouch = true;
          else if (board[ns[k]] === WHITE) wTouch = true;
        }
        if (bTouch && !wTouch) blackArea++;
        else if (wTouch && !bTouch) whiteArea++;
      }
    }

    const diff = botColor === BLACK ? (blackArea - whiteArea) : (whiteArea - blackArea);
    return diff > 0 ? 1 : 0;
  }

  function applyPlayoutSim(board, sim, empties) {
    for (let i = 0; i < board.length; i++) {
      board[i] = sim.board[i];
    }
    for (let i = 0; i < sim.captured.length; i++) {
      empties.push(sim.captured[i]);
    }
  }

  /**
   * Build opening reference sets (Hoshi & Komoku).
   */
  function buildOpeningSets(size) {
    const starSet = new Set();
    const stars = getStarPoints(size);
    for (let i = 0; i < stars.length; i++) {
      starSet.add(stars[i][0] * size + stars[i][1]);
    }

    const komokuSet = new Set();
    if (size >= 13) {
      const kCoords = [
        [2, 3], [3, 2],
        [2, size - 4], [3, size - 3],
        [size - 3, 3], [size - 4, 2],
        [size - 3, size - 4], [size - 4, size - 3]
      ];
      for (let i = 0; i < kCoords.length; i++) {
        komokuSet.add(kCoords[i][0] * size + kCoords[i][1]);
      }
    }

    return { starSet, komokuSet };
  }

  /**
   * Main entry point: choose the Bot's move for the current game state.
   * @param {GoEngine.GoGame} game
   * @param {number} stars  1 (Basic), 2 (Good), or 3 (Intermediate)
   * @returns {{ type: 'play', r: number, c: number } | { type: 'pass' }}
   */
  function chooseMove(game, stars) {
    const level = Math.max(1, Math.min(3, Number(stars) || 2));
    const size = game.size;
    const total = size * size;
    const board = game.board;
    const botColor = game.turn;

    const analysis = analyzeBoardGroups(board, size);
    const influence = computeInfluence(board, size);
    const { starSet, komokuSet } = buildOpeningSets(size);
    const ctx = { analysis, influence, starSet, komokuSet };

    const candidates = [];
    for (let idx = 0; idx < total; idx++) {
      if (board[idx] !== EMPTY) continue;
      const ev = evaluateCandidate(game, idx, level, ctx);
      if (ev) candidates.push(ev);
    }

    if (candidates.length === 0) {
      return { type: 'pass' };
    }

    candidates.sort(function (a, b) { return b.score - a.score; });

    // Decide whether to pass when no beneficial move exists
    const opponentJustPassed = game.lastMove && game.lastMove.type === 'pass';
    const passThreshold = opponentJustPassed ? 6.0 : -6.0;
    if (candidates[0].score < passThreshold && game.moveNumber >= size) {
      return { type: 'pass' };
    }

    // -----------------------------------------------------------------------
    // Level 1 (★☆☆ Cơ bản): Plays natural Go moves with soft beginner randomness
    // -----------------------------------------------------------------------
    if (level === 1) {
      const poolSize = Math.min(candidates.length, 7);
      const topScore = candidates[0].score;
      const pool = [];
      for (let i = 0; i < poolSize; i++) {
        if (candidates[i].score >= topScore - 18) {
          pool.push(candidates[i]);
        }
      }
      // Weighted pick favoring stronger moves while still feeling beginner-friendly
      let weightSum = 0;
      const weights = pool.map(function (item, i) {
        const w = Math.max(1, (pool.length - i) * 2 + (item.score - (topScore - 20)) * 0.25);
        weightSum += w;
        return w;
      });
      let pick = Math.random() * weightSum;
      for (let i = 0; i < pool.length; i++) {
        pick -= weights[i];
        if (pick <= 0) {
          return { type: 'play', r: pool[i].r, c: pool[i].c };
        }
      }
      return { type: 'play', r: pool[0].r, c: pool[0].c };
    }

    // -----------------------------------------------------------------------
    // Level 2 (★★☆ Khá): 1-ply tactical verification on top 12 candidates
    // -----------------------------------------------------------------------
    if (level === 2) {
      const checkCount = Math.min(candidates.length, 12);
      const refined = [];
      for (let i = 0; i < checkCount; i++) {
        const c = candidates[i];
        const penalty = opponentReplyPenalty(game, c);
        refined.push({
          cand: c,
          finalScore: c.score - penalty + (Math.random() * 2.4 - 1.2)
        });
      }
      refined.sort(function (a, b) { return b.finalScore - a.finalScore; });

      if (refined[0].finalScore < passThreshold && game.moveNumber >= size) {
        return { type: 'pass' };
      }

      // Slight variety among near-tied best moves in the opening
      if (refined.length >= 2 && game.moveNumber < 8 && refined[0].finalScore - refined[1].finalScore < 2.2) {
        const chosen = Math.random() < 0.65 ? refined[0].cand : refined[1].cand;
        return { type: 'play', r: chosen.r, c: chosen.c };
      }

      return { type: 'play', r: refined[0].cand.r, c: refined[0].cand.c };
    }

    // -----------------------------------------------------------------------
    // Level 3 (★★★ Trung cấp): 2-ply tactical check + time-budgeted guided rollouts
    // -----------------------------------------------------------------------
    const topK = Math.min(candidates.length, size === 9 ? 14 : size === 13 ? 12 : 10);
    const shortlisted = [];
    for (let i = 0; i < topK; i++) {
      const c = candidates[i];
      const penalty = opponentReplyPenalty(game, c);
      shortlisted.push({
        cand: c,
        tacticalScore: c.score - penalty,
        wins: 0,
        sims: 0
      });
    }

    shortlisted.sort(function (a, b) { return b.tacticalScore - a.tacticalScore; });

    // If there is an overwhelming urgent tactical move (e.g., big capture or saving big group), play it decisively
    if (shortlisted.length >= 2 && shortlisted[0].tacticalScore - shortlisted[1].tacticalScore >= 36) {
      return { type: 'play', r: shortlisted[0].cand.r, c: shortlisted[0].cand.c };
    }

    // Run time-bounded guided playouts to evaluate whole-board strength (max 150ms)
    const deadline = Date.now() + 150;
    const playoutPlies = size === 9 ? 54 : size === 13 ? 64 : 48;
    const maxRounds = size === 9 ? 26 : size === 13 ? 16 : 8;
    const rolloutCandidates = shortlisted.slice(0, Math.min(shortlisted.length, 8));

    for (let round = 0; round < maxRounds; round++) {
      if (Date.now() >= deadline) break;
      for (let i = 0; i < rolloutCandidates.length; i++) {
        if (Date.now() >= deadline) break;
        const item = rolloutCandidates[i];
        const win = runGuidedPlayout(
          item.cand.sim.board,
          size,
          opponent(botColor),
          item.cand.sim.nextKo,
          game.komi,
          botColor,
          playoutPlies
        );
        item.wins += win;
        item.sims += 1;
      }
    }

    // Blend tactical score with Monte-Carlo winrate (stronger rollout weight on 9x9/13x13)
    const mcWeight = size === 9 ? 28 : size === 13 ? 20 : 12;
    let best = rolloutCandidates[0];
    let bestCombined = -Infinity;

    for (let i = 0; i < rolloutCandidates.length; i++) {
      const item = rolloutCandidates[i];
      const winRate = item.sims > 0 ? (item.wins / item.sims) : 0.5;
      const combined = item.tacticalScore + (winRate - 0.5) * mcWeight;
      if (combined > bestCombined) {
        bestCombined = combined;
        best = item;
      }
    }

    if (best.tacticalScore < passThreshold && game.moveNumber >= size) {
      return { type: 'pass' };
    }

    return { type: 'play', r: best.cand.r, c: best.cand.c };
  }

  global.GoBot = {
    LEVELS: {
      1: { stars: 1, name: 'Cơ bản', starsText: '★☆☆', desc: 'Dễ chơi, phù hợp người mới làm quen' },
      2: { stars: 2, name: 'Khá', starsText: '★★☆', desc: 'Biết ăn quân, cứu Atari và tạo hình tốt' },
      3: { stars: 3, name: 'Trung cấp', starsText: '★★★', desc: 'Đọc chiến thuật, đánh giá lãnh thổ sâu' }
    },
    chooseMove
  };
})(window);
