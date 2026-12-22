/**
 * ShogiEngine — Official Japanese Shogi (将棋) rules engine.
 * Reference: Japan Shogi Association (JSA) standard rules.
 *
 * Board: 9x9 grid.
 *   - r = 0..8 (top rank 'a' / 一 to bottom rank 'i' / 九)
 *   - c = 0..8 (left file '9' to right file '1')
 * Sides:
 *   - SENTE (1, 先手 / ☗): bottom, moves upward (dr < 0), moves first.
 *   - GOTE  (2, 後手 / ☖): top, moves downward (dr > 0), moves second.
 *
 * Rules implemented:
 *   - Exact movement for K, R, +R, B, +B, G, S, +S, N, +N, L, +L, P, +P.
 *   - Promotion zone (rows 0..2 for Sente, 6..8 for Gote); optional when entering/moving within/leaving;
 *     mandatory for P/L on last rank and N on last 2 ranks.
 *   - Drops (打ち) from hand (mochigoma); captured promoted pieces revert to base type.
 *   - All 3 drop restrictions:
 *       1. No dead-end drop (行き所のない駒)
 *       2. Nifu (二歩 — no two unpromoted pawns of same side on same file)
 *       3. Uchifuzume (打ち歩詰め — no pawn drop delivering immediate checkmate)
 *   - Check, Checkmate (詰み), Stalemate (loss), Sennichite (4-fold repetition draw).
 */
