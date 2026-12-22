/**
 * MixShogi — Secret Easter Egg ("SHOGI" typed into the Find Friend email input).
 * Self-contained Japanese Shogi (将棋) interface with:
 *   - High-DPI Canvas 2D 9x9 kaya-wood board & pentagonal Shogi tiles (駒)
 *   - Interactive Hand Trays (Komadai / 持ち駒) for drops (打ち)
 *   - Optional/mandatory promotion dialog (成 / 不成)
 *   - Local PvP, 1★–3★ Alpha-Beta Bot AI, Timer, Undo, Flip Board
 *   - Dedicated Shogi Online panel using MixFirebase 10-char room codes + Confirm Ready
 */
(function (global) {
  'use strict';

  const SE = global.ShogiEngine;
  const {
    SIZE, TOTAL, SENTE, GOTE, K, R, B, G, S, N, L, P,
    HAND_ORDER, PIECE_INFO, opponent, pieceLabel, pieceName,
    findKingIdx, applyMoveRaw, generateLegalMoves, ShogiGame
  } = SE;

  const FILE_NUMS = ['9', '8', '7', '6', '5', '4', '3', '2', '1'];
  const RANK_JP = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

  // =========================================================================
  // Shogi Bot AI (1★–3★ Alpha-Beta)
  // =========================================================================

  function evalShogi(board, hands, botSide) {
    let score = 0;
    for (let i = 0; i < TOTAL; i++) {
      const p = board[i];
      if (!p) continue;
      const key = p.promoted ? ('+' + p.type) : p.type;
      const base = (PIECE_INFO[key] && PIECE_INFO[key].value) || 100;
      const r = Math.floor(i / SIZE);
      const adv = p.type === K ? 0 : (p.side === SENTE ? (8 - r) * 6 : r * 6);
      const val = base + adv;
      score += p.side === botSide ? val : -val;
    }
    for (let sd = 1; sd <= 2; sd++) {
      const h = hands[sd];
      let hv = 0;
      for (let i = 0; i < HAND_ORDER.length; i++) {
        const t = HAND_ORDER[i];
        const cnt = h[t] || 0;
        if (cnt > 0) hv += cnt * ((PIECE_INFO[t] && PIECE_INFO[t].value) || 100) * 1.08;
      }
      score += sd === botSide ? hv : -hv;
    }
    return score;
  }

  function orderShogiMoves(moves) {
    return moves.slice().sort((a, b) => {
      const va = (a.captured ? ((PIECE_INFO[a.captured] && PIECE_INFO[a.captured].value) || 100) * 2 : 0)
        + (a.promote ? 180 : 0) + (a.drop ? -15 : 0);
      const vb = (b.captured ? ((PIECE_INFO[b.captured] && PIECE_INFO[b.captured].value) || 100) * 2 : 0)
        + (b.promote ? 180 : 0) + (b.drop ? -15 : 0);
      return vb - va;
    });
  }

  function shogiAlphaBeta(board, hands, turn, depth, alpha, beta, botSide, deadline) {
    if (depth <= 0 || Date.now() >= deadline) {
      return evalShogi(board, hands, botSide);
    }
    const moves = generateLegalMoves(board, hands, turn);
    if (moves.length === 0) {
      return turn === botSide ? (-20000 - depth * 10) : (20000 + depth * 10);
    }
    const pool = orderShogiMoves(moves).slice(0, 22);
    const maxing = turn === botSide;
    if (maxing) {
      let best = -Infinity;
      for (let i = 0; i < pool.length; i++) {
        const nx = applyMoveRaw(board, hands, pool[i]);
        const v = shogiAlphaBeta(nx.board, nx.hands, opponent(turn), depth - 1, alpha, beta, botSide, deadline);
        if (v > best) best = v;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (let i = 0; i < pool.length; i++) {
        const nx = applyMoveRaw(board, hands, pool[i]);
        const v = shogiAlphaBeta(nx.board, nx.hands, opponent(turn), depth - 1, alpha, beta, botSide, deadline);
        if (v < best) best = v;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  function chooseBotMove(game, stars) {
    const moves = game.getLegalMoves();
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0];
    const lvl = Math.max(1, Math.min(3, Number(stars) || 2));
    const botSide = game.turn;
    const ordered = orderShogiMoves(moves);

    if (lvl === 1) {
      const top = ordered.slice(0, 18).map((mv) => {
        const nx = applyMoveRaw(game.board, game.hands, mv);
        return { mv, val: evalShogi(nx.board, nx.hands, botSide) + (Math.random() - 0.5) * 280 };
      });
      top.sort((a, b) => b.val - a.val);
      return top[0].mv;
    }

    const depth = lvl === 3 ? 2 : 1;
    const deadline = Date.now() + (lvl === 3 ? 160 : 70);
    const pool = ordered.slice(0, lvl === 3 ? 24 : 18);
    let bestMv = pool[0];
    let bestVal = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const mv = pool[i];
      const nx = applyMoveRaw(game.board, game.hands, mv);
      let v = shogiAlphaBeta(nx.board, nx.hands, opponent(botSide), depth - 1, -Infinity, Infinity, botSide, deadline);
      if (lvl === 2) v += (Math.random() - 0.5) * 25;
      if (v > bestVal) {
        bestVal = v;
        bestMv = mv;
      }
      if (Date.now() >= deadline) break;
    }
    return bestMv;
  }

  // =========================================================================
  // Hidden Shogi Controller
  // =========================================================================

  const MixShogi = {
    overlay: null,
    canvas: null,
    ctx: null,
    opened: false,
    lastFocus: null,

    game: null,
    mode: 'pvp',       // 'pvp' | 'bot' | 'online'
    botStars: 2,
    humanSide: SENTE,
    allowUndo: true,
    flipped: false,
    showCoords: true,
    timerMinutes: 0,

    // Board selection
    selectedIdx: null,
    selectedHandType: null,
    selectedMoves: [],
    pendingPromo: null, // { fromIdx, toIdx }
    botTimer: null,

    // Clocks
    clock: { enabled: false, remain: { 1: 0, 2: 0 }, lastTick: 0, interval: null },

    // Online Shogi state
    online: {
      active: false,
      roomId: null,
      roomCode: null,
      role: null,
      mySide: SENTE,
      status: 'waiting', // 'waiting' | 'ready' | 'playing' | 'finished'
      host: null,
      guest: null,
      rawActions: [],
      appliedCount: 0,
      savedHistory: false
    },

    // Canvas geometry
    cssSize: 480,
    dpr: 2,
    padX: 30,
    padY: 30,
    cellW: 46,
    cellH: 50,

    _buildMarkup() {
      const el = document.createElement('div');
      el.className = 'shogi-overlay';
      el.id = 'shogiEasterEgg';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Cờ Shogi');
      el.hidden = true;

      el.innerHTML =
        '<div class="shogi-card">' +
          '<header class="shogi-header">' +
            '<div class="shogi-brand">' +
              '<span class="shogi-badge">将棋</span>' +
              '<div>' +
                '<h2 class="shogi-title">Cờ Shogi</h2>' +
                '<p class="shogi-sub" id="shogiStatusText">Sente (☗) đi trước · Luật chuẩn JSA</p>' +
              '</div>' +
            '</div>' +
            '<div class="shogi-head-actions">' +
              '<button type="button" class="shogi-btn" id="btnShogiFlip">Xoay bàn</button>' +
              '<button type="button" class="shogi-btn shogi-btn--close" id="btnShogiClose">Quay lại Mix-chess</button>' +
            '</div>' +
          '</header>' +

          '<div class="shogi-layout">' +
            // Left: Board + Komadai Hands
            '<div class="shogi-stage">' +
              '<div class="shogi-online-bar" id="shogiOnlineBar" hidden>' +
                '<span id="shogiOnlineBarText">Phòng Online</span>' +
                '<div class="shogi-online-bar-btns">' +
                  '<button type="button" class="shogi-btn shogi-btn--sm" id="btnShogiCopyCode" hidden>Sao chép mã</button>' +
                  '<button type="button" class="shogi-btn shogi-btn--sm shogi-btn--primary" id="btnShogiConfirmReady" hidden>Xác nhận đấu</button>' +
                  '<button type="button" class="shogi-btn shogi-btn--sm shogi-btn--danger" id="btnShogiLeaveRoom">Rời phòng</button>' +
                '</div>' +
              '</div>' +

              '<div class="shogi-hand-row" id="shogiHandTop">' +
                '<div class="shogi-player-tag"><span id="shogiTopName">☖ Gote (Trắng)</span><span class="shogi-clock" id="shogiTopClock" hidden>00:00</span></div>' +
                '<div class="shogi-hand-pieces" id="shogiTopPieces"></div>' +
              '</div>' +

              '<div class="shogi-board-wrap" id="shogiBoardWrap">' +
                '<canvas id="shogiCanvas" aria-label="Bàn cờ Shogi 9x9"></canvas>' +
                '<div class="shogi-promo-modal" id="shogiPromoModal" hidden>' +
                  '<div class="shogi-promo-box">' +
                    '<strong>Phong cấp (成)?</strong>' +
                    '<div class="shogi-promo-btns">' +
                      '<button type="button" class="shogi-btn shogi-btn--primary" id="btnShogiPromoYes">Phong cấp</button>' +
                      '<button type="button" class="shogi-btn" id="btnShogiPromoNo">Giữ nguyên</button>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="shogi-hand-row" id="shogiHandBot">' +
                '<div class="shogi-player-tag"><span id="shogiBotName">☗ Sente (Đen)</span><span class="shogi-clock" id="shogiBotClock" hidden>00:00</span></div>' +
                '<div class="shogi-hand-pieces" id="shogiBotPieces"></div>' +
              '</div>' +

              '<div class="shogi-action-bar">' +
                '<button type="button" class="shogi-btn" id="btnShogiUndo">Đi lại</button>' +
                '<button type="button" class="shogi-btn shogi-btn--danger" id="btnShogiResign">Đầu hàng</button>' +
                '<button type="button" class="shogi-btn shogi-btn--primary" id="btnShogiNew">Ván mới</button>' +
              '</div>' +
            '</div>' +

            // Right: Tabs (Chơi / Cài đặt & Online Shogi / Luật)
            '<aside class="shogi-side">' +
              '<div class="shogi-tabs">' +
                '<button type="button" class="shogi-tab is-active" data-shogi-tab="setup">Cài đặt</button>' +
                '<button type="button" class="shogi-tab" data-shogi-tab="online">Đấu Online</button>' +
                '<button type="button" class="shogi-tab" data-shogi-tab="rules">Luật</button>' +
              '</div>' +

              '<div class="shogi-pane" data-shogi-pane="setup">' +
                '<label class="shogi-label">Chế độ chơi</label>' +
                '<select id="shogiModeSelect" class="shogi-select">' +
                  '<option value="pvp">2 người trên 1 máy</option>' +
                  '<option value="bot">Đấu với Máy (Bot AI)</option>' +
                '</select>' +

                '<div id="shogiBotOpts" hidden>' +
                  '<label class="shogi-label">Độ khó Bot</label>' +
                  '<select id="shogiBotLevel" class="shogi-select">' +
                    '<option value="1">1★ (Dễ)</option>' +
                    '<option value="2" selected>2★ (Vừa)</option>' +
                    '<option value="3">3★ (Khó)</option>' +
                  '</select>' +
                  '<label class="shogi-label">Phe của bạn</label>' +
                  '<select id="shogiHumanSide" class="shogi-select">' +
                    '<option value="1" selected>☗ Sente (Đi trước)</option>' +
                    '<option value="2">☖ Gote (Đi sau)</option>' +
                  '</select>' +
                '</div>' +

                '<label class="shogi-label">Thời gian mỗi bên</label>' +
                '<select id="shogiTimerSelect" class="shogi-select">' +
                  '<option value="0" selected>Không giới hạn</option>' +
                  '<option value="5">5 phút</option>' +
                  '<option value="10">10 phút</option>' +
                  '<option value="20">20 phút</option>' +
                  '<option value="30">30 phút</option>' +
                '</select>' +

                '<label class="shogi-check"><input type="checkbox" id="shogiAllowUndo" checked> Cho phép đi lại (Undo)</label>' +
                '<label class="shogi-check"><input type="checkbox" id="shogiShowCoords" checked> Hiện tọa độ (9–1 / 一–九)</label>' +
                '<button type="button" class="shogi-btn shogi-btn--primary shogi-btn--full" id="btnShogiApplySetup">Áp dụng &amp; Chơi mới</button>' +
              '</div>' +

              '<div class="shogi-pane" data-shogi-pane="online" hidden>' +
                '<div class="shogi-feedback" id="shogiOnlineFeedback" hidden></div>' +
                '<div id="shogiOnlineAuthNotice" class="shogi-notice" hidden>' +
                  'Cần đăng nhập tài khoản Mix-chess để tạo/vào phòng Shogi Online.' +
                  '<button type="button" class="shogi-btn shogi-btn--primary shogi-btn--full" id="btnShogiOpenLogin" style="margin-top:8px;">Đăng nhập / Đăng ký</button>' +
                '</div>' +

                '<div id="shogiOnlineControls">' +
                  '<label class="shogi-label">Vào phòng bằng mã (10 ký tự)</label>' +
                  '<div class="shogi-code-row">' +
                    '<input type="text" id="shogiJoinCode" class="shogi-input shogi-code-inp" maxlength="10" placeholder="VD: SHOGI12345" autocomplete="off">' +
                    '<button type="button" class="shogi-btn shogi-btn--primary" id="btnShogiJoinRoom">Vào</button>' +
                  '</div>' +

                  '<hr class="shogi-sep">' +

                  '<label class="shogi-label">Tạo phòng Shogi mới (mã 10 ký tự)</label>' +
                  '<div class="shogi-code-row">' +
                    '<input type="text" id="shogiCreateCode" class="shogi-input shogi-code-inp" maxlength="10" placeholder="10 ký tự A-Z, 0-9" autocomplete="off">' +
                    '<button type="button" class="shogi-btn" id="btnShogiGenCode">Ngẫu nhiên</button>' +
                  '</div>' +
                  '<div class="shogi-grid-2">' +
                    '<div>' +
                      '<label class="shogi-label">Bên chủ phòng</label>' +
                      '<select id="shogiOnlineSide" class="shogi-select">' +
                        '<option value="1">☗ Sente (Đi trước)</option>' +
                        '<option value="2">☖ Gote (Đi sau)</option>' +
                      '</select>' +
                    '</div>' +
                    '<div>' +
                      '<label class="shogi-label">Thời gian</label>' +
                      '<select id="shogiOnlineTimer" class="shogi-select">' +
                        '<option value="0">Không giới hạn</option>' +
                        '<option value="10">10 phút</option>' +
                        '<option value="20">20 phút</option>' +
                        '<option value="30">30 phút</option>' +
                      '</select>' +
                    '</div>' +
                  '</div>' +
                  '<label class="shogi-check"><input type="checkbox" id="shogiOnlineUndo"> Cho phép đi lại</label>' +
                  '<button type="button" class="shogi-btn shogi-btn--primary shogi-btn--full" id="btnShogiCreateRoom">Tạo phòng Shogi</button>' +

                  '<hr class="shogi-sep">' +
                  '<div class="shogi-history-head">' +
                    '<strong>Shogi đã kết thúc</strong>' +
                    '<button type="button" class="shogi-btn shogi-btn--sm shogi-btn--danger" id="btnShogiClearHist" hidden>Xóa hết</button>' +
                  '</div>' +
                  '<div id="shogiHistoryList" class="shogi-history-list"></div>' +
                '</div>' +
              '</div>' +

              '<div class="shogi-pane shogi-rules" data-shogi-pane="rules" hidden>' +
                '<ul>' +
                  '<li><strong>Bàn 9×9:</strong> Sente (☗) đi trước từ dưới lên; Gote (☖) ở trên đi xuống.</li>' +
                  '<li><strong>Quân cờ:</strong> 玉/王 (Vua), 飛 (Xe), 角 (Tượng), 金 (Kim), 銀 (Ngân), 桂 (Quế), 香 (Hương), 歩 (Tốt).</li>' +
                  '<li><strong>Phong cấp (chữ đỏ):</strong> Khi đi vào/trong/ra khỏi 3 hàng cuối của địch. 龍/馬 giữ nước trượt + thêm 1 ô chéo/ngang; 全/圭/杏/と đi như Kim (金).</li>' +
                  '<li><strong>Bắt buộc phong:</strong> 歩/香 đến hàng cuối; 桂 đến 2 hàng cuối.</li>' +
                  '<li><strong>Thả quân (打ち):</strong> Quân bắt được (về dạng gốc) có thể thả xuống ô trống. Cấm: <em>hết đường đi</em>, <em>Nifu</em> (2 tốt thường cùng cột), <em>Uchifuzume</em> (thả tốt chiếu hết).</li>' +
                  '<li><strong>Thắng/Hòa:</strong> Chiếu hết (詰み) hoặc đối thủ hết nước đi là thắng; lặp lại thế cờ 4 lần (千日手) hòa.</li>' +
                '</ul>' +
              '</div>' +

              '<div class="shogi-toast" id="shogiToast" hidden></div>' +
            '</aside>' +
          '</div>' +
        '</div>';

      document.body.appendChild(el);
      return el;
    },

    initDom() {
      if (this.overlay) return true;
      this.overlay = document.getElementById('shogiEasterEgg') || this._buildMarkup();
      this.canvas = document.getElementById('shogiCanvas');
      this.ctx = this.canvas.getContext('2d');
      this.game = new ShogiGame({ allowUndo: this.allowUndo });

      this._bindEvents();
      return true;
    },

    _toastTimer: null,
    toast(msg) {
      const el = document.getElementById('shogiToast');
      if (!el) return;
      el.textContent = msg;
      el.hidden = false;
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
    },

    _setOnlineFeedback(msg, isErr) {
      const el = document.getElementById('shogiOnlineFeedback');
      if (!el) return;
      if (!msg) { el.hidden = true; el.textContent = ''; return; }
      el.textContent = msg;
      el.className = 'shogi-feedback ' + (isErr ? 'is-err' : 'is-ok');
      el.hidden = false;
    },

    _bindEvents() {
      const self = this;
      document.getElementById('btnShogiClose').addEventListener('click', () => self.close());
      document.getElementById('btnShogiFlip').addEventListener('click', () => {
        self.flipped = !self.flipped;
        self.render();
      });

      document.getElementById('btnShogiNew').addEventListener('click', () => {
        if (self.online.active) {
          self.toast('Đang ở phòng Online — hãy rời phòng để tạo ván mới.');
          return;
        }
        self.startLocalGame();
      });

      document.getElementById('btnShogiUndo').addEventListener('click', () => self.handleUndo());
      document.getElementById('btnShogiResign').addEventListener('click', () => self.handleResign());

      document.getElementById('btnShogiPromoYes').addEventListener('click', () => self._resolvePromo(true));
      document.getElementById('btnShogiPromoNo').addEventListener('click', () => self._resolvePromo(false));

      // Side tabs
      const tabs = this.overlay.querySelectorAll('[data-shogi-tab]');
      tabs.forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.getAttribute('data-shogi-tab');
          tabs.forEach((t) => t.classList.toggle('is-active', t === btn));
          self.overlay.querySelectorAll('[data-shogi-pane]').forEach((p) => {
            p.hidden = p.getAttribute('data-shogi-pane') !== target;
          });
          if (target === 'online') self._syncOnlinePanel();
        });
      });

      // Setup controls
      const modeSel = document.getElementById('shogiModeSelect');
      modeSel.addEventListener('change', () => {
        document.getElementById('shogiBotOpts').hidden = modeSel.value !== 'bot';
      });
      document.getElementById('btnShogiApplySetup').addEventListener('click', () => {
        if (self.online.active) self.leaveOnlineRoom(true);
        self.mode = modeSel.value;
        self.botStars = Number(document.getElementById('shogiBotLevel').value) || 2;
        self.humanSide = Number(document.getElementById('shogiHumanSide').value) || SENTE;
        self.timerMinutes = Number(document.getElementById('shogiTimerSelect').value) || 0;
        self.allowUndo = document.getElementById('shogiAllowUndo').checked;
        self.showCoords = document.getElementById('shogiShowCoords').checked;
        self.flipped = self.mode === 'bot' && self.humanSide === GOTE;
        self.startLocalGame();
        self.toast('Đã áp dụng cài đặt Shogi!');
      });

      // Board pointer interaction
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        const cell = self._eventToCell(e);
        if (cell) self._handleCellClick(cell.r, cell.c);
      });

      // Hand tray clicks (delegated)
      this.overlay.addEventListener('click', (e) => {
        const handBtn = e.target.closest('[data-shogi-hand]');
        if (handBtn) {
          const sd = Number(handBtn.getAttribute('data-shogi-side'));
          const tp = handBtn.getAttribute('data-shogi-hand');
          self._handleHandClick(sd, tp);
          return;
        }
        const delBtn = e.target.closest('[data-shogi-del-hist]');
        if (delBtn) {
          const uid = global.MixFirebase && global.MixFirebase.getUser() && global.MixFirebase.getUser().uid;
          const rid = delBtn.getAttribute('data-shogi-del-hist');
          if (uid && global.MixLocalHistory) {
            global.MixLocalHistory.remove(uid, rid);
            if (global.MixFirebase) global.MixFirebase.deleteRoom(rid);
            self._renderShogiHistory();
            self.toast('Đã xóa phòng Shogi khỏi danh sách.');
          }
        }
      });

      // Online Shogi bindings
      const joinInp = document.getElementById('shogiJoinCode');
      const createInp = document.getElementById('shogiCreateCode');
      [joinInp, createInp].forEach((inp) => {
        inp.addEventListener('input', () => {
          const clean = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
          if (inp.value !== clean) inp.value = clean;
        });
      });

      document.getElementById('btnShogiGenCode').addEventListener('click', () => {
        if (global.MixFirebase) {
          createInp.value = global.MixFirebase.generateRoomCode();
        }
      });

      document.getElementById('btnShogiOpenLogin').addEventListener('click', () => {
        self.close();
        const btn = document.getElementById('btnNavAuth');
        if (btn) btn.click();
      });

      document.getElementById('btnShogiCreateRoom').addEventListener('click', async () => {
        self._setOnlineFeedback('');
        if (!global.MixFirebase || !global.MixFirebase.getUser()) {
          self._syncOnlinePanel();
          return;
        }
        const code = createInp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
        createInp.value = code;
        if (!global.MixFirebase.isValidRoomCode(code)) {
          self._setOnlineFeedback('Mã phòng phải gồm đúng 10 ký tự (A–Z, 0–9).', true);
          return;
        }
        const hostColor = Number(document.getElementById('shogiOnlineSide').value) || SENTE;
        const timerMinutes = Number(document.getElementById('shogiOnlineTimer').value) || 0;
        const allowUndo = document.getElementById('shogiOnlineUndo').checked;
        const btn = document.getElementById('btnShogiCreateRoom');
        btn.disabled = true;
        const res = await global.MixFirebase.createRoomWithCode(code, {
          gameType: 'shogi', hostColor, timerMinutes, allowUndo, size: 9
        });
        btn.disabled = false;
        if (!res.ok) {
          self._setOnlineFeedback(res.message, true);
          return;
        }
        createInp.value = '';
        self._enterOnlineRoom(res);
      });

      document.getElementById('btnShogiJoinRoom').addEventListener('click', async () => {
        self._setOnlineFeedback('');
        if (!global.MixFirebase || !global.MixFirebase.getUser()) {
          self._syncOnlinePanel();
          return;
        }
        const code = joinInp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
        joinInp.value = code;
        if (!global.MixFirebase.isValidRoomCode(code)) {
          self._setOnlineFeedback('Mã phòng phải gồm đúng 10 ký tự (A–Z, 0–9).', true);
          return;
        }
        const btn = document.getElementById('btnShogiJoinRoom');
        btn.disabled = true;
        const res = await global.MixFirebase.joinRoomByCode(code);
        btn.disabled = false;
        if (!res.ok) {
          self._setOnlineFeedback(res.message, true);
          return;
        }
        if (res.room && res.room.gameType !== 'shogi') {
          self._setOnlineFeedback('Mã phòng này không phải phòng Cờ Shogi!', true);
          return;
        }
        joinInp.value = '';
        self._enterOnlineRoom(res);
      });

      document.getElementById('btnShogiCopyCode').addEventListener('click', () => {
        if (!this.online.roomCode) return;
        const c = this.online.roomCode;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(c).then(() => self.toast('Đã sao chép mã: ' + c)).catch(() => self.toast('Mã: ' + c));
        } else {
          self.toast('Mã: ' + c);
        }
      });

      document.getElementById('btnShogiConfirmReady').addEventListener('click', async () => {
        if (!this.online.active || !this.online.roomId) return;
        const btn = document.getElementById('btnShogiConfirmReady');
        btn.disabled = true;
        const res = await global.MixFirebase.confirmRoomReady(this.online.roomId);
        btn.disabled = false;
        if (!res.ok) {
          self.toast(res.message || 'Không thể xác nhận.');
          return;
        }
        self.toast(res.status === 'playing' ? 'Cả hai đã xác nhận — bắt đầu!' : 'Đã xác nhận! Đang chờ đối thủ...');
      });

      document.getElementById('btnShogiLeaveRoom').addEventListener('click', () => self.leaveOnlineRoom(false));

      document.getElementById('btnShogiClearHist').addEventListener('click', () => {
        const user = global.MixFirebase && global.MixFirebase.getUser();
        if (!user || !global.MixLocalHistory) return;
        const list = global.MixLocalHistory.list(user.uid).filter((x) => x.gameType === 'shogi');
        list.forEach((x) => {
          global.MixLocalHistory.remove(user.uid, x.roomId);
          if (global.MixFirebase) global.MixFirebase.deleteRoom(x.roomId);
        });
        self._renderShogiHistory();
        self.toast('Đã xóa lịch sử Shogi.');
      });

      window.addEventListener('resize', () => {
        if (this.opened) this.resize();
      });

      document.addEventListener('keydown', (e) => {
        if (this.opened && e.key === 'Escape') {
          if (this.pendingPromo) {
            this.pendingPromo = null;
            document.getElementById('shogiPromoModal').hidden = true;
            return;
          }
          e.preventDefault();
          this.close();
        }
      });
    },

    isOpen() {
      return this.opened;
    },

    open() {
      if (!this.initDom()) return;
      this.lastFocus = document.activeElement;
      this.opened = true;
      this.overlay.hidden = false;
      document.body.classList.add('shogi-open');
      this._syncOnlinePanel();
      if (global.MixI18n && typeof global.MixI18n.applyAll === 'function') {
        global.MixI18n.applyAll();
      }
      this.resize();
      this.render();
      this._maybeScheduleBot();
    },

    close() {
      if (!this.opened) return;
      clearTimeout(this.botTimer);
      this._stopClock();
      this.opened = false;
      this.overlay.hidden = true;
      document.body.classList.remove('shogi-open');
      if (this.lastFocus && typeof this.lastFocus.focus === 'function') {
        try { this.lastFocus.focus({ preventScroll: true }); } catch (_) {}
      }
    },

    startLocalGame() {
      clearTimeout(this.botTimer);
      this.online.active = false;
      this.game = new ShogiGame({ allowUndo: this.allowUndo });
      this._clearSelection();
      this._setupClock(this.timerMinutes);
      this.render();
      this._maybeScheduleBot();
    },

    _clearSelection() {
      this.selectedIdx = null;
      this.selectedHandType = null;
      this.selectedMoves = [];
      this.pendingPromo = null;
      const pm = document.getElementById('shogiPromoModal');
      if (pm) pm.hidden = true;
    },

    _canInteract() {
      if (!this.game || this.game.phase !== 'playing' || this.pendingPromo) return false;
      if (this.online.active) {
        return this.online.status === 'playing' && this.game.turn === this.online.mySide;
      }
      if (this.mode === 'bot') {
        return this.game.turn === this.humanSide;
      }
      return true;
    },

    _handleHandClick(side, type) {
      if (!this._canInteract() || side !== this.game.turn) return;
      if (this.selectedHandType === type) {
        this._clearSelection();
        this.render();
        return;
      }
      const drops = this.game.getDropsFor(type);
      if (!drops.length) {
        this.toast('Không có ô hợp lệ để thả quân này (Nifu / hết đường đi).');
        return;
      }
      this.selectedIdx = null;
      this.selectedHandType = type;
      this.selectedMoves = drops;
      this.render();
    },

    _handleCellClick(r, c) {
      if (!this._canInteract()) return;
      const idx = r * SIZE + c;

      // 1. If hand piece selected -> drop
      if (this.selectedHandType) {
        const hit = this.selectedMoves.find((m) => m.drop && m.toIdx === idx);
        if (hit) {
          const tp = this.selectedHandType;
          this._clearSelection();
          this._executeDrop(tp, idx);
          return;
        }
        this._clearSelection();
        this.render();
        return;
      }

      // 2. If board piece selected -> move
      if (this.selectedIdx !== null) {
        const matching = this.selectedMoves.filter((m) => !m.drop && m.toIdx === idx);
        if (matching.length === 1) {
          const mv = matching[0];
          this._clearSelection();
          this._executeMove(mv.fromIdx, mv.toIdx, mv.promote);
          return;
        }
        if (matching.length === 2) {
          // Optional promotion!
          this.pendingPromo = { fromIdx: this.selectedIdx, toIdx: idx };
          document.getElementById('shogiPromoModal').hidden = false;
          return;
        }
      }

      // 3. Select friendly piece
      const p = this.game.board[idx];
      if (p && p.side === this.game.turn) {
        if (this.selectedIdx === idx) {
          this._clearSelection();
        } else {
          const moves = this.game.getMovesFrom(idx);
          this.selectedIdx = idx;
          this.selectedHandType = null;
          this.selectedMoves = moves;
          if (!moves.length) this.toast('Quân này hiện không có nước đi hợp lệ.');
        }
        this.render();
        return;
      }

      this._clearSelection();
      this.render();
    },

    _resolvePromo(promote) {
      if (!this.pendingPromo) return;
      const { fromIdx, toIdx } = this.pendingPromo;
      this._clearSelection();
      this._executeMove(fromIdx, toIdx, promote);
    },

    _executeMove(fromIdx, toIdx, promote) {
      if (this.online.active) {
        global.MixFirebase.pushAction(this.online.roomId, {
          t: 'smove', fromIdx, toIdx, promote: Boolean(promote), side: this.online.mySide
        }).then((r) => { if (!r.ok) this.toast(r.message || 'Lỗi gửi nước đi.'); });
        return;
      }
      const res = this.game.playMove(fromIdx, toIdx, promote);
      if (res.ok) this._afterMove(res);
      else this.toast(res.message);
    },

    _executeDrop(pieceType, toIdx) {
      if (this.online.active) {
        global.MixFirebase.pushAction(this.online.roomId, {
          t: 'sdrop', pieceType, toIdx, side: this.online.mySide
        }).then((r) => { if (!r.ok) this.toast(r.message || 'Lỗi thả quân.'); });
        return;
      }
      const res = this.game.playDrop(pieceType, toIdx);
      if (res.ok) this._afterMove(res);
      else this.toast(res.message);
    },

    _afterMove(res) {
      if (global.GoSound) {
        if (res.captured > 0) global.GoSound.playCapture(1);
        else global.GoSound.playStone();
      }
      if (res.givesCheck && !res.finished) this.toast('Chiếu tướng (王手)!');
      if (res.finished) {
        this._stopClock();
        this.toast(this._resultMessage());
      }
      this.clock.lastTick = Date.now();
      this.render();
      this._maybeScheduleBot();
    },

    _maybeScheduleBot() {
      clearTimeout(this.botTimer);
      if (this.online.active || this.mode !== 'bot' || this.game.phase !== 'playing') return;
      if (this.game.turn === this.humanSide) return;
      this.botTimer = setTimeout(() => {
        if (!this.opened || this.game.phase !== 'playing' || this.game.turn === this.humanSide) return;
        const mv = chooseBotMove(this.game, this.botStars);
        if (!mv) return;
        const res = mv.drop
          ? this.game.playDrop(mv.pieceType, mv.toIdx)
          : this.game.playMove(mv.fromIdx, mv.toIdx, mv.promote);
        if (res.ok) this._afterMove(res);
      }, 280);
    },

    handleUndo() {
      if (!this.allowUndo || !this.game || this.game.undoStack.length === 0) return;
      if (this.online.active) {
        if (this.online.status !== 'playing') return;
        global.MixFirebase.pushAction(this.online.roomId, { t: 'undo', side: this.online.mySide });
        return;
      }
      this.game.undo();
      if (this.mode === 'bot' && this.game.turn !== this.humanSide && this.game.undoStack.length > 0) {
        this.game.undo();
      }
      this._clearSelection();
      this.render();
    },

    handleResign() {
      if (!this.game || this.game.phase !== 'playing') return;
      if (this.online.active) {
        global.MixFirebase.pushAction(this.online.roomId, { t: 'resign', side: this.online.mySide }, { status: 'finished' });
        return;
      }
      this.game.resign(this.mode === 'bot' ? this.humanSide : this.game.turn);
      this._stopClock();
      this._clearSelection();
      this.toast(this._resultMessage());
      this.render();
    },

    // =========================================================================
    // Clock
    // =========================================================================

    _setupClock(minutes) {
      this._stopClock();
      const mins = Number(minutes) || 0;
      this.clock.enabled = mins > 0;
      this.clock.remain = { 1: mins * 60000, 2: mins * 60000 };
      this.clock.lastTick = Date.now();
      if (this.clock.enabled) {
        this.clock.interval = setInterval(() => this._tickClock(), 250);
      }
    },

    _stopClock() {
      if (this.clock.interval) {
        clearInterval(this.clock.interval);
        this.clock.interval = null;
      }
    },

    _tickClock() {
      if (!this.clock.enabled || !this.game || this.game.phase !== 'playing') return;
      if (this.online.active && this.online.status !== 'playing') return;
      const now = Date.now();
      const dt = now - this.clock.lastTick;
      this.clock.lastTick = now;
      const turn = this.game.turn;
      this.clock.remain[turn] = Math.max(0, this.clock.remain[turn] - dt);
      this._renderClocks();
      if (this.clock.remain[turn] <= 0) {
        this._stopClock();
        if (this.online.active && turn === this.online.mySide) {
          global.MixFirebase.pushAction(this.online.roomId, { t: 'timeout', side: turn }, { status: 'finished' });
        } else if (!this.online.active) {
          this.game.timeout(turn);
          this.toast(this._resultMessage());
          this.render();
        }
      }
    },

    _fmtClock(ms) {
      const s = Math.max(0, Math.ceil(ms / 1000));
      const m = Math.floor(s / 60);
      const sec = s % 60;
      return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
    },

    _renderClocks() {
      const topSide = this.flipped ? SENTE : GOTE;
      const botSide = this.flipped ? GOTE : SENTE;
      const tc = document.getElementById('shogiTopClock');
      const bc = document.getElementById('shogiBotClock');
      if (!this.clock.enabled) { tc.hidden = true; bc.hidden = true; return; }
      tc.hidden = false;
      bc.hidden = false;
      tc.textContent = this._fmtClock(this.clock.remain[topSide]);
      bc.textContent = this._fmtClock(this.clock.remain[botSide]);
    },

    // =========================================================================
    // Dedicated Shogi Online Room Code System
    // =========================================================================

    _syncOnlinePanel() {
      const user = global.MixFirebase ? global.MixFirebase.getUser() : null;
      document.getElementById('shogiOnlineAuthNotice').hidden = Boolean(user);
      document.getElementById('shogiOnlineControls').hidden = !user;
      this._renderShogiHistory();
    },

    _renderShogiHistory() {
      const wrap = document.getElementById('shogiHistoryList');
      const clearBtn = document.getElementById('btnShogiClearHist');
      const user = global.MixFirebase && global.MixFirebase.getUser();
      if (!user || !global.MixLocalHistory) {
        wrap.innerHTML = '<div class="shogi-empty">Chưa có trận Shogi nào đã kết thúc.</div>';
        clearBtn.hidden = true;
        return;
      }
      const list = global.MixLocalHistory.list(user.uid).filter((x) => x.gameType === 'shogi');
      clearBtn.hidden = list.length === 0;
      if (!list.length) {
        wrap.innerHTML = '<div class="shogi-empty">Chưa có trận Shogi nào đã kết thúc.</div>';
        return;
      }
      wrap.innerHTML = list.map((e) => {
        const w = e.result ? e.result.winner : 0;
        const lbl = w === e.myColor ? 'Thắng' : (w ? 'Thua' : 'Hòa');
        const codeStr = e.roomCode ? (' · ' + e.roomCode) : '';
        return '<div class="shogi-hist-item">' +
          '<span><strong>' + lbl + '</strong> · ' + (e.moveNumber || 0) + ' nước' + codeStr + '</span>' +
          '<button type="button" class="shogi-btn shogi-btn--sm shogi-btn--danger" data-shogi-del-hist="' + e.roomId + '">Xóa</button>' +
        '</div>';
      }).join('');
    },

    _enterOnlineRoom(joined) {
      clearTimeout(this.botTimer);
      const room = joined.room;
      const cfg = room.config || {};
      this.mode = 'online';
      this.online = {
        active: true,
        roomId: joined.roomId || room.id,
        roomCode: room.roomCode || null,
        role: joined.role,
        mySide: joined.myColor === GOTE ? GOTE : SENTE,
        status: room.status || 'waiting',
        host: room.host || null,
        guest: room.guest || null,
        rawActions: [],
        appliedCount: 0,
        savedHistory: false
      };
      this.allowUndo = Boolean(cfg.allowUndo);
      this.flipped = this.online.mySide === GOTE;
      this.game = new ShogiGame({ allowUndo: this.allowUndo });
      this._clearSelection();
      this._setupClock(Number(cfg.timerMinutes) || 0);

      global.MixFirebase.subscribeRoom(
        this.online.roomId,
        (snap) => this._handleRoomSnapshot(snap),
        (err) => this.toast(err.message)
      );
      if (Array.isArray(room.actions) && room.actions.length) {
        this._applyOnlineActions(room.actions);
      }
      this.render();
      this.toast(this.online.status === 'waiting'
        ? ('Đã tạo phòng Shogi mã: ' + this.online.roomCode)
        : 'Đã vào phòng Shogi! Hãy nhấn "Xác nhận đấu".');
    },

    _handleRoomSnapshot(room) {
      if (!this.online.active) return;
      if (!room) {
        this.toast('Phòng Shogi đã đóng.');
        this.leaveOnlineRoom(true);
        return;
      }
      this.online.status = room.status || this.online.status;
      this.online.roomCode = room.roomCode || this.online.roomCode;
      this.online.host = room.host || this.online.host;
      this.online.guest = room.guest || this.online.guest;
      if (Array.isArray(room.actions)) {
        this.online.rawActions = room.actions.slice();
        if (room.actions.length > this.online.appliedCount) {
          this._applyOnlineActions(room.actions);
        }
      }
      this.render();
    },

    _applyOnlineActions(actions) {
      let justFinished = false;
      while (this.online.appliedCount < actions.length) {
        const act = actions[this.online.appliedCount++];
        if (!act || !act.t) continue;
        let res = null;
        if (act.t === 'smove') res = this.game.playMove(act.fromIdx, act.toIdx, act.promote);
        else if (act.t === 'sdrop') res = this.game.playDrop(act.pieceType, act.toIdx);
        else if (act.t === 'undo') this.game.undo();
        else if (act.t === 'resign') res = this.game.resign(act.side);
        else if (act.t === 'timeout') res = this.game.timeout(act.side);
        if (res && res.finished) justFinished = true;
      }
      if (justFinished || this.game.phase === 'finished') {
        this.online.status = 'finished';
        this._stopClock();
        this._saveFinishedOnline();
        this.toast(this._resultMessage());
      }
    },

    _saveFinishedOnline() {
      if (this.online.savedHistory) return;
      const user = global.MixFirebase && global.MixFirebase.getUser();
      if (!user || !global.MixLocalHistory || !this.online.roomId) return;
      this.online.savedHistory = true;
      global.MixLocalHistory.save(user.uid, {
        roomId: this.online.roomId,
        roomCode: this.online.roomCode,
        finishedAt: Date.now(),
        gameType: 'shogi',
        config: { timerMinutes: this.timerMinutes, allowUndo: this.allowUndo },
        host: this.online.host,
        guest: this.online.guest,
        myColor: this.online.mySide,
        actions: this.online.rawActions.slice(),
        result: this.game.result,
        moveNumber: this.game.moveNumber
      });
      this._renderShogiHistory();
    },

    leaveOnlineRoom(silent) {
      if (global.MixFirebase) global.MixFirebase.unsubscribeRoom();
      this.online.active = false;
      this.online.roomId = null;
      this.online.roomCode = null;
      this.mode = document.getElementById('shogiModeSelect').value || 'pvp';
      this.flipped = this.mode === 'bot' && this.humanSide === GOTE;
      this.startLocalGame();
      if (!silent) this.toast('Đã rời phòng Shogi Online.');
    },

    // =========================================================================
    // Rendering
    // =========================================================================

    _resultMessage() {
      if (!this.game || !this.game.result) return 'Ván cờ đã kết thúc.';
      const res = this.game.result;
      if (res.winner === 0) return 'Hòa cờ (Sennichite — lặp 4 lần)!';
      const winName = res.winner === SENTE ? 'Sente (☗)' : 'Gote (☖)';
      if (res.reason === 'checkmate') return 'Chiếu hết (詰み)! ' + winName + ' thắng!';
      if (res.reason === 'resign') return winName + ' thắng do đối thủ đầu hàng!';
      if (res.reason === 'timeout') return winName + ' thắng do hết thời gian!';
      return winName + ' thắng!';
    },

    resize() {
      const wrap = document.getElementById('shogiBoardWrap');
      if (!wrap || !this.canvas) return;
      const isWide = window.innerWidth >= 820;
      const maxW = isWide
        ? Math.min(window.innerWidth - 400, 620)
        : (window.innerWidth - 40);
      const maxH = Math.min((window.innerHeight - 220) / 1.07, 620);
      const size = Math.floor(Math.max(260, Math.min(maxW, maxH)));
      this.cssSize = size;
      this.dpr = Math.min(window.devicePixelRatio || 1, 3);
      this.canvas.style.width = size + 'px';
      this.canvas.style.height = Math.round(size * 1.07) + 'px';
      const pxW = Math.round(size * this.dpr);
      const pxH = Math.round(size * 1.07 * this.dpr);
      if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
        this.canvas.width = pxW;
        this.canvas.height = pxH;
      }
      const cssH = size * 1.07;
      this.padX = this.showCoords ? Math.max(22, size * 0.055) : 12;
      this.padY = this.showCoords ? Math.max(22, cssH * 0.052) : 12;
      this.cellW = (size - this.padX * 2) / SIZE;
      this.cellH = (cssH - this.padY * 2) / SIZE;
      this.render();
    },

    _eventToCell(e) {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const vc = Math.floor((x - this.padX) / this.cellW);
      const vr = Math.floor((y - this.padY) / this.cellH);
      if (vr < 0 || vr >= SIZE || vc < 0 || vc >= SIZE) return null;
      return {
        r: this.flipped ? (SIZE - 1 - vr) : vr,
        c: this.flipped ? (SIZE - 1 - vc) : vc
      };
    },

    render() {
      if (!this.canvas || !this.game) return;
      this._renderStatusAndHands();

      const ctx = this.ctx;
      const w = this.cssSize;
      const h = w * 1.07;
      const gw = this.cellW * SIZE;
      const gh = this.cellH * SIZE;

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Rich Kaya-wood board surface
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#E9C98E');
      bg.addColorStop(0.5, '#DFB874');
      bg.addColorStop(1, '#CE9F58');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Last move highlight
      if (this.game.lastMove) {
        const lm = this.game.lastMove;
        if (!lm.drop && lm.fromIdx >= 0) {
          this._fillCell(ctx, Math.floor(lm.fromIdx / SIZE), lm.fromIdx % SIZE, 'rgba(255, 232, 120, 0.36)');
        }
        this._fillCell(ctx, Math.floor(lm.toIdx / SIZE), lm.toIdx % SIZE, 'rgba(255, 198, 66, 0.50)');
      }

      // Selected piece highlight
      if (this.selectedIdx !== null) {
        this._fillCell(ctx, Math.floor(this.selectedIdx / SIZE), this.selectedIdx % SIZE, 'rgba(42, 138, 92, 0.36)');
      }

      // Check halo on King
      if (this.game.inCheck) {
        const kIdx = findKingIdx(this.game.board, this.game.turn);
        if (kIdx !== -1) {
          this._fillCell(ctx, Math.floor(kIdx / SIZE), kIdx % SIZE, 'rgba(220, 48, 38, 0.42)');
        }
      }

      // Grid lines
      ctx.strokeStyle = 'rgba(62, 38, 16, 0.82)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= SIZE; i++) {
        const x = this.padX + i * this.cellW;
        const y = this.padY + i * this.cellH;
        ctx.moveTo(x, this.padY);
        ctx.lineTo(x, this.padY + gh);
        ctx.moveTo(this.padX, y);
        ctx.lineTo(this.padX + gw, y);
      }
      ctx.stroke();

      // 4 traditional hoshi dots separating the promotion zones
      ctx.fillStyle = '#3E2610';
      [[3, 3], [3, 6], [6, 3], [6, 6]].forEach(([dr, dc]) => {
        ctx.beginPath();
        ctx.arc(this.padX + dc * this.cellW, this.padY + dr * this.cellH, 3, 0, Math.PI * 2);
        ctx.fill();
      });

      // Coordinates
      if (this.showCoords) {
        ctx.fillStyle = 'rgba(62, 38, 16, 0.82)';
        ctx.font = '600 ' + Math.max(9, Math.min(12, this.cellW * 0.24)).toFixed(1) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let vc = 0; vc < SIZE; vc++) {
          const fc = this.flipped ? (SIZE - 1 - vc) : vc;
          ctx.fillText(FILE_NUMS[fc], this.padX + (vc + 0.5) * this.cellW, this.padY * 0.5);
        }
        for (let vr = 0; vr < SIZE; vr++) {
          const fr = this.flipped ? (SIZE - 1 - vr) : vr;
          ctx.fillText(RANK_JP[fr], this.padX + gw + (w - (this.padX + gw)) * 0.5, this.padY + (vr + 0.5) * this.cellH);
        }
      }

      // Draw Shogi pentagonal pieces (駒)
      for (let i = 0; i < TOTAL; i++) {
        const p = this.game.board[i];
        if (!p) continue;
        const r = Math.floor(i / SIZE);
        const c = i % SIZE;
        this._drawTile(ctx, r, c, p);
      }

      // Draw legal move indicators
      if (this.selectedMoves.length > 0) {
        const seen = new Set();
        for (let i = 0; i < this.selectedMoves.length; i++) {
          const mv = this.selectedMoves[i];
          if (seen.has(mv.toIdx)) continue;
          seen.add(mv.toIdx);
          const tr = Math.floor(mv.toIdx / SIZE);
          const tc = mv.toIdx % SIZE;
          const vr = this.flipped ? (SIZE - 1 - tr) : tr;
          const vc = this.flipped ? (SIZE - 1 - tc) : tc;
          const cx = this.padX + (vc + 0.5) * this.cellW;
          const cy = this.padY + (vr + 0.5) * this.cellH;
          if (this.game.board[mv.toIdx]) {
            ctx.save();
            ctx.strokeStyle = '#C92A1E';
            ctx.lineWidth = 2.4;
            ctx.strokeRect(this.padX + vc * this.cellW + 2, this.padY + vr * this.cellH + 2, this.cellW - 4, this.cellH - 4);
            ctx.restore();
          } else {
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(this.cellW, this.cellH) * 0.14, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(32, 118, 76, 0.82)';
            ctx.fill();
            ctx.restore();
          }
        }
      }

      ctx.restore();
    },

    _fillCell(ctx, r, c, color) {
      const vr = this.flipped ? (SIZE - 1 - r) : r;
      const vc = this.flipped ? (SIZE - 1 - c) : c;
      ctx.fillStyle = color;
      ctx.fillRect(this.padX + vc * this.cellW + 0.5, this.padY + vr * this.cellH + 0.5, this.cellW - 1, this.cellH - 1);
    },

    _drawTile(ctx, r, c, piece) {
      const vr = this.flipped ? (SIZE - 1 - r) : r;
      const vc = this.flipped ? (SIZE - 1 - c) : c;
      const cx = this.padX + (vc + 0.5) * this.cellW;
      const cy = this.padY + (vr + 0.5) * this.cellH;
      const pw = this.cellW * 0.84;
      const ph = this.cellH * 0.86;
      const isUp = this.flipped ? (piece.side === GOTE) : (piece.side === SENTE);

      ctx.save();
      ctx.translate(cx, cy);
      if (!isUp) ctx.rotate(Math.PI);

      // Shadow
      ctx.beginPath();
      ctx.moveTo(0, -ph * 0.48 + 2);
      ctx.lineTo(pw * 0.36, -ph * 0.28 + 2);
      ctx.lineTo(pw * 0.47, ph * 0.48 + 2);
      ctx.lineTo(-pw * 0.47, ph * 0.48 + 2);
      ctx.lineTo(-pw * 0.36, -ph * 0.28 + 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(42, 24, 6, 0.34)';
      ctx.fill();

      // Pentagonal wood tile
      const g = ctx.createLinearGradient(-pw * 0.4, -ph * 0.4, pw * 0.4, ph * 0.4);
      g.addColorStop(0, '#FDF1D3');
      g.addColorStop(0.65, '#F2D79B');
      g.addColorStop(1, '#DCB570');
      ctx.beginPath();
      ctx.moveTo(0, -ph * 0.48);
      ctx.lineTo(pw * 0.36, -ph * 0.28);
      ctx.lineTo(pw * 0.47, ph * 0.48);
      ctx.lineTo(-pw * 0.47, ph * 0.48);
      ctx.lineTo(-pw * 0.36, -ph * 0.28);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#6B4318';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Kanji (red for promoted pieces!)
      ctx.fillStyle = piece.promoted ? '#B51F16' : '#1E140A';
      const fs = Math.max(12, Math.min(24, pw * 0.56));
      ctx.font = '700 ' + fs.toFixed(1) + 'px "Noto Serif JP", "Yu Mincho", "MS Mincho", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pieceLabel(piece), 0, ph * 0.08);

      ctx.restore();
    },

    _renderStatusAndHands() {
      const topSide = this.flipped ? SENTE : GOTE;
      const botSide = this.flipped ? GOTE : SENTE;

      const nameFor = (sd) => {
        const base = sd === SENTE ? '☗ Sente (Đen)' : '☖ Gote (Trắng)';
        if (this.online.active) {
          const p = (this.online.host && this.online.host.color === sd)
            ? this.online.host
            : ((this.online.guest && this.online.guest.color === sd) ? this.online.guest : null);
          return base + (p && p.name ? (' · ' + p.name) : '');
        }
        if (this.mode === 'bot' && sd !== this.humanSide) return base + ' · Bot ' + this.botStars + '★';
        return base;
      };

      document.getElementById('shogiTopName').textContent = nameFor(topSide);
      document.getElementById('shogiBotName').textContent = nameFor(botSide);

      const renderHand = (elId, side) => {
        const h = this.game.hands[side];
        const html = HAND_ORDER.map((t) => {
          const cnt = h[t] || 0;
          if (cnt <= 0) return '';
          const sel = this.selectedHandType === t && this.game.turn === side;
          return '<button type="button" class="shogi-hand-btn' + (sel ? ' is-sel' : '') +
            '" data-shogi-side="' + side + '" data-shogi-hand="' + t + '" title="' + pieceName(t, false) + '">' +
            PIECE_INFO[t].jp + (cnt > 1 ? '<sup>' + cnt + '</sup>' : '') + '</button>';
        }).join('');
        document.getElementById(elId).innerHTML = html || '<span class="shogi-hand-empty">—</span>';
      };
      renderHand('shogiTopPieces', topSide);
      renderHand('shogiBotPieces', botSide);

      // Status pill
      const statusEl = document.getElementById('shogiStatusText');
      if (this.game.phase === 'finished') {
        statusEl.textContent = this._resultMessage();
      } else {
        statusEl.textContent = (this.game.turn === SENTE ? 'Lượt: ☗ Sente (Đen)' : 'Lượt: ☖ Gote (Trắng)') +
          (this.game.inCheck ? ' · CHIẾU TƯỚNG!' : (' · Nước ' + this.game.moveNumber));
      }

      // Online bar
      const oBar = document.getElementById('shogiOnlineBar');
      oBar.hidden = !this.online.active;
      if (this.online.active) {
        const me = this.online.role === 'guest' ? this.online.guest : this.online.host;
        const needConfirm = this.online.status === 'ready' && me && !me.ready;
        document.getElementById('btnShogiCopyCode').hidden = !this.online.roomCode || this.online.status === 'finished';
        document.getElementById('btnShogiConfirmReady').hidden = !needConfirm;
        const cp = this.online.roomCode ? ('Mã: ' + this.online.roomCode + ' · ') : '';
        document.getElementById('shogiOnlineBarText').textContent =
          this.online.status === 'waiting' ? (cp + 'Đang chờ đối thủ nhập mã...')
            : (this.online.status === 'ready'
              ? (needConfirm ? (cp + 'Đối thủ đã vào — nhấn "Xác nhận đấu"!') : (cp + 'Đã xác nhận, chờ đối thủ...'))
              : (this.online.status === 'finished' ? (cp + 'Trận đấu đã kết thúc') : (cp + 'Đang đấu trực tuyến')));
      }

      document.getElementById('btnShogiUndo').disabled = !this.allowUndo || this.game.undoStack.length === 0 || (this.online.active && this.online.status !== 'playing');
      document.getElementById('btnShogiResign').disabled = this.game.phase !== 'playing' || (this.online.active && this.online.status !== 'playing');
      this._renderClocks();
    }
  };

  global.MixShogi = MixShogi;
})(window);
