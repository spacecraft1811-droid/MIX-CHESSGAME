/**
 * MixI18n — Complete 5-language automatic translation engine for Mix-chess.
 * Supports: Vietnamese (vi), English (en), Simplified Chinese (zh), Korean (ko), Japanese (ja).
 * Automatically translates both static HTML (including all 5 Detailed Rules tabs) and dynamic JS updates
 * via WeakMap canonical source tracking + MutationObserver.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'mix_chess_lang_v1';
  const LANG_INDEX = { en: 0, zh: 1, ko: 2, ja: 3 };
  const SUPPORTED = ['vi', 'en', 'zh', 'ko', 'ja'];

  // =========================================================================
  // 1. Exact Phrase Dictionary: vi -> [en, zh, ko, ja]
  // =========================================================================
  const EXACT = {
    // Document title & brand
    'Mix-chess — Cờ Vây, Cờ Đam & Cờ Tướng': [
      'Mix-chess — Go, Checkers & Xiangqi',
      'Mix-chess — 围棋、国际跳棋与中国象棋',
      'Mix-chess — 바둑, 체커 & 샹치',
      'Mix-chess — 囲碁・チェッカー・シャンチー'
    ],
    'Chơi cờ': ['Board Games', '棋类', '보드게임', 'ボードゲーム'],

    // Navbar & buttons
    'Cờ Vây': ['Go', '围棋', '바둑', '囲碁'],
    'Vây': ['Go', '围棋', '바둑', '囲碁'],
    'Cờ Đam': ['Checkers', '跳棋', '체커', 'チェッカー'],
    'Đam': ['Draughts', '跳棋', '체커', 'チェッカー'],
    'Cờ Tướng': ['Xiangqi', '象棋', '샹치', 'シャンチー'],
    'Tướng': ['Xiangqi', '象棋', '샹치', 'シャンチー'],
    'Cờ Caro': ['Gomoku', '五子棋', '오목', '五目並べ'],
    'Caro': ['Caro', '五子棋', '오목', '五目'],
    'Cờ Tư Lệnh': ['Commander', '司令棋', '사령관 체스', 'コマンダー'],
    'Tư Lệnh': ['Commander', '司令棋', '사령관', '司令官'],
    'Cờ Vua': ['Chess', '国际象棋', '체스', 'チェス'],
    'Vua': ['Chess', '国际象棋', '체스', 'チェス'],
    'Chơi Online': ['Play Online', '在线对战', '온라인 대전', 'オンライン'],
    'Online': ['Online', '在线', '온라인', '対戦'],
    'Đánh với Bot': ['Play vs Bot', '人机对战', '봇과 대국', 'Botと対戦'],
    'Bot': ['Bot', '人机', '봇', 'Bot'],
    'Luật chơi chi tiết': ['Detailed Rules', '详细规则', '상세 규칙', '詳しいルール'],
    'Luật': ['Rules', '规则', '규칙', 'ルール'],
    'Đăng nhập': ['Sign In', '登录', '로그인', 'ログイン'],
    'Đăng ký': ['Sign Up', '注册', '회원가입', '新規登録'],
    'Đăng ký ngay': ['Sign up now', '立即注册', '지금 가입하기', '今すぐ登録'],
    'Đăng nhập ngay': ['Sign in now', '立即登录', '지금 로그인', '今すぐログイン'],
    'Đăng nhập / Đăng ký': ['Sign In / Sign Up', '登录 / 注册', '로그인 / 회원가입', 'ログイン / 新規登録'],
    'Đăng ký tài khoản': ['Create Account', '注册账号', '계정 만들기', 'アカウント作成'],
    'Đăng xuất': ['Sign Out', '退出登录', '로그아웃', 'ログアウト'],
    'Ván mới': ['New Game', '新对局', '새 대국', '新規対局'],
    'Tài khoản': ['Account', '账号', '계정', 'アカウント'],
    'Ngôn ngữ': ['Language', '语言', '언어', '言語'],
    'Đóng': ['Close', '关闭', '닫기', '閉じる'],
    'Hủy': ['Cancel', '取消', '취소', 'キャンセル'],
    'Bắt đầu ván cờ': ['Start Game', '开始对局', '대국 시작', '対局開始'],
    'Đã hiểu': ['Got it', '知道了', '확인', '了解'],
    'Ván cờ mới': ['New Game', '开始新局', '새 대국', '新しい対局'],
    'Chơi tiếp': ['Resume', '继续对局', '계속 두기', '対局再開'],
    'Chi tiết': ['Details', '详情', '상세', '詳細'],
    'Xác nhận': ['Confirm', '确认', '확인', '確定'],
    'Xác nhận kết quả': ['Finalize Result', '确认结果', '결과 확정', '結果を確定'],
    'Bật / tắt âm thanh': ['Toggle sound', '开关音效', '소리 켜기/끄기', '音声のオン/オフ'],
    'Tài khoản đăng nhập': ['User account', '用户账号', '사용자 계정', 'アカウント'],
    'Chức năng chính': ['Main navigation', '主导航', '주요 메뉴', 'メインメニュー'],

    // Board action dock
    'Đi lại': ['Undo', '悔棋', '무르기', '待った'],
    'Tiến tới': ['Redo', '重做', '다시 실행', 'やり直す'],
    'Bỏ lượt': ['Pass', '停一手', '패스', 'パス'],
    'Hòa cờ': ['Draw', '求和', '무승부', '引き分け'],
    'Đầu hàng': ['Resign', '认输', '기권', '投了'],
    'Quay lại': ['Back', '返回', '돌아가기', '戻る'],
    'Tạm dừng': ['Pause', '暂停', '일시정지', '一時停止'],
    'Tiếp tục': ['Resume', '继续', '계속', '再開'],
    'Phát': ['Play', '播放', '재생', '再生'],
    'Về 100%': ['Reset 100%', '重置 100%', '100%로', '100%に戻す'],
    'Đặt quân': ['Place Stone', '落子', '착수', '着手'],
    'Thu nhỏ bàn cờ': ['Zoom out', '缩小棋盘', '축소', '縮小'],
    'Phóng to bàn cờ': ['Zoom in', '放大棋盘', '확대', '拡大'],
    'Tua lại 1 bước': ['Previous move', '上一步', '이전 수', '1手戻る'],
    'Tiếp theo 1 bước': ['Next move', '下一步', '다음 수', '1手進む'],
    'Phát / Tạm dừng xem lại': ['Play / Pause replay', '播放 / 暂停复盘', '재생 / 일시정지', '再生 / 一時停止'],

    // Online status bar & clock pause bar
    'Rời phòng': ['Leave Room', '离开房间', '방 나가기', '退室'],
    'Đang kết nối phòng đấu...': ['Connecting to match room...', '正在连接对局房间...', '대국방 연결 중...', '対局室に接続中...'],
    'Đã tạm dừng đồng hồ': ['Clock paused', '计时已暂停', '시계 일시정지됨', '時計を一時停止中'],
    'Đồng hồ đang chạy': ['Clock running', '计时进行中', '시계 작동 중', '時計稼働中'],
    'Đồng hồ chờ nước đi đầu tiên': ['Clock waits for first move', '等待第一步后开始计时', '첫 수 대기 중', '初手待ち'],
    'Phóng to để đặt quân chuẩn xác': ['Zoom in for precise placement', '放大棋盘以便精准落子', '확대하여 정확히 착수하세요', '拡大して正確に打てます'],
    'Phóng to để đi quân chuẩn xác': ['Zoom in for precise moves', '放大棋盘以便精准走子', '확대하여 정확히 이동하세요', '拡大して正確に動かせます'],
    'Kéo để di chuyển vùng bàn cờ': ['Drag to pan the board', '拖动以移动棋盘视野', '드래그하여 판을 이동하세요', 'ドラッグして盤面を移動'],
    'Chạm vào điểm đã ngắm để đặt quân': ['Tap the crosshair to place stone', '点击瞄准点落子', '조준점을 눌러 착수하세요', '照準をタップして着手'],

    // Player cards & turn info
    'Quân Đen': ['Black', '黑棋', '흑돌', '黒'],
    'Quân Trắng': ['White', '白棋', '백돌', '白'],
    'Quân Đỏ': ['Red', '红方', '홍(적)', '紅'],
    'Quân X': ['X (Red)', 'X 方', 'X', 'X'],
    'Quân O': ['O (Blue)', 'O 方', 'O', 'O'],
    'Quân X (Đi trước)': ['X (Moves first)', 'X 方（先手）', 'X (선수)', 'X（先手）'],
    'Quân O (Đi sau)': ['O (Moves second)', 'O 方（后手）', 'O (후수)', 'O（後手）'],
    'Quân Xanh': ['Blue', '蓝方', '청(파랑)', '青'],
    'Quân Xanh (Đi sau)': ['Blue (Second)', '蓝方（后手）', '청 (후수)', '青（後手）'],
    'Quân đã diệt': ['Units destroyed', '已歼敌军', '격파 수', '撃破数'],
    'đã diệt': ['destroyed', '已歼', '격파', '撃破'],
    'Chuẩn VN': ['VN Standard', '越南标准', '베트남 표준', 'ベトナム標準'],
    'Thiết lập ván Cờ Tư Lệnh': ['Commander Chess Setup', '越南司令棋设置', '사령관 체스 설정', 'コマンダーチェス設定'],
    'Cờ Tư Lệnh — Đánh với Bot': ['Commander Chess — Play vs Bot', '司令棋 — 人机对战', '사령관 체스 — 봇 대전', 'コマンダー — Botと対戦'],
    'Luật Cờ Tư Lệnh chuẩn 11×12 (19 quân) · Chọn Bot 1★–3★': ['Standard 11×12 Commander Chess (19 units) · Bot 1★–3★', '标准 11×12 司令棋（19子）· 1★–3★ 人机', '표준 11×12 사령관 체스 (19기물) · 봇 1★–3★', '標準11×12コマンダー（19駒）・Bot 1★–3★'],
    'Chơi Cờ Tư Lệnh chuẩn 11×12 trên cùng màn hình': ['Play standard 11×12 Commander Chess locally', '同屏体验标准 11×12 越南司令棋', '같은 화면에서 표준 11×12 사령관 체스 대국', '同一画面で標準11×12コマンダーチェスを対局'],
    'Cờ Tư Lệnh hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.': ['Commander Chess supports all timers: Unlimited, 20 min, 1–4 hours.', '司令棋支持全部时长：不限时、20分钟、1–4小时。', '사령관 체스는 무제한, 20분, 1~4시간을 모두 지원합니다.', 'コマンダーチェスは全時間設定（無制限・20分・1〜4時間）対応。'],
    'Nước thứ 1 · Quân Đỏ xuất quân trước': ['Move 1 · Red deploys first', '第 1 步 · 红方先行出击', '1수 · 홍 선공', '1手目・紅の先手'],
    'Chiếu Tư lệnh!': ['Commander in Check!', '将军（威胁司令）！', '사령관 장군!', '司令官に王手！'],
    'Chiếu Tư lệnh! Hãy chọn nước giải chiếu.': ['Commander in Check! Defend your Commander.', '司令被将军！请立即应将。', '사령관이 위협받고 있습니다! 방어하세요.', '司令官が王手されています！防いでください。'],
    'Phong Quân Anh Hùng ★!': ['Promoted to Heroic Unit ★!', '晋升英雄单位 ★！', '영웅 기물로 승격 ★!', '英雄駒に昇格 ★！'],
    'Tiêu diệt Tư lệnh!': ['Commander Captured!', '歼灭对方司令！', '적 사령관 격파!', '敵司令官を撃破！'],
    'Sở chỉ huy là công sự cố định, không thể di chuyển.': ['Headquarters is a fixed fortification and cannot move.', '指挥部为固定工事，无法移动。', '지휘본부는 고정 진지로 이동할 수 없습니다.', '司令部は固定陣地のため移動できません。'],
    'Quân này hiện không có nước đi hợp lệ.': ['This unit currently has no legal moves.', '该棋子当前无合法着法。', '이 기물은 현재 이동할 수 있는 수가 없습니다.', 'この駒には現在合法手がありません。'],
    'Nước đi không hợp lệ theo luật Cờ Tư Lệnh chuẩn.': ['Illegal move under standard Commander Chess rules.', '不符合标准司令棋规则。', '표준 사령관 체스 규칙에 어긋납니다.', '標準コマンダーチェス規則違反です。'],
    'FIDE Chuẩn': ['FIDE Standard', 'FIDE 标准', 'FIDE 표준', 'FIDE標準'],
    'Thiết lập ván Cờ Vua': ['Chess Setup', '国际象棋对局设置', '체스 대국 설정', 'チェス対局設定'],
    'Cờ Vua — Đánh với Bot': ['Chess — Play vs Bot', '国际象棋 — 人机对战', '체스 — 봇과 대국', 'チェス — Botと対戦'],
    'Luật Cờ Vua quốc tế chuẩn FIDE 8×8 · Chọn Bot 1★–3★': ['Standard FIDE 8×8 Chess · Choose Bot 1★–3★', '标准 FIDE 8×8 国际象棋 · 选择 1★–3★ 人机', '표준 FIDE 8×8 체스 · 봇 1★–3★ 선택', '標準FIDE 8×8チェス・Bot 1★–3★選択'],
    'Chơi Cờ Vua chuẩn FIDE 8×8 trên cùng màn hình': ['Play standard FIDE 8×8 Chess on one screen', '同屏体验标准 FIDE 8×8 国际象棋', '같은 화면에서 표준 FIDE 8×8 체스 대국', '同一画面で標準FIDE 8×8チェスを対局'],
    'Cờ Vua hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.': ['Chess supports all timers: Unlimited, 20 min, 1–4 hours.', '国际象棋支持全部时长：不限时、20分钟、1–4小时。', '체스는 무제한, 20분, 1~4시간을 모두 지원합니다.', 'チェスは全時間設定（無制限・20分・1〜4時間）対応。'],
    'Nước thứ 1 · Quân Trắng đi trước': ['Move 1 · White moves first', '第 1 步 · 白方先行', '1수 · 백 선공', '1手目・白の先手'],
    'Chiếu Vua!': ['Check!', '将军！', '체크!', 'チェック！'],
    'Chiếu Vua! Hãy chọn nước giải chiếu.': ['Check! Defend your King.', '王被将军！请选择应将着法。', '체크! 킹을 방어하세요.', 'チェックされています！王手を防いでください。'],
    'Nhập thành ngắn (O-O)': ['Kingside Castling (O-O)', '王翼短易位 (O-O)', '킹사이드 캐슬링 (O-O)', 'キングサイド・キャスリング (O-O)'],
    'Nhập thành dài (O-O-O)': ['Queenside Castling (O-O-O)', '后翼长易位 (O-O-O)', '퀸사이드 캐슬링 (O-O-O)', 'クイーンサイド・キャスリング (O-O-O)'],
    'Quân Đen (Đi sau)': ['Black (Moves 2nd)', '黑方（后手）', '흑 (후공)', '黒（後手）'],
    'Quân Trắng (Đi trước)': ['White (Moves 1st)', '白方（先手）', '백 (선공)', '白（先手）'],
    'Hòa Pat (hết nước đi)': ['Stalemate Draw', '逼和（无子可动）', '스테일메이트 무승부', 'ステイルメイト引き分け'],
    'Hòa theo luật 50 nước': ['50-Move Rule Draw', '50回合规则和棋', '50수 규칙 무승부', '50手ルール引き分け'],
    'Hòa cờ — Hết nước đi hợp lệ nhưng Vua không bị chiếu (Stalemate / Pat)': ['Draw — Stalemate (no legal moves while not in check)', '和棋 — 逼和（无合法着法且未被将军）', '무승부 — 스테일메이트 (체크가 아닌 상태에서 합법수 없음)', '引き分け — ステイルメイト（王手でない状態で合法手なし）'],
    'Hòa cờ theo luật 50 nước không ăn quân và không đi Tốt': ['Draw by the 50-move rule (no capture and no pawn move)', '和棋 — 连续50回合无吃子且无兵移动', '50수 규칙 무승부 (기물 포획 및 폰 이동 없음)', '50手ルールによる引き分け（駒取り・ポーン移動なし）'],
    'Nước đi không hợp lệ theo luật Cờ Vua.': ['Illegal move under standard Chess rules.', '不符合国际象棋规则。', '체스 규칙에 어긋나는 수입니다.', 'チェスのルールに反する手です。'],
    'Số nước đã đi': ['Moves played', '已落子数', '둔 수', '着手数'],
    'nước': ['moves', '手', '수', '手'],
    'Bàn lớn': ['Large', '大盘', '대형', '大盤'],
    'Kích thước bàn Cờ Caro': ['Gomoku Board Size', '五子棋棋盘尺寸', '오목 판 크기', '五目並べ盤サイズ'],
    'Luật Cờ Caro': ['Gomoku Ruleset', '五子棋规则', '오목 규칙', '五目並べルール'],
    'Caro Việt Nam': ['Vietnamese Caro', '越南五子棋', '베트남 오목', 'ベトナム五目'],
    'Gomoku Quốc tế': ['International Gomoku', '国际五子棋', '국제 오목', '国際五目並べ'],
    'Chặn 2 đầu': ['Open-ends (2-end block)', '双头堵不算赢', '양쪽 막힘 무효', '両端止め無効'],
    '5 quân không bị chặn 2 đầu': ['5 in a row not blocked at both ends', '五连且未被对方两头堵死', '양끝이 막히지 않은 5목', '両端を塞がれない5連'],
    '5 quân tự do': ['Free 5-in-a-row', '自由五连', '자유 5목', '自由5連'],
    'Đủ 5 quân liên tiếp là thắng': ['First to 5 in a row wins', '任意五子连珠即胜', '5개 연속이면 즉시 승리', '5つ並べば即勝利'],
    'Thiết lập ván Cờ Caro': ['Gomoku Game Setup', '五子棋对局设置', '오목 대국 설정', '五目並べ対局設定'],
    'Cờ Caro — Đánh với Bot': ['Gomoku — Play vs Bot', '五子棋 — 人机对战', '오목 — 봇과 대국', '五目並べ — Botと対戦'],
    'Bàn 9×9, 13×13, 19×19, 21×21 · Chọn Bot 1★–3★': ['9×9, 13×13, 19×19, 21×21 · Bot 1★–3★', '9×9、13×13、19×19、21×21 · 1★–3★ 人机', '9×9, 13×13, 19×19, 21×21 · 봇 1★–3★', '9×9・13×13・19×19・21×21・Bot 1★–3★'],
    'Chơi Cờ Caro 9×9, 13×13, 19×19, 21×21 trên cùng màn hình': ['Play 9×9, 13×13, 19×19, or 21×21 Gomoku locally', '同屏体验 9×9、13×13、19×19、21×21 五子棋', '같은 화면에서 9×9~21×21 오목 대국', '同一画面で9×9〜21×21の五目並べを対局'],
    'Cờ Caro hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.': ['Gomoku supports all timers: Unlimited, 20 min, 1–4 hours.', '五子棋支持全部时长：不限时、20分钟、1–4小时。', '오목은 무제한, 20분, 1~4시간을 모두 지원합니다.', '五目並べは全時間設定（無制限・20分・1〜4時間）対応。'],
    'Nước thứ 1 · Quân X đi trước': ['Move 1 · X moves first', '第 1 手 · X 方先行', '1수 · X 선공', '1手目・Xの先手'],
    'Đạt 5 quân liên tiếp!': ['5 in a row!', '达成五子连珠！', '5목 완성!', '5連達成！'],
    'Hòa — bàn cờ đã kín hết ô trống': ['Draw — board is full', '和棋 — 棋盘已下满', '무승부 — 판이 가득 찼습니다', '引き分け（満盤）'],
    'Ô này đã có quân cờ.': ['This cell is already occupied.', '该格已有棋子。', '이미 돌이 놓인 칸입니다.', 'このマスには既に駒があります。'],
    'Đen': ['Black', '黑', '흑', '黒'],
    'Trắng': ['White', '白', '백', '白'],
    'Đỏ': ['Red', '红', '홍', '紅'],
    'Nước': ['Move', '手数', '수', '手'],
    'NƯỚC': ['MOVE', '手数', '수', '手'],
    'Bạn': ['You', '您', '나', 'あなた'],
    'Tiên': ['First', '先手', '선수', '先手'],
    'Hậu': ['Second', '后手', '후수', '後手'],
    'Đi trước': ['Moves first', '先手', '선수', '先手'],
    'Đi sau': ['Moves second', '后手', '후수', '後手'],
    'Tiên · Đi trước': ['First · Moves first', '先手 · 先行', '선수 · 먼저 둠', '先手・先行'],
    'Hậu · Đi sau': ['Second · Moves second', '后手 · 后行', '후수 · 나중 둠', '後手・後行'],
    'Quân Đỏ (Đi trước)': ['Red (First)', '红方（先手）', '홍 (선수)', '紅（先手）'],
    'Quân Đen (Đi sau)': ['Black (Second)', '黑方（后手）', '흑 (후수)', '黒（後手）'],
    'Quân Đen đi trước': ['Black moves first', '黑方先手', '흑 선수', '黒先手'],
    'Quân Trắng đi trước': ['White moves first', '白方先手', '백 선수', '白先手'],
    'Quân Đỏ (Tiên) đi trước': ['Red moves first', '红方先手', '홍 선수', '紅先手'],
    'Lượt quân Đen': ["Black's Turn", '轮到黑方', '흑 차례', '黒の手番'],
    'Lượt quân Trắng': ["White's Turn", '轮到白方', '백 차례', '白の手番'],
    'Lượt quân Đỏ': ["Red's Turn", '轮到红方', '홍 차례', '紅の手番'],
    'Nước thứ 1 · Sẵn sàng khai cuộc': ['Move 1 · Ready to begin', '第 1 手 · 准备开局', '1수 · 대국 준비 완료', '1手目・対局開始'],
    'Nước thứ 1 · Chọn quân để di chuyển': ['Move 1 · Select a piece to move', '第 1 步 · 选择棋子移动', '1수 · 이동할 기물을 선택하세요', '1手目・動かす駒を選択'],
    'Nước thứ 1 · Đỏ (Tiên) khai cuộc': ['Move 1 · Red opens the game', '第 1 步 · 红方先行开局', '1수 · 홍 선수 개국', '1手目・紅の先手'],
    'Tù binh bắt được': ['Captures', '提子', '따낸 돌', 'アゲハマ'],
    'Tù binh': ['Captures', '提子', '따낸 돌', 'アゲハマ'],
    'tù binh': ['captures', '提子', '사석', 'アゲハマ'],
    'Quân đã ăn': ['Captured', '已吃子', '잡은 기물', '取った駒'],
    'đã ăn': ['captured', '已吃', '잡음', '獲得'],
    'Còn lại': ['Remaining', '剩余', '남은 수', '残り'],
    'Quân sống': ['Alive stones', '活子', '살아있는 돌', '生き石'],
    'Komi': ['Komi', '贴目', '덤', 'コミ'],
    'Ván đấu hòa': ['Game Drawn', '和棋', '무승부', '引き分け'],
    'Chiếu bí!': ['Checkmate!', '绝杀！', '장군(외통수)!', '詰み！'],
    'Chiếu tướng!': ['Check!', '将军！', '장군!', '王手！'],
    'Đối phương khốn bí (hết nước đi)': ['Opponent stalemated (no legal moves)', '对方困毙（无子可走）', '상대 무수(외통패)', '相手の手詰まり（勝ち）'],
    'Hòa do không đủ lực chiếu bí': ['Draw — insufficient attacking material', '和棋 — 双方均无进攻子力', '무승부 — 공격 기물 부족', '引き分け（攻撃駒不足）'],
    'Hòa theo luật 60 nước không ăn quân': ['Draw — 60 moves without capture', '和棋 — 60回合无吃子', '무승부 — 60수 무포획', '引き分け（60手無捕獲）'],
    'Đối phương hết nước đi': ['Opponent has no legal moves', '对方无子可走', '상대 이동 불가', '相手に合法手なし'],
    'Hòa do lặp thế cờ 3 lần': ['Draw by 3-fold repetition', '三次重复局面和棋', '3회 동형반복 무승부', '千日手（3回同形反復）'],
    'Hòa do 25 lượt đi Vua': ['Draw — 25 king-only moves', '25回合王步无吃子和棋', '25수 킹 이동 무승부', '25手キング移動引き分け'],
    'Hai bên thỏa thuận hòa': ['Draw by mutual agreement', '双方协议和棋', '합의 무승부', '合意引き分け'],
    'Bằng điểm': ['Equal score', '平分', '동점', '同点'],

    // Scoring panel
    'Chế độ tính điểm': ['Scoring Mode', '点目模式', '계가 모드', '整地モード'],
    'Chạm vào nhóm quân chết để đánh dấu, sau đó xác nhận kết quả.': [
      'Tap dead stone groups to mark them, then finalize the result.',
      '点击死子棋串进行标记，然后确认最终结果。',
      '사석 그룹을 눌러 표시한 뒤 결과를 확정하세요.',
      '死に石をタップしてマークし、結果を確定してください。'
    ],
    'Đang tính điểm': ['Scoring Phase', '正在点目', '계가 중', '整地中'],
    'Nhấn vào các nhóm quân chết trên bàn cờ để đánh dấu (nhấn lại để hủy).': [
      'Click dead stone groups on the board to toggle them.',
      '点击棋盘上的死子棋串进行标记（再次点击可取消）。',
      '판 위의 사석 그룹을 클릭하여 표시/해제하세요.',
      '盤上の死に石をクリックしてマーク（再クリックで解除）。'
    ],
    'Quân chết cuối ván': ['Dead stones', '终局死子', '종국 사석', '死に石'],
    'Đất bao vây': ['Territory', '围空', '집', '地'],
    'Tù binh bắt trong trận': ['Captured in game', '局中提子', '대국 중 사석', 'アゲハマ'],
    'Quân trắng chết': ['White dead stones', '白方死子', '백 사석', '白の死に石'],
    'Quân đen chết': ['Black dead stones', '黑方死子', '흑 사석', '黒の死に石'],
    'Tổng': ['Total', '总计', '합계', '合計'],
    'Trắng tạm dẫn 6.5 điểm': ['White leads by 6.5 pts', '白方暂领先 6.5 目', '백 6.5집 우세', '白が6.5目リード'],

    // Replay panel
    'Xem lại trận đấu': ['Match Replay', '复盘回放', '대국 복기', '棋譜再生'],
    'Xem lại trận': ['Replay Match', '复盘回放', '복기하기', '棋譜を見る'],
    'Tốc độ xem:': ['Speed:', '播放速度：', '재생 속도:', '再生速度:'],
    '1 giây': ['1 sec', '1秒', '1초', '1秒'],
    '3 giây': ['3 sec', '3秒', '3초', '3秒'],
    '5 giây': ['5 sec', '5秒', '5초', '5秒'],
    'Thế cờ ban đầu': ['Starting position', '初始局面', '초기 배치', '初期配置'],
    'Bảng kết quả': ['Result Summary', '对局结果', '결과 보기', '結果を見る'],
    'Đang xem lại phòng đấu đã lưu tạm.': [
      'Replaying saved online match.',
      '正在复盘已暂存的在线对局。',
      '임시 저장된 온라인 대국을 복기 중입니다.',
      '保存されたオンライン対局を再生中です。'
    ],

    // Preferences & footer meta
    'Tọa độ bàn cờ': ['Board Coordinates', '棋盘坐标', '좌표 표시', '盤面座標'],
    'Số thứ tự nước đi': ['Move Numbers', '显示手数', '수순 표시', '手数表示'],
    'Xác nhận trước khi đặt': ['Confirm Before Placing', '落子前确认', '착수 전 확인', '着手前確認'],
    'Kích thước': ['Board', '棋盘', '크기', '盤サイズ'],
    'Luật chơi': ['Ruleset', '规则', '규칙', 'ルール'],
    'Nhật Bản': ['Japanese', '日本规则', '일본 규칙', '日本ルール'],
    'Trung Quốc': ['Chinese', '中国规则', '중국 규칙', '中国ルール'],
    'WXF Chuẩn': ['Standard WXF', '标准规则', '표준 규칙', '標準ルール'],
    'Quốc tế 10×10': ['Intl 10×10', '国际 10×10', '국제 10×10', '国際 10×10'],
    'Chuẩn 8×8': ['Standard 8×8', '标准 8×8', '표준 8×8', '標準 8×8'],
    'Chuẩn 9×10': ['Standard 9×10', '标准 9×10', '표준 9×10', '標準 9×10'],
    'Cho phép': ['Allowed', '允许', '허용', '許可'],
    'Khóa': ['Locked', '禁止', '금지', '禁止'],

    // New Game & Invite modals
    'Thiết lập ván mới': ['New Game Setup', '新对局设置', '새 대국 설정', '新規対局設定'],
    'Thiết lập ván Cờ Vây': ['Go Game Setup', '围棋对局设置', '바둑 대국 설정', '囲碁対局設定'],
    'Thiết lập ván Cờ Đam': ['Checkers Setup', '跳棋对局设置', '체커 대국 설정', 'チェッカー対局設定'],
    'Thiết lập ván Cờ Tướng': ['Xiangqi Setup', '中国象棋设置', '샹치 대국 설정', 'シャンチー対局設定'],
    'Chơi 2 người cùng màn hình hoặc đấu với Bot': [
      'Play 2-player local or challenge the Bot',
      '同屏双人对战或挑战人机',
      '같은 화면 2인 대전 또는 봇과 대국',
      'ローカル2人対戦またはBotと対戦'
    ],
    'Chơi Cờ Đam luật chuẩn trên cùng màn hình': [
      'Play standard Checkers on one screen',
      '同屏进行标准跳棋对局',
      '같은 화면에서 표준 체커 대국',
      '同一画面で標準チェッカーを対局'
    ],
    'Chơi Cờ Tướng chuẩn 9×10 trên cùng màn hình': [
      'Play standard 9×10 Xiangqi on one screen',
      '同屏进行标准 9×10 中国象棋对局',
      '같은 화면에서 표준 9×10 샹치 대국',
      '同一画面で標準9×10シャンチーを対局'
    ],
    'Luật chuẩn Quốc tế 10×10 (FMJD) hoặc 8×8 · Chọn Bot 1★–3★': [
      'Standard 10×10 (FMJD) or 8×8 · Bot 1★–3★',
      '国际 10×10 (FMJD) 或 8×8 标准规则 · 1★–3★ 人机',
      '국제 10×10(FMJD) 또는 8×8 · 봇 1★–3★',
      '国際10×10(FMJD)または8×8・Bot 1★–3★'
    ],
    'Luật Cờ Tướng chuẩn 9×10 · Chọn Bot 1★–3★': [
      'Standard 9×10 Xiangqi · Bot 1★–3★',
      '标准 9×10 中国象棋规则 · 1★–3★ 人机',
      '표준 9×10 샹치 규칙 · 봇 1★–3★',
      '標準9×10シャンチー・Bot 1★–3★'
    ],
    'Bộ môn cờ': ['Game', '棋类选择', '종목 선택', 'ゲーム選択'],
    'Chế độ chơi': ['Game Mode', '对局模式', '대국 모드', '対戦モード'],
    '2 Người chơi': ['2 Players', '双人对战', '2인 대국', '2人対戦'],
    'Luân phiên trên cùng màn hình': ['Pass & play on one screen', '同一屏幕轮流落子', '같은 화면에서 번갈아 두기', '同一画面で交互に対局'],
    'Chọn trình độ 1★ – 3★': ['Choose level 1★ – 3★', '选择 1★ – 3★ 难度', '난이도 1★ – 3★ 선택', '強さ 1★ – 3★ を選択'],
    'Trình độ Bot (sao càng cao đánh càng mạnh)': [
      'Bot Strength (more stars = stronger)',
      '人机难度（星级越高越强）',
      '봇 난이도 (별이 많을수록 강함)',
      'Botの強さ（星が多いほど強い）'
    ],
    '1 sao': ['1 Star', '1 星', '1성', '1つ星'],
    '2 sao': ['2 Stars', '2 星', '2성', '2つ星'],
    '3 sao': ['3 Stars', '3 星', '3성', '3つ星'],
    'Cơ bản': ['Beginner', '入门', '초급', '初級'],
    'Khá': ['Intermediate', '进阶', '중급', '中級'],
    'Trung cấp': ['Advanced', '高级', '상급', '上級'],
    'Bạn cầm quân': ['Your Side', '你执哪方', '내 기물 선택', '自分の手番'],
    'Loại bàn cờ': ['Board Size', '棋盘尺寸', '바둑판 크기', '盤サイズ'],
    'Tiêu chuẩn': ['Standard', '标准盘', '표준', '標準'],
    'Trung bình': ['Medium', '中盘', '중형', '中盤'],
    'Chơi nhanh': ['Quick', '快棋', '속기', '早碁'],
    'Luật tính điểm': ['Scoring Rules', '计分规则', '계가 규칙', '計算法'],
    'Luật Nhật Bản': ['Japanese Rules', '日本规则', '일본 규칙', '日本ルール'],
    'Luật Trung Quốc': ['Chinese Rules', '中国规则', '중국 규칙', '中国ルール'],
    'Tính đất + tù binh · Komi 6.5': ['Territory + captures · Komi 6.5', '数目法（空+提子）· 贴 6.5 目', '집+사석 · 덤 6.5집', '地＋アゲハマ・コミ6.5'],
    'Tính đất + quân sống · Komi 7.5': ['Area (territory + stones) · Komi 7.5', '数子法（空+活子）· 贴 7.5 目', '집+돌 · 덤 7.5집', '地＋生き石・コミ7.5'],
    'Luật & Bàn Cờ Đam chuẩn': ['Standard Checkers Variant', '跳棋标准规则', '표준 체커 규칙', '標準チェッカー規則'],
    'Quốc tế 10×10 (FMJD)': ['International 10×10 (FMJD)', '国际跳棋 10×10 (FMJD)', '국제 체커 10×10 (FMJD)', '国際チェッカー 10×10 (FMJD)'],
    'Trắng đi trước · Vua bay · Ăn nhiều nhất': ['White first · Flying kings · Majority capture', '白先 · 飞王 · 吃多优先', '백 선공 · 플라잉 킹 · 최다 포획', '白先手・飛ぶキング・最多捕獲'],
    'Trắng đi trước · Vua bay': ['White first · Flying kings', '白先 · 飞王', '백 선공 · 플라잉 킹', '白先手・飛ぶキング'],
    'Chuẩn 8×8 (Anh/Mỹ)': ['English/US 8×8', '英美跳棋 8×8', '영미식 체커 8×8', '英米式 8×8'],
    'Đen đi trước · Bắt buộc ăn': ['Black first · Forced capture', '黑先 · 有吃必吃', '흑 선공 · 의무 포획', '黒先手・強制捕獲'],
    'Chế độ ăn quân': ['Capture Rule', '吃子规则', '포획 규칙', '捕獲ルール'],
    'Bắt buộc ăn (Luật chuẩn)': ['Mandatory Capture (Standard)', '必须吃子（标准规则）', '의무 포획 (표준 규칙)', '強制捕獲（標準ルール）'],
    'Có đường ăn bắt buộc phải ăn': ['Must capture whenever possible', '有吃必吃', '잡을 수 있으면 반드시 포획', '取れる駒は必ず取る'],
    'Bắt buộc ăn': ['Mandatory Capture', '必须吃子', '의무 포획', '強制捕獲'],
    'Luật chuẩn quốc tế': ['Official standard rules', '国际标准规则', '국제 표준 규칙', '国際標準ルール'],
    'Chế độ tự do': ['Free Mode', '自由模式', '자유 모드', 'フリーモード'],
    'Tự do': ['Free', '自由', '자유', '自由'],
    'Không bắt buộc ăn quân đối phương': ['Capturing is optional — move freely', '不强制吃子，可自由走棋', '포획 의무 없음 — 자유 이동', '捕獲は任意・自由に移動可能'],
    'Không nhất thiết ăn quân': ['Capturing is optional', '不强制吃子', '포획 의무 없음', '捕獲は任意'],
    'Chấp quân (Handicap)': ['Handicap', '让子', '접바둑', '置き石'],
    'Chấp quân': ['Handicap', '让子', '접바둑', '置き石'],
    'Không chấp': ['No handicap', '分先（不让子）', '호선 (없음)', '互先（なし）'],
    'Giới hạn thời gian (mỗi bên)': ['Time Limit (per player)', '每方用时限制', '제한 시간 (각자)', '持ち時間（各プレイヤー）'],
    'Giới hạn thời gian': ['Time Limit', '时间限制', '제한 시간', '持ち時間'],
    'Không giới hạn': ['Unlimited', '不限时', '무제한', '無制限'],
    '20 phút': ['20 minutes', '20 分钟', '20분', '20分'],
    '1 tiếng': ['1 hour', '1 小时', '1시간', '1時間'],
    '2 tiếng': ['2 hours', '2 小时', '2시간', '2時間'],
    '3 tiếng': ['3 hours', '3 小时', '3시간', '3時間'],
    '4 tiếng': ['4 hours', '4 小时', '4시간', '4時間'],
    'Mốc 20 phút chỉ áp dụng cho bàn 9×9 và 13×13.': [
      '20-minute limit is only available on 9×9 and 13×13 boards.',
      '20分钟限时仅适用于 9×9 和 13×13 棋盘。',
      '20분 제한은 9×9 및 13×13 판에만 적용됩니다.',
      '20分制限は9路盤・13路盤のみ利用可能です。'
    ],
    'Mốc 20 phút chỉ áp dụng cho Cờ Vây 9×9, 13×13, Cờ Đam và Cờ Tướng.': [
      '20-minute limit applies to 9×9 & 13×13 Go, Checkers, and Xiangqi.',
      '20分钟限时适用于 9×9、13×13 围棋、跳棋与中国象棋。',
      '20분 제한은 9×9·13×13 바둑, 체커, 샹치에 적용됩니다.',
      '20分制限は9路・13路囲碁、チェッカー、シャンチーで利用可能です。'
    ],
    'Cờ Đam hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.': [
      'Checkers supports all timers: Unlimited, 20 min, 1–4 hours.',
      '跳棋支持全部时长：不限时、20分钟、1–4小时。',
      '체커는 무제한, 20분, 1~4시간을 모두 지원합니다.',
      'チェッカーは全時間設定（無制限・20分・1〜4時間）対応。'
    ],
    'Cờ Tướng hỗ trợ đầy đủ: Không giới hạn, 20 phút, 1–4 tiếng.': [
      'Xiangqi supports all timers: Unlimited, 20 min, 1–4 hours.',
      '中国象棋支持全部时长：不限时、20分钟、1–4小时。',
      '샹치는 무제한, 20분, 1~4시간을 모두 지원합니다.',
      'シャンチーは全時間設定（無制限・20分・1〜4時間）対応。'
    ],
    'Cơ chế đi lại': ['Undo Policy', '悔棋机制', '무르기 설정', '待った設定'],
    'Cho phép đi lại': ['Allow Undo', '允许悔棋', '무르기 허용', '待った許可'],
    'Có thể hoàn tác nước đi': ['Take back moves anytime', '对局中可以悔棋', '언제든 무르기 가능', 'いつでも待った可能'],
    'Không cho đi lại': ['No Undo', '禁止悔棋', '무르기 금지', '待った禁止'],
    'Thi đấu nghiêm túc, khóa hoàn tác': ['Serious match, undo locked', '正式对局，锁定悔棋', '진지한 대국, 무르기 잠금', '真剣勝負・待った不可'],
    'Thi đấu Online chuẩn': ['Standard online match', '标准在线对战', '표준 온라인 대국', '標準オンライン対局'],
    'Chơi giao hữu thoải mái': ['Casual friendly game', '轻松友谊赛', '편안한 친선 대국', '気楽なフレンド戦'],

    // Rules modal header & tabs
    'Luật Chơi Chi Tiết — Mix-chess': ['Detailed Rules — Mix-chess', '详细规则 — Mix-chess', '상세 규칙 — Mix-chess', '詳しいルール — Mix-chess'],
    'Luật chuẩn Cờ Vây, Cờ Đam và Cờ Tướng': ['Official rules for Go, Checkers & Xiangqi', '围棋、跳棋与中国象棋标准规则', '바둑, 체커 및 샹치 표준 규칙', '囲碁・チェッカー・シャンチーの公式ルール'],
    'Luật Cơ bản & So sánh': ['Go Basics & Comparison', '围棋基础与对比', '바둑 기초 및 비교', '囲碁の基本と比較'],
    'Cờ Đam chuẩn': ['Standard Checkers', '国际跳棋规则', '표준 체커', 'チェッカー'],
    'Cờ Tướng chuẩn': ['Standard Xiangqi', '中国象棋规则', '표준 샹치', 'シャンチー'],

    // Result & Resign modals
    'Kết quả ván đấu': ['Match Result', '对局结果', '대국 결과', '対局結果'],
    'Xác nhận đầu hàng': ['Confirm Resignation', '确认认输', '기권 확인', '投了の確認'],
    'Chưa có ván nào': ['No games yet', '暂无对局', '대국 없음', '対局なし'],

    // Auth modal
    'Tài khoản Mix-chess': ['Mix-chess Account', 'Mix-chess 账号', 'Mix-chess 계정', 'Mix-chess アカウント'],
    'Tài khoản của bạn': ['Your Account', '您的账号', '내 계정', 'マイアカウント'],
    'Đăng nhập hoặc đăng ký để chơi Online': ['Sign in or register to play Online', '登录或注册以进行在线对战', '온라인 대국을 위해 로그인 또는 가입하세요', 'オンライン対戦にはログインまたは登録が必要です'],
    'Đã đăng nhập qua Firebase': ['Signed in via Firebase', '已通过 Firebase 登录', 'Firebase로 로그인됨', 'Firebaseでログイン済み'],
    'Email': ['Email', '电子邮箱', '이메일', 'メールアドレス'],
    'Mật khẩu': ['Password', '密码', '비밀번호', 'パスワード'],
    'Xác nhận mật khẩu': ['Confirm Password', '确认密码', '비밀번호 확인', 'パスワード確認'],
    'Mật khẩu (tối thiểu 6 ký tự)': ['Password (min. 6 characters)', '密码（至少6位）', '비밀번호 (최소 6자)', 'パスワード（6文字以上）'],
    'Tên hiển thị (Kỳ thủ)': ['Display Name', '昵称', '표시 이름', '表示名'],
    'Nhập mật khẩu': ['Enter password', '输入密码', '비밀번호 입력', 'パスワードを入力'],
    'Nhập lại mật khẩu': ['Re-enter password', '再次输入密码', '비밀번호 재입력', 'パスワードを再入力'],
    'Tối thiểu 6 ký tự': ['At least 6 characters', '至少 6 个字符', '최소 6자 이상', '6文字以上'],
    'Ví dụ: Kỳ thủ Minh': ['e.g. Player Alex', '例如：棋手小明', '예: 바둑기사 민수', '例：プレイヤー太郎'],
    'Mở phòng chơi Online': ['Open Online Lobby', '打开在线大厅', '온라인 로비 열기', 'オンラインロビーを開く'],
    'Chưa có tài khoản? Bạn bắt buộc phải': ["Don't have an account? You must", '还没有账号？请先', '계정이 없으신가요? 먼저', 'アカウントをお持ちでない方は'],
    'Mỗi email chỉ đăng ký 1 lần. Đã có tài khoản?': ['Each email registers once. Already registered?', '每个邮箱仅可注册一次。已有账号？', '이메일당 1회만 가입 가능합니다. 이미 계정이 있나요?', '1メールにつき1回のみ登録可能です。登録済みですか？'],
    // Admin console, registration approval & account moderation
    'Quản trị': ['Admin', '管理', '관리', '管理'],
    'Quản trị Mix-chess': ['Mix-chess Administration', 'Mix-chess 管理后台', 'Mix-chess 관리', 'Mix-chess 管理'],
    'Quản lý thành viên, xét duyệt đăng ký và cài đặt đăng ký': [
      'Manage members, review sign-up applications and registration settings',
      '管理会员、审核注册申请并设置注册选项',
      '회원 관리, 가입 신청 심사 및 가입 설정',
      'メンバー管理・登録申請の審査・登録設定'
    ],
    'Thành viên': ['Members', '会员', '회원', 'メンバー'],
    'Đơn xét duyệt': ['Applications', '审核申请', '심사 신청', '審査待ち'],
    'Cài đặt đăng ký': ['Sign-up Settings', '注册设置', '가입 설정', '登録設定'],
    'Tìm theo tên hoặc email...': ['Search by name or email...', '按名称或邮箱搜索...', '이름 또는 이메일로 검색...', '名前またはメールで検索...'],
    'Danh sách thành viên': ['Member List', '会员列表', '회원 목록', 'メンバー一覧'],
    'Đang tải danh sách thành viên...': ['Loading members...', '正在加载会员列表...', '회원 목록을 불러오는 중...', 'メンバーを読み込み中...'],
    'Đơn đăng ký chờ duyệt': ['Pending Applications', '待审核的注册申请', '심사 대기 중인 신청', '審査待ちの登録申請'],
    'Không có đơn đăng ký nào đang chờ duyệt.': ['No applications waiting for review.', '暂无待审核的注册申请。', '심사 대기 중인 신청이 없습니다.', '審査待ちの申請はありません。'],
    'Không có thành viên nào phù hợp.': ['No matching members.', '没有符合条件的会员。', '일치하는 회원이 없습니다.', '該当するメンバーはいません。'],
    'Cho phép đăng ký tài khoản mới': ['Allow new account registration', '允许注册新账号', '새 계정 가입 허용', '新規アカウント登録を許可'],
    'Tắt để khóa hoàn toàn chức năng đăng ký. Tài khoản đã có vẫn đăng nhập bình thường.': [
      'Turn off to lock sign-up completely. Existing accounts can still sign in.',
      '关闭后将完全锁定注册功能，已有账号仍可正常登录。',
      '끄면 가입 기능이 완전히 잠깁니다. 기존 계정은 정상 로그인됩니다.',
      'オフにすると新規登録が完全に停止します。既存アカウントは通常どおりログインできます。'
    ],
    'Yêu cầu xét duyệt đăng ký': ['Require sign-up approval', '注册需要审核', '가입 승인 필요', '登録に承認を必須にする'],
    'Khi bật, mọi đơn đăng ký mới phải chờ admin duyệt mới đăng nhập được.': [
      'When on, every new application must be approved by the admin before the user can sign in.',
      '开启后，所有新注册申请须经管理员审核通过后才能登录。',
      '켜면 모든 신규 가입 신청은 관리자가 승인해야 로그인할 수 있습니다.',
      'オンにすると、新規登録は管理者の承認後にのみログインできます。'
    ],
    'Các thay đổi có hiệu lực ngay lập tức cho mọi người dùng.': ['Changes take effect immediately for everyone.', '更改将立即对所有用户生效。', '변경 사항은 모든 사용자에게 즉시 적용됩니다.', '変更はすべてのユーザーに即時反映されます。'],
    'Hoạt động': ['Active', '正常', '정상', '有効'],
    'Chờ duyệt': ['Pending', '待审核', '심사 대기', '審査待ち'],
    'Đã khóa': ['Blocked', '已封禁', '차단됨', 'ブロック中'],
    'Đã xóa': ['Deleted', '已删除', '삭제됨', '削除済み'],
    'Bị từ chối': ['Rejected', '已拒绝', '거절됨', '却下'],
    'Quản trị viên': ['Administrator', '管理员', '관리자', '管理者'],
    'Duyệt': ['Approve', '通过', '승인', '承認'],
    'Khóa tài khoản': ['Block', '封禁', '차단', 'ブロック'],
    'Mở khóa': ['Unblock', '解封', '차단 해제', 'ブロック解除'],
    'Khôi phục': ['Restore', '恢复', '복원', '復元'],
    'Admin đang tạm khóa chức năng đăng ký tài khoản mới.': ['The admin has temporarily locked new account registration.', '管理员已暂时关闭新账号注册。', '관리자가 신규 가입을 일시적으로 잠갔습니다.', '管理者が新規登録を一時停止しています。'],
    'Đăng ký cần admin xét duyệt: sau khi gửi đơn, bạn chỉ đăng nhập được khi đơn được chấp nhận.': [
      'Sign-up requires admin approval: after applying, you can only sign in once your application is accepted.',
      '注册需管理员审核：提交申请后，须申请通过才能登录。',
      '가입은 관리자 승인이 필요합니다. 신청 후 승인되어야 로그인할 수 있습니다.',
      '登録には管理者の承認が必要です。申請後、承認されるまでログインできません。'
    ],
    'Đơn đăng ký của bạn đang chờ admin xét duyệt. Bạn sẽ đăng nhập được sau khi được duyệt.': [
      'Your application is waiting for admin approval. You can sign in once it is approved.',
      '您的注册申请正在等待管理员审核，通过后即可登录。',
      '가입 신청이 관리자 승인을 기다리는 중입니다. 승인되면 로그인할 수 있습니다.',
      '登録申請は管理者の承認待ちです。承認後にログインできます。'
    ],
    'Đã gửi đơn đăng ký lên admin! Tài khoản chỉ hoàn tất khi admin xét duyệt — bạn sẽ đăng nhập được sau khi đơn được chấp nhận.': [
      'Application sent to the admin! Your account is only completed after approval — you can sign in once it is accepted.',
      '注册申请已提交给管理员！账号需审核通过后才算完成，通过后即可登录。',
      '관리자에게 가입 신청을 보냈습니다! 승인 후 계정이 완성되며, 승인되면 로그인할 수 있습니다.',
      '管理者に登録申請を送信しました！承認後にアカウントが完成し、ログインできるようになります。'
    ],
    'Tài khoản của bạn đã bị admin khóa. Vui lòng liên hệ admin để được hỗ trợ.': [
      'Your account has been blocked by the admin. Please contact the admin for support.',
      '您的账号已被管理员封禁，请联系管理员获取帮助。',
      '관리자가 계정을 차단했습니다. 관리자에게 문의하세요.',
      'アカウントは管理者によりブロックされました。管理者にお問い合わせください。'
    ],
    'Tài khoản này đã bị admin xóa. Bạn có thể đăng ký lại nếu chức năng đăng ký đang mở.': [
      'This account was deleted by the admin. You may register again if sign-up is open.',
      '该账号已被管理员删除。若注册功能开放，您可以重新注册。',
      '관리자가 이 계정을 삭제했습니다. 가입이 열려 있으면 다시 가입할 수 있습니다.',
      'このアカウントは管理者により削除されました。登録が有効なら再登録できます。'
    ],
    'Đơn đăng ký của bạn đã bị admin từ chối. Bạn có thể đăng ký lại nếu chức năng đăng ký đang mở.': [
      'Your application was rejected by the admin. You may apply again if sign-up is open.',
      '您的注册申请已被管理员拒绝。若注册功能开放，您可以重新申请。',
      '가입 신청이 관리자에 의해 거절되었습니다. 가입이 열려 있으면 다시 신청할 수 있습니다.',
      '登録申請は管理者により却下されました。登録が有効なら再申請できます。'
    ],
    'Admin đang tạm khóa chức năng đăng ký tài khoản mới. Vui lòng quay lại sau.': [
      'The admin has temporarily locked new registrations. Please come back later.',
      '管理员已暂时关闭新账号注册，请稍后再试。',
      '관리자가 신규 가입을 일시적으로 잠갔습니다. 나중에 다시 시도하세요.',
      '管理者が新規登録を一時停止しています。しばらくしてからお試しください。'
    ],
    'Tài khoản hiện không thể sử dụng.': ['This account is currently unavailable.', '该账号当前无法使用。', '이 계정은 현재 사용할 수 없습니다.', 'このアカウントは現在利用できません。'],
    'Không thể khóa hoặc xóa tài khoản admin.': ['The admin account cannot be blocked or deleted.', '无法封禁或删除管理员账号。', '관리자 계정은 차단하거나 삭제할 수 없습니다.', '管理者アカウントはブロック・削除できません。'],
    'Chỉ admin mới có quyền thực hiện thao tác này.': ['Only the admin can perform this action.', '仅管理员可执行此操作。', '관리자만 이 작업을 수행할 수 있습니다.', 'この操作は管理者のみ実行できます。'],
    'Chỉ admin mới được thay đổi cài đặt này.': ['Only the admin can change this setting.', '仅管理员可更改此设置。', '관리자만 이 설정을 변경할 수 있습니다.', 'この設定は管理者のみ変更できます。'],
    'Đã mở chức năng đăng ký tài khoản mới.': ['New account registration is now open.', '已开放新账号注册。', '신규 가입이 열렸습니다.', '新規登録を許可しました。'],
    'Đã khóa chức năng đăng ký tài khoản mới.': ['New account registration is now locked.', '已关闭新账号注册。', '신규 가입이 잠겼습니다.', '新規登録を停止しました。'],
    'Đã bật xét duyệt đăng ký: tài khoản mới phải chờ admin duyệt.': ['Approval enabled: new accounts must wait for admin approval.', '已开启注册审核：新账号须等待管理员审核。', '가입 승인이 켜졌습니다. 신규 계정은 관리자 승인을 기다려야 합니다.', '承認制をオンにしました。新規アカウントは管理者の承認待ちになります。'],
    'Đã tắt xét duyệt đăng ký: tài khoản mới dùng được ngay.': ['Approval disabled: new accounts can be used immediately.', '已关闭注册审核：新账号可立即使用。', '가입 승인이 꺼졌습니다. 신규 계정을 바로 사용할 수 있습니다.', '承認制をオフにしました。新規アカウントはすぐ利用できます。'],
    'Đang đăng nhập...': ['Signing in...', '正在登录...', '로그인 중...', 'ログイン中...'],
    'Đang tạo tài khoản...': ['Creating account...', '正在创建账号...', '계정 생성 중...', 'アカウント作成中...'],
    'Đã đăng xuất tài khoản.': ['Signed out.', '已退出登录。', '로그아웃되었습니다.', 'ログアウトしました。'],
    'Đổi mật khẩu': ['Change Password', '修改密码', '비밀번호 변경', 'パスワード変更'],
    'Mật khẩu hiện tại': ['Current Password', '当前密码', '현재 비밀번호', '現在のパスワード'],
    'Nhập mật khẩu hiện tại': ['Enter current password', '输入当前密码', '현재 비밀번호 입력', '現在のパスワードを入力'],
    'Mật khẩu mới (tối thiểu 6 ký tự)': ['New Password (min. 6 characters)', '新密码（至少6位）', '새 비밀번호 (최소 6자)', '新しいパスワード（6文字以上）'],
    'Nhập mật khẩu mới': ['Enter new password', '输入新密码', '새 비밀번호 입력', '新しいパスワードを入力'],
    'Xác nhận mật khẩu mới': ['Confirm New Password', '确认新密码', '새 비밀번호 확인', '新しいパスワード確認'],
    'Nhập lại mật khẩu mới': ['Re-enter new password', '再次输入新密码', '새 비밀번호 재입력', '新しいパスワードを再入力'],
    'Cập nhật mật khẩu': ['Update Password', '更新密码', '비밀번호 업데이트', 'パスワードを更新'],
    'Đang cập nhật...': ['Updating...', '正在更新...', '업데이트 중...', '更新中...'],
    'Mỗi tài khoản chỉ được đổi mật khẩu 1 lần trong 48 giờ.': [
      'Each account can only change its password once every 48 hours.',
      '每个账号每 48 小时仅可修改一次密码。',
      '각 계정은 48시간마다 1회만 비밀번호를 변경할 수 있습니다.',
      'パスワード変更は48時間に1回まで可能です。'
    ],
    'Mật khẩu mới xác nhận không khớp. Vui lòng kiểm tra lại.': [
      'New password confirmation does not match.',
      '两次输入的新密码不一致。',
      '새 비밀번호 확인이 일치하지 않습니다.',
      '新しいパスワードの確認が一致しません。'
    ],
    'Vui lòng nhập mật khẩu hiện tại.': ['Please enter your current password.', '请输入当前密码。', '현재 비밀번호를 입력하세요.', '現在のパスワードを入力してください。'],
    'Mật khẩu mới cần tối thiểu 6 ký tự.': ['New password must be at least 6 characters.', '新密码至少需要 6 个字符。', '새 비밀번호는 최소 6자 이상이어야 합니다.', '新しいパスワードは6文字以上必要です。'],
    'Mật khẩu mới phải khác mật khẩu hiện tại.': ['New password must be different from your current password.', '新密码不能与当前密码相同。', '새 비밀번호는 현재 비밀번호와 달라야 합니다.', '新しいパスワードは現在と異なるものにしてください。'],
    'Mật khẩu hiện tại chưa chính xác. Vui lòng kiểm tra lại.': ['Current password is incorrect.', '当前密码不正确，请重试。', '현재 비밀번호가 올바르지 않습니다.', '現在のパスワードが正しくありません。'],
    'Bạn cần đăng nhập để đổi mật khẩu.': ['Please sign in to change your password.', '请先登录以修改密码。', '비밀번호를 변경하려면 로그인하세요.', 'パスワード変更にはログインが必要です。'],
    'Đổi mật khẩu thành công!': ['Password updated successfully!', '密码修改成功！', '비밀번호가 변경되었습니다!', 'パスワードを変更しました！'],
    'Đổi mật khẩu thành công! Bạn chỉ có thể đổi mật khẩu tiếp sau 48 giờ.': [
      'Password changed successfully! You can change your password again after 48 hours.',
      '密码修改成功！48 小时后才可再次修改密码。',
      '비밀번호가 변경되었습니다! 48시간 후에 다시 변경할 수 있습니다.',
      'パスワードを変更しました！次回の変更は48時間後から可能です。'
    ],

    // Online Friends / Invites / History modal
    'Chơi Online cùng Bạn bè': ['Play Online with Friends', '与好友在线对战', '친구와 온라인 대전', 'フレンドとオンライン対戦'],
    'Kết bạn, mời đấu trực tiếp với luật tự chọn — không dùng mã phòng': [
      'Add friends & send direct match invites with custom rules — no room codes',
      '添加好友并直接发起自定义规则对局邀请 — 无需房间号',
      '친구를 추가하고 원하는 규칙으로 바로 대국을 신청하세요 — 방 코드 없음',
      'フレンドを追加して好きなルールで直接招待 — ルームコード不要'
    ],
    'Yêu cầu đăng nhập tài khoản': ['Account Sign-In Required', '需要登录账号', '로그인 필요', 'ログインが必要です'],
    'Bạn cần đăng nhập (hoặc đăng ký tài khoản mới nếu chưa có) để kết bạn và mời bạn bè thi đấu Online.': [
      'Sign in (or create a new account) to add friends and invite them to play Online.',
      '请先登录（或注册新账号）以添加好友并邀请在线对战。',
      '친구를 추가하고 온라인 대국에 초대하려면 로그인(또는 회원가입)이 필요합니다.',
      'フレンド追加やオンライン対戦への招待にはログイン（または新規登録）が必要です。'
    ],
    'Bạn bè': ['Friends', '好友', '친구', 'フレンド'],
    'Lời mời đấu': ['Match Invites', '对战邀请', '대국 초대', '対局招待'],
    'Phòng đã kết thúc': ['Finished Rooms', '已结束对局', '종료된 대국', '終了した対局'],
    'Nhập email bạn bè để kết bạn...': ['Enter friend email to add...', '输入好友邮箱添加好友...', '친구 이메일 입력...', 'フレンドのメールを入力...'],
    'Kết bạn': ['Add Friend', '添加好友', '친구 추가', 'フレンド追加'],
    'Đang gửi...': ['Sending...', '发送中...', '전송 중...', '送信中...'],
    'Lời mời kết bạn đến': ['Incoming Friend Requests', '收到的好友申请', '받은 친구 요청', '届いたフレンド申請'],
    'Danh sách bạn bè': ['Friends List', '好友列表', '친구 목록', 'フレンド一覧'],
    'Lời mời kết bạn đã gửi': ['Sent Friend Requests', '已发送的好友申请', '보낸 친구 요청', '送信済みフレンド申請'],
    'Bạn chưa có bạn bè nào. Hãy nhập email bạn bè ở trên để kết bạn và mời đấu!': [
      'No friends yet. Enter a friend\'s email above to connect and play!',
      '暂无好友。请在上方输入好友邮箱添加好友并邀请对战！',
      '아직 친구가 없습니다. 위에서 친구 이메일을 입력해 추가해 보세요!',
      'まだフレンドがいません。上の欄からメールアドレスで追加しましょう！'
    ],
    'Lời mời đấu gửi đến bạn': ['Incoming Match Invites', '收到的对战邀请', '받은 대국 초대', '届いた対局招待'],
    'Lời mời đấu bạn đã gửi': ['Sent Match Invites', '发出的对战邀请', '보낸 대국 초대', '送信した対局招待'],
    'Trực tiếp': ['Live', '实时', '실시간', 'ライブ'],
    'Chưa có lời mời đấu nào từ bạn bè.': ['No match invites from friends yet.', '暂无好友发来的对战邀请。', '친구에게서 온 대국 초대가 없습니다.', 'フレンドからの対局招待はまだありません。'],
    'Bạn chưa gửi lời mời đấu nào. Chọn "Mời đấu" ở mục Bạn bè để thách đấu!': [
      'No invites sent yet. Click "Invite" next to a friend to challenge them!',
      '尚未发送对战邀请。在“好友”列表中点击“邀请对战”发起挑战！',
      '보낸 대국 초대가 없습니다. 친구 목록에서 "대국 초대"를 눌러 도전해 보세요!',
      'まだ招待を送っていません。フレンド一覧の「招待」から挑戦しましょう！'
    ],
    'Phòng đã kết thúc (lưu tạm cục bộ)': ['Finished Rooms (Local Storage)', '已结束房间（本地暂存）', '종료된 대국방 (로컬 임시 저장)', '終了した対局室（ローカル保存）'],
    'Xóa tất cả': ['Clear All', '全部删除', '모두 삭제', 'すべて削除'],
    'Các phòng Online sau khi kết thúc được lưu tạm trong trình duyệt để bạn xem lại diễn biến hoặc xóa bất cứ lúc nào.': [
      'Finished Online rooms are saved temporarily in your browser so you can replay or delete them anytime.',
      '已结束的在线房间会暂存于浏览器中，方便您随时复盘或删除。',
      '종료된 온라인 방은 브라우저에 임시 저장되어 언제든 복기하거나 삭제할 수 있습니다.',
      '終了したオンライン対局はブラウザに一時保存され、いつでも再生・削除できます。'
    ],
    'Chưa có phòng đấu Online nào đã kết thúc.': ['No finished Online matches yet.', '暂无已结束的在线对局。', '종료된 온라인 대국이 없습니다.', '終了したオンライン対局はまだありません。'],
    'Mời đấu Online': ['Invite to Online Match', '邀请在线对战', '온라인 대국 초대', 'オンライン対局に招待'],
    'Chọn loại cờ và thông số trận đấu': ['Choose game type and match settings', '选择棋类与对局参数', '종목과 대국 설정을 선택하세요', 'ゲームと対局設定を選択'],
    'Gửi lời mời đấu': ['Send Match Invite', '发送对战邀请', '대국 초대 보내기', '招待を送信'],
    'Đang gửi lời mời...': ['Sending invite...', '正在发送邀请...', '초대 전송 중...', '招待を送信中...'],
    'Chấp nhận': ['Accept', '接受', '수락', '承認'],
    'Đồng ý': ['Accept', '同意', '수락', '承諾'],
    'Từ chối': ['Decline', '拒绝', '거절', '辞退'],
    'Hủy bạn': ['Unfriend', '删除好友', '친구 삭제', '解除'],
    'Hủy mời': ['Cancel Invite', '取消邀请', '초대 취소', '取消'],
    'Mời đấu': ['Invite', '邀请对战', '대국 초대', '招待'],
    'Xem lại': ['Replay', '复盘', '복기', '再生'],
    'Xóa': ['Delete', '删除', '삭제', '削除'],
    'Thắng': ['Win', '胜', '승', '勝'],
    'Thua': ['Loss', '负', '패', '敗'],
    'Hòa': ['Draw', '和', '무', '分'],

    // Toasts, engine errors, Firebase errors
    'Bắt buộc ăn quân (chọn đường ăn nhiều nhất)!': ['Mandatory capture (must take maximum pieces)!', '必须吃子（须选择吃子最多路线）！', '의무 포획 (최다 포획 경로 필수)!', '強制捕獲（最多捕獲ルート必須）！'],
    'Bắt buộc ăn quân đối phương!': ['Mandatory capture!', '有吃必吃！', '의무 포획입니다!', '取れる駒は必ず取る必要があります！'],
    'Quân Bot phong Vua!': ['Bot promoted to King!', '人机升王！', '봇 기물이 킹으로 승격!', 'Botの駒がキングに昇格！'],
    'Phong Vua!': ['Promoted to King!', '升王！', '킹 승격!', 'キング昇格！'],
    'Ván này không cho phép đi lại.': ['Undo is disabled for this match.', '本局不允许悔棋。', '이 대국에서는 무르기가 금지되어 있습니다.', 'この対局は待った禁止です。'],
    'Vi phạm luật Cướp (Ko) — không thể ăn lại ngay.': ['Ko rule violation — cannot recapture immediately.', '违反打劫规则 — 不能立即提回。', '패(Ko) 규칙 위반 — 바로 되따낼 수 없습니다.', 'コウの禁手 — すぐに取り返せません。'],
    'Vi phạm luật Siêu Cướp (Superko) — hình thế bàn cờ bị lặp lại.': ['Positional Superko violation — board state cannot repeat.', '违反全局同形禁手 — 局面不可重复。', '슈퍼코 위반 — 이전 판면이 반복됩니다.', 'スーパーコウ違反 — 同一局面は繰り返せません。'],
    'Nước tự sát — nhóm quân đặt vào sẽ không còn khí.': ['Suicide move — stone group would have zero liberties.', '禁止自杀 — 落子后棋串无气。', '자충수 — 착수 시 활로가 0이 됩니다.', '自殺手 — ダメが0になります。'],
    'Nước đi không hợp lệ theo luật chuẩn.': ['Illegal move under standard rules.', '不符合标准规则的着法。', '표준 규칙에 어긋나는 수입니다.', '標準ルール違反の手です。'],
    'Nước đi không hợp lệ theo luật Cờ Tướng chuẩn.': ['Illegal move under standard Xiangqi rules.', '不符合中国象棋标准规则。', '표준 샹치 규칙에 어긋나는 수입니다.', 'シャンチーの標準ルール違反です。'],
    'Ván cờ đã kết thúc.': ['The game has already ended.', '对局已结束。', '이미 종료된 대국입니다.', '対局は既に終了しています。'],
    'Vị trí ngoài bàn cờ.': ['Position is outside the board.', '位置超出棋盘。', '판 밖의 위치입니다.', '盤外の位置です。'],
    'Cả hai bên đã bỏ lượt. Hãy đánh dấu quân chết trên bàn cờ rồi bấm Xác nhận kết quả.': [
      'Both players passed. Mark dead stones on the board, then click Finalize Result.',
      '双方均已停手。请在棋盘上标记死子，然后点击“确认结果”。',
      '양측 모두 패스했습니다. 사석을 표시한 뒤 결과 확정을 누르세요.',
      '双方がパスしました。死に石をマークして「結果を確定」を押してください。'
    ],
    'Tiếp tục tính giờ.': ['Clock resumed.', '继续计时。', '시계를 재개했습니다.', '時計を再開しました。'],
    'Đã tạm dừng đồng hồ.': ['Clock paused.', '已暂停计时。', '시계를 일시정지했습니다.', '時計を一時停止しました。'],
    'Đã chấp nhận kết bạn!': ['Friend request accepted!', '已接受好友申请！', '친구 요청을 수락했습니다!', 'フレンド申請を承認しました！'],
    'Đã xóa phòng đấu khỏi bộ nhớ tạm.': ['Removed finished match from local storage.', '已从本地暂存中删除该对局。', '임시 저장소에서 대국을 삭제했습니다.', 'ローカル保存から対局を削除しました。'],
    'Đã xóa toàn bộ lịch sử phòng tạm.': ['Cleared all saved local room history.', '已清空全部本地暂存对局。', '저장된 대국 기록을 모두 삭제했습니다.', '保存された対局履歴をすべて削除しました。'],
    'Phòng đấu Online đã đóng.': ['Online room closed.', '在线房间已关闭。', '온라인 대국방이 닫혔습니다.', 'オンライン対局室が閉じられました。'],
    'Bạn đã rời phòng đấu Online.': ['You left the Online room.', '您已离开在线房间。', '온라인 대국방에서 나왔습니다.', 'オンライン対局室を退出しました。'],
    'Đối phương đã rời phòng đấu.': ['Opponent left the match room.', '对方已离开房间。', '상대가 대국방에서 나갔습니다.', '相手が退室しました。'],
    'Bạn không thể tự kết bạn với chính mình.': ['You cannot add yourself as a friend.', '不能添加自己为好友。', '자기 자신과는 친구를 맺을 수 없습니다.', '自分自身をフレンド追加はできません。'],
    'Bạn cần đăng nhập để kết bạn.': ['Please sign in to add friends.', '请先登录以添加好友。', '친구를 추가하려면 로그인하세요.', 'フレンド追加にはログインが必要です。'],
    'Bạn cần đăng nhập để mời đấu Online.': ['Please sign in to invite friends.', '请先登录以邀请好友。', '초대하려면 로그인하세요.', '招待するにはログインが必要です。'],
    'Chỉ có thể mời đấu với những người đã kết bạn!': ['You can only invite accepted friends!', '仅可邀请已添加的好友对战！', '친구로 등록된 상대에게만 초대할 수 있습니다!', '承認済みのフレンドのみ招待できます！'],
    'Vui lòng nhập email hợp lệ của người muốn kết bạn.': ['Please enter a valid friend email.', '请输入有效的好友邮箱。', '유효한 친구 이메일을 입력하세요.', '有効なメールアドレスを入力してください。'],
    'Vui lòng nhập địa chỉ email hợp lệ.': ['Please enter a valid email address.', '请输入有效的电子邮箱。', '유효한 이메일 주소를 입력하세요.', '有効なメールアドレスを入力してください。'],
    'Vui lòng nhập mật khẩu.': ['Please enter your password.', '请输入密码。', '비밀번호를 입력하세요.', 'パスワードを入力してください。'],
    'Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.': ['Passwords do not match.', '两次输入的密码不一致。', '비밀번호가 일치하지 않습니다.', '確認用パスワードが一致しません。'],
    'Mật khẩu cần tối thiểu 6 ký tự.': ['Password must be at least 6 characters.', '密码至少需要 6 个字符。', '비밀번호는 최소 6자 이상이어야 합니다.', 'パスワードは6文字以上必要です。'],
    'Mật khẩu quá yếu (cần tối thiểu 6 ký tự).': ['Password is too weak (min. 6 characters).', '密码太弱（至少 6 位）。', '비밀번호가 너무 약합니다 (최소 6자).', 'パスワードが短すぎます（6文字以上）。'],
    'Mật khẩu chưa chính xác. Vui lòng kiểm tra lại.': ['Incorrect password. Please try again.', '密码不正确，请重试。', '비밀번호가 올바르지 않습니다.', 'パスワードが正しくありません。'],
    'Tên hiển thị cần từ 2 đến 24 ký tự.': ['Display name must be 2–24 characters.', '昵称需为 2 至 24 个字符。', '이름은 2~24자여야 합니다.', '表示名は2〜24文字にしてください。'],
    'Tài khoản email này đã tồn tại! Bạn không thể đăng ký lần 2 — vui lòng chuyển sang mục Đăng nhập.': [
      'This email is already registered! You cannot register twice — please switch to Sign In.',
      '该邮箱已被注册！无法重复注册 — 请切换到“登录”。',
      '이미 가입된 이메일입니다! 중복 가입할 수 없으니 로그인해 주세요.',
      'このメールは既に登録済みです！ログインに切り替えてください。'
    ],
    'Tài khoản này chưa tồn tại! Bạn bắt buộc phải đăng ký tài khoản mới trước khi đăng nhập.': [
      'Account does not exist! Please sign up first.',
      '该账号不存在！请先注册新账号。',
      '존재하지 않는 계정입니다! 먼저 회원가입을 해주세요.',
      'アカウントが存在しません！先に新規登録してください。'
    ],
    'Email chưa được đăng ký hoặc mật khẩu không đúng. Nếu chưa có tài khoản, bạn bắt buộc phải Đăng ký trước.': [
      'Email not registered or wrong password. If you do not have an account, please Sign Up first.',
      '邮箱未注册或密码错误。如无账号，请先注册。',
      '가입되지 않은 이메일이거나 비밀번호가 틀립니다. 계정이 없다면 먼저 가입하세요.',
      '未登録のメールまたはパスワード違いです。アカウントがない場合は先に登録してください。'
    ],
    'Thao tác quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.': ['Too many attempts. Please wait a few minutes.', '操作过于频繁，请稍后再试。', '시도가 너무 많습니다. 잠시 후 다시 시도하세요.', '試行回数が多すぎます。しばらくしてからお試しください。'],
    'Không thể kết nối máy chủ Firebase. Vui lòng kiểm tra kết nối mạng.': ['Cannot reach Firebase servers. Check your internet connection.', '无法连接 Firebase 服务器，请检查网络。', 'Firebase 서버에 연결할 수 없습니다. 네트워크를 확인하세요.', 'Firebaseサーバーに接続できません。通信環境を確認してください。'],
    'Lời mời kết bạn không còn tồn tại.': ['Friend request no longer exists.', '该好友申请已不存在。', '친구 요청이 더 이상 존재하지 않습니다.', 'フレンド申請は既に存在しません。'],
    'Lời mời đấu không còn tồn tại.': ['Match invite no longer exists.', '该对战邀请已不存在。', '대국 초대가 더 이상 존재하지 않습니다.', '対局招待は既に存在しません。'],
    'Lời mời này đã được xử lý hoặc bị hủy.': ['This invite was already handled or cancelled.', '该邀请已被处理或取消。', '이미 처리되었거나 취소된 초대입니다.', 'この招待は既に処理または取消されました。'],
    'Không thể tự chấp nhận lời mời do bạn gửi.': ['You cannot accept your own request.', '不能接受自己发出的请求。', '본인이 보낸 요청은 수락할 수 없습니다.', '自分の申請は承認できません。'],
    'Hai bạn chưa phải là bạn bè.': ['You are not friends yet.', '双方还不是好友。', '아직 친구가 아닙니다.', 'まだフレンドではありません。'],
    'Phòng đấu không còn tồn tại.': ['Match room no longer exists.', '对局房间已不存在。', '대국방이 더 이상 존재하지 않습니다.', '対局室は存在しません。'],

    // =========================================================================
    // Public Online Matches Lobby
    // =========================================================================
    'Ván đấu Online': ['Online Matches', '在线对局', '온라인 대국', 'オンライン対局'],
    'Tạo / Vào phòng': ['Create / Join', '创建 / 加入', '방 만들기 / 입장', '作成 / 入室'],
    'Các ván đấu Online đang chờ': ['Open Public Matches', '等待中的公开对局', '대기 중인 공개 대국', '募集中の公開対局'],
    'Chưa có ván đấu công khai nào đang chờ. Bạn có thể tạo phòng công khai ở mục "Tạo / Vào phòng".': [
      'No public matches waiting right now. You can create one under "Create / Join".',
      '暂无等待中的公开对局。可在“创建 / 加入”中创建公开房间。',
      '현재 대기 중인 공개 대국이 없습니다. "방 만들기 / 입장"에서 만들어 보세요.',
      '現在募集中の公開対局はありません。「作成 / 入室」から作成できます。'
    ],
    'Phòng riêng (Mã phòng)': ['Private Room (Code)', '私密房间（房间码）', '비공개 방 (방 코드)', 'プライベートルーム（コード）'],
    'Cần nhập mã 10 ký tự để vào': ['Requires 10-character code', '需输入10位房间码加入', '10자리 코드 입력 필요', '10桁コードで入室'],
    'Ván đấu công khai': ['Public Match', '公开对局', '공개 대국', '公開対局'],
    'Hiện trên mục Ván đấu Online, không dùng mã': ['Listed in Online Matches, no code', '显示在在线对局列表，无需房间码', '온라인 대국에 공개, 코드 미사용', 'オンライン対局に表示・コード不要'],
    'Chế độ công khai không sử dụng mã phòng — ván đấu sẽ hiển thị trực tiếp ở mục Ván đấu Online để mọi người vào chơi.': [
      'Public mode does not use a room code — your match appears directly under Online Matches for anyone to join.',
      '公开模式不使用房间码 — 对局将直接显示在“在线对局”中供所有人加入。',
      '공개 모드는 방 코드를 사용하지 않으며 누구나 참여할 수 있도록 온라인 대국에 표시됩니다.',
      '公開モードはコードを使わず、誰でも参加できるようオンライン対局に直接表示されます。'
    ],
    'Tạo ván đấu công khai': ['Create Public Match', '创建公开对局', '공개 대국 만들기', '公開対局を作成'],
    'Vào chơi': ['Play', '加入对局', '참가하기', '対局する'],
    'Vào lại': ['Rejoin', '重新进入', '재입장', '再入室'],
    'Đang chờ người chơi từ mục Ván đấu Online...': [
      'Waiting for a player from Online Matches...',
      '正在等待来自“在线对局”的玩家加入...',
      '온라인 대국에서 참가자를 기다리는 중...',
      'オンライン対局からの参加者を待っています...'
    ],
    'Đã tạo ván đấu công khai! Phòng đang hiển thị ở mục Ván đấu Online.': [
      'Public match created! It is now listed under Online Matches.',
      '已创建公开对局！房间已在“在线对局”中显示。',
      '공개 대국이 생성되었습니다! 온라인 대국 목록에 표시됩니다.',
      '公開対局を作成しました！オンライン対局に表示されています。'
    ],
    // Missing exact phrases caught by full audit
    'Chỉ chữ in hoa A–Z và số 0–9, không dấu cách hay ký tự đặc biệt.': [
      'Uppercase A–Z and 0–9 only, no spaces or symbols.',
      '仅限大写字母 A–Z 和数字 0–9，无空格或特殊字符。',
      '대문자 A–Z 및 숫자 0–9만 가능, 공백/특수문자 불가.',
      '英大文字A–Zと数字0–9のみ、空白・記号不可。'
    ],
    'Nhập đúng mã phòng chủ phòng đã thiết lập để vào ngay.': [
      'Enter the exact room code set by the host to join immediately.',
      '输入房主设置的准确房间码即可立即进入。',
      '방장이 설정한 방 코드를 입력하면 즉시 입장합니다.',
      'ホストが設定したコードを正確に入力すると即座に入室します。'
    ],
    'Bất kỳ ai cũng có thể vào chơi các ván đấu công khai dưới đây. Khi đủ 2 người, cả chủ phòng và người tham gia cùng nhấn': [
      'Anyone can join the public matches below. Once 2 players are in, both host and guest click',
      '任何人均可加入以下公开对局。满2人后，房主与加入者共同点击',
      '누구나 아래 공개 대국에 참여할 수 있습니다. 2명이 모이면 방장과 참가자가 함께',
      '以下の公開対局には誰でも参加できます。2人揃ったらホストと参加者の両方が'
    ],
    'để bắt đầu.': [
      'to start.',
      '即可开始。',
      '을(를) 눌러 시작합니다.',
      'を押して開始します。'
    ],
    'Chế độ công khai không sử dụng mã phòng — ván đấu sẽ hiển thị trực tiếp ở mục': [
      'Public mode uses no room code — your match appears directly under',
      '公开模式不使用房间码 — 对局将直接显示在',
      '공개 모드는 방 코드를 사용하지 않으며 다음 목록에 표시됩니다:',
      '公開モードはコードを使用せず、次の欄に直接表示されます：'
    ],
    'để mọi người vào chơi.': [
      'for anyone to join.',
      '供所有人加入。',
      '— 누구나 참여할 수 있습니다.',
      '（誰でも参加可能）。'
    ],
    'Đang chờ đối thủ': ['Waiting for opponent', '等待对手中', '상대 대기 중', '対戦相手待ち'],
    'Đang chờ đối thủ nhập mã vào phòng...': ['Waiting for opponent to enter room code...', '等待对手输入房间码...', '상대가 방 코드를 입력하길 기다리는 중...', '相手のコード入力を待っています...'],
    'Đang chờ đối thủ nhập mã...': ['Waiting for opponent to enter code...', '等待对手输入房间码...', '코드 입력 대기 중...', 'コード入力待ち...'],
    'Đã xác nhận, chờ đối thủ...': ['Confirmed, waiting for opponent...', '已确认，等待对手...', '확인됨, 상대 대기 중...', '確認済・相手待ち...'],
    'Trận đấu đã kết thúc': ['Match finished', '对局已结束', '대국 종료', '対局終了'],
    'Đang đấu trực tuyến': ['Playing online', '在线对局中', '온라인 대국 중', 'オンライン対局中'],
    'Phòng Shogi đã đóng.': ['Shogi room closed.', '将棋房间已关闭。', '쇼기 방이 닫혔습니다.', '将棋ルームが閉じられました。'],
    'Đã rời phòng Shogi Online.': ['Left Shogi Online room.', '已离开将棋在线房间。', '쇼기 온라인 방에서 나갔습니다.', '将棋オンラインから退室しました。'],
    'Đã xóa phòng Shogi khỏi danh sách.': ['Removed Shogi match from history.', '已从列表中删除将棋对局。', '목록에서 쇼기 대국을 삭제했습니다.', '履歴から将棋対局を削除しました。'],
    'Đã xóa lịch sử Shogi.': ['Cleared Shogi history.', '已清空将棋历史记录。', '쇼기 기록을 모두 삭제했습니다.', '将棋履歴を削除しました。'],
    'Đang ở phòng Online — hãy rời phòng để tạo ván mới.': ['Currently in an Online room — leave the room to start a new game.', '当前在在线房间中 — 请先退出房间再开始新局。', '온라인 방에 있습니다 — 새 대국을 위해 나가주세요.', 'オンライン室にいます — 退室してから新規対局してください。'],
    'Lỗi gửi nước đi.': ['Failed to send move.', '发送着法失败。', '수 전송 실패。', '着手の送信に失敗しました。'],
    'Lỗi thả quân.': ['Failed to send drop.', '发送打入失败。', '타수 전송 실패.', '打ち手の送信に失敗しました。'],
    'Không thể xác nhận.': ['Could not confirm.', '无法确认。', '확인할 수 없습니다.', '確認できませんでした。'],
    'Không thể xác nhận đấu.': ['Could not confirm match.', '无法确认开战。', '대국을 확인할 수 없습니다.', '対局確認に失敗しました。'],
    'Không thể tham gia ván đấu.': ['Could not join match.', '无法加入对局。', '대국에 참가할 수 없습니다.', '対局に参加できませんでした。'],
    'Không thể vào phòng.': ['Could not join room.', '无法进入房间。', '방에 입장할 수 없습니다.', '入室できませんでした。'],
    'Bạn cần đăng nhập để tạo phòng.': ['Please sign in to create a room.', '请先登录以创建房间。', '방을 만들려면 로그인하세요.', 'ルーム作成にはログインが必要です。'],
    'Bạn cần đăng nhập để vào phòng.': ['Please sign in to join a room.', '请先登录以进入房间。', '방에 입장하려면 로그인하세요.', '入室するにはログインが必要です。'],
    'Bạn cần đăng nhập để tạo ván đấu công khai.': ['Please sign in to create a public match.', '请先登录以创建公开对局。', '공개 대국을 만들려면 로그인하세요.', '公開対局の作成にはログインが必要です。'],
    'Ván đấu công khai này không còn tồn tại.': ['This public match no longer exists.', '该公开对局已不存在。', '이 공개 대국은 더 이상 존재하지 않습니다.', 'この公開対局は存在しません。'],
    'Ván đấu này đã có người tham gia hoặc đã kết thúc.': ['This match is already full or has finished.', '该对局已满或已结束。', '이미 참가자가 있거나 종료된 대국입니다.', 'この対局は満員または終了しています。'],
    'Bạn không thuộc phòng đấu này.': ['You are not a member of this room.', '您不属于此房间。', '이 방의 참가자가 아닙니다.', 'このルームの参加者ではありません。'],
    'Phòng đấu này đã kết thúc.': ['This room has already finished.', '该房间对局已结束。', '이 방의 대국은 종료되었습니다.', 'このルームは既に終了しています。'],
    'Mã phòng này đang được sử dụng. Vui lòng chọn mã khác.': ['This room code is already in use. Please pick another.', '此房间码已被使用，请换一个。', '이미 사용 중인 방 코드입니다.', 'このコードは使用中です。別のコードを入力してください。'],
    'Mã phòng này đang được người chơi khác sử dụng. Vui lòng chọn mã khác.': ['This room code is in use by another player. Please pick another.', '此房间码正被其他玩家使用，请换一个。', '다른 플레이어가 사용 중인 방 코드입니다.', '他のプレイヤーが使用中のコードです。別のコードをお選びください。'],
    'Mã phòng này đang được sử dụng hoặc chưa cập nhật Firestore Rules. Vui lòng kiểm tra lại.': ['Room code is taken or Firestore Rules need updating.', '房间码已被使用或 Firestore Rules 尚未更新。', '방 코드가 사용 중이거나 Firestore 규칙이 업데이트되지 않았습니다.', 'コード使用中、またはFirestoreルール未更新です。'],
    'Sente (☗) đi trước · Luật chuẩn JSA': ['Sente (☗) moves first · Official JSA Rules', '先手（☗）先行 · JSA 标准规则', '센테(☗) 선공 · JSA 표준 규칙', '先手（☗）先行・日本将棋連盟ルール'],
    'Sở Chỉ Huy là căn cứ cố định, không thể di chuyển.': ['Headquarters is a fixed base and cannot move.', '指挥部为固定基地，无法移动。', '지휘본부는 고정 기지로 이동할 수 없습니다.', '司令部は固定陣地のため移動できません。'],
    'Đã xóa toàn bộ phòng đã kết thúc.': ['Cleared all finished rooms.', '已清空所有已结束房间。', '종료된 방을 모두 삭제했습니다.', '終了したルームをすべて削除しました。'],
    'Đã xóa phòng đấu khỏi bộ nhớ tạm.': ['Removed room from local cache.', '已从本地缓存删除房间。', '로컬 저장소에서 방을 삭제했습니다.', 'ローカル履歴からルームを削除しました。'],
    'Ván cờ đã kết thúc.': ['The game has ended.', '对局已结束。', '대국이 종료되었습니다.', '対局は終了しています。'],
    'Không thể tạo phòng.': ['Could not create room.', '无法创建房间。', '방을 만들 수 없습니다.', 'ルームを作成できませんでした。'],
    'Công khai': ['Public', '公开', '공개', '公開'],
    'Phòng của bạn': ['Your room', '你的房间', '내 방', 'あなたの部屋'],
    // Kick, Block & Host Leave translations
    'Kích': ['Kick', '踢出', '강퇴', 'キック'],
    'Chặn': ['Block', '拉黑', '차단', 'ブロック'],
    'Không thể kích người chơi.': ['Could not kick player.', '无法踢出玩家。', '플레이어를 강퇴할 수 없습니다.', 'プレイヤーをキックできませんでした。'],
    'Không thể chặn người chơi.': ['Could not block player.', '无法拉黑玩家。', '플레이어를 차단할 수 없습니다.', 'プレイヤーをブロックできませんでした。'],
    'Chỉ chủ phòng mới có quyền kích hoặc chặn.': ['Only the host can kick or block players.', '仅房主可踢出或拉黑玩家。', '방장만 강퇴하거나 차단할 수 있습니다.', 'ホストのみキック・ブロックできます。'],
    'Không thể kích hoặc chặn khi trận đang diễn ra.': ['Cannot kick or block while the match is in progress.', '对局进行中无法踢出或拉黑。', '대국 진행 중에는 강퇴하거나 차단할 수 없습니다.', '対局中はキック・ブロックできません。'],
    'Không thể kích hoặc chặn sau khi đã xác nhận đấu.': ['Cannot kick or block after confirming the match.', '确认开战后无法踢出或拉黑。', '대국 확인 후에는 강퇴하거나 차단할 수 없습니다.', '対局確認後はキック・ブロックできません。'],
    'Bạn đã bị chủ phòng chặn khỏi phòng đấu.': ['You have been blocked from this room by the host.', '你已被房主拉黑，无法进入此房间。', '방장에 의해 이 방에서 차단되었습니다.', 'ホストによりこのルームからブロックされました。'],
    'Bạn đã bị chủ phòng chặn khỏi phòng đấu này.': ['You have been blocked from this room by the host.', '你已被房主拉黑，无法进入此房间。', '방장에 의해 이 방에서 차단되었습니다.', 'ホストによりこのルームからブロックされました。'],
    'Bạn đã bị chủ phòng chặn khỏi ván đấu này.': ['You have been blocked from this match by the host.', '你已被房主拉黑，无法加入此对局。', '방장에 의해 이 대국에서 차단되었습니다.', 'ホストによりこの対局からブロックされました。'],
    'Bạn đã bị chủ phòng kích khỏi phòng đấu.': ['You were kicked from the room by the host.', '你已被房主踢出房间。', '방장에 의해 방에서 강퇴되었습니다.', 'ホストによりルームからキックされました。'],
    'Chủ phòng đã rời phòng — ván đấu đã bị xóa.': ['Host left — the match has been deleted.', '房主已离开 — 对局已删除。', '방장이 떠나 대국이 삭제되었습니다.', 'ホストが退室したため対局は削除されました。'],
    'Đã rời phòng và xóa ván đấu khỏi mục Ván đấu Online.': ['Left room and removed it from Online Matches.', '已离开房间并从“在线对局”中移除。', '방을 떠나 온라인 대국 목록에서 삭제했습니다.', '退室し、オンライン対局一覧から削除しました。'],
    'Đã rời phòng — đối thủ thắng mặc định và ván đã được lưu vào Phòng đã kết thúc.': [
      'Left room — opponent wins by default and match was saved to Finished Rooms.',
      '已离开房间 — 对手默认获胜，对局已保存至“已结束房间”。',
      '방을 떠났습니다 — 상대 부전승 처리되며 종료된 방에 저장되었습니다.',
      '退室しました — 相手の不戦勝となり終了済ルームに保存されました。'
    ],
    // Admin Console: Permanent Delete, Ban, Blocked Tab & Sub-Admin Roles
    'Đã chặn': ['Blocked', '已拉黑', '차단됨', 'ブロック済'],
    'Danh sách tài khoản đã chặn': ['Blocked Accounts', '已拉黑账号列表', '차단된 계정 목록', 'ブロック済みアカウント一覧'],
    'Các email trong danh sách này không thể đăng nhập hoặc đăng ký lại.': [
      'Emails on this list cannot sign in or register again.',
      '此列表中的邮箱无法登录或重新注册。',
      '이 목록의 이메일은 로그인하거나 다시 가입할 수 없습니다.',
      'このリストのメールはログイン・再登録できません。'
    ],
    'Chưa có tài khoản nào bị chặn.': ['No blocked accounts yet.', '暂无已拉黑账号。', '차단된 계정이 없습니다.', 'ブロックされたアカウントはありません。'],
    'Xóa vĩnh viễn': ['Delete Permanently', '永久删除', '영구 삭제', '完全削除'],
    'Admin tổng': ['Super Admin', '总管理员', '총관리자', '総管理者'],
    'Admin phụ': ['Sub-Admin', '副管理员', '부관리자', '副管理者'],
    'Phong admin phụ': ['Promote to Sub-Admin', '设为副管理员', '부관리자 임명', '副管理者に任命'],
    'Hủy admin phụ': ['Remove Sub-Admin', '取消副管理员', '부관리자 해제', '副管理者を解除'],
    'Email này đã bị chặn và không thể đăng ký lại.': ['This email is banned and cannot register again.', '此邮箱已被封禁，无法重新注册。', '이 이메일은 차단되어 다시 가입할 수 없습니다.', 'このメールはブロックされており再登録できません。'],
    'Không thể khóa hoặc xóa tài khoản admin tổng.': ['Cannot block or delete the Super Admin account.', '无法封禁或删除总管理员账号。', '총관리자 계정은 차단하거나 삭제할 수 없습니다.', '総管理者アカウントはブロック・削除できません。'],
    'Admin phụ không thể thao tác lên tài khoản admin phụ khác.': ['Sub-Admins cannot moderate other Sub-Admins.', '副管理员无法操作其他副管理员。', '부관리자는 다른 부관리자를 관리할 수 없습니다.', '副管理者は他の副管理者を操作できません。'],
    'Admin phụ không thể xóa tài khoản admin phụ.': ['Sub-Admins cannot delete Sub-Admin accounts.', '副管理员无法删除副管理员账号。', '부관리자는 부관리자를 삭제할 수 없습니다.', '副管理者は副管理者を削除できません。'],
    'Chỉ admin tổng mới có quyền phong hoặc hủy quyền admin phụ.': ['Only the Super Admin can promote or demote Sub-Admins.', '仅总管理员可任免副管理员。', '총관리자만 부관리자를 임명/해제할 수 있습니다.', '総管理者のみ副管理者を任免できます。'],
    'Không thể thay đổi quyền của admin tổng.': ['Cannot change the Super Admin role.', '无法更改总管理员权限。', '총관리자 권한은 변경할 수 없습니다.', '総管理者の権限は変更できません。'],
    'Không thể phong admin phụ cho tài khoản đã bị xóa.': ['Cannot promote a deleted account to Sub-Admin.', '无法将已删除账号设为副管理员。', '삭제된 계정은 부관리자로 임명할 수 없습니다.', '削除済みアカウントは副管理者に任命できません。'],
    'Đã chặn tài khoản ': ['Blocked account ', '已拉黑账号 ', '계정 차단됨: ', 'アカウントをブロック: '],
    'Đã xóa vĩnh viễn tài khoản ': ['Permanently deleted account ', '已永久删除账号 ', '계정 영구 삭제됨: ', 'アカウントを完全削除: '],
    'Đã phong quyền Admin phụ cho ': ['Promoted to Sub-Admin: ', '已设为副管理员：', '부관리자로 임명됨: ', '副管理者に任命: '],
    'Đã hủy quyền Admin phụ của ': ['Removed Sub-Admin role from ', '已取消副管理员：', '부관리자 해제됨: ', '副管理者を解除: '],
    'Hiện': ['Show', '显示', '보기', '表示'],
    'Ẩn': ['Hide', '隐藏', '숨기기', '隠す'],
    'Hiện mật khẩu': ['Show password', '显示密码', '비밀번호 보기', 'パスワードを表示'],
    'Quên mật khẩu?': ['Forgot password?', '忘记密码？', '비밀번호를 잊으셨나요?', 'パスワードをお忘れですか？'],
    'Vui lòng nhập email đã đăng ký vào ô Email trước khi đặt lại mật khẩu.': [
      'Please enter your registered email in the Email box before resetting your password.',
      '请先在邮箱栏输入已注册的邮箱再重置密码。',
      '비밀번호 재설정 전에 등록된 이메일을 입력하세요.',
      'パスワードをリセットする前に登録済みのメールを入力してください。'
    ],
    'Email hoặc mật khẩu không khớp với Firebase Auth (kiểm tra Caps Lock, bộ gõ Tiếng Việt, khoảng trắng thừa, hoặc bấm "Quên mật khẩu?" để đặt lại qua email).': [
      'Email or password does not match Firebase Auth (check Caps Lock, keyboard input method, extra spaces, or click "Forgot password?" to reset via email).',
      '邮箱或密码与 Firebase Auth 不匹配（请检查大写锁定、输入法、多余空格，或点击“忘记密码？”通过邮件重置）。',
      '이메일 또는 비밀번호가 일치하지 않습니다 (Caps Lock, 입력기, 공백을 확인하거나 "비밀번호를 잊으셨나요?"를 누르세요).',
      'メールまたはパスワードが一致しません（Caps Lock・入力方式・空白を確認するか「パスワードをお忘れですか？」をご利用ください）。'
    ],

    // =========================================================================
    // 10-Character Room Code Online & Rule Selectors
    // =========================================================================
    'Kết bạn, mời đấu trực tiếp hoặc tạo/vào phòng bằng mã 10 ký tự': [
      'Add friends, invite directly, or create/join a 10-character room code',
      '添加好友、直接邀请或通过10位房间码创建/加入',
      '친구 추가, 직접 초대 또는 10자리 방 코드로 생성/참가',
      'フレンド追加・直接招待・10桁ルームコードで作成/参加'
    ],
    'Mã phòng': ['Room Code', '房间码', '방 코드', 'ルームコード'],
    'Vào phòng bằng mã (10 ký tự)': ['Join Room by Code (10 chars)', '通过房间码加入（10位）', '방 코드로 입장 (10자리)', 'コードで入室（10桁）'],
    'Tạo phòng bằng mật khẩu (mã phòng)': ['Create Room with Code (Password)', '使用房间码（密码）创建房间', '방 코드(비밀번호)로 방 만들기', 'ルームコード（合言葉）で作成'],
    'VD: AB12CD34EF': ['e.g. AB12CD34EF', '例：AB12CD34EF', '예: AB12CD34EF', '例: AB12CD34EF'],
    'Nhập 10 ký tự A–Z, 0–9': ['Enter 10 chars A–Z, 0–9', '输入10位 A–Z、0–9', 'A–Z, 0–9 10자리 입력', '10桁のA–Z、0–9を入力'],
    'Vào phòng': ['Join Room', '进入房间', '방 입장', '入室'],
    'Vào': ['Join', '加入', '입장', '参加'],
    'Ngẫu nhiên': ['Random', '随机', '무작위', 'ランダム'],
    'Tạo phòng đấu': ['Create Match Room', '创建对局房间', '대국방 만들기', '対局室を作成'],
    'Sao chép mã': ['Copy Code', '复制房间码', '코드 복사', 'コードコピー'],
    'Xác nhận đấu': ['Confirm Match', '确认开战', '대국 확인', '対局確認'],
    'Đang xác nhận...': ['Confirming...', '确认中...', '확인 중...', '確認中...'],
    'Đang vào...': ['Joining...', '正在加入...', '입장 중...', '入室中...'],
    'Đang tạo...': ['Creating...', '正在创建...', '생성 중...', '作成中...'],
    'Bên chủ phòng': ['Host Side', '房主执子', '방장 진영', 'ホスト側'],
    'Thời gian mỗi bên': ['Time per Player', '每方用时', '플레이어당 시간', '持ち時間'],
    'Thời gian': ['Time', '用时', '시간', '時間'],
    'Không giới hạn': ['Unlimited', '不限时', '무제한', '無制限'],
    'Cho phép đi lại': ['Allow Undo', '允许悔棋', '무르기 허용', '待ったを許可'],
    'Không cho đi lại': ['No Undo', '禁止悔棋', '무르기 금지', '待ったなし'],
    'Quân 1 (Đi trước)': ['Player 1 (First)', '玩家1（先手）', '플레이어 1 (선공)', 'プレイヤー1（先手）'],
    'Quân 2 (Đi sau)': ['Player 2 (Second)', '玩家2（后手）', '플레이어 2 (후수)', 'プレイヤー2（後手）'],
    'Kích thước bàn': ['Board Size', '棋盘尺寸', '판 크기', '盤サイズ'],
    'Luật tính điểm': ['Scoring Rules', '计分规则', '계산 규칙', '計算ルール'],
    'Nhật Bản (Komi 6.5)': ['Japanese (Komi 6.5)', '日本规则（贴目 6.5）', '일본식 (덤 6.5)', '日本ルール（コミ6.5）'],
    'Trung Quốc (Komi 7.5)': ['Chinese (Komi 7.5)', '中国规则（贴子 7.5）', '중국식 (덤 7.5)', '中国ルール（コミ7.5）'],
    'Luật Cờ Đam': ['Checkers Variant', '跳棋规则', '체커 규칙', 'チェッカールール'],
    'Quốc tế 10×10 (FMJD)': ['International 10×10 (FMJD)', '国际 10×10（FMJD）', '국제 10×10 (FMJD)', '国際10×10（FMJD）'],
    'Chuẩn Anh/Mỹ 8×8': ['English/US 8×8', '英美 8×8', '영미 8×8', '英米8×8'],
    'Chế độ ăn quân': ['Capture Rule', '吃子规则', '잡기 규칙', '取りルール'],
    'Bắt buộc ăn': ['Mandatory Capture', '必须吃子', '강제 잡기', '強制取り'],
    'Chế độ tự do': ['Free Capture', '自由模式', '자유 모드', '自由モード'],
    'Việt Nam (chặn 2 đầu không thắng)': ['Vietnamese (both-ends blocked excluded)', '越南规则（两头堵不算赢）', '베트남식 (양끝 막힘 무효)', 'ベトナム式（両端止め無効）'],
    'Gomoku (5 quân liền thắng)': ['Gomoku (5 in a row wins)', '五子棋（五连即胜）', '오목 (5목 즉시 승리)', '五目並べ（5連で勝利）'],
    '19×19 (Tiêu chuẩn)': ['19×19 (Standard)', '19×19（标准）', '19×19 (표준)', '19×19（標準）'],
    '13×13 (Trung bình)': ['13×13 (Medium)', '13×13（中等）', '13×13 (중간)', '13×13（中盤）'],
    '9×9 (Chơi nhanh)': ['9×9 (Fast)', '9×9（快速）', '9×9 (빠른 대국)', '9×9（早碁）'],
    '9×9 (Nhanh)': ['9×9 (Fast)', '9×9（快速）', '9×9 (빠름)', '9×9（速攻）'],
    '13×13 (Vừa)': ['13×13 (Medium)', '13×13（中等）', '13×13 (중간)', '13×13（中）'],
    '19×19 (Chuẩn)': ['19×19 (Standard)', '19×19（标准）', '19×19 (표준)', '19×19（標準）'],
    '21×21 (Lớn)': ['21×21 (Large)', '21×21（大盘）', '21×21 (대형)', '21×21（大）'],
    'Luật áp dụng: Cờ Tư Lệnh chuẩn cotulenh.vn (11×12, quân Đỏ đi trước).': [
      'Rules: Standard Commander Chess (cotulenh.vn, 11×12, Red moves first).',
      '规则：标准越南司令棋（cotulenh.vn，11×12，红方先手）。',
      '규칙: 표준 사령관 체스 (cotulenh.vn, 11×12, 홍 선공).',
      'ルール: 標準コマンダーチェス（cotulenh.vn・11×12・紅先手）。'
    ],
    'Luật áp dụng: Cờ Vua quốc tế chuẩn FIDE (8×8, quân Trắng đi trước).': [
      'Rules: Standard FIDE Chess (8×8, White moves first).',
      '规则：标准 FIDE 国际象棋（8×8，白方先手）。',
      '규칙: 표준 FIDE 체스 (8×8, 백 선공).',
      'ルール: 標準FIDEチェス（8×8・白先手）。'
    ],
    'Luật áp dụng: Cờ Tướng chuẩn thế giới (9×10, quân Đỏ đi trước).': [
      'Rules: Standard Xiangqi (9×10, Red moves first).',
      '规则：标准中国象棋（9×10，红方先手）。',
      '규칙: 표준 샹치 (9×10, 홍 선공).',
      'ルール: 標準シャンチー（9×10・紅先手）。'
    ],
    'Mã phòng phải gồm đúng 10 ký tự (chữ in hoa A–Z và số 0–9, không dấu cách hay ký tự đặc biệt).': [
      'Room code must be exactly 10 characters (uppercase A–Z and 0–9, no spaces or symbols).',
      '房间码必须正好10位（大写字母 A–Z 和数字 0–9，无空格或特殊字符）。',
      '방 코드는 정확히 10자리여야 합니다 (대문자 A–Z, 숫자 0–9).',
      'ルームコードは英大文字A–Zと数字0–9のちょうど10桁にしてください。'
    ],
    'Mã phòng phải gồm đúng 10 ký tự (A–Z, 0–9).': [
      'Room code must be exactly 10 characters (A–Z, 0–9).',
      '房间码必须正好10位（A–Z、0–9）。',
      '방 코드는 정확히 10자리(A–Z, 0–9)여야 합니다.',
      'ルームコードは10桁（A–Z, 0–9）で入力してください。'
    ],
    'Cả hai đã xác nhận — bắt đầu ván đấu!': [
      'Both players confirmed — match started!',
      '双方已确认 — 对局开始！',
      '양쪽 모두 확인 완료 — 대국 시작!',
      '双方確認完了 — 対局開始！'
    ],
    'Cả hai đã xác nhận — bắt đầu!': [
      'Both confirmed — game on!',
      '双方已确认 — 开始！',
      '양쪽 확인 — 시작!',
      '双方確認 — 開始！'
    ],
    'Đã xác nhận! Đang chờ đối thủ xác nhận đấu...': [
      'Confirmed! Waiting for opponent to confirm...',
      '已确认！等待对手确认...',
      '확인 완료! 상대방 확인 대기 중...',
      '確認しました！相手の確認を待っています...'
    ],
    'Đã xác nhận! Đang chờ đối thủ...': [
      'Confirmed! Waiting for opponent...',
      '已确认！等待对手...',
      '확인됨! 상대 대기 중...',
      '確認済！相手待ち...'
    ],
    'Đã vào phòng! Hãy nhấn "Xác nhận đấu" để bắt đầu.': [
      'Joined room! Click "Confirm Match" to start.',
      '已进入房间！请点击“确认开战”开始。',
      '방에 입장했습니다! "대국 확인"을 눌러 시작하세요.',
      '入室しました！「対局確認」を押して開始してください。'
    ],

    // =========================================================================
    // Secret Shogi (将棋) Interface — Full 5-Language Translation
    // =========================================================================
    'Cờ Shogi': ['Shogi', '将棋', '쇼기 (일본장기)', '将棋'],
    'Quay lại Mix-chess': ['Back to Mix-chess', '返回 Mix-chess', 'Mix-chess로 돌아가기', 'Mix-chessに戻る'],
    'Xoay bàn': ['Flip Board', '翻转棋盘', '판 뒤집기', '盤面反転'],
    'Cài đặt': ['Settings', '设置', '설정', '設定'],
    'Đấu Online': ['Online', '在线对战', '온라인', 'オンライン'],
    'Chế độ chơi': ['Game Mode', '游戏模式', '게임 모드', '対戦モード'],
    '2 người trên 1 máy': ['2 Players (Local)', '本地双人', '로컬 2인용', '2人対戦（ローカル）'],
    'Đấu với Máy (Bot AI)': ['Play vs Bot AI', '人机对战（AI）', '봇 AI 대전', 'Bot AI対戦'],
    'Độ khó Bot': ['Bot Difficulty', 'AI 难度', '봇 난이도', 'Bot難易度'],
    '1★ (Dễ)': ['1★ (Easy)', '1★（简单）', '1★ (쉬움)', '1★（易しい）'],
    '2★ (Vừa)': ['2★ (Medium)', '2★（中等）', '2★ (보통)', '2★（普通）'],
    '3★ (Khó)': ['3★ (Hard)', '3★（困难）', '3★ (어려움)', '3★（強い）'],
    'Phe của bạn': ['Your Side', '你的执子', '내 진영', 'あなたの手番'],
    '☗ Sente (Đi trước)': ['☗ Sente (First)', '☗ 先手（先行）', '☗ 선후 (선공)', '☗ 先手（先行）'],
    '☖ Gote (Đi sau)': ['☖ Gote (Second)', '☖ 后手（后行）', '☖ 후수 (후공)', '☖ 後手（後行）'],
    '☗ Sente (Đen)': ['☗ Sente (Black)', '☗ 先手（黑）', '☗ 센테 (흑)', '☗ 先手'],
    '☖ Gote (Trắng)': ['☖ Gote (White)', '☖ 后手（白）', '☖ 고테 (백)', '☖ 後手'],
    'Cho phép đi lại (Undo)': ['Allow Undo', '允许悔棋（Undo）', '무르기 허용 (Undo)', '待ったを許可（Undo）'],
    'Hiện tọa độ (9–1 / 一–九)': ['Show Coordinates (9–1 / 一–九)', '显示坐标（9–1 / 一–九）', '좌표 표시 (9–1 / 一–九)', '座標表示（9–1 / 一–九）'],
    'Áp dụng & Chơi mới': ['Apply & New Game', '应用并开始新局', '적용 및 새 대국', '適用して新規対局'],
    'Phong cấp (成)?': ['Promote (成)?', '升变（成）？', '승급(成)하시겠습니까?', '成りますか（成）？'],
    'Phong cấp': ['Promote', '升变', '승급', '成る'],
    'Giữ nguyên': ['Keep', '不变', '유지', '成らない'],
    'Tạo phòng Shogi mới (mã 10 ký tự)': ['Create Shogi Room (10-char code)', '创建将棋房间（10位码）', '새 쇼기방 만들기 (10자리)', '将棋ルーム作成（10桁）'],
    'Tạo phòng Shogi': ['Create Shogi Room', '创建将棋房间', '쇼기방 만들기', '将棋ルームを作成'],
    '10 ký tự A-Z, 0-9': ['10 chars A-Z, 0-9', '10位 A-Z、0-9', '10자리 A-Z, 0-9', '10桁 A-Z, 0-9'],
    'VD: SHOGI12345': ['e.g. SHOGI12345', '例：SHOGI12345', '예: SHOGI12345', '例: SHOGI12345'],
    'Cần đăng nhập tài khoản Mix-chess để tạo/vào phòng Shogi Online.': [
      'Sign in to Mix-chess to create or join a Shogi Online room.',
      '请先登录 Mix-chess 账号以创建或加入将棋在线房间。',
      '쇼기 온라인 방을 만들거나 참가하려면 로그인하세요.',
      '将棋オンラインの部屋作成・参加にはログインが必要です。'
    ],
    'Shogi đã kết thúc': ['Finished Shogi Matches', '已结束的将棋对局', '종료된 쇼기 대국', '終了した将棋対局'],
    'Xóa hết': ['Clear All', '清空', '모두 삭제', 'すべて削除'],
    'Chưa có trận Shogi nào đã kết thúc.': ['No finished Shogi matches yet.', '暂无已结束的将棋对局。', '종료된 쇼기 대국이 없습니다.', '終了した将棋対局はありません。'],
    'Chiếu tướng (王手)!': ['Check (王手)!', '将军（王手）！', '장군 (王手)!', '王手！'],
    'Hòa cờ (Sennichite — lặp 4 lần)!': ['Draw (Sennichite — 4-fold repetition)!', '和棋（千日手 — 重复4次）！', '무승부 (센니치테 — 4회 반복)!', '引き分け（千日手・4回同一局面）！'],
    'Đã áp dụng cài đặt Shogi!': ['Shogi settings applied!', '已应用将棋设置！', '쇼기 설정이 적용되었습니다!', '将棋設定を適用しました！'],
    'Mã phòng này không phải phòng Cờ Shogi!': ['This room code is not a Shogi room!', '此房间码不是将棋房间！', '이 방 코드는 쇼기 방이 아닙니다!', 'このコードは将棋の部屋ではありません！'],
    'Không có ô hợp lệ để thả quân này (Nifu / hết đường đi).': [
      'No legal squares to drop this piece (Nifu / dead-end).',
      '没有合法空位可打入此子（二步 / 无路可走）。',
      '이 말을 둘 합법 칸이 없습니다 (니후 / 막다른 칸).',
      'この駒を打てる合法マスがありません（二歩・行き所なし）。'
    ],
    'Nước thả quân không hợp lệ (Nifu / Uchifuzume / hết đường đi).': [
      'Illegal drop (Nifu / Uchifuzume / dead-end).',
      '非法打入（二步 / 打步诘 / 无路可走）。',
      '잘못된 타수입니다 (니후 / 우치후즈메 / 막다른 칸).',
      '反則の打ち手です（二歩・打ち歩詰め・行き所なし）。'
    ],
    'Nước đi không hợp lệ theo luật Shogi.': ['Illegal move under Shogi rules.', '不符合将棋规则。', '쇼기 규칙에 어긋나는 수입니다.', '将棋のルールに反する手です。'],
    'Bàn 9×9: Sente (☗) đi trước từ dưới lên; Gote (☖) ở trên đi xuống.': [
      '9×9 board: Sente (☗) moves first from bottom; Gote (☖) starts at top.',
      '9×9 棋盘：先手（☗）从下往上先行；后手（☖）从上往下。',
      '9×9 판: 센테(☗)가 아래에서 선공, 고테(☖)가 위에서 후공.',
      '9×9盤：先手（☗）が下から先に指し、後手（☖）は上から指します。'
    ],
    'Quân cờ: 玉/王 (Vua), 飛 (Xe), 角 (Tượng), 金 (Kim), 銀 (Ngân), 桂 (Quế), 香 (Hương), 歩 (Tốt).': [
      'Pieces: 玉/王 (King), 飛 (Rook), 角 (Bishop), 金 (Gold), 銀 (Silver), 桂 (Knight), 香 (Lance), 歩 (Pawn).',
      '棋子：玉/王、飛、角、金、銀、桂、香、歩。',
      '기물: 玉/王(왕), 飛(비차), 角(각), 金(금), 銀(은), 桂(계마), 香(향차), 歩(보).',
      '駒：玉/王・飛・角・金・銀・桂・香・歩。'
    ],
    'Phong cấp (chữ đỏ): Khi đi vào/trong/ra khỏi 3 hàng cuối của địch. 龍/馬 giữ nước trượt + thêm 1 ô chéo/ngang; 全/圭/杏/と đi như Kim (金).': [
      'Promotion (red kanji): entering, moving within, or leaving the enemy’s back 3 ranks. 龍/馬 keep sliding + 1 diag/ortho step; 全/圭/杏/と move like Gold (金).',
      '升变（红字）：进入、处于或离开敌方底三行时。龍/馬保留滑行并增加斜/直1格；全/圭/杏/と走法同金（金）。',
      '승급(적색): 적진 3줄에 들어가거나, 안에서 움직이거나, 나갈 때. 龍/馬는 기존 이동+대각/직선 1칸; 全/圭/杏/と는 金과 동일.',
      '成駒（赤字）：敵陣3段目に入る・内で動く・出る時。龍/馬は元の動き＋斜め/縦横1マス。全/圭/杏/とは金と同じ動き。'
    ],
    'Bắt buộc phong: 歩/香 đến hàng cuối; 桂 đến 2 hàng cuối.': [
      'Mandatory promotion: 歩/香 on the last rank; 桂 on the last 2 ranks.',
      '强制升变：歩/香到底行；桂到最后两行。',
      '강제 승급: 歩/香은 맨 끝 줄, 桂는 끝 두 줄.',
      '強制成り：歩・香は最奥段、桂は奥2段目以内。'
    ],
    'Thả quân (打ち): Quân bắt được (về dạng gốc) có thể thả xuống ô trống. Cấm: hết đường đi, Nifu (2 tốt thường cùng cột), Uchifuzume (thả tốt chiếu hết).': [
      'Drops (打ち): Captured pieces revert to base form and may be dropped on empty squares. Forbidden: dead-end, Nifu (two unpromoted pawns on one file), Uchifuzume (pawn-drop checkmate).',
      '打入（打ち）：吃得的棋子恢复原形后可打入空位。禁止：无路可走、二步（同列两枚未升变步）、打步诘（打步直接将死）。',
      '타기(打ち): 잡은 기물은 원래대로 빈 칸에 둘 수 있음. 금지: 막다른 칸, 니후(같은 줄에 미승급 보 2개), 우치후즈메(보 타기로 즉시 체크메이트).',
      '打ち：取った駒は元の姿で空きマスに打てる。禁じ手：行き所なし、二歩、打ち歩詰め。'
    ],
    'Thắng/Hòa: Chiếu hết (詰み) hoặc đối thủ hết nước đi là thắng; lặp lại thế cờ 4 lần (千日手) hòa.': [
      'Win/Draw: Checkmate (詰み) or leaving opponent with no legal moves wins; 4-fold repetition (千日手) is a draw.',
      '胜负：将死（詰み）或对手无合法着法获胜；同一局面重复4次（千日手）和棋。',
      '승/무: 체크메이트(詰み) 또는 상대 합법수 없음 시 승리; 4회 반복(千日手) 무승부.',
      '勝敗：詰み・合法手なしで勝利。同一局面4回（千日手）は千日手引き分け。'
    ],

    // =========================================================================
    // Secret Dino Runner (@THV)
    // =========================================================================
    'Nhấn Space / Chạm để bắt đầu': ['Press Space / Tap to start', '按空格 / 点击开始', 'Space / 터치하여 시작', 'Space / タップで開始'],
    'KỶ LỤC': ['BEST', '最高分', '최고점', 'ハイスコア'],
    'ĐIỂM': ['SCORE', '得分', '점수', 'スコア'],
    'TỐC ĐỘ': ['SPEED', '速度', '속도', 'スピード'],
    '↓ Cúi xuống': ['↓ Duck', '↓ 下蹲', '↓ 숙이기', '↓ しゃがむ'],
    '↑ Nhảy lên': ['↑ Jump', '↑ 跳跃', '↑ 점프', '↑ ジャンプ']
  };

  // =========================================================================
  // 2. Dynamic Color & Token Helpers for Pattern Translation
  // =========================================================================
  const COLOR_MAP = {
    'Đen': ['Black', '黑方', '흑', '黒'],
    'Trắng': ['White', '白方', '백', '白'],
    'Đỏ': ['Red', '红方', '홍', '紅'],
    'Xanh': ['Blue', '蓝方', '청', '青'],
    'X': ['X', 'X', 'X', 'X'],
    'O': ['O', 'O', 'O', 'O'],
    'Quân Đen': ['Black', '黑棋', '흑', '黒'],
    'Quân Trắng': ['White', '白棋', '백', '白'],
    'Quân Đỏ': ['Red', '红方', '홍', '紅'],
    'Quân X': ['X', 'X 方', 'X', 'X'],
    'Quân O': ['O', 'O 方', 'O', 'O']
  };

  function trColor(c, idx) {
    return COLOR_MAP[c] ? COLOR_MAP[c][idx] : c;
  }

  function trGameShort(s, idx) {
    if (s === 'Cờ Vây') return ['Go', '围棋', '바둑', '囲碁'][idx];
    if (s === 'Cờ Đam') return ['Checkers', '跳棋', '체커', 'チェッカー'][idx];
    if (s === 'Cờ Tướng') return ['Xiangqi', '中国象棋', '샹치', 'シャンチー'][idx];
    if (s === 'Cờ Caro') return ['Gomoku', '五子棋', '오목', '五目並べ'][idx];
    if (s === 'Cờ Tư Lệnh') return ['Commander Chess', '司令棋', '사령관 체스', 'コマンダー'][idx];
    if (s === 'Cờ Vua') return ['Chess', '国际象棋', '체스', 'チェス'][idx];
    return s;
  }

  // Ordered regex patterns for dynamic JS-generated Vietnamese strings
  const PATTERNS = [
    // Turn labels
    [/^Lượt quân (Đen|Trắng|Đỏ|Xanh|X|O)$/, (m, i) => [
      trColor(m[1], 0) + "'s Turn",
      '轮到' + trColor(m[1], 1),
      trColor(m[1], 2) + ' 차례',
      trColor(m[1], 3) + 'の手番'
    ][i]],

    [/^Lượt của bạn \((Đen|Trắng|Đỏ|Xanh|X|O)\)$/, (m, i) => [
      'Your turn (' + trColor(m[1], 0) + ')',
      '轮到您（' + trColor(m[1], 1) + '）',
      '내 차례 (' + trColor(m[1], 2) + ')',
      'あなたの手番（' + trColor(m[1], 3) + '）'
    ][i]],

    [/^(Quân Đen|Quân Trắng|Quân Đỏ|Quân Xanh|Quân X|Quân O|Đen|Trắng|Đỏ|Xanh|X|O) chiến thắng$/, (m, i) => [
      trColor(m[1], 0) + ' Wins!',
      trColor(m[1], 1) + '获胜！',
      trColor(m[1], 2) + ' 승리!',
      trColor(m[1], 3) + 'の勝ち！'
    ][i]],

    [/^(Quân Đen|Quân Trắng|Quân Đỏ|Đen|Trắng|Đỏ) đầu hàng$/, (m, i) => [
      trColor(m[1], 0) + ' resigned',
      trColor(m[1], 1) + '认输',
      trColor(m[1], 2) + ' 기권',
      trColor(m[1], 3) + 'が投了'
    ][i]],

    [/^(Quân Đen|Quân Trắng|Quân Đỏ|Đen|Trắng|Đỏ) hết giờ$/, (m, i) => [
      trColor(m[1], 0) + ' ran out of time',
      trColor(m[1], 1) + '超时',
      trColor(m[1], 2) + ' 시간패',
      trColor(m[1], 3) + 'が時間切れ'
    ][i]],

    [/^(Quân Đen|Quân Trắng|Quân Đỏ|Đen|Trắng|Đỏ) đã hết thời gian$/, (m, i) => [
      trColor(m[1], 0) + ' ran out of time',
      trColor(m[1], 1) + '已超时',
      trColor(m[1], 2) + ' 시간 초과',
      trColor(m[1], 3) + 'が時間切れ'
    ][i]],

    [/^(Quân Đen|Quân Trắng|Quân Đỏ|Đen|Trắng|Đỏ) đã đầu hàng$/, (m, i) => [
      trColor(m[1], 0) + ' resigned',
      trColor(m[1], 1) + '已认输',
      trColor(m[1], 2) + ' 기권',
      trColor(m[1], 3) + 'が投了しました'
    ][i]],

    [/^(Quân Đen|Quân Trắng|Quân Đỏ|Đen|Trắng|Đỏ) \(Bạn\)$/, (m, i) => [
      trColor(m[1], 0) + ' (You)',
      trColor(m[1], 1) + '（您）',
      trColor(m[1], 2) + ' (나)',
      trColor(m[1], 3) + '（あなた）'
    ][i]],

    [/^Bạn \((Đen|Trắng|Đỏ)\)$/, (m, i) => [
      'You (' + trColor(m[1], 0) + ')',
      '您（' + trColor(m[1], 1) + '）',
      '나 (' + trColor(m[1], 2) + ')',
      'あなた（' + trColor(m[1], 3) + '）'
    ][i]],

    [/^Bot ([★☆]+) \((Đen|Trắng|Đỏ)\)$/, (m, i) => [
      'Bot ' + m[1] + ' (' + trColor(m[2], 0) + ')',
      '人机 ' + m[1] + '（' + trColor(m[2], 1) + '）',
      '봇 ' + m[1] + ' (' + trColor(m[2], 2) + ')',
      'Bot ' + m[1] + '（' + trColor(m[2], 3) + '）'
    ][i]],

    [/^Bot ([★☆]+) đang suy nghĩ\.\.\.$/, (m, i) => [
      'Bot ' + m[1] + ' is thinking...',
      '人机 ' + m[1] + ' 思考中...',
      '봇 ' + m[1] + ' 생각 중...',
      'Bot ' + m[1] + ' 思考中...'
    ][i]],

    [/^(.+) đang suy nghĩ\.\.\.$/, (m, i) => [
      m[1] + ' is thinking...',
      m[1] + ' 思考中...',
      m[1] + ' 생각 중...',
      m[1] + ' 思考中...'
    ][i]],

    // Score margin & leads
    [/^Cách biệt ([0-9.]+) điểm$/, (m, i) => [
      'Won by ' + m[1] + ' points',
      '领先 ' + m[1] + ' 目',
      m[1] + '집 차이',
      m[1] + '目差'
    ][i]],

    [/^(Đen|Trắng|Quân Đen|Quân Trắng) tạm dẫn ([0-9.]+) điểm$/, (m, i) => [
      trColor(m[1], 0) + ' leads by ' + m[2] + ' pts',
      trColor(m[1], 1) + '暂领先 ' + m[2] + ' 目',
      trColor(m[1], 2) + ' ' + m[2] + '집 우세',
      trColor(m[1], 3) + 'が ' + m[2] + '目リード'
    ][i]],

    [/^Komi ([0-9.]+)$/, (m, i) => [
      'Komi ' + m[1],
      '贴目 ' + m[1],
      '덤 ' + m[1],
      'コミ ' + m[1]
    ][i]],

    [/^Chấp (\d+) quân$/, (m, i) => [
      'Handicap ' + m[1],
      '让 ' + m[1] + ' 子',
      m[1] + '점 접바둑',
      m[1] + '子局'
    ][i]],

    [/^Thế cờ khai cuộc \(Chấp (\d+) quân\)$/, (m, i) => [
      'Opening (' + m[1] + '-stone handicap)',
      '让 ' + m[1] + ' 子初始局面',
      '초기 배치 (' + m[1] + '점 접바둑)',
      '初期配置（' + m[1] + '子局）'
    ][i]],

    // Move status lines
    [/^Nước thứ (\d+) · (.+)$/, (m, i) => {
      const rest = translateText(m[2], SUPPORTED[i + 1]);
      return [
        'Move ' + m[1] + ' · ' + rest,
        '第 ' + m[1] + ' 手 · ' + rest,
        m[1] + '수 · ' + rest,
        m[1] + '手目・' + rest
      ][i];
    }],

    [/^Vừa đi (Tướng|Sĩ|Tượng|Xe|Mã|Pháo|Tốt) (.+)$/, (m, i) => {
      const pMap = {
        'Tướng': ['General', '帅/将', '장', '帥/將'],
        'Sĩ': ['Advisor', '仕/士', '사', '仕/士'],
        'Tượng': ['Elephant', '相/象', '상', '相/象'],
        'Xe': ['Rook', '车', '차', '車'],
        'Mã': ['Horse', '马', '마', '馬'],
        'Pháo': ['Cannon', '炮', '포', '砲'],
        'Tốt': ['Soldier', '兵/卒', '졸', '兵/卒']
      };
      const pName = pMap[m[1]] ? pMap[m[1]][i] : m[1];
      return [
        'Last move: ' + pName + ' ' + m[2],
        '刚走 ' + pName + ' ' + m[2],
        '방금 수: ' + pName + ' ' + m[2],
        '直前: ' + pName + ' ' + m[2]
      ][i];
    }],

    [/^Vừa đi (.+)$/, (m, i) => [
      'Last move: ' + m[1],
      '刚走 ' + m[1],
      '방금 수: ' + m[1],
      '直前: ' + m[1]
    ][i]],

    [/^Nước (\d+) \/ (\d+)$/, (m, i) => [
      'Move ' + m[1] + ' / ' + m[2],
      '第 ' + m[1] + ' / ' + m[2] + ' 手',
      m[1] + ' / ' + m[2] + '수',
      m[1] + ' / ' + m[2] + '手'
    ][i]],

    [/^(\d+) bạn$/, (m, i) => [
      m[1] + (m[1] === '1' ? ' friend' : ' friends'),
      m[1] + ' 位好友',
      '친구 ' + m[1] + '명',
      'フレンド ' + m[1] + '人'
    ][i]],

    [/^(\d+) nước · (Thắng|Thua|Hòa)$/, (m, i) => {
      const r = EXACT[m[2]] ? EXACT[m[2]][i] : m[2];
      return [
        m[1] + ' moves · ' + r,
        m[1] + ' 手 · ' + r,
        m[1] + '수 · ' + r,
        m[1] + '手・' + r
      ][i];
    }],

    // Bot descriptions
    [/^Bot 1 sao:.*$/, (m, i) => [
      '1★ Bot: Beginner level — makes basic moves and occasional mistakes.',
      '1★ 人机：入门水平 — 适合新手练习基本走法。',
      '1★ 봇: 초급 — 기본적인 착수를 두며 입문자에게 적합합니다.',
      '1★ Bot：初級 — 基本的な手を打ち、初心者の練習に最適です。'
    ][i]],
    [/^Bot 2 sao:.*$/, (m, i) => [
      '2★ Bot: Intermediate — captures pieces, defends threats, and plays solid openings.',
      '2★ 人机：进阶水平 — 懂得吃子、防守反击与常见定式。',
      '2★ 봇: 중급 — 포획, 방어, 기본 포석을 균형 있게 구사합니다.',
      '2★ Bot：中級 — 駒取りや守り、基本布石をバランス良く指します。'
    ][i]],
    [/^Bot 3 sao:.*$/, (m, i) => [
      '3★ Bot: Advanced — deep tactical lookahead, positional evaluation, and sharp attacks.',
      '3★ 人机：高级水平 — 具备深度战术搜索、局势评估与犀利进攻。',
      '3★ 봇: 상급 — 깊은 수읽기와 형세 판단으로 날카롭게 공격합니다.',
      '3★ Bot：上級 — 深い読みと形勢判断で鋭く攻めます。'
    ][i]],

    // Resign confirmations
    [/^Bạn xác nhận đầu hàng ván đấu với Bot ([★☆]+)\?$/, (m, i) => [
      'Are you sure you want to resign against Bot ' + m[1] + '?',
      '确定要向人机 ' + m[1] + ' 认输吗？',
      '봇 ' + m[1] + '과의 대국을 기권하시겠습니까?',
      'Bot ' + m[1] + ' との対局を投了しますか？'
    ][i]],
    [/^Quân (Đen|Trắng|Đỏ) xác nhận đầu hàng ván này\?$/, (m, i) => [
      'Confirm resignation for ' + trColor(m[1], 0) + '?',
      '确认' + trColor(m[1], 1) + '本局认输吗？',
      trColor(m[1], 2) + ' 기권을 확인하시겠습니까?',
      trColor(m[1], 3) + 'の投了を確定しますか？'
    ][i]],
    [/^Quân (Đen|Trắng|Đỏ) muốn đầu hàng ván này\?$/, (m, i) => [
      'Does ' + trColor(m[1], 0) + ' want to resign this game?',
      trColor(m[1], 1) + '确定要认输吗？',
      trColor(m[1], 2) + '이(가) 기권하시겠습니까?',
      trColor(m[1], 3) + 'が投了しますか？'
    ][i]],

    // Password 48-hour cooldown countdown messages
    [/^Bạn vừa đổi mật khẩu gần đây\. Chỉ có thể đổi mật khẩu tiếp sau (\d+) giờ (\d+) phút nữa \(giới hạn 48 giờ\/lần\)\.$/, (m, i) => [
      'You recently changed your password. You can change it again in ' + m[1] + 'h ' + m[2] + 'm (48-hour cooldown).',
      '您近期已修改过密码，需再等待 ' + m[1] + ' 小时 ' + m[2] + ' 分钟后才可再次修改（每48小时限1次）。',
      '최근 비밀번호를 변경했습니다. ' + m[1] + '시간 ' + m[2] + '분 후에 다시 변경할 수 있습니다 (48시간 제한).',
      '最近パスワードを変更しました。次回は' + m[1] + '時間' + m[2] + '分後に変更可能です（48時間制限）。'
    ][i]],
    [/^Bạn vừa đổi mật khẩu gần đây\. Chỉ có thể đổi mật khẩu tiếp sau (\d+) giờ nữa \(giới hạn 48 giờ\/lần\)\.$/, (m, i) => [
      'You recently changed your password. You can change it again in ' + m[1] + ' hours (48-hour cooldown).',
      '您近期已修改过密码，需再等待 ' + m[1] + ' 小时后才可再次修改（每48小时限1次）。',
      '최근 비밀번호를 변경했습니다. ' + m[1] + '시간 후에 다시 변경할 수 있습니다 (48시간 제한).',
      '最近パスワードを変更しました。次回は' + m[1] + '時間後に変更可能です（48時間制限）。'
    ][i]],
    [/^Bạn vừa đổi mật khẩu gần đây\. Chỉ có thể đổi mật khẩu tiếp sau (\d+) phút nữa \(giới hạn 48 giờ\/lần\)\.$/, (m, i) => [
      'You recently changed your password. You can change it again in ' + m[1] + ' minutes (48-hour cooldown).',
      '您近期已修改过密码，需再等待 ' + m[1] + ' 分钟后才可再次修改（每48小时限1次）。',
      '최근 비밀번호를 변경했습니다. ' + m[1] + '분 후에 다시 변경할 수 있습니다 (48시간 제한).',
      '最近パスワードを変更しました。次回は' + m[1] + '分後に変更可能です（48時間制限）。'
    ][i]],
    [/^Bạn chỉ có thể đổi mật khẩu tiếp sau (\d+) giờ (\d+) phút nữa \(giới hạn 48 giờ\/lần\)\.$/, (m, i) => [
      'You can change your password again in ' + m[1] + 'h ' + m[2] + 'm (48-hour limit).',
      '距离下次可修改密码还剩 ' + m[1] + ' 小时 ' + m[2] + ' 分钟（每48小时限1次）。',
      m[1] + '시간 ' + m[2] + '분 후에 비밀번호를 다시 변경할 수 있습니다 (48시간 제한).',
      '次回のパスワード変更まであと' + m[1] + '時間' + m[2] + '分です（48時間制限）。'
    ][i]],
    [/^Bạn chỉ có thể đổi mật khẩu tiếp sau (\d+) giờ nữa \(giới hạn 48 giờ\/lần\)\.$/, (m, i) => [
      'You can change your password again in ' + m[1] + ' hours (48-hour limit).',
      '距离下次可修改密码还剩 ' + m[1] + ' 小时（每48小时限1次）。',
      m[1] + '시간 후에 비밀번호를 다시 변경할 수 있습니다 (48시간 제한).',
      '次回のパスワード変更まであと' + m[1] + '時間です（48時間制限）。'
    ][i]],
    [/^Bạn chỉ có thể đổi mật khẩu tiếp sau (\d+) phút nữa \(giới hạn 48 giờ\/lần\)\.$/, (m, i) => [
      'You can change your password again in ' + m[1] + ' minutes (48-hour limit).',
      '距离下次可修改密码还剩 ' + m[1] + ' 分钟（每48小时限1次）。',
      m[1] + '분 후에 비밀번호를 다시 변경할 수 있습니다 (48시간 제한).',
      '次回のパスワード変更まであと' + m[1] + '分です（48時間制限）。'
    ][i]],

    // Online / Friends / Invites dynamic sentences
    [/^Chào mừng trở lại, (.+)!$/, (m, i) => [
      'Welcome back, ' + m[1] + '!',
      '欢迎回来，' + m[1] + '！',
      '다시 오신 것을 환영합니다, ' + m[1] + '님!',
      'おかえりなさい、' + m[1] + 'さん！'
    ][i]],
    [/^Đăng ký thành công! Xin chào (.+)\.$/, (m, i) => [
      'Account created! Welcome, ' + m[1] + '.',
      '注册成功！欢迎您，' + m[1] + '。',
      '회원가입 완료! 환영합니다, ' + m[1] + '님.',
      '登録完了！ようこそ、' + m[1] + 'さん。'
    ][i]],
    [/^Đã gửi lời mời kết bạn tới (.+)!$/, (m, i) => [
      'Friend request sent to ' + m[1] + '!',
      '已向 ' + m[1] + ' 发送好友申请！',
      m[1] + '님에게 친구 요청을 보냈습니다!',
      m[1] + 'さんにフレンド申請を送りました！'
    ][i]],
    [/^Đã trở thành bạn bè với (.+)!$/, (m, i) => [
      'You are now friends with ' + m[1] + '!',
      '已与 ' + m[1] + ' 成为好友！',
      m[1] + '님과 친구가 되었습니다!',
      m[1] + 'さんとフレンドになりました！'
    ][i]],
    [/^Bạn và (.+) đã là bạn bè rồi!$/, (m, i) => [
      'You and ' + m[1] + ' are already friends!',
      '您和 ' + m[1] + ' 已经是好友了！',
      m[1] + '님과는 이미 친구입니다!',
      m[1] + 'さんとは既にフレンドです！'
    ][i]],
    [/^Bạn đã gửi lời mời kết bạn cho (.+) rồi\.$/, (m, i) => [
      'You already sent a friend request to ' + m[1] + '.',
      '您已向 ' + m[1] + ' 发送过好友申请。',
      m[1] + '님에게 이미 친구 요청을 보냈습니다.',
      m[1] + 'さんへは既に申請済みです。'
    ][i]],
    [/^Đã gửi lời mời đấu tới (.+)! Khi bạn ấy đồng ý, cả hai sẽ tự động vào phòng đấu\.$/, (m, i) => [
      'Match invite sent to ' + m[1] + '! Once accepted, you will both enter the room automatically.',
      '已向 ' + m[1] + ' 发送对战邀请！对方同意后双方将自动进入对局房间。',
      m[1] + '님에게 대국 초대를 보냈습니다! 수락하면 자동으로 대국방에 입장합니다.',
      m[1] + 'さんに招待を送信しました！承認されると自動で対局室に入ります。'
    ][i]],
    [/^Mời (.+) cùng thi đấu — chọn loại cờ và thông số$/, (m, i) => [
      'Invite ' + m[1] + ' — choose game and match settings',
      '邀请 ' + m[1] + ' 对战 — 请选择棋类与参数',
      m[1] + '님 초대 — 종목과 대국 설정을 선택하세요',
      m[1] + 'さんを招待 — ゲームと対局設定を選択'
    ][i]],
    [/^Đã mời (.+) đấu (.+)$/, (m, i) => [
      'Invited ' + m[1] + ' to ' + translateText(m[2], 'en'),
      '已邀请 ' + m[1] + ' 进行' + translateText(m[2], 'zh'),
      m[1] + '님에게 ' + translateText(m[2], 'ko') + ' 초대함',
      m[1] + 'さんを' + translateText(m[2], 'ja') + 'に招待中'
    ][i]],
    [/^(.+) mời bạn đấu$/, (m, i) => [
      m[1] + ' invited you to play',
      m[1] + ' 邀请您对战',
      m[1] + '님의 대국 초대',
      m[1] + 'さんからの対局招待'
    ][i]],
    [/^(.+) vừa mời bạn đấu (.+)!$/, (m, i) => [
      m[1] + ' invited you to ' + translateText(m[2], 'en') + '!',
      m[1] + ' 刚刚邀请您进行' + translateText(m[2], 'zh') + '！',
      m[1] + '님이 ' + translateText(m[2], 'ko') + ' 대국을 초대했습니다!',
      m[1] + 'さんから' + translateText(m[2], 'ja') + 'の招待が届きました！'
    ][i]],
    [/^Vào phòng đấu Online với (.+)! Bạn cầm (.+)\.$/, (m, i) => [
      'Entered Online room with ' + m[1] + '! You play ' + trColor(m[2], 0) + '.',
      '已进入与 ' + m[1] + ' 的在线房间！您执' + trColor(m[2], 1) + '。',
      m[1] + '님과의 온라인 방 입장! 내 기물: ' + trColor(m[2], 2) + '.',
      m[1] + 'さんとの対局室に入りました！あなたは' + trColor(m[2], 3) + 'です。'
    ][i]],
    [/^Trận Online với (.+)$/, (m, i) => [
      'Online match vs ' + m[1],
      '与 ' + m[1] + ' 的在线对局',
      m[1] + '님과 온라인 대국',
      m[1] + 'さんとのオンライン対局'
    ][i]],
    [/^Bạn cầm (Đen|Trắng|Đỏ|Quân Đen|Quân Trắng|Quân Đỏ)$/, (m, i) => [
      'You play ' + trColor(m[1], 0),
      '您执' + trColor(m[1], 1),
      '내 기물: ' + trColor(m[1], 2),
      'あなた: ' + trColor(m[1], 3)
    ][i]],
    [/^Lượt của đối thủ$/, (m, i) => [
      "Opponent's turn",
      '等待对手走棋',
      '상대 차례',
      '相手の手番'
    ][i]],
    [/^Đang chờ đồng ý\.\.\.$/, (m, i) => [
      'Waiting for response...',
      '等待对方同意...',
      '수락 대기 중...',
      '承認待ち...'
    ][i]],
    [/^Đang chờ chấp nhận · (.+)$/, (m, i) => [
      'Pending · ' + m[1],
      '等待接受 · ' + m[1],
      '수락 대기 중 · ' + m[1],
      '承認待ち・' + m[1]
    ][i]],
    [/^Không tìm thấy hồ sơ tài khoản Mix-chess cho email "([^"]+)"\. .*$/, (m, i) => [
      'No Mix-chess profile found for "' + m[1] + '". Check the email and ask them to sign in once to sync their profile.',
      '未找到邮箱 "' + m[1] + '" 对应的 Mix-chess 档案。请核对邮箱并请对方重新登录一次以同步档案。',
      '"' + m[1] + '" 이메일의 Mix-chess 프로필을 찾을 수 없습니다. 이메일을 확인하고 상대방이 한 번 다시 로그인하도록 안내하세요.',
      '"' + m[1] + '" のプロフィールが見つかりません。メールを確認し、相手に一度再ログインしてもらってください。'
    ][i]],
    [/^Kết nối Cloud Firestore quá thời gian.*$/, (m, i) => [
      'Cloud Firestore timed out. Check that Firestore Database is created and reachable in Firebase Console.',
      '连接 Cloud Firestore 超时。请检查 Firebase Console 中的 Firestore Database 是否已创建且网络畅通。',
      'Cloud Firestore 연결 시간이 초과되었습니다. Firebase Console에서 Firestore Database 생성 여부를 확인하세요.',
      'Cloud Firestoreへの接続がタイムアウトしました。Firebase ConsoleでFirestore設定を確認してください。'
    ][i]],
    [/^Dự án Firebase "mix-chess" chưa tạo Cloud Firestore.*$/, (m, i) => [
      'Cloud Firestore Database is not yet created in Firebase project "mix-chess". Create (default) and publish firestore.rules.',
      'Firebase 项目 "mix-chess" 尚未创建 Cloud Firestore 数据库。请创建 (default) 并发布 firestore.rules。',
      '"mix-chess" Firebase 프로젝트에 Cloud Firestore가 아직 생성되지 않았습니다.',
      'Firebaseプロジェクト「mix-chess」にCloud Firestoreが未作成です。'
    ][i]],
    [/^Cloud Firestore chưa cấp quyền truy cập.*$/, (m, i) => [
      'Cloud Firestore permission denied. Please paste firestore.rules in Firebase Console → Firestore → Rules and click Publish.',
      'Cloud Firestore 权限不足。请在 Firebase Console → Firestore → Rules 中粘贴 firestore.rules 并发布。',
      'Cloud Firestore 접근 권한이 없습니다. Firebase Console에서 firestore.rules를 게시하세요.',
      'Cloud Firestoreの権限エラーです。Firebase Consoleでfirestore.rulesを公開してください。'
    ][i]],
    [/^(.+) bắt (\d+) tù binh!$/, (m, i) => [
      trColor(m[1], 0) + ' captured ' + m[2] + ' stones!',
      trColor(m[1], 1) + '提掉 ' + m[2] + ' 子！',
      trColor(m[1], 2) + '이(가) ' + m[2] + '점을 따냈습니다!',
      trColor(m[1], 3) + 'が' + m[2] + '子取りました！'
    ][i]],
    [/^(.+) vừa bỏ lượt$/, (m, i) => [
      trColor(m[1], 0) + ' passed',
      trColor(m[1], 1) + '停一手',
      trColor(m[1], 2) + ' 패스',
      trColor(m[1], 3) + 'がパス'
    ][i]],
    [/^Nhấn "Tiếp tục" để chơi tiếp · Lượt (.+)$/, (m, i) => [
      'Click "Resume" to continue · ' + trColor(m[1], 0) + "'s turn",
      '点击“继续”恢复对局 · 轮到' + trColor(m[1], 1),
      '"계속"을 눌러 재개 · ' + trColor(m[1], 2) + ' 차례',
      '「再開」を押して続行・' + trColor(m[1], 3) + 'の手番'
    ][i]],
    [/^Đấu Bot ([★☆]+)$/, (m, i) => [
      'vs Bot ' + m[1],
      '对战人机 ' + m[1],
      '봇 ' + m[1] + ' 대전',
      'Bot ' + m[1] + ' 対戦'
    ][i]],
    [/^Trình độ (.+)$/, (m, i) => [
      'Level: ' + translateText(m[1], 'en'),
      '难度：' + translateText(m[1], 'zh'),
      '난이도: ' + translateText(m[1], 'ko'),
      'レベル：' + translateText(m[1], 'ja')
    ][i]],
    [/^(Cờ Vây|Cờ Đam|Cờ Tướng|Cờ Caro) (19×19|13×13|9×9|21×21|10×10|8×8|9×10)(.*)$/, (m, i) => {
      const rest = m[3] ? translateText(m[3].trim(), SUPPORTED[i + 1]) : '';
      return trGameShort(m[1], i) + ' ' + m[2] + (rest ? ' ' + rest : '');
    }],
    [/^\(Nhật\)$/, (m, i) => ['(Japanese)', '（日本规则）', '(일본)', '（日本）'][i]],
    [/^\(TQ\)$/, (m, i) => ['(Chinese)', '（中国规则）', '(중국)', '（中国）'][i]],
    [/^Đã kết thúc \(đã lưu tạm\)$/, (m, i) => ['Finished (saved locally)', '已结束（已本地暂存）', '종료됨 (로컬 저장)', '終了（ローカル保存済）'][i]],
    [/^(.+) đã kết thúc \(đã lưu tạm\)$/, (m, i) => [
      translateText(m[1], 'en') + ' finished (saved locally)',
      translateText(m[1], 'zh') + '已结束（已本地暂存）',
      translateText(m[1], 'ko') + ' 종료됨 (로컬 저장)',
      translateText(m[1], 'ja') + ' 終了（ローカル保存済）'
    ][i]],
    // Dynamic 10-character room code patterns
    [/^(\d+)\/10 ký tự · (.+)$/, (m, i) => [
      m[1] + '/10 chars · ' + translateText(m[2], 'en'),
      m[1] + '/10 位 · ' + translateText(m[2], 'zh'),
      m[1] + '/10자 · ' + translateText(m[2], 'ko'),
      m[1] + '/10桁 · ' + translateText(m[2], 'ja')
    ][i]],
    [/^Mã:\s*([A-Z0-9]{10})\s*·\s*(.+)$/, (m, i) => [
      'Code: ' + m[1] + ' · ' + translateText(m[2], 'en'),
      '房间码：' + m[1] + ' · ' + translateText(m[2], 'zh'),
      '코드: ' + m[1] + ' · ' + translateText(m[2], 'ko'),
      'コード: ' + m[1] + ' · ' + translateText(m[2], 'ja')
    ][i]],
    [/^Đã tạo phòng mã ([A-Z0-9]{10})! (.+)$/, (m, i) => [
      'Created room ' + m[1] + '! ' + translateText(m[2], 'en'),
      '已创建房间 ' + m[1] + '！' + translateText(m[2], 'zh'),
      '방 ' + m[1] + ' 생성 완료! ' + translateText(m[2], 'ko'),
      'ルーム ' + m[1] + ' を作成しました！' + translateText(m[2], 'ja')
    ][i]],
    [/^Mã phòng "([A-Z0-9]{10})" đang hoạt động\. Vui lòng chọn mã khác\.$/, (m, i) => [
      'Room code "' + m[1] + '" is already in use. Please choose another.',
      '房间码“' + m[1] + '”正在使用中，请换一个。',
      '방 코드 "' + m[1] + '"는 이미 사용 중입니다.',
      'コード「' + m[1] + '」は使用中です。別のコードをお選びください。'
    ][i]],
    [/^Không tìm thấy phòng đấu với mã "([A-Z0-9]{10})"\.$/, (m, i) => [
      'No match room found for code "' + m[1] + '".',
      '未找到房间码为“' + m[1] + '”的房间。',
      '코드 "' + m[1] + '"에 해당하는 방이 없습니다.',
      'コード「' + m[1] + '」の部屋が見つかりません。'
    ][i]],
    [/^Lượt:\s*(☗ Sente \(Đen\)|☖ Gote \(Trắng\))\s*·\s*Nước (\d+)$/, (m, i) => [
      'Turn: ' + translateText(m[1], 'en') + ' · Move ' + m[2],
      '回合：' + translateText(m[1], 'zh') + ' · 第 ' + m[2] + ' 手',
      '차례: ' + translateText(m[1], 'ko') + ' · ' + m[2] + '수',
      '手番：' + translateText(m[1], 'ja') + ' · ' + m[2] + '手目'
    ][i]],
    [/^Lượt:\s*(☗ Sente \(Đen\)|☖ Gote \(Trắng\))\s*·\s*CHIẾU TƯỚNG!$/, (m, i) => [
      'Turn: ' + translateText(m[1], 'en') + ' · CHECK!',
      '回合：' + translateText(m[1], 'zh') + ' · 将军！',
      '차례: ' + translateText(m[1], 'ko') + ' · 장군!',
      '手番：' + translateText(m[1], 'ja') + ' · 王手！'
    ][i]],
    [/^Chiếu hết \(詰み\)!\s*(Sente \(☗\)|Gote \(☖\))\s*thắng!$/, (m, i) => [
      'Checkmate (詰み)! ' + m[1] + ' wins!',
      '将死（詰み）！' + m[1] + ' 胜！',
      '체크메이트(詰み)! ' + m[1] + ' 승리!',
      '詰み！' + m[1] + ' の勝ち！'
    ][i]],
    [/^(Sente \(☗\)|Gote \(☖\)) thắng do đối thủ đầu hàng!$/, (m, i) => [
      m[1] + ' wins by resignation!',
      m[1] + ' 因对手认输获胜！',
      m[1] + ' 기권승!',
      m[1] + ' 投了勝ち！'
    ][i]],
    [/^(Sente \(☗\)|Gote \(☖\)) thắng do hết thời gian!$/, (m, i) => [
      m[1] + ' wins on time!',
      m[1] + ' 因对手超时获胜！',
      m[1] + ' 시간승!',
      m[1] + ' 時間切れ勝ち！'
    ][i]],
    [/^(Sente \(☗\)|Gote \(☖\)) thắng!$/, (m, i) => [
      m[1] + ' wins!',
      m[1] + ' 获胜！',
      m[1] + ' 승리!',
      m[1] + ' の勝ち！'
    ][i]],
    [/^(\d+) phòng$/, (m, i) => [
      m[1] + ' room' + (m[1] === '1' ? '' : 's'),
      m[1] + ' 个房间',
      m[1] + '개 방',
      m[1] + ' 部屋'
    ][i]],
    [/^Chủ phòng:\s*(.+)$/, (m, i) => [
      'Host: ' + m[1],
      '房主：' + m[1],
      '방장: ' + m[1],
      'ホスト: ' + m[1]
    ][i]],
    [/^(.+) \(Phòng của bạn\)$/, (m, i) => [
      translateText(m[1], 'en') + ' (Your room)',
      translateText(m[1], 'zh') + '（你的房间）',
      translateText(m[1], 'ko') + ' (내 방)',
      translateText(m[1], 'ja') + '（あなたの部屋）'
    ][i]],
    [/^Đã sao chép mã(?: phòng)?:\s*([A-Z0-9]+)$/, (m, i) => [
      'Copied room code: ' + m[1],
      '已复制房间码：' + m[1],
      '방 코드 복사됨: ' + m[1],
      'コードをコピーしました: ' + m[1]
    ][i]],
    [/^Đã tạo phòng Shogi mã:\s*([A-Z0-9]+)$/, (m, i) => [
      'Created Shogi room code: ' + m[1],
      '已创建将棋房间码：' + m[1],
      '쇼기 방 코드 생성됨: ' + m[1],
      '将棋ルーム作成: ' + m[1]
    ][i]],
    [/^(.+) đã vào phòng — nhấn "Xác nhận đấu"!$/, (m, i) => [
      m[1] + ' joined — click "Confirm Match"!',
      m[1] + ' 已加入 — 请点击“确认开战”！',
      m[1] + '님이 입장했습니다 — "대국 확인"을 누르세요!',
      m[1] + ' さんが入室 —「対局確認」を押してください！'
    ][i]],
    [/^Đã xác nhận! Đang chờ (.+) xác nhận đấu\.\.\.$/, (m, i) => [
      'Confirmed! Waiting for ' + m[1] + ' to confirm...',
      '已确认！等待 ' + m[1] + ' 确认开战...',
      '확인 완료! ' + m[1] + '님의 확인을 기다리는 중...',
      '確認しました！' + m[1] + ' さんの確認待ち...'
    ][i]],
    [/^(.+) đã vào phòng! Hãy nhấn "Xác nhận đấu"\.$/, (m, i) => [
      m[1] + ' joined! Click "Confirm Match".',
      m[1] + ' 已加入！请点击“确认开战”。',
      m[1] + '님이 입장했습니다! "대국 확인"을 누르세요.',
      m[1] + ' さんが入室しました！「対局確認」を押してください。'
    ][i]],
    [/^Công khai\s*·\s*(.+)$/, (m, i) => [
      'Public · ' + translateText(m[1], 'en'),
      '公开 · ' + translateText(m[1], 'zh'),
      '공개 · ' + translateText(m[1], 'ko'),
      '公開 · ' + translateText(m[1], 'ja')
    ][i]],
    [/^Đã kích (.+) ra khỏi phòng\.$/, (m, i) => [
      'Kicked ' + m[1] + ' from the room.',
      '已将 ' + m[1] + ' 踢出房间。',
      m[1] + '님을 방에서 강퇴했습니다.',
      m[1] + ' さんをルームからキックしました。'
    ][i]],
    [/^Đã chặn (.+) khỏi phòng đấu\.$/, (m, i) => [
      'Blocked ' + m[1] + ' from the room.',
      '已拉黑 ' + m[1] + '。',
      m[1] + '님을 방에서 차단했습니다.',
      m[1] + ' さんをルームからブロックしました。'
    ][i]]
  ];

  // =========================================================================
  // 3. Complete Native HTML Translations for the 5 Detailed Rules Tabs
  // =========================================================================
  const RULES_HTML = {
    en: {
      japanese: `
        <div class="rule-callout">
          <strong>Japanese Rules (Territory Scoring):</strong>
          Score is based on <strong>empty intersections surrounded (Territory)</strong> plus <strong>enemy prisoners captured</strong>. White receives <strong>+6.5 Komi</strong> for moving second.
        </div>
        <div class="help-block">
          <h3>1. Scoring Formula</h3>
          <ul class="formula-list">
            <li><strong>Black Total</strong> = Surrounded Territory + White Prisoners captured + Dead White stones at game end.</li>
            <li><strong>White Total</strong> = Surrounded Territory + Black Prisoners captured + Dead Black stones at game end + <code>Komi (6.5)</code>.</li>
          </ul>
          <p class="rule-note"><strong>Important:</strong> Playing extra stones inside your own territory reduces your empty territory by 1 point without gaining points, so avoid unnecessary moves inside your own territory.</p>
        </div>
        <div class="help-block">
          <h3>2. Dead Stones &amp; Prisoners</h3>
          <p>After both players pass consecutively, the match enters <strong>Scoring Mode</strong>. Click any dead stone group to mark it; each marked enemy stone gives <strong>+2 points</strong> (+1 prisoner and +1 empty territory).</p>
        </div>
        <div class="help-block">
          <h3>3. Simple Ko &amp; Seki</h3>
          <ul>
            <li><strong>Simple Ko:</strong> You cannot immediately recapture a single stone to repeat the immediately preceding board position; you must play elsewhere first.</li>
            <li><strong>Seki (Mutual Life):</strong> Empty intersections inside a Seki count as 0 points for both sides.</li>
          </ul>
        </div>`,
      chinese: `
        <div class="rule-callout">
          <strong>Chinese Rules (Area Scoring):</strong>
          Score is based on <strong>surrounded Territory</strong> plus <strong>your own living stones on the board</strong>. Prisoners are not counted separately. White receives <strong>+7.5 Komi</strong>.
        </div>
        <div class="help-block">
          <h3>1. Scoring Formula</h3>
          <ul class="formula-list">
            <li><strong>Black Total</strong> = Black Territory + Living Black Stones on the board.</li>
            <li><strong>White Total</strong> = White Territory + Living White Stones on the board + <code>Komi (7.5)</code>.</li>
          </ul>
          <p class="rule-note"><strong>Advantage:</strong> Playing inside your own territory does not lose a point because replacing 1 territory with 1 living stone keeps the total identical.</p>
        </div>
        <div class="help-block">
          <h3>2. Positional Superko &amp; Dame</h3>
          <ul>
            <li><strong>Positional Superko:</strong> Stricter than Simple Ko — no move may recreate <strong>any board position that previously occurred</strong> in the game.</li>
            <li><strong>Filling Neutral Points (Dame):</strong> Every Dame stone you place adds <code>+1 point</code> to your living stones, so fill all Dame before passing!</li>
          </ul>
        </div>`,
      basics: `
        <div class="help-block">
          <h3>1. Core Go Rules</h3>
          <ul>
            <li><strong>Place on Intersections:</strong> Players alternate placing Black and White stones on grid intersections. Stones never move once placed; they are only removed when captured.</li>
            <li><strong>Liberties &amp; Capturing:</strong> Adjacent empty intersections are <em>Liberties</em>. Connected same-color stones share liberties. A group with <code>0</code> liberties is captured immediately.</li>
            <li><strong>No Suicide:</strong> You cannot play where your own group has <code>0</code> liberties unless that move captures enemy stones.</li>
            <li><strong>Two-Eye Life:</strong> A group with at least two separate true eyes can never be captured.</li>
            <li><strong>Handicap:</strong> Black may start with <code>2–9</code> stones on star points (Hoshi); White moves first with reduced Komi (typically <code>0.5</code>).</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. Japanese vs. Chinese Rules Comparison</h3>
          <div class="rules-table-wrap">
            <table class="rules-table">
              <thead><tr><th>Rule</th><th>Japanese Rules</th><th>Chinese Rules</th></tr></thead>
              <tbody>
                <tr><td>Scoring Method</td><td>Territory + Prisoners</td><td>Territory + Living Stones</td></tr>
                <tr><td>Standard Komi</td><td>6.5 points</td><td>7.5 points</td></tr>
                <tr><td>Repetition Rule</td><td>Simple Ko</td><td>Positional Superko</td></tr>
                <tr><td>Playing inside own territory</td><td>Loses 1 point</td><td>No score change</td></tr>
                <tr><td>Filling Dame</td><td>Not needed</td><td>Worth +1 point each</td></tr>
              </tbody>
            </table>
          </div>
        </div>`,
      checkers: `
        <div class="rule-callout">
          <strong>Standard Checkers / Draughts:</strong>
          Pieces move and capture diagonally on <strong>dark squares only</strong>. Supports both official standards: <strong>International 10×10 (FMJD)</strong> and <strong>English/US 8×8</strong>.
        </div>
        <div class="help-block">
          <h3>1. International Draughts 10×10 (FMJD)</h3>
          <ul>
            <li><strong>Board &amp; Pieces:</strong> <code>10×10</code> board (50 dark squares), <code>20</code> pieces per side. <strong>White moves first</strong>.</li>
            <li><strong>Men:</strong> Move 1 square diagonally forward; capture diagonally <strong>both forward and backward</strong>.</li>
            <li><strong>Majority Capture Rule:</strong> Capturing is mandatory, and when multiple capture paths exist, you <strong>must choose the sequence capturing the most pieces</strong>.</li>
            <li><strong>Multi-Jump &amp; Flying King:</strong> Continue jumping in the same turn if possible. A man promotes to a <strong>Flying King</strong> only by <em>stopping</em> on the far rank. Flying Kings slide and capture across any diagonal distance.</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. Standard Checkers 8×8 (English/US)</h3>
          <ul>
            <li><strong>Board &amp; Pieces:</strong> <code>8×8</code> board (32 dark squares), <code>12</code> pieces per side. <strong>Black moves first</strong>.</li>
            <li><strong>Men &amp; Kings:</strong> Men move and capture diagonally forward only (mandatory capture). Reaching the last row promotes immediately and ends the turn. Kings move and capture 1 square in all 4 diagonal directions.</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>3. Win &amp; Draw Conditions</h3>
          <ul>
            <li><strong>Win:</strong> Capture all opponent pieces or leave the opponent with no legal moves.</li>
            <li><strong>Draw:</strong> 3-fold repetition, 25 consecutive king-only non-capturing moves, or mutual agreement.</li>
          </ul>
        </div>`,
      xiangqi: `
        <div class="rule-callout">
          <strong>Xiangqi (Chinese Chess — Standard WXF Rules):</strong>
          Played on a <code>9×10</code> intersection grid divided by the River (<em>Chu River – Han Border</em>). <strong>Red moves first</strong>, Black moves second.
        </div>
        <div class="help-block">
          <h3>1. Movement of the 7 Piece Types</h3>
          <ul>
            <li><strong>General / King (帥 / 將):</strong> Moves 1 step orthogonally strictly inside the <code>3×3</code> Palace.</li>
            <li><strong>Advisor (仕 / 士):</strong> Moves 1 step diagonally strictly inside the Palace.</li>
            <li><strong>Elephant (相 / 象):</strong> Moves exactly 2 points diagonally, <strong>cannot cross the River</strong>, and is blocked if a piece occupies the midpoint (<em>blocking the elephant's eye</em>).</li>
            <li><strong>Chariot / Rook (俥 / 車):</strong> Moves any unobstructed distance horizontally or vertically.</li>
            <li><strong>Horse / Knight (傌 / 馬):</strong> Moves 1 step orthogonally then 1 step diagonally; blocked if any piece occupies the adjacent orthogonal point (<em>hobbling the horse's leg</em>).</li>
            <li><strong>Cannon (炮 / 砲):</strong> Slides orthogonally like a Rook when not capturing; to capture, it <strong>must jump over exactly 1 intervening piece (screen)</strong>.</li>
            <li><strong>Soldier / Pawn (兵 / 卒):</strong> Moves 1 step forward before crossing the River; after crossing, may move 1 step forward or sideways (never backward).</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. Flying General, Checkmate &amp; Stalemate</h3>
          <ul>
            <li><strong>No Flying General:</strong> The two Generals may never face each other on the same file without any intervening piece.</li>
            <li><strong>Checkmate (Win):</strong> Threatening the enemy General with no legal escape wins immediately.</li>
            <li><strong>Stalemate = Loss:</strong> Unlike Western chess, having <strong>no legal moves</strong> (even when not in check) is a <strong>loss</strong> in Xiangqi.</li>
            <li><strong>Draw:</strong> 3-fold repetition, 60 moves (120 plies) without a capture, insufficient attacking material, or mutual agreement.</li>
          </ul>
        </div>`,
      caro: `
        <div class="rule-callout">
          <strong>Caro / Gomoku (9×9, 13×13, 19×19, 21×21):</strong>
          Two players alternate placing <strong>X (Red — first)</strong> and <strong>O (Blue — second)</strong> on empty squares.
        </div>
        <div class="help-block">
          <h3>1. Two Official Rulesets</h3>
          <ul>
            <li><strong>Vietnamese Caro (Open-Ends):</strong> Form <code>5</code> in a row horizontally, vertically, or diagonally <strong>without being blocked at both ends by opponent marks</strong> to win immediately.</li>
            <li><strong>International Gomoku (Free 5):</strong> First player to form <code>5</code> or more consecutive marks in any direction wins immediately.</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. Board Sizes &amp; Draw</h3>
          <ul>
            <li><strong>4 sizes:</strong> <code>9×9</code> (quick), <code>13×13</code> (medium), <code>19×19</code> (standard), and <code>21×21</code> (large).</li>
            <li><strong>Draw:</strong> When the board fills completely with no winner, or by mutual agreement.</li>
          </ul>
        </div>`,
      commander: `
        <div class="rule-callout">
          <strong>Commander Chess (Cờ Tư Lệnh — Col. Nguyễn Quý Hải):</strong>
          Played on an <code>11×12</code> tactical map with a <strong>Sea Zone</strong> (left 3 files), <strong>Land</strong> (right 8 files), and a <strong>River</strong> with <strong>2 fords</strong>. Each side commands <strong>19 units</strong> (11 branches); <strong>Red moves first</strong>.
        </div>
        <div class="help-block">
          <h3>1. Movement of the 11 Branches</h3>
          <ul>
            <li><strong>Commander (<code>★</code>):</strong> Slides any orthogonal distance on land, but <strong>captures only at distance 1</strong>. Commanders cannot face each other unobstructed.</li>
            <li><strong>Headquarters (<code>SH</code>):</strong> Immobile fortification.</li>
            <li><strong>Infantry (<code>BB</code>) &amp; Engineer (<code>CB</code>):</strong> 1 step orthogonally. Engineers bridge the river for allied heavy units.</li>
            <li><strong>Militia (<code>DQ</code>):</strong> 1 step in all 8 directions.</li>
            <li><strong>Tank (<code>XT</code>):</strong> 1–2 steps orthogonally; crosses the river anywhere.</li>
            <li><strong>Artillery (<code>PB</code>):</strong> 1–3 steps in 8 directions; <strong>fires over obstacles</strong> (stay-in-place bombardment onto sea/across river).</li>
            <li><strong>Anti-Aircraft (<code>CX</code>):</strong> 1 step orthogonally; projects a 1-step Air Defense zone.</li>
            <li><strong>Missile (<code>TLử</code>):</strong> 2 steps orthogonally or 1 diagonally; fires over obstacles and projects Air Defense.</li>
            <li><strong>Air Force (<code>KQ</code>):</strong> Flies 1–4 steps in 8 directions over all terrain (blocked by enemy AA/Missile/Navy defense zones).</li>
            <li><strong>Navy (<code>HQ</code>):</strong> Moves 1–4 steps on sea/coast (files 0–2) and <strong>bombards inland targets up to 3 steps</strong> while staying on water.</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. Heroic Promotion &amp; Victory</h3>
          <ul>
            <li><strong>Heroic Unit (★ badge):</strong> Any unit that checks the enemy Commander promotes to Heroic, gaining <code>+1</code> range (and diagonal mobility for Infantry/Engineer/AA).</li>
            <li><strong>Victory:</strong> Capture or checkmate the enemy Commander, or leave the opponent with no legal moves.</li>
          </ul>
        </div>`,
      chess: `
        <div class="rule-callout">
          <strong>International Chess (FIDE Standard 8×8):</strong>
          Each player commands <strong>16 pieces</strong> (1 King, 1 Queen, 2 Rooks, 2 Bishops, 2 Knights, 8 Pawns). <strong>White always moves first</strong>.
        </div>
        <div class="help-block">
          <h3>1. How the 6 Pieces Move</h3>
          <ul>
            <li><strong>King:</strong> 1 square in any of the 8 directions; cannot move onto an attacked square.</li>
            <li><strong>Queen:</strong> Any unobstructed distance horizontally, vertically, or diagonally.</li>
            <li><strong>Rook:</strong> Any unobstructed distance horizontally or vertically.</li>
            <li><strong>Bishop:</strong> Any unobstructed distance diagonally.</li>
            <li><strong>Knight:</strong> Moves in an <code>L</code>-shape (2+1 squares) and is the only piece that jumps over other pieces.</li>
            <li><strong>Pawn:</strong> Advances 1 square forward (or 2 squares from its starting rank if unobstructed) and captures 1 square diagonally forward.</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. Special Moves &amp; Endgames</h3>
          <ul>
            <li><strong>Castling (<code>O-O</code> / <code>O-O-O</code>):</strong> King shifts 2 squares toward an unmoved Rook and the Rook jumps across — requires empty path, unmoved King &amp; Rook, and no check on start, transit, or destination squares.</li>
            <li><strong>En Passant &amp; Promotion:</strong> Capture an enemy pawn immediately after its 2-square advance; promote any pawn reaching the last rank to <strong>Queen, Rook, Bishop, or Knight</strong>.</li>
            <li><strong>Checkmate &amp; Draws:</strong> Win by checkmate. Draw by <strong>Stalemate</strong>, threefold repetition, 50-move rule, insufficient material, or agreement.</li>
          </ul>
        </div>`
    },

    zh: {
      japanese: `
        <div class="rule-callout">
          <strong>日本规则（数目法）：</strong>
          胜负以<strong>围住的空交叉点（目数）</strong>加上<strong>提掉的对方死子</strong>计算。白棋后手贴 <strong>6.5 目</strong>。
        </div>
        <div class="help-block">
          <h3>1. 计分公式</h3>
          <ul class="formula-list">
            <li><strong>黑方总分</strong> = 黑空 + 局中提白子 + 终局白方死子。</li>
            <li><strong>白方总分</strong> = 白空 + 局中提黑子 + 终局黑方死子 + <code>贴目 (6.5)</code>。</li>
          </ul>
          <p class="rule-note"><strong>注意：</strong>在自己空中多下一子会减少 1 目空，应避免无意义的己方填子。</p>
        </div>
        <div class="help-block">
          <h3>2. 终局死子与点目</h3>
          <p>双方连续停手后进入<strong>点目模式</strong>。点击死子棋串标记；每颗对方死子相当于 <strong>2 目</strong>优势（1目提子 + 1目空）。</p>
        </div>
        <div class="help-block">
          <h3>3. 打劫与双活</h3>
          <ul>
            <li><strong>单劫（Simple Ko）：</strong>提一子后对方不能立刻提回恢复上一步局面，必须先寻劫材。</li>
            <li><strong>双活（Seki）：</strong>双活内部的公气双方均不计目。</li>
          </ul>
        </div>`,
      chinese: `
        <div class="rule-callout">
          <strong>中国规则（数子法）：</strong>
          胜负以<strong>围住的空点</strong>加上<strong>盘面己方活子数</strong>计算，不单独计提子。白棋后手贴 <strong>7.5 目（3¾子）</strong>。
        </div>
        <div class="help-block">
          <h3>1. 计分公式</h3>
          <ul class="formula-list">
            <li><strong>黑方总分</strong> = 黑空 + 盘面黑方活子数。</li>
            <li><strong>白方总分</strong> = 白空 + 盘面白方活子数 + <code>贴目 (7.5)</code>。</li>
          </ul>
          <p class="rule-note"><strong>特点：</strong>在自己空中补棋不亏目（空减1、活子加1，总数不变）。</p>
        </div>
        <div class="help-block">
          <h3>2. 全局同形禁手与收单官</h3>
          <ul>
            <li><strong>全局同形禁手（Superko）：</strong>禁止任何导致全盘局面与此前任一局面完全重复的着法。</li>
            <li><strong>填单官（Dame）：</strong>每填一颗单官均可增加 <code>+1</code> 活子，终局前应将单官收完！</li>
          </ul>
        </div>`,
      basics: `
        <div class="help-block">
          <h3>1. 围棋核心规则</h3>
          <ul>
            <li><strong>落子于交叉点：</strong>黑白双方轮流落子，落子无悔不移动，无气即被提走。</li>
            <li><strong>气与提子：</strong>紧邻棋子的空白交叉点称为<em>气</em>，相连同色棋子共享气；气数为 <code>0</code> 时整块被提。</li>
            <li><strong>禁自杀：</strong>禁止落入无气之点，除非该手可立即提走对方棋子。</li>
            <li><strong>两眼活棋：</strong>拥有两个独立真眼的棋块永远不会被吃。</li>
            <li><strong>让子：</strong>黑方可在星位预先放置 <code>2–9</code> 颗让子，白方先行。</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 日本规则 vs 中国规则对比</h3>
          <div class="rules-table-wrap">
            <table class="rules-table">
              <thead><tr><th>项目</th><th>日本规则</th><th>中国规则</th></tr></thead>
              <tbody>
                <tr><td>计分方式</td><td>空 + 提子</td><td>空 + 活子</td></tr>
                <tr><td>标准贴目</td><td>6.5 目</td><td>7.5 目</td></tr>
                <tr><td>循环禁手</td><td>单劫</td><td>全局同形禁手</td></tr>
                <tr><td>己方空中补棋</td><td>亏 1 目</td><td>不变</td></tr>
                <tr><td>收单官</td><td>不影响</td><td>每手 +1 分</td></tr>
              </tbody>
            </table>
          </div>
        </div>`,
      checkers: `
        <div class="rule-callout">
          <strong>国际跳棋（标准规则）：</strong>
          棋子仅在<strong>深色格子</strong>上斜走斜吃。完整支持 <strong>10×10 国际规则（FMJD）</strong> 与 <strong>8×8 英美规则</strong>。
        </div>
        <div class="help-block">
          <h3>1. 国际跳棋 10×10（FMJD 标准）</h3>
          <ul>
            <li><strong>棋盘与开局：</strong><code>10×10</code> 棋盘，每方 <code>20</code> 子，<strong>白方先行</strong>。</li>
            <li><strong>普通兵：</strong>向前斜走 1 格；吃子时可<strong>向前或向后</strong>斜跳吃子。</li>
            <li><strong>有吃必吃与吃多优先：</strong>能吃必吃；若有多条吃子路线，<strong>必须选择吃子最多的路线</strong>。</li>
            <li><strong>连跳与飞王：</strong>连续可吃须一次跳完。兵只有<strong>停在底线</strong>才升格为飞王，飞王可四向斜线远距离滑行与吃子。</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 标准跳棋 8×8（英美规则）</h3>
          <ul>
            <li><strong>棋盘与开局：</strong><code>8×8</code> 棋盘，每方 <code>12</code> 子，<strong>黑方先行</strong>。</li>
            <li><strong>兵与王：</strong>兵仅可向前斜走斜吃（有吃必吃）；触底立刻升王并结束回合。王可向四个斜向走吃 1 格。</li>
          </ul>
        </div>`,
      xiangqi: `
        <div class="rule-callout">
          <strong>中国象棋（世界象棋联合会 WXF 标准规则）：</strong>
          在 <code>9×10</code> 交叉点棋盘上进行，中隔<strong>楚河汉界</strong>。<strong>红方先行</strong>，黑方后行。
        </div>
        <div class="help-block">
          <h3>1. 七大兵种走法</h3>
          <ul>
            <li><strong>帅 / 将：</strong>每次直走 1 格，不可离开 <code>3×3</code> 九宫。</li>
            <li><strong>仕 / 士：</strong>每次斜走 1 格，仅限九宫内。</li>
            <li><strong>相 / 象：</strong>走“田”字对角，<strong>不可过河</strong>，田心有子则<em>塞象眼</em>不可走。</li>
            <li><strong>俥 / 車：</strong>横竖直线任意格，无阻挡即可通行吃子。</li>
            <li><strong>傌 / 馬：</strong>走“日”字，直行邻格有子则<em>蹩马腿</em>不可跳。</li>
            <li><strong>炮 / 砲：</strong>不吃子时同车直行；吃子时<strong>必须隔恰好 1 枚棋子（炮架）</strong>翻山打子。</li>
            <li><strong>兵 / 卒：</strong>过河前只进不退；过河后可向前或左右横走 1 格，永不后退。</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 将帅照面、绝杀与困毙</h3>
          <ul>
            <li><strong>禁止将帅照面：</strong>红帅与黑将不可在同一纵线直接相对而中间无子。</li>
            <li><strong>绝杀（胜）：</strong>将军且对方无任何应着即胜。</li>
            <li><strong>困毙判负：</strong>轮到一方走棋却无任何合法着法（即使未被将军）即<strong>判负</strong>。</li>
            <li><strong>和棋：</strong>三次重复局面、连续 60 回合（120步）无吃子、双方均无进攻子力或协议和棋。</li>
          </ul>
        </div>`,
      caro: `
        <div class="rule-callout">
          <strong>五子棋 / 越南 Caro（9×9、13×13、19×19、21×21）：</strong>
          双方轮流在空白格中落子：<strong>X（红方先手）</strong> 与 <strong>O（蓝方后手）</strong>。
        </div>
        <div class="help-block">
          <h3>1. 两种规则模式</h3>
          <ul>
            <li><strong>越南 Caro（双头堵不算赢）：</strong>横、竖、斜任意方向连成 <code>5</code> 子且<strong>未被对方两头同时堵死</strong>即获胜。</li>
            <li><strong>国际五子棋（自由五连）：</strong>任意方向率先连成 <code>5</code> 子或以上即获胜。</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 棋盘尺寸与和棋</h3>
          <ul>
            <li><strong>4 种棋盘：</strong><code>9×9</code>（快棋）、<code>13×13</code>（中盘）、<code>19×19</code>（标准）、<code>21×21</code>（大盘）。</li>
            <li><strong>和棋：</strong>棋盘下满无胜者或双方协议和棋。</li>
          </ul>
        </div>`,
      commander: `
        <div class="rule-callout">
          <strong>越南司令棋（Cờ Tư Lệnh）：</strong>
          在 <code>11×12</code> 战区棋盘上进行，含左侧<strong>海域</strong>（3列）、<strong>陆地</strong>（8列）及带<strong>2座浅滩</strong>的河流。每方 <strong>19 枚棋子</strong>（11兵种），<strong>红方先行</strong>。
        </div>
        <div class="help-block">
          <h3>1. 11 大兵种简明规则</h3>
          <ul>
            <li><strong>司令（<code>★</code>）：</strong>陆地直走任意格，但仅可在 1 格内吃子；禁止两司令照面。</li>
            <li><strong>指挥部（<code>SH</code>）：</strong>固定工事，不可移动。</li>
            <li><strong>步兵（<code>BB</code>）与工兵（<code>CB</code>）：</strong>直走 1 格；工兵可在河岸为己方重武器架桥渡河。</li>
            <li><strong>民兵（<code>DQ</code>）：</strong>八向走吃 1 格。<strong>坦克（<code>XT</code>）：</strong>直走吃 1–2 格。</li>
            <li><strong>炮兵（<code>PB</code>）：</strong>八向 1–3 格，可越障轰击。<strong>高炮（<code>CX</code>）：</strong>直走 1 格并建立 1 格防空圈。</li>
            <li><strong>导弹（<code>TLử</code>）：</strong>直 2 格/斜 1 格，越障打击并防空。</li>
            <li><strong>空军（<code>KQ</code>）：</strong>八向飞行 1–4 格，飞越地形与障碍（避开敌防空火力圈）。</li>
            <li><strong>海军（<code>HQ</code>）：</strong>在海域与海岸移动 1–4 格，并可原地炮击 3 格内陆海目标。</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 英雄晋升与胜负</h3>
          <p>任意棋子将军对方司令即晋升<strong>英雄单位（金星）</strong>，射程与移动 <code>+1</code>。歼灭或将死对方司令即胜。</p>
        </div>`,
      chess: `
        <div class="rule-callout">
          <strong>国际象棋（FIDE 标准 8×8）：</strong>
          每方拥有 <strong>16 枚棋子</strong>（1王、1后、2车、2象、2马、8兵），<strong>白方先行</strong>。
        </div>
        <div class="help-block">
          <h3>1. 六种棋子走法</h3>
          <ul>
            <li><strong>王（King）：</strong>向周围八个方向走 1 格，不能送吃。<strong>后（Queen）：</strong>横、竖、斜任意格。</li>
            <li><strong>车（Rook）：</strong>横、竖任意格。<strong>象（Bishop）：</strong>沿同色斜线任意格。</li>
            <li><strong>马（Knight）：</strong>走“日”字（<code>L</code>形），可越子。<strong>兵（Pawn）：</strong>直进斜吃，初始位可进 2 格。</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 特殊规则与胜负</h3>
          <ul>
            <li><strong>王车易位（<code>O-O</code> / <code>O-O-O</code>）、吃过路兵、兵升变：</strong>兵底线可升变为<strong>后、车、象或马</strong>。</li>
            <li><strong>将死与和棋：</strong>将死对方获胜；<strong>逼和（无子可动且未受将军）</strong>、三次重复、50回合规则、子力不足或协议作和。</li>
          </ul>
        </div>`
    },

    ko: {
      japanese: `
        <div class="rule-callout">
          <strong>일본 규칙 (집 계산법):</strong>
          <strong>둘러싼 빈 교차점(집)</strong>과 <strong>따낸 상대 돌(사석)</strong>의 합으로 승부를 가립니다. 백에게는 <strong>덤 6.5집</strong>이 주어집니다.
        </div>
        <div class="help-block">
          <h3>1. 계가 공식</h3>
          <ul class="formula-list">
            <li><strong>흑 합계</strong> = 흑 집 + 대국 중 따낸 백돌 + 종국 백 사석.</li>
            <li><strong>백 합계</strong> = 백 집 + 대국 중 따낸 흑돌 + 종국 흑 사석 + <code>덤 (6.5)</code>.</li>
          </ul>
          <p class="rule-note"><strong>주의:</strong> 자기 집 안에 불필요하게 착수하면 집이 1집 줄어듭니다.</p>
        </div>
        <div class="help-block">
          <h3>2. 사석 처리 및 패(Ko)</h3>
          <ul>
            <li>양측이 연속 패스하면 <strong>계가 모드</strong>로 전환되며 사석 그룹을 눌러 표시한 뒤 결과를 확정합니다.</li>
            <li><strong>패(Simple Ko):</strong> 단패에서 바로 되따낼 수 없으며 다른 곳에 한 수 둔 뒤 따낼 수 있습니다.</li>
            <li><strong>빅(Seki):</strong> 빅 내부의 공배는 양측 모두 0집입니다.</li>
          </ul>
        </div>`,
      chinese: `
        <div class="rule-callout">
          <strong>중국 규칙 (집+돌 계산법):</strong>
          <strong>둘러싼 집</strong>과 <strong>판 위에 살아있는 자기 돌 수</strong>의 합으로 계산합니다. 백에게는 <strong>덤 7.5집</strong>이 주어집니다.
        </div>
        <div class="help-block">
          <h3>1. 계가 공식</h3>
          <ul class="formula-list">
            <li><strong>흑 합계</strong> = 흑 집 + 판 위 살아있는 흑돌.</li>
            <li><strong>백 합계</strong> = 백 집 + 판 위 살아있는 백돌 + <code>덤 (7.5)</code>.</li>
          </ul>
          <p class="rule-note"><strong>특징:</strong> 자기 집 안에 보강해도 점수가 줄지 않으며, 공배(Dame)를 메울 때마다 <code>+1점</code>을 얻습니다.</p>
        </div>
        <div class="help-block">
          <h3>2. 슈퍼코(Positional Superko)</h3>
          <p>대국 중 이전에 한 번이라도 나왔던 전체 판면을 반복하는 착수는 금지됩니다.</p>
        </div>`,
      basics: `
        <div class="help-block">
          <h3>1. 바둑 핵심 규칙</h3>
          <ul>
            <li><strong>교차점 착수:</strong> 흑과 백이 번갈아 교차점에 돌을 놓으며, 활로(기)가 <code>0</code>이 되면 따먹힙니다.</li>
            <li><strong>자충수 금지:</strong> 상대 돌을 따내지 않는 한 활로가 0이 되는 곳에는 둘 수 없습니다.</li>
            <li><strong>두 집 삶:</strong> 독립된 두 눈(집)을 갖춘 돌은 영원히 살 수 있습니다.</li>
            <li><strong>접바둑:</strong> 실력 차가 있을 때 흑이 화점에 <code>2–9</code>점을 미리 놓고 백이 먼저 둡니다.</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 일본 vs 중국 규칙 비교</h3>
          <div class="rules-table-wrap">
            <table class="rules-table">
              <thead><tr><th>항목</th><th>일본 규칙</th><th>중국 규칙</th></tr></thead>
              <tbody>
                <tr><td>계산 방식</td><td>집 + 사석</td><td>집 + 살아있는 돌</td></tr>
                <tr><td>표준 덤</td><td>6.5집</td><td>7.5집</td></tr>
                <tr><td>동형반복</td><td>단패 (Simple Ko)</td><td>슈퍼코 (Superko)</td></tr>
                <tr><td>자기 집 보강</td><td>-1집 손해</td><td>변화 없음</td></tr>
                <tr><td>공배 메우기</td><td>영향 없음</td><td>+1점 이득</td></tr>
              </tbody>
            </table>
          </div>
        </div>`,
      checkers: `
        <div class="rule-callout">
          <strong>표준 체커 (Draughts / Checkers):</strong>
          기물은 <strong>어두운 칸</strong>에서만 대각선으로 이동·포획합니다. <strong>국제 10×10 (FMJD)</strong>과 <strong>영미식 8×8</strong>을 모두 지원합니다.
        </div>
        <div class="help-block">
          <h3>1. 국제 체커 10×10 (FMJD)</h3>
          <ul>
            <li><code>10×10</code> 판, 각 <code>20</code>개 기물, <strong>백 선공</strong>.</li>
            <li>일반 기물은 앞으로 1칸 대각선 이동, 포획은 <strong>전후 대각선 모두 가능</strong>.</li>
            <li><strong>의무 포획 및 최다 포획:</strong> 잡을 수 있으면 반드시 잡아야 하며, 가장 많이 잡는 경로를 선택해야 합니다.</li>
            <li><strong>플라잉 킹:</strong> 상대 끝줄에 <em>멈출 때</em> 승격하며, 대각선 장거리 이동·포획이 가능합니다.</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 표준 체커 8×8 (영미식)</h3>
          <ul>
            <li><code>8×8</code> 판, 각 <code>12</code>개 기물, <strong>흑 선공</strong>.</li>
            <li>일반 기물은 전진 이동 및 전진 포획만 가능(의무 포획). 끝줄 도달 즉시 킹 승격. 킹은 4방향 대각선 1칸 이동·포획.</li>
          </ul>
        </div>`,
      xiangqi: `
        <div class="rule-callout">
          <strong>샹치 / 중국 장기 (WXF 표준 규칙):</strong>
          <strong>초하·한계(楚河漢界)</strong>로 나뉜 <code>9×10</code> 교차점 판에서 진행하며 <strong>홍(紅) 선공</strong>, 흑 후공입니다.
        </div>
        <div class="help-block">
          <h3>1. 7가지 기물 이동법</h3>
          <ul>
            <li><strong>장수 (帥 / 將):</strong> <code>3×3</code> 궁성 안에서 상하좌우 1칸.</li>
            <li><strong>사 (仕 / 士):</strong> 궁성 안에서 대각선 1칸.</li>
            <li><strong>상 (相 / 象):</strong> 대각선 2칸(田자), <strong>강을 건널 수 없으며</strong> 중간 지점에 기물이 있으면 막힙니다.</li>
            <li><strong>차 (俥 / 車):</strong> 상하좌우 직선으로 거리 제한 없이 이동·포획.</li>
            <li><strong>마 (傌 / 馬):</strong> 직선 1칸 + 대각선 1칸; 직선 인접점에 기물이 있으면 막힙니다(멱 막힘).</li>
            <li><strong>포 (炮 / 砲):</strong> 이동은 차와 같으나 포획 시 반드시 <strong>정확히 1개의 기물(포대)</strong>을 넘어야 합니다.</li>
            <li><strong>졸 / 병 (兵 / 卒):</strong> 강을 건너기 전엔 전진 1칸; 건넌 후엔 전진 또는 좌우 1칸 (후퇴 불가).</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 빅장 금지, 장군(외통수) &amp; 무수패</h3>
          <ul>
            <li><strong>장수 대면 금지:</strong> 두 장수는 중간 기물 없이 같은 세로줄에서 마주 볼 수 없습니다.</li>
            <li><strong>외통수 / 무수패:</strong> 장군을 피할 수 없거나, 자신의 차례에 <strong>합법수가 하나도 없으면 패배</strong>합니다.</li>
            <li><strong>무승부:</strong> 3회 동형반복, 60수(120반수) 무포획, 공격 기물 부족 또는 합의 무승부.</li>
          </ul>
        </div>`,
      caro: `
        <div class="rule-callout">
          <strong>오목 / 베트남 카로 (9×9, 13×13, 19×19, 21×21):</strong>
          두 플레이어가 빈 칸에 번갈아 <strong>X (선공)</strong>와 <strong>O (후공)</strong>를 놓습니다.
        </div>
        <div class="help-block">
          <h3>1. 두 가지 규칙 모드</h3>
          <ul>
            <li><strong>베트남 카로 (양쪽 막힘 무효):</strong> 가로·세로·대각선으로 <code>5</code>개를 연속 배치하되 <strong>양끝이 모두 상대 말에 막히지 않았을 때</strong> 승리합니다.</li>
            <li><strong>국제 오목 (자유 5목):</strong> 먼저 <code>5</code>개 이상을 연속으로 완성하면 즉시 승리합니다.</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 판 크기 및 무승부</h3>
          <ul>
            <li><strong>4가지 크기:</strong> <code>9×9</code>, <code>13×13</code>, <code>19×19</code>, <code>21×21</code>.</li>
            <li><strong>무승부:</strong> 승자 없이 판이 가득 차거나 합의 무승부.</li>
          </ul>
        </div>`,
      commander: `
        <div class="rule-callout">
          <strong>사령관 체스 (Cờ Tư Lệnh — 베트남 표준):</strong>
          좌측 <strong>해역</strong>(3열), <strong>육지</strong>(8열), <strong>2개의 여울</strong>이 있는 강으로 구성된 <code>11×12</code> 전술판에서 양측 <strong>19기물</strong>(11병과)로 대결하며 <strong>홍 선공</strong>입니다.
        </div>
        <div class="help-block">
          <h3>1. 핵심 규칙</h3>
          <ul>
            <li><strong>사령관(<code>★</code>):</strong> 직선 무한 이동, 포획은 1칸만 가능 (사령관 대면 금지).</li>
            <li><strong>포병(<code>PB</code>)·미사일(<code>TLử</code>)·해군(<code>HQ</code>):</strong> 장애물을 넘어 원거리 포격 가능.</li>
            <li><strong>공군(<code>KQ</code>):</strong> 8방향 1–4칸 비행 (적 대공포·미사일·해군 방공망 회피).</li>
            <li><strong>영웅 승격(★):</strong> 적 사령관을 위협(장군)한 기물은 영웅으로 승격해 사거리가 <code>+1</code> 증가합니다.</li>
          </ul>
        </div>`,
      chess: `
        <div class="rule-callout">
          <strong>체스 (FIDE 국제 표준 8×8):</strong>
          양측 각각 <strong>16기물</strong>(킹 1, 퀸 1, 룩 2, 비숍 2, 나이트 2, 폰 8)로 대국하며 <strong>백이 항상 선공</strong>합니다.
        </div>
        <div class="help-block">
          <h3>1. 기물 행마 및 특수 규칙</h3>
          <ul>
            <li><strong>킹·퀸·룩·비숍·나이트·폰:</strong> FIDE 표준 행마 적용 (나이트만 다른 기물을 뛰어넘음).</li>
            <li><strong>캐슬링(<code>O-O</code> / <code>O-O-O</code>), 앙파상, 프로모션:</strong> 끝줄에 도달한 폰은 <strong>퀸·룩·비숍·나이트</strong> 중 하나로 즉시 승격합니다.</li>
            <li><strong>체크메이트 &amp; 무승부:</strong> 체크메이트 시 승리. <strong>스테일메이트</strong>, 3회 동형 반복, 50수 규칙, 기물 부족, 합의 시 무승부입니다.</li>
          </ul>
        </div>`
    },

    ja: {
      japanese: `
        <div class="rule-callout">
          <strong>日本ルール（地計算方式）：</strong>
          <strong>囲った空点（地）</strong>と<strong>取った相手の石（アゲハマ）</strong>の合計で勝敗を決めます。白は後手のため <strong>コミ 6.5目</strong>が加算されます。
        </div>
        <div class="help-block">
          <h3>1. 計算式</h3>
          <ul class="formula-list">
            <li><strong>黒の合計</strong> = 黒地 + アゲハマ（白）+ 終局時の白の死に石。</li>
            <li><strong>白の合計</strong> = 白地 + アゲハマ（黒）+ 終局時の黒の死に石 + <code>コミ (6.5)</code>。</li>
          </ul>
          <p class="rule-note"><strong>注意：</strong>自分の地の中に無駄な手を打つと1目損をします。</p>
        </div>
        <div class="help-block">
          <h3>2. 死に石・コウ・セキ</h3>
          <ul>
            <li>双方が連続パスすると<strong>整地モード</strong>に入り、死に石をクリックしてマークしてから結果を確定します。</li>
            <li><strong>コウ（Simple Ko）：</strong>すぐに取り返すことは禁止され、別の場所に1手打つ必要があります。</li>
            <li><strong>セキ：</strong>セキの中のダメは双方とも0目です。</li>
          </ul>
        </div>`,
      chinese: `
        <div class="rule-callout">
          <strong>中国ルール（面積計算方式）：</strong>
          <strong>囲った地</strong>と<strong>盤上の生き石の数</strong>の合計で競います。白には <strong>コミ 7.5目</strong>が加算されます。
        </div>
        <div class="help-block">
          <h3>1. 計算式</h3>
          <ul class="formula-list">
            <li><strong>黒の合計</strong> = 黒地 + 盤上の黒の生き石。</li>
            <li><strong>白の合計</strong> = 白地 + 盤上の白の生き石 + <code>コミ (7.5)</code>。</li>
          </ul>
          <p class="rule-note"><strong>特徴：</strong>自分の地に手を入れても損にならず、ダメを1つ詰めるごとに <code>+1点</code> 増えます。</p>
        </div>
        <div class="help-block">
          <h3>2. スーパーコウ（同形反復禁止）</h3>
          <p>過去の対局中に一度でも現れた盤面を完全に再現する手はすべて禁止されます。</p>
        </div>`,
      basics: `
        <div class="help-block">
          <h3>1. 囲碁の基本ルール</h3>
          <ul>
            <li><strong>交点に着手：</strong>黒白交互に交点へ石を置き、ダメ（呼吸点）が <code>0</code> になった石は取られます。</li>
            <li><strong>自殺手禁止：</strong>相手の石を取れる場合を除き、自分のダメが0になる手は打てません。</li>
            <li><strong>二眼の生き：</strong>独立した2つの眼を持つ石は決して取られません。</li>
            <li><strong>置き碁：</strong>棋力差がある場合、黒が星に <code>2〜9</code> 子を置き、白番から開始します。</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 日本ルール vs 中国ルール比較</h3>
          <div class="rules-table-wrap">
            <table class="rules-table">
              <thead><tr><th>項目</th><th>日本ルール</th><th>中国ルール</th></tr></thead>
              <tbody>
                <tr><td>計算方法</td><td>地 ＋ アゲハマ</td><td>地 ＋ 生き石</td></tr>
                <tr><td>標準コミ</td><td>6.5目</td><td>7.5目</td></tr>
                <tr><td>反復禁止</td><td>コウ</td><td>スーパーコウ</td></tr>
                <tr><td>自陣への手入れ</td><td>1目損</td><td>変化なし</td></tr>
                <tr><td>ダメ詰め</td><td>影響なし</td><td>1手 +1点</td></tr>
              </tbody>
            </table>
          </div>
        </div>`,
      checkers: `
        <div class="rule-callout">
          <strong>チェッカー / ドラフツ（標準ルール）：</strong>
          駒は<strong>暗いマス</strong>のみを斜めに移動・捕獲します。<strong>国際 10×10（FMJD）</strong>と<strong>英米式 8×8</strong>の両方に対応。
        </div>
        <div class="help-block">
          <h3>1. 国際ドラフツ 10×10（FMJD）</h3>
          <ul>
            <li><code>10×10</code> 盤、各 <code>20</code> 駒、<strong>白先手</strong>。</li>
            <li>一般駒は斜め前に1マス移動、捕獲は<strong>前後どちらの斜めも可能</strong>。</li>
            <li><strong>強制捕獲＆最多捕獲ルール：</strong>取れる時は必ず取り、最も多く取れるルートを選ぶ必要があります。</li>
            <li><strong>飛ぶキング：</strong>敵陣最終段に<em>止まった時のみ</em>昇格し、斜め長距離の移動・捕獲が可能です。</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 英米式チェッカー 8×8</h3>
          <ul>
            <li><code>8×8</code> 盤、各 <code>12</code> 駒、<strong>黒先手</strong>。</li>
            <li>一般駒は斜め前移動・斜め前捕獲のみ（強制捕獲）。最終段到達で即キング昇格。キングは斜め4方向に1マス移動・捕獲。</li>
          </ul>
        </div>`,
      xiangqi: `
        <div class="rule-callout">
          <strong>シャンチー / 中国象棋（WXF標準ルール）：</strong>
          <strong>楚河・漢界</strong>を挟む <code>9×10</code> 交点盤で行い、<strong>紅（先手）</strong>から指します。
        </div>
        <div class="help-block">
          <h3>1. 7種類の駒の動き</h3>
          <ul>
            <li><strong>帥 / 將：</strong><code>3×3</code> の九宮内を縦横1マス。</li>
            <li><strong>仕 / 士：</strong>九宮内を斜め1マス。</li>
            <li><strong>相 / 象：</strong>斜め2マス（田の字）。<strong>河を越えられず</strong>、中点に駒があると進めません。</li>
            <li><strong>俥 / 車：</strong>縦横に障害物がない限り何マスでも進めます。</li>
            <li><strong>傌 / 馬：</strong>縦横1マス＋斜め1マス。隣接する縦横マスに駒があるとブロックされます。</li>
            <li><strong>炮 / 砲：</strong>移動は車と同じですが、駒を取るには<strong>ちょうど1枚の駒（砲台）を飛び越える</strong>必要があります。</li>
            <li><strong>兵 / 卒：</strong>河を越える前は前1マスのみ。越えた後は前・左右1マス（後退不可）。</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 王見王禁止・詰み・手詰まり負け</h3>
          <ul>
            <li><strong>王見王（飛將）禁止：</strong>双方の將・帥は間に駒がない状態で同じ縦筋に向き合えません。</li>
            <li><strong>詰み＆手詰まり負け：</strong>王手を防げない場合、または手番で<strong>合法手が1つもない場合も負け</strong>となります。</li>
            <li><strong>引き分け：</strong>3回同形反復、60手（120半手）無捕獲、攻撃駒不足、または合意引き分け。</li>
          </ul>
        </div>`,
      caro: `
        <div class="rule-callout">
          <strong>五目並べ / ベトナムCaro（9×9・13×13・19×19・21×21）：</strong>
          <strong>X（先手・赤）</strong>と<strong>O（後手・青）</strong>を交互に空きマスへ打ちます。
        </div>
        <div class="help-block">
          <h3>1. 2つのルールモード</h3>
          <ul>
            <li><strong>ベトナムCaro（両端止め無効）：</strong>縦・横・斜めに <code>5</code> つ連続で並べ、<strong>両端を相手の駒で塞がれていない場合</strong>に勝利します。</li>
            <li><strong>国際五目並べ（自由5連）：</strong>先に <code>5</code> つ以上連続で並べた方が即勝利します。</li>
          </ul>
        </div>
        <div class="help-block">
          <h3>2. 盤サイズと引き分け</h3>
          <ul>
            <li><strong>4サイズ対応：</strong><code>9×9</code>・<code>13×13</code>・<code>19×19</code>・<code>21×21</code>。</li>
            <li><strong>引き分け：</strong>勝者なしで盤面がすべて埋まるか、合意引き分け。</li>
          </ul>
        </div>`,
      commander: `
        <div class="rule-callout">
          <strong>コマンダーチェス（Cờ Tư Lệnh — ベトナム標準）：</strong>
          左3列の<strong>海域</strong>、右8列の<strong>陸地</strong>、2つの浅瀬を持つ<strong>河</strong>からなる <code>11×12</code> 盤で各<strong>19駒</strong>（11兵種）を指揮し、<strong>紅が先手</strong>です。
        </div>
        <div class="help-block">
          <h3>1. 主なルール</h3>
          <ul>
            <li><strong>司令官（<code>★</code>）：</strong>陸地を縦横無制限に移動、捕獲は隣接1マスのみ（向かい合い禁止）。</li>
            <li><strong>砲兵（<code>PB</code>）・ミサイル（<code>TLử</code>）・海軍（<code>HQ</code>）：</strong>障害物を越えた遠距離砲撃が可能。</li>
            <li><strong>空軍（<code>KQ</code>）：</strong>8方向に1〜4マス飛行（敵の対空防衛圏を除く）。</li>
            <li><strong>英雄昇格（★）：</strong>敵司令官に王手をかけた駒は英雄に昇格し、移動・射程が <code>+1</code> されます。</li>
          </ul>
        </div>`,
      chess: `
        <div class="rule-callout">
          <strong>チェス（FIDE 国際標準 8×8）：</strong>
          各プレイヤー<strong>16駒</strong>（キング1、クイーン1、ルーク2、ビショップ2、ナイト2、ポーン8）を使用し、<strong>白が常に先手</strong>です。
        </div>
        <div class="help-block">
          <h3>1. 駒の動きと特殊ルール</h3>
          <ul>
            <li><strong>基本6駒：</strong>キング・クイーン・ルーク・ビショップ・ナイト（他の駒を飛び越え可）・ポーンのFIDE標準ルール。</li>
            <li><strong>キャスリング（<code>O-O</code> / <code>O-O-O</code>）・アンパッサン・プロモーション：</strong>最終段に到達したポーンは<strong>クイーン・ルーク・ビショップ・ナイト</strong>へ昇格できます。</li>
            <li><strong>チェックメイトと引き分け：</strong>チェックメイトで勝利。<strong>ステイルメイト</strong>、3回同形反復、50手ルール、戦力不足、合意で引き分けとなります。</li>
          </ul>
        </div>`
    }
  };

  // =========================================================================
  // 4. Translation Engine & Live DOM Observer
  // =========================================================================

  let currentLang = 'vi';
  let observer = null;
  let isApplying = false;
  const listeners = [];
  const origTextMap = new WeakMap();
  const origAttrMap = new WeakMap();
  const origRulesVi = {};

  function normalizeSpace(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function translateSingle(raw, lang) {
    if (!raw || lang === 'vi') return raw;
    const idx = LANG_INDEX[lang];
    if (idx === undefined) return raw;

    const lead = raw.match(/^\s*/)[0];
    const trail = raw.match(/\s*$/)[0];
    const core = normalizeSpace(raw);
    if (!core) return raw;

    // 1. Exact lookup
    if (Object.prototype.hasOwnProperty.call(EXACT, core)) {
      return lead + EXACT[core][idx] + trail;
    }

    // 2. Pattern lookup
    for (let i = 0; i < PATTERNS.length; i++) {
      const m = core.match(PATTERNS[i][0]);
      if (m) {
        return lead + PATTERNS[i][1](m, idx) + trail;
      }
    }

    // 3. Compound middle-dot breadcrumb translation (e.g. "Cờ Tướng · Chuẩn 9×10 · 20 phút")
    if (core.indexOf(' · ') !== -1) {
      const parts = core.split(' · ');
      let changed = false;
      const mapped = parts.map(function (p) {
        const tp = translateSingle(p, lang);
        if (tp !== p) changed = true;
        return tp;
      });
      if (changed) return lead + mapped.join(' · ') + trail;
    }

    return raw;
  }

  function translateText(str, lang) {
    return translateSingle(str, lang || currentLang);
  }

  function shouldSkipNode(node) {
    if (!node) return true;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return true;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'SVG' || tag === 'NOSCRIPT') return true;
    if (el.closest && el.closest('[data-no-i18n], [data-rules-pane]')) return true;
    return false;
  }

  function processTextNode(textNode) {
    if (!textNode || textNode.nodeType !== 3 || shouldSkipNode(textNode)) return;
    const val = textNode.nodeValue;
    if (!val || !val.trim()) return;

    let orig = origTextMap.get(textNode);
    if (orig === undefined) {
      orig = val;
      origTextMap.set(textNode, orig);
    }

    const next = currentLang === 'vi' ? orig : translateSingle(orig, currentLang);
    if (textNode.nodeValue !== next) {
      textNode.nodeValue = next;
    }
  }

  const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'];

  function processElementAttrs(el) {
    if (!el || el.nodeType !== 1 || shouldSkipNode(el)) return;
    let map = origAttrMap.get(el);
    for (let i = 0; i < TRANSLATABLE_ATTRS.length; i++) {
      const attr = TRANSLATABLE_ATTRS[i];
      if (!el.hasAttribute(attr)) continue;
      const cur = el.getAttribute(attr);
      if (!cur) continue;
      if (!map) {
        map = {};
        origAttrMap.set(el, map);
      }
      if (map[attr] === undefined) {
        map[attr] = cur;
      }
      const next = currentLang === 'vi' ? map[attr] : translateSingle(map[attr], currentLang);
      if (cur !== next) {
        el.setAttribute(attr, next);
      }
    }
  }

  function applyRulesPanes() {
    const panes = document.querySelectorAll('[data-rules-pane]');
    for (let i = 0; i < panes.length; i++) {
      const pane = panes[i];
      const key = pane.getAttribute('data-rules-pane');
      if (!key) continue;
      if (origRulesVi[key] === undefined) {
        origRulesVi[key] = pane.innerHTML;
      }
      if (currentLang === 'vi') {
        if (pane.innerHTML !== origRulesVi[key]) pane.innerHTML = origRulesVi[key];
      } else if (RULES_HTML[currentLang] && RULES_HTML[currentLang][key]) {
        pane.innerHTML = RULES_HTML[currentLang][key];
      }
    }
  }

  function walkAndApply(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      processTextNode(root);
      return;
    }
    if (root.nodeType === 1) {
      if (shouldSkipNode(root)) return;
      processElementAttrs(root);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null, false);
    let n = walker.nextNode();
    while (n) {
      if (n.nodeType === 3) processTextNode(n);
      else if (n.nodeType === 1) processElementAttrs(n);
      n = walker.nextNode();
    }
  }

  function applyAll() {
    isApplying = true;
    try {
      document.documentElement.lang = currentLang;
      if (!origRulesVi.__docTitle) {
        origRulesVi.__docTitle = document.title;
      }
      document.title = currentLang === 'vi'
        ? origRulesVi.__docTitle
        : translateSingle(origRulesVi.__docTitle, currentLang);

      applyRulesPanes();
      walkAndApply(document.body);
    } finally {
      isApplying = false;
    }
  }

  function startObserver() {
    if (observer || typeof MutationObserver === 'undefined' || !document.body) return;
    observer = new MutationObserver(function (mutations) {
      if (isApplying) return;
      isApplying = true;
      try {
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type === 'characterData') {
            const tn = m.target;
            if (!shouldSkipNode(tn)) {
              // Dynamic JS updated this text node -> store new canonical Vietnamese source & translate!
              origTextMap.set(tn, tn.nodeValue);
              if (currentLang !== 'vi') {
                const tr = translateSingle(tn.nodeValue, currentLang);
                if (tr !== tn.nodeValue) tn.nodeValue = tr;
              }
            }
          } else if (m.type === 'attributes') {
            const el = m.target;
            if (!shouldSkipNode(el) && TRANSLATABLE_ATTRS.indexOf(m.attributeName) !== -1) {
              let map = origAttrMap.get(el);
              if (!map) { map = {}; origAttrMap.set(el, map); }
              const fresh = el.getAttribute(m.attributeName);
              map[m.attributeName] = fresh;
              if (currentLang !== 'vi' && fresh) {
                const tr = translateSingle(fresh, currentLang);
                if (tr !== fresh) el.setAttribute(m.attributeName, tr);
              }
            }
          } else if (m.type === 'childList') {
            for (let j = 0; j < m.addedNodes.length; j++) {
              const added = m.addedNodes[j];
              if (added.nodeType === 3) {
                if (!shouldSkipNode(added)) {
                  origTextMap.set(added, added.nodeValue);
                  if (currentLang !== 'vi') {
                    const tr = translateSingle(added.nodeValue, currentLang);
                    if (tr !== added.nodeValue) added.nodeValue = tr;
                  }
                }
              } else if (added.nodeType === 1) {
                walkAndApply(added);
              }
            }
          }
        }
      } finally {
        isApplying = false;
      }
    });

    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: TRANSLATABLE_ATTRS
    });
  }

  function loadSavedLang() {
    try {
      const saved = global.localStorage.getItem(STORAGE_KEY);
      if (saved && SUPPORTED.indexOf(saved) !== -1) return saved;
    } catch (_) { }
    return 'vi';
  }

  function setLang(lang) {
    const next = SUPPORTED.indexOf(lang) !== -1 ? lang : 'vi';
    currentLang = next;
    try { global.localStorage.setItem(STORAGE_KEY, next); } catch (_) { }
    applyAll();
    for (let i = 0; i < listeners.length; i++) {
      try { listeners[i](currentLang); } catch (_) { }
    }
  }

  function getLang() {
    return currentLang;
  }

  function onChange(cb) {
    if (typeof cb === 'function') listeners.push(cb);
  }

  function init() {
    currentLang = loadSavedLang();
    applyAll();
    startObserver();
  }

  global.MixI18n = {
    SUPPORTED,
    init,
    setLang,
    getLang,
    translateText,
    applyAll,
    onChange
  };
})(window);
