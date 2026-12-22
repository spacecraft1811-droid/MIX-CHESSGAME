/**
 * GoEngine — Pure local Go (Baduk / Weiqi) rules & scoring engine.
 * Supports 19x19, 13x13, 9x9 boards; Japanese (Territory) and Chinese (Area) rulesets;
 * standard handicaps, Ko & Positional Superko, full Undo/Redo, and dead-stone scoring.
 */
(function (global) {
  'use strict';

  const EMPTY = 0;
  const BLACK = 1;
  const WHITE = 2;

  const COORD_LETTERS = 'ABCDEFGHJKLMNOPQRST'; // Standard Go omits 'I'

  const RULESET_DEFAULTS = {
    japanese: {
      id: 'japanese',
      name: 'Luật Nhật Bản',
      shortName: 'Nhật Bản',
      defaultKomi: 6.5
    },
    chinese: {
      id: 'chinese',
      name: 'Luật Trung Quốc',
      shortName: 'Trung Quốc',
      defaultKomi: 7.5
    }
  };

  function opponent(color) {
    return color === BLACK ? WHITE : BLACK;
  }

  function getStarPoints(size) {
    if (size === 19) {
      return [
        [3, 3], [3, 9], [3, 15],
        [9, 3], [9, 9], [9, 15],
        [15, 3], [15, 9], [15, 15]
      ];
    }
    if (size === 13) {
      return [
        [3, 3], [3, 9],
        [6, 6],
        [9, 3], [9, 9]
      ];
    }
    if (size === 9) {
      return [
        [2, 2], [2, 6],
        [4, 4],
        [6, 2], [6, 6]
      ];
    }
    return [];
  }

  function getHandicapPoints(size, count) {
    const n = Math.max(0, Math.min(9, Number(count) || 0));
    if (n < 2) return [];

    let d = 3;
    if (size === 9) d = 2;
    const mid = Math.floor(size / 2);
    const far = size - 1 - d;

    const tr = [d, far];
    const bl = [far, d];
    const br = [far, far];
    const tl = [d, d];
    const center = [mid, mid];
    const left = [mid, d];
    const right = [mid, far];
    const top = [d, mid];
    const bottom = [far, mid];

    switch (n) {
      case 2: return [tr, bl];
      case 3: return [tr, bl, br];
      case 4: return [tr, bl, br, tl];
      case 5: return [tr, bl, br, tl, center];
      case 6: return [tr, bl, br, tl, left, right];
      case 7: return [tr, bl, br, tl, left, right, center];
      case 8: return [tr, bl, br, tl, left, right, top, bottom];
      case 9: return [tr, bl, br, tl, left, right, top, bottom, center];
      default: return [];
    }
  }

  function formatCoord(size, r, c) {
    if (r < 0 || r >= size || c < 0 || c >= size) return '—';
    return COORD_LETTERS[c] + String(size - r);
  }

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

  function getGroup(board, size, startIdx) {
    const color = board[startIdx];
    const stones = [];
    const liberties = new Set();
    if (color === EMPTY) {
      return { color: EMPTY, stones, liberties };
    }

    const visited = new Uint8Array(size * size);
    const stack = [startIdx];
    visited[startIdx] = 1;

    while (stack.length > 0) {
      const idx = stack.pop();
      stones.push(idx);
      const neighbors = getNeighbors(size, idx);
      for (let i = 0; i < neighbors.length; i++) {
        const nIdx = neighbors[i];
        const nVal = board[nIdx];
        if (nVal === EMPTY) {
          liberties.add(nIdx);
        } else if (nVal === color && !visited[nIdx]) {
          visited[nIdx] = 1;
          stack.push(nIdx);
        }
      }
    }

    return { color, stones, liberties };
  }

  function hashBoard(board) {
    return board.join('');
  }

  class GoGame {
    constructor(options) {
      const opts = options || {};
      this.reset({
        size: opts.size || 19,
        ruleset: opts.ruleset || 'japanese',
        komi: opts.komi !== undefined ? opts.komi : undefined,
        handicap: opts.handicap || 0,
        allowUndo: opts.allowUndo !== undefined ? opts.allowUndo : true
      });
    }

    reset(options) {
      const opts = options || {};
      const validSizes = [9, 13, 19];
      this.size = validSizes.indexOf(Number(opts.size)) !== -1 ? Number(opts.size) : 19;
      this.ruleset = opts.ruleset === 'chinese' ? 'chinese' : 'japanese';
      this.allowUndo = opts.allowUndo !== undefined ? Boolean(opts.allowUndo) : true;
      this.handicap = Math.max(0, Math.min(9, Number(opts.handicap) || 0));
      if (this.handicap === 1) this.handicap = 0;

      if (opts.komi !== undefined && !Number.isNaN(Number(opts.komi))) {
        this.komi = Math.round(Number(opts.komi) * 2) / 2;
      } else if (this.handicap >= 2) {
        this.komi = 0.5;
      } else {
        this.komi = RULESET_DEFAULTS[this.ruleset].defaultKomi;
      }

      const total = this.size * this.size;
      this.board = new Array(total).fill(EMPTY);
      this.moveNumbers = new Array(total).fill(0);

      // Place handicap stones if any
      const hPoints = getHandicapPoints(this.size, this.handicap);
      for (let i = 0; i < hPoints.length; i++) {
        const idx = hPoints[i][0] * this.size + hPoints[i][1];
        this.board[idx] = BLACK;
      }

      this.turn = this.handicap >= 2 ? WHITE : BLACK;
      this.captures = { [BLACK]: 0, [WHITE]: 0 };
      this.koPoint = null;
      this.consecutivePasses = 0;
      this.moveNumber = 0;
      this.lastMove = null;
      this.phase = 'playing'; // 'playing' | 'scoring' | 'finished'
      this.deadStones = new Set();
      this.result = null;

      this.historyHashes = new Set([hashBoard(this.board)]);
      this.undoStack = [];
      this.redoStack = [];
    }

    _createSnapshot() {
      return {
        board: this.board.slice(),
        moveNumbers: this.moveNumbers.slice(),
        turn: this.turn,
        captures: { [BLACK]: this.captures[BLACK], [WHITE]: this.captures[WHITE] },
        koPoint: this.koPoint,
        consecutivePasses: this.consecutivePasses,
        moveNumber: this.moveNumber,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null,
        phase: this.phase,
        deadStones: Array.from(this.deadStones),
        result: this.result ? Object.assign({}, this.result) : null,
        historyHashes: Array.from(this.historyHashes)
      };
    }

    _restoreSnapshot(snap) {
      this.board = snap.board.slice();
      this.moveNumbers = snap.moveNumbers.slice();
      this.turn = snap.turn;
      this.captures = { [BLACK]: snap.captures[BLACK], [WHITE]: snap.captures[WHITE] };
      this.koPoint = snap.koPoint;
      this.consecutivePasses = snap.consecutivePasses;
      this.moveNumber = snap.moveNumber;
      this.lastMove = snap.lastMove ? Object.assign({}, snap.lastMove) : null;
      this.phase = snap.phase;
      this.deadStones = new Set(snap.deadStones || []);
      this.result = snap.result ? Object.assign({}, snap.result) : null;
      this.historyHashes = new Set(snap.historyHashes || [hashBoard(this.board)]);
    }

    indexOf(r, c) {
      return r * this.size + c;
    }

    getAt(r, c) {
      if (r < 0 || r >= this.size || c < 0 || c >= this.size) return EMPTY;
      return this.board[r * this.size + c];
    }

    canUndo() {
      return this.allowUndo && this.undoStack.length > 0;
    }

    canRedo() {
      return this.allowUndo && this.redoStack.length > 0;
    }

    /**
     * Validate a move without mutating state.
     */
    checkMove(r, c) {
      if (this.phase !== 'playing') {
        return { ok: false, reason: 'phase', message: 'Ván cờ hiện không ở giai đoạn đặt quân.' };
      }
      if (r < 0 || r >= this.size || c < 0 || c >= this.size) {
        return { ok: false, reason: 'bounds', message: 'Vị trí ngoài bàn cờ.' };
      }
      const idx = r * this.size + c;
      if (this.board[idx] !== EMPTY) {
        return { ok: false, reason: 'occupied', message: 'Giao điểm đã có quân.' };
      }
      if (this.koPoint !== null && this.koPoint === idx) {
        return { ok: false, reason: 'ko', message: 'Vi phạm luật Cướp (Ko) — không thể ăn lại ngay.' };
      }

      const color = this.turn;
      const opp = opponent(color);
      const nextBoard = this.board.slice();
      nextBoard[idx] = color;

      // Check captures of adjacent opponent groups
      const neighbors = getNeighbors(this.size, idx);
      const capturedSet = new Set();
      const checkedOpp = new Set();

      for (let i = 0; i < neighbors.length; i++) {
        const nIdx = neighbors[i];
        if (nextBoard[nIdx] === opp && !checkedOpp.has(nIdx)) {
          const oppGroup = getGroup(nextBoard, this.size, nIdx);
          for (let j = 0; j < oppGroup.stones.length; j++) {
            checkedOpp.add(oppGroup.stones[j]);
          }
          if (oppGroup.liberties.size === 0) {
            for (let j = 0; j < oppGroup.stones.length; j++) {
              capturedSet.add(oppGroup.stones[j]);
            }
          }
        }
      }

      const capturedStones = Array.from(capturedSet);
      for (let i = 0; i < capturedStones.length; i++) {
        nextBoard[capturedStones[i]] = EMPTY;
      }

      // Check own group liberties (suicide rule)
      const ownGroup = getGroup(nextBoard, this.size, idx);
      if (ownGroup.liberties.size === 0) {
        return { ok: false, reason: 'suicide', message: 'Nước tự sát — nhóm quân đặt vào sẽ không còn khí.' };
      }

      // Compute next Ko point
      let nextKoPoint = null;
      if (capturedStones.length === 1 && ownGroup.stones.length === 1 && ownGroup.liberties.size === 1) {
        nextKoPoint = capturedStones[0];
      }

      // Positional Superko check for Chinese rules
      const nextHash = hashBoard(nextBoard);
      if (this.ruleset === 'chinese' && this.historyHashes.has(nextHash)) {
        return {
          ok: false,
          reason: 'superko',
          message: 'Vi phạm luật Siêu Cướp (Superko) — hình thế bàn cờ bị lặp lại.'
        };
      }

      return {
        ok: true,
        idx,
        nextBoard,
        capturedStones,
        nextKoPoint,
        nextHash
      };
    }

    playMove(r, c) {
      const check = this.checkMove(r, c);
      if (!check.ok) return check;

      this.undoStack.push(this._createSnapshot());
      this.redoStack = [];

      const color = this.turn;
      this.board = check.nextBoard;
      this.moveNumber += 1;

      // Clear move numbers on captured intersections and set current
      for (let i = 0; i < check.capturedStones.length; i++) {
        this.moveNumbers[check.capturedStones[i]] = 0;
      }
      this.moveNumbers[check.idx] = this.moveNumber;

      this.captures[color] += check.capturedStones.length;
      this.koPoint = check.nextKoPoint;
      this.consecutivePasses = 0;
      this.lastMove = {
        type: 'play',
        r,
        c,
        idx: check.idx,
        color,
        moveNumber: this.moveNumber,
        captured: check.capturedStones.length
      };
      this.historyHashes.add(check.nextHash);
      this.turn = opponent(color);

      return {
        ok: true,
        r,
        c,
        color,
        captured: check.capturedStones.length,
        coord: formatCoord(this.size, r, c),
        moveNumber: this.moveNumber
      };
    }

    pass() {
      if (this.phase !== 'playing') {
        return { ok: false, message: 'Không thể bỏ lượt lúc này.' };
      }

      this.undoStack.push(this._createSnapshot());
      this.redoStack = [];

      const color = this.turn;
      this.moveNumber += 1;
      this.koPoint = null;
      this.consecutivePasses += 1;
      this.lastMove = {
        type: 'pass',
        color,
        moveNumber: this.moveNumber
      };
      this.turn = opponent(color);

      if (this.consecutivePasses >= 2) {
        this.phase = 'scoring';
        this.deadStones = new Set();
        return { ok: true, color, enteredScoring: true };
      }

      return { ok: true, color, enteredScoring: false };
    }

    undo() {
      if (!this.allowUndo) return { ok: false, reason: 'disabled' };
      if (this.undoStack.length === 0) return { ok: false };
      this.redoStack.push(this._createSnapshot());
      const prev = this.undoStack.pop();
      this._restoreSnapshot(prev);
      return { ok: true };
    }

    redo() {
      if (!this.allowUndo) return { ok: false, reason: 'disabled' };
      if (this.redoStack.length === 0) return { ok: false };
      this.undoStack.push(this._createSnapshot());
      const next = this.redoStack.pop();
      this._restoreSnapshot(next);
      return { ok: true };
    }

    toggleDeadGroup(r, c) {
      if (this.phase !== 'scoring') return { ok: false };
      if (r < 0 || r >= this.size || c < 0 || c >= this.size) return { ok: false };
      const idx = r * this.size + c;
      if (this.board[idx] === EMPTY) return { ok: false };

      const group = getGroup(this.board, this.size, idx);
      const markDead = !this.deadStones.has(idx);
      for (let i = 0; i < group.stones.length; i++) {
        if (markDead) {
          this.deadStones.add(group.stones[i]);
        } else {
          this.deadStones.delete(group.stones[i]);
        }
      }

      return { ok: true, isDead: markDead, count: group.stones.length, color: group.color };
    }

    resumeFromScoring() {
      if (this.phase !== 'scoring') return { ok: false };
      this.phase = 'playing';
      this.consecutivePasses = 0;
      this.deadStones = new Set();
      this.koPoint = null;
      return { ok: true };
    }

    computeScore() {
      const total = this.size * this.size;
      const territory = new Array(total).fill(EMPTY);
      const visited = new Uint8Array(total);

      let aliveBlack = 0;
      let aliveWhite = 0;
      let deadBlack = 0;
      let deadWhite = 0;

      for (let i = 0; i < total; i++) {
        const val = this.board[i];
        if (val === BLACK) {
          if (this.deadStones.has(i)) deadBlack++;
          else aliveBlack++;
        } else if (val === WHITE) {
          if (this.deadStones.has(i)) deadWhite++;
          else aliveWhite++;
        }
      }

      let territoryBlack = 0;
      let territoryWhite = 0;
      let neutralPoints = 0;

      // Flood-fill regions consisting of empty intersections and dead stones
      for (let i = 0; i < total; i++) {
        const isAliveStone = this.board[i] !== EMPTY && !this.deadStones.has(i);
        if (isAliveStone || visited[i]) continue;

        const region = [];
        const stack = [i];
        visited[i] = 1;
        let touchesBlack = false;
        let touchesWhite = false;

        while (stack.length > 0) {
          const cur = stack.pop();
          region.push(cur);
          const neighbors = getNeighbors(this.size, cur);
          for (let j = 0; j < neighbors.length; j++) {
            const nIdx = neighbors[j];
            const nVal = this.board[nIdx];
            const nAlive = nVal !== EMPTY && !this.deadStones.has(nIdx);
            if (nAlive) {
              if (nVal === BLACK) touchesBlack = true;
              else if (nVal === WHITE) touchesWhite = true;
            } else if (!visited[nIdx]) {
              visited[nIdx] = 1;
              stack.push(nIdx);
            }
          }
        }

        if (touchesBlack && !touchesWhite) {
          for (let j = 0; j < region.length; j++) {
            territory[region[j]] = BLACK;
          }
          territoryBlack += region.length;
        } else if (touchesWhite && !touchesBlack) {
          for (let j = 0; j < region.length; j++) {
            territory[region[j]] = WHITE;
          }
          territoryWhite += region.length;
        } else {
          neutralPoints += region.length;
        }
      }

      const blackPrisoners = this.captures[BLACK] + deadWhite;
      const whitePrisoners = this.captures[WHITE] + deadBlack;

      let blackTotal;
      let whiteTotal;

      if (this.ruleset === 'chinese') {
        blackTotal = territoryBlack + aliveBlack;
        whiteTotal = territoryWhite + aliveWhite + this.komi;
      } else {
        blackTotal = territoryBlack + blackPrisoners;
        whiteTotal = territoryWhite + whitePrisoners + this.komi;
      }

      let winner = EMPTY;
      if (blackTotal > whiteTotal) winner = BLACK;
      else if (whiteTotal > blackTotal) winner = WHITE;

      const margin = Math.round(Math.abs(blackTotal - whiteTotal) * 10) / 10;

      return {
        ruleset: this.ruleset,
        komi: this.komi,
        territory,
        territoryBlack,
        territoryWhite,
        neutralPoints,
        aliveBlack,
        aliveWhite,
        deadBlack,
        deadWhite,
        capturesBlack: this.captures[BLACK],
        capturesWhite: this.captures[WHITE],
        blackPrisoners,
        whitePrisoners,
        blackTotal: Math.round(blackTotal * 10) / 10,
        whiteTotal: Math.round(whiteTotal * 10) / 10,
        winner,
        margin
      };
    }

    finalizeScoring() {
      if (this.phase !== 'scoring') return { ok: false };
      const score = this.computeScore();
      this.phase = 'finished';
      this.result = {
        reason: 'score',
        winner: score.winner,
        margin: score.margin,
        score
      };
      return { ok: true, result: this.result };
    }

    resign(color) {
      if (this.phase === 'finished') return { ok: false };
      const loser = color || this.turn;
      this.phase = 'finished';
      this.result = {
        reason: 'resign',
        winner: opponent(loser),
        loser
      };
      return { ok: true, result: this.result };
    }

    timeout(color) {
      if (this.phase !== 'playing') return { ok: false };
      const loser = color || this.turn;
      this.phase = 'finished';
      this.result = {
        reason: 'timeout',
        winner: opponent(loser),
        loser
      };
      return { ok: true, result: this.result };
    }

    /**
     * Build an ordered in-memory list of board frames (move 0 through final move)
     * for post-game match replay. Does not persist anything to disk/storage.
     */
    getReplayFrames() {
      const frames = [];
      for (let i = 0; i < this.undoStack.length; i++) {
        const snap = this.undoStack[i];
        frames.push({
          board: snap.board.slice(),
          moveNumbers: snap.moveNumbers.slice(),
          captures: { [BLACK]: snap.captures[BLACK], [WHITE]: snap.captures[WHITE] },
          turn: snap.turn,
          koPoint: snap.koPoint,
          moveNumber: snap.moveNumber,
          lastMove: snap.lastMove ? Object.assign({}, snap.lastMove) : null,
          deadStones: new Set(),
          score: null,
          isFinal: false
        });
      }

      const finalScore =
        this.phase === 'finished' && this.result && this.result.reason === 'score'
          ? (this.result.score || this.computeScore())
          : null;

      frames.push({
        board: this.board.slice(),
        moveNumbers: this.moveNumbers.slice(),
        captures: { [BLACK]: this.captures[BLACK], [WHITE]: this.captures[WHITE] },
        turn: this.turn,
        koPoint: this.koPoint,
        moveNumber: this.moveNumber,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null,
        deadStones: new Set(this.deadStones),
        score: finalScore,
        isFinal: true
      });

      return frames;
    }
  }

  global.GoEngine = {
    EMPTY,
    BLACK,
    WHITE,
    COORD_LETTERS,
    RULESET_DEFAULTS,
    opponent,
    getStarPoints,
    getHandicapPoints,
    formatCoord,
    GoGame
  };
})(window);
