/**
 * CommanderEngine — Standard Vietnamese Commander Chess (Cờ Tư Lệnh) rules engine.
 * Reference: https://www.cotulenh.vn/guide
 *
 * Board: 11 vertical files (a..k = 0..10) x 12 horizontal ranks (12..1 = row 0..11) = 132 intersections.
 * Terrain (matching cotulenh.vn exactly):
 *   - water (Biển): files a, b (c = 0, 1)
 *   - mixed (Ô hỗn hợp): file c (c = 2) + d6, e6, d7, e7 (r = 5..6, c = 3..4)
 *   - bridge (Cầu): f6, f7, h6, h7 (r = 5..6, c = 5, 7)
 *   - land (Đất liền): all other intersections
 *
 * 19 pieces per side (11 unit types), Red moves first from bottom (ranks 1..5).
 */
(function (global) {
  'use strict';

  const COLS = 11;
  const ROWS = 12;
  const TOTAL = COLS * ROWS; // 132

  const EMPTY = 0;
  const RED = 1;  // Quân Đỏ (Đi trước, bottom ranks 1..5, rows 11..7)
  const BLUE = 2; // Quân Xanh (Đi sau, top ranks 8..12, rows 0..4)

  // Unit types
  const T_CMD  = 'CMD';  // Tư lệnh / Chỉ huy (1)
  const T_HQ   = 'HQ';   // Sở chỉ huy (2)
  const T_INF  = 'INF';  // Bộ binh (2)
  const T_MIL  = 'MIL';  // Dân quân (1)
  const T_ENG  = 'ENG';  // Công binh (2)
  const T_TANK = 'TANK'; // Xe tăng (2)
  const T_ART  = 'ART';  // Pháo binh (2)
  const T_AA   = 'AA';   // Phòng không / Cao xạ (2)
  const T_MIS  = 'MIS';  // Tên lửa (1)
  const T_AIR  = 'AIR';  // Không quân / Máy bay (2)
  const T_NAVY = 'NAVY'; // Hải quân (2)

  const UNIT_META = {
    CMD:  { code: 'CH',  name: 'Chỉ huy',     value: 10000 },
    HQ:   { code: 'THD', name: 'Sở Chỉ Huy',  value: 180 },
    INF:  { code: 'BB',  name: 'Bộ binh',     value: 120 },
    MIL:  { code: 'DQ',  name: 'Dân quân',    value: 160 },
    ENG:  { code: 'CB',  name: 'Công binh',   value: 150 },
    TANK: { code: 'XT',  name: 'Xe tăng',     value: 340 },
    ART:  { code: 'P',   name: 'Pháo binh',   value: 460 },
    AA:   { code: 'PK',  name: 'Phòng không', value: 260 },
    MIS:  { code: 'TL',  name: 'Tên lửa',     value: 520 },
    AIR:  { code: 'MB',  name: 'Không quân',  value: 580 },
    NAVY: { code: 'HQ',  name: 'Hải quân',    value: 500 }
  };

  const HEAVY_LAND = new Set([T_ART, T_AA, T_MIS]);
  const RIVER_FORDS = new Set([5, 7]); // Bridge files: f (5), h (7)
  const HQ_BASE_COORDS = {
    [RED]:  [[10, 5], [10, 7]], // f2, h2
    [BLUE]: [[1, 5],  [1, 7]]   // f11, h11
  };

  const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG  = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ALL8  = ORTHO.concat(DIAG);

  const FILE_LABELS = 'abcdefghijk';

  function opponent(side) {
    return side === RED ? BLUE : RED;
  }

  function inBounds(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
  }

  function coordKey(r, c) {
    return FILE_LABELS[c] + String(ROWS - r);
  }

  function parseSquare(sq) {
    const c = FILE_LABELS.indexOf(sq[0]);
    const rank = Number(sq.slice(1));
    const r = ROWS - rank;
    return { r, c, idx: r * COLS + c };
  }

  /**
   * Exact terrain classification matching cotulenh.vn:
   *  - bridge: f6, f7, h6, h7
   *  - mixed:  file c, plus d6, e6, d7, e7
   *  - water:  files a, b
   *  - land:   all remaining squares
   */
  function terrainAt(r, c) {
    if (!inBounds(r, c)) return 'land';
    const rank = ROWS - r;
    const file = FILE_LABELS[c];
    if ((rank === 6 || rank === 7) && (file === 'f' || file === 'h')) return 'bridge';
    if (file === 'c' || ((rank === 6 || rank === 7) && (file === 'd' || file === 'e'))) return 'mixed';
    if (file === 'a' || file === 'b') return 'water';
    return 'land';
  }

  function isPureSea(rOrC, maybeC) {
    // Support both isPureSea(c) (legacy) and isPureSea(r, c)
    const c = maybeC !== undefined ? maybeC : rOrC;
    return c <= 1;
  }

  function isWaterAccessible(rOrC, maybeC) {
    if (maybeC === undefined) return rOrC <= 2;
    const t = terrainAt(rOrC, maybeC);
    return t === 'water' || t === 'mixed';
  }

  function isLandAccessible(rOrC, maybeC) {
    if (maybeC === undefined) return rOrC >= 2;
    return terrainAt(rOrC, maybeC) !== 'water';
  }

  function canOccupyTerrain(type, r, c) {
    const t = terrainAt(r, c);
    if (type === T_NAVY) return t === 'water' || t === 'mixed';
    // Air can fly over water, cannot land on pure water
    return t !== 'water';
  }

  function crossesRiver(r1, r2) {
    return (r1 <= 5 && r2 >= 6) || (r1 >= 6 && r2 <= 5);
  }

  function pathBetween(r1, c1, r2, c2) {
    const dr = r2 - r1;
    const dc = c2 - c1;
    const steps = Math.max(Math.abs(dr), Math.abs(dc));
    const straight = dr === 0 || dc === 0;
    const diag = Math.abs(dr) === Math.abs(dc) && dr !== 0;
    if (!straight && !diag) return [];
    const sr = Math.sign(dr);
    const sc = Math.sign(dc);
    const out = [];
    for (let s = 1; s < steps; s++) {
      out.push([r1 + sr * s, c1 + sc * s]);
    }
    return out;
  }

  function usesBridgeForCrossing(r1, c1, r2, c2) {
    if (!crossesRiver(r1, r2)) return true;
    const pts = [[r1, c1]].concat(pathBetween(r1, c1, r2, c2)).concat([[r2, c2]]);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (crossesRiver(a[0], b[0])) {
        return a[1] === b[1] &&
          RIVER_FORDS.has(a[1]) &&
          terrainAt(a[0], a[1]) === 'bridge' &&
          terrainAt(b[0], b[1]) === 'bridge';
      }
    }
    return false;
  }

  function isForbiddenNavyDiag(r1, c1, r2, c2) {
    const pts = [[r1, c1]].concat(pathBetween(r1, c1, r2, c2)).concat([[r2, c2]]);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = coordKey(pts[i][0], pts[i][1]);
      const b = coordKey(pts[i + 1][0], pts[i + 1][1]);
      if ((a === 'c5' && b === 'd6') || (a === 'd6' && b === 'c5') ||
          (a === 'c8' && b === 'd7') || (a === 'd7' && b === 'c8')) {
        return true;
      }
    }
    return false;
  }

  function ignoresHQBlocking(type) {
    return type === T_AIR || type === T_MIS || type === T_NAVY;
  }

  function formatCoord(r, c) {
    if (!inBounds(r, c)) return '—';
    return FILE_LABELS[c].toUpperCase() + String(ROWS - r);
  }

  function unitName(type) {
    return (UNIT_META[type] && UNIT_META[type].name) || type;
  }

  function makePiece(side, type, heroic) {
    return { side, type, heroic: Boolean(heroic) };
  }

  function cloneBoard(board) {
    const out = new Array(TOTAL);
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      out[i] = p ? { side: p.side, type: p.type, heroic: p.heroic } : null;
    }
    return out;
  }

  /**
   * Exact official initial board setup from https://www.cotulenh.vn/guide
   * 19 pieces per side (Red at bottom ranks 1..5, Blue mirrored at top ranks 8..12).
   */
  const INITIAL_LAYOUT = [
    // Red (bottom, ranks 1..5)
    { side: RED,  type: T_CMD,  sq: 'g1' },
    { side: RED,  type: T_NAVY, sq: 'b2' },
    { side: RED,  type: T_AIR,  sq: 'e2' },
    { side: RED,  type: T_HQ,   sq: 'f2' },
    { side: RED,  type: T_HQ,   sq: 'h2' },
    { side: RED,  type: T_AIR,  sq: 'i2' },
    { side: RED,  type: T_ART,  sq: 'd3' },
    { side: RED,  type: T_MIS,  sq: 'g3' },
    { side: RED,  type: T_ART,  sq: 'j3' },
    { side: RED,  type: T_NAVY, sq: 'c4' },
    { side: RED,  type: T_AA,   sq: 'e4' },
    { side: RED,  type: T_TANK, sq: 'f4' },
    { side: RED,  type: T_TANK, sq: 'h4' },
    { side: RED,  type: T_AA,   sq: 'i4' },
    { side: RED,  type: T_INF,  sq: 'c5' },
    { side: RED,  type: T_ENG,  sq: 'd5' },
    { side: RED,  type: T_MIL,  sq: 'g5' },
    { side: RED,  type: T_ENG,  sq: 'j5' },
    { side: RED,  type: T_INF,  sq: 'k5' },
    // Blue (top, ranks 8..12)
    { side: BLUE, type: T_CMD,  sq: 'g12' },
    { side: BLUE, type: T_NAVY, sq: 'b11' },
    { side: BLUE, type: T_AIR,  sq: 'e11' },
    { side: BLUE, type: T_HQ,   sq: 'f11' },
    { side: BLUE, type: T_HQ,   sq: 'h11' },
    { side: BLUE, type: T_AIR,  sq: 'i11' },
    { side: BLUE, type: T_ART,  sq: 'd10' },
    { side: BLUE, type: T_MIS,  sq: 'g10' },
    { side: BLUE, type: T_ART,  sq: 'j10' },
    { side: BLUE, type: T_NAVY, sq: 'c9' },
    { side: BLUE, type: T_AA,   sq: 'e9' },
    { side: BLUE, type: T_TANK, sq: 'f9' },
    { side: BLUE, type: T_TANK, sq: 'h9' },
    { side: BLUE, type: T_AA,   sq: 'i9' },
    { side: BLUE, type: T_INF,  sq: 'c8' },
    { side: BLUE, type: T_ENG,  sq: 'd8' },
    { side: BLUE, type: T_MIL,  sq: 'g8' },
    { side: BLUE, type: T_ENG,  sq: 'j8' },
    { side: BLUE, type: T_INF,  sq: 'k8' }
  ];

  function createInitialBoard() {
    const b = new Array(TOTAL).fill(null);
    for (let i = 0; i < INITIAL_LAYOUT.length; i++) {
      const item = INITIAL_LAYOUT[i];
      const pos = parseSquare(item.sq);
      b[pos.idx] = makePiece(item.side, item.type, false);
    }
    return b;
  }

  /**
   * Air Defense Euclidean radius matching cotulenh.vn:
   *  - antiAir (Phòng không): 1 (heroic 2)
   *  - missile (Tên lửa):     2 (heroic 3)
   *  - naval (Hải quân):      1 (heroic 2)
   */
  function defenseRadius(piece) {
    if (!piece) return 0;
    if (piece.type === T_AA) return piece.heroic ? 2 : 1;
    if (piece.type === T_MIS) return piece.heroic ? 3 : 2;
    if (piece.type === T_NAVY) return piece.heroic ? 2 : 1;
    return 0;
  }

  function defendersCovering(board, enemySide, r, c) {
    const ids = [];
    for (let idx = 0; idx < TOTAL; idx++) {
      const p = board[idx];
      if (!p || p.side !== enemySide) continue;
      const rad = defenseRadius(p);
      if (rad <= 0) continue;
      const pr = Math.floor(idx / COLS);
      const pc = idx % COLS;
      const dr = r - pr;
      const dc = c - pc;
      if (dr * dr + dc * dc <= rad * rad) ids.push(idx);
    }
    return ids;
  }

  function isCoveredByEnemyAA(board, enemySide, r, c, ignoreIdx) {
    for (let idx = 0; idx < TOTAL; idx++) {
      if (idx === ignoreIdx) continue;
      const p = board[idx];
      if (!p || p.side !== enemySide) continue;
      const rad = defenseRadius(p);
      if (rad <= 0) continue;
      const pr = Math.floor(idx / COLS);
      const pc = idx % COLS;
      const dr = r - pr;
      const dc = c - pc;
      if (dr * dr + dc * dc <= rad * rad) return true;
    }
    return false;
  }

  /**
   * Evaluate air defense along flight path from (r1, c1) to (r2, c2).
   * Returns 'safe' | 'trade' | 'intercepted'.
   */
  function evaluateAirDefense(board, moverSide, r1, c1, r2, c2) {
    const opp = opponent(moverSide);
    const targetDefs = defendersCovering(board, opp, r2, c2);
    const targetSet = new Set(targetDefs);
    const between = pathBetween(r1, c1, r2, c2);

    let firstTargetIdx = -1;
    const stepsInfo = between.map((pt, i) => {
      const defs = defendersCovering(board, opp, pt[0], pt[1]);
      const tDefs = defs.filter((id) => targetSet.has(id));
      const indDefs = defs.filter((id) => !targetSet.has(id));
      if (firstTargetIdx === -1 && tDefs.length > 0) firstTargetIdx = i;
      return { pt, tDefs, indDefs };
    });

    const cutoff = targetDefs.length > 0 ? (firstTargetIdx >= 0 ? firstTargetIdx : stepsInfo.length) : Infinity;
    for (let i = 0; i < stepsInfo.length; i++) {
      if (i <= cutoff && stepsInfo[i].indDefs.length > 0) {
        return 'intercepted';
      }
    }
    return targetDefs.length > 0 ? 'trade' : 'safe';
  }

  function findCommanderIdx(board, side) {
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      if (p && p.side === side && p.type === T_CMD) return i;
    }
    return -1;
  }

  /**
   * True if the two Commanders face each other directly along the same file or rank with no piece between.
   */
  function areCommandersFacing(board) {
    const rIdx = findCommanderIdx(board, RED);
    const bIdx = findCommanderIdx(board, BLUE);
    if (rIdx === -1 || bIdx === -1) return false;
    const rr = Math.floor(rIdx / COLS), rc = rIdx % COLS;
    const br = Math.floor(bIdx / COLS), bc = bIdx % COLS;
    if (rc === bc) {
      const lo = Math.min(rr, br) + 1;
      const hi = Math.max(rr, br);
      for (let r = lo; r < hi; r++) {
        if (board[r * COLS + rc]) return false;
      }
      return true;
    }
    if (rr === br) {
      const lo = Math.min(rc, bc) + 1;
      const hi = Math.max(rc, bc);
      for (let c = lo; c < hi; c++) {
        if (board[rr * COLS + c]) return false;
      }
      return true;
    }
    return false;
  }

  function isPathClear(board, r1, c1, r2, c2, skipHQ) {
    const pts = pathBetween(r1, c1, r2, c2);
    for (let i = 0; i < pts.length; i++) {
      const p = board[pts[i][0] * COLS + pts[i][1]];
      if (!p) continue;
      if (skipHQ && p.type === T_HQ) continue;
      return false;
    }
    return true;
  }

  function isPathClearForNavy(board, r1, c1, r2, c2) {
    const pts = pathBetween(r1, c1, r2, c2);
    for (let i = 0; i < pts.length; i++) {
      const [pr, pc] = pts[i];
      if (!canOccupyTerrain(T_NAVY, pr, pc)) return false;
      const p = board[pr * COLS + pc];
      if (p && p.type === T_NAVY) return false;
    }
    return true;
  }

  function isPathClearMoveForNavy(board, r1, c1, r2, c2) {
    const pts = pathBetween(r1, c1, r2, c2);
    for (let i = 0; i < pts.length; i++) {
      const [pr, pc] = pts[i];
      if (!canOccupyTerrain(T_NAVY, pr, pc)) return false;
      if (board[pr * COLS + pc]) return false;
    }
    return true;
  }

  function movementRange(piece) {
    const h = piece.heroic ? 1 : 0;
    switch (piece.type) {
      case T_CMD:  return { moveO: 12, moveD: 0, capO: 1, capD: 0, moveThrough: false, capThrough: false };
      case T_HQ:   return { moveO: 0,  moveD: 0, capO: h, capD: h, moveThrough: false, capThrough: false };
      case T_INF:
      case T_ENG:
      case T_AA:   return { moveO: 1 + h, moveD: h, capO: 1 + h, capD: h, moveThrough: false, capThrough: false };
      case T_TANK: return { moveO: 2 + h, moveD: h, capO: 2 + h, capD: h, moveThrough: false, capThrough: false };
      case T_MIL:  return { moveO: 1 + h, moveD: 1 + h, capO: 1 + h, capD: 1 + h, moveThrough: false, capThrough: false };
      case T_ART:  return { moveO: 3 + h, moveD: 3 + h, capO: 3 + h, capD: 3 + h, moveThrough: false, capThrough: true };
      case T_MIS:  return { moveO: 2 + h, moveD: 1 + h, capO: 2 + h, capD: 1 + h, moveThrough: false, capThrough: true };
      case T_AIR:  return { moveO: 4 + h, moveD: 4 + h, capO: 4 + h, capD: 4 + h, moveThrough: true,  capThrough: true };
      case T_NAVY: return { moveO: 4 + h, moveD: 4 + h, capO: 4 + h, capD: 4 + h, moveThrough: true,  capThrough: true };
      default:     return { moveO: 0, moveD: 0, capO: 0, capD: 0, moveThrough: false, capThrough: false };
    }
  }

  /**
   * Generate pseudo-legal moves for a single piece at `fromIdx`.
   * Move object: { fromIdx, toIdx, fromR, fromC, toR, toC, piece, captured, stayInPlace, trade }
   */
  function generatePseudoMovesForPiece(board, fromIdx) {
    const p = board[fromIdx];
    if (!p) return [];
    if (p.type === T_HQ && !p.heroic) return [];

    const moves = [];
    const r = Math.floor(fromIdx / COLS);
    const c = fromIdx % COLS;
    const side = p.side;
    const opp = opponent(side);
    const prof = movementRange(p);
    const skipHQ = ignoresHQBlocking(p.type);

    function pushMove(nr, nc, stayInPlace, trade) {
      const toIdx = nr * COLS + nc;
      const target = board[toIdx];
      if (target && target.side === side) return;
      moves.push({
        fromIdx, toIdx,
        fromR: r, fromC: c,
        toR: nr, toC: nc,
        piece: p,
        captured: target || null,
        stayInPlace: Boolean(stayInPlace),
        trade: Boolean(trade)
      });
    }

    // 1. Tư lệnh (Commander): orthogonal slide on non-water; capture at dist 1 OR Flying Commander straight capture
    if (p.type === T_CMD) {
      for (let d = 0; d < 4; d++) {
        const dr = ORTHO[d][0], dc = ORTHO[d][1];
        for (let step = 1; step < 12; step++) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (!inBounds(nr, nc) || !canOccupyTerrain(T_CMD, nr, nc)) break;
          const target = board[nr * COLS + nc];
          if (!target) {
            pushMove(nr, nc, false, false);
          } else {
            if (target.side === opp) {
              if (step === 1 || target.type === T_CMD) {
                pushMove(nr, nc, false, false);
              }
            }
            break;
          }
        }
      }
      return moves;
    }

    // 2. Hải quân (Navy)
    if (p.type === T_NAVY) {
      for (let d = 0; d < 8; d++) {
        const dr = ALL8[d][0], dc = ALL8[d][1];
        const maxSteps = Math.max(prof.moveO, prof.capO);
        for (let step = 1; step <= maxSteps; step++) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (!inBounds(nr, nc)) break;
          if (isForbiddenNavyDiag(r, c, nr, nc)) break;

          const target = board[nr * COLS + nc];
          const canOcc = canOccupyTerrain(T_NAVY, nr, nc);
          const clearAll = isPathClearMoveForNavy(board, r, c, nr, nc);
          const clearNavyOnly = isPathClearForNavy(board, r, c, nr, nc);

          if (!target) {
            if (step <= prof.moveO && canOcc && clearAll) {
              pushMove(nr, nc, false, false);
            }
          } else if (target.side === opp) {
            // Range: full capture range vs enemy Navy; capture-1 vs non-Navy
            const effectiveRange = target.type === T_NAVY ? prof.capO : (prof.capO - 1);
            if (step <= effectiveRange) {
              if (canOcc && clearAll) {
                pushMove(nr, nc, false, false);
              } else if (clearNavyOnly || !canOcc) {
                // Stay-in-place naval bombardment (land targets or over non-naval blocker)
                if (canOcc && !clearNavyOnly) {
                  // blocked by enemy/friendly navy on water
                } else {
                  pushMove(nr, nc, true, false);
                }
              }
            }
          }
        }
      }
      return moves;
    }

    // 3. Không quân (Air Force)
    if (p.type === T_AIR) {
      for (let d = 0; d < 8; d++) {
        const dr = ALL8[d][0], dc = ALL8[d][1];
        for (let step = 1; step <= prof.capO; step++) {
          const nr = r + dr * step;
          const nc = c + dc * step;
          if (!inBounds(nr, nc)) break;
          const target = board[nr * COLS + nc];
          const adOutcome = evaluateAirDefense(board, side, r, c, nr, nc);
          if (!target) {
            // Quiet flight: cannot land on pure water, must be safe from air defense
            if (step <= prof.moveO && canOccupyTerrain(T_AIR, nr, nc) && adOutcome === 'safe') {
              pushMove(nr, nc, false, false);
            }
          } else if (target.side === opp) {
            if (adOutcome === 'intercepted') continue;
            const canLand = canOccupyTerrain(T_AIR, nr, nc);
            if (adOutcome === 'trade') {
              // Suicide/trade strike into enemy Air Defense umbrella
              pushMove(nr, nc, false, true);
            } else if (canLand) {
              pushMove(nr, nc, false, false);
            } else {
              // Target is on pure water (e.g., Navy): bomb from the air (stay-capture)
              pushMove(nr, nc, true, false);
            }
          }
        }
      }
      return moves;
    }

    // 4. All other land units (INF, ENG, AA, TANK, MIL, ART, MIS, heroic HQ)
    for (let d = 0; d < 8; d++) {
      const dr = ALL8[d][0], dc = ALL8[d][1];
      const isDiag = dr !== 0 && dc !== 0;
      const moveLimit = isDiag ? prof.moveD : prof.moveO;
      const capLimit = isDiag ? prof.capD : prof.capO;
      const maxSteps = Math.max(moveLimit, capLimit);
      if (maxSteps <= 0) continue;

      for (let step = 1; step <= maxSteps; step++) {
        const nr = r + dr * step;
        const nc = c + dc * step;
        if (!inBounds(nr, nc)) break;

        const target = board[nr * COLS + nc];
        const canOcc = canOccupyTerrain(p.type, nr, nc);
        const bridgeOk = !HEAVY_LAND.has(p.type) || usesBridgeForCrossing(r, c, nr, nc);
        const clearPath = isPathClear(board, r, c, nr, nc, skipHQ);
        const hasHQBlocker = !skipHQ && pathBetween(r, c, nr, nc).some(([pr, pc]) => {
          const bp = board[pr * COLS + pc];
          return bp && bp.type === T_HQ;
        });

        if (!target) {
          // Quiet move
          if (step <= moveLimit && canOcc && bridgeOk && clearPath) {
            pushMove(nr, nc, false, false);
          }
        } else if (target.side === opp) {
          // Capture
          if (step <= capLimit && !hasHQBlocker) {
            const pathAllowed = prof.capThrough || clearPath;
            if (!pathAllowed) continue;

            if (canOcc && bridgeOk && clearPath) {
              // Normal move-and-capture
              pushMove(nr, nc, false, false);
            } else {
              // Stay-capture when:
              //  - Land unit firing at Navy on pure water
              //  - ART/MIS firing over blockers or across river off-bridge
              const staysForWater = target.type === T_NAVY && terrainAt(nr, nc) === 'water';
              const staysForHeavyFire = (p.type === T_ART || p.type === T_MIS) && (!bridgeOk || !clearPath);
              if (staysForWater || staysForHeavyFire) {
                pushMove(nr, nc, true, false);
              }
            }
          }
        }
      }
    }

    return moves;
  }

  function applyMoveToBoard(board, mv) {
    const next = cloneBoard(board);
    if (mv.trade) {
      // Mutual destruction (air strike into air-defense umbrella)
      next[mv.fromIdx] = null;
      next[mv.toIdx] = null;
    } else if (mv.stayInPlace) {
      // Ranged bombardment: target destroyed, attacker remains at fromIdx
      next[mv.toIdx] = null;
    } else {
      next[mv.toIdx] = next[mv.fromIdx];
      next[mv.fromIdx] = null;
    }
    return next;
  }

  function isInCheck(board, side) {
    const cmdIdx = findCommanderIdx(board, side);
    if (cmdIdx === -1) return true;
    const opp = opponent(side);
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      if (!p || p.side !== opp || p.type === T_CMD) continue;
      const pm = generatePseudoMovesForPiece(board, i);
      for (let k = 0; k < pm.length; k++) {
        if (pm[k].toIdx === cmdIdx) return true;
      }
    }
    return false;
  }

  function generateLegalMoves(board, side) {
    const legal = [];
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      if (!p || p.side !== side) continue;
      const pseudo = generatePseudoMovesForPiece(board, i);
      for (let k = 0; k < pseudo.length; k++) {
        const mv = pseudo[k];
        // Capturing enemy Commander directly (including Flying Commander) wins immediately!
        if (mv.captured && mv.captured.type === T_CMD) {
          legal.push(mv);
          continue;
        }
        const next = applyMoveToBoard(board, mv);
        // Cannot leave Commanders directly facing each other or leave own Commander in check
        if (areCommandersFacing(next)) continue;
        if (isInCheck(next, side)) continue;
        legal.push(mv);
      }
    }
    return legal;
  }

  function boardKey(board, turn) {
    let s = String(turn) + ':';
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      s += p ? (p.side + p.type + (p.heroic ? 'H' : '')) : '.';
      s += ',';
    }
    return s;
  }

  class CommanderGame {
    constructor(options) {
      this.reset(options || {});
    }

    reset(options) {
      const opts = options || {};
      this.allowUndo = opts.allowUndo !== undefined ? Boolean(opts.allowUndo) : true;
      this.board = createInitialBoard();
      this.turn = RED;
      this.moveNumber = 0;
      this.captures = { [RED]: 0, [BLUE]: 0 };
      this.phase = 'playing';
      this.result = null;
      this.lastMove = null;
      this.inCheck = false;
      this.noCapturePlies = 0;
      this.hqControl = { [RED]: 0, [BLUE]: 0 };
      this.positionCounts = {};
      this.positionCounts[boardKey(this.board, this.turn)] = 1;

      this.undoStack = [];
      this.redoStack = [];
      this._legalMovesCache = generateLegalMoves(this.board, this.turn);
    }

    _createSnapshot() {
      return {
        board: cloneBoard(this.board),
        turn: this.turn,
        moveNumber: this.moveNumber,
        captures: { [RED]: this.captures[RED], [BLUE]: this.captures[BLUE] },
        phase: this.phase,
        result: this.result ? Object.assign({}, this.result) : null,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null,
        inCheck: this.inCheck,
        noCapturePlies: this.noCapturePlies,
        hqControl: { [RED]: this.hqControl[RED], [BLUE]: this.hqControl[BLUE] },
        positionCounts: Object.assign({}, this.positionCounts)
      };
    }

    _restoreSnapshot(snap) {
      this.board = cloneBoard(snap.board);
      this.turn = snap.turn;
      this.moveNumber = snap.moveNumber;
      this.captures = { [RED]: snap.captures[RED], [BLUE]: snap.captures[BLUE] };
      this.phase = snap.phase;
      this.result = snap.result ? Object.assign({}, snap.result) : null;
      this.lastMove = snap.lastMove ? Object.assign({}, snap.lastMove) : null;
      this.inCheck = snap.inCheck;
      this.noCapturePlies = snap.noCapturePlies;
      this.hqControl = snap.hqControl ? { [RED]: snap.hqControl[RED], [BLUE]: snap.hqControl[BLUE] } : { [RED]: 0, [BLUE]: 0 };
      this.positionCounts = Object.assign({}, snap.positionCounts);
      this._legalMovesCache = this.phase === 'playing' ? generateLegalMoves(this.board, this.turn) : [];
    }

    getLegalMoves() {
      return this._legalMovesCache;
    }

    getLegalMovesFrom(fromIdx) {
      return this._legalMovesCache.filter(function (m) { return m.fromIdx === fromIdx; });
    }

    getPieceCounts() {
      let red = 0, blue = 0;
      for (let i = 0; i < TOTAL; i++) {
        const p = this.board[i];
        if (!p) continue;
        if (p.side === RED) red++;
        else if (p.side === BLUE) blue++;
      }
      return { red, blue };
    }

    canUndo() {
      return this.allowUndo && this.undoStack.length > 0;
    }

    canRedo() {
      return this.allowUndo && this.redoStack.length > 0;
    }

    playMove(fromIdx, toIdx) {
      if (this.phase !== 'playing') {
        return { ok: false, reason: 'finished', message: 'Ván cờ đã kết thúc.' };
      }
      const matched = this._legalMovesCache.find(function (m) {
        return m.fromIdx === fromIdx && m.toIdx === toIdx;
      });
      if (!matched) {
        return { ok: false, reason: 'illegal', message: 'Nước đi không hợp lệ theo luật Cờ Tư Lệnh chuẩn.' };
      }

      this.undoStack.push(this._createSnapshot());
      this.redoStack = [];

      const mover = this.turn;
      const opp = opponent(mover);
      const didCapture = Boolean(matched.captured);
      const capturedCmd = matched.captured && matched.captured.type === T_CMD;

      this.board = applyMoveToBoard(this.board, matched);
      if (didCapture) {
        this.captures[mover] += 1;
        this.noCapturePlies = 0;
      } else {
        this.noCapturePlies += 1;
      }
      if (matched.trade) {
        this.captures[opp] += 1;
      }

      // Check HQ base control (cotulenh.vn: occupying enemy HQ f2/h2 or f11/h11 for 3 consecutive turns wins)
      const enemyHQs = HQ_BASE_COORDS[opp];
      const holdsEnemyHQ = enemyHQs.some(([hr, hc]) => {
        const p = this.board[hr * COLS + hc];
        return p && p.side === mover;
      });
      this.hqControl[mover] = holdsEnemyHQ ? (this.hqControl[mover] + 1) : 0;

      this.moveNumber += 1;
      this.turn = opp;

      // Heroic promotion: any non-Commander piece giving check becomes Quân Anh Hùng!
      let promotedHero = false;
      const enemyInCheck = !capturedCmd && isInCheck(this.board, opp);
      if (enemyInCheck && !matched.trade) {
        const activeIdx = matched.stayInPlace ? matched.fromIdx : matched.toIdx;
        const unit = this.board[activeIdx];
        if (unit && unit.type !== T_CMD && !unit.heroic) {
          unit.heroic = true;
          promotedHero = true;
        }
      }

      this.inCheck = enemyInCheck;
      this.lastMove = {
        fromIdx: matched.fromIdx,
        toIdx: matched.toIdx,
        fromR: matched.fromR,
        fromC: matched.fromC,
        toR: matched.toR,
        toC: matched.toC,
        side: mover,
        pieceType: matched.piece.type,
        didCapture: didCapture,
        stayInPlace: matched.stayInPlace,
        trade: Boolean(matched.trade),
        givesCheck: enemyInCheck,
        promotedHero: promotedHero
      };

      const key = boardKey(this.board, this.turn);
      this.positionCounts[key] = (this.positionCounts[key] || 0) + 1;

      if (capturedCmd) {
        this.phase = 'finished';
        this._legalMovesCache = [];
        this.result = { reason: 'commander_captured', winner: mover, loser: opp };
      } else if (this.hqControl[mover] >= 3) {
        this.phase = 'finished';
        this._legalMovesCache = [];
        this.result = { reason: 'hq_controlled', winner: mover, loser: opp };
      } else {
        this._legalMovesCache = generateLegalMoves(this.board, this.turn);
        if (this._legalMovesCache.length === 0) {
          this.phase = 'finished';
          this.result = {
            reason: this.inCheck ? 'checkmate' : 'stalemate_loss',
            winner: mover,
            loser: opp
          };
        } else if (this.positionCounts[key] >= 3) {
          this.phase = 'finished';
          this.result = { reason: 'repetition', winner: EMPTY };
        } else if (this.noCapturePlies >= 100) {
          this.phase = 'finished';
          this.result = { reason: 'fifty_moves', winner: EMPTY };
        }
      }

      return {
        ok: true,
        move: this.lastMove,
        captured: didCapture ? 1 : 0,
        givesCheck: enemyInCheck,
        promotedHero: promotedHero,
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
      this.result = { reason: 'draw_agreement', winner: EMPTY };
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
          board: cloneBoard(s.board),
          captures: { [RED]: s.captures[RED], [BLUE]: s.captures[BLUE] },
          turn: s.turn,
          moveNumber: s.moveNumber,
          inCheck: Boolean(s.inCheck),
          lastMove: s.lastMove ? Object.assign({}, s.lastMove) : null
        });
      }
      frames.push({
        board: cloneBoard(this.board),
        captures: { [RED]: this.captures[RED], [BLUE]: this.captures[BLUE] },
        turn: this.turn,
        moveNumber: this.moveNumber,
        inCheck: this.inCheck,
        lastMove: this.lastMove ? Object.assign({}, this.lastMove) : null
      });
      return frames;
    }
  }

  global.CommanderEngine = {
    COLS,
    ROWS,
    TOTAL,
    EMPTY,
    RED,
    BLUE,
    T_CMD, T_HQ, T_INF, T_MIL, T_ENG, T_TANK, T_ART, T_AA, T_MIS, T_AIR, T_NAVY,
    UNIT_META,
    RIVER_FORDS,
    HQ_BASE_COORDS,
    opponent,
    inBounds,
    terrainAt,
    isPureSea,
    isWaterAccessible,
    isLandAccessible,
    formatCoord,
    unitName,
    findCommanderIdx,
    areCommandersFacing,
    defenseRadius,
    isCoveredByEnemyAA,
    evaluateAirDefense,
    isInCheck,
    generateLegalMoves,
    applyMoveToBoard,
    CommanderGame
  };
})(window);
