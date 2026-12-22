/**
 * Mix-chess App Controller — Unified offline controller for Cờ Vây (Go) & Cờ Đam (Checkers).
 * Supports 2-player local hotseat, 1-to-3-star Bot, timed matches with pause/resume,
 * vector-crisp zoom & pan, post-game replay (1s/3s/5s), and zero match saving.
 */
(function (global) {
  'use strict';

  const { EMPTY, BLACK, WHITE, RULESET_DEFAULTS, formatCoord, GoGame } = global.GoEngine;
  const GoBot = global.GoBot;
  const GoBoard = global.GoBoard;

  const CheckersEngine = global.CheckersEngine;
  const { CheckersGame, VARIANTS: CHECKERS_VARIANTS, formatSquare: formatCheckersSquare } = CheckersEngine;
  const CheckersBot = global.CheckersBot;
  const CheckersBoard = global.CheckersBoard;

  const XiangqiEngine = global.XiangqiEngine;
  const { XiangqiGame, formatCoord: formatXiangqiCoord, pieceName: xiangqiPieceName } = XiangqiEngine;
  const XiangqiBot = global.XiangqiBot;
  const XiangqiBoard = global.XiangqiBoard;
  const CaroEngine = global.CaroEngine;
  const { CaroGame, formatCoord: formatCaroCoord } = CaroEngine;
  const CaroBot = global.CaroBot;
  const CaroBoard = global.CaroBoard;
  const CommanderEngine = global.CommanderEngine;
  const { CommanderGame, formatCoord: formatCmdCoord, unitName: cmdUnitName } = CommanderEngine;
  const CommanderBot = global.CommanderBot;
  const CommanderBoard = global.CommanderBoard;
  const ChessEngine = global.ChessEngine;
  const { ChessGame, formatSquare: formatChessSquare, pieceName: chessPieceName } = ChessEngine;
  const ChessBot = global.ChessBot;
  const ChessBoard = global.ChessBoard;

  const GoSound = global.GoSound;
  const MixFirebase = global.MixFirebase;
  const MixLocalHistory = global.MixLocalHistory;
  const MixI18n = global.MixI18n;

  const ALLOWED_TIMERS_19 = [0, 60, 120, 180, 240];
  const ALLOWED_TIMERS_ALL = [0, 20, 60, 120, 180, 240];

  const $ = function (id) { return document.getElementById(id); };

  const dom = {
    headerMeta: $('headerMeta'),
    btnNavGo: $('btnNavGo'),
    btnNavCheckers: $('btnNavCheckers'),
    btnNavXiangqi: $('btnNavXiangqi'),
    btnNavChess: $('btnNavChess'),
    btnNavCaro: $('btnNavCaro'),
    btnNavCommander: $('btnNavCommander'),
    btnNavOnline: $('btnNavOnline'),
    navOnlineBadge: $('navOnlineBadge'),
    btnBotMode: $('btnBotMode'),
    btnHelp: $('btnHelp'),
    langDropdown: $('langDropdown'),
    btnLangToggle: $('btnLangToggle'),
    langBtnCode: $('langBtnCode'),
    langMenu: $('langMenu'),
    btnAuth: $('btnAuth'),
    navAuthAvatar: $('navAuthAvatar'),
    navAuthLabel: $('navAuthLabel'),
    btnSound: $('btnSound'),
    btnNewGameTop: $('btnNewGameTop'),

    // Mobile player bar
    mobileCardBlack: $('mobileCardBlack'),
    mobileCardWhite: $('mobileCardWhite'),
    mobileBadgeBlack: $('mobileBadgeBlack'),
    mobileBadgeWhite: $('mobileBadgeWhite'),
    mobileNameBlack: $('mobileNameBlack'),
    mobileNameWhite: $('mobileNameWhite'),
    mobileCapBlack: $('mobileCapBlack'),
    mobileCapWhite: $('mobileCapWhite'),
    mobileCapBlackUnit: $('mobileCapBlackUnit'),
    mobileCapWhiteUnit: $('mobileCapWhiteUnit'),
    mobileClockBlack: $('mobileClockBlack'),
    mobileClockWhite: $('mobileClockWhite'),
    mobileMoveNum: $('mobileMoveNum'),

    // Board stage
    onlineBar: $('onlineBar'),
    onlineDot: $('onlineDot'),
    onlineStatusText: $('onlineStatusText'),
    btnCopyRoomCode: $('btnCopyRoomCode'),
    btnKickGuest: $('btnKickGuest'),
    btnBlockGuest: $('btnBlockGuest'),
    btnConfirmMatch: $('btnConfirmMatch'),
    btnLeaveOnline: $('btnLeaveOnline'),
    clockPauseBar: $('clockPauseBar'),
    clockPauseText: $('clockPauseText'),
    btnToggleClockPause: $('btnToggleClockPause'),
    clockPauseBtnLabel: $('clockPauseBtnLabel'),
    gobanFrame: $('gobanFrame'),
    gobanCanvas: $('gobanCanvas'),
    checkersCanvas: $('checkersCanvas'),
    xiangqiCanvas: $('xiangqiCanvas'),
    caroCanvas: $('caroCanvas'),
    commanderCanvas: $('commanderCanvas'),
    chessCanvas: $('chessCanvas'),
    boardToast: $('boardToast'),
    zoomBar: $('zoomBar'),
    btnZoomOut: $('btnZoomOut'),
    btnZoomIn: $('btnZoomIn'),
    btnZoomReset: $('btnZoomReset'),
    btnZoomResetChip: $('btnZoomResetChip'),
    zoomHint: $('zoomHint'),
    scoringBanner: $('scoringBanner'),
    liveScoreBlack: $('liveScoreBlack'),
    liveScoreWhite: $('liveScoreWhite'),
    confirmBar: $('confirmBar'),
    confirmCoord: $('confirmCoord'),
    btnCancelMove: $('btnCancelMove'),
    btnConfirmMove: $('btnConfirmMove'),

    // Desktop rail
    turnStoneIndicator: $('turnStoneIndicator'),
    turnLabel: $('turnLabel'),
    turnSub: $('turnSub'),
    cardBlack: $('cardBlack'),
    cardWhite: $('cardWhite'),
    deskBadgeBlack: $('deskBadgeBlack'),
    deskBadgeWhite: $('deskBadgeWhite'),
    nameBlack: $('nameBlack'),
    nameWhite: $('nameWhite'),
    roleBlack: $('roleBlack'),
    roleWhite: $('roleWhite'),
    metricLabelBlack: $('metricLabelBlack'),
    metricLabelWhite: $('metricLabelWhite'),
    metricExtraLabelBlack: $('metricExtraLabelBlack'),
    metricExtraLabelWhite: $('metricExtraLabelWhite'),
    capBlack: $('capBlack'),
    capWhite: $('capWhite'),
    komiMetricBlack: $('komiMetricBlack'),
    komiMetricWhite: $('komiMetricWhite'),
    handicapValue: $('handicapValue'),
    komiValue: $('komiValue'),
    clockBlack: $('clockBlack'),
    clockWhite: $('clockWhite'),

    // Scoring panel (Go)
    scoringPanel: $('scoringPanel'),
    scoringPanelTitle: $('scoringPanelTitle'),
    scoringRulesetChip: $('scoringRulesetChip'),
    scoringHint: $('scoringHint'),
    scoreLinesBlack: $('scoreLinesBlack'),
    scoreLinesWhite: $('scoreLinesWhite'),
    scoreTotalBlack: $('scoreTotalBlack'),
    scoreTotalWhite: $('scoreTotalWhite'),
    scoringVerdict: $('scoringVerdict'),
    scoringActions: $('scoringActions'),
    btnResumeGame: $('btnResumeGame'),
    btnFinalizeScore: $('btnFinalizeScore'),

    // Replay panel (shared Go & Checkers)
    replayPanel: $('replayPanel'),
    replayCounter: $('replayCounter'),
    replayMoveDesc: $('replayMoveDesc'),
    replaySlider: $('replaySlider'),
    btnReplayFirst: $('btnReplayFirst'),
    btnReplayPrev: $('btnReplayPrev'),
    btnReplayPlayPause: $('btnReplayPlayPause'),
    replayPlayLabel: $('replayPlayLabel'),
    btnReplayNext: $('btnReplayNext'),
    btnReplayLast: $('btnReplayLast'),
    btnShowResultAgain: $('btnShowResultAgain'),
    btnReplayNewGame: $('btnReplayNewGame'),

    // Action docks
    playActionDock: $('playActionDock'),
    actionGrid: $('actionGrid'),
    btnUndo: $('btnUndo'),
    btnRedo: $('btnRedo'),
    btnPass: $('btnPass'),
    btnDraw: $('btnDraw'),
    btnResign: $('btnResign'),

    mobileScoringDock: $('mobileScoringDock'),
    btnMobileResume: $('btnMobileResume'),
    btnMobileDetails: $('btnMobileDetails'),
    btnMobileFinalize: $('btnMobileFinalize'),

    // Preferences
    toggleCoords: $('toggleCoords'),
    toggleMoveNumbers: $('toggleMoveNumbers'),
    toggleConfirmMove: $('toggleConfirmMove'),
    prefMoveNumbersRow: $('prefMoveNumbersRow'),
    prefConfirmMoveRow: $('prefConfirmMoveRow'),

    // Footer meta
    metaSize: $('metaSize'),
    metaRuleset: $('metaRuleset'),
    metaUndo: $('metaUndo'),

    // New Game Modal
    modalNewGame: $('modalNewGame'),
    newGameTitle: $('newGameTitle'),
    newGameSubtitle: $('newGameSubtitle'),
    newGameForm: $('newGameForm'),
    botSettingsBox: $('botSettingsBox'),
    botLevelHint: $('botLevelHint'),
    modalColorBadge1: $('modalColorBadge1'),
    modalColorBadge2: $('modalColorBadge2'),
    modalColorLabel1: $('modalColorLabel1'),
    modalColorLabel2: $('modalColorLabel2'),
    goOptionsGroup: $('goOptionsGroup'),
    checkersOptionsGroup: $('checkersOptionsGroup'),
    caroOptionsGroup: $('caroOptionsGroup'),
    inputKomi: $('inputKomi'),
    btnKomiMinus: $('btnKomiMinus'),
    btnKomiPlus: $('btnKomiPlus'),
    selectHandicap: $('selectHandicap'),
    selectTimer: $('selectTimer'),
    optTimer20: $('optTimer20'),
    timerHint: $('timerHint'),

    // Rules Modal
    modalHelp: $('modalHelp'),

    // Result Modal
    modalResult: $('modalResult'),
    resultSubtitle: $('resultSubtitle'),
    resultStone: $('resultStone'),
    resultWinner: $('resultWinner'),
    resultMargin: $('resultMargin'),
    resultScoreTable: $('resultScoreTable'),
    modalScoreBlack: $('modalScoreBlack'),
    modalScoreWhite: $('modalScoreWhite'),
    modalTotalBlack: $('modalTotalBlack'),
    modalTotalWhite: $('modalTotalWhite'),
    btnStartReplayFromResult: $('btnStartReplayFromResult'),
    btnResultNewGame: $('btnResultNewGame'),

    // Resign Modal
    modalResign: $('modalResign'),
    resignMessage: $('resignMessage'),
    btnConfirmResign: $('btnConfirmResign'),

    // Auth Modal
    modalAuth: $('modalAuth'),
    authTitle: $('authTitle'),
    authSubtitle: $('authSubtitle'),
    authTabs: $('authTabs'),
    authFeedback: $('authFeedback'),
    loginForm: $('loginForm'),
    loginEmail: $('loginEmail'),
    loginPassword: $('loginPassword'),
    btnToggleLoginPw: $('btnToggleLoginPw'),
    btnForgotPassword: $('btnForgotPassword'),
    btnLoginSubmit: $('btnLoginSubmit'),
    registerForm: $('registerForm'),
    regDisplayName: $('regDisplayName'),
    regEmail: $('regEmail'),
    regPassword: $('regPassword'),
    regPasswordConfirm: $('regPasswordConfirm'),
    btnRegisterSubmit: $('btnRegisterSubmit'),
    authProfilePane: $('authProfilePane'),
    profileAvatar: $('profileAvatar'),
    profileName: $('profileName'),
    profileEmail: $('profileEmail'),
    btnProfileGoOnline: $('btnProfileGoOnline'),
    btnToggleChangePw: $('btnToggleChangePw'),
    btnLogout: $('btnLogout'),
    changePasswordSection: $('changePasswordSection'),
    pwCooldownBanner: $('pwCooldownBanner'),
    changePasswordForm: $('changePasswordForm'),
    pwCurrent: $('pwCurrent'),
    pwNew: $('pwNew'),
    pwNewConfirm: $('pwNewConfirm'),
    btnChangePwSubmit: $('btnChangePwSubmit'),
    regNotice: $('regNotice'),

    // Admin Console
    btnNavAdmin: $('btnNavAdmin'),
    navAdminBadge: $('navAdminBadge'),
    modalAdmin: $('modalAdmin'),
    adminTabs: $('adminTabs'),
    adminBody: $('adminBody'),
    adminFeedback: $('adminFeedback'),
    adminSearch: $('adminSearch'),
    adminMemberList: $('adminMemberList'),
    adminMemberCount: $('adminMemberCount'),
    adminRequestList: $('adminRequestList'),
    adminRequestCount: $('adminRequestCount'),
    tabAdminRequestsBadge: $('tabAdminRequestsBadge'),
    tabAdminBlockedBadge: $('tabAdminBlockedBadge'),
    adminBlockedCount: $('adminBlockedCount'),
    adminBlockedList: $('adminBlockedList'),
    toggleRegOpen: $('toggleRegOpen'),
    toggleReqApproval: $('toggleReqApproval'),

    // Online Friends, Invites & History Modal
    modalOnline: $('modalOnline'),
    onlineAuthGate: $('onlineAuthGate'),
    btnOnlineNeedAuth: $('btnOnlineNeedAuth'),
    onlineTabs: $('onlineTabs'),
    tabFriendsBadge: $('tabFriendsBadge'),
    tabInvitesBadge: $('tabInvitesBadge'),
    onlineLobbyBody: $('onlineLobbyBody'),
    onlineFeedback: $('onlineFeedback'),
    addFriendForm: $('addFriendForm'),
    inputFriendEmail: $('inputFriendEmail'),
    btnAddFriendSubmit: $('btnAddFriendSubmit'),
    incomingFriendReqsWrap: $('incomingFriendReqsWrap'),
    incomingFriendReqsList: $('incomingFriendReqsList'),
    friendsCountTag: $('friendsCountTag'),
    friendsList: $('friendsList'),
    outgoingFriendReqsWrap: $('outgoingFriendReqsWrap'),
    outgoingFriendReqsList: $('outgoingFriendReqsList'),
    incomingInvitesList: $('incomingInvitesList'),
    outgoingInvitesList: $('outgoingInvitesList'),
    btnClearAllHistory: $('btnClearAllHistory'),
    finishedRoomsList: $('finishedRoomsList'),

    // Room Code & Public Lobby Tab
    tabPublicBadge: $('tabPublicBadge'),
    publicRoomsCountTag: $('publicRoomsCountTag'),
    publicRoomsList: $('publicRoomsList'),
    codeInputGroup: $('codeInputGroup'),
    publicRoomNotice: $('publicRoomNotice'),
    joinRoomCodeForm: $('joinRoomCodeForm'),
    inputJoinRoomCode: $('inputJoinRoomCode'),
    btnJoinRoomCode: $('btnJoinRoomCode'),
    joinRoomCodeHint: $('joinRoomCodeHint'),
    createRoomCodeForm: $('createRoomCodeForm'),
    inputCreateRoomCode: $('inputCreateRoomCode'),
    btnRandomRoomCode: $('btnRandomRoomCode'),
    createRoomCodeHint: $('createRoomCodeHint'),
    createRoomGameType: $('createRoomGameType'),
    createRoomHostColor: $('createRoomHostColor'),
    createRoomTimer: $('createRoomTimer'),
    codeOptTimer20: $('codeOptTimer20'),
    createRoomAllowUndo: $('createRoomAllowUndo'),
    codeFixedRuleHint: $('codeFixedRuleHint'),
    codeGoOpts: $('codeGoOpts'),
    codeGoSize: $('codeGoSize'),
    codeGoRuleset: $('codeGoRuleset'),
    codeGoKomi: $('codeGoKomi'),
    codeGoHandicap: $('codeGoHandicap'),
    codeCheckersOpts: $('codeCheckersOpts'),
    codeCheckersVariant: $('codeCheckersVariant'),
    codeCheckersMandatory: $('codeCheckersMandatory'),
    codeCaroOpts: $('codeCaroOpts'),
    codeCaroSize: $('codeCaroSize'),
    codeCaroVariant: $('codeCaroVariant'),
    btnCreateRoomCode: $('btnCreateRoomCode'),

    // Match Invite Setup Modal
    modalInviteSetup: $('modalInviteSetup'),
    inviteSetupTitle: $('inviteSetupTitle'),
    inviteTargetSubtitle: $('inviteTargetSubtitle'),
    inviteSetupForm: $('inviteSetupForm'),
    invGoOpts: $('invGoOpts'),
    invCheckersOpts: $('invCheckersOpts'),
    invCaroOpts: $('invCaroOpts'),
    invKomi: $('invKomi'),
    btnInvKomiMinus: $('btnInvKomiMinus'),
    btnInvKomiPlus: $('btnInvKomiPlus'),
    invHandicap: $('invHandicap'),
    invHostColor: $('invHostColor'),
    invTimer: $('invTimer'),
    invOptTimer20: $('invOptTimer20'),
    btnSendInviteSubmit: $('btnSendInviteSubmit')
  };

  // =========================================================================
  // Application State (in-memory only, zero match saving)
  // =========================================================================

  let activeGameType = 'go'; // 'go' | 'checkers' | 'xiangqi' | 'chess' | 'caro' | 'commander'
  let lastBoardLayoutSig = '';
  let goGame = null;
  let checkersGame = null;
  let xiangqiGame = null;
  let caroGame = null;
  let commanderGame = null;
  let chessGame = null;
  let goBoard = null;
  let checkersBoard = null;
  let xiangqiBoard = null;
  let caroBoard = null;
  let commanderBoard = null;
  let chessBoard = null;

  let toastTimer = null;
  let botTimerId = null;

  const matchMode = {
    type: 'pvp',       // 'pvp' | 'bot' | 'online'
    botStars: 2,       // 1 | 2 | 3
    humanColor: BLACK  // BLACK(1) | WHITE(2)
  };

  const online = {
    active: false,
    roomId: null,
    roomCode: null,
    mode: 'invite',    // 'invite' | 'code'
    role: null,        // 'host' | 'guest'
    myColor: BLACK,
    status: 'playing', // 'waiting' | 'ready' | 'playing' | 'finished'
    config: null,
    host: null,
    guest: null,
    rawActions: [],
    appliedCount: 0,
    pendingSend: false,
    openOnlineAfterAuth: false,
    savedHistoryForRoom: false
  };

  const social = {
    friends: [],       // accepted [{ pairId, other }]
    incomingReqs: [],
    outgoingReqs: [],
    incomingInvites: [],
    outgoingInvites: [],
    publicRooms: [],
    inviteTarget: null,
    seenIncomingInviteIds: new Set(),
    enteredAcceptedInviteIds: new Set()
  };

  const clock = {
    enabled: false,
    userPaused: false,
    initialMinutes: 0,
    remaining: { [BLACK]: 0, [WHITE]: 0 },
    lastTick: null,
    intervalId: null
  };

  const replay = {
    active: false,
    frames: [],
    index: 0,
    playing: false,
    speedMs: 1000,
    timerId: null
  };

  const isCoarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

  const prefs = {
    soundEnabled: true,
    showCoords: true,
    showMoveNumbers: false,
    confirmMode: isCoarsePointer
  };

  function isCheckers() {
    return activeGameType === 'checkers';
  }

  function isXiangqi() {
    return activeGameType === 'xiangqi';
  }

  function isCaro() {
    return activeGameType === 'caro';
  }

  function isCommander() {
    return activeGameType === 'commander';
  }

  function isChess() {
    return activeGameType === 'chess';
  }

  function currentGame() {
    if (activeGameType === 'checkers') return checkersGame;
    if (activeGameType === 'xiangqi') return xiangqiGame;
    if (activeGameType === 'caro') return caroGame;
    if (activeGameType === 'commander') return commanderGame;
    if (activeGameType === 'chess') return chessGame;
    return goGame;
  }

  function currentBoard() {
    if (activeGameType === 'checkers') return checkersBoard;
    if (activeGameType === 'xiangqi') return xiangqiBoard;
    if (activeGameType === 'caro') return caroBoard;
    if (activeGameType === 'commander') return commanderBoard;
    if (activeGameType === 'chess') return chessBoard;
    return goBoard;
  }

  function setElHidden(el, shouldHide) {
    if (!el) return;
    if (shouldHide) el.setAttribute('hidden', '');
    else el.removeAttribute('hidden');
  }

  function formatScoreNum(val) {
    return Number.isInteger(val) ? String(val) : val.toFixed(1);
  }

  function formatClock(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    if (totalSec >= 3600) {
      const hours = Math.floor(totalSec / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      return hours + ':' + String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
    }
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return String(min).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
  }

  function formatTimerLabel(minutes) {
    if (!minutes) return 'Không giới hạn';
    if (minutes === 20) return '20 phút';
    return (minutes / 60) + ' tiếng';
  }

  function colorName(color, gameTypeOverride) {
    const gt = gameTypeOverride || activeGameType;
    if (gt === 'commander') return color === BLACK ? 'Đỏ' : 'Xanh';
    if (gt === 'caro') return color === BLACK ? 'X' : 'O';
    if (gt === 'xiangqi') return color === BLACK ? 'Đỏ' : 'Đen';
    return color === BLACK ? 'Đen' : 'Trắng';
  }

  function botInfo() {
    return GoBot.LEVELS[matchMode.botStars] || GoBot.LEVELS[2];
  }

  function isBotMode() {
    return matchMode.type === 'bot';
  }

  function isBotColor(color) {
    return isBotMode() && color !== matchMode.humanColor;
  }

  function isBotTurn() {
    const g = currentGame();
    return isBotMode() && g && g.phase === 'playing' && g.turn !== matchMode.humanColor;
  }

  function isClockPaused() {
    const g = currentGame();
    return clock.enabled && clock.userPaused && g && g.phase === 'playing';
  }

  function isOnlineMode() {
    return online.active && matchMode.type === 'online';
  }

  function isMyOnlineTurn() {
    const g = currentGame();
    return isOnlineMode() && online.status === 'playing' && !online.pendingSend && g && g.phase === 'playing' && g.turn === online.myColor;
  }

  function onlinePlayerByColor(color) {
    if (!isOnlineMode()) return null;
    if (online.host && online.host.color === color) return online.host;
    if (online.guest && online.guest.color === color) return online.guest;
    return null;
  }

  function playerLabel(color) {
    if (isOnlineMode()) {
      const p = onlinePlayerByColor(color);
      if (p) {
        return color === online.myColor ? (p.name + ' (Bạn)') : p.name;
      }
      return color === online.myColor ? ('Bạn (' + colorName(color) + ')') : 'Đang chờ...';
    }
    if (!isBotMode()) return 'Quân ' + colorName(color);
    if (color === matchMode.humanColor) return 'Bạn (' + colorName(color) + ')';
    return 'Bot ' + botInfo().starsText;
  }

  function showToast(message, durationMs) {
    if (!dom.boardToast) return;
    clearTimeout(toastTimer);
    dom.boardToast.textContent = message;
    dom.boardToast.hidden = false;
    toastTimer = setTimeout(function () {
      dom.boardToast.hidden = true;
    }, durationMs || 2400);
  }

  // =========================================================================
  // Modals & Rules Tabs
  // =========================================================================

  function anyModalOpen() {
    return (
      !dom.modalNewGame.hidden ||
      !dom.modalHelp.hidden ||
      !dom.modalResult.hidden ||
      !dom.modalResign.hidden ||
      !dom.modalAuth.hidden ||
      !dom.modalOnline.hidden ||
      !dom.modalInviteSetup.hidden ||
      !dom.modalAdmin.hidden
    );
  }

  function openModal(el) {
    el.hidden = false;
    pauseClockTick();
    cancelPendingBotMove();
    stopReplayAuto();
  }

  function closeModal(el) {
    el.hidden = true;
    const g = currentGame();
    if (!anyModalOpen() && g && g.phase === 'playing' && !clock.userPaused) {
      resumeClockTick();
      if (isBotTurn()) scheduleBotMove();
    }
  }

  function closeAllModals() {
    dom.modalNewGame.hidden = true;
    dom.modalHelp.hidden = true;
    dom.modalResult.hidden = true;
    dom.modalResign.hidden = true;
    dom.modalAuth.hidden = true;
    dom.modalOnline.hidden = true;
    dom.modalInviteSetup.hidden = true;
    dom.modalAdmin.hidden = true;
    const g = currentGame();
    if (g && g.phase === 'playing' && !clock.userPaused) {
      resumeClockTick();
      if (isBotTurn()) scheduleBotMove();
    }
  }

  function selectRulesTab(tabName) {
    const tabs = dom.modalHelp.querySelectorAll('[data-rules-tab]');
    const panes = dom.modalHelp.querySelectorAll('[data-rules-pane]');
    for (let i = 0; i < tabs.length; i++) {
      const active = tabs[i].getAttribute('data-rules-tab') === tabName;
      tabs[i].classList.toggle('is-active', active);
      tabs[i].setAttribute('aria-selected', String(active));
    }
    for (let i = 0; i < panes.length; i++) {
      panes[i].hidden = panes[i].getAttribute('data-rules-pane') !== tabName;
    }
  }

  // =========================================================================
  // Bot Turn Scheduler (Go & Checkers)
  // =========================================================================

  function cancelPendingBotMove() {
    if (botTimerId !== null) {
      clearTimeout(botTimerId);
      botTimerId = null;
    }
  }

  function scheduleBotMove() {
    cancelPendingBotMove();
    if (!isBotTurn() || anyModalOpen() || clock.userPaused) return;

    const delayMs = matchMode.botStars === 1 ? 340 : matchMode.botStars === 2 ? 410 : 460;
    botTimerId = setTimeout(function () {
      botTimerId = null;
      executeBotMove();
    }, delayMs);
  }

  function executeBotMove() {
    if (!isBotTurn() || anyModalOpen() || clock.userPaused) return;

    if (isChess()) {
      const move = ChessBot.chooseMove(chessGame, matchMode.botStars);
      if (!move) return;
      const res = chessGame.playMove(move.fromIdx, move.toIdx, move.promotion || 0);
      if (res.ok) {
        if (res.captured > 0) GoSound.playCapture(1);
        else GoSound.playStone();
        if (res.promotion) showToast('Phong ' + chessPieceName(res.promotion) + '!', 1900);
        else if (res.givesCheck && !res.finished) showToast('Chiếu Vua!', 1800);
        if (clock.enabled) clock.lastTick = Date.now();
        if (res.finished) {
          stopClockInterval();
          clock.userPaused = false;
          initReplayForFinishedGame();
          syncAllUI();
          openResultModal();
          return;
        }
        syncAllUI();
      }
      return;
    }

    if (isCommander()) {
      const move = CommanderBot.chooseMove(commanderGame, matchMode.botStars);
      if (!move) return;
      const res = commanderGame.playMove(move.fromIdx, move.toIdx);
      if (res.ok) {
        if (res.captured > 0) GoSound.playCapture(1);
        else GoSound.playStone();
        if (res.promotedHero) showToast('Phong Quân Anh Hùng ★!', 2200);
        else if (res.givesCheck && !res.finished) showToast('Chiếu Tư lệnh!', 1800);
        if (clock.enabled) clock.lastTick = Date.now();
        if (res.finished) {
          stopClockInterval();
          clock.userPaused = false;
          initReplayForFinishedGame();
          syncAllUI();
          openResultModal();
          return;
        }
        syncAllUI();
      }
      return;
    }

    if (isCaro()) {
      const move = CaroBot.chooseMove(caroGame, matchMode.botStars);
      if (!move) return;
      const res = caroGame.playMove(move.r, move.c);
      if (res.ok) {
        GoSound.playStone();
        if (clock.enabled) clock.lastTick = Date.now();
        if (res.finished) {
          stopClockInterval();
          clock.userPaused = false;
          initReplayForFinishedGame();
          syncAllUI();
          openResultModal();
          return;
        }
        syncAllUI();
      }
      return;
    }

    if (isXiangqi()) {
      const move = XiangqiBot.chooseMove(xiangqiGame, matchMode.botStars);
      if (!move) return;
      const res = xiangqiGame.playMove(move.fromIdx, move.toIdx);
      if (res.ok) {
        if (res.captured > 0) GoSound.playCapture(1);
        else GoSound.playStone();
        if (res.givesCheck && !res.finished) showToast('Chiếu tướng!', 1800);
        if (clock.enabled) clock.lastTick = Date.now();
        if (res.finished) {
          stopClockInterval();
          clock.userPaused = false;
          initReplayForFinishedGame();
          syncAllUI();
          openResultModal();
          return;
        }
        syncAllUI();
      }
      return;
    }

    if (isCheckers()) {
      const move = CheckersBot.chooseMove(checkersGame, matchMode.botStars);
      if (!move) return;
      const res = checkersGame.playMove(move);
      if (res.ok) {
        if (res.captured > 0) {
          GoSound.playCapture(res.captured);
          if (res.captured >= 2) {
            showToast('Bot ăn liên hoàn ' + res.captured + ' quân!', 2200);
          }
        } else {
          GoSound.playStone();
        }
        if (res.promotes) {
          showToast('Quân Bot phong Vua!', 1800);
        }
        if (clock.enabled) clock.lastTick = Date.now();
        if (res.finished) {
          stopClockInterval();
          clock.userPaused = false;
          initReplayForFinishedGame();
          syncAllUI();
          openResultModal();
          return;
        }
        syncAllUI();
      }
      return;
    }

    // Go Bot
    const decision = GoBot.chooseMove(goGame, matchMode.botStars);
    let res;
    if (decision.type === 'play') {
      res = goGame.playMove(decision.r, decision.c);
      if (res.ok) {
        if (res.captured > 0) {
          GoSound.playCapture(res.captured);
          if (res.captured >= 3) {
            showToast('Bot bắt ' + res.captured + ' quân!', 2100);
          }
        } else {
          GoSound.playStone();
        }
        if (clock.enabled) clock.lastTick = Date.now();
        syncAllUI();
        return;
      }
    }

    res = goGame.pass();
    if (res.ok) {
      GoSound.playPass();
      if (res.enteredScoring) {
        clock.userPaused = false;
        pauseClockTick();
        showToast('Cả hai bên đều bỏ lượt — chuyển sang tính điểm.', 2800);
      } else {
        showToast('Bot ' + botInfo().starsText + ' bỏ lượt.', 2200);
      }
      syncAllUI();
    }
  }

  // =========================================================================
  // Clock Management & Pause/Resume
  // =========================================================================

  function configureClock(minutes) {
    stopClockInterval();
    const mins = Math.max(0, Number(minutes) || 0);
    clock.initialMinutes = mins;
    clock.enabled = mins > 0;
    clock.userPaused = false;
    if (clock.enabled) {
      const ms = mins * 60 * 1000;
      clock.remaining[BLACK] = ms;
      clock.remaining[WHITE] = ms;
      clock.lastTick = null;
      startClockInterval();
    } else {
      clock.remaining[BLACK] = 0;
      clock.remaining[WHITE] = 0;
    }
    renderClocks();
  }

  function toggleClockPause() {
    const g = currentGame();
    if (!clock.enabled || !g || g.phase !== 'playing') return;
    clock.userPaused = !clock.userPaused;
    if (clock.userPaused) {
      pauseClockTick();
      cancelPendingBotMove();
      if (activeGameType === 'go' && goBoard) goBoard.clearStaged();
      if (isCheckers() && checkersBoard) { checkersBoard.clearSelection(); checkersBoard.render(); }
      if (isXiangqi() && xiangqiBoard) { xiangqiBoard.clearSelection(); xiangqiBoard.render(); }
      GoSound.playPass();
      showToast('Đã tạm dừng đồng hồ.', 1800);
    } else {
      resumeClockTick();
      GoSound.playStone(0, 0.5);
      showToast('Tiếp tục tính giờ.', 1600);
      if (isBotTurn()) scheduleBotMove();
    }
    syncAllUI();
  }

  function startClockInterval() {
    stopClockInterval();
    if (!clock.enabled) return;
    clock.lastTick = Date.now();
    clock.intervalId = setInterval(tickClock, 250);
  }

  function stopClockInterval() {
    if (clock.intervalId !== null) {
      clearInterval(clock.intervalId);
      clock.intervalId = null;
    }
    clock.lastTick = null;
  }

  function pauseClockTick() {
    clock.lastTick = null;
  }

  function resumeClockTick() {
    const g = currentGame();
    if (clock.enabled && !clock.userPaused && g && g.phase === 'playing' && !anyModalOpen()) {
      clock.lastTick = Date.now();
    }
  }

  function tickClock() {
    const g = currentGame();
    if (!clock.enabled || clock.userPaused || !g || g.phase !== 'playing' || anyModalOpen()) {
      clock.lastTick = null;
      return;
    }
    if (g.moveNumber === 0) {
      clock.lastTick = Date.now();
      return;
    }
    const now = Date.now();
    if (clock.lastTick === null) {
      clock.lastTick = now;
      return;
    }
    const elapsed = now - clock.lastTick;
    clock.lastTick = now;

    const active = g.turn;
    clock.remaining[active] = Math.max(0, clock.remaining[active] - elapsed);
    renderClocks();

    if (clock.remaining[active] <= 0) {
      cancelPendingBotMove();
      stopClockInterval();
      clock.userPaused = false;
      if (isOnlineMode()) {
        if (active === online.myColor) {
          sendOnlineAction({ t: 'timeout', side: active }, { status: 'finished' });
        }
        return;
      }
      g.timeout(active);
      GoSound.playInvalid();
      initReplayForFinishedGame();
      syncAllUI();
      openResultModal();
    }
  }

  function renderClocks() {
    const show = clock.enabled;
    dom.clockBlack.hidden = !show;
    dom.clockWhite.hidden = !show;
    dom.mobileClockBlack.hidden = !show;
    dom.mobileClockWhite.hidden = !show;
    if (!show) return;

    const bStr = formatClock(clock.remaining[BLACK]);
    const wStr = formatClock(clock.remaining[WHITE]);
    const bLow = clock.remaining[BLACK] < 60000;
    const wLow = clock.remaining[WHITE] < 60000;

    dom.clockBlack.textContent = bStr;
    dom.clockWhite.textContent = wStr;
    dom.mobileClockBlack.textContent = bStr;
    dom.mobileClockWhite.textContent = wStr;

    dom.clockBlack.classList.toggle('is-low', bLow);
    dom.clockWhite.classList.toggle('is-low', wLow);
    dom.mobileClockBlack.classList.toggle('is-low', bLow);
    dom.mobileClockWhite.classList.toggle('is-low', wLow);
  }

  function renderClockPauseBar() {
    const g = currentGame();
    const show = clock.enabled && g && g.phase === 'playing' && !isOnlineMode();
    dom.clockPauseBar.hidden = !show;
    if (!show) return;

    const paused = clock.userPaused;
    dom.clockPauseBar.classList.toggle('is-paused', paused);
    dom.clockPauseText.textContent = paused
      ? 'Đã tạm dừng đồng hồ'
      : (g.moveNumber === 0 ? 'Đồng hồ chờ nước đi đầu tiên' : 'Đồng hồ đang chạy');
    dom.clockPauseBtnLabel.textContent = paused ? 'Tiếp tục' : 'Tạm dừng';

    const pauseIcon = dom.btnToggleClockPause.querySelector('.icon-pause');
    const playIcon = dom.btnToggleClockPause.querySelector('.icon-play');
    setElHidden(pauseIcon, paused);
    setElHidden(playIcon, !paused);
  }

  // =========================================================================
  // Firebase Authentication & Real-Time Online Multiplayer
  // =========================================================================

  function setAuthFeedback(msg, type) {
    if (!msg) {
      dom.authFeedback.hidden = true;
      dom.authFeedback.textContent = '';
      dom.authFeedback.className = 'auth-feedback';
      return;
    }
    dom.authFeedback.textContent = msg;
    dom.authFeedback.className = 'auth-feedback' + (type ? (' is-' + type) : '');
    dom.authFeedback.hidden = false;
  }

  function setOnlineFeedback(msg, type) {
    if (!msg) {
      dom.onlineFeedback.hidden = true;
      dom.onlineFeedback.textContent = '';
      dom.onlineFeedback.className = 'auth-feedback';
      return;
    }
    dom.onlineFeedback.textContent = msg;
    dom.onlineFeedback.className = 'auth-feedback' + (type ? (' is-' + type) : '');
    dom.onlineFeedback.hidden = false;
  }

  function selectAuthTab(tabName) {
    setAuthFeedback('');
    const tabs = dom.authTabs.querySelectorAll('[data-auth-tab]');
    for (let i = 0; i < tabs.length; i++) {
      const active = tabs[i].getAttribute('data-auth-tab') === tabName;
      tabs[i].classList.toggle('is-active', active);
      tabs[i].setAttribute('aria-selected', String(active));
    }
    dom.loginForm.hidden = tabName !== 'login';
    dom.registerForm.hidden = tabName !== 'register';
    if (tabName === 'register') refreshRegistrationNotice();
  }

  function selectOnlineTab(tabName) {
    setOnlineFeedback('');
    const tabs = dom.onlineTabs.querySelectorAll('[data-online-tab]');
    const panes = dom.onlineLobbyBody.querySelectorAll('[data-online-pane]');
    for (let i = 0; i < tabs.length; i++) {
      const active = tabs[i].getAttribute('data-online-tab') === tabName;
      tabs[i].classList.toggle('is-active', active);
      tabs[i].setAttribute('aria-selected', String(active));
    }
    for (let i = 0; i < panes.length; i++) {
      panes[i].hidden = panes[i].getAttribute('data-online-pane') !== tabName;
    }
    if (tabName === 'history') {
      renderFinishedRoomsHistory();
    }
  }

  function syncAuthUI(user) {
    const signedIn = Boolean(user);
    dom.btnAuth.classList.toggle('is-signed-in', signedIn);
    const userIcon = dom.btnAuth.querySelector('.icon-auth-user');

    if (signedIn) {
      const initial = (user.displayName || user.email || 'K').trim().charAt(0).toUpperCase();
      dom.navAuthAvatar.textContent = initial;
      dom.navAuthAvatar.hidden = false;
      setElHidden(userIcon, true);
      dom.navAuthLabel.textContent = user.displayName || 'Tài khoản';

      dom.authTitle.textContent = 'Tài khoản của bạn';
      dom.authSubtitle.textContent = 'Đã đăng nhập qua Firebase';
      dom.authTabs.hidden = true;
      dom.loginForm.hidden = true;
      dom.registerForm.hidden = true;
      dom.authProfilePane.hidden = false;
      dom.profileAvatar.textContent = initial;
      dom.profileName.textContent = user.displayName || 'Kỳ thủ';
      dom.profileEmail.textContent = user.email || '';

      startSocialListeners();
      renderFinishedRoomsHistory();
    } else {
      dom.navAuthAvatar.hidden = true;
      setElHidden(userIcon, false);
      dom.navAuthLabel.textContent = 'Đăng nhập';

      dom.authTitle.textContent = 'Tài khoản Mix-chess';
      dom.authSubtitle.textContent = 'Đăng nhập hoặc đăng ký để chơi Online';
      dom.authTabs.hidden = false;
      dom.authProfilePane.hidden = true;
      selectAuthTab('login');

      social.friends = [];
      social.incomingReqs = [];
      social.outgoingReqs = [];
      social.incomingInvites = [];
      social.outgoingInvites = [];
      social.publicRooms = [];
      renderSocialLists();
      renderPublicRoomsList();
      updateSocialBadges();
    }

    syncAdminUI(user);
    dom.onlineAuthGate.hidden = signedIn;
    dom.onlineTabs.hidden = !signedIn;
    dom.onlineLobbyBody.hidden = !signedIn;
  }

  function startSocialListeners() {
    if (!MixFirebase || !MixFirebase.getUser()) return;
    MixFirebase.subscribeSocial({
      onFriends: function (data) {
        social.friends = data.accepted || [];
        social.incomingReqs = data.incoming || [];
        social.outgoingReqs = data.outgoing || [];
        renderSocialLists();
        updateSocialBadges();
      },
      onInvites: function (data) {
        const incoming = data.incoming || [];
        const outgoing = data.outgoing || [];
        const acceptedForMe = data.acceptedForMe || [];

        // Notify user if a brand-new incoming match invite arrives
        for (let i = 0; i < incoming.length; i++) {
          const inv = incoming[i];
          if (!social.seenIncomingInviteIds.has(inv.id)) {
            social.seenIncomingInviteIds.add(inv.id);
            showToast(inv.from.name + ' vừa mời bạn đấu ' + formatInviteSummary(inv) + '!', 3500);
          }
        }

        social.incomingInvites = incoming;
        social.outgoingInvites = outgoing;
        renderMatchInvitesLists();
        updateSocialBadges();

        // Automatically enter room when a friend accepts an invite we sent!
        for (let i = 0; i < acceptedForMe.length; i++) {
          const acc = acceptedForMe[i];
          if (!social.enteredAcceptedInviteIds.has(acc.id) && acc.roomId) {
            social.enteredAcceptedInviteIds.add(acc.id);
            if (!online.active || online.roomId !== acc.roomId) {
              MixFirebase.getRoom(acc.roomId).then(function (res) {
                if (res.ok && res.room && res.room.status === 'playing') {
                  enterOnlineRoom(res);
                }
              });
            }
          }
        }
      },
      onError: function (err) {
        if (!dom.modalOnline.hidden) {
          setOnlineFeedback(err.message, 'error');
        }
      }
    });

    if (typeof MixFirebase.subscribePublicRooms === 'function') {
      MixFirebase.subscribePublicRooms(
        function (rooms) {
          social.publicRooms = rooms || [];
          renderPublicRoomsList();
          updateSocialBadges();
        },
        function (err) {
          if (!dom.modalOnline.hidden && err && err.message) {
            setOnlineFeedback(err.message, 'error');
          }
        }
      );
    }
  }

  function renderPublicRoomsList() {
    if (!dom.publicRoomsList) return;
    const list = social.publicRooms || [];
    const user = MixFirebase ? MixFirebase.getUser() : null;
    if (dom.publicRoomsCountTag) {
      dom.publicRoomsCountTag.textContent = list.length + ' phòng';
    }
    if (list.length === 0) {
      dom.publicRoomsList.innerHTML = '<div class="lobby-empty">Chưa có ván đấu công khai nào đang chờ. Bạn có thể tạo phòng công khai ở mục "Tạo / Vào phòng".</div>';
      return;
    }
    dom.publicRoomsList.innerHTML = list.map(function (room) {
      const hostName = (room.host && room.host.name) ? room.host.name : 'Kỳ thủ';
      const isMine = user && room.host && room.host.uid === user.uid;
      const summary = formatInviteSummary({ gameType: room.gameType, config: room.config || {} });
      const btnHtml = isMine
        ? '<button type="button" class="btn-item-ghost" data-join-public="' + escapeHtml(room.id) + '">Vào lại</button>'
        : '<button type="button" class="btn-primary btn-item-sm" data-join-public="' + escapeHtml(room.id) + '">Vào chơi</button>';
      return (
        '<div class="lobby-room-item">' +
          '<div class="lobby-room-meta">' +
            '<strong>' + escapeHtml(summary) + (isMine ? ' (Phòng của bạn)' : '') + '</strong>' +
            '<small>Chủ phòng: ' + escapeHtml(hostName) + ' · Đang chờ đối thủ</small>' +
          '</div>' +
          '<div class="item-actions">' + btnHtml + '</div>' +
        '</div>'
      );
    }).join('');
  }

  function updateSocialBadges() {
    const fCount = social.incomingReqs.length;
    const iCount = social.incomingInvites.length;
    const total = fCount + iCount;

    dom.navOnlineBadge.textContent = String(total);
    dom.navOnlineBadge.hidden = total === 0;

    dom.tabFriendsBadge.textContent = String(fCount);
    dom.tabFriendsBadge.hidden = fCount === 0;

    dom.tabInvitesBadge.textContent = String(iCount);
    dom.tabInvitesBadge.hidden = iCount === 0;

    if (dom.tabPublicBadge) {
      const pCount = (social.publicRooms || []).length;
      dom.tabPublicBadge.textContent = String(pCount);
      dom.tabPublicBadge.hidden = pCount === 0;
    }
  }

  // =========================================================================
  // Registration notice (shown on the Sign-up tab) & Admin Console (admin only)
  // =========================================================================

  async function refreshRegistrationNotice() {
    if (!MixFirebase || !dom.regNotice) return;
    const s = await MixFirebase.getRegistrationSettings();
    dom.regNotice.classList.toggle('is-closed', !s.registrationOpen);
    if (!s.registrationOpen) {
      dom.regNotice.textContent = 'Admin đang tạm khóa chức năng đăng ký tài khoản mới.';
      dom.regNotice.hidden = false;
    } else if (s.requireApproval) {
      dom.regNotice.textContent = 'Đăng ký cần admin xét duyệt: sau khi gửi đơn, bạn chỉ đăng nhập được khi đơn được chấp nhận.';
      dom.regNotice.hidden = false;
    } else {
      dom.regNotice.hidden = true;
    }
    dom.btnRegisterSubmit.disabled = !s.registrationOpen;
  }

  const adminState = {
    users: [],
    settings: { registrationOpen: true, requireApproval: false },
    query: '',
    subscribed: false
  };

  const ADMIN_STATUS_LABELS = {
    active: 'Hoạt động',
    pending: 'Chờ duyệt',
    blocked: 'Đã khóa',
    deleted: 'Đã xóa',
    rejected: 'Bị từ chối'
  };

  function setAdminFeedback(msg, type) {
    if (!dom.adminFeedback) return;
    if (!msg) {
      dom.adminFeedback.hidden = true;
      dom.adminFeedback.textContent = '';
      dom.adminFeedback.className = 'auth-feedback';
      return;
    }
    dom.adminFeedback.textContent = msg;
    dom.adminFeedback.className = 'auth-feedback' + (type ? (' is-' + type) : '');
    dom.adminFeedback.hidden = false;
  }

  function selectAdminTab(tabName) {
    setAdminFeedback('');
    const tabs = dom.adminTabs.querySelectorAll('[data-admin-tab]');
    const panes = dom.adminBody.querySelectorAll('[data-admin-pane]');
    for (let i = 0; i < tabs.length; i++) {
      const active = tabs[i].getAttribute('data-admin-tab') === tabName;
      tabs[i].classList.toggle('is-active', active);
      tabs[i].setAttribute('aria-selected', String(active));
    }
    for (let i = 0; i < panes.length; i++) {
      panes[i].hidden = panes[i].getAttribute('data-admin-pane') !== tabName;
    }
  }

  function adminBtn(act, uid, label, cls) {
    return '<button type="button" class="' + cls + '" data-admin-act="' + act + '" data-uid="' + escapeHtml(uid) + '">' + label + '</button>';
  }

  function adminRowHtml(u) {
    const initial = (u.displayName || 'K').charAt(0).toUpperCase();
    const viewerIsSuper = Boolean(MixFirebase) && MixFirebase.isSuperAdmin();
    const targetIsSuper = Boolean(u.isSuperAdmin);
    const targetIsSub = Boolean(u.isSubAdmin);

    let pill;
    if (targetIsSuper) {
      pill = '<span class="status-pill is-admin">Admin tổng</span>';
    } else if (targetIsSub) {
      pill = '<span class="status-pill is-admin">Admin phụ</span>' +
        (u.status !== 'active' ? (' <span class="status-pill is-' + escapeHtml(u.status) + '">' + (ADMIN_STATUS_LABELS[u.status] || escapeHtml(u.status)) + '</span>') : '');
    } else {
      pill = '<span class="status-pill is-' + escapeHtml(u.status) + '">' + (ADMIN_STATUS_LABELS[u.status] || escapeHtml(u.status)) + '</span>';
    }

    let actions = '';
    const canModerate = !targetIsSuper && (viewerIsSuper || !targetIsSub);
    if (canModerate) {
      if (u.status === 'pending') {
        actions = adminBtn('approve', u.uid, 'Duyệt', 'btn-invite-primary') +
          adminBtn('reject', u.uid, 'Từ chối', 'btn-item-ghost btn-item-danger');
      } else if (u.status === 'active') {
        actions = adminBtn('block', u.uid, 'Chặn', 'btn-item-ghost') +
          adminBtn('delete', u.uid, 'Xóa', 'btn-item-ghost btn-item-danger');
      } else if (u.status === 'blocked') {
        actions = adminBtn('unblock', u.uid, 'Mở khóa', 'btn-invite-primary') +
          adminBtn('delete', u.uid, 'Xóa', 'btn-item-ghost btn-item-danger') +
          adminBtn('permdelete', u.uid, 'Xóa vĩnh viễn', 'btn-item-ghost btn-item-danger');
      } else {
        // Deleted / rejected accounts: Khôi phục + Chặn + Xóa vĩnh viễn
        actions = adminBtn('unblock', u.uid, 'Khôi phục', 'btn-item-ghost') +
          adminBtn('block', u.uid, 'Chặn', 'btn-item-ghost') +
          adminBtn('permdelete', u.uid, 'Xóa vĩnh viễn', 'btn-item-ghost btn-item-danger');
      }

      // Super Admin can promote any non-deleted account to Sub-Admin or demote any Sub-Admin
      if (viewerIsSuper && u.status !== 'deleted') {
        if (targetIsSub) {
          actions += adminBtn('demote', u.uid, 'Hủy admin phụ', 'btn-item-ghost');
        } else {
          actions += adminBtn('promote', u.uid, 'Phong admin phụ', 'btn-item-ghost');
        }
      }
    }

    return (
      '<div class="lobby-room-item">' +
        '<div class="friend-item-left">' +
          '<span class="friend-avatar">' + escapeHtml(initial) + '</span>' +
          '<div class="lobby-room-meta admin-member-meta">' +
            '<strong>' + escapeHtml(u.displayName) + pill + '</strong>' +
            '<small>' + escapeHtml(u.email) + (u.createdAt ? ' · ' + escapeHtml(formatDateTime(u.createdAt)) : '') + '</small>' +
          '</div>' +
        '</div>' +
        '<div class="item-actions admin-actions">' + actions + '</div>' +
      '</div>'
    );
  }

  function renderAdminPanel() {
    if (!dom.adminMemberList) return;
    const users = adminState.users;
    const q = adminState.query.trim().toLowerCase();
    const filtered = users.filter(function (u) {
      return !q || u.displayName.toLowerCase().indexOf(q) !== -1 || u.email.indexOf(q) !== -1;
    });

    dom.adminMemberCount.textContent = filtered.length + ' / ' + users.length;
    dom.adminMemberList.innerHTML = filtered.length === 0
      ? '<div class="lobby-empty">Không có thành viên nào phù hợp.</div>'
      : filtered.map(adminRowHtml).join('');

    const pending = users.filter(function (u) { return u.status === 'pending' && !u.isSuperAdmin; })
      .sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
    dom.adminRequestCount.textContent = String(pending.length);
    dom.adminRequestList.innerHTML = pending.length === 0
      ? '<div class="lobby-empty">Không có đơn đăng ký nào đang chờ duyệt.</div>'
      : pending.map(adminRowHtml).join('');

    const blocked = users.filter(function (u) { return u.status === 'blocked'; })
      .sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    if (dom.adminBlockedCount) dom.adminBlockedCount.textContent = String(blocked.length);
    if (dom.adminBlockedList) {
      dom.adminBlockedList.innerHTML = blocked.length === 0
        ? '<div class="lobby-empty">Chưa có tài khoản nào bị chặn.</div>'
        : blocked.map(adminRowHtml).join('');
    }
    if (dom.tabAdminBlockedBadge) {
      dom.tabAdminBlockedBadge.textContent = String(blocked.length);
      dom.tabAdminBlockedBadge.hidden = blocked.length === 0;
    }

    dom.tabAdminRequestsBadge.textContent = String(pending.length);
    dom.tabAdminRequestsBadge.hidden = pending.length === 0;
    dom.navAdminBadge.textContent = String(pending.length);
    dom.navAdminBadge.hidden = pending.length === 0;

    dom.toggleRegOpen.checked = adminState.settings.registrationOpen;
    dom.toggleReqApproval.checked = adminState.settings.requireApproval;
  }

  function syncAdminUI(user) {
    if (!dom.btnNavAdmin) return;
    const isAdm = Boolean(user) && Boolean(MixFirebase) && MixFirebase.isAdmin();
    dom.btnNavAdmin.hidden = !isAdm;
    const nav = document.querySelector('.topbar-nav');
    if (nav) nav.classList.toggle('has-admin', isAdm);

    if (isAdm && !adminState.subscribed) {
      adminState.subscribed = true;
      MixFirebase.subscribeAdminData({
        onUsers: function (list) {
          adminState.users = list;
          renderAdminPanel();
        },
        onSettings: function (s) {
          adminState.settings = s;
          renderAdminPanel();
        },
        onError: function (err) {
          setAdminFeedback(err.message, 'error');
        }
      });
    } else if (!isAdm && adminState.subscribed) {
      adminState.subscribed = false;
      MixFirebase.unsubscribeAdminData();
      adminState.users = [];
      renderAdminPanel();
      if (!dom.modalAdmin.hidden) closeModal(dom.modalAdmin);
    }
  }

  async function handleAdminAction(btn) {
    const act = btn.getAttribute('data-admin-act');
    const uid = btn.getAttribute('data-uid');
    const target = adminState.users.find(function (u) { return u.uid === uid; });
    const label = target ? (target.displayName + ' (' + target.email + ')') : 'tài khoản này';
    setAdminFeedback('');

    if (act === 'block' && !window.confirm('Chặn tài khoản ' + label + '?\nTài khoản sẽ chuyển sang mục Đã chặn và không thể đăng ký lại bằng email này.')) return;
    if (act === 'delete' && !window.confirm('Xóa tài khoản ' + label + '?\nNgười này sẽ bị đăng xuất ngay, mất danh sách bạn bè và không thể đăng nhập.')) return;
    if (act === 'permdelete' && !window.confirm('XÓA VĨNH VIỄN tài khoản ' + label + '?\nHành động này sẽ xóa hẳn khỏi danh sách và không thể hoàn tác.')) return;
    if (act === 'reject' && !window.confirm('Từ chối đơn đăng ký của ' + label + '?')) return;
    if (act === 'promote' && !window.confirm('Phong quyền Admin phụ cho ' + label + '?')) return;
    if (act === 'demote' && !window.confirm('Hủy quyền Admin phụ của ' + label + '?')) return;

    btn.disabled = true;
    let res;
    if (act === 'approve') res = await MixFirebase.approveUser(uid);
    else if (act === 'reject') res = await MixFirebase.rejectUser(uid);
    else if (act === 'block') res = await MixFirebase.blockUser(uid);
    else if (act === 'unblock') res = await MixFirebase.unblockUser(uid);
    else if (act === 'delete') res = await MixFirebase.deleteUser(uid);
    else if (act === 'permdelete') res = await MixFirebase.permanentlyDeleteUser(uid);
    else if (act === 'promote') res = await MixFirebase.promoteSubAdmin(uid);
    else if (act === 'demote') res = await MixFirebase.demoteSubAdmin(uid);
    else return;

    if (!res.ok) {
      btn.disabled = false;
      setAdminFeedback(res.message, 'error');
      return;
    }
    const done = {
      approve: 'Đã duyệt đơn đăng ký của ',
      reject: 'Đã từ chối đơn đăng ký của ',
      block: 'Đã chặn tài khoản ',
      unblock: 'Đã mở khóa / khôi phục tài khoản ',
      delete: 'Đã xóa tài khoản ',
      permdelete: 'Đã xóa vĩnh viễn tài khoản ',
      promote: 'Đã phong quyền Admin phụ cho ',
      demote: 'Đã hủy quyền Admin phụ của '
    };
    setAdminFeedback(done[act] + label + '.', 'success');
  }

  async function refreshPasswordCooldownUI() {
    if (!MixFirebase || !MixFirebase.getUser() || !dom.pwCooldownBanner) return;
    const status = await MixFirebase.getPasswordChangeStatus();
    if (!status.ok) return;

    const locked = !status.canChange;
    dom.pwCooldownBanner.classList.toggle('is-locked', locked);
    if (locked) {
      dom.pwCooldownBanner.textContent =
        'Bạn chỉ có thể đổi mật khẩu tiếp sau ' + status.remainingText + ' nữa (giới hạn 48 giờ/lần).';
    } else {
      dom.pwCooldownBanner.textContent =
        'Mỗi tài khoản chỉ được đổi mật khẩu 1 lần trong 48 giờ.';
    }
    dom.pwCurrent.disabled = locked;
    dom.pwNew.disabled = locked;
    dom.pwNewConfirm.disabled = locked;
    dom.btnChangePwSubmit.disabled = locked;
  }

  function openAuthModal(defaultTab, redirectOnline) {
    online.openOnlineAfterAuth = Boolean(redirectOnline);
    setAuthFeedback('');
    const user = MixFirebase ? MixFirebase.getUser() : null;
    syncAuthUI(user);
    if (dom.changePasswordSection) {
      dom.changePasswordSection.hidden = true;
      if (dom.btnToggleChangePw) dom.btnToggleChangePw.setAttribute('aria-expanded', 'false');
    }
    if (dom.changePasswordForm) dom.changePasswordForm.reset();
    if (!user && defaultTab) selectAuthTab(defaultTab);
    if (user) refreshPasswordCooldownUI();
    if (!user) refreshRegistrationNotice();
    openModal(dom.modalAuth);
  }

  function openOnlineModal(defaultTab) {
    setOnlineFeedback('');
    const user = MixFirebase ? MixFirebase.getUser() : null;
    syncAuthUI(user);
    openModal(dom.modalOnline);
    if (user) {
      const smartTab = defaultTab || (social.incomingInvites.length > 0 ? 'invites' : 'friends');
      selectOnlineTab(smartTab);
      renderSocialLists();
      renderMatchInvitesLists();
      renderFinishedRoomsHistory();
    }
  }

  function formatInviteSummary(inv) {
    const cfg = inv.config || {};
    if (inv.gameType === 'chess') return 'Cờ Vua chuẩn 8×8';
    if (inv.gameType === 'commander') return 'Cờ Tư Lệnh chuẩn 11×12';
    if (inv.gameType === 'caro') return 'Cờ Caro ' + (cfg.size || 19) + '×' + (cfg.size || 19);
    if (inv.gameType === 'xiangqi') return 'Cờ Tướng chuẩn 9×10';
    if (inv.gameType === 'checkers') {
      return 'Cờ Đam ' + (cfg.checkersVariant === 'english' ? '8×8' : 'Quốc tế 10×10');
    }
    const rName = cfg.ruleset === 'chinese' ? 'TQ' : 'Nhật';
    return 'Cờ Vây ' + (cfg.size || 19) + '×' + (cfg.size || 19) + ' (' + rName + ')';
  }

  function formatInviteDetails(inv) {
    const cfg = inv.config || {};
    const parts = [];
    if (inv.gameType === 'chess') {
      parts.push('Cờ Vua chuẩn 8×8 (FIDE)');
    } else if (inv.gameType === 'commander') {
      parts.push('Cờ Tư Lệnh chuẩn 11×12');
    } else if (inv.gameType === 'caro') {
      parts.push('Cờ Caro ' + (cfg.size || 19) + '×' + (cfg.size || 19));
      parts.push(cfg.caroVariant === 'gomoku' ? '5 quân tự do' : 'Chặn 2 đầu');
    } else if (inv.gameType === 'xiangqi') {
      parts.push('Cờ Tướng chuẩn 9×10');
    } else if (inv.gameType === 'checkers') {
      parts.push(cfg.checkersVariant === 'english' ? 'Cờ Đam 8×8 (Anh/Mỹ)' : 'Cờ Đam 10×10 (FMJD)');
      if (cfg.checkersMandatoryCapture === false) parts.push('Chế độ tự do');
    } else {
      parts.push('Cờ Vây ' + (cfg.size || 19) + '×' + (cfg.size || 19));
      parts.push(cfg.ruleset === 'chinese' ? 'Luật Trung Quốc' : 'Luật Nhật Bản');
      parts.push('Komi ' + formatScoreNum(cfg.komi !== undefined ? cfg.komi : 6.5));
      if (cfg.handicap >= 2) parts.push('Chấp ' + cfg.handicap);
    }
    parts.push(formatTimerLabel(cfg.timerMinutes || 0));
    parts.push(cfg.allowUndo ? 'Cho đi lại' : 'Khóa đi lại');
    return parts.join(' · ');
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderSocialLists() {
    // 1. Incoming friend requests
    dom.incomingFriendReqsWrap.hidden = social.incomingReqs.length === 0;
    dom.incomingFriendReqsList.innerHTML = social.incomingReqs.map(function (req) {
      const initial = (req.other.name || 'K').charAt(0).toUpperCase();
      return (
        '<div class="lobby-room-item">' +
          '<div class="friend-item-left">' +
            '<span class="friend-avatar">' + escapeHtml(initial) + '</span>' +
            '<div class="lobby-room-meta">' +
              '<strong>' + escapeHtml(req.other.name) + '</strong>' +
              '<small>' + escapeHtml(req.other.email) + '</small>' +
            '</div>' +
          '</div>' +
          '<div class="item-actions">' +
            '<button type="button" class="btn-invite-primary" data-accept-friend="' + escapeHtml(req.pairId) + '">Chấp nhận</button>' +
            '<button type="button" class="btn-item-ghost btn-item-danger" data-remove-friend="' + escapeHtml(req.pairId) + '">Từ chối</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    // 2. Accepted friends
    dom.friendsCountTag.textContent = social.friends.length + ' bạn';
    if (social.friends.length === 0) {
      dom.friendsList.innerHTML = '<div class="lobby-empty">Bạn chưa có bạn bè nào. Hãy nhập email bạn bè ở trên để kết bạn và mời đấu!</div>';
    } else {
      dom.friendsList.innerHTML = social.friends.map(function (item) {
        const initial = (item.other.name || 'K').charAt(0).toUpperCase();
        return (
          '<div class="lobby-room-item">' +
            '<div class="friend-item-left">' +
              '<span class="friend-avatar">' + escapeHtml(initial) + '</span>' +
              '<div class="lobby-room-meta">' +
                '<strong>' + escapeHtml(item.other.name) + '</strong>' +
                '<small>' + escapeHtml(item.other.email) + '</small>' +
              '</div>' +
            '</div>' +
            '<div class="item-actions">' +
              '<button type="button" class="btn-invite-primary" data-invite-friend="' + escapeHtml(item.other.uid) + '">Mời đấu</button>' +
              '<button type="button" class="btn-item-ghost btn-item-danger" data-remove-friend="' + escapeHtml(item.pairId) + '">Hủy bạn</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }

    // 3. Outgoing friend requests
    dom.outgoingFriendReqsWrap.hidden = social.outgoingReqs.length === 0;
    dom.outgoingFriendReqsList.innerHTML = social.outgoingReqs.map(function (req) {
      const initial = (req.other.name || 'K').charAt(0).toUpperCase();
      return (
        '<div class="lobby-room-item">' +
          '<div class="friend-item-left">' +
            '<span class="friend-avatar">' + escapeHtml(initial) + '</span>' +
            '<div class="lobby-room-meta">' +
              '<strong>' + escapeHtml(req.other.name) + '</strong>' +
              '<small>Đang chờ chấp nhận · ' + escapeHtml(req.other.email) + '</small>' +
            '</div>' +
          '</div>' +
          '<div class="item-actions">' +
            '<button type="button" class="btn-item-ghost" data-remove-friend="' + escapeHtml(req.pairId) + '">Hủy</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderMatchInvitesLists() {
    if (social.incomingInvites.length === 0) {
      dom.incomingInvitesList.innerHTML = '<div class="lobby-empty">Chưa có lời mời đấu nào từ bạn bè.</div>';
    } else {
      dom.incomingInvitesList.innerHTML = social.incomingInvites.map(function (inv) {
        const myColorName = colorName(inv.hostColor === BLACK ? WHITE : BLACK, inv.gameType);
        return (
          '<div class="lobby-room-item">' +
            '<div class="lobby-room-meta">' +
              '<strong>' + escapeHtml(inv.from.name) + ' mời bạn đấu</strong>' +
              '<small>' + escapeHtml(formatInviteDetails(inv)) + ' · Bạn cầm ' + myColorName + '</small>' +
            '</div>' +
            '<div class="item-actions">' +
              '<button type="button" class="btn-invite-primary" data-accept-invite="' + escapeHtml(inv.id) + '">Đồng ý</button>' +
              '<button type="button" class="btn-item-ghost btn-item-danger" data-decline-invite="' + escapeHtml(inv.id) + '">Từ chối</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }

    if (social.outgoingInvites.length === 0) {
      dom.outgoingInvitesList.innerHTML = '<div class="lobby-empty">Bạn chưa gửi lời mời đấu nào. Chọn "Mời đấu" ở mục Bạn bè để thách đấu!</div>';
    } else {
      dom.outgoingInvitesList.innerHTML = social.outgoingInvites.map(function (inv) {
        return (
          '<div class="lobby-room-item">' +
            '<div class="lobby-room-meta">' +
              '<strong>Đã mời ' + escapeHtml(inv.to.name) + '</strong>' +
              '<small>' + escapeHtml(formatInviteDetails(inv)) + ' · Đang chờ đồng ý...</small>' +
            '</div>' +
            '<div class="item-actions">' +
              '<button type="button" class="btn-item-ghost btn-item-danger" data-cancel-invite="' + escapeHtml(inv.id) + '">Hủy mời</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }
  }

  function formatDateTime(ts) {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const mo = String(d.getMonth() + 1).padStart(2, '0');
      return hh + ':' + mm + ' ' + dd + '/' + mo;
    } catch (_) {
      return '';
    }
  }

  function renderFinishedRoomsHistory() {
    const user = MixFirebase ? MixFirebase.getUser() : null;
    if (!user || !MixLocalHistory) {
      dom.finishedRoomsList.innerHTML = '<div class="lobby-empty">Chưa có phòng đấu Online nào đã kết thúc.</div>';
      dom.btnClearAllHistory.hidden = true;
      return;
    }

    const list = MixLocalHistory.list(user.uid);
    dom.btnClearAllHistory.hidden = list.length === 0;

    if (list.length === 0) {
      dom.finishedRoomsList.innerHTML = '<div class="lobby-empty">Chưa có phòng đấu Online nào đã kết thúc.</div>';
      return;
    }

    dom.finishedRoomsList.innerHTML = list.map(function (entry) {
      const opp = entry.myColor === (entry.host && entry.host.color) ? entry.guest : entry.host;
      const oppName = opp && opp.name ? opp.name : 'Bạn bè';
      const winner = entry.result ? entry.result.winner : 0;
      let pillClass = 'is-draw';
      let pillText = 'Hòa';
      if (winner === entry.myColor) { pillClass = 'is-win'; pillText = 'Thắng'; }
      else if (winner && winner !== entry.myColor) { pillClass = 'is-loss'; pillText = 'Thua'; }

      const summary = formatInviteSummary({ gameType: entry.gameType, config: entry.config });
      const codeTag = entry.roomCode ? (' · Mã: ' + escapeHtml(entry.roomCode)) : '';
      return (
        '<div class="lobby-room-item">' +
          '<div class="lobby-room-meta">' +
            '<strong><span class="history-result-pill ' + pillClass + '">' + pillText + '</span>' + escapeHtml(summary) + ' vs ' + escapeHtml(oppName) + '</strong>' +
            '<small>' + entry.moveNumber + ' nước' + codeTag + ' · ' + escapeHtml(formatDateTime(entry.finishedAt)) + '</small>' +
          '</div>' +
          '<div class="item-actions">' +
            '<button type="button" class="btn-item-ghost" data-replay-history="' + escapeHtml(entry.roomId) + '">Xem lại</button>' +
            '<button type="button" class="btn-item-ghost btn-item-danger" data-delete-history="' + escapeHtml(entry.roomId) + '">Xóa</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function openInviteSetupForFriend(friendProfile) {
    social.inviteTarget = friendProfile;
    dom.inviteSetupTitle.textContent = 'Mời đấu Online';
    dom.inviteTargetSubtitle.textContent = 'Mời ' + friendProfile.name + ' cùng thi đấu — chọn loại cờ và thông số';
    updateInviteSetupVisibility();
    openModal(dom.modalInviteSetup);
  }

  function updateInviteSetupVisibility() {
    const typeEl = dom.inviteSetupForm.querySelector('input[name="invGameType"]:checked');
    const gType = typeEl ? typeEl.value : 'go';
    const isGo = gType === 'go';
    const isChk = gType === 'checkers';
    const isXq = gType === 'xiangqi';
    const isCr = gType === 'caro';
    const isCmd = gType === 'commander';
    const isChs = gType === 'chess';

    dom.invGoOpts.hidden = !isGo;
    dom.invCheckersOpts.hidden = !isChk;
    if (dom.invCaroOpts) dom.invCaroOpts.hidden = !isCr;

    if (dom.invHostColor && dom.invHostColor.options.length >= 2) {
      if (isCmd) {
        dom.invHostColor.options[0].textContent = 'Quân Đỏ (Đi trước)';
        dom.invHostColor.options[1].textContent = 'Quân Xanh (Đi sau)';
      } else if (isCr) {
        dom.invHostColor.options[0].textContent = 'Quân X (Đi trước)';
        dom.invHostColor.options[1].textContent = 'Quân O (Đi sau)';
      } else if (isXq) {
        dom.invHostColor.options[0].textContent = 'Quân Đỏ (Đi trước)';
        dom.invHostColor.options[1].textContent = 'Quân Đen (Đi sau)';
      } else if (isChs) {
        dom.invHostColor.options[0].textContent = 'Quân Đen (Đi sau)';
        dom.invHostColor.options[1].textContent = 'Quân Trắng (Đi trước)';
      } else {
        dom.invHostColor.options[0].textContent = 'Quân Đen';
        dom.invHostColor.options[1].textContent = 'Quân Trắng';
      }
    }

    const sizeEl = dom.inviteSetupForm.querySelector('input[name="invBoardSize"]:checked');
    const goSize = sizeEl ? Number(sizeEl.value) : 19;
    const restrict20 = isGo && goSize === 19;
    dom.invOptTimer20.disabled = restrict20;
    dom.invOptTimer20.hidden = restrict20;
    if (restrict20 && dom.invTimer.value === '20') {
      dom.invTimer.value = '0';
    }
  }

  function updateInviteSuggestedKomi() {
    const handicap = Number(dom.invHandicap.value) || 0;
    const ruleEl = dom.inviteSetupForm.querySelector('input[name="invRuleset"]:checked');
    const ruleset = ruleEl ? ruleEl.value : 'japanese';
    if (handicap >= 2) dom.invKomi.value = '0.5';
    else dom.invKomi.value = formatScoreNum(RULESET_DEFAULTS[ruleset].defaultKomi);
  }

  function renderOnlineBar() {
    const show = isOnlineMode();
    dom.onlineBar.hidden = !show;
    if (!show) return;

    const isWaitingOrReady = online.status === 'waiting' || online.status === 'ready';
    dom.onlineBar.classList.toggle('is-waiting', isWaitingOrReady);

    const me = online.role === 'guest' ? online.guest : online.host;
    const opp = onlinePlayerByColor(online.myColor === BLACK ? WHITE : BLACK);
    const oppName = opp ? opp.name : 'Đối thủ';
    const hasCode = Boolean(online.roomCode);

    if (dom.btnCopyRoomCode) {
      dom.btnCopyRoomCode.hidden = !hasCode || online.status === 'finished';
    }

    const needMyConfirm = online.status === 'ready' && me && !me.ready;
    if (dom.btnConfirmMatch) {
      dom.btnConfirmMatch.hidden = !needMyConfirm;
    }

    // Host may kick or block ONLY when guest joined, status is 'ready', and host has NOT confirmed yet
    const canModerateGuest = online.role === 'host' && online.status === 'ready' && Boolean(online.guest) && Boolean(online.host && !online.host.ready);
    if (dom.btnKickGuest) dom.btnKickGuest.hidden = !canModerateGuest;
    if (dom.btnBlockGuest) dom.btnBlockGuest.hidden = !canModerateGuest;

    const codePrefix = hasCode ? ('Mã: ' + online.roomCode + ' · ') : (online.mode === 'public' ? 'Công khai · ' : '');
    if (online.status === 'waiting') {
      dom.onlineStatusText.textContent = codePrefix + (online.mode === 'public'
        ? 'Đang chờ người chơi từ mục Ván đấu Online...'
        : 'Đang chờ đối thủ nhập mã vào phòng...');
    } else if (online.status === 'ready') {
      if (needMyConfirm) {
        dom.onlineStatusText.textContent = codePrefix + oppName + ' đã vào phòng — nhấn "Xác nhận đấu"!';
      } else {
        dom.onlineStatusText.textContent = codePrefix + 'Đã xác nhận! Đang chờ ' + oppName + ' xác nhận đấu...';
      }
    } else if (online.status === 'finished') {
      dom.onlineStatusText.textContent = codePrefix + 'Trận Online với ' + oppName + ' đã kết thúc (đã lưu tạm)';
    } else {
      dom.onlineStatusText.textContent = codePrefix + 'Đang đấu Online với ' + oppName;
    }
  }

  function enterOnlineRoom(joined) {
    cancelPendingBotMove();
    resetReplayState();

    const room = joined.room;
    const cfg = room.config || {};

    activeGameType = ['checkers', 'xiangqi', 'caro', 'commander', 'chess'].indexOf(room.gameType) !== -1
      ? room.gameType
      : 'go';
    matchMode.type = 'online';

    online.active = true;
    online.roomId = joined.roomId || room.id;
    online.roomCode = room.roomCode || null;
    online.mode = room.mode || 'invite';
    online.role = joined.role;
    online.myColor = joined.myColor;
    online.status = room.status || 'playing';
    online.config = cfg;
    online.host = room.host || null;
    online.guest = room.guest || null;
    online.rawActions = [];
    online.appliedCount = 0;
    online.pendingSend = false;
    online.savedHistoryForRoom = false;

    if (activeGameType === 'chess') {
      chessGame = new ChessGame({ allowUndo: Boolean(cfg.allowUndo) });
      chessBoard.setGame(chessGame);
    } else if (activeGameType === 'commander') {
      commanderGame = new CommanderGame({ allowUndo: Boolean(cfg.allowUndo) });
      commanderBoard.setGame(commanderGame);
    } else if (activeGameType === 'caro') {
      caroGame = new CaroGame({
        size: Number(cfg.size) || 19,
        variant: cfg.caroVariant === 'gomoku' ? 'gomoku' : 'vietnamese',
        allowUndo: Boolean(cfg.allowUndo)
      });
      caroBoard.setGame(caroGame);
    } else if (activeGameType === 'xiangqi') {
      xiangqiGame = new XiangqiGame({ allowUndo: Boolean(cfg.allowUndo) });
      xiangqiBoard.setGame(xiangqiGame);
    } else if (activeGameType === 'checkers') {
      checkersGame = new CheckersGame({
        variant: cfg.checkersVariant === 'english' ? 'english' : 'international',
        mandatoryCapture: cfg.checkersMandatoryCapture !== false,
        allowUndo: Boolean(cfg.allowUndo)
      });
      checkersBoard.setGame(checkersGame);
    } else {
      goGame = new GoGame({
        size: Number(cfg.size) || 19,
        ruleset: cfg.ruleset === 'chinese' ? 'chinese' : 'japanese',
        komi: cfg.komi !== undefined ? Number(cfg.komi) : (cfg.ruleset === 'chinese' ? 7.5 : 6.5),
        handicap: Number(cfg.handicap) || 0,
        allowUndo: Boolean(cfg.allowUndo)
      });
      goBoard.setGame(goGame);
    }

    syncZoomUI(1);
    configureClock(Number(cfg.timerMinutes) || 0);

    closeAllModals();
    syncAllUI();

    MixFirebase.subscribeRoom(
      online.roomId,
      handleOnlineRoomSnapshot,
      function (err) {
        showToast(err.message, 3200);
      }
    );

    if (Array.isArray(room.actions) && room.actions.length > 0) {
      applyIncomingOnlineActions(room.actions, true);
    }

    const opp = onlinePlayerByColor(online.myColor === BLACK ? WHITE : BLACK);
    if (online.status === 'waiting' && online.mode === 'public') {
      showToast('Đã tạo ván đấu công khai! Phòng đang hiển thị ở mục Ván đấu Online.', 3200);
    } else if (online.status === 'waiting' && online.roomCode) {
      showToast('Đã tạo phòng mã ' + online.roomCode + '! Gửi mã này cho đối thủ để vào đấu.', 3200);
    } else if (online.status === 'ready') {
      showToast('Đã vào phòng! Hãy nhấn "Xác nhận đấu" để bắt đầu.', 3000);
    } else {
      showToast('Vào phòng đấu Online với ' + (opp ? opp.name : 'bạn bè') + '!', 2600);
    }
  }

  function saveFinishedOnlineRoomToLocalStorage() {
    if (online.savedHistoryForRoom) return;
    const user = MixFirebase ? MixFirebase.getUser() : null;
    const g = currentGame();
    if (!user || !g || g.phase !== 'finished' || !online.roomId || !MixLocalHistory) return;

    online.savedHistoryForRoom = true;
    const entry = {
      roomId: online.roomId,
      roomCode: online.roomCode || null,
      finishedAt: Date.now(),
      gameType: activeGameType,
      config: online.config || {},
      host: online.host,
      guest: online.guest,
      myColor: online.myColor,
      actions: online.rawActions.slice(),
      result: g.result ? {
        reason: g.result.reason,
        winner: g.result.winner,
        loser: g.result.loser,
        margin: g.result.margin
      } : null,
      moveNumber: g.moveNumber
    };
    MixLocalHistory.save(user.uid, entry);
    renderFinishedRoomsHistory();
  }

  function openReplayFromHistoryRecord(entry) {
    if (!entry) return;
    if (isOnlineMode()) leaveOnlineRoom(true);
    cancelPendingBotMove();
    resetReplayState();

    const cfg = entry.config || {};
    activeGameType = ['checkers', 'xiangqi', 'caro', 'commander', 'chess'].indexOf(entry.gameType) !== -1
      ? entry.gameType
      : 'go';
    matchMode.type = 'pvp';

    if (activeGameType === 'chess') {
      chessGame = new ChessGame({ allowUndo: true });
      chessBoard.setGame(chessGame);
    } else if (activeGameType === 'commander') {
      commanderGame = new CommanderGame({ allowUndo: true });
      commanderBoard.setGame(commanderGame);
    } else if (activeGameType === 'caro') {
      caroGame = new CaroGame({
        size: Number(cfg.size) || 19,
        variant: cfg.caroVariant === 'gomoku' ? 'gomoku' : 'vietnamese',
        allowUndo: true
      });
      caroBoard.setGame(caroGame);
    } else if (activeGameType === 'xiangqi') {
      xiangqiGame = new XiangqiGame({ allowUndo: true });
      xiangqiBoard.setGame(xiangqiGame);
    } else if (activeGameType === 'checkers') {
      checkersGame = new CheckersGame({
        variant: cfg.checkersVariant === 'english' ? 'english' : 'international',
        mandatoryCapture: cfg.checkersMandatoryCapture !== false,
        allowUndo: true
      });
      checkersBoard.setGame(checkersGame);
    } else {
      goGame = new GoGame({
        size: Number(cfg.size) || 19,
        ruleset: cfg.ruleset === 'chinese' ? 'chinese' : 'japanese',
        komi: cfg.komi !== undefined ? Number(cfg.komi) : 6.5,
        handicap: Number(cfg.handicap) || 0,
        allowUndo: true
      });
      goBoard.setGame(goGame);
    }

    // Reconstruct exact match from saved action log
    const actions = Array.isArray(entry.actions) ? entry.actions : [];
    for (let i = 0; i < actions.length; i++) {
      applySingleActionToEngine(actions[i]);
    }
    const g = currentGame();
    if (g.phase !== 'finished' && entry.result) {
      g.phase = 'finished';
      g.result = entry.result;
    }

    configureClock(0);
    closeAllModals();
    initReplayForFinishedGame();
    replay.index = 0;
    applyReplayFrame(false);
    syncAllUI();
    showToast('Đang xem lại phòng đấu đã lưu tạm.', 2400);
  }

  function applySingleActionToEngine(act) {
    if (!act || !act.t) return { finished: false };
    if (isChess()) {
      if (act.t === 'chessmove') return chessGame.playMove(act.fromIdx, act.toIdx, act.promo || 0);
      if (act.t === 'undo') { chessGame.undo(); return { ok: true }; }
      if (act.t === 'draw') { chessGame.agreeDraw(); return { ok: true, finished: true }; }
      if (act.t === 'resign') { chessGame.resign(act.side); return { ok: true, finished: true }; }
      if (act.t === 'timeout') { chessGame.timeout(act.side); return { ok: true, finished: true }; }
      return { ok: true, finished: false };
    }
    if (isCommander()) {
      if (act.t === 'cmdmove') return commanderGame.playMove(act.fromIdx, act.toIdx);
      if (act.t === 'undo') { commanderGame.undo(); return { ok: true }; }
      if (act.t === 'draw') { commanderGame.agreeDraw(); return { ok: true, finished: true }; }
      if (act.t === 'resign') { commanderGame.resign(act.side); return { ok: true, finished: true }; }
      if (act.t === 'timeout') { commanderGame.timeout(act.side); return { ok: true, finished: true }; }
      return { ok: true, finished: false };
    }
    if (isCaro()) {
      if (act.t === 'caromove') return caroGame.playMove(act.r, act.c);
      if (act.t === 'undo') { caroGame.undo(); return { ok: true }; }
      if (act.t === 'draw') { caroGame.agreeDraw(); return { ok: true, finished: true }; }
      if (act.t === 'resign') { caroGame.resign(act.side); return { ok: true, finished: true }; }
      if (act.t === 'timeout') { caroGame.timeout(act.side); return { ok: true, finished: true }; }
      return { ok: true, finished: false };
    }
    if (isXiangqi()) {
      if (act.t === 'xmove') return xiangqiGame.playMove(act.fromIdx, act.toIdx);
      if (act.t === 'undo') { xiangqiGame.undo(); return { ok: true }; }
      if (act.t === 'draw') { xiangqiGame.agreeDraw(); return { ok: true, finished: true }; }
      if (act.t === 'resign') { xiangqiGame.resign(act.side); return { ok: true, finished: true }; }
      if (act.t === 'timeout') { xiangqiGame.timeout(act.side); return { ok: true, finished: true }; }
      return { ok: true, finished: false };
    }
    if (isCheckers()) {
      if (act.t === 'cmove') {
        const legal = checkersGame.getLegalMoves();
        const matched = legal.find(function (m) {
          if (m.fromIdx !== act.fromIdx || m.toIdx !== act.toIdx) return false;
          if (!Array.isArray(act.steps) || m.steps.length !== act.steps.length) return false;
          for (let i = 0; i < m.steps.length; i++) {
            if (m.steps[i].idx !== act.steps[i]) return false;
          }
          return true;
        });
        if (matched) return checkersGame.playMove(matched);
      } else if (act.t === 'undo') {
        checkersGame.undo();
      } else if (act.t === 'draw') {
        checkersGame.agreeDraw();
        return { ok: true, finished: true };
      } else if (act.t === 'resign') {
        checkersGame.resign(act.side);
        return { ok: true, finished: true };
      } else if (act.t === 'timeout') {
        checkersGame.timeout(act.side);
        return { ok: true, finished: true };
      }
      return { ok: true, finished: false };
    }

    // Go
    if (act.t === 'play') return goGame.playMove(act.r, act.c);
    if (act.t === 'pass') return goGame.pass();
    if (act.t === 'undo') { goGame.undo(); return { ok: true }; }
    if (act.t === 'dead') return goGame.toggleDeadGroup(act.r, act.c);
    if (act.t === 'resume') return goGame.resumeFromScoring();
    if (act.t === 'finalize') { goGame.finalizeScoring(); return { ok: true, finished: true }; }
    if (act.t === 'resign') { goGame.resign(act.side); return { ok: true, finished: true }; }
    if (act.t === 'timeout') { goGame.timeout(act.side); return { ok: true, finished: true }; }
    return { ok: false };
  }

  function handleOnlineRoomSnapshot(room) {
    if (!online.active) return;
    if (!room) {
      if (online.status !== 'finished') {
        showToast(online.role === 'guest'
          ? 'Chủ phòng đã rời phòng — ván đấu đã bị xóa.'
          : 'Phòng đấu Online đã đóng.', 2800);
        leaveOnlineRoom(true);
      }
      return;
    }

    // Detect if the current guest was kicked or blocked by the host
    const myUser = MixFirebase ? MixFirebase.getUser() : null;
    if (online.role === 'guest' && myUser && !room.guest && room.status === 'waiting') {
      const wasBlocked = (Array.isArray(room.blockedUids) && room.blockedUids.indexOf(myUser.uid) !== -1)
        || (room.lastKickedUid === myUser.uid && room.lastKickedReason === 'blocked');
      showToast(wasBlocked
        ? 'Bạn đã bị chủ phòng chặn khỏi phòng đấu.'
        : 'Bạn đã bị chủ phòng kích khỏi phòng đấu.', 3200);
      leaveOnlineRoom(true);
      return;
    }

    const prevStatus = online.status;
    online.status = room.status || online.status;
    online.roomCode = room.roomCode || online.roomCode;
    online.host = room.host || online.host;
    online.guest = room.guest || online.guest;
    online.pendingSend = false;

    if (prevStatus === 'waiting' && online.status === 'ready') {
      const opp = onlinePlayerByColor(online.myColor === BLACK ? WHITE : BLACK);
      showToast((opp ? opp.name : 'Đối thủ') + ' đã vào phòng! Hãy nhấn "Xác nhận đấu".', 3000);
    } else if ((prevStatus === 'waiting' || prevStatus === 'ready') && online.status === 'playing') {
      showToast('Cả hai đã xác nhận — bắt đầu ván đấu!', 2600);
    }

    if (Array.isArray(room.actions)) {
      online.rawActions = room.actions.slice();
      if (room.actions.length > online.appliedCount) {
        applyIncomingOnlineActions(room.actions, false);
      }
    }

    syncAllUI();
  }

  function applyIncomingOnlineActions(actions, isCatchup) {
    const g = currentGame();
    let justFinished = false;

    while (online.appliedCount < actions.length) {
      const act = actions[online.appliedCount];
      online.appliedCount += 1;
      if (!act || !act.t) continue;

      const res = applySingleActionToEngine(act);

      if (!isCatchup && res && res.ok) {
        if (act.t === 'play' || act.t === 'cmove' || act.t === 'xmove' || act.t === 'cmdmove' || act.t === 'caromove' || act.t === 'chessmove') {
          if (res.captured > 0) GoSound.playCapture(res.captured);
          else GoSound.playStone();
          if (res.promotes) showToast('Phong Vua!', 1700);
          if (res.promotion) showToast('Phong ' + chessPieceName(res.promotion) + '!', 1800);
          if (res.promotedHero) showToast('Phong Quân Anh Hùng ★!', 2000);
          if (res.givesCheck && !res.finished) showToast(isChess() ? 'Chiếu Vua!' : (isCommander() ? 'Chiếu Tư lệnh!' : 'Chiếu tướng!'), 1800);
        } else if (act.t === 'pass') {
          GoSound.playPass();
          if (res.enteredScoring) {
            pauseClockTick();
            showToast('Cả hai bên đều bỏ lượt — chuyển sang tính điểm.', 2600);
          } else {
            showToast(playerLabel(act.side) + ' bỏ lượt.', 1800);
          }
        } else if (act.t === 'undo') {
          GoSound.playPass();
          showToast(playerLabel(act.side) + ' đã đi lại 1 nước.', 1800);
        } else if (act.t === 'dead') {
          GoSound.playStone(0, 0.5);
        } else if (act.t === 'resume') {
          resumeClockTick();
          showToast('Tiếp tục ván đấu.', 1800);
        } else if (act.t === 'timeout') {
          GoSound.playInvalid();
        } else if (act.t === 'finalize' || act.t === 'resign' || act.t === 'draw') {
          GoSound.playPass();
        }
      }

      if (res && res.finished) justFinished = true;
      if (clock.enabled) clock.lastTick = Date.now();
    }

    if (justFinished && g && g.phase === 'finished') {
      online.status = 'finished';
      stopClockInterval();
      saveFinishedOnlineRoomToLocalStorage();
      initReplayForFinishedGame();
      syncAllUI();
      if (!isCatchup) openResultModal();
    }
  }

  async function sendOnlineAction(actionObj, extraUpdates) {
    if (!isOnlineMode() || !online.roomId) return;
    online.pendingSend = true;
    syncAllUI();
    const res = await MixFirebase.pushAction(online.roomId, actionObj, extraUpdates);
    online.pendingSend = false;
    if (!res.ok) {
      showToast(res.message || 'Lỗi đồng bộ nước đi.', 2800);
      syncAllUI();
    }
  }

  async function leaveOnlineRoom(silent) {
    const wasActive = online.active;
    const roomId = online.roomId;
    const role = online.role;
    const status = online.status;
    const myColor = online.myColor;
    const hasGuest = Boolean(online.guest);
    const g = currentGame();

    if (MixFirebase) {
      MixFirebase.unsubscribeRoom();
    }

    // Perform server-side cleanup & forfeit handling when leaving intentionally
    if (!silent && wasActive && roomId && MixFirebase) {
      if (status === 'playing' && g && g.phase === 'playing' && hasGuest) {
        // Default win to opponent & save finished room locally for both players
        const forfeitRes = applySingleActionToEngine({ t: 'resign', side: myColor });
        if (forfeitRes && forfeitRes.finished) {
          saveFinishedOnlineRoomToLocalStorage();
        }
        await MixFirebase.pushAction(roomId, { t: 'resign', side: myColor }, {
          status: 'finished',
          closedByHost: role === 'host'
        });
      } else if (role === 'host' && (status === 'waiting' || status === 'ready')) {
        // Host leaving before game starts -> delete room from Online Matches immediately
        await MixFirebase.deleteRoom(roomId);
      } else if (role === 'guest' && status === 'ready') {
        // Guest leaving before game starts -> reopen room to waiting
        await MixFirebase.guestLeaveReadyRoom(roomId);
      }
    }

    online.active = false;
    online.roomId = null;
    online.roomCode = null;
    online.mode = 'invite';
    online.role = null;
    online.status = 'playing';
    online.config = null;
    online.host = null;
    online.guest = null;
    online.rawActions = [];
    online.appliedCount = 0;
    online.pendingSend = false;
    online.savedHistoryForRoom = false;
    matchMode.type = 'pvp';
    stopClockInterval();
    resetReplayState();

    if (!silent) {
      if (role === 'host' && (status === 'waiting' || status === 'ready')) {
        showToast('Đã rời phòng và xóa ván đấu khỏi mục Ván đấu Online.', 2600);
      } else if (status === 'playing' && hasGuest) {
        showToast('Đã rời phòng — đối thủ thắng mặc định và ván đã được lưu vào Phòng đã kết thúc.', 3000);
      } else {
        showToast('Đã rời phòng Online.', 1800);
      }
    }
    syncAllUI();
  }

  // =========================================================================
  // Match Replay Controller (1s / 3s / 5s per move, Pause/Play, Prev/Next)
  // =========================================================================

  function resetReplayState() {
    stopReplayAuto();
    replay.active = false;
    replay.frames = [];
    replay.index = 0;
    if (goBoard) goBoard.setReplayFrame(null);
    if (checkersBoard) checkersBoard.setReplayFrame(null);
    if (xiangqiBoard) xiangqiBoard.setReplayFrame(null);
    if (caroBoard) caroBoard.setReplayFrame(null);
    if (commanderBoard) commanderBoard.setReplayFrame(null);
    if (chessBoard) chessBoard.setReplayFrame(null);
  }

  function initReplayForFinishedGame() {
    stopReplayAuto();
    const g = currentGame();
    if (!g || g.phase !== 'finished') {
      resetReplayState();
      return;
    }
    replay.frames = g.getReplayFrames();
    replay.index = Math.max(0, replay.frames.length - 1);
    replay.active = true;
    applyReplayFrame(false);
  }

  function stopReplayAuto() {
    if (replay.timerId !== null) {
      clearInterval(replay.timerId);
      replay.timerId = null;
    }
    replay.playing = false;
    syncReplayUI();
  }

  function startReplayAuto() {
    if (!replay.active || replay.frames.length <= 1) return;
    stopReplayAuto();

    if (replay.index >= replay.frames.length - 1) {
      replay.index = 0;
      applyReplayFrame(false);
    }

    replay.playing = true;
    syncReplayUI();

    replay.timerId = setInterval(function () {
      if (!replay.active || !replay.playing) {
        stopReplayAuto();
        return;
      }
      if (replay.index < replay.frames.length - 1) {
        replay.index += 1;
        applyReplayFrame(true);
        if (replay.index >= replay.frames.length - 1) {
          stopReplayAuto();
        }
      } else {
        stopReplayAuto();
      }
    }, replay.speedMs);
  }

  function toggleReplayPlayPause() {
    if (!replay.active || replay.frames.length <= 1) return;
    if (replay.playing) stopReplayAuto();
    else startReplayAuto();
  }

  function setReplaySpeed(ms) {
    const allowed = [1000, 3000, 5000];
    replay.speedMs = allowed.indexOf(Number(ms)) !== -1 ? Number(ms) : 1000;
    const pills = dom.replayPanel.querySelectorAll('[data-replay-speed]');
    for (let i = 0; i < pills.length; i++) {
      pills[i].classList.toggle('is-active', Number(pills[i].getAttribute('data-replay-speed')) === replay.speedMs);
    }
    if (replay.playing) startReplayAuto();
  }

  function goToReplayIndex(targetIdx, withSound) {
    if (!replay.active || replay.frames.length === 0) return;
    stopReplayAuto();
    const clamped = Math.max(0, Math.min(replay.frames.length - 1, Number(targetIdx) || 0));
    if (clamped === replay.index) return;
    replay.index = clamped;
    applyReplayFrame(Boolean(withSound));
  }

  function applyReplayFrame(withSound) {
    if (!replay.active || replay.frames.length === 0) return;
    const frame = replay.frames[replay.index];
    const b = currentBoard();
    if (b) b.setReplayFrame(frame);

    if (frame.captures) {
      dom.capBlack.textContent = String(frame.captures[BLACK]);
      dom.capWhite.textContent = String(frame.captures[WHITE]);
      dom.mobileCapBlack.textContent = String(frame.captures[BLACK]);
      dom.mobileCapWhite.textContent = String(frame.captures[WHITE]);
    } else if (isCaro() && frame.board) {
      let xc = 0, oc = 0;
      for (let i = 0; i < frame.board.length; i++) {
        if (frame.board[i] === BLACK) xc++;
        else if (frame.board[i] === WHITE) oc++;
      }
      dom.capBlack.textContent = String(xc);
      dom.capWhite.textContent = String(oc);
      dom.mobileCapBlack.textContent = String(xc);
      dom.mobileCapWhite.textContent = String(oc);
    }
    dom.mobileMoveNum.textContent = String(frame.moveNumber);

    if (withSound && frame.lastMove) {
      if (isChess() || isCommander()) {
        if (frame.lastMove.didCapture) GoSound.playCapture(1);
        else GoSound.playStone();
      } else if (isCaro()) {
        GoSound.playStone();
      } else if (isXiangqi()) {
        if (frame.lastMove.didCapture) GoSound.playCapture(1);
        else GoSound.playStone();
      } else if (isCheckers()) {
        if (frame.lastMove.capturedCount > 0) GoSound.playCapture(frame.lastMove.capturedCount);
        else GoSound.playStone();
      } else if (frame.lastMove.type === 'pass') {
        GoSound.playPass();
      } else if (frame.lastMove.captured > 0) {
        GoSound.playCapture(frame.lastMove.captured);
      } else {
        GoSound.playStone();
      }
    }

    syncReplayUI();
  }

  function syncReplayUI() {
    if (!dom.replayPanel) return;
    const g = currentGame();
    const show = replay.active && g && g.phase === 'finished';
    dom.replayPanel.hidden = !show;
    if (!show) return;

    const maxIdx = Math.max(0, replay.frames.length - 1);
    const frame = replay.frames[replay.index] || replay.frames[0];
    const hasMoves = maxIdx > 0;

    dom.replayCounter.textContent = replay.index + ' / ' + maxIdx;
    dom.replaySlider.max = String(maxIdx);
    dom.replaySlider.value = String(replay.index);
    dom.replaySlider.disabled = !hasMoves;

    if (!frame || !frame.lastMove) {
      dom.replayMoveDesc.textContent = activeGameType === 'go' && goGame.handicap >= 2
        ? 'Thế cờ khai cuộc (Chấp ' + goGame.handicap + ' quân)'
        : 'Thế cờ ban đầu';
    } else if (isChess()) {
      const lm = frame.lastMove;
      const pName = chessPieceName(lm.pieceType);
      const sep = lm.didCapture ? ' × ' : ' → ';
      const chkTxt = lm.givesCheck ? ' (Chiếu!)' : '';
      dom.replayMoveDesc.textContent =
        'Nước ' + frame.moveNumber + ' · ' + playerLabel(lm.side) + ' ' + pName + ': ' +
        formatChessSquare(lm.fromR, lm.fromC) + sep + formatChessSquare(lm.toR, lm.toC) + chkTxt;
    } else if (isCommander()) {
      const lm = frame.lastMove;
      const uName = cmdUnitName(lm.pieceType);
      const sep = lm.didCapture ? (lm.stayInPlace ? ' ⊕ ' : ' × ') : ' → ';
      dom.replayMoveDesc.textContent =
        'Nước ' + frame.moveNumber + ' · ' + playerLabel(lm.side) + ' ' + uName + ': ' +
        formatCmdCoord(lm.fromR, lm.fromC) + sep + formatCmdCoord(lm.toR, lm.toC);
    } else if (isCaro()) {
      const lm = frame.lastMove;
      dom.replayMoveDesc.textContent =
        'Nước ' + frame.moveNumber + ' · ' + playerLabel(lm.side) + ': ' + formatCaroCoord(caroGame.size, lm.r, lm.c);
    } else if (isXiangqi()) {
      const lm = frame.lastMove;
      const pName = xiangqiPieceName(lm.piece);
      const fromSq = formatXiangqiCoord(lm.fromR, lm.fromC);
      const toSq = formatXiangqiCoord(lm.toR, lm.toC);
      const sep = lm.didCapture ? ' × ' : ' → ';
      const chkTxt = lm.givesCheck ? ' (Chiếu!)' : '';
      dom.replayMoveDesc.textContent =
        'Nước ' + frame.moveNumber + ' · ' + playerLabel(lm.side) + ' ' + pName + ': ' + fromSq + sep + toSq + chkTxt;
    } else if (isCheckers()) {
      const lm = frame.lastMove;
      const fromSq = formatCheckersSquare(checkersGame.size, lm.fromR, lm.fromC);
      const toSq = formatCheckersSquare(checkersGame.size, lm.toR, lm.toC);
      const sep = lm.capturedCount > 0 ? ' × ' : ' → ';
      const extra = lm.capturedCount > 0 ? (' (ăn ' + lm.capturedCount + ')') : '';
      dom.replayMoveDesc.textContent =
        'Nước ' + frame.moveNumber + ' · ' + playerLabel(lm.side) + ': ' + fromSq + sep + toSq + extra;
    } else if (frame.lastMove.type === 'pass') {
      dom.replayMoveDesc.textContent =
        'Nước ' + frame.moveNumber + ' · ' + playerLabel(frame.lastMove.color) + ' bỏ lượt';
    } else {
      const coord = formatCoord(goGame.size, frame.lastMove.r, frame.lastMove.c);
      const capTxt = frame.lastMove.captured > 0 ? (' (ăn ' + frame.lastMove.captured + ' quân)') : '';
      dom.replayMoveDesc.textContent =
        'Nước ' + frame.moveNumber + ' · ' + playerLabel(frame.lastMove.color) + ' đi ' + coord + capTxt;
    }

    dom.btnReplayFirst.disabled = !hasMoves || replay.index <= 0;
    dom.btnReplayPrev.disabled = !hasMoves || replay.index <= 0;
    dom.btnReplayNext.disabled = !hasMoves || replay.index >= maxIdx;
    dom.btnReplayLast.disabled = !hasMoves || replay.index >= maxIdx;
    dom.btnReplayPlayPause.disabled = !hasMoves;

    dom.btnReplayPlayPause.classList.toggle('is-playing', replay.playing);
    dom.replayPlayLabel.textContent = replay.playing ? 'Tạm dừng' : 'Phát';
    const playIc = dom.btnReplayPlayPause.querySelector('.icon-replay-play');
    const pauseIc = dom.btnReplayPlayPause.querySelector('.icon-replay-pause');
    setElHidden(playIc, replay.playing);
    setElHidden(pauseIc, !replay.playing);
  }

  // =========================================================================
  // Go Scoring Breakdown Renderer
  // =========================================================================

  function buildScoreLinesHTML(lines) {
    return lines.map(function (item) {
      return '<div class="score-line"><dt>' + item.label + '</dt><dd>' + item.value + '</dd></div>';
    }).join('');
  }

  function getBreakdownLines(score) {
    if (score.ruleset === 'chinese') {
      return {
        black: [
          { label: 'Đất', value: String(score.territoryBlack) },
          { label: 'Quân sống', value: String(score.aliveBlack) }
        ],
        white: [
          { label: 'Đất', value: String(score.territoryWhite) },
          { label: 'Quân sống', value: String(score.aliveWhite) },
          { label: 'Komi', value: formatScoreNum(score.komi) }
        ]
      };
    }
    return {
      black: [
        { label: 'Đất', value: String(score.territoryBlack) },
        { label: 'Tù binh', value: String(score.blackPrisoners) }
      ],
      white: [
        { label: 'Đất', value: String(score.territoryWhite) },
        { label: 'Tù binh', value: String(score.whitePrisoners) },
        { label: 'Komi', value: formatScoreNum(score.komi) }
      ]
    };
  }

  function renderScoringState() {
    if (activeGameType !== 'go') {
      dom.scoringBanner.hidden = true;
      dom.scoringPanel.hidden = true;
      dom.mobileScoringDock.hidden = true;
      return;
    }

    const isScoring = goGame.phase === 'scoring';
    const isFinishedByScore = goGame.phase === 'finished' && goGame.result && goGame.result.reason === 'score';
    const showScoring = isScoring || isFinishedByScore;

    dom.scoringBanner.hidden = !isScoring;
    dom.scoringPanel.hidden = !showScoring;
    dom.mobileScoringDock.hidden = !isScoring;

    if (!showScoring) {
      goBoard.setScoreSnapshot(null);
      return;
    }

    const score = isFinishedByScore && goGame.result.score ? goGame.result.score : goGame.computeScore();
    goBoard.setScoreSnapshot(score);

    const ruleInfo = RULESET_DEFAULTS[goGame.ruleset];
    dom.scoringPanelTitle.textContent = isScoring ? 'Kiểm đếm kết quả' : 'Kết quả chung cuộc';
    dom.scoringRulesetChip.textContent = ruleInfo.name;
    dom.scoringHint.hidden = !isScoring;
    dom.scoringActions.hidden = !isScoring;

    const lines = getBreakdownLines(score);
    dom.scoreLinesBlack.innerHTML = buildScoreLinesHTML(lines.black);
    dom.scoreLinesWhite.innerHTML = buildScoreLinesHTML(lines.white);
    dom.scoreTotalBlack.textContent = formatScoreNum(score.blackTotal);
    dom.scoreTotalWhite.textContent = formatScoreNum(score.whiteTotal);
    dom.liveScoreBlack.textContent = formatScoreNum(score.blackTotal);
    dom.liveScoreWhite.textContent = formatScoreNum(score.whiteTotal);

    if (score.winner === EMPTY) {
      dom.scoringVerdict.textContent = isScoring ? 'Hai bên đang hòa điểm' : 'Hòa điểm';
    } else {
      const verb = isScoring ? 'tạm dẫn' : 'thắng';
      dom.scoringVerdict.textContent =
        playerLabel(score.winner) + ' ' + verb + ' ' + formatScoreNum(score.margin) + ' điểm';
    }
  }

  function openResultModal() {
    const g = currentGame();
    if (!g || !g.result) return;
    const res = g.result;
    const modeTag = isBotMode() ? (' · Bot ' + botInfo().starsText) : '';

    if (isChess()) {
      dom.resultSubtitle.textContent = 'Cờ Vua chuẩn 8×8 (FIDE)' + modeTag;
    } else if (isCommander()) {
      dom.resultSubtitle.textContent = 'Cờ Tư Lệnh chuẩn 11×12' + modeTag;
    } else if (isCaro()) {
      dom.resultSubtitle.textContent = 'Cờ Caro ' + caroGame.size + '×' + caroGame.size + ' · ' + caroGame.variantInfo.shortName + modeTag;
    } else if (isXiangqi()) {
      dom.resultSubtitle.textContent = 'Cờ Tướng chuẩn 9×10' + modeTag;
    } else if (isCheckers()) {
      dom.resultSubtitle.textContent = checkersGame.variant.name + modeTag;
    } else {
      const ruleInfo = RULESET_DEFAULTS[goGame.ruleset];
      dom.resultSubtitle.textContent =
        goGame.size + '×' + goGame.size + ' · ' + ruleInfo.name + ' · Komi ' + formatScoreNum(goGame.komi) + modeTag;
    }

    dom.resultStone.className = 'result-stone';
    if (res.winner === BLACK) {
      dom.resultStone.classList.add((isXiangqi() || isCaro() || isCommander()) ? 'is-red' : 'is-black');
      dom.resultStone.hidden = false;
      dom.resultWinner.textContent = playerLabel(BLACK) + ' thắng';
    } else if (res.winner === WHITE) {
      dom.resultStone.classList.add((isCaro() || isCommander()) ? 'is-blue' : (isXiangqi() ? 'is-black' : 'is-white'));
      dom.resultStone.hidden = false;
      dom.resultWinner.textContent = playerLabel(WHITE) + ' thắng';
    } else {
      dom.resultStone.hidden = true;
      dom.resultWinner.textContent = 'Kết quả Hòa';
    }

    if (res.reason === 'resign') {
      dom.resultMargin.textContent = playerLabel(res.loser) + ' đã đầu hàng';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'timeout') {
      dom.resultMargin.textContent = playerLabel(res.loser) + ' đã hết thời gian';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'commander_captured') {
      dom.resultMargin.textContent = 'Đã tiêu diệt Tư lệnh của ' + playerLabel(res.loser) + '!';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'five_in_row') {
      dom.resultMargin.textContent = 'Đạt 5 quân liên tiếp!';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'board_full') {
      dom.resultMargin.textContent = 'Hòa — bàn cờ đã kín hết ô trống';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'checkmate') {
      dom.resultMargin.textContent = 'Chiếu bí! ' + playerLabel(res.loser) + ' không còn nước giải chiếu';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'stalemate_draw') {
      dom.resultMargin.textContent = 'Hòa cờ — Hết nước đi hợp lệ nhưng Vua không bị chiếu (Stalemate / Pat)';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'chess_fifty_moves') {
      dom.resultMargin.textContent = 'Hòa cờ theo luật 50 nước không ăn quân và không đi Tốt';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'stalemate_loss') {
      dom.resultMargin.textContent = playerLabel(res.loser) + ' bị khốn bí (hết nước đi) — xử thua theo luật chuẩn';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'insufficient_material') {
      dom.resultMargin.textContent = 'Hòa cờ — hai bên không còn quân đủ lực chiếu bí';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'sixty_moves') {
      dom.resultMargin.textContent = 'Hòa cờ theo luật 60 nước liên tiếp không ăn quân';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'no_moves') {
      dom.resultMargin.textContent = playerLabel(res.loser) + ' hết quân hoặc bị khóa kín không còn nước đi';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'repetition') {
      dom.resultMargin.textContent = 'Hòa cờ do lặp lại thế cờ 3 lần theo luật chuẩn';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'fifty_moves') {
      dom.resultMargin.textContent = 'Hòa cờ theo luật 25 lượt đi Vua không ăn quân';
      dom.resultScoreTable.hidden = true;
    } else if (res.reason === 'draw_agreement') {
      dom.resultMargin.textContent = 'Hai bên đồng ý hòa cờ';
      dom.resultScoreTable.hidden = true;
    } else {
      const score = res.score || goGame.computeScore();
      dom.resultMargin.textContent =
        res.winner === EMPTY
          ? 'Hai bên bằng điểm nhau (' + formatScoreNum(score.blackTotal) + ' — ' + formatScoreNum(score.whiteTotal) + ')'
          : 'Hơn ' + formatScoreNum(res.margin) + ' điểm';
      const lines = getBreakdownLines(score);
      dom.modalScoreBlack.innerHTML = buildScoreLinesHTML(lines.black);
      dom.modalScoreWhite.innerHTML = buildScoreLinesHTML(lines.white);
      dom.modalTotalBlack.textContent = formatScoreNum(score.blackTotal);
      dom.modalTotalWhite.textContent = formatScoreNum(score.whiteTotal);
      dom.resultScoreTable.hidden = false;
    }

    if (dom.btnStartReplayFromResult) {
      dom.btnStartReplayFromResult.hidden = g.moveNumber === 0;
    }

    openModal(dom.modalResult);
  }

  // =========================================================================
  // Full UI Synchronization
  // =========================================================================

  function canHumanUndo() {
    const g = currentGame();
    if (!g || !g.allowUndo || g.phase === 'finished') return false;
    if (!isBotMode()) return g.canUndo();
    if (g.phase === 'scoring') return g.canUndo();
    if (g.turn === matchMode.humanColor) {
      return g.undoStack.length >= 2;
    }
    return g.undoStack.length >= 1;
  }

  function syncZoomUI(zoom) {
    const b = currentBoard();
    const z = zoom !== undefined ? zoom : (b ? b.getZoom() : 1);
    const pct = Math.round(z * 100);
    const isZoomed = z > 1.01;
    dom.btnZoomReset.textContent = pct + '%';
    dom.btnZoomOut.disabled = z <= 1.01;
    dom.btnZoomIn.disabled = z >= 2.59;
    dom.btnZoomResetChip.hidden = !isZoomed;
    dom.zoomHint.textContent = isZoomed
      ? 'Kéo bàn cờ để di chuyển'
      : (activeGameType === 'go' ? 'Phóng to để đặt quân chuẩn xác' : 'Phóng to để đi quân chuẩn xác');
  }

  function syncAllUI() {
    const g = currentGame();
    if (!g) return;
    const isGo = activeGameType === 'go';
    const chk = isCheckers();
    const xq = isXiangqi();
    const cr = isCaro();
    const cmd = isCommander();
    const chs = isChess();
    const bInfo = botInfo();
    const modeHeader = isBotMode() ? (' · Bot ' + bInfo.starsText) : '';

    // Navbar active indicators
    dom.btnNavGo.classList.toggle('is-active', isGo && !isOnlineMode());
    dom.btnNavCheckers.classList.toggle('is-active', chk && !isOnlineMode());
    dom.btnNavXiangqi.classList.toggle('is-active', xq && !isOnlineMode());
    if (dom.btnNavChess) dom.btnNavChess.classList.toggle('is-active', chs && !isOnlineMode());
    if (dom.btnNavCaro) dom.btnNavCaro.classList.toggle('is-active', cr && !isOnlineMode());
    if (dom.btnNavCommander) dom.btnNavCommander.classList.toggle('is-active', cmd && !isOnlineMode());
    dom.btnNavOnline.classList.toggle('is-active', isOnlineMode());
    dom.btnBotMode.classList.toggle('is-active', isBotMode());

    // Board Canvas Visibility & Frame Tone
    dom.gobanCanvas.hidden = !isGo;
    dom.checkersCanvas.hidden = !chk;
    dom.xiangqiCanvas.hidden = !xq;
    if (dom.caroCanvas) dom.caroCanvas.hidden = !cr;
    if (dom.commanderCanvas) dom.commanderCanvas.hidden = !cmd;
    if (dom.chessCanvas) dom.chessCanvas.hidden = !chs;
    dom.gobanFrame.style.background = cmd ? '#C5B89B' : ((chk || cr || chs) ? '#3D2719' : '#D6A55D');

    // Update Piece Badges
    dom.deskBadgeBlack.className = 'stone-badge ' + ((xq || cr || cmd) ? 'stone-badge--red' : 'stone-badge--black');
    dom.deskBadgeWhite.className = 'stone-badge ' + ((cr || cmd) ? 'stone-badge--blue' : (xq ? 'stone-badge--black' : 'stone-badge--white'));
    dom.mobileBadgeBlack.className = 'stone-badge ' + ((xq || cr || cmd) ? 'stone-badge--red' : 'stone-badge--black');
    dom.mobileBadgeWhite.className = 'stone-badge ' + ((cr || cmd) ? 'stone-badge--blue' : (xq ? 'stone-badge--black' : 'stone-badge--white'));

    // Header & Footer Metadata
    if (chs) {
      dom.headerMeta.textContent = 'Cờ Vua · Chuẩn FIDE 8×8' + modeHeader;
      dom.metaSize.textContent = '8×8';
      dom.metaRuleset.textContent = 'FIDE Chuẩn';
    } else if (cmd) {
      dom.headerMeta.textContent = 'Cờ Tư Lệnh · Chuẩn 11×12' + modeHeader;
      dom.metaSize.textContent = '11×12';
      dom.metaRuleset.textContent = 'Chuẩn VN';
    } else if (cr) {
      dom.headerMeta.textContent = 'Cờ Caro · ' + caroGame.size + '×' + caroGame.size + ' · ' + caroGame.variantInfo.shortName + modeHeader;
      dom.metaSize.textContent = caroGame.size + '×' + caroGame.size;
      dom.metaRuleset.textContent = caroGame.variantInfo.shortName;
    } else if (xq) {
      dom.headerMeta.textContent = 'Cờ Tướng · Chuẩn 9×10' + modeHeader;
      dom.metaSize.textContent = '9×10';
      dom.metaRuleset.textContent = 'WXF Chuẩn';
    } else if (chk) {
      const freeTag = checkersGame.mandatoryCapture ? '' : ' · Tự do';
      dom.headerMeta.textContent = 'Cờ Đam · ' + checkersGame.variant.shortName + freeTag + modeHeader;
      dom.metaSize.textContent = checkersGame.size + '×' + checkersGame.size;
      dom.metaRuleset.textContent = (checkersGame.variantId === 'international' ? 'FMJD' : 'Chuẩn 8×8') + freeTag;
    } else {
      const ruleInfo = RULESET_DEFAULTS[goGame.ruleset];
      dom.headerMeta.textContent =
        'Cờ Vây · ' + goGame.size + '×' + goGame.size + ' · ' + ruleInfo.shortName + ' · Komi ' + formatScoreNum(goGame.komi) + modeHeader;
      dom.metaSize.textContent = goGame.size + '×' + goGame.size;
      dom.metaRuleset.textContent = ruleInfo.shortName;
    }
    dom.metaUndo.textContent = g.allowUndo ? 'Cho phép' : 'Khóa';

    // Player Identity Labels
    const c1Name = colorName(BLACK);
    const c2Name = colorName(WHITE);
    if (isOnlineMode()) {
      const bp = onlinePlayerByColor(BLACK);
      const wp = onlinePlayerByColor(WHITE);
      const bName = bp ? bp.name : 'Đang chờ...';
      const wName = wp ? wp.name : 'Đang chờ...';
      dom.nameBlack.textContent = online.myColor === BLACK ? (bName + ' (Bạn)') : bName;
      dom.nameWhite.textContent = online.myColor === WHITE ? (wName + ' (Bạn)') : wName;
      dom.mobileNameBlack.textContent = online.myColor === BLACK ? 'Bạn' : bName;
      dom.mobileNameWhite.textContent = online.myColor === WHITE ? 'Bạn' : wName;
    } else if (isBotMode()) {
      const humanIsFirst = matchMode.humanColor === BLACK;
      dom.nameBlack.textContent = humanIsFirst ? ('Bạn (' + c1Name + ')') : ('Bot ' + bInfo.starsText);
      dom.nameWhite.textContent = humanIsFirst ? ('Bot ' + bInfo.starsText) : ('Bạn (' + c2Name + ')');
      dom.mobileNameBlack.textContent = humanIsFirst ? 'Bạn' : ('Bot ' + bInfo.starsText);
      dom.mobileNameWhite.textContent = humanIsFirst ? ('Bot ' + bInfo.starsText) : 'Bạn';
    } else {
      dom.nameBlack.textContent = 'Quân ' + c1Name;
      dom.nameWhite.textContent = 'Quân ' + c2Name;
      dom.mobileNameBlack.textContent = c1Name;
      dom.mobileNameWhite.textContent = c2Name;
    }

    // Metrics & Captures
    const displaySrc = (replay.active && replay.frames[replay.index]) ? replay.frames[replay.index] : g;
    if (cr) {
      const counts = caroGame.getCounts();
      dom.capBlack.textContent = String(counts.x);
      dom.capWhite.textContent = String(counts.o);
      dom.mobileCapBlack.textContent = String(counts.x);
      dom.mobileCapWhite.textContent = String(counts.o);
    } else {
      dom.capBlack.textContent = String(displaySrc.captures[BLACK]);
      dom.capWhite.textContent = String(displaySrc.captures[WHITE]);
      dom.mobileCapBlack.textContent = String(displaySrc.captures[BLACK]);
      dom.mobileCapWhite.textContent = String(displaySrc.captures[WHITE]);
    }
    dom.mobileMoveNum.textContent = String(displaySrc.moveNumber);

    const botSubW = isBotColor(WHITE) ? (bInfo.name + ' · ') : '';
    const botSubB = isBotColor(BLACK) ? (bInfo.name + ' · ') : '';

    if (chs) {
      const counts = chessGame.getPieceCounts();
      dom.metricLabelBlack.textContent = 'Quân đã ăn';
      dom.metricLabelWhite.textContent = 'Quân đã ăn';
      dom.mobileCapBlackUnit.textContent = 'đã ăn';
      dom.mobileCapWhiteUnit.textContent = 'đã ăn';
      dom.komiMetricBlack.hidden = false;
      dom.komiMetricWhite.hidden = false;
      dom.metricExtraLabelBlack.textContent = 'Còn lại';
      dom.metricExtraLabelWhite.textContent = 'Còn lại';
      dom.handicapValue.textContent = String(counts.black);
      dom.komiValue.textContent = String(counts.white);
      dom.roleBlack.textContent = botSubB + 'Đi sau';
      dom.roleWhite.textContent = botSubW + 'Đi trước';
    } else if (cmd) {
      const counts = commanderGame.getPieceCounts();
      dom.metricLabelBlack.textContent = 'Quân đã diệt';
      dom.metricLabelWhite.textContent = 'Quân đã diệt';
      dom.mobileCapBlackUnit.textContent = 'đã diệt';
      dom.mobileCapWhiteUnit.textContent = 'đã diệt';
      dom.komiMetricBlack.hidden = false;
      dom.komiMetricWhite.hidden = false;
      dom.metricExtraLabelBlack.textContent = 'Còn lại';
      dom.metricExtraLabelWhite.textContent = 'Còn lại';
      dom.handicapValue.textContent = String(counts.red);
      dom.komiValue.textContent = String(counts.blue);
      dom.roleBlack.textContent = botSubB + 'Đi trước';
      dom.roleWhite.textContent = botSubW + 'Đi sau';
    } else if (cr) {
      dom.metricLabelBlack.textContent = 'Số nước đã đi';
      dom.metricLabelWhite.textContent = 'Số nước đã đi';
      dom.mobileCapBlackUnit.textContent = 'nước';
      dom.mobileCapWhiteUnit.textContent = 'nước';
      dom.komiMetricBlack.hidden = true;
      dom.komiMetricWhite.hidden = true;
      dom.roleBlack.textContent = botSubB + 'Đi trước';
      dom.roleWhite.textContent = botSubW + 'Đi sau';
    } else if (xq) {
      const counts = xiangqiGame.getPieceCounts();
      dom.metricLabelBlack.textContent = 'Quân đã ăn';
      dom.metricLabelWhite.textContent = 'Quân đã ăn';
      dom.mobileCapBlackUnit.textContent = 'đã ăn';
      dom.mobileCapWhiteUnit.textContent = 'đã ăn';

      dom.komiMetricBlack.hidden = false;
      dom.komiMetricWhite.hidden = false;
      dom.metricExtraLabelBlack.textContent = 'Còn lại';
      dom.metricExtraLabelWhite.textContent = 'Còn lại';
      dom.handicapValue.textContent = String(counts.red);
      dom.komiValue.textContent = String(counts.black);

      dom.roleBlack.textContent = botSubB + 'Tiên · Đi trước';
      dom.roleWhite.textContent = botSubW + 'Hậu · Đi sau';
    } else if (chk) {
      const counts = checkersGame.getPieceCounts();
      const whiteFirst = checkersGame.variant.firstTurn === WHITE;
      dom.metricLabelBlack.textContent = 'Quân đã ăn';
      dom.metricLabelWhite.textContent = 'Quân đã ăn';
      dom.mobileCapBlackUnit.textContent = 'đã ăn';
      dom.mobileCapWhiteUnit.textContent = 'đã ăn';

      dom.komiMetricBlack.hidden = false;
      dom.komiMetricWhite.hidden = false;
      dom.metricExtraLabelBlack.textContent = 'Còn lại';
      dom.metricExtraLabelWhite.textContent = 'Còn lại';
      dom.handicapValue.textContent = counts.darkKings > 0 ? (counts.dark + ' (' + counts.darkKings + 'V)') : String(counts.dark);
      dom.komiValue.textContent = counts.lightKings > 0 ? (counts.light + ' (' + counts.lightKings + 'V)') : String(counts.light);

      dom.roleBlack.textContent = botSubB + (whiteFirst ? 'Đi sau' : 'Đi trước');
      dom.roleWhite.textContent = botSubW + (whiteFirst ? 'Đi trước' : 'Đi sau');
    } else {
      dom.metricLabelBlack.textContent = 'Tù binh bắt được';
      dom.metricLabelWhite.textContent = 'Tù binh bắt được';
      dom.mobileCapBlackUnit.textContent = 'tù binh';
      dom.mobileCapWhiteUnit.textContent = 'tù binh';
      dom.metricExtraLabelBlack.textContent = 'Chấp quân';
      dom.metricExtraLabelWhite.textContent = 'Komi';
      dom.komiMetricWhite.hidden = false;
      dom.komiValue.textContent = formatScoreNum(goGame.komi);
      dom.roleWhite.textContent = botSubW + 'Komi +' + formatScoreNum(goGame.komi);

      if (goGame.handicap >= 2) {
        dom.komiMetricBlack.hidden = false;
        dom.handicapValue.textContent = String(goGame.handicap);
        dom.roleBlack.textContent = botSubB + 'Chấp ' + goGame.handicap + ' quân';
      } else {
        dom.komiMetricBlack.hidden = true;
        dom.roleBlack.textContent = botSubB + 'Đi trước';
      }
    }

    // Turn Banner & Active Highlight
    const isPlaying = g.phase === 'playing';
    const isBlackTurn = isPlaying && g.turn === BLACK;
    const isWhiteTurn = isPlaying && g.turn === WHITE;
    const botThinking = isBotTurn();
    const pausedClock = isClockPaused();

    dom.cardBlack.classList.toggle('is-active', isBlackTurn);
    dom.cardWhite.classList.toggle('is-active', isWhiteTurn);
    dom.mobileCardBlack.classList.toggle('is-active', isBlackTurn);
    dom.mobileCardWhite.classList.toggle('is-active', isWhiteTurn);

    if (isPlaying) {
      dom.turnStoneIndicator.className = 'turn-stone-indicator' + (
        (cr || cmd) ? (g.turn === BLACK ? ' is-red' : ' is-blue')
          : (xq ? (g.turn === BLACK ? ' is-red' : '') : (g.turn === WHITE ? ' is-white' : ''))
      );
      if (pausedClock) {
        dom.turnLabel.textContent = 'Đang tạm dừng đồng hồ';
        dom.turnSub.textContent = 'Nhấn "Tiếp tục" để chơi tiếp · Lượt ' + playerLabel(g.turn);
      } else if (botThinking) {
        dom.turnLabel.textContent = 'Bot ' + bInfo.starsText + ' đang suy nghĩ...';
        dom.turnSub.textContent = 'Nước thứ ' + (g.moveNumber + 1) + ' · Trình độ ' + bInfo.name;
      } else if (isOnlineMode() && g.turn !== online.myColor) {
        dom.turnLabel.textContent = 'Đang chờ ' + playerLabel(g.turn) + '...';
        dom.turnSub.textContent = 'Nước thứ ' + (g.moveNumber + 1) + ' · Lượt của đối thủ';
      } else {
        dom.turnLabel.textContent = (isBotMode() || isOnlineMode())
          ? 'Lượt của bạn (' + colorName(g.turn) + ')'
          : 'Lượt quân ' + colorName(g.turn);

        if (chs) {
          if (chessGame.inCheck) {
            dom.turnSub.textContent = 'Chiếu Vua! Hãy chọn nước giải chiếu.';
          } else if (chessGame.lastMove) {
            const lm = chessGame.lastMove;
            dom.turnSub.textContent =
              'Nước thứ ' + (g.moveNumber + 1) + ' · Vừa đi ' + chessPieceName(lm.pieceType) + ' ' +
              formatChessSquare(lm.fromR, lm.fromC) + '→' + formatChessSquare(lm.toR, lm.toC);
          } else {
            dom.turnSub.textContent = 'Nước thứ 1 · Quân Trắng đi trước';
          }
        } else if (cmd) {
          if (commanderGame.inCheck) {
            dom.turnSub.textContent = 'Chiếu Tư lệnh! Hãy chọn nước giải chiếu.';
          } else if (commanderGame.lastMove) {
            const lm = commanderGame.lastMove;
            const sep = lm.stayInPlace ? '⊕' : '→';
            dom.turnSub.textContent =
              'Nước thứ ' + (g.moveNumber + 1) + ' · Vừa đi ' + cmdUnitName(lm.pieceType) + ' ' +
              formatCmdCoord(lm.fromR, lm.fromC) + sep + formatCmdCoord(lm.toR, lm.toC);
          } else {
            dom.turnSub.textContent = 'Nước thứ 1 · Quân Đỏ xuất quân trước';
          }
        } else if (cr) {
          if (caroGame.lastMove) {
            dom.turnSub.textContent =
              'Nước thứ ' + (g.moveNumber + 1) + ' · Vừa đi ' + formatCaroCoord(caroGame.size, caroGame.lastMove.r, caroGame.lastMove.c);
          } else {
            dom.turnSub.textContent = 'Nước thứ 1 · Quân X đi trước';
          }
        } else if (xq) {
          if (xiangqiGame.inCheck) {
            dom.turnSub.textContent = 'Chiếu tướng! Hãy chọn nước giải chiếu.';
          } else if (xiangqiGame.lastMove) {
            const lm = xiangqiGame.lastMove;
            dom.turnSub.textContent =
              'Nước thứ ' + (g.moveNumber + 1) + ' · Vừa đi ' + xiangqiPieceName(lm.piece) + ' ' +
              formatXiangqiCoord(lm.fromR, lm.fromC) + '→' + formatXiangqiCoord(lm.toR, lm.toC);
          } else {
            dom.turnSub.textContent = 'Nước thứ 1 · Đỏ (Tiên) khai cuộc';
          }
        } else if (chk) {
          if (checkersGame.hasMandatoryCapture()) {
            dom.turnSub.textContent = checkersGame.variant.majorityCapture
              ? 'Bắt buộc ăn quân (chọn đường ăn nhiều nhất)!'
              : 'Bắt buộc ăn quân đối phương!';
          } else if (checkersGame.lastMove) {
            const lm = checkersGame.lastMove;
            dom.turnSub.textContent =
              'Nước thứ ' + (g.moveNumber + 1) + ' · Vừa đi ' +
              formatCheckersSquare(checkersGame.size, lm.fromR, lm.fromC) + '→' +
              formatCheckersSquare(checkersGame.size, lm.toR, lm.toC);
          } else {
            dom.turnSub.textContent = 'Nước thứ 1 · Chọn quân để di chuyển';
          }
        } else if (goGame.lastMove && goGame.lastMove.type === 'pass') {
          dom.turnSub.textContent =
            'Nước thứ ' + (goGame.moveNumber + 1) + ' · ' + playerLabel(goGame.lastMove.color) + ' vừa bỏ lượt';
        } else if (goGame.lastMove) {
          dom.turnSub.textContent =
            'Nước thứ ' + (goGame.moveNumber + 1) + ' · Vừa đi ' + formatCoord(goGame.size, goGame.lastMove.r, goGame.lastMove.c);
        } else {
          dom.turnSub.textContent = 'Nước thứ 1 · Sẵn sàng khai cuộc';
        }
      }
    } else if (g.phase === 'scoring') {
      dom.turnStoneIndicator.classList.toggle('is-white', false);
      dom.turnLabel.textContent = 'Giai đoạn tính điểm';
      dom.turnSub.textContent = 'Đánh dấu quân chết trên bàn cờ';
    } else {
      const winner = g.result ? g.result.winner : EMPTY;
      dom.turnStoneIndicator.className = 'turn-stone-indicator' + (
        (cr || cmd) ? (winner === BLACK ? ' is-red' : (winner === WHITE ? ' is-blue' : ''))
          : (xq ? (winner === BLACK ? ' is-red' : '') : (winner === WHITE ? ' is-white' : ''))
      );
      dom.turnLabel.textContent = winner === EMPTY ? 'Ván đấu hòa' : (playerLabel(winner) + ' chiến thắng');
      if (g.result && g.result.reason === 'resign') dom.turnSub.textContent = playerLabel(g.result.loser) + ' đầu hàng';
      else if (g.result && g.result.reason === 'timeout') dom.turnSub.textContent = playerLabel(g.result.loser) + ' hết giờ';
      else if (g.result && g.result.reason === 'commander_captured') dom.turnSub.textContent = 'Tiêu diệt Tư lệnh!';
      else if (g.result && g.result.reason === 'five_in_row') dom.turnSub.textContent = 'Đạt 5 quân liên tiếp!';
      else if (g.result && g.result.reason === 'board_full') dom.turnSub.textContent = 'Hòa — bàn cờ đã kín hết ô trống';
      else if (g.result && g.result.reason === 'checkmate') dom.turnSub.textContent = 'Chiếu bí!';
      else if (g.result && g.result.reason === 'stalemate_draw') dom.turnSub.textContent = 'Hòa Pat (hết nước đi)';
      else if (g.result && g.result.reason === 'chess_fifty_moves') dom.turnSub.textContent = 'Hòa theo luật 50 nước';
      else if (g.result && g.result.reason === 'stalemate_loss') dom.turnSub.textContent = 'Đối phương khốn bí (hết nước đi)';
      else if (g.result && g.result.reason === 'insufficient_material') dom.turnSub.textContent = 'Hòa do không đủ lực chiếu bí';
      else if (g.result && g.result.reason === 'sixty_moves') dom.turnSub.textContent = 'Hòa theo luật 60 nước không ăn quân';
      else if (g.result && g.result.reason === 'no_moves') dom.turnSub.textContent = 'Đối phương hết nước đi';
      else if (g.result && g.result.reason === 'repetition') dom.turnSub.textContent = 'Hòa do lặp thế cờ 3 lần';
      else if (g.result && g.result.reason === 'fifty_moves') dom.turnSub.textContent = 'Hòa do 25 lượt đi Vua';
      else if (g.result && g.result.reason === 'draw_agreement') dom.turnSub.textContent = 'Hai bên thỏa thuận hòa';
      else if (g.result && g.result.reason === 'score') {
        dom.turnSub.textContent = winner === EMPTY ? 'Bằng điểm' : ('Cách biệt ' + formatScoreNum(g.result.margin) + ' điểm');
      }
    }

    // Play action dock
    dom.playActionDock.hidden = g.phase !== 'playing';
    dom.btnUndo.hidden = !g.allowUndo;
    dom.btnRedo.hidden = !g.allowUndo;
    dom.btnPass.hidden = !isGo;
    dom.btnDraw.hidden = isGo;
    dom.actionGrid.classList.toggle('action-grid--no-undo', !g.allowUndo);

    const waitOnline = isOnlineMode() && (online.status !== 'playing' || g.turn !== online.myColor || online.pendingSend);
    dom.btnUndo.disabled = !canHumanUndo() || pausedClock || (isOnlineMode() && (!g.allowUndo || online.pendingSend || !g.canUndo()));
    dom.btnRedo.disabled = !g.canRedo() || g.phase === 'finished' || botThinking || pausedClock || isOnlineMode();
    dom.btnPass.disabled = !isPlaying || botThinking || pausedClock || waitOnline;
    dom.btnDraw.disabled = !isPlaying || botThinking || pausedClock || waitOnline;
    dom.btnResign.disabled = !isPlaying || (isOnlineMode() && online.status !== 'playing');

    // Preferences visibility (Go-only toggles hidden in Checkers & Xiangqi)
    dom.prefMoveNumbersRow.hidden = !isGo;
    dom.prefConfirmMoveRow.hidden = !isGo;

    if (!isGo || !isPlaying || botThinking || pausedClock || waitOnline) {
      if (goBoard) goBoard.clearStaged();
      dom.confirmBar.hidden = true;
    }

    renderOnlineBar();
    renderClockPauseBar();
    renderScoringState();
    syncReplayUI();
    renderClocks();
    syncZoomUI();
    syncBoardOrientation();

    const activeB = currentBoard();
    if (activeB) {
      const layoutSig = activeGameType
        + ':' + Number(!dom.onlineBar.hidden)
        + ':' + Number(!dom.clockPauseBar.hidden)
        + ':' + Number(!dom.scoringBanner.hidden)
        + ':' + Number(!dom.confirmBar.hidden);
      if (lastBoardLayoutSig !== layoutSig) {
        lastBoardLayoutSig = layoutSig;
        activeB.resize();
      } else {
        activeB.render();
      }
    }
  }

  function syncBoardOrientation() {
    // Rotate Checkers, Xiangqi & Commander boards so the local player's pieces are always at the bottom
    // whenever playing Online or vs Bot. Local 2-player hotseat uses standard orientation.
    let checkersFlipped = false;
    let xiangqiFlipped = false;
    let commanderFlipped = false;
    let chessFlipped = false;

    if (isOnlineMode()) {
      if (isCheckers()) checkersFlipped = online.myColor === BLACK;
      if (isChess()) chessFlipped = online.myColor === BLACK;
      if (isXiangqi()) xiangqiFlipped = online.myColor === WHITE;
      if (isCommander()) commanderFlipped = online.myColor === WHITE;
    } else if (isBotMode()) {
      if (isCheckers()) checkersFlipped = matchMode.humanColor === BLACK;
      if (isChess()) chessFlipped = matchMode.humanColor === BLACK;
      if (isXiangqi()) xiangqiFlipped = matchMode.humanColor === WHITE;
      if (isCommander()) commanderFlipped = matchMode.humanColor === WHITE;
    }

    if (checkersBoard) checkersBoard.setFlipped(checkersFlipped);
    if (xiangqiBoard) xiangqiBoard.setFlipped(xiangqiFlipped);
    if (commanderBoard) commanderBoard.setFlipped(commanderFlipped);
    if (chessBoard) chessBoard.setFlipped(chessFlipped);
  }

  function syncPrefsUI() {
    GoSound.setEnabled(prefs.soundEnabled);
    dom.btnSound.setAttribute('aria-pressed', String(prefs.soundEnabled));
    const onIcon = dom.btnSound.querySelector('.icon-sound-on');
    const offIcon = dom.btnSound.querySelector('.icon-sound-off');
    setElHidden(onIcon, !prefs.soundEnabled);
    setElHidden(offIcon, prefs.soundEnabled);

    dom.toggleCoords.checked = prefs.showCoords;
    dom.toggleMoveNumbers.checked = prefs.showMoveNumbers;
    dom.toggleConfirmMove.checked = prefs.confirmMode;

    if (goBoard) {
      goBoard.setOptions({
        showCoords: prefs.showCoords,
        showMoveNumbers: prefs.showMoveNumbers,
        confirmMode: prefs.confirmMode
      });
    }
    if (checkersBoard) {
      checkersBoard.setOptions({ showCoords: prefs.showCoords });
    }
    if (xiangqiBoard) {
      xiangqiBoard.setOptions({ showCoords: prefs.showCoords });
    }
    if (caroBoard) {
      caroBoard.setOptions({ showCoords: prefs.showCoords });
    }
    if (commanderBoard) {
      commanderBoard.setOptions({ showCoords: prefs.showCoords });
    }
    if (chessBoard) {
      chessBoard.setOptions({ showCoords: prefs.showCoords });
    }
  }

  // =========================================================================
  // Game Actions (Go & Checkers)
  // =========================================================================

  function handleGoPlayMove(r, c) {
    if (isBotTurn() || isClockPaused() || replay.active) return;

    if (isOnlineMode()) {
      if (!isMyOnlineTurn()) return;
      const check = goGame.checkMove(r, c);
      if (!check.ok) {
        if (check.reason === 'ko' || check.reason === 'suicide' || check.reason === 'superko') {
          GoSound.playInvalid();
          showToast(check.message, 2600);
        }
        return;
      }
      sendOnlineAction({ t: 'play', r: r, c: c, side: online.myColor });
      return;
    }

    const res = goGame.playMove(r, c);
    if (!res.ok) {
      if (res.reason === 'ko' || res.reason === 'suicide' || res.reason === 'superko') {
        GoSound.playInvalid();
        showToast(res.message, 2600);
      }
      return;
    }

    if (res.captured > 0) {
      GoSound.playCapture(res.captured);
      if (res.captured >= 3) {
        showToast(playerLabel(res.color) + ' bắt ' + res.captured + ' tù binh!', 2000);
      }
    } else {
      GoSound.playStone();
    }

    if (clock.enabled) clock.lastTick = Date.now();
    syncAllUI();
    if (isBotTurn()) scheduleBotMove();
  }

  function handleChessPlayMove(fromIdx, toIdx, promoType) {
    if (isBotTurn() || isClockPaused() || replay.active) return;

    if (isOnlineMode()) {
      if (!isMyOnlineTurn()) return;
      sendOnlineAction({ t: 'chessmove', fromIdx: fromIdx, toIdx: toIdx, promo: promoType || 0, side: online.myColor });
      return;
    }

    const res = chessGame.playMove(fromIdx, toIdx, promoType || 0);
    if (!res.ok) {
      GoSound.playInvalid();
      showToast(res.message, 2400);
      return;
    }

    if (res.captured > 0) GoSound.playCapture(1);
    else GoSound.playStone();

    if (res.promotion) showToast('Phong ' + chessPieceName(res.promotion) + '!', 1900);
    else if (res.castle) showToast(res.castle.indexOf('K') !== -1 ? 'Nhập thành ngắn (O-O)' : 'Nhập thành dài (O-O-O)', 1700);
    else if (res.givesCheck && !res.finished) showToast('Chiếu Vua!', 1800);

    if (clock.enabled) clock.lastTick = Date.now();

    if (res.finished) {
      stopClockInterval();
      clock.userPaused = false;
      initReplayForFinishedGame();
      syncAllUI();
      openResultModal();
      return;
    }

    syncAllUI();
    if (isBotTurn()) scheduleBotMove();
  }

  function handleCommanderPlayMove(fromIdx, toIdx) {
    if (isBotTurn() || isClockPaused() || replay.active) return;

    if (isOnlineMode()) {
      if (!isMyOnlineTurn()) return;
      sendOnlineAction({ t: 'cmdmove', fromIdx: fromIdx, toIdx: toIdx, side: online.myColor });
      return;
    }

    const res = commanderGame.playMove(fromIdx, toIdx);
    if (!res.ok) {
      GoSound.playInvalid();
      showToast(res.message, 2400);
      return;
    }

    if (res.captured > 0) GoSound.playCapture(1);
    else GoSound.playStone();

    if (res.promotedHero) showToast('Phong Quân Anh Hùng ★!', 2200);
    else if (res.givesCheck && !res.finished) showToast('Chiếu Tư lệnh!', 1800);

    if (clock.enabled) clock.lastTick = Date.now();

    if (res.finished) {
      stopClockInterval();
      clock.userPaused = false;
      initReplayForFinishedGame();
      syncAllUI();
      openResultModal();
      return;
    }

    syncAllUI();
    if (isBotTurn()) scheduleBotMove();
  }

  function handleCaroPlayMove(r, c) {
    if (isBotTurn() || isClockPaused() || replay.active) return;

    if (isOnlineMode()) {
      if (!isMyOnlineTurn()) return;
      sendOnlineAction({ t: 'caromove', r: r, c: c, side: online.myColor });
      return;
    }

    const res = caroGame.playMove(r, c);
    if (!res.ok) {
      GoSound.playInvalid();
      showToast(res.message, 2200);
      return;
    }

    GoSound.playStone();
    if (clock.enabled) clock.lastTick = Date.now();

    if (res.finished) {
      stopClockInterval();
      clock.userPaused = false;
      initReplayForFinishedGame();
      syncAllUI();
      openResultModal();
      return;
    }

    syncAllUI();
    if (isBotTurn()) scheduleBotMove();
  }

  function handleXiangqiPlayMove(fromIdx, toIdx) {
    if (isBotTurn() || isClockPaused() || replay.active) return;

    if (isOnlineMode()) {
      if (!isMyOnlineTurn()) return;
      sendOnlineAction({ t: 'xmove', fromIdx: fromIdx, toIdx: toIdx, side: online.myColor });
      return;
    }

    const res = xiangqiGame.playMove(fromIdx, toIdx);
    if (!res.ok) {
      GoSound.playInvalid();
      showToast(res.message, 2400);
      return;
    }

    if (res.captured > 0) GoSound.playCapture(1);
    else GoSound.playStone();

    if (res.givesCheck && !res.finished) {
      showToast('Chiếu tướng!', 1800);
    }

    if (clock.enabled) clock.lastTick = Date.now();

    if (res.finished) {
      stopClockInterval();
      clock.userPaused = false;
      initReplayForFinishedGame();
      syncAllUI();
      openResultModal();
      return;
    }

    syncAllUI();
    if (isBotTurn()) scheduleBotMove();
  }

  function handleCheckersPlayMove(move) {
    if (isBotTurn() || isClockPaused() || replay.active) return;

    if (isOnlineMode()) {
      if (!isMyOnlineTurn()) return;
      sendOnlineAction({
        t: 'cmove',
        fromIdx: move.fromIdx,
        toIdx: move.toIdx,
        steps: move.steps.map(function (s) { return s.idx; }),
        side: online.myColor
      });
      return;
    }

    const res = checkersGame.playMove(move);
    if (!res.ok) {
      GoSound.playInvalid();
      showToast(res.message, 2400);
      return;
    }

    if (res.captured > 0) {
      GoSound.playCapture(res.captured);
      if (res.captured >= 2) {
        showToast(playerLabel(res.move.side) + ' ăn liên hoàn ' + res.captured + ' quân!', 2100);
      }
    } else {
      GoSound.playStone();
    }

    if (res.promotes) {
      showToast('Phong Vua!', 1800);
    }

    if (clock.enabled) clock.lastTick = Date.now();

    if (res.finished) {
      stopClockInterval();
      clock.userPaused = false;
      initReplayForFinishedGame();
      syncAllUI();
      openResultModal();
      return;
    }

    syncAllUI();
    if (isBotTurn()) scheduleBotMove();
  }

  function handleScoringClick(r, c) {
    if (isOnlineMode()) {
      if (goGame.phase !== 'scoring' || goGame.getAt(r, c) === EMPTY) return;
      sendOnlineAction({ t: 'dead', r: r, c: c, side: online.myColor });
      return;
    }
    const res = goGame.toggleDeadGroup(r, c);
    if (!res.ok) return;
    GoSound.playStone(0, 0.55);
    syncAllUI();
  }

  function handlePass() {
    if (isCheckers() || !goGame || goGame.phase !== 'playing' || isBotTurn() || isClockPaused()) return;
    if (isOnlineMode()) {
      if (!isMyOnlineTurn()) return;
      goBoard.clearStaged();
      sendOnlineAction({ t: 'pass', side: online.myColor });
      return;
    }
    goBoard.clearStaged();
    const res = goGame.pass();
    if (!res.ok) return;

    GoSound.playPass();
    if (res.enteredScoring) {
      clock.userPaused = false;
      pauseClockTick();
      showToast('Cả hai bên đều bỏ lượt — chuyển sang tính điểm.', 2800);
    } else {
      showToast(playerLabel(res.color) + ' bỏ lượt.', 2000);
    }

    syncAllUI();
    if (isBotTurn()) scheduleBotMove();
  }

  function handleAgreeDraw() {
    const g = currentGame();
    if (activeGameType === 'go' || !g || g.phase !== 'playing' || isBotTurn() || isClockPaused()) return;
    if (isOnlineMode()) {
      if (!isMyOnlineTurn()) return;
      if (isCheckers()) checkersBoard.clearSelection();
      if (isXiangqi()) xiangqiBoard.clearSelection();
      if (isCommander()) commanderBoard.clearSelection();
      if (isChess()) chessBoard.clearSelection();
      sendOnlineAction({ t: 'draw', side: online.myColor }, { status: 'finished' });
      return;
    }
    cancelPendingBotMove();
    stopClockInterval();
    clock.userPaused = false;
    if (isCheckers()) checkersBoard.clearSelection();
    if (isXiangqi()) xiangqiBoard.clearSelection();
    if (isCommander()) commanderBoard.clearSelection();
    if (isChess()) chessBoard.clearSelection();
    g.agreeDraw();
    GoSound.playPass();
    initReplayForFinishedGame();
    syncAllUI();
    openResultModal();
  }

  function handleUndo() {
    const g = currentGame();
    if (!g) return;
    if (!g.allowUndo) {
      GoSound.playInvalid();
      showToast('Ván này không cho phép đi lại.', 2000);
      return;
    }
    if (isOnlineMode()) {
      if (!g.canUndo() || online.pendingSend) return;
      sendOnlineAction({ t: 'undo', side: online.myColor });
      return;
    }
    if (!canHumanUndo() || isClockPaused()) return;

    cancelPendingBotMove();
    if (isCheckers()) checkersBoard.clearSelection();
    else if (isXiangqi()) xiangqiBoard.clearSelection();
    else if (isCommander()) commanderBoard.clearSelection();
    else if (isChess()) chessBoard.clearSelection();
    else goBoard.clearStaged();

    if (isBotMode() && g.phase === 'playing') {
      if (g.turn === matchMode.humanColor && g.undoStack.length >= 2) {
        g.undo();
        g.undo();
      } else {
        g.undo();
      }
    } else {
      g.undo();
    }

    GoSound.playPass();
    syncAllUI();
  }

  function handleRedo() {
    const g = currentGame();
    if (!g) return;
    if (!g.allowUndo) {
      GoSound.playInvalid();
      showToast('Ván này không cho phép đi lại.', 2000);
      return;
    }
    if (!g.canRedo() || isBotTurn() || isClockPaused()) return;

    if (isCheckers()) checkersBoard.clearSelection();
    else if (isXiangqi()) xiangqiBoard.clearSelection();
    else if (isCommander()) commanderBoard.clearSelection();
    else if (isChess()) chessBoard.clearSelection();
    else goBoard.clearStaged();

    if (isBotMode() && g.redoStack.length >= 2) {
      g.redo();
      g.redo();
    } else {
      g.redo();
    }

    GoSound.playStone(0, 0.65);
    syncAllUI();
    if (isBotTurn()) scheduleBotMove();
  }

  function handleResumeScoring() {
    if (isCheckers() || !goGame || goGame.phase !== 'scoring') return;
    if (isOnlineMode()) {
      sendOnlineAction({ t: 'resume', side: online.myColor });
      return;
    }
    goGame.resumeFromScoring();
    resumeClockTick();
    showToast('Tiếp tục ván đấu — lượt ' + playerLabel(goGame.turn) + '.', 2200);
    syncAllUI();
    if (isBotTurn()) scheduleBotMove();
  }

  function handleFinalizeScore() {
    if (isCheckers() || !goGame || goGame.phase !== 'scoring') return;
    if (isOnlineMode()) {
      sendOnlineAction({ t: 'finalize', side: online.myColor }, { status: 'finished' });
      return;
    }
    cancelPendingBotMove();
    stopClockInterval();
    clock.userPaused = false;
    goGame.finalizeScoring();
    GoSound.playPass();
    initReplayForFinishedGame();
    syncAllUI();
    openResultModal();
  }

  function handleConfirmResign() {
    const g = currentGame();
    if (!g || g.phase !== 'playing') return;
    closeModal(dom.modalResign);
    if (isOnlineMode()) {
      sendOnlineAction({ t: 'resign', side: online.myColor }, { status: 'finished' });
      return;
    }
    cancelPendingBotMove();
    stopClockInterval();
    clock.userPaused = false;
    if (isCheckers()) checkersBoard.clearSelection();
    if (isXiangqi()) xiangqiBoard.clearSelection();
    if (isCommander()) commanderBoard.clearSelection();
    if (isChess()) chessBoard.clearSelection();
    const loser = isBotMode() ? matchMode.humanColor : g.turn;
    g.resign(loser);
    GoSound.playPass();
    initReplayForFinishedGame();
    syncAllUI();
    openResultModal();
  }

  function startNewGame(config) {
    if (isOnlineMode()) leaveOnlineRoom(true);
    cancelPendingBotMove();
    resetReplayState();

    activeGameType = ['checkers', 'xiangqi', 'caro', 'commander', 'chess'].indexOf(config.gameType) !== -1
      ? config.gameType
      : 'go';
    matchMode.type = config.gameMode === 'bot' ? 'bot' : 'pvp';
    matchMode.botStars = Math.max(1, Math.min(3, Number(config.botStars) || 2));
    matchMode.humanColor = Number(config.humanColor) === WHITE ? WHITE : BLACK;

    const allowUndo = config.allowUndo !== undefined ? Boolean(config.allowUndo) : true;
    const rawTimer = Number(config.timerMinutes) || 0;

    if (activeGameType === 'chess') {
      const safeTimer = ALLOWED_TIMERS_ALL.indexOf(rawTimer) !== -1 ? rawTimer : 0;
      chessGame = new ChessGame({ allowUndo: allowUndo });
      chessBoard.setGame(chessGame);
      syncZoomUI(1);
      configureClock(safeTimer);
      syncAllUI();

      const modeDesc = isBotMode() ? ('Đấu Bot ' + botInfo().starsText) : '2 Người chơi';
      showToast('Cờ Vua chuẩn FIDE 8×8 · ' + modeDesc + ' · ' + formatTimerLabel(safeTimer), 2600);
    } else if (activeGameType === 'commander') {
      const safeTimer = ALLOWED_TIMERS_ALL.indexOf(rawTimer) !== -1 ? rawTimer : 0;
      commanderGame = new CommanderGame({ allowUndo: allowUndo });
      commanderBoard.setGame(commanderGame);
      syncZoomUI(1);
      configureClock(safeTimer);
      syncAllUI();

      const modeDesc = isBotMode() ? ('Đấu Bot ' + botInfo().starsText) : '2 Người chơi';
      showToast('Cờ Tư Lệnh chuẩn 11×12 · ' + modeDesc + ' · ' + formatTimerLabel(safeTimer), 2600);
    } else if (activeGameType === 'caro') {
      const safeTimer = ALLOWED_TIMERS_ALL.indexOf(rawTimer) !== -1 ? rawTimer : 0;
      const caroSize = Number(config.caroSize || config.size) || 19;
      const caroVariant = config.caroVariant === 'gomoku' ? 'gomoku' : 'vietnamese';
      caroGame = new CaroGame({ size: caroSize, variant: caroVariant, allowUndo: allowUndo });
      caroBoard.setGame(caroGame);
      syncZoomUI(1);
      configureClock(safeTimer);
      syncAllUI();

      const modeDesc = isBotMode() ? ('Đấu Bot ' + botInfo().starsText) : '2 Người chơi';
      showToast(
        'Cờ Caro ' + caroGame.size + '×' + caroGame.size + ' · ' + caroGame.variantInfo.shortName + ' · ' + modeDesc + ' · ' + formatTimerLabel(safeTimer),
        2600
      );
    } else if (activeGameType === 'xiangqi') {
      const safeTimer = ALLOWED_TIMERS_ALL.indexOf(rawTimer) !== -1 ? rawTimer : 0;
      xiangqiGame = new XiangqiGame({ allowUndo: allowUndo });
      xiangqiBoard.setGame(xiangqiGame);
      syncZoomUI(1);
      configureClock(safeTimer);
      syncAllUI();

      const modeDesc = isBotMode() ? ('Đấu Bot ' + botInfo().starsText) : '2 Người chơi';
      showToast('Cờ Tướng chuẩn · ' + modeDesc + ' · ' + formatTimerLabel(safeTimer), 2600);
    } else if (activeGameType === 'checkers') {
      const safeTimer = ALLOWED_TIMERS_ALL.indexOf(rawTimer) !== -1 ? rawTimer : 0;
      const variant = config.checkersVariant === 'english' ? 'english' : 'international';
      const mandatoryCapture = config.checkersMandatoryCapture !== undefined ? Boolean(config.checkersMandatoryCapture) : true;
      checkersGame = new CheckersGame({ variant: variant, mandatoryCapture: mandatoryCapture, allowUndo: allowUndo });
      checkersBoard.setGame(checkersGame);
      syncZoomUI(1);
      configureClock(safeTimer);
      syncAllUI();

      const modeDesc = isBotMode() ? ('Đấu Bot ' + botInfo().starsText) : '2 Người chơi';
      const capTag = mandatoryCapture ? '' : ' · Chế độ tự do';
      showToast(
        'Cờ Đam · ' + checkersGame.variant.shortName + capTag + ' · ' + modeDesc + ' · ' + formatTimerLabel(safeTimer),
        2600
      );
    } else {
      const size = Number(config.size) || 19;
      const allowedTimers = size === 19 ? ALLOWED_TIMERS_19 : ALLOWED_TIMERS_ALL;
      const safeTimer = allowedTimers.indexOf(rawTimer) !== -1 ? rawTimer : 0;

      goGame = new GoGame({
        size: size,
        ruleset: config.ruleset,
        komi: config.komi,
        handicap: config.handicap,
        allowUndo: allowUndo
      });
      goBoard.setGame(goGame);
      syncZoomUI(1);
      configureClock(safeTimer);
      syncAllUI();

      const ruleName = RULESET_DEFAULTS[goGame.ruleset].shortName;
      const modeDesc = isBotMode() ? ('Đấu Bot ' + botInfo().starsText) : '2 Người chơi';
      showToast(
        'Cờ Vây ' + goGame.size + '×' + goGame.size + ' · ' + ruleName + ' · ' + modeDesc,
        2600
      );
    }

    if (isBotTurn()) {
      scheduleBotMove();
    }
  }

  // =========================================================================
  // Setup Modal Helpers (Go + Checkers)
  // =========================================================================

  function updateModalSections() {
    const typeEl = dom.newGameForm.querySelector('input[name="gameType"]:checked');
    const selectedType = typeEl ? typeEl.value : 'go';
    const isGo = selectedType === 'go';
    const isChk = selectedType === 'checkers';
    const isXq = selectedType === 'xiangqi';
    const isCr = selectedType === 'caro';
    const isCmd = selectedType === 'commander';
    const isChs = selectedType === 'chess';

    const modeEl = dom.newGameForm.querySelector('input[name="gameMode"]:checked');
    const isBot = modeEl && modeEl.value === 'bot';

    dom.goOptionsGroup.hidden = !isGo;
    dom.checkersOptionsGroup.hidden = !isChk;
    if (dom.caroOptionsGroup) dom.caroOptionsGroup.hidden = !isCr;
    dom.botSettingsBox.hidden = !isBot;

    dom.modalColorBadge1.className = 'stone-badge stone-badge--sm ' + ((isXq || isCr || isCmd) ? 'stone-badge--red' : 'stone-badge--black');
    dom.modalColorBadge2.className = 'stone-badge stone-badge--sm ' + ((isCr || isCmd) ? 'stone-badge--blue' : (isXq ? 'stone-badge--black' : 'stone-badge--white'));
    dom.modalColorLabel1.textContent = isCr ? 'Quân X' : ((isXq || isCmd) ? 'Quân Đỏ' : (isChs ? 'Quân Đen (Đi sau)' : 'Quân Đen'));
    dom.modalColorLabel2.textContent = isCr ? 'Quân O' : (isCmd ? 'Quân Xanh' : (isXq ? 'Quân Đen' : (isChs ? 'Quân Trắng (Đi trước)' : 'Quân Trắng')));

    if (isChs) {
      dom.newGameTitle.textContent = isBot ? 'Cờ Vua — Đánh với Bot' : 'Thiết lập ván Cờ Vua';
      dom.newGameSubtitle.textContent = isBot
        ? 'Luật Cờ Vua quốc tế chuẩn FIDE 8×8 · Chọn Bot 1★–3★'
        : 'Chơi Cờ Vua chuẩn FIDE 8×8 trên cùng màn hình';
    } else if (isCmd) {
      dom.newGameTitle.textContent = isBot ? 'Cờ Tư Lệnh — Đánh với Bot' : 'Thiết lập ván Cờ Tư Lệnh';
      dom.newGameSubtitle.textContent = isBot
        ? 'Luật Cờ Tư Lệnh chuẩn 11×12 (19 quân) · Chọn Bot 1★–3★'
        : 'Chơi Cờ Tư Lệnh chuẩn 11×12 trên cùng màn hình';
    } else if (isCr) {
      dom.newGameTitle.textContent = isBot ? 'Cờ Caro — Đánh với Bot' : 'Thiết lập ván Cờ Caro';
      dom.newGameSubtitle.textContent = isBot
        ? 'Bàn 9×9, 13×13, 19×19, 21×21 · Chọn Bot 1★–3★'
        : 'Chơi Cờ Caro 9×9, 13×13, 19×19, 21×21 trên cùng màn hình';
    } else if (isXq) {
      dom.newGameTitle.textContent = isBot ? 'Cờ Tướng — Đánh với Bot' : 'Thiết lập ván Cờ Tướng';
      dom.newGameSubtitle.textContent = isBot
        ? 'Luật Cờ Tướng chuẩn 9×10 · Chọn Bot 1★–3★'
        : 'Chơi Cờ Tướng chuẩn 9×10 trên cùng màn hình';
    } else if (isChk) {
      dom.newGameTitle.textContent = isBot ? 'Cờ Đam — Đánh với Bot' : 'Thiết lập ván Cờ Đam';
      dom.newGameSubtitle.textContent = isBot
        ? 'Luật chuẩn Quốc tế 10×10 (FMJD) hoặc 8×8 · Chọn Bot 1★–3★'
        : 'Chơi Cờ Đam chuẩn 10×10 (FMJD) hoặc 8×8 trên cùng màn hình';
    } else {
      dom.newGameTitle.textContent = isBot ? 'Cờ Vây — Đánh với Bot' : 'Thiết lập ván Cờ Vây';
      dom.newGameSubtitle.textContent = isBot
        ? 'Chọn trình độ Bot từ 1★ (Cơ bản) đến 3★ (Trung cấp)'
        : 'Hai người chơi luân phiên trên cùng một màn hình';
    }

    updateBotLevelHint();
    updateTimerOptionsForSelection();
  }

  function updateBotLevelHint() {
    const starEl = dom.newGameForm.querySelector('input[name="botStars"]:checked');
    const stars = starEl ? Number(starEl.value) : 2;
    const info = GoBot.LEVELS[stars] || GoBot.LEVELS[2];
    dom.botLevelHint.textContent = 'Bot ' + info.stars + ' sao (' + info.name + '): ' + info.desc + '.';
  }

  function updateTimerOptionsForSelection() {
    const typeEl = dom.newGameForm.querySelector('input[name="gameType"]:checked');
    const selectedType = typeEl ? typeEl.value : 'go';
    const isGo = selectedType === 'go';
    const selectedSizeEl = dom.newGameForm.querySelector('input[name="boardSize"]:checked');
    const size = selectedSizeEl ? Number(selectedSizeEl.value) : 19;
    const restrict20 = isGo && size === 19;

    dom.optTimer20.disabled = restrict20;
    dom.optTimer20.hidden = restrict20;

    if (restrict20 && dom.selectTimer.value === '20') {
      dom.selectTimer.value = '0';
    }

    if (selectedType === 'chess') {
      dom.timerHint.textContent = 'Cờ Vua hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.';
    } else if (selectedType === 'commander') {
      dom.timerHint.textContent = 'Cờ Tư Lệnh hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.';
    } else if (selectedType === 'caro') {
      dom.timerHint.textContent = 'Cờ Caro hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.';
    } else if (selectedType === 'xiangqi') {
      dom.timerHint.textContent = 'Cờ Tướng hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.';
    } else if (selectedType === 'checkers') {
      dom.timerHint.textContent = 'Cờ Đam hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.';
    } else if (restrict20) {
      dom.timerHint.textContent = 'Mốc 20 phút chỉ áp dụng cho Cờ Vây 9×9, 13×13, Cờ Đam và Cờ Tướng.';
    } else {
      dom.timerHint.textContent = 'Bàn ' + size + '×' + size + ' hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.';
    }
  }

  function syncNewGameModalFromCurrent(forceType, forceMode) {
    const targetType = forceType || activeGameType;
    const targetMode = forceMode || matchMode.type;

    const typeRadio = dom.newGameForm.querySelector('input[name="gameType"][value="' + targetType + '"]');
    if (typeRadio) typeRadio.checked = true;

    const modeRadio = dom.newGameForm.querySelector('input[name="gameMode"][value="' + targetMode + '"]');
    if (modeRadio) modeRadio.checked = true;

    const starRadio = dom.newGameForm.querySelector('input[name="botStars"][value="' + matchMode.botStars + '"]');
    if (starRadio) starRadio.checked = true;

    const colorRadio = dom.newGameForm.querySelector('input[name="humanColor"][value="' + matchMode.humanColor + '"]');
    if (colorRadio) colorRadio.checked = true;

    if (goGame) {
      const sizeRadio = dom.newGameForm.querySelector('input[name="boardSize"][value="' + goGame.size + '"]');
      if (sizeRadio) sizeRadio.checked = true;
      const ruleRadio = dom.newGameForm.querySelector('input[name="ruleset"][value="' + goGame.ruleset + '"]');
      if (ruleRadio) ruleRadio.checked = true;
      dom.inputKomi.value = formatScoreNum(goGame.komi);
      dom.selectHandicap.value = String(goGame.handicap);
    }

    if (checkersGame) {
      const vRadio = dom.newGameForm.querySelector('input[name="checkersVariant"][value="' + checkersGame.variantId + '"]');
      if (vRadio) vRadio.checked = true;
      const mRadio = dom.newGameForm.querySelector('input[name="checkersMandatory"][value="' + String(checkersGame.mandatoryCapture) + '"]');
      if (mRadio) mRadio.checked = true;
    }

    if (caroGame) {
      const csRadio = dom.newGameForm.querySelector('input[name="caroSize"][value="' + caroGame.size + '"]');
      if (csRadio) csRadio.checked = true;
      const cvRadio = dom.newGameForm.querySelector('input[name="caroVariant"][value="' + caroGame.variant + '"]');
      if (cvRadio) cvRadio.checked = true;
    }

    const g = currentGame();
    if (g) {
      const undoRadio = dom.newGameForm.querySelector('input[name="allowUndo"][value="' + String(g.allowUndo) + '"]');
      if (undoRadio) undoRadio.checked = true;
    }

    updateModalSections();
    dom.selectTimer.value = String(clock.initialMinutes);
    if (targetType === 'go' && goGame && goGame.size === 19 && dom.selectTimer.value === '20') {
      dom.selectTimer.value = '0';
    }
  }

  function updateSuggestedKomi() {
    const handicap = Number(dom.selectHandicap.value) || 0;
    const selectedRule = dom.newGameForm.querySelector('input[name="ruleset"]:checked');
    const ruleset = selectedRule ? selectedRule.value : 'japanese';
    if (handicap >= 2) {
      dom.inputKomi.value = '0.5';
    } else {
      dom.inputKomi.value = formatScoreNum(RULESET_DEFAULTS[ruleset].defaultKomi);
    }
  }

  // =========================================================================
  // Event Binding & Initialization
  // =========================================================================

  function bindUIEvents() {
    // Navbar: Switch to Cờ Vây
    dom.btnNavGo.addEventListener('click', function () {
      if (activeGameType !== 'go') {
        startNewGame({
          gameType: 'go',
          gameMode: 'pvp',
          size: goGame ? goGame.size : 19,
          ruleset: goGame ? goGame.ruleset : 'japanese',
          komi: goGame ? goGame.komi : 6.5,
          handicap: 0,
          timerMinutes: 0,
          allowUndo: true
        });
      }
      syncNewGameModalFromCurrent('go', matchMode.type);
      openModal(dom.modalNewGame);
    });

    // Navbar: Switch to Cờ Đam
    dom.btnNavCheckers.addEventListener('click', function () {
      if (activeGameType !== 'checkers') {
        startNewGame({
          gameType: 'checkers',
          gameMode: 'pvp',
          checkersVariant: checkersGame ? checkersGame.variantId : 'international',
          timerMinutes: 0,
          allowUndo: true
        });
      }
      syncNewGameModalFromCurrent('checkers', matchMode.type);
      openModal(dom.modalNewGame);
    });

    // Navbar: Switch to Cờ Tướng
    dom.btnNavXiangqi.addEventListener('click', function () {
      if (activeGameType !== 'xiangqi') {
        startNewGame({
          gameType: 'xiangqi',
          gameMode: 'pvp',
          timerMinutes: 0,
          allowUndo: true
        });
      }
      syncNewGameModalFromCurrent('xiangqi', matchMode.type);
      openModal(dom.modalNewGame);
    });

    // Navbar: Switch to Cờ Vua
    if (dom.btnNavChess) {
      dom.btnNavChess.addEventListener('click', function () {
        if (activeGameType !== 'chess') {
          startNewGame({
            gameType: 'chess',
            gameMode: 'pvp',
            humanColor: WHITE,
            timerMinutes: 0,
            allowUndo: true
          });
        }
        syncNewGameModalFromCurrent('chess', matchMode.type);
        openModal(dom.modalNewGame);
      });
    }

    // Navbar: Switch to Cờ Caro
    if (dom.btnNavCaro) {
      dom.btnNavCaro.addEventListener('click', function () {
        if (activeGameType !== 'caro') {
          startNewGame({
            gameType: 'caro',
            gameMode: 'pvp',
            caroSize: caroGame ? caroGame.size : 19,
            caroVariant: caroGame ? caroGame.variant : 'vietnamese',
            timerMinutes: 0,
            allowUndo: true
          });
        }
        syncNewGameModalFromCurrent('caro', matchMode.type);
        openModal(dom.modalNewGame);
      });
    }

    // Navbar: Switch to Cờ Tư Lệnh
    if (dom.btnNavCommander) {
      dom.btnNavCommander.addEventListener('click', function () {
        if (activeGameType !== 'commander') {
          startNewGame({
            gameType: 'commander',
            gameMode: 'pvp',
            timerMinutes: 0,
            allowUndo: true
          });
        }
        syncNewGameModalFromCurrent('commander', matchMode.type);
        openModal(dom.modalNewGame);
      });
    }

    // Navbar: Online Multiplayer (Friends-only)
    dom.btnNavOnline.addEventListener('click', function () {
      openOnlineModal();
    });

    // Navbar: Auth (Login / Register / Profile)
    dom.btnAuth.addEventListener('click', function () {
      openAuthModal('login', false);
    });

    // Auth Modal Tabs & Forms
    const authTabs = dom.authTabs.querySelectorAll('[data-auth-tab]');
    for (let i = 0; i < authTabs.length; i++) {
      authTabs[i].addEventListener('click', function () {
        selectAuthTab(this.getAttribute('data-auth-tab'));
      });
    }

    const switchAuthLinks = dom.modalAuth.querySelectorAll('[data-switch-auth]');
    for (let i = 0; i < switchAuthLinks.length; i++) {
      switchAuthLinks[i].addEventListener('click', function () {
        selectAuthTab(this.getAttribute('data-switch-auth'));
      });
    }

    dom.loginForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      setAuthFeedback('');
      dom.btnLoginSubmit.disabled = true;
      dom.btnLoginSubmit.textContent = 'Đang đăng nhập...';
      const res = await MixFirebase.login(dom.loginEmail.value, dom.loginPassword.value);
      dom.btnLoginSubmit.disabled = false;
      dom.btnLoginSubmit.textContent = 'Đăng nhập';

      if (!res.ok) {
        setAuthFeedback(res.message, 'error');
        return;
      }

      dom.loginForm.reset();
      if (dom.loginPassword) dom.loginPassword.type = 'password';
      if (dom.btnToggleLoginPw) dom.btnToggleLoginPw.textContent = 'Hiện';
      showToast('Chào mừng trở lại, ' + res.user.displayName + '!', 2400);
      closeModal(dom.modalAuth);
      if (online.openOnlineAfterAuth) {
        online.openOnlineAfterAuth = false;
        openOnlineModal('friends');
      }
    });

    if (dom.btnToggleLoginPw && dom.loginPassword) {
      dom.btnToggleLoginPw.addEventListener('click', function () {
        const show = dom.loginPassword.type === 'password';
        dom.loginPassword.type = show ? 'text' : 'password';
        dom.btnToggleLoginPw.textContent = show ? 'Ẩn' : 'Hiện';
      });
    }

    if (dom.btnForgotPassword) {
      dom.btnForgotPassword.addEventListener('click', async function () {
        setAuthFeedback('');
        dom.btnForgotPassword.disabled = true;
        const res = await MixFirebase.sendPasswordReset(dom.loginEmail ? dom.loginEmail.value : '');
        dom.btnForgotPassword.disabled = false;
        setAuthFeedback(res.message, res.ok ? 'success' : 'error');
      });
    }

    dom.registerForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      setAuthFeedback('');
      if (dom.regPassword.value !== dom.regPasswordConfirm.value) {
        setAuthFeedback('Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.', 'error');
        return;
      }

      dom.btnRegisterSubmit.disabled = true;
      dom.btnRegisterSubmit.textContent = 'Đang tạo tài khoản...';
      const res = await MixFirebase.register(dom.regDisplayName.value, dom.regEmail.value, dom.regPassword.value);
      dom.btnRegisterSubmit.disabled = false;
      dom.btnRegisterSubmit.textContent = 'Đăng ký tài khoản';

      if (!res.ok) {
        setAuthFeedback(res.message, 'error');
        return;
      }

      if (res.pending) {
        // Approval mode: application sent to admin, applicant is not signed in yet
        dom.registerForm.reset();
        selectAuthTab('login');
        setAuthFeedback(res.message, 'success');
        return;
      }

      dom.registerForm.reset();
      showToast('Đăng ký thành công! Xin chào ' + res.user.displayName + '.', 2600);
      closeModal(dom.modalAuth);
      if (online.openOnlineAfterAuth) {
        online.openOnlineAfterAuth = false;
        openOnlineModal('friends');
      }
    });

    // Admin Console: open, tabs, search, member actions & registration settings
    dom.btnNavAdmin.addEventListener('click', function () {
      if (!MixFirebase || !MixFirebase.isAdmin()) return;
      setAdminFeedback('');
      renderAdminPanel();
      openModal(dom.modalAdmin);
    });

    const adminTabBtns = dom.adminTabs.querySelectorAll('[data-admin-tab]');
    for (let i = 0; i < adminTabBtns.length; i++) {
      adminTabBtns[i].addEventListener('click', function () {
        selectAdminTab(this.getAttribute('data-admin-tab'));
      });
    }

    dom.adminSearch.addEventListener('input', function () {
      adminState.query = this.value || '';
      renderAdminPanel();
    });

    dom.adminBody.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-admin-act]');
      if (btn) handleAdminAction(btn);
    });

    dom.toggleRegOpen.addEventListener('change', async function () {
      const want = this.checked;
      const res = await MixFirebase.setRegistrationSettings({ registrationOpen: want });
      if (!res.ok) {
        this.checked = !want;
        setAdminFeedback(res.message, 'error');
        return;
      }
      setAdminFeedback(want ? 'Đã mở chức năng đăng ký tài khoản mới.' : 'Đã khóa chức năng đăng ký tài khoản mới.', 'success');
    });

    dom.toggleReqApproval.addEventListener('change', async function () {
      const want = this.checked;
      const res = await MixFirebase.setRegistrationSettings({ requireApproval: want });
      if (!res.ok) {
        this.checked = !want;
        setAdminFeedback(res.message, 'error');
        return;
      }
      setAdminFeedback(want ? 'Đã bật xét duyệt đăng ký: tài khoản mới phải chờ admin duyệt.' : 'Đã tắt xét duyệt đăng ký: tài khoản mới dùng được ngay.', 'success');
    });

    // Admin locked / deleted this account while signed in (or on session restore)
    if (MixFirebase) {
      MixFirebase.onAccessRevoked(function (info) {
        if (isOnlineMode()) leaveOnlineRoom(true);
        closeModal(dom.modalOnline);
        openAuthModal('login', false);
        setAuthFeedback(info.message, 'error');
        showToast(info.message, 5000);
      });
    }

    dom.btnProfileGoOnline.addEventListener('click', function () {
      closeModal(dom.modalAuth);
      openOnlineModal('friends');
    });

    if (dom.btnToggleChangePw && dom.changePasswordSection) {
      dom.btnToggleChangePw.addEventListener('click', function () {
        setAuthFeedback('');
        const willOpen = dom.changePasswordSection.hidden;
        dom.changePasswordSection.hidden = !willOpen;
        dom.btnToggleChangePw.setAttribute('aria-expanded', String(willOpen));
        if (willOpen) {
          refreshPasswordCooldownUI();
        }
      });
    }

    if (dom.changePasswordForm) {
      dom.changePasswordForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        setAuthFeedback('');

        if (dom.pwNew.value !== dom.pwNewConfirm.value) {
          setAuthFeedback('Mật khẩu mới xác nhận không khớp. Vui lòng kiểm tra lại.', 'error');
          return;
        }

        dom.btnChangePwSubmit.disabled = true;
        dom.btnChangePwSubmit.textContent = 'Đang cập nhật...';
        const res = await MixFirebase.changePassword(dom.pwCurrent.value, dom.pwNew.value);
        dom.btnChangePwSubmit.textContent = 'Cập nhật mật khẩu';

        if (!res.ok) {
          dom.btnChangePwSubmit.disabled = false;
          setAuthFeedback(res.message, 'error');
          if (res.code === 'password-cooldown') {
            await refreshPasswordCooldownUI();
          }
          return;
        }

        dom.changePasswordForm.reset();
        setAuthFeedback(res.message, 'success');
        showToast('Đổi mật khẩu thành công!', 2600);
        await refreshPasswordCooldownUI();
      });
    }

    dom.btnLogout.addEventListener('click', async function () {
      if (isOnlineMode()) leaveOnlineRoom(true);
      await MixFirebase.logout();
      syncAuthUI(null);
      closeModal(dom.modalAuth);
      showToast('Đã đăng xuất tài khoản.', 2000);
    });

    // Online Modal Gate & Tabs (Friends / Match Invites / Finished Rooms)
    dom.btnOnlineNeedAuth.addEventListener('click', function () {
      closeModal(dom.modalOnline);
      openAuthModal('login', true);
    });

    const onlineTabs = dom.onlineTabs.querySelectorAll('[data-online-tab]');
    for (let i = 0; i < onlineTabs.length; i++) {
      onlineTabs[i].addEventListener('click', function () {
        selectOnlineTab(this.getAttribute('data-online-tab'));
      });
    }

    // Secret Easter Egg trigger: submitting @THV via "Kết bạn" opens Dino Runner
    function triggerDinoEasterEggIfMatched(rawVal) {
      if (typeof rawVal === 'string' && rawVal.trim().toUpperCase() === '@THV') {
        dom.inputFriendEmail.value = '';
        dom.inputFriendEmail.blur();
        setOnlineFeedback('');
        closeModal(dom.modalOnline);
        if (window.MixDino && typeof window.MixDino.open === 'function') {
          window.MixDino.open();
        }
        return true;
      }
      return false;
    }

    // Secret Easter Egg trigger: submitting "Trần Huy Vũ" via "Kết bạn" opens the About / Developer page
    function triggerAboutEasterEggIfMatched(rawVal) {
      if (typeof rawVal !== 'string') return false;
      const norm = rawVal.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
      if (norm !== 'trần huy vũ') return false;
      dom.inputFriendEmail.value = '';
      dom.inputFriendEmail.blur();
      setOnlineFeedback('');
      closeModal(dom.modalOnline);
      if (window.MixAbout && typeof window.MixAbout.open === 'function') {
        window.MixAbout.open();
      }
      return true;
    }

    // Secret Easter Egg trigger: submitting "SHOGI" via "Kết bạn" opens Shogi
    function triggerShogiEasterEggIfMatched(rawVal) {
      if (typeof rawVal !== 'string') return false;
      if (rawVal.trim().toUpperCase() !== 'SHOGI') return false;
      dom.inputFriendEmail.value = '';
      dom.inputFriendEmail.blur();
      setOnlineFeedback('');
      closeModal(dom.modalOnline);
      if (window.MixShogi && typeof window.MixShogi.open === 'function') {
        window.MixShogi.open();
      }
      return true;
    }

    // Add Friend Form
    dom.addFriendForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (triggerShogiEasterEggIfMatched(dom.inputFriendEmail.value)) return;
      if (triggerDinoEasterEggIfMatched(dom.inputFriendEmail.value)) return;
      if (triggerAboutEasterEggIfMatched(dom.inputFriendEmail.value)) return;
      if (!dom.inputFriendEmail.reportValidity()) return;
      setOnlineFeedback('');
      dom.btnAddFriendSubmit.disabled = true;
      dom.btnAddFriendSubmit.textContent = 'Đang gửi...';
      const res = await MixFirebase.sendFriendRequest(dom.inputFriendEmail.value);
      dom.btnAddFriendSubmit.disabled = false;
      dom.btnAddFriendSubmit.textContent = 'Kết bạn';

      if (!res.ok) {
        setOnlineFeedback(res.message, 'error');
        return;
      }
      dom.inputFriendEmail.value = '';
      setOnlineFeedback(res.message, 'success');
    });

    // Delegate Friends / Invites / History clicks inside Online Modal
    dom.onlineLobbyBody.addEventListener('click', async function (e) {
      const acceptFr = e.target.closest('[data-accept-friend]');
      if (acceptFr) {
        acceptFr.disabled = true;
        const res = await MixFirebase.acceptFriendRequest(acceptFr.getAttribute('data-accept-friend'));
        if (!res.ok) setOnlineFeedback(res.message, 'error');
        else setOnlineFeedback('Đã chấp nhận kết bạn!', 'success');
        return;
      }

      const removeFr = e.target.closest('[data-remove-friend]');
      if (removeFr) {
        removeFr.disabled = true;
        const res = await MixFirebase.removeFriendship(removeFr.getAttribute('data-remove-friend'));
        if (!res.ok) setOnlineFeedback(res.message, 'error');
        return;
      }

      const inviteBtn = e.target.closest('[data-invite-friend]');
      if (inviteBtn) {
        const targetUid = inviteBtn.getAttribute('data-invite-friend');
        const found = social.friends.find(function (f) { return f.other.uid === targetUid; });
        if (found) openInviteSetupForFriend(found.other);
        return;
      }

      const acceptInv = e.target.closest('[data-accept-invite]');
      if (acceptInv) {
        acceptInv.disabled = true;
        setOnlineFeedback('');
        const res = await MixFirebase.acceptMatchInvite(acceptInv.getAttribute('data-accept-invite'));
        if (!res.ok) {
          acceptInv.disabled = false;
          setOnlineFeedback(res.message, 'error');
          return;
        }
        enterOnlineRoom(res);
        return;
      }

      const declineInv = e.target.closest('[data-decline-invite]');
      if (declineInv) {
        declineInv.disabled = true;
        await MixFirebase.declineOrCancelInvite(declineInv.getAttribute('data-decline-invite'), 'declined');
        return;
      }

      const cancelInv = e.target.closest('[data-cancel-invite]');
      if (cancelInv) {
        cancelInv.disabled = true;
        await MixFirebase.declineOrCancelInvite(cancelInv.getAttribute('data-cancel-invite'), 'cancelled');
        return;
      }

      const joinPubBtn = e.target.closest('[data-join-public]');
      if (joinPubBtn) {
        joinPubBtn.disabled = true;
        setOnlineFeedback('');
        const res = await MixFirebase.joinPublicRoom(joinPubBtn.getAttribute('data-join-public'));
        if (!res.ok) {
          joinPubBtn.disabled = false;
          setOnlineFeedback(res.message, 'error');
          return;
        }
        enterOnlineRoom(res);
        return;
      }

      const replayHist = e.target.closest('[data-replay-history]');
      if (replayHist) {
        const uid = MixFirebase.getUser() && MixFirebase.getUser().uid;
        const rid = replayHist.getAttribute('data-replay-history');
        const item = MixLocalHistory.list(uid).find(function (x) { return x.roomId === rid; });
        if (item) openReplayFromHistoryRecord(item);
        return;
      }

      const delHist = e.target.closest('[data-delete-history]');
      if (delHist) {
        const uid = MixFirebase.getUser() && MixFirebase.getUser().uid;
        const rid = delHist.getAttribute('data-delete-history');
        MixLocalHistory.remove(uid, rid);
        MixFirebase.deleteRoom(rid);
        renderFinishedRoomsHistory();
        showToast('Đã xóa phòng đấu khỏi bộ nhớ tạm.', 1800);
        return;
      }
    });

    dom.btnClearAllHistory.addEventListener('click', function () {
      const user = MixFirebase.getUser();
      if (!user) return;
      const list = MixLocalHistory.list(user.uid);
      for (let i = 0; i < list.length; i++) {
        MixFirebase.deleteRoom(list[i].roomId);
      }
      MixLocalHistory.clearAll(user.uid);
      renderFinishedRoomsHistory();
      showToast('Đã xóa toàn bộ phòng đã kết thúc.', 2000);
    });

    // Match Invite Setup Modal listeners
    const invTypeRadios = dom.inviteSetupForm.querySelectorAll('input[name="invGameType"]');
    for (let i = 0; i < invTypeRadios.length; i++) {
      invTypeRadios[i].addEventListener('change', updateInviteSetupVisibility);
    }
    const invSizeRadios = dom.inviteSetupForm.querySelectorAll('input[name="invBoardSize"]');
    for (let i = 0; i < invSizeRadios.length; i++) {
      invSizeRadios[i].addEventListener('change', updateInviteSetupVisibility);
    }
    const invRuleRadios = dom.inviteSetupForm.querySelectorAll('input[name="invRuleset"]');
    for (let i = 0; i < invRuleRadios.length; i++) {
      invRuleRadios[i].addEventListener('change', updateInviteSuggestedKomi);
    }
    dom.invHandicap.addEventListener('change', updateInviteSuggestedKomi);
    dom.btnInvKomiMinus.addEventListener('click', function () {
      const v = Math.max(0, (parseFloat(dom.invKomi.value) || 0) - 0.5);
      dom.invKomi.value = formatScoreNum(v);
    });
    dom.btnInvKomiPlus.addEventListener('click', function () {
      const v = Math.min(15.5, (parseFloat(dom.invKomi.value) || 0) + 0.5);
      dom.invKomi.value = formatScoreNum(v);
    });

    dom.inviteSetupForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!social.inviteTarget) return;

      const fd = new FormData(dom.inviteSetupForm);
      const rawInvType = fd.get('invGameType');
      const gameType = ['checkers', 'xiangqi', 'caro', 'commander', 'chess'].indexOf(rawInvType) !== -1
        ? rawInvType
        : 'go';
      const size = gameType === 'caro' ? (Number(fd.get('invCaroSize')) || 19) : (Number(fd.get('invBoardSize')) || 19);
      const ruleset = fd.get('invRuleset') === 'chinese' ? 'chinese' : 'japanese';
      const komi = parseFloat(fd.get('invKomi'));
      const handicap = Number(fd.get('invHandicap')) || 0;
      const checkersVariant = fd.get('invCheckersVariant') === 'english' ? 'english' : 'international';
      const checkersMandatoryCapture = fd.get('invCheckersMandatory') !== 'false';
      const caroVariant = fd.get('invCaroVariant') === 'gomoku' ? 'gomoku' : 'vietnamese';
      const hostColor = Number(fd.get('invHostColor')) === WHITE ? WHITE : BLACK;
      const rawTimer = Number(fd.get('invTimer')) || 0;
      const safeTimer = (gameType === 'go' && size === 19 && rawTimer === 20) ? 0 : rawTimer;
      const allowUndo = fd.get('invAllowUndo') === 'true';

      dom.btnSendInviteSubmit.disabled = true;
      dom.btnSendInviteSubmit.textContent = 'Đang gửi lời mời...';

      const res = await MixFirebase.sendMatchInvite(social.inviteTarget, {
        gameType, size, ruleset, komi, handicap, checkersVariant, checkersMandatoryCapture, caroVariant, hostColor, timerMinutes: safeTimer, allowUndo
      });

      dom.btnSendInviteSubmit.disabled = false;
      dom.btnSendInviteSubmit.textContent = 'Gửi lời mời đấu';

      if (!res.ok) {
        closeModal(dom.modalInviteSetup);
        setOnlineFeedback(res.message, 'error');
        return;
      }

      closeModal(dom.modalInviteSetup);
      selectOnlineTab('invites');
      setOnlineFeedback('Đã gửi lời mời đấu tới ' + social.inviteTarget.name + '! Khi bạn ấy đồng ý, cả hai sẽ tự động vào phòng đấu.', 'success');
    });

    // Online Room Status Bar Actions
    if (dom.btnCopyRoomCode) {
      dom.btnCopyRoomCode.addEventListener('click', function () {
        if (!online.roomCode) return;
        const code = online.roomCode;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(function () {
            showToast('Đã sao chép mã phòng: ' + code, 2000);
          }).catch(function () {
            showToast('Mã phòng: ' + code, 2600);
          });
        } else {
          showToast('Mã phòng: ' + code, 2600);
        }
      });
    }

    if (dom.btnConfirmMatch) {
      dom.btnConfirmMatch.addEventListener('click', async function () {
        if (!online.active || !online.roomId) return;
        dom.btnConfirmMatch.disabled = true;
        dom.btnConfirmMatch.textContent = 'Đang xác nhận...';
        const res = await MixFirebase.confirmRoomReady(online.roomId);
        dom.btnConfirmMatch.disabled = false;
        dom.btnConfirmMatch.textContent = 'Xác nhận đấu';
        if (!res.ok) {
          showToast(res.message || 'Không thể xác nhận đấu.', 2600);
          return;
        }
        if (res.status === 'playing') {
          showToast('Cả hai đã xác nhận — bắt đầu ván đấu!', 2400);
        } else {
          showToast('Đã xác nhận! Đang chờ đối thủ xác nhận đấu...', 2400);
        }
      });
    }

    if (dom.btnKickGuest) {
      dom.btnKickGuest.addEventListener('click', async function () {
        if (!online.active || !online.roomId || online.role !== 'host') return;
        dom.btnKickGuest.disabled = true;
        const res = await MixFirebase.kickGuest(online.roomId, false);
        dom.btnKickGuest.disabled = false;
        if (!res.ok) {
          showToast(res.message || 'Không thể kích người chơi.', 2600);
          return;
        }
        showToast('Đã kích ' + res.kickedName + ' ra khỏi phòng.', 2400);
      });
    }

    if (dom.btnBlockGuest) {
      dom.btnBlockGuest.addEventListener('click', async function () {
        if (!online.active || !online.roomId || online.role !== 'host') return;
        dom.btnBlockGuest.disabled = true;
        const res = await MixFirebase.kickGuest(online.roomId, true);
        dom.btnBlockGuest.disabled = false;
        if (!res.ok) {
          showToast(res.message || 'Không thể chặn người chơi.', 2600);
          return;
        }
        showToast('Đã chặn ' + res.kickedName + ' khỏi phòng đấu.', 2400);
      });
    }

    dom.btnLeaveOnline.addEventListener('click', function () {
      leaveOnlineRoom(false);
    });

    // 10-Character Room Code Inputs (auto-uppercase, strip spaces/special chars)
    function bindRoomCodeInput(inputEl, hintEl, suffixMsg) {
      if (!inputEl) return;
      inputEl.addEventListener('input', function () {
        const cleaned = MixFirebase ? MixFirebase.normalizeRoomCode(inputEl.value) : inputEl.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
        if (inputEl.value !== cleaned) inputEl.value = cleaned;
        if (hintEl) {
          hintEl.textContent = cleaned.length + '/10 ký tự · ' + suffixMsg;
          hintEl.classList.toggle('is-valid', cleaned.length === 10);
        }
      });
    }
    bindRoomCodeInput(dom.inputJoinRoomCode, dom.joinRoomCodeHint, 'Nhập đúng mã phòng chủ phòng đã thiết lập để vào ngay.');
    bindRoomCodeInput(dom.inputCreateRoomCode, dom.createRoomCodeHint, 'Chỉ chữ in hoa A–Z và số 0–9, không dấu cách hay ký tự đặc biệt.');

    if (dom.btnRandomRoomCode) {
      dom.btnRandomRoomCode.addEventListener('click', function () {
        if (!MixFirebase || !dom.inputCreateRoomCode) return;
        const code = MixFirebase.generateRoomCode();
        dom.inputCreateRoomCode.value = code;
        if (dom.createRoomCodeHint) {
          dom.createRoomCodeHint.textContent = '10/10 ký tự · Chỉ chữ in hoa A–Z và số 0–9, không dấu cách hay ký tự đặc biệt.';
          dom.createRoomCodeHint.classList.add('is-valid');
        }
      });
    }

    if (dom.createRoomGameType && dom.createRoomHostColor) {
      const updateCreateRoomKomi = function () {
        if (!dom.codeGoKomi || !dom.codeGoRuleset || !dom.codeGoHandicap) return;
        const handicap = Number(dom.codeGoHandicap.value) || 0;
        const ruleset = dom.codeGoRuleset.value === 'chinese' ? 'chinese' : 'japanese';
        if (handicap >= 2) dom.codeGoKomi.value = '0.5';
        else dom.codeGoKomi.value = formatScoreNum(RULESET_DEFAULTS[ruleset].defaultKomi);
      };

      const updateCreateRoomRuleVisibility = function () {
        const gt = dom.createRoomGameType.value;
        const isGo = gt === 'go';
        const isChk = gt === 'checkers';
        const isCr = gt === 'caro';

        if (dom.codeGoOpts) dom.codeGoOpts.hidden = !isGo;
        if (dom.codeCheckersOpts) dom.codeCheckersOpts.hidden = !isChk;
        if (dom.codeCaroOpts) dom.codeCaroOpts.hidden = !isCr;

        if (dom.codeFixedRuleHint) {
          if (gt === 'commander') {
            dom.codeFixedRuleHint.textContent = 'Luật áp dụng: Cờ Tư Lệnh chuẩn cotulenh.vn (11×12, quân Đỏ đi trước).';
            dom.codeFixedRuleHint.hidden = false;
          } else if (gt === 'chess') {
            dom.codeFixedRuleHint.textContent = 'Luật áp dụng: Cờ Vua quốc tế chuẩn FIDE (8×8, quân Trắng đi trước).';
            dom.codeFixedRuleHint.hidden = false;
          } else if (gt === 'xiangqi') {
            dom.codeFixedRuleHint.textContent = 'Luật áp dụng: Cờ Tướng chuẩn thế giới (9×10, quân Đỏ đi trước).';
            dom.codeFixedRuleHint.hidden = false;
          } else {
            dom.codeFixedRuleHint.hidden = true;
          }
        }

        const goSize = dom.codeGoSize ? Number(dom.codeGoSize.value) : 19;
        const restrict20 = isGo && goSize === 19;
        if (dom.codeOptTimer20) {
          dom.codeOptTimer20.disabled = restrict20;
          dom.codeOptTimer20.hidden = restrict20;
        }
        if (restrict20 && dom.createRoomTimer && dom.createRoomTimer.value === '20') {
          dom.createRoomTimer.value = '0';
        }

        const opts = dom.createRoomHostColor.options;
        if (!opts || opts.length < 2) return;
        if (gt === 'commander') {
          opts[0].textContent = 'Quân Đỏ (Đi trước)';
          opts[1].textContent = 'Quân Xanh (Đi sau)';
        } else if (gt === 'xiangqi') {
          opts[0].textContent = 'Quân Đỏ (Đi trước)';
          opts[1].textContent = 'Quân Đen (Đi sau)';
        } else if (gt === 'chess') {
          opts[0].textContent = 'Quân Đen (Đi sau)';
          opts[1].textContent = 'Quân Trắng (Đi trước)';
        } else if (gt === 'caro') {
          opts[0].textContent = 'Quân X (Đi trước)';
          opts[1].textContent = 'Quân O (Đi sau)';
        } else {
          opts[0].textContent = 'Quân Đen';
          opts[1].textContent = 'Quân Trắng';
        }
      };

      dom.createRoomGameType.addEventListener('change', updateCreateRoomRuleVisibility);
      if (dom.codeGoSize) dom.codeGoSize.addEventListener('change', updateCreateRoomRuleVisibility);
      if (dom.codeGoRuleset) dom.codeGoRuleset.addEventListener('change', updateCreateRoomKomi);
      if (dom.codeGoHandicap) dom.codeGoHandicap.addEventListener('change', updateCreateRoomKomi);
      updateCreateRoomRuleVisibility();
    }

    if (dom.joinRoomCodeForm) {
      dom.joinRoomCodeForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        setOnlineFeedback('');
        const code = MixFirebase.normalizeRoomCode(dom.inputJoinRoomCode.value);
        dom.inputJoinRoomCode.value = code;
        if (!MixFirebase.isValidRoomCode(code)) {
          setOnlineFeedback('Mã phòng phải gồm đúng 10 ký tự (chữ in hoa A–Z và số 0–9, không dấu cách hay ký tự đặc biệt).', 'error');
          dom.inputJoinRoomCode.focus();
          return;
        }
        dom.btnJoinRoomCode.disabled = true;
        dom.btnJoinRoomCode.textContent = 'Đang vào...';
        const res = await MixFirebase.joinRoomByCode(code);
        dom.btnJoinRoomCode.disabled = false;
        dom.btnJoinRoomCode.textContent = 'Vào phòng';
        if (!res.ok) {
          setOnlineFeedback(res.message, 'error');
          return;
        }
        dom.inputJoinRoomCode.value = '';
        enterOnlineRoom(res);
      });
    }

    if (dom.createRoomCodeForm) {
      const getVisibility = function () {
        const el = dom.createRoomCodeForm.querySelector('input[name="createRoomVisibility"]:checked');
        return el && el.value === 'public' ? 'public' : 'code';
      };

      const syncCreateVisibility = function () {
        const isPub = getVisibility() === 'public';
        if (dom.codeInputGroup) dom.codeInputGroup.hidden = isPub;
        if (dom.inputCreateRoomCode) dom.inputCreateRoomCode.disabled = isPub;
        if (dom.btnRandomRoomCode) dom.btnRandomRoomCode.disabled = isPub;
        if (dom.publicRoomNotice) dom.publicRoomNotice.hidden = !isPub;
        if (dom.btnCreateRoomCode) {
          dom.btnCreateRoomCode.textContent = isPub ? 'Tạo ván đấu công khai' : 'Tạo phòng đấu';
        }
      };

      const visRadios = dom.createRoomCodeForm.querySelectorAll('input[name="createRoomVisibility"]');
      for (let i = 0; i < visRadios.length; i++) {
        visRadios[i].addEventListener('change', syncCreateVisibility);
      }
      syncCreateVisibility();

      dom.createRoomCodeForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        setOnlineFeedback('');
        const isPub = getVisibility() === 'public';
        const gameType = dom.createRoomGameType ? dom.createRoomGameType.value : 'commander';
        const hostColor = dom.createRoomHostColor ? Number(dom.createRoomHostColor.value) : 1;
        const rawTimer = dom.createRoomTimer ? Number(dom.createRoomTimer.value) : 0;
        const allowUndo = dom.createRoomAllowUndo ? dom.createRoomAllowUndo.value === 'true' : false;

        const ruleset = (dom.codeGoRuleset && dom.codeGoRuleset.value === 'chinese') ? 'chinese' : 'japanese';
        const handicap = dom.codeGoHandicap ? (Number(dom.codeGoHandicap.value) || 0) : 0;
        const rawKomi = dom.codeGoKomi ? parseFloat(dom.codeGoKomi.value) : NaN;
        const komi = isFinite(rawKomi) ? rawKomi : (ruleset === 'chinese' ? 7.5 : 6.5);
        const checkersVariant = (dom.codeCheckersVariant && dom.codeCheckersVariant.value === 'english') ? 'english' : 'international';
        const checkersMandatoryCapture = dom.codeCheckersMandatory ? dom.codeCheckersMandatory.value !== 'false' : true;
        const caroVariant = (dom.codeCaroVariant && dom.codeCaroVariant.value === 'gomoku') ? 'gomoku' : 'vietnamese';
        const size = gameType === 'go'
          ? (dom.codeGoSize ? Number(dom.codeGoSize.value) || 19 : 19)
          : (gameType === 'caro'
            ? (dom.codeCaroSize ? Number(dom.codeCaroSize.value) || 19 : 19)
            : (gameType === 'checkers' ? (checkersVariant === 'english' ? 8 : 10) : 19));
        const timerMinutes = (gameType === 'go' && size === 19 && rawTimer === 20) ? 0 : rawTimer;
        const cfg = {
          gameType, hostColor, timerMinutes, allowUndo, size,
          ruleset, komi, handicap,
          checkersVariant, checkersMandatoryCapture,
          caroVariant
        };

        if (isPub) {
          dom.btnCreateRoomCode.disabled = true;
          dom.btnCreateRoomCode.textContent = 'Đang tạo...';
          const res = await MixFirebase.createPublicRoom(cfg);
          dom.btnCreateRoomCode.disabled = false;
          dom.btnCreateRoomCode.textContent = 'Tạo ván đấu công khai';
          if (!res.ok) {
            setOnlineFeedback(res.message, 'error');
            return;
          }
          enterOnlineRoom(res);
          return;
        }

        const code = MixFirebase.normalizeRoomCode(dom.inputCreateRoomCode.value);
        dom.inputCreateRoomCode.value = code;
        if (!MixFirebase.isValidRoomCode(code)) {
          setOnlineFeedback('Mã phòng phải gồm đúng 10 ký tự (chữ in hoa A–Z và số 0–9, không dấu cách hay ký tự đặc biệt).', 'error');
          dom.inputCreateRoomCode.focus();
          return;
        }

        dom.btnCreateRoomCode.disabled = true;
        dom.btnCreateRoomCode.textContent = 'Đang tạo...';
        const res = await MixFirebase.createRoomWithCode(code, cfg);
        dom.btnCreateRoomCode.disabled = false;
        dom.btnCreateRoomCode.textContent = 'Tạo phòng đấu';
        if (!res.ok) {
          setOnlineFeedback(res.message, 'error');
          return;
        }
        dom.inputCreateRoomCode.value = '';
        enterOnlineRoom(res);
      });
    }

    // Navbar: Bot Mode (for current active game)
    dom.btnBotMode.addEventListener('click', function () {
      syncNewGameModalFromCurrent(activeGameType, 'bot');
      openModal(dom.modalNewGame);
    });

    // Navbar: Detailed Rules
    dom.btnHelp.addEventListener('click', function () {
      if (isChess()) {
        selectRulesTab('chess');
      } else if (isCommander()) {
        selectRulesTab('commander');
      } else if (isCaro()) {
        selectRulesTab('caro');
      } else if (isXiangqi()) {
        selectRulesTab('xiangqi');
      } else if (isCheckers()) {
        selectRulesTab('checkers');
      } else {
        selectRulesTab(goGame && goGame.ruleset === 'chinese' ? 'chinese' : 'japanese');
      }
      openModal(dom.modalHelp);
    });

    dom.btnSound.addEventListener('click', function () {
      prefs.soundEnabled = !prefs.soundEnabled;
      syncPrefsUI();
      if (prefs.soundEnabled) GoSound.playStone(0, 0.55);
    });

    // Navbar Language Switcher (VI / EN / ZH / KO / JA)
    const LANG_BADGE_CODES = { vi: 'VI', en: 'EN', zh: '中文', ko: '한국', ja: '日本' };
    function syncLangPickerUI(lang) {
      if (!dom.langBtnCode || !dom.langMenu) return;
      dom.langBtnCode.textContent = LANG_BADGE_CODES[lang] || 'VI';
      const items = dom.langMenu.querySelectorAll('[data-lang]');
      for (let i = 0; i < items.length; i++) {
        const active = items[i].getAttribute('data-lang') === lang;
        items[i].classList.toggle('is-active', active);
        items[i].setAttribute('aria-selected', String(active));
      }
    }

    if (dom.btnLangToggle && dom.langMenu) {
      dom.btnLangToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        const willOpen = dom.langMenu.hidden;
        dom.langMenu.hidden = !willOpen;
        dom.btnLangToggle.setAttribute('aria-expanded', String(willOpen));
      });

      dom.langMenu.addEventListener('click', function (e) {
        const item = e.target.closest('[data-lang]');
        if (!item) return;
        const nextLang = item.getAttribute('data-lang');
        dom.langMenu.hidden = true;
        dom.btnLangToggle.setAttribute('aria-expanded', 'false');
        if (MixI18n) MixI18n.setLang(nextLang);
        syncLangPickerUI(nextLang);
      });

      document.addEventListener('click', function (e) {
        if (!dom.langMenu.hidden && dom.langDropdown && !dom.langDropdown.contains(e.target)) {
          dom.langMenu.hidden = true;
          dom.btnLangToggle.setAttribute('aria-expanded', 'false');
        }
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !dom.langMenu.hidden) {
          dom.langMenu.hidden = true;
          dom.btnLangToggle.setAttribute('aria-expanded', 'false');
        }
      });

      if (MixI18n) {
        syncLangPickerUI(MixI18n.getLang());
        MixI18n.onChange(syncLangPickerUI);
      }
    }

    dom.btnNewGameTop.addEventListener('click', function () {
      syncNewGameModalFromCurrent();
      openModal(dom.modalNewGame);
    });

    // Rules modal tab switching
    const rulesTabs = dom.modalHelp.querySelectorAll('[data-rules-tab]');
    for (let i = 0; i < rulesTabs.length; i++) {
      rulesTabs[i].addEventListener('click', function () {
        selectRulesTab(this.getAttribute('data-rules-tab'));
      });
    }

    // Action dock
    dom.btnUndo.addEventListener('click', handleUndo);
    dom.btnRedo.addEventListener('click', handleRedo);
    dom.btnPass.addEventListener('click', handlePass);
    dom.btnDraw.addEventListener('click', handleAgreeDraw);
    dom.btnResign.addEventListener('click', function () {
      const g = currentGame();
      if (!g || g.phase !== 'playing') return;
      dom.resignMessage.textContent = isBotMode()
        ? 'Bạn xác nhận đầu hàng ván đấu với Bot ' + botInfo().starsText + '?'
        : 'Quân ' + colorName(g.turn) + ' xác nhận đầu hàng ván này?';
      openModal(dom.modalResign);
    });
    dom.btnConfirmResign.addEventListener('click', handleConfirmResign);

    // Touch confirm bar (Go)
    dom.btnCancelMove.addEventListener('click', function () {
      goBoard.clearStaged();
    });
    dom.btnConfirmMove.addEventListener('click', function () {
      goBoard.confirmStagedMove();
    });

    // Board Zoom Controls (works on whichever board is active)
    dom.btnZoomIn.addEventListener('click', function () {
      const b = currentBoard();
      if (b) b.zoomIn();
    });
    dom.btnZoomOut.addEventListener('click', function () {
      const b = currentBoard();
      if (b) b.zoomOut();
    });
    dom.btnZoomReset.addEventListener('click', function () {
      const b = currentBoard();
      if (b) b.resetZoom();
    });
    dom.btnZoomResetChip.addEventListener('click', function () {
      const b = currentBoard();
      if (b) b.resetZoom();
    });

    // Scoring actions (Go)
    dom.btnResumeGame.addEventListener('click', handleResumeScoring);
    dom.btnFinalizeScore.addEventListener('click', handleFinalizeScore);
    dom.btnMobileResume.addEventListener('click', handleResumeScoring);
    dom.btnMobileFinalize.addEventListener('click', handleFinalizeScore);
    dom.btnMobileDetails.addEventListener('click', function () {
      dom.scoringPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    // Clock Pause Toggle
    dom.btnToggleClockPause.addEventListener('click', toggleClockPause);

    // Replay Controls
    dom.btnReplayFirst.addEventListener('click', function () { goToReplayIndex(0, false); });
    dom.btnReplayPrev.addEventListener('click', function () { goToReplayIndex(replay.index - 1, false); });
    dom.btnReplayNext.addEventListener('click', function () { goToReplayIndex(replay.index + 1, true); });
    dom.btnReplayLast.addEventListener('click', function () { goToReplayIndex(replay.frames.length - 1, false); });
    dom.btnReplayPlayPause.addEventListener('click', toggleReplayPlayPause);
    dom.replaySlider.addEventListener('input', function () {
      goToReplayIndex(Number(dom.replaySlider.value), false);
    });

    const speedPills = dom.replayPanel.querySelectorAll('[data-replay-speed]');
    for (let i = 0; i < speedPills.length; i++) {
      speedPills[i].addEventListener('click', function () {
        setReplaySpeed(Number(this.getAttribute('data-replay-speed')));
      });
    }

    dom.btnShowResultAgain.addEventListener('click', function () {
      stopReplayAuto();
      openResultModal();
    });

    dom.btnReplayNewGame.addEventListener('click', function () {
      stopReplayAuto();
      syncNewGameModalFromCurrent();
      openModal(dom.modalNewGame);
    });

    // Result modal
    dom.btnStartReplayFromResult.addEventListener('click', function () {
      closeModal(dom.modalResult);
      if (replay.active && replay.frames.length > 1) {
        replay.index = 0;
        applyReplayFrame(false);
        startReplayAuto();
      }
    });

    dom.btnResultNewGame.addEventListener('click', function () {
      closeModal(dom.modalResult);
      syncNewGameModalFromCurrent();
      openModal(dom.modalNewGame);
    });

    // Preferences toggles
    dom.toggleCoords.addEventListener('change', function () {
      prefs.showCoords = dom.toggleCoords.checked;
      syncPrefsUI();
    });

    dom.toggleMoveNumbers.addEventListener('change', function () {
      prefs.showMoveNumbers = dom.toggleMoveNumbers.checked;
      syncPrefsUI();
    });

    dom.toggleConfirmMove.addEventListener('change', function () {
      prefs.confirmMode = dom.toggleConfirmMove.checked;
      syncPrefsUI();
      if (prefs.confirmMode) {
        showToast('Chạm để ngắm, chạm lần nữa hoặc nhấn "Đặt quân".', 2400);
      }
    });

    // New Game form listeners
    const typeRadios = dom.newGameForm.querySelectorAll('input[name="gameType"]');
    for (let i = 0; i < typeRadios.length; i++) {
      typeRadios[i].addEventListener('change', updateModalSections);
    }

    const modeRadios = dom.newGameForm.querySelectorAll('input[name="gameMode"]');
    for (let i = 0; i < modeRadios.length; i++) {
      modeRadios[i].addEventListener('change', updateModalSections);
    }

    const starRadios = dom.newGameForm.querySelectorAll('input[name="botStars"]');
    for (let i = 0; i < starRadios.length; i++) {
      starRadios[i].addEventListener('change', updateBotLevelHint);
    }

    const sizeRadios = dom.newGameForm.querySelectorAll('input[name="boardSize"]');
    for (let i = 0; i < sizeRadios.length; i++) {
      sizeRadios[i].addEventListener('change', updateTimerOptionsForSelection);
    }

    const ruleRadios = dom.newGameForm.querySelectorAll('input[name="ruleset"]');
    for (let i = 0; i < ruleRadios.length; i++) {
      ruleRadios[i].addEventListener('change', updateSuggestedKomi);
    }
    dom.selectHandicap.addEventListener('change', updateSuggestedKomi);

    dom.btnKomiMinus.addEventListener('click', function () {
      const val = Math.max(0, (parseFloat(dom.inputKomi.value) || 0) - 0.5);
      dom.inputKomi.value = formatScoreNum(val);
    });

    dom.btnKomiPlus.addEventListener('click', function () {
      const val = Math.min(15.5, (parseFloat(dom.inputKomi.value) || 0) + 0.5);
      dom.inputKomi.value = formatScoreNum(val);
    });

    dom.newGameForm.addEventListener('submit', function (e) {
      e.preventDefault();
      const fd = new FormData(dom.newGameForm);
      const rawType = fd.get('gameType');
      const gameType = ['checkers', 'xiangqi', 'caro', 'commander', 'chess'].indexOf(rawType) !== -1
        ? rawType
        : 'go';
      const gameMode = fd.get('gameMode') === 'bot' ? 'bot' : 'pvp';
      const botStars = Number(fd.get('botStars')) || 2;
      const humanColor = Number(fd.get('humanColor')) === WHITE ? WHITE : BLACK;
      const size = Number(fd.get('boardSize')) || 19;
      const caroSize = Number(fd.get('caroSize')) || 19;
      const caroVariant = fd.get('caroVariant') === 'gomoku' ? 'gomoku' : 'vietnamese';
      const ruleset = fd.get('ruleset') === 'chinese' ? 'chinese' : 'japanese';
      const komi = parseFloat(fd.get('komi'));
      const handicap = Number(fd.get('handicap')) || 0;
      const checkersVariant = fd.get('checkersVariant') === 'english' ? 'english' : 'international';
      const checkersMandatoryCapture = fd.get('checkersMandatory') !== 'false';
      const timerMinutes = Number(fd.get('timerMinutes')) || 0;
      const allowUndo = fd.get('allowUndo') !== 'false';

      closeModal(dom.modalNewGame);
      startNewGame({
        gameType, gameMode, botStars, humanColor,
        size, caroSize, caroVariant, ruleset, komi, handicap, checkersVariant, checkersMandatoryCapture,
        timerMinutes, allowUndo
      });
    });

    // Modal close buttons & backdrop clicks
    const closeBtns = document.querySelectorAll('[data-close-modal]');
    for (let i = 0; i < closeBtns.length; i++) {
      closeBtns[i].addEventListener('click', function () {
        const targetId = this.getAttribute('data-close-modal');
        const modal = $(targetId);
        if (modal) closeModal(modal);
      });
    }

    const backdrops = [dom.modalNewGame, dom.modalHelp, dom.modalResult, dom.modalResign, dom.modalAuth, dom.modalOnline, dom.modalInviteSetup, dom.modalAdmin];
    for (let i = 0; i < backdrops.length; i++) {
      backdrops[i].addEventListener('click', function (e) {
        if (e.target === this) closeModal(this);
      });
    }

    // Keyboard shortcuts
    document.addEventListener('keydown', function (e) {
      if (window.MixDino && window.MixDino.isOpen()) return;
      if (window.MixAbout && window.MixAbout.isOpen()) return;
      if (e.key === 'Escape') {
        if (anyModalOpen()) closeAllModals();
        else if (activeGameType === 'go' && goBoard) goBoard.clearStaged();
        else if (isCheckers() && checkersBoard) { checkersBoard.clearSelection(); checkersBoard.render(); }
        else if (isXiangqi() && xiangqiBoard) { xiangqiBoard.clearSelection(); xiangqiBoard.render(); }
        else if (isCommander() && commanderBoard) { commanderBoard.clearSelection(); commanderBoard.render(); }
        else if (isChess() && chessBoard) { chessBoard.clearSelection(); chessBoard.render(); }
        return;
      }

      if (anyModalOpen()) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }

      const g = currentGame();
      if (replay.active && g && g.phase === 'finished') {
        if (e.key === 'ArrowLeft') { e.preventDefault(); goToReplayIndex(replay.index - 1, false); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); goToReplayIndex(replay.index + 1, true); return; }
        if (e.key === ' ') { e.preventDefault(); toggleReplayPlayPause(); return; }
        if (e.key === 'Home') { e.preventDefault(); goToReplayIndex(0, false); return; }
        if (e.key === 'End') { e.preventDefault(); goToReplayIndex(replay.frames.length - 1, false); return; }
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const b = currentBoard();
        if (e.key === '+' || e.key === '=') { e.preventDefault(); if (b) b.zoomIn(); }
        else if (e.key === '-') { e.preventDefault(); if (b) b.zoomOut(); }
        else if (e.key === '0') { e.preventDefault(); if (b) b.resetZoom(); }
      }
    });

    // Responsive resizing
    let resizeRaf = null;
    const scheduleResize = function () {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(function () {
        resizeRaf = null;
        const b = currentBoard();
        if (b) b.resize();
      });
    };

    window.addEventListener('resize', scheduleResize);
    window.addEventListener('orientationchange', function () {
      setTimeout(scheduleResize, 120);
    });

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(scheduleResize);
      ro.observe(dom.gobanFrame.parentElement);
    }
  }

  function init() {
    try {
      localStorage.removeItem('co_vay_local_match_v1');
      localStorage.removeItem('co_vay_local_prefs_v1');
    } catch (_) {}

    const canInteract = function () {
      const g = currentGame();
      if (!g || g.phase !== 'playing' || replay.active) return false;
      if (isOnlineMode()) return isMyOnlineTurn();
      return !isBotTurn() && !isClockPaused();
    };

    goBoard = new GoBoard(dom.gobanCanvas, dom.gobanFrame, {
      canPlay: canInteract,
      onPlayMove: handleGoPlayMove,
      onScoringClick: handleScoringClick,
      onInvalidMove: function (check) {
        GoSound.playInvalid();
        showToast(check.message, 2500);
      },
      onStageChange: function (staged) {
        if (!isCheckers() && staged && goGame && goGame.phase === 'playing' && !isBotTurn()) {
          dom.confirmCoord.textContent =
            colorName(goGame.turn) + ' · ' + formatCoord(goGame.size, staged.r, staged.c);
          dom.confirmBar.hidden = false;
        } else {
          dom.confirmBar.hidden = true;
        }
        goBoard.resize();
      },
      onZoomChange: function (zoom) {
        if (!isCheckers()) syncZoomUI(zoom);
      }
    });

    checkersBoard = new CheckersBoard(dom.checkersCanvas, dom.gobanFrame, {
      canPlay: canInteract,
      onPlayMove: handleCheckersPlayMove,
      onMidJump: function () {
        GoSound.playStone(0, 0.75);
      },
      onHint: function (msg) {
        GoSound.playInvalid();
        showToast(msg, 2600);
      },
      onZoomChange: function (zoom) {
        if (isCheckers()) syncZoomUI(zoom);
      }
    });

    xiangqiBoard = new XiangqiBoard(dom.xiangqiCanvas, dom.gobanFrame, {
      canPlay: canInteract,
      onPlayMove: handleXiangqiPlayMove,
      onHint: function (msg) {
        GoSound.playInvalid();
        showToast(msg, 2400);
      },
      onZoomChange: function (zoom) {
        if (isXiangqi()) syncZoomUI(zoom);
      }
    });

    caroBoard = new CaroBoard(dom.caroCanvas, dom.gobanFrame, {
      canPlay: canInteract,
      onPlayMove: handleCaroPlayMove,
      onZoomChange: function (zoom) {
        if (isCaro()) syncZoomUI(zoom);
      }
    });

    commanderBoard = new CommanderBoard(dom.commanderCanvas, dom.gobanFrame, {
      canPlay: canInteract,
      onPlayMove: handleCommanderPlayMove,
      onHint: function (msg) {
        GoSound.playInvalid();
        showToast(msg, 2400);
      },
      onZoomChange: function (zoom) {
        if (isCommander()) syncZoomUI(zoom);
      }
    });

    chessBoard = new ChessBoard(dom.chessCanvas, dom.gobanFrame, {
      canPlay: canInteract,
      onPlayMove: handleChessPlayMove,
      onHint: function (msg) {
        GoSound.playInvalid();
        showToast(msg, 2400);
      },
      onZoomChange: function (zoom) {
        if (isChess()) syncZoomUI(zoom);
      }
    });

    if (MixI18n) {
      MixI18n.init();
    }

    syncPrefsUI();
    bindUIEvents();

    if (MixFirebase) {
      MixFirebase.init();
      MixFirebase.onAuthChange(syncAuthUI);
    }

    goGame = new GoGame({ size: 19, ruleset: 'japanese', komi: 6.5, handicap: 0, allowUndo: true });
    checkersGame = new CheckersGame({ variant: 'international', allowUndo: true });
    xiangqiGame = new XiangqiGame({ allowUndo: true });
    caroGame = new CaroGame({ size: 19, variant: 'vietnamese', allowUndo: true });
    commanderGame = new CommanderGame({ allowUndo: true });
    chessGame = new ChessGame({ allowUndo: true });

    goBoard.setGame(goGame);
    checkersBoard.setGame(checkersGame);
    xiangqiBoard.setGame(xiangqiGame);
    caroBoard.setGame(caroGame);
    commanderBoard.setGame(commanderGame);
    chessBoard.setGame(chessGame);
    syncZoomUI(1);
    configureClock(0);
    syncAllUI();
    syncNewGameModalFromCurrent('go', 'pvp');
    openModal(dom.modalNewGame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