(function (global) {
  'use strict';

  const SIZE = 9;
  const TOTAL = 81;

  const EMPTY = 0;
  const SENTE = 1; // 先手 ☗ (Bottom, moves first)
  const GOTE  = 2; // 後手 ☖ (Top, moves second)

  // Base piece types
  const K = 'K'; // 玉/王 (King)
  const R = 'R'; // 飛 (Rook)
  const B = 'B'; // 角 (Bishop)
  const G = 'G'; // 金 (Gold)
  const S = 'S'; // 銀 (Silver)
  const N = 'N'; // 桂 (Knight)
  const L = 'L'; // 香 (Lance)
  const P = 'P'; // 歩 (Pawn)

  const HAND_ORDER = [R, B, G, S, N, L, P];
  const PROMOTABLE = new Set([R, B, S, N, L, P]);

  const PIECE_INFO = {
    K:     { name: 'Vua',       jpSente: '玉', jpGote: '王', value: 10000 },
    R:     { name: 'Xe',        jp: '飛', value: 950 },
    '+R':  { name: 'Long (Xe+)',jp: '龍', value: 1250 },
    B:     { name: 'Tượng',     jp: '角', value: 850 },
    '+B':  { name: 'Mã (Tượng+)',jp: '馬', value: 1150 },
    G:     { name: 'Kim',       jp: '金', value: 540 },
    S:     { name: 'Ngân',      jp: '銀', value: 490 },
    '+S':  { name: 'Toàn (Ngân+)',jp: '全', value: 540 },
    N:     { name: 'Quế',       jp: '桂', value: 330 },
    '+N':  { name: 'Khuê (Quế+)',jp: '圭', value: 530 },
    L:     { name: 'Hương',     jp: '香', value: 300 },
    '+L':  { name: 'Hạnh (Hương+)',jp: '杏', value: 520 },
    P:     { name: 'Tốt',       jp: '歩', value: 100 },
    '+P':  { name: 'Tokin',     jp: 'と', value: 510 }
  };

  const RANK_LETTERS = 'abcdefghi';
  const FILE_NUMS = ['9', '8', '7', '6', '5', '4', '3', '2', '1'];

  // Gold movement deltas (for Sente moving upward, dy = -1 is forward)
  const GOLD_DELTAS = [[-1, 0], [-1, -1], [-1, 1], [0, -1], [0, 1], [1, 0]];
  const SILVER_DELTAS = [[-1, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ALL8 = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  function opponent(side) {
    return side === SENTE ? GOTE : SENTE;
  }

  function inBounds(r, c) {
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
  }

  function coordStr(r, c) {
    if (!inBounds(r, c)) return '—';
    return FILE_NUMS[c] + RANK_LETTERS[r];
  }

  function isPromoZone(side, r) {
    return side === SENTE ? (r <= 2) : (r >= 6);
  }

  function mustPromote(side, type, toR) {
    if (type === P || type === L) {
      return side === SENTE ? toR === 0 : toR === 8;
    }
    if (type === N) {
      return side === SENTE ? toR <= 1 : toR >= 7;
    }
    return false;
  }

  function canDropAt(side, type, r) {
    if (type === P || type === L) {
      return side === SENTE ? r >= 1 : r <= 7;
    }
    if (type === N) {
      return side === SENTE ? r >= 2 : r <= 6;
    }
    return true;
  }

  function pieceLabel(piece) {
    if (!piece) return '';
    if (piece.promoted) {
      const info = PIECE_INFO['+' + piece.type];
      return info ? info.jp : piece.type;
    }
    if (piece.type === K) return piece.side === SENTE ? '玉' : '王';
    const info = PIECE_INFO[piece.type];
    return info ? info.jp : piece.type;
  }

  function pieceName(type, promoted) {
    const key = promoted ? ('+' + type) : type;
    return (PIECE_INFO[key] && PIECE_INFO[key].name) || type;
  }

  function cloneBoard(board) {
    const out = new Array(TOTAL);
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      out[i] = p ? { side: p.side, type: p.type, promoted: p.promoted } : null;
    }
    return out;
  }

  function cloneHands(hands) {
    return {
      [SENTE]: Object.assign({}, hands[SENTE]),
      [GOTE]: Object.assign({}, hands[GOTE])
    };
  }

  function emptyHand() {
    return { R: 0, B: 0, G: 0, S: 0, N: 0, L: 0, P: 0 };
  }

  function createInitialState() {
    const board = new Array(TOTAL).fill(null);
    const back = [L, N, S, G, K, G, S, N, L];
    for (let c = 0; c < SIZE; c++) {
      // Gote (top)
      board[0 * SIZE + c] = { side: GOTE, type: back[c], promoted: false };
      board[2 * SIZE + c] = { side: GOTE, type: P, promoted: false };
      // Sente (bottom)
      board[8 * SIZE + c] = { side: SENTE, type: back[c], promoted: false };
      board[6 * SIZE + c] = { side: SENTE, type: P, promoted: false };
    }
    // Gote Rook (8b -> r=1,c=1) & Bishop (2b -> r=1,c=7)
    board[1 * SIZE + 1] = { side: GOTE, type: R, promoted: false };
    board[1 * SIZE + 7] = { side: GOTE, type: B, promoted: false };
    // Sente Bishop (8h -> r=7,c=1) & Rook (2h -> r=7,c=7)
    board[7 * SIZE + 1] = { side: SENTE, type: B, promoted: false };
    board[7 * SIZE + 7] = { side: SENTE, type: R, promoted: false };

    return {
      board,
      hands: { [SENTE]: emptyHand(), [GOTE]: emptyHand() }
    };
  }

  function findKingIdx(board, side) {
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      if (p && p.side === side && p.type === K) return i;
    }
    return -1;
  }

  function generateRawTargets(board, idx) {
    const p = board[idx];
    if (!p) return [];
    const r = Math.floor(idx / SIZE);
    const c = idx % SIZE;
    const dir = p.side === SENTE ? -1 : 1; // forward row delta
    const out = [];

    function pushStep(nr, nc) {
      if (!inBounds(nr, nc)) return;
      const t = board[nr * SIZE + nc];
      if (t && t.side === p.side) return;
      out.push(nr * SIZE + nc);
    }

    function pushSlide(dr, dc) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const t = board[nr * SIZE + nc];
        if (!t) {
          out.push(nr * SIZE + nc);
        } else {
          if (t.side !== p.side) out.push(nr * SIZE + nc);
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    if (p.promoted) {
      if (p.type === R) {
        // Dragon: Rook slide + 1-step diag
        for (let i = 0; i < 4; i++) pushSlide(ORTHO[i][0], ORTHO[i][1]);
        for (let i = 0; i < 4; i++) pushStep(r + DIAG[i][0], c + DIAG[i][1]);
        return out;
      }
      if (p.type === B) {
        // Horse: Bishop slide + 1-step ortho
        for (let i = 0; i < 4; i++) pushSlide(DIAG[i][0], DIAG[i][1]);
        for (let i = 0; i < 4; i++) pushStep(r + ORTHO[i][0], c + ORTHO[i][1]);
        return out;
      }
      // +S, +N, +L, +P all move like Gold!
      for (let i = 0; i < GOLD_DELTAS.length; i++) {
        pushStep(r + GOLD_DELTAS[i][0] * (-dir), c + GOLD_DELTAS[i][1]);
      }
      return out;
    }

    switch (p.type) {
      case K:
        for (let i = 0; i < ALL8.length; i++) pushStep(r + ALL8[i][0], c + ALL8[i][1]);
        break;
      case R:
        for (let i = 0; i < 4; i++) pushSlide(ORTHO[i][0], ORTHO[i][1]);
        break;
      case B:
        for (let i = 0; i < 4; i++) pushSlide(DIAG[i][0], DIAG[i][1]);
        break;
      case G:
        for (let i = 0; i < GOLD_DELTAS.length; i++) {
          pushStep(r + GOLD_DELTAS[i][0] * (-dir), c + GOLD_DELTAS[i][1]);
        }
        break;
      case S:
        for (let i = 0; i < SILVER_DELTAS.length; i++) {
          pushStep(r + SILVER_DELTAS[i][0] * (-dir), c + SILVER_DELTAS[i][1]);
        }
        break;
      case N:
        pushStep(r + 2 * dir, c - 1);
        pushStep(r + 2 * dir, c + 1);
        break;
      case L:
        pushSlide(dir, 0);
        break;
      case P:
        pushStep(r + dir, c);
        break;
    }
    return out;
  }

  function isInCheck(board, side) {
    const kIdx = findKingIdx(board, side);
    if (kIdx === -1) return true;
    const opp = opponent(side);
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      if (!p || p.side !== opp) continue;
      const targets = generateRawTargets(board, i);
      for (let k = 0; k < targets.length; k++) {
        if (targets[k] === kIdx) return true;
      }
    }
    return false;
  }

  function fileHasUnpromotedPawn(board, side, col) {
    for (let r = 0; r < SIZE; r++) {
      const p = board[r * SIZE + col];
      if (p && p.side === side && p.type === P && !p.promoted) return true;
    }
    return false;
  }

  function applyMoveRaw(board, hands, mv) {
    const nb = cloneBoard(board);
    const nh = cloneHands(hands);
    if (mv.drop) {
      nb[mv.toIdx] = { side: mv.side, type: mv.pieceType, promoted: false };
      nh[mv.side][mv.pieceType] = Math.max(0, (nh[mv.side][mv.pieceType] || 0) - 1);
    } else {
      const p = nb[mv.fromIdx];
      const cap = nb[mv.toIdx];
      if (cap && cap.type !== K) {
        nh[mv.side][cap.type] = (nh[mv.side][cap.type] || 0) + 1;
      }
      nb[mv.toIdx] = {
        side: p.side,
        type: p.type,
        promoted: mv.promote ? true : p.promoted
      };
      nb[mv.fromIdx] = null;
    }
    return { board: nb, hands: nh };
  }

  function generatePseudoMoves(board, hands, side, skipUchifuzume) {
    const moves = [];
    // 1. Board moves
    for (let idx = 0; idx < TOTAL; idx++) {
      const p = board[idx];
      if (!p || p.side !== side) continue;
      const fromR = Math.floor(idx / SIZE);
      const targets = generateRawTargets(board, idx);
      for (let k = 0; k < targets.length; k++) {
        const toIdx = targets[k];
        const toR = Math.floor(toIdx / SIZE);
        const cap = board[toIdx];
        const canProm = !p.promoted && PROMOTABLE.has(p.type) &&
          (isPromoZone(side, fromR) || isPromoZone(side, toR));
        const forced = canProm && mustPromote(side, p.type, toR);

        if (forced) {
          moves.push({ drop: false, side, fromIdx: idx, toIdx, pieceType: p.type, promote: true, captured: cap ? cap.type : null });
        } else if (canProm) {
          moves.push({ drop: false, side, fromIdx: idx, toIdx, pieceType: p.type, promote: true, captured: cap ? cap.type : null });
          moves.push({ drop: false, side, fromIdx: idx, toIdx, pieceType: p.type, promote: false, captured: cap ? cap.type : null });
        } else {
          moves.push({ drop: false, side, fromIdx: idx, toIdx, pieceType: p.type, promote: false, captured: cap ? cap.type : null });
        }
      }
    }

    // 2. Drops from hand
    const myHand = hands[side];
    for (let t = 0; t < HAND_ORDER.length; t++) {
      const type = HAND_ORDER[t];
      if (!myHand || !(myHand[type] > 0)) continue;
      for (let idx = 0; idx < TOTAL; idx++) {
        if (board[idx]) continue;
        const r = Math.floor(idx / SIZE);
        const c = idx % SIZE;
        if (!canDropAt(side, type, r)) continue;
        if (type === P && fileHasUnpromotedPawn(board, side, c)) continue; // Nifu!
        moves.push({ drop: true, side, fromIdx: -1, toIdx: idx, pieceType: type, promote: false, captured: null });
      }
    }

    // Filter out self-check and (optionally) Uchifuzume
    const legal = [];
    for (let i = 0; i < moves.length; i++) {
      const mv = moves[i];
      const next = applyMoveRaw(board, hands, mv);
      if (isInCheck(next.board, side)) continue;

      if (!skipUchifuzume && mv.drop && mv.pieceType === P) {
        const opp = opponent(side);
        if (isInCheck(next.board, opp)) {
          // Check if opponent has ANY legal reply -> if not, illegal Uchifuzume!
          const oppReplies = generatePseudoMoves(next.board, next.hands, opp, true);
          if (oppReplies.length === 0) continue;
        }
      }
      legal.push(mv);
    }
    return legal;
  }

  function generateLegalMoves(board, hands, side) {
    return generatePseudoMoves(board, hands, side, false);
  }

  function positionKey(board, hands, turn) {
    let s = String(turn) + '|';
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      s += p ? (p.side + (p.promoted ? '+' : '') + p.type) : '.';
    }
    s += '|';
    for (let sd = 1; sd <= 2; sd++) {
      for (let i = 0; i < HAND_ORDER.length; i++) {
        const t = HAND_ORDER[i];
        s += (hands[sd][t] || 0) + ',';
      }
      s += ';';
    }
    return s;
  }

  class ShogiGame {
    constructor(opts) {
      this.reset(opts || {});
    }

    reset(opts) {
      const o = opts || {};
      this.allowUndo = o.allowUndo !== undefined ? Boolean(o.allowUndo) : true;
      const init = createInitialState();
      this.board = init.board;
      this.hands = init.hands;
      this.turn = SENTE;
      this.moveNumber = 0;
      this.phase = 'playing';
      this.result = null;
      this.lastMove = null;
      this.inCheck = false;
      this.positionCounts = {};
      this.positionCounts[positionKey(this.board, this.hands, this.turn)] = 1;
      this.undoStack = [];
      this.redoStack = [];
      this._legalCache = generateLegalMoves(this.board, this.hands, this.turn);
    }

    _snapshot() {
      return {
        board: cloneBoard(this.board),
        hands: cloneHands(this.hands),
        turn: this.turn,
        moveNumber: this.moveNumber,
        phase: this.phase,
        result: this.result ? Object.assign({}, this.result) : null,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null,
        inCheck: this.inCheck,
        positionCounts: Object.assign({}, this.positionCounts)
      };
    }

    _restore(snap) {
      this.board = cloneBoard(snap.board);
      this.hands = cloneHands(snap.hands);
      this.turn = snap.turn;
      this.moveNumber = snap.moveNumber;
      this.phase = snap.phase;
      this.result = snap.result ? Object.assign({}, snap.result) : null;
      this.lastMove = snap.lastMove ? Object.assign({}, snap.lastMove) : null;
      this.inCheck = snap.inCheck;
      this.positionCounts = Object.assign({}, snap.positionCounts);
      this._legalCache = this.phase === 'playing' ? generateLegalMoves(this.board, this.hands, this.turn) : [];
    }

    getLegalMoves() {
      return this._legalCache;
    }

    getMovesFrom(fromIdx) {
      return this._legalCache.filter((m) => !m.drop && m.fromIdx === fromIdx);
    }

    getDropsFor(pieceType) {
      return this._legalCache.filter((m) => m.drop && m.pieceType === pieceType);
    }

    playMove(fromIdx, toIdx, promote) {
      if (this.phase !== 'playing') return { ok: false, message: 'Ván cờ đã kết thúc.' };
      const matched = this._legalCache.find((m) =>
        !m.drop && m.fromIdx === fromIdx && m.toIdx === toIdx && Boolean(m.promote) === Boolean(promote)
      );
      if (!matched) return { ok: false, message: 'Nước đi không hợp lệ theo luật Shogi.' };
      return this._commitMove(matched);
    }

    playDrop(pieceType, toIdx) {
      if (this.phase !== 'playing') return { ok: false, message: 'Ván cờ đã kết thúc.' };
      const matched = this._legalCache.find((m) =>
        m.drop && m.pieceType === pieceType && m.toIdx === toIdx
      );
      if (!matched) return { ok: false, message: 'Nước thả quân không hợp lệ (Nifu / Uchifuzume / hết đường đi).' };
      return this._commitMove(matched);
    }

    _commitMove(mv) {
      this.undoStack.push(this._snapshot());
      this.redoStack = [];
      const mover = this.turn;
      const opp = opponent(mover);
      const next = applyMoveRaw(this.board, this.hands, mv);
      this.board = next.board;
      this.hands = next.hands;
      this.moveNumber += 1;
      this.turn = opp;
      this.inCheck = isInCheck(this.board, opp);
      this.lastMove = {
        drop: mv.drop,
        side: mover,
        fromIdx: mv.fromIdx,
        toIdx: mv.toIdx,
        pieceType: mv.pieceType,
        promote: mv.promote,
        captured: mv.captured
      };

      const key = positionKey(this.board, this.hands, this.turn);
      this.positionCounts[key] = (this.positionCounts[key] || 0) + 1;

      this._legalCache = generateLegalMoves(this.board, this.hands, this.turn);
      if (this._legalCache.length === 0) {
        this.phase = 'finished';
        this.result = {
          reason: this.inCheck ? 'checkmate' : 'no_moves',
          winner: mover,
          loser: opp
        };
      } else if (this.positionCounts[key] >= 4) {
        this.phase = 'finished';
        this.result = { reason: 'sennichite', winner: EMPTY };
      }

      return {
        ok: true,
        move: this.lastMove,
        captured: mv.captured ? 1 : 0,
        givesCheck: this.inCheck,
        finished: this.phase === 'finished',
        result: this.result
      };
    }

    undo() {
      if (!this.allowUndo || this.undoStack.length === 0) return { ok: false };
      this.redoStack.push(this._snapshot());
      this._restore(this.undoStack.pop());
      return { ok: true };
    }

    redo() {
      if (!this.allowUndo || this.redoStack.length === 0) return { ok: false };
      this.undoStack.push(this._snapshot());
      this._restore(this.redoStack.pop());
      return { ok: true };
    }

    resign(side) {
      if (this.phase === 'finished') return { ok: false };
      const loser = side || this.turn;
      this.phase = 'finished';
      this._legalCache = [];
      this.result = { reason: 'resign', winner: opponent(loser), loser };
      return { ok: true, result: this.result };
    }

    timeout(side) {
      if (this.phase !== 'playing') return { ok: false };
      const loser = side || this.turn;
      this.phase = 'finished';
      this._legalCache = [];
      this.result = { reason: 'timeout', winner: opponent(loser), loser };
      return { ok: true, result: this.result };
    }
  }

  global.ShogiEngine = {
    SIZE, TOTAL, EMPTY, SENTE, GOTE,
    K, R, B, G, S, N, L, P,
    HAND_ORDER, PIECE_INFO,
    opponent, inBounds, coordStr, pieceLabel, pieceName,
    findKingIdx, isInCheck, generateLegalMoves, applyMoveRaw,
    ShogiGame
  };
})(window);
