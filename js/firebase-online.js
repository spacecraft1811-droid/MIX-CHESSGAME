/**
 * MixFirebase — Firebase Auth, Friendships, Match Invites, Real-time Rooms, & Local Finished-Match History.
 * No room codes / no public rooms: online play is strictly with accepted friends via real-time match invites.
 * All Firestore queries use single-field filters (zero composite indexes required).
 */
(function (global) {
  'use strict';

  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyBxmAZj-NMPnvDIz0jQRQCKjBYLfScszWQ',
    authDomain: 'mix-chess.firebaseapp.com',
    projectId: 'mix-chess',
    storageBucket: 'mix-chess.firebasestorage.app',
    messagingSenderId: '250846018072',
    appId: '1:250846018072:web:b1f142030bd7597947e16d',
    measurementId: 'G-QBQVTNHR2S'
  };

  const HISTORY_KEY_PREFIX = 'mix_chess_online_history_v1_';
  const PW_COOLDOWN_PREFIX = 'mix_chess_pw_changed_v1_';
  const PASSWORD_COOLDOWN_MS = 48 * 60 * 60 * 1000; // 48 hours

  // The single administrator account. Firestore rules check the same email server-side.
  const ADMIN_EMAIL = 'vut510624@gmail.com';

  function isAdminEmail(email) {
    return String(email || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase() === ADMIN_EMAIL;
  }

  function accessMessage(status) {
    switch (status) {
      case 'pending':
        return 'Đơn đăng ký của bạn đang chờ admin xét duyệt. Bạn sẽ đăng nhập được sau khi được duyệt.';
      case 'submitted':
        return 'Đã gửi đơn đăng ký lên admin! Tài khoản chỉ hoàn tất khi admin xét duyệt — bạn sẽ đăng nhập được sau khi đơn được chấp nhận.';
      case 'blocked':
        return 'Tài khoản của bạn đã bị admin khóa. Vui lòng liên hệ admin để được hỗ trợ.';
      case 'deleted':
        return 'Tài khoản này đã bị admin xóa. Bạn có thể đăng ký lại nếu chức năng đăng ký đang mở.';
      case 'rejected':
        return 'Đơn đăng ký của bạn đã bị admin từ chối. Bạn có thể đăng ký lại nếu chức năng đăng ký đang mở.';
      case 'closed':
        return 'Admin đang tạm khóa chức năng đăng ký tài khoản mới. Vui lòng quay lại sau.';
      default:
        return 'Tài khoản hiện không thể sử dụng.';
    }
  }

  function normalizeUserDoc(doc) {
    const d = doc.data() || {};
    const email = normalizeEmail(d.email || '');
    const isSuper = isAdminEmail(email);
    const role = isSuper ? 'admin' : (d.role === 'subadmin' ? 'subadmin' : 'member');
    return {
      uid: d.uid || doc.id,
      displayName: d.displayName || (email ? email.split('@')[0] : 'Kỳ thủ'),
      email: email,
      status: d.status || 'active',
      role: role,
      isSuperAdmin: isSuper,
      isSubAdmin: !isSuper && role === 'subadmin',
      isAdmin: isSuper || (role === 'subadmin' && (d.status || 'active') === 'active'),
      createdAt: extractTimestampMs(d.createdAt)
    };
  }

  function extractTimestampMs(val) {
    if (!val) return 0;
    if (typeof val === 'number' && isFinite(val)) return val;
    if (typeof val.toMillis === 'function') return val.toMillis();
    if (typeof val.seconds === 'number') return val.seconds * 1000;
    return 0;
  }

  function formatCooldownRemaining(ms) {
    const totalMins = Math.max(1, Math.ceil(ms / 60000));
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hours > 0 && mins > 0) return hours + ' giờ ' + mins + ' phút';
    if (hours > 0) return hours + ' giờ';
    return mins + ' phút';
  }

  function normalizeEmail(raw) {
    return String(raw || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase();
  }

  function makePairId(uidA, uidB) {
    return [uidA, uidB].sort().join('_');
  }

  function makeUniqueId(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  const ROOM_CODE_REGEX = /^[A-Z0-9]{10}$/;
  const ROOM_CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

  function normalizeRoomCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  }

  function isValidRoomCode(raw) {
    return ROOM_CODE_REGEX.test(String(raw || ''));
  }

  function generateRoomCode() {
    let out = '';
    for (let i = 0; i < 10; i++) {
      out += ROOM_CODE_CHARS.charAt(Math.floor(Math.random() * ROOM_CODE_CHARS.length));
    }
    return out;
  }

  function friendlyAuthError(err, mode) {
    const code = (err && err.code) || '';
    const msg = (err && err.message) || '';

    if (code === 'auth/configuration-not-found' || msg.indexOf('CONFIGURATION_NOT_FOUND') !== -1) {
      return {
        code: 'setup-required',
        message: 'Dự án Firebase "mix-chess" chưa bật đăng nhập Email/Password. Hãy vào Firebase Console → Authentication → Get started → bật Email/Password.'
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        code: 'setup-required',
        message: 'Phương thức Email/Password chưa được bật trong Firebase Console → Authentication → Sign-in method.'
      };
    }
    if (code === 'auth/email-already-in-use') {
      return {
        code: 'already-exists',
        message: 'Tài khoản email này đã tồn tại! Bạn không thể đăng ký lần 2 — vui lòng chuyển sang mục Đăng nhập.'
      };
    }
    if (code === 'auth/user-not-found') {
      return {
        code: 'not-found',
        message: 'Tài khoản này chưa tồn tại! Bạn bắt buộc phải đăng ký tài khoản mới trước khi đăng nhập.'
      };
    }
    if (code === 'auth/wrong-password') {
      return { code: 'wrong-password', message: 'Mật khẩu chưa chính xác. Vui lòng kiểm tra lại.' };
    }
    if (code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') {
      return {
        code: 'invalid-credential',
        message: mode === 'login'
          ? 'Email hoặc mật khẩu không khớp với Firebase Auth (kiểm tra Caps Lock, bộ gõ Tiếng Việt, khoảng trắng thừa, hoặc bấm "Quên mật khẩu?" để đặt lại qua email).'
          : 'Thông tin xác thực không hợp lệ.'
      };
    }
    if (code === 'auth/invalid-email') return { code: 'invalid-email', message: 'Địa chỉ email không hợp lệ.' };
    if (code === 'auth/weak-password') return { code: 'weak-password', message: 'Mật khẩu quá yếu (cần tối thiểu 6 ký tự).' };
    if (code === 'auth/too-many-requests') return { code: 'rate-limit', message: 'Thao tác quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.' };
    if (code === 'auth/network-request-failed') return { code: 'network', message: 'Không thể kết nối máy chủ Firebase. Vui lòng kiểm tra kết nối mạng.' };
    return { code: code || 'unknown', message: msg || 'Đã xảy ra lỗi xác thực Firebase.' };
  }

  function friendlyDbError(err) {
    const code = (err && err.code) || '';
    const msg = (err && err.message) || '';
    if (
      msg.indexOf('Permission denied on the service') !== -1 ||
      msg.indexOf('has not been used in project') !== -1 ||
      msg.indexOf('database (default) does not exist') !== -1 ||
      code === 'not-found'
    ) {
      return {
        code: 'firestore-not-created',
        message: 'Dự án Firebase "mix-chess" chưa tạo Cloud Firestore Database! Hãy mở Firebase Console → dự án "mix-chess" → Build → Firestore Database → Create database (tên mặc định "(default)") → vào tab Rules dán tệp firestore.rules rồi bấm Publish.'
      };
    }
    if (code === 'permission-denied' || msg.indexOf('PERMISSION_DENIED') !== -1 || msg.indexOf('Missing or insufficient permissions') !== -1) {
      return {
        code: 'firestore-setup-required',
        message: 'Cloud Firestore chưa cấp quyền truy cập cho "mix-chess". Hãy mở Firebase Console → Firestore Database → tab Rules → dán nội dung tệp firestore.rules rồi bấm Publish.'
      };
    }
    if (code === 'timeout') {
      return {
        code: 'timeout',
        message: 'Kết nối Cloud Firestore quá thời gian (có thể Firestore Database chưa được tạo hoặc mạng đang chặn). Hãy kiểm tra Firebase Console → Firestore Database trong dự án "mix-chess".'
      };
    }
    if (code === 'unavailable' || msg.indexOf('offline') !== -1) {
      return {
        code: 'offline',
        message: 'Không thể kết nối Cloud Firestore (có thể chưa tạo Firestore Database trong Firebase Console hoặc mất mạng).'
      };
    }
    return { code: code || 'db-error', message: msg || 'Lỗi đồng bộ dữ liệu trực tuyến.' };
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      let settled = false;
      const timer = setTimeout(function () {
        if (!settled) {
          settled = true;
          const err = new Error('Firestore request timed out');
          err.code = 'timeout';
          reject(err);
        }
      }, ms || 10000);
      Promise.resolve(promise).then(
        function (val) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(val);
          }
        },
        function (err) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
        }
      );
    });
  }

  // =========================================================================
  // Local Storage Manager for Finished Online Rooms (User can delete anytime)
  // =========================================================================

  const LocalMatchHistory = {
    _key(uid) {
      return HISTORY_KEY_PREFIX + (uid || 'guest');
    },

    list(uid) {
      if (!uid) return [];
      try {
        const raw = global.localStorage.getItem(this._key(uid));
        if (!raw) return [];
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? arr : [];
      } catch (_) {
        return [];
      }
    },

    save(uid, entry) {
      if (!uid || !entry || !entry.roomId) return [];
      const current = this.list(uid).filter(function (item) {
        return item.roomId !== entry.roomId;
      });
      current.unshift(entry);
      const trimmed = current.slice(0, 40);
      try {
        global.localStorage.setItem(this._key(uid), JSON.stringify(trimmed));
      } catch (_) { }
      return trimmed;
    },

    remove(uid, roomId) {
      if (!uid || !roomId) return [];
      const next = this.list(uid).filter(function (item) {
        return item.roomId !== roomId;
      });
      try {
        global.localStorage.setItem(this._key(uid), JSON.stringify(next));
      } catch (_) { }
      return next;
    },

    clearAll(uid) {
      if (!uid) return [];
      try {
        global.localStorage.removeItem(this._key(uid));
      } catch (_) { }
      return [];
    }
  };

  class MixFirebaseService {
    constructor() {
      this.app = null;
      this.auth = null;
      this.db = null;
      this.analytics = null;
      this.initialized = false;
      this.initError = null;
      this.currentUser = null;

      this._authListeners = [];
      this._revokedListeners = [];
      this._authBusy = false;
      this._statusUnsub = null;
      this._adminUsersUnsub = null;
      this._adminSettingsUnsub = null;
      this._currentUserRole = 'member';
      this._friendsUnsub = null;
      this._invitesUnsub = null;
      this._publicRoomsUnsub = null;
      this._roomUnsub = null;
    }

    init(injectedBackend) {
      if (this.initialized) return true;

      if (injectedBackend) {
        this.auth = injectedBackend.auth;
        this.db = injectedBackend.db;
        this.initialized = true;
        this._attachAuthListener();
        return true;
      }

      if (typeof global.firebase === 'undefined') {
        this.initError = 'Không tải được Firebase SDK (đang ngoại tuyến hoặc bị chặn mạng).';
        return false;
      }

      try {
        if (!global.firebase.apps || global.firebase.apps.length === 0) {
          this.app = global.firebase.initializeApp(FIREBASE_CONFIG);
        } else {
          this.app = global.firebase.app();
        }
        this.auth = global.firebase.auth();
        this.db = global.firebase.firestore();
        // Auto-detect long polling prevents Firestore WebChannel hangs over file:// or strict proxies
        if (this.db && typeof this.db.settings === 'function') {
          try {
            this.db.settings({ experimentalAutoDetectLongPolling: true, merge: true });
          } catch (_) { }
        }

        if (
          typeof global.firebase.analytics === 'function' &&
          (global.location.protocol === 'http:' || global.location.protocol === 'https:')
        ) {
          try { this.analytics = global.firebase.analytics(); } catch (_) { }
        }

        this.initialized = true;
        this._attachAuthListener();
        return true;
      } catch (err) {
        this.initError = err && err.message ? err.message : 'Lỗi khởi tạo Firebase.';
        return false;
      }
    }

    _announce() {
      for (let i = 0; i < this._authListeners.length; i++) {
        try { this._authListeners[i](this.currentUser); } catch (_) { }
      }
    }

    _userLikeFrom(user) {
      const email = normalizeEmail(user.email || '');
      return {
        uid: user.uid,
        email: email,
        displayName: user.displayName || (email ? email.split('@')[0] : 'Kỳ thủ')
      };
    }

    isSuperAdmin() {
      return Boolean(this.currentUser && isAdminEmail(this.currentUser.email));
    }

    isSubAdmin() {
      return Boolean(this.currentUser && !isAdminEmail(this.currentUser.email) && this._currentUserRole === 'subadmin');
    }

    isAdmin() {
      return this.isSuperAdmin() || this.isSubAdmin();
    }

    onAccessRevoked(cb) {
      if (typeof cb === 'function') this._revokedListeners.push(cb);
    }

    _attachAuthListener() {
      if (!this.auth) return;
      this.auth.onAuthStateChanged(async (user) => {
        // login() / register() announce their own result; do not race with them.
        if (this._authBusy) return;

        if (!user) {
          this._stopStatusWatch();
          this.currentUser = null;
          this.unsubscribeSocial();
          this.unsubscribeRoom();
          this._announce();
          return;
        }

        // Session restore: only approved, unlocked members may stay signed in.
        const cu = this._userLikeFrom(user);
        const access = await this._checkAccess(cu);
        if (this._authBusy) return;
        if (!access.allowed) {
          await this._revokeSession(access.status);
          return;
        }
        if (access.displayName) cu.displayName = access.displayName;
        this.currentUser = cu;
        this._startStatusWatch(cu.uid);
        this._announce();
      });
    }

    async _readOwnProfile(uid) {
      try {
        const snap = await withTimeout(this.db.collection('users').doc(uid).get(), 9000);
        return { ok: true, exists: Boolean(snap && snap.exists), data: snap && snap.exists ? (snap.data() || {}) : null };
      } catch (err) {
        return { ok: false, error: err };
      }
    }

    // Creates the Firestore profile for a signed-in Auth user. The starting status comes from the
    // global registration settings (pending when admin approval is required).
    async _createOwnProfile(userLike, explicitName) {
      const admin = isAdminEmail(userLike.email);
      const settings = await this.getRegistrationSettings();
      if (!admin && !settings.registrationOpen) return { ok: false, status: 'closed' };

      const name = explicitName || userLike.displayName || userLike.email.split('@')[0] || 'Kỳ thủ';
      const status = admin ? 'active' : (settings.requireApproval ? 'pending' : 'active');
      const now = Date.now();
      try {
        await withTimeout(this.db.collection('users').doc(userLike.uid).set({
          uid: userLike.uid,
          displayName: name,
          email: userLike.email,
          status: status,
          role: admin ? 'admin' : 'member',
          createdAt: now,
          updatedAt: now
        }), 9000);
        return { ok: true, status: status, displayName: name };
      } catch (err) {
        if (err && err.code === 'permission-denied') return { ok: false, status: 'closed', error: err };
        return { ok: false, error: err };
      }
    }

    // Decides whether a signed-in Auth user may use the app (approved, not locked/deleted).
    async _checkAccess(cu) {
      const admin = isAdminEmail(cu.email);
      const prof = await this._readOwnProfile(cu.uid);
      if (!prof.ok) {
        // Infrastructure problem (offline / timeout): Firestore rules still enforce access server-side.
        return { allowed: true, status: 'unknown', admin: admin };
      }

      if (!prof.exists) {
        const made = await this._createOwnProfile(cu);
        if (made.ok) {
          return made.status === 'active' || admin
            ? { allowed: true, status: made.status, admin: admin, displayName: made.displayName }
            : { allowed: false, status: made.status };
        }
        if (made.status === 'closed') return { allowed: false, status: 'closed' };
        return { allowed: true, status: 'unknown', admin: admin };
      }

      const data = prof.data || {};
      const status = data.status || 'active';
      this._currentUserRole = admin ? 'admin' : (data.role === 'subadmin' ? 'subadmin' : 'member');
      if (admin) {
        if (data.role !== 'admin' || status !== 'active') {
          this.db.collection('users').doc(cu.uid).set(
            { role: 'admin', status: 'active', updatedAt: Date.now() },
            { merge: true }
          ).catch(function () { });
        }
        return { allowed: true, status: 'active', admin: true, role: 'admin', displayName: data.displayName };
      }
      if (status !== 'active') return { allowed: false, status: status };
      return { allowed: true, status: 'active', admin: this._currentUserRole === 'subadmin', role: this._currentUserRole, displayName: data.displayName };
    }

    async _revokeSession(status) {
      this._stopStatusWatch();
      this.unsubscribeSocial();
      this.unsubscribePublicRooms();
      this.unsubscribeRoom();
      this.unsubscribeAdminData();
      this.currentUser = null;
      try { await this.auth.signOut(); } catch (_) { }
      this._announce();
      const info = { status: status, message: accessMessage(status) };
      for (let i = 0; i < this._revokedListeners.length; i++) {
        try { this._revokedListeners[i](info); } catch (_) { }
      }
    }

    // While signed in, react immediately if admin locks / deletes this account.
    _startStatusWatch(uid) {
      this._stopStatusWatch();
      if (!this.db || !uid) return;
      try {
        this._statusUnsub = this.db.collection('users').doc(uid).onSnapshot((snap) => {
          if (!snap || !snap.exists) return;
          const d = snap.data() || {};
          const st = d.status || 'active';
          const prevRole = this._currentUserRole;
          const nextRole = this.isSuperAdmin() ? 'admin' : (d.role === 'subadmin' ? 'subadmin' : 'member');
          if (st !== 'active' && this.currentUser && this.currentUser.uid === uid && !this.isSuperAdmin()) {
            this._revokeSession(st);
            return;
          }
          if (prevRole !== nextRole) {
            this._currentUserRole = nextRole;
            this._announce();
          }
        }, function () { });
      } catch (_) { }
    }

    _stopStatusWatch() {
      if (this._statusUnsub) {
        try { this._statusUnsub(); } catch (_) { }
        this._statusUnsub = null;
      }
    }

    async ensureUserProfile(userLike, explicitName) {
      if (!this.db || !userLike || !userLike.uid) return { ok: false };
      const uid = userLike.uid;
      const email = normalizeEmail(userLike.email || '');
      if (!email) return { ok: false };
      const fallbackName = explicitName || userLike.displayName || email.split('@')[0] || 'Kỳ thủ';

      try {
        const ref = this.db.collection('users').doc(uid);
        let existing = null;
        try {
          const snap = await ref.get();
          if (snap && snap.exists) existing = snap.data() || null;
        } catch (_) { }

        if (!existing) {
          const made = await this._createOwnProfile({ uid: uid, email: email, displayName: fallbackName }, explicitName);
          if (!made.ok) {
            if (made.error) return Object.assign({ ok: false }, friendlyDbError(made.error));
            return { ok: false, code: made.status || 'db-error', message: accessMessage(made.status) };
          }
          if (this.currentUser && this.currentUser.uid === uid) {
            this.currentUser.displayName = made.displayName;
            this.currentUser.email = email;
          }
          return { ok: true, displayName: made.displayName, email: email };
        }

        const resolvedName = explicitName
          || existing.displayName
          || userLike.displayName
          || fallbackName;

        const needsWrite = existing.uid !== uid
          || existing.email !== email
          || (explicitName && existing.displayName !== explicitName)
          || !existing.displayName;

        // Status / role are never touched here; only identity fields are kept in sync.
        if (needsWrite) {
          const payload = {
            uid: uid,
            displayName: resolvedName,
            email: email,
            updatedAt: Date.now()
          };
          if (!existing.createdAt) payload.createdAt = Date.now();
          await ref.set(payload, { merge: true });
        }

        if (this.currentUser && this.currentUser.uid === uid) {
          this.currentUser.displayName = resolvedName;
          this.currentUser.email = email;
        }
        return { ok: true, displayName: resolvedName, email: email };
      } catch (err) {
        if (global.console && console.warn) {
          console.warn('[MixFirebase] ensureUserProfile failed:', err);
        }
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async _findUserByEmail(targetEmailRaw) {
      const rawTrimmed = String(targetEmailRaw || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      const targetEmail = rawTrimmed.toLowerCase();
      if (!targetEmail) return null;

      function extractUser(doc) {
        const data = doc.data() || {};
        const uid = data.uid || doc.id;
        if (!uid) return null;
        // Locked / deleted / pending members cannot be befriended
        if (data.status && data.status !== 'active') return null;
        return {
          uid: uid,
          email: normalizeEmail(data.email || targetEmail),
          displayName: data.displayName || normalizeEmail(data.email || targetEmail).split('@')[0] || 'Kỳ thủ'
        };
      }

      // 1. Exact lowercase query (fast path)
      const snap1 = await this.db.collection('users').where('email', '==', targetEmail).limit(1).get();
      let found = null;
      snap1.forEach(function (doc) {
        if (!found) found = extractUser(doc);
      });
      if (found) return found;

      // 2. Raw-cased exact query (if email was stored with uppercase letters)
      if (rawTrimmed && rawTrimmed !== targetEmail) {
        const snap2 = await this.db.collection('users').where('email', '==', rawTrimmed).limit(1).get();
        snap2.forEach(function (doc) {
          if (!found) found = extractUser(doc);
        });
        if (found) return found;
      }

      // 3. Case-insensitive fallback scan (catches any legacy mixed-case / whitespace email in `users`)
      try {
        const snapAll = await this.db.collection('users').limit(200).get();
        snapAll.forEach(function (doc) {
          if (found) return;
          const d = doc.data();
          if (d && normalizeEmail(d.email) === targetEmail) {
            found = extractUser(doc);
          }
        });
      } catch (_) { }

      return found;
    }

    async _findExistingFriendship(otherUid) {
      if (!this.db || !this.currentUser || !otherUid) return null;
      const myUid = this.currentUser.uid;
      const pairId = makePairId(myUid, otherUid);

      // Query by `users array-contains myUid` first — avoids `resource == null` PERMISSION_DENIED on old Firestore rules!
      const snap = await this.db
        .collection('friendships')
        .where('users', 'array-contains', myUid)
        .get();

      let match = null;
      snap.forEach(function (doc) {
        if (match) return;
        const data = doc.data();
        if (doc.id === pairId || (data && Array.isArray(data.users) && data.users.indexOf(otherUid) !== -1)) {
          match = { id: doc.id, data: data };
        }
      });
      return match;
    }

    onAuthChange(cb) {
      this._authListeners.push(cb);
      if (this.initialized) cb(this.currentUser);
    }

    getUser() {
      return this.currentUser;
    }

    _ensureReady() {
      if (!this.initialized) this.init();
      if (!this.initialized || !this.auth || !this.db) {
        throw { code: 'not-ready', message: this.initError || 'Firebase chưa sẵn sàng.' };
      }
    }

    // =========================================================================
    // Authentication (Strict: no duplicate registration, must register to login)
    // =========================================================================

    async register(displayName, emailRaw, password) {
      this._ensureReady();
      const name = String(displayName || '').trim();
      const email = normalizeEmail(emailRaw);

      if (name.length < 2 || name.length > 24) {
        return { ok: false, code: 'invalid-name', message: 'Tên hiển thị cần từ 2 đến 24 ký tự.' };
      }
      if (!email || email.indexOf('@') === -1) {
        return { ok: false, code: 'invalid-email', message: 'Vui lòng nhập địa chỉ email hợp lệ.' };
      }
      if (!password || password.length < 6) {
        return { ok: false, code: 'weak-password', message: 'Mật khẩu cần tối thiểu 6 ký tự.' };
      }

      const admin = isAdminEmail(email);
      if (!admin) {
        const banned = await this.isEmailBanned(email);
        if (banned) {
          return { ok: false, code: 'email-banned', message: 'Email này đã bị chặn và không thể đăng ký lại.' };
        }
      }
      const settings = await this.getRegistrationSettings();
      if (!admin && !settings.registrationOpen) {
        return { ok: false, code: 'registration-closed', message: accessMessage('closed') };
      }

      this._authBusy = true;
      try {
        let cred;
        try {
          cred = await this.auth.createUserWithEmailAndPassword(email, password);
        } catch (err) {
          if (err && err.code === 'auth/email-already-in-use') {
            return await this._reapplyIfRemoved(name, email, password, settings);
          }
          throw err;
        }

        const user = cred.user;
        if (user && typeof user.updateProfile === 'function') {
          await user.updateProfile({ displayName: name });
        }

        const status = admin ? 'active' : (settings.requireApproval ? 'pending' : 'active');
        const now = Date.now();
        try {
          await withTimeout(this.db.collection('users').doc(user.uid).set({
            uid: user.uid,
            displayName: name,
            email: email,
            status: status,
            role: admin ? 'admin' : 'member',
            createdAt: now,
            updatedAt: now
          }), 9000);
        } catch (err) {
          const mapped = friendlyDbError(err);
          try { await this.auth.signOut(); } catch (_) { }
          this.currentUser = null;
          return { ok: false, code: mapped.code, message: mapped.message };
        }

        if (status === 'pending') {
          // Application submitted: the applicant is NOT signed in until admin approves.
          try { await this.auth.signOut(); } catch (_) { }
          this.currentUser = null;
          this._announce();
          return { ok: true, pending: true, message: accessMessage('submitted') };
        }

        this.currentUser = { uid: user.uid, email: email, displayName: name };
        this._startStatusWatch(user.uid);
        this._announce();
        return { ok: true, user: this.currentUser };
      } catch (err) {
        const mapped = friendlyAuthError(err, 'register');
        return { ok: false, code: mapped.code, message: mapped.message };
      } finally {
        this._authBusy = false;
      }
    }

    // A deleted / rejected member may re-apply with the same email + the password it already has.
    async _reapplyIfRemoved(name, email, password, settings) {
      const exists = {
        ok: false,
        code: 'already-exists',
        message: friendlyAuthError({ code: 'auth/email-already-in-use' }, 'register').message
      };
      const leave = async () => {
        try { await this.auth.signOut(); } catch (_) { }
        this.currentUser = null;
      };

      let user;
      try {
        user = (await this.auth.signInWithEmailAndPassword(email, password)).user;
      } catch (_) {
        return exists;
      }

      const prof = await this._readOwnProfile(user.uid);
      const status = prof.ok && prof.exists ? ((prof.data || {}).status || 'active') : 'active';

      if (isAdminEmail(email) || (status !== 'deleted' && status !== 'rejected')) {
        await leave();
        if (status === 'pending') {
          return { ok: false, code: 'account-pending', message: accessMessage('pending') };
        }
        if (status === 'blocked') {
          return { ok: false, code: 'email-banned', message: 'Email này đã bị chặn và không thể đăng ký lại.' };
        }
        return exists;
      }

      if (await this.isEmailBanned(email)) {
        await leave();
        return { ok: false, code: 'email-banned', message: 'Email này đã bị chặn và không thể đăng ký lại.' };
      }

      if (!settings.registrationOpen) {
        await leave();
        return { ok: false, code: 'registration-closed', message: accessMessage('closed') };
      }

      const nextStatus = settings.requireApproval ? 'pending' : 'active';
      const now = Date.now();
      try {
        await withTimeout(this.db.collection('users').doc(user.uid).update({
          status: nextStatus,
          displayName: name,
          updatedAt: now,
          createdAt: now
        }), 9000);
      } catch (err) {
        await leave();
        const mapped = friendlyDbError(err);
        return { ok: false, code: mapped.code, message: mapped.message };
      }
      try { if (typeof user.updateProfile === 'function') await user.updateProfile({ displayName: name }); } catch (_) { }

      if (nextStatus === 'pending') {
        await leave();
        this._announce();
        return { ok: true, pending: true, message: accessMessage('submitted') };
      }

      this.currentUser = { uid: user.uid, email: email, displayName: name };
      this._startStatusWatch(user.uid);
      this._announce();
      return { ok: true, user: this.currentUser };
    }

    async login(emailRaw, password) {
      this._ensureReady();
      const email = normalizeEmail(emailRaw);

      if (!email || email.indexOf('@') === -1) {
        return { ok: false, code: 'invalid-email', message: 'Vui lòng nhập địa chỉ email hợp lệ.' };
      }
      if (!password) {
        return { ok: false, code: 'empty-password', message: 'Vui lòng nhập mật khẩu.' };
      }

      this._authBusy = true;
      try {
        const cred = await this.auth.signInWithEmailAndPassword(email, password);
        const cu = this._userLikeFrom(cred.user);
        cu.email = email;

        const access = await this._checkAccess(cu);
        if (!access.allowed) {
          try { await this.auth.signOut(); } catch (_) { }
          this.currentUser = null;
          return { ok: false, code: 'account-' + access.status, message: accessMessage(access.status) };
        }
        if (access.displayName) cu.displayName = access.displayName;

        this.currentUser = cu;
        const syncRes = await this.ensureUserProfile(this.currentUser);
        if (syncRes.ok && syncRes.displayName) this.currentUser.displayName = syncRes.displayName;

        this._startStatusWatch(cu.uid);
        this._announce();
        return { ok: true, user: this.currentUser };
      } catch (err) {
        const mapped = friendlyAuthError(err, 'login');
        return { ok: false, code: mapped.code, message: mapped.message };
      } finally {
        this._authBusy = false;
      }
    }

    async sendPasswordReset(emailRaw) {
      this._ensureReady();
      const email = normalizeEmail(emailRaw);
      if (!email || email.indexOf('@') === -1) {
        return { ok: false, code: 'invalid-email', message: 'Vui lòng nhập email đã đăng ký vào ô Email trước khi đặt lại mật khẩu.' };
      }
      try {
        await this.auth.sendPasswordResetEmail(email);
        return {
          ok: true,
          message: 'Đã gửi email đặt lại mật khẩu tới ' + email + '. Vui lòng kiểm tra hộp thư (kể cả mục Thư rác/Spam).'
        };
      } catch (err) {
        const mapped = friendlyAuthError(err, 'login');
        return { ok: false, code: mapped.code, message: mapped.message };
      }
    }

    async logout() {
      this._stopStatusWatch();
      this.unsubscribeSocial();
      this.unsubscribePublicRooms();
      this.unsubscribeRoom();
      this.unsubscribeAdminData();
      if (!this.auth) return { ok: true };
      try {
        await this.auth.signOut();
        this.currentUser = null;
        return { ok: true };
      } catch (err) {
        return { ok: false, message: err && err.message ? err.message : 'Lỗi đăng xuất.' };
      }
    }

    // =========================================================================
    // Administration (admin account only — enforced again by firestore.rules)
    // =========================================================================

    async getRegistrationSettings() {
      const defaults = { registrationOpen: true, requireApproval: false };
      if (!this.db) return defaults;
      try {
        const snap = await withTimeout(this.db.collection('settings').doc('app').get(), 6000);
        if (snap && snap.exists) {
          const d = snap.data() || {};
          return { registrationOpen: d.registrationOpen !== false, requireApproval: d.requireApproval === true };
        }
      } catch (_) { }
      return defaults;
    }

    async setRegistrationSettings(patch) {
      this._ensureReady();
      if (!this.isAdmin()) {
        return { ok: false, code: 'forbidden', message: 'Chỉ admin mới được thay đổi cài đặt này.' };
      }
      const data = { updatedAt: Date.now(), updatedBy: this.currentUser.email };
      if (patch && typeof patch.registrationOpen === 'boolean') data.registrationOpen = patch.registrationOpen;
      if (patch && typeof patch.requireApproval === 'boolean') data.requireApproval = patch.requireApproval;
      try {
        await withTimeout(this.db.collection('settings').doc('app').set(data, { merge: true }), 9000);
        return { ok: true };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    subscribeAdminData(callbacks) {
      this.unsubscribeAdminData();
      if (!this.db || !this.isAdmin()) return;
      const cbs = callbacks || {};

      try {
        this._adminUsersUnsub = this.db.collection('users').onSnapshot(
          (snap) => {
            const list = [];
            snap.forEach(function (doc) { list.push(normalizeUserDoc(doc)); });
            list.sort(function (a, b) {
              if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
              return (b.createdAt || 0) - (a.createdAt || 0);
            });
            if (cbs.onUsers) cbs.onUsers(list);
          },
          (err) => { if (cbs.onError) cbs.onError(friendlyDbError(err)); }
        );
      } catch (err) {
        if (cbs.onError) cbs.onError(friendlyDbError(err));
      }

      try {
        this._adminSettingsUnsub = this.db.collection('settings').doc('app').onSnapshot(
          (snap) => {
            const d = snap && snap.exists ? (snap.data() || {}) : {};
            if (cbs.onSettings) {
              cbs.onSettings({ registrationOpen: d.registrationOpen !== false, requireApproval: d.requireApproval === true });
            }
          },
          () => { }
        );
      } catch (_) { }
    }

    unsubscribeAdminData() {
      if (this._adminUsersUnsub) {
        try { this._adminUsersUnsub(); } catch (_) { }
        this._adminUsersUnsub = null;
      }
      if (this._adminSettingsUnsub) {
        try { this._adminSettingsUnsub(); } catch (_) { }
        this._adminSettingsUnsub = null;
      }
    }

    async isEmailBanned(emailRaw) {
      const email = normalizeEmail(emailRaw);
      if (!email || !this.db) return false;
      try {
        const snap = await withTimeout(this.db.collection('bannedEmails').doc(email).get(), 6000);
        return Boolean(snap && snap.exists);
      } catch (_) {
        return false;
      }
    }

    // Changes a member's status. Super Admin cannot be touched; Sub-Admin cannot touch Super Admin or Sub-Admins.
    async _moderateUser(uid, nextStatus) {
      this._ensureReady();
      if (!this.isAdmin()) {
        return { ok: false, code: 'forbidden', message: 'Chỉ admin mới có quyền thực hiện thao tác này.' };
      }
      if (!uid) return { ok: false, message: 'Thiếu thông tin tài khoản.' };
      const protectedMsg = 'Không thể khóa hoặc xóa tài khoản admin tổng.';
      if (uid === this.currentUser.uid) return { ok: false, code: 'protected-admin', message: protectedMsg };

      try {
        const ref = this.db.collection('users').doc(uid);
        const snap = await withTimeout(ref.get(), 9000);
        if (!snap || !snap.exists) return { ok: false, message: 'Không tìm thấy tài khoản này.' };
        const target = snap.data() || {};
        const targetEmail = normalizeEmail(target.email || '');
        if (isAdminEmail(targetEmail)) return { ok: false, code: 'protected-admin', message: protectedMsg };
        if (!this.isSuperAdmin() && target.role === 'subadmin') {
          return { ok: false, code: 'protected-subadmin', message: 'Admin phụ không thể thao tác lên tài khoản admin phụ khác.' };
        }

        const patch = {
          status: nextStatus,
          updatedAt: Date.now(),
          moderatedBy: this.currentUser.email
        };
        // Demote if deleted while subadmin
        if (nextStatus === 'deleted' && target.role === 'subadmin') {
          patch.role = 'member';
        }
        await withTimeout(ref.update(patch), 9000);

        // Maintain bannedEmails collection when blocking/unblocking
        if (targetEmail) {
          if (nextStatus === 'blocked') {
            await withTimeout(this.db.collection('bannedEmails').doc(targetEmail).set({
              email: targetEmail,
              uid: uid,
              bannedBy: this.currentUser.email,
              bannedAt: Date.now()
            }), 6000).catch(function () { });
          } else if (nextStatus === 'active') {
            await withTimeout(this.db.collection('bannedEmails').doc(targetEmail).delete(), 6000).catch(function () { });
          }
        }
        return { ok: true, target: target };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    approveUser(uid) { return this._moderateUser(uid, 'active'); }
    rejectUser(uid) { return this._moderateUser(uid, 'rejected'); }
    blockUser(uid) { return this._moderateUser(uid, 'blocked'); }
    unblockUser(uid) { return this._moderateUser(uid, 'active'); }

    async permanentlyDeleteUser(uid) {
      this._ensureReady();
      if (!this.isAdmin()) {
        return { ok: false, code: 'forbidden', message: 'Chỉ admin mới có quyền xóa vĩnh viễn.' };
      }
      if (!uid || uid === this.currentUser.uid) {
        return { ok: false, code: 'protected-admin', message: 'Không thể xóa vĩnh viễn tài khoản admin tổng.' };
      }
      try {
        const ref = this.db.collection('users').doc(uid);
        const snap = await withTimeout(ref.get(), 9000);
        if (!snap || !snap.exists) return { ok: false, message: 'Không tìm thấy tài khoản này.' };
        const target = snap.data() || {};
        if (isAdminEmail(target.email)) {
          return { ok: false, code: 'protected-admin', message: 'Không thể xóa vĩnh viễn tài khoản admin tổng.' };
        }
        if (!this.isSuperAdmin() && target.role === 'subadmin') {
          return { ok: false, code: 'protected-subadmin', message: 'Admin phụ không thể xóa tài khoản admin phụ.' };
        }
        // Clean up friendships
        try {
          const frSnap = await this.db.collection('friendships').where('users', 'array-contains', uid).get();
          const jobs = [];
          frSnap.forEach(function (doc) { jobs.push(doc.ref.delete().catch(function () { })); });
          await Promise.all(jobs);
        } catch (_) { }
        await withTimeout(ref.delete(), 9000);
        return { ok: true, target: target };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async setSubAdminRole(uid, makeSubAdmin) {
      this._ensureReady();
      if (!this.isSuperAdmin()) {
        return { ok: false, code: 'forbidden', message: 'Chỉ admin tổng mới có quyền phong hoặc hủy quyền admin phụ.' };
      }
      if (!uid || uid === this.currentUser.uid) {
        return { ok: false, code: 'protected-admin', message: 'Không thể thay đổi quyền của admin tổng.' };
      }
      try {
        const ref = this.db.collection('users').doc(uid);
        const snap = await withTimeout(ref.get(), 9000);
        if (!snap || !snap.exists) return { ok: false, message: 'Không tìm thấy tài khoản này.' };
        const target = snap.data() || {};
        if (isAdminEmail(target.email)) {
          return { ok: false, code: 'protected-admin', message: 'Không thể thay đổi quyền của admin tổng.' };
        }
        if (makeSubAdmin && (target.status || 'active') === 'deleted') {
          return { ok: false, code: 'deleted-user', message: 'Không thể phong admin phụ cho tài khoản đã bị xóa.' };
        }
        const nextRole = makeSubAdmin ? 'subadmin' : 'member';
        await withTimeout(ref.update({
          role: nextRole,
          updatedAt: Date.now(),
          moderatedBy: this.currentUser.email
        }), 9000);
        return { ok: true, target: target, role: nextRole };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    promoteSubAdmin(uid) { return this.setSubAdminRole(uid, true); }
    demoteSubAdmin(uid) { return this.setSubAdminRole(uid, false); }

    async deleteUser(uid) {
      const res = await this._moderateUser(uid, 'deleted');
      if (!res.ok) return res;
      // Best-effort cleanup of the deleted member's friendships.
      try {
        const snap = await this.db.collection('friendships').where('users', 'array-contains', uid).get();
        const jobs = [];
        snap.forEach(function (doc) {
          jobs.push(doc.ref.delete().catch(function () { }));
        });
        await Promise.all(jobs);
      } catch (_) { }
      return res;
    }

    // =========================================================================
    // Password Change with 48-Hour Cooldown (Firestore + Local Cache)
    // =========================================================================

    _readLocalPasswordChangeMs(uid) {
      if (!uid) return 0;
      try {
        const raw = global.localStorage.getItem(PW_COOLDOWN_PREFIX + uid);
        const num = Number(raw);
        return isFinite(num) && num > 0 ? num : 0;
      } catch (_) {
        return 0;
      }
    }

    _writeLocalPasswordChangeMs(uid, tsMs) {
      if (!uid || !tsMs) return;
      try {
        global.localStorage.setItem(PW_COOLDOWN_PREFIX + uid, String(tsMs));
      } catch (_) { }
    }

    async getPasswordChangeStatus() {
      this._ensureReady();
      if (!this.currentUser || !this.currentUser.uid) {
        return { ok: false, canChange: false, remainingMs: 0, message: 'Bạn cần đăng nhập để đổi mật khẩu.' };
      }
      const uid = this.currentUser.uid;
      let serverMs = 0;

      try {
        const snap = await withTimeout(this.db.collection('users').doc(uid).get(), 7000);
        if (snap && snap.exists) {
          const data = snap.data() || {};
          const t1 = extractTimestampMs(data.lastPasswordChangeAt);
          const t2 = extractTimestampMs(data.lastPasswordChangeAtMs);
          serverMs = Math.max(t1, t2);
        }
      } catch (_) { }

      const localMs = this._readLocalPasswordChangeMs(uid);
      const lastChangedAt = Math.max(serverMs, localMs);
      if (serverMs > localMs) {
        this._writeLocalPasswordChangeMs(uid, serverMs);
      }

      const now = Date.now();
      const elapsed = lastChangedAt > 0 ? (now - lastChangedAt) : PASSWORD_COOLDOWN_MS;
      const remainingMs = lastChangedAt > 0 ? Math.max(0, PASSWORD_COOLDOWN_MS - elapsed) : 0;

      return {
        ok: true,
        canChange: remainingMs <= 0,
        lastChangedAt: lastChangedAt,
        remainingMs: remainingMs,
        nextAllowedAt: lastChangedAt > 0 ? (lastChangedAt + PASSWORD_COOLDOWN_MS) : 0,
        remainingText: remainingMs > 0 ? formatCooldownRemaining(remainingMs) : ''
      };
    }

    async changePassword(currentPassword, newPassword) {
      this._ensureReady();
      const fbUser = this.auth && this.auth.currentUser;
      if (!this.currentUser || !fbUser) {
        return { ok: false, code: 'auth-required', message: 'Bạn cần đăng nhập để đổi mật khẩu.' };
      }

      if (!currentPassword) {
        return { ok: false, code: 'empty-current', message: 'Vui lòng nhập mật khẩu hiện tại.' };
      }
      if (!newPassword || newPassword.length < 6) {
        return { ok: false, code: 'weak-password', message: 'Mật khẩu mới cần tối thiểu 6 ký tự.' };
      }
      if (newPassword === currentPassword) {
        return { ok: false, code: 'same-password', message: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
      }

      // 1. Enforce 48-hour cooldown BEFORE attempting Firebase Auth update
      const status = await this.getPasswordChangeStatus();
      if (status.ok && !status.canChange) {
        return {
          ok: false,
          code: 'password-cooldown',
          remainingMs: status.remainingMs,
          nextAllowedAt: status.nextAllowedAt,
          remainingText: status.remainingText,
          message: 'Bạn vừa đổi mật khẩu gần đây. Chỉ có thể đổi mật khẩu tiếp sau ' + status.remainingText + ' nữa (giới hạn 48 giờ/lần).'
        };
      }

      // 2. Ensure Firestore profile exists before recording cooldown
      await this.ensureUserProfile(this.currentUser).catch(function () { });

      // 3. Re-authenticate with current password
      const email = normalizeEmail(fbUser.email || this.currentUser.email);
      try {
        const provider = (global.firebase && global.firebase.auth && global.firebase.auth.EmailAuthProvider)
          || (this.auth && this.auth.EmailAuthProvider);
        if (provider && typeof provider.credential === 'function' && typeof fbUser.reauthenticateWithCredential === 'function') {
          const cred = provider.credential(email, currentPassword);
          await fbUser.reauthenticateWithCredential(cred);
        } else if (typeof this.auth.signInWithEmailAndPassword === 'function') {
          await this.auth.signInWithEmailAndPassword(email, currentPassword);
        }
      } catch (err) {
        const code = (err && err.code) || '';
        if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') {
          return { ok: false, code: 'wrong-password', message: 'Mật khẩu hiện tại chưa chính xác. Vui lòng kiểm tra lại.' };
        }
        const mapped = friendlyAuthError(err, 'login');
        return { ok: false, code: mapped.code, message: mapped.message };
      }

      // 4. Update password in Firebase Auth
      try {
        await fbUser.updatePassword(newPassword);
      } catch (err) {
        const mapped = friendlyAuthError(err, 'register');
        return { ok: false, code: mapped.code, message: mapped.message };
      }

      // 5. Record 48-hour cooldown timestamp in Firestore (server time) + localStorage
      const nowMs = Date.now();
      this._writeLocalPasswordChangeMs(this.currentUser.uid, nowMs);
      try {
        const serverTs = (global.firebase && global.firebase.firestore && global.firebase.firestore.FieldValue && global.firebase.firestore.FieldValue.serverTimestamp)
          ? global.firebase.firestore.FieldValue.serverTimestamp()
          : nowMs;
        await withTimeout(
          this.db.collection('users').doc(this.currentUser.uid).update({
            lastPasswordChangeAt: serverTs,
            lastPasswordChangeAtMs: nowMs,
            updatedAt: nowMs
          }),
          8000
        );
      } catch (err) {
        if (global.console && console.warn) {
          console.warn('[MixFirebase] Failed to persist lastPasswordChangeAt in Firestore:', err);
        }
      }

      return {
        ok: true,
        lastChangedAt: nowMs,
        nextAllowedAt: nowMs + PASSWORD_COOLDOWN_MS,
        message: 'Đổi mật khẩu thành công! Bạn chỉ có thể đổi mật khẩu tiếp sau 48 giờ.'
      };
    }

    // =========================================================================
    // Friends System (Send Request by Email, Accept, Decline, Unfriend)
    // =========================================================================

    async sendFriendRequest(targetEmailRaw) {
      this._ensureReady();
      if (!this.currentUser) {
        return { ok: false, code: 'auth-required', message: 'Bạn cần đăng nhập để kết bạn.' };
      }
      const targetEmail = normalizeEmail(targetEmailRaw);
      if (!targetEmail || targetEmail.indexOf('@') === -1) {
        return { ok: false, code: 'invalid-email', message: 'Vui lòng nhập email hợp lệ của người muốn kết bạn.' };
      }
      if (targetEmail === normalizeEmail(this.currentUser.email)) {
        return { ok: false, code: 'self-friend', message: 'Bạn không thể tự kết bạn với chính mình.' };
      }

      try {
        // Ensure our own profile exists in Firestore too (surface Firestore setup errors immediately!)
        const ownSync = await withTimeout(this.ensureUserProfile(this.currentUser), 9000);
        if (!ownSync.ok && ownSync.code && ownSync.code !== 'db-error') {
          return { ok: false, code: ownSync.code, message: ownSync.message };
        }

        const targetUser = await withTimeout(this._findUserByEmail(targetEmailRaw), 9000);
        if (!targetUser || !targetUser.uid) {
          return {
            ok: false,
            code: 'user-not-found',
            message: 'Không tìm thấy hồ sơ tài khoản Mix-chess cho email "' + targetEmail + '". Hãy kiểm tra đúng email và chắc chắn người đó đã đăng nhập lại một lần sau khi tạo tài khoản.'
          };
        }

        if (targetUser.uid === this.currentUser.uid) {
          return { ok: false, code: 'self-friend', message: 'Bạn không thể tự kết bạn với chính mình.' };
        }

        const pairId = makePairId(this.currentUser.uid, targetUser.uid);
        const ref = this.db.collection('friendships').doc(pairId);
        const existing = await withTimeout(this._findExistingFriendship(targetUser.uid), 9000);

        if (existing && existing.data) {
          const ex = existing.data;
          const existingRef = this.db.collection('friendships').doc(existing.id);
          if (ex.status === 'accepted') {
            return { ok: false, code: 'already-friends', message: 'Bạn và ' + targetUser.displayName + ' đã là bạn bè rồi!' };
          }
          if (ex.status === 'pending') {
            if (ex.requestedBy === this.currentUser.uid) {
              return { ok: false, code: 'already-pending', message: 'Bạn đã gửi lời mời kết bạn cho ' + targetUser.displayName + ' rồi.' };
            }
            // They already sent us a request -> auto-accept!
            await existingRef.update({ status: 'accepted', updatedAt: Date.now() });
            return { ok: true, autoAccepted: true, message: 'Đã trở thành bạn bè với ' + targetUser.displayName + '!' };
          }
        }

        const now = Date.now();
        const profiles = {};
        profiles[this.currentUser.uid] = {
          uid: this.currentUser.uid,
          name: this.currentUser.displayName,
          email: this.currentUser.email
        };
        profiles[targetUser.uid] = {
          uid: targetUser.uid,
          name: targetUser.displayName || targetEmail.split('@')[0],
          email: targetUser.email
        };

        await ref.set({
          id: pairId,
          users: [this.currentUser.uid, targetUser.uid].sort(),
          profiles: profiles,
          status: 'pending',
          requestedBy: this.currentUser.uid,
          createdAt: now,
          updatedAt: now
        });

        return { ok: true, message: 'Đã gửi lời mời kết bạn tới ' + profiles[targetUser.uid].name + '!' };
      } catch (err) {
        if (global.console && console.warn) {
          console.warn('[MixFirebase] sendFriendRequest error:', err);
        }
        const mapped = friendlyDbError(err);
        return { ok: false, code: mapped.code, message: mapped.message };
      }
    }

    async acceptFriendRequest(pairId) {
      this._ensureReady();
      if (!this.currentUser || !pairId) return { ok: false, message: 'Yêu cầu không hợp lệ.' };
      try {
        const ref = this.db.collection('friendships').doc(pairId);
        const snap = await ref.get();
        if (!snap.exists) return { ok: false, message: 'Lời mời kết bạn không còn tồn tại.' };
        const data = snap.data();
        if (data.requestedBy === this.currentUser.uid) {
          return { ok: false, message: 'Không thể tự chấp nhận lời mời do bạn gửi.' };
        }
        await ref.update({ status: 'accepted', updatedAt: Date.now() });
        return { ok: true };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async removeFriendship(pairId) {
      this._ensureReady();
      if (!this.currentUser || !pairId) return { ok: false, message: 'Yêu cầu không hợp lệ.' };
      try {
        await this.db.collection('friendships').doc(pairId).delete();
        return { ok: true };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    // =========================================================================
    // Friend-Only Match Invites (Invite -> Pick Game & Settings -> Accept -> Room)
    // =========================================================================

    async sendMatchInvite(friendProfile, config) {
      this._ensureReady();
      if (!this.currentUser) {
        return { ok: false, code: 'auth-required', message: 'Bạn cần đăng nhập để mời đấu Online.' };
      }
      if (!friendProfile || !friendProfile.uid) {
        return { ok: false, code: 'invalid-friend', message: 'Vui lòng chọn một người bạn để mời.' };
      }

      try {
        // Strictly enforce: can ONLY invite accepted friends (query-based so non-existent doc never triggers PERMISSION_DENIED)
        const existing = await this._findExistingFriendship(friendProfile.uid);
        if (!existing || !existing.data || existing.data.status !== 'accepted') {
          return {
            ok: false,
            code: 'not-friends',
            message: 'Chỉ có thể mời đấu với những người đã kết bạn!'
          };
        }

        const inviteId = makeUniqueId('inv');
        const hostColor = Number(config.hostColor) === 2 ? 2 : 1;
        const now = Date.now();

        const inviteDoc = {
          id: inviteId,
          participants: [this.currentUser.uid, friendProfile.uid],
          from: {
            uid: this.currentUser.uid,
            name: this.currentUser.displayName,
            email: this.currentUser.email
          },
          to: {
            uid: friendProfile.uid,
            name: friendProfile.name || 'Bạn bè',
            email: friendProfile.email || ''
          },
          status: 'pending', // 'pending' | 'accepted' | 'declined' | 'cancelled'
          gameType: ['checkers', 'xiangqi', 'caro', 'commander', 'chess'].indexOf(config.gameType) !== -1
            ? config.gameType
            : 'go',
          hostColor: hostColor,
          config: {
            size: Number(config.size) || (config.gameType === 'checkers' ? 10 : 19),
            ruleset: config.ruleset === 'chinese' ? 'chinese' : 'japanese',
            komi: config.komi !== undefined ? Number(config.komi) : (config.ruleset === 'chinese' ? 7.5 : 6.5),
            handicap: Number(config.handicap) || 0,
            checkersVariant: config.checkersVariant === 'english' ? 'english' : 'international',
            checkersMandatoryCapture: config.checkersMandatoryCapture !== false,
            caroVariant: config.caroVariant === 'gomoku' ? 'gomoku' : 'vietnamese',
            timerMinutes: Number(config.timerMinutes) || 0,
            allowUndo: config.allowUndo !== undefined ? Boolean(config.allowUndo) : false
          },
          roomId: null,
          createdAt: now,
          updatedAt: now
        };

        await this.db.collection('matchInvites').doc(inviteId).set(inviteDoc);
        return { ok: true, invite: inviteDoc };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async acceptMatchInvite(inviteId) {
      this._ensureReady();
      if (!this.currentUser || !inviteId) {
        return { ok: false, message: 'Lời mời không hợp lệ.' };
      }

      try {
        const invRef = this.db.collection('matchInvites').doc(inviteId);
        const invSnap = await invRef.get();
        if (!invSnap.exists) {
          return { ok: false, message: 'Lời mời đấu không còn tồn tại.' };
        }
        const inv = invSnap.data();
        if (inv.to.uid !== this.currentUser.uid) {
          return { ok: false, message: 'Bạn không phải người nhận lời mời này.' };
        }
        if (inv.status !== 'pending') {
          return { ok: false, message: 'Lời mời này đã được xử lý hoặc bị hủy.' };
        }

        // Verify still accepted friends
        const existing = await this._findExistingFriendship(inv.from.uid);
        if (!existing || !existing.data || existing.data.status !== 'accepted') {
          return { ok: false, message: 'Hai bạn chưa phải là bạn bè.' };
        }

        const roomId = makeUniqueId('room');
        const hostColor = inv.hostColor === 2 ? 2 : 1;
        const guestColor = hostColor === 1 ? 2 : 1;
        const now = Date.now();

        const roomDoc = {
          id: roomId,
          inviteId: inviteId,
          status: 'playing', // Both players enter live match immediately!
          gameType: inv.gameType,
          config: inv.config,
          host: {
            uid: inv.from.uid,
            name: inv.from.name,
            color: hostColor
          },
          guest: {
            uid: this.currentUser.uid,
            name: this.currentUser.displayName,
            color: guestColor
          },
          actions: [],
          version: 0,
          createdAt: now,
          updatedAt: now
        };

        await this.db.collection('rooms').doc(roomId).set(roomDoc);
        await invRef.update({
          status: 'accepted',
          roomId: roomId,
          updatedAt: now
        });

        return {
          ok: true,
          roomId: roomId,
          room: roomDoc,
          myColor: guestColor,
          role: 'guest'
        };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async declineOrCancelInvite(inviteId, newStatus) {
      this._ensureReady();
      if (!this.currentUser || !inviteId) return { ok: false };
      try {
        await this.db.collection('matchInvites').doc(inviteId).update({
          status: newStatus === 'cancelled' ? 'cancelled' : 'declined',
          updatedAt: Date.now()
        });
        return { ok: true };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async getRoom(roomId) {
      this._ensureReady();
      if (!roomId) return { ok: false, message: 'Thiếu mã phòng.' };
      try {
        const snap = await this.db.collection('rooms').doc(roomId).get();
        if (!snap.exists) return { ok: false, message: 'Phòng đấu không tồn tại.' };
        const room = snap.data();
        const me = this.currentUser;
        let myColor = 1;
        let role = 'host';
        if (room.guest && me && room.guest.uid === me.uid) {
          myColor = room.guest.color;
          role = 'guest';
        } else if (room.host && me && room.host.uid === me.uid) {
          myColor = room.host.color;
          role = 'host';
        }
        return { ok: true, roomId: roomId, room: room, myColor: myColor, role: role };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    // =========================================================================
    // 10-Character Room Code System (Create -> Join -> Confirm Ready -> Play)
    // =========================================================================

    normalizeRoomCode(raw) {
      return normalizeRoomCode(raw);
    }

    isValidRoomCode(raw) {
      return isValidRoomCode(raw);
    }

    generateRoomCode() {
      return generateRoomCode();
    }

    async createRoomWithCode(rawCode, config) {
      this._ensureReady();
      if (!this.currentUser) {
        return { ok: false, code: 'auth-required', message: 'Bạn cần đăng nhập để tạo phòng.' };
      }
      const code = normalizeRoomCode(rawCode);
      if (!isValidRoomCode(code)) {
        return {
          ok: false,
          code: 'invalid-room-code',
          message: 'Mã phòng phải gồm đúng 10 ký tự (chỉ chữ in hoa A–Z và số 0–9, không dấu cách hay ký tự đặc biệt).'
        };
      }

      const cfg = config || {};
      const gameType = ['checkers', 'xiangqi', 'caro', 'commander', 'chess', 'shogi'].indexOf(cfg.gameType) !== -1
        ? cfg.gameType
        : 'go';
      const hostColor = Number(cfg.hostColor) === 2 ? 2 : 1;
      const now = Date.now();
      const ref = this.db.collection('rooms').doc(code);

      try {
        // Check if an active room already uses this code
        let existingSnap = null;
        try {
          existingSnap = await withTimeout(ref.get(), 8000);
        } catch (readErr) {
          // If permission-denied on an existing room owned by someone else, code is taken!
          if (readErr && readErr.code === 'permission-denied') {
            return { ok: false, code: 'code-taken', message: 'Mã phòng này đang được người chơi khác sử dụng. Vui lòng chọn mã khác.' };
          }
          throw readErr;
        }
        if (existingSnap && existingSnap.exists) {
          const ex = existingSnap.data() || {};
          if (ex.status !== 'finished') {
            return { ok: false, code: 'code-taken', message: 'Mã phòng "' + code + '" đang hoạt động. Vui lòng chọn mã khác.' };
          }
        }

        const roomDoc = {
          id: code,
          roomCode: code,
          mode: 'code',
          status: 'waiting', // 'waiting' | 'ready' | 'playing' | 'finished'
          gameType: gameType,
          config: {
            size: Number(cfg.size) || (gameType === 'checkers' ? 10 : 19),
            ruleset: cfg.ruleset === 'chinese' ? 'chinese' : 'japanese',
            komi: cfg.komi !== undefined ? Number(cfg.komi) : (cfg.ruleset === 'chinese' ? 7.5 : 6.5),
            handicap: Number(cfg.handicap) || 0,
            checkersVariant: cfg.checkersVariant === 'english' ? 'english' : 'international',
            checkersMandatoryCapture: cfg.checkersMandatoryCapture !== false,
            caroVariant: cfg.caroVariant === 'gomoku' ? 'gomoku' : 'vietnamese',
            timerMinutes: Number(cfg.timerMinutes) || 0,
            allowUndo: Boolean(cfg.allowUndo)
          },
          host: {
            uid: this.currentUser.uid,
            name: this.currentUser.displayName,
            color: hostColor,
            ready: false
          },
          guest: null,
          actions: [],
          version: 0,
          createdAt: now,
          updatedAt: now
        };

        await withTimeout(ref.set(roomDoc), 9000);
        return {
          ok: true,
          roomId: code,
          room: roomDoc,
          myColor: hostColor,
          role: 'host'
        };
      } catch (err) {
        if (err && err.code === 'permission-denied') {
          return { ok: false, code: 'code-taken', message: 'Mã phòng này đang được sử dụng hoặc chưa cập nhật Firestore Rules. Vui lòng kiểm tra lại.' };
        }
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async joinRoomByCode(rawCode) {
      this._ensureReady();
      if (!this.currentUser) {
        return { ok: false, code: 'auth-required', message: 'Bạn cần đăng nhập để vào phòng.' };
      }
      const code = normalizeRoomCode(rawCode);
      if (!isValidRoomCode(code)) {
        return {
          ok: false,
          code: 'invalid-room-code',
          message: 'Mã phòng phải gồm đúng 10 ký tự (chỉ chữ in hoa A–Z và số 0–9, không dấu cách hay ký tự đặc biệt).'
        };
      }

      const ref = this.db.collection('rooms').doc(code);
      try {
        let result = null;
        await this.db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists) {
            throw { custom: true, code: 'room-not-found', message: 'Không tìm thấy phòng đấu với mã "' + code + '".' };
          }
          const room = snap.data();
          const me = this.currentUser;

          // If this user is already the host, let them re-enter
          if (room.host && room.host.uid === me.uid) {
            result = { ok: true, roomId: code, room: room, myColor: room.host.color, role: 'host' };
            return;
          }
          // If this user is already the guest, let them re-enter
          if (room.guest && room.guest.uid === me.uid) {
            result = { ok: true, roomId: code, room: room, myColor: room.guest.color, role: 'guest' };
            return;
          }

          if (room.status === 'finished') {
            throw { custom: true, code: 'room-finished', message: 'Phòng đấu này đã kết thúc.' };
          }
          if (room.guest || room.status !== 'waiting') {
            throw { custom: true, code: 'room-full', message: 'Phòng đấu "' + code + '" đã đủ người chơi.' };
          }
          if (Array.isArray(room.blockedUids) && room.blockedUids.indexOf(me.uid) !== -1) {
            throw { custom: true, code: 'room-blocked', message: 'Bạn đã bị chủ phòng chặn khỏi phòng đấu này.' };
          }

          const hostColor = (room.host && room.host.color === 2) ? 2 : 1;
          const guestColor = hostColor === 1 ? 2 : 1;
          const guestObj = {
            uid: me.uid,
            name: me.displayName,
            color: guestColor,
            ready: false
          };
          const now = Date.now();
          tx.update(ref, {
            guest: guestObj,
            status: 'ready',
            updatedAt: now
          });

          const nextRoom = Object.assign({}, room, { guest: guestObj, status: 'ready', updatedAt: now });
          result = { ok: true, roomId: code, room: nextRoom, myColor: guestColor, role: 'guest' };
        });
        return result || { ok: false, message: 'Không thể vào phòng.' };
      } catch (err) {
        if (err && err.custom) return { ok: false, code: err.code, message: err.message };
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async confirmRoomReady(roomId) {
      this._ensureReady();
      if (!this.currentUser || !roomId) return { ok: false, message: 'Thiếu thông tin phòng.' };
      const ref = this.db.collection('rooms').doc(roomId);
      try {
        let nextStatus = 'ready';
        await this.db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists) throw { custom: true, message: 'Phòng đấu không còn tồn tại.' };
          const room = snap.data();
          const me = this.currentUser;
          const host = room.host ? Object.assign({}, room.host) : null;
          const guest = room.guest ? Object.assign({}, room.guest) : null;

          if (host && host.uid === me.uid) {
            host.ready = true;
          } else if (guest && guest.uid === me.uid) {
            guest.ready = true;
          } else {
            throw { custom: true, message: 'Bạn không thuộc phòng đấu này.' };
          }

          const bothReady = Boolean(host && host.ready && guest && guest.ready);
          nextStatus = bothReady ? 'playing' : (guest ? 'ready' : 'waiting');

          tx.update(ref, {
            host: host,
            guest: guest,
            status: nextStatus,
            updatedAt: Date.now()
          });
        });
        return { ok: true, status: nextStatus };
      } catch (err) {
        if (err && err.custom) return { ok: false, message: err.message };
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    // =========================================================================
    // Public Online Matches Lobby (No Room Code — Anyone Can Join -> Both Confirm)
    // =========================================================================

    async createPublicRoom(config) {
      this._ensureReady();
      if (!this.currentUser) {
        return { ok: false, code: 'auth-required', message: 'Bạn cần đăng nhập để tạo ván đấu công khai.' };
      }
      const cfg = config || {};
      const gameType = ['checkers', 'xiangqi', 'caro', 'commander', 'chess', 'shogi'].indexOf(cfg.gameType) !== -1
        ? cfg.gameType
        : 'go';
      const hostColor = Number(cfg.hostColor) === 2 ? 2 : 1;
      const roomId = makeUniqueId('pub');
      const now = Date.now();

      const roomDoc = {
        id: roomId,
        roomCode: null,
        mode: 'public',
        status: 'waiting', // 'waiting' | 'ready' | 'playing' | 'finished'
        gameType: gameType,
        config: {
          size: Number(cfg.size) || (gameType === 'checkers' ? 10 : 19),
          ruleset: cfg.ruleset === 'chinese' ? 'chinese' : 'japanese',
          komi: cfg.komi !== undefined ? Number(cfg.komi) : (cfg.ruleset === 'chinese' ? 7.5 : 6.5),
          handicap: Number(cfg.handicap) || 0,
          checkersVariant: cfg.checkersVariant === 'english' ? 'english' : 'international',
          checkersMandatoryCapture: cfg.checkersMandatoryCapture !== false,
          caroVariant: cfg.caroVariant === 'gomoku' ? 'gomoku' : 'vietnamese',
          timerMinutes: Number(cfg.timerMinutes) || 0,
          allowUndo: Boolean(cfg.allowUndo)
        },
        host: {
          uid: this.currentUser.uid,
          name: this.currentUser.displayName,
          color: hostColor,
          ready: false
        },
        guest: null,
        actions: [],
        version: 0,
        createdAt: now,
        updatedAt: now
      };

      try {
        await withTimeout(this.db.collection('rooms').doc(roomId).set(roomDoc), 9000);
        return { ok: true, roomId: roomId, room: roomDoc, myColor: hostColor, role: 'host' };
      } catch (err) {
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async joinPublicRoom(roomId) {
      this._ensureReady();
      if (!this.currentUser || !roomId) {
        return { ok: false, message: 'Thông tin phòng không hợp lệ.' };
      }
      const ref = this.db.collection('rooms').doc(roomId);
      try {
        let result = null;
        await this.db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists) {
            throw { custom: true, message: 'Ván đấu công khai này không còn tồn tại.' };
          }
          const room = snap.data();
          const me = this.currentUser;

          if (room.host && room.host.uid === me.uid) {
            result = { ok: true, roomId: roomId, room: room, myColor: room.host.color, role: 'host' };
            return;
          }
          if (room.guest && room.guest.uid === me.uid) {
            result = { ok: true, roomId: roomId, room: room, myColor: room.guest.color, role: 'guest' };
            return;
          }
          if (room.mode !== 'public' || room.status !== 'waiting' || room.guest) {
            throw { custom: true, message: 'Ván đấu này đã có người tham gia hoặc đã kết thúc.' };
          }
          if (Array.isArray(room.blockedUids) && room.blockedUids.indexOf(me.uid) !== -1) {
            throw { custom: true, message: 'Bạn đã bị chủ phòng chặn khỏi ván đấu này.' };
          }

          const hostColor = (room.host && room.host.color === 2) ? 2 : 1;
          const guestColor = hostColor === 1 ? 2 : 1;
          const guestObj = {
            uid: me.uid,
            name: me.displayName,
            color: guestColor,
            ready: false
          };
          const now = Date.now();
          tx.update(ref, { guest: guestObj, status: 'ready', updatedAt: now });
          result = {
            ok: true,
            roomId: roomId,
            room: Object.assign({}, room, { guest: guestObj, status: 'ready', updatedAt: now }),
            myColor: guestColor,
            role: 'guest'
          };
        });
        return result || { ok: false, message: 'Không thể tham gia ván đấu.' };
      } catch (err) {
        if (err && err.custom) return { ok: false, message: err.message };
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    subscribePublicRooms(onList, onError) {
      this.unsubscribePublicRooms();
      if (!this.db || !this.currentUser) return;
      try {
        // Single-field filter (mode == 'public') avoids composite index requirements!
        // Note: Firestore rules restrict list to waiting public rooms (or own rooms).
        this._publicRoomsUnsub = this.db
          .collection('rooms')
          .where('mode', '==', 'public')
          .where('status', '==', 'waiting')
          .onSnapshot(
            (snap) => {
              const list = [];
              snap.forEach((doc) => {
                const d = doc.data();
                if (d && d.status === 'waiting' && d.mode === 'public' && !d.guest) {
                  list.push(d);
                }
              });
              list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
              if (onList) onList(list);
            },
            (err) => {
              if (onError) onError(friendlyDbError(err));
            }
          );
      } catch (err) {
        if (onError) onError(friendlyDbError(err));
      }
    }

    unsubscribePublicRooms() {
      if (this._publicRoomsUnsub) {
        try { this._publicRoomsUnsub(); } catch (_) { }
        this._publicRoomsUnsub = null;
      }
    }

    async kickGuest(roomId, shouldBlock) {
      this._ensureReady();
      if (!this.currentUser || !roomId) return { ok: false, message: 'Thiếu thông tin phòng.' };
      const ref = this.db.collection('rooms').doc(roomId);
      try {
        let kickedName = 'Người chơi';
        await this.db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists) throw { custom: true, message: 'Phòng đấu không còn tồn tại.' };
          const room = snap.data();
          const me = this.currentUser;
          if (!room.host || room.host.uid !== me.uid) {
            throw { custom: true, message: 'Chỉ chủ phòng mới có quyền kích hoặc chặn.' };
          }
          if (room.status !== 'ready' || !room.guest) {
            throw { custom: true, message: 'Không thể kích hoặc chặn khi trận đang diễn ra.' };
          }
          if (room.host.ready) {
            throw { custom: true, message: 'Không thể kích hoặc chặn sau khi đã xác nhận đấu.' };
          }

          kickedName = room.guest.name || 'Người chơi';
          const blocked = Array.isArray(room.blockedUids) ? room.blockedUids.slice() : [];
          if (shouldBlock && blocked.indexOf(room.guest.uid) === -1) {
            blocked.push(room.guest.uid);
          }

          tx.update(ref, {
            guest: null,
            host: Object.assign({}, room.host, { ready: false }),
            status: 'waiting',
            blockedUids: blocked,
            lastKickedUid: room.guest.uid,
            lastKickedReason: shouldBlock ? 'blocked' : 'kicked',
            updatedAt: Date.now()
          });
        });
        return { ok: true, kickedName: kickedName, blocked: Boolean(shouldBlock) };
      } catch (err) {
        if (err && err.custom) return { ok: false, message: err.message };
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async guestLeaveReadyRoom(roomId) {
      this._ensureReady();
      if (!this.currentUser || !roomId) return { ok: false };
      const ref = this.db.collection('rooms').doc(roomId);
      try {
        await this.db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists) return;
          const room = snap.data();
          if (room.guest && room.guest.uid === this.currentUser.uid && room.status === 'ready') {
            tx.update(ref, {
              guest: null,
              host: room.host ? Object.assign({}, room.host, { ready: false }) : null,
              status: 'waiting',
              updatedAt: Date.now()
            });
          }
        });
        return { ok: true };
      } catch (_) {
        return { ok: false };
      }
    }

    // =========================================================================
    // Real-Time Social Subscriptions (Friends + Match Invites)
    // =========================================================================

    subscribeSocial(callbacks) {
      this.unsubscribeSocial();
      if (!this.db || !this.currentUser) return;

      this.ensureUserProfile(this.currentUser).catch(function () { });

      const myUid = this.currentUser.uid;
      const cbs = callbacks || {};

      // 1. Friendships listener
      try {
        this._friendsUnsub = this.db
          .collection('friendships')
          .where('users', 'array-contains', myUid)
          .onSnapshot(
            (snap) => {
              const accepted = [];
              const incoming = [];
              const outgoing = [];

              snap.forEach((doc) => {
                const d = doc.data();
                if (!d || !Array.isArray(d.users)) return;
                const otherUid = d.users.find((u) => u !== myUid);
                const otherProfile = (d.profiles && d.profiles[otherUid]) || { uid: otherUid, name: 'Kỳ thủ', email: '' };
                const item = { pairId: doc.id, other: otherProfile, status: d.status, requestedBy: d.requestedBy, updatedAt: d.updatedAt || 0 };

                if (d.status === 'accepted') accepted.push(item);
                else if (d.status === 'pending') {
                  if (d.requestedBy === myUid) outgoing.push(item);
                  else incoming.push(item);
                }
              });

              accepted.sort((a, b) => a.other.name.localeCompare(b.other.name));
              incoming.sort((a, b) => b.updatedAt - a.updatedAt);
              outgoing.sort((a, b) => b.updatedAt - a.updatedAt);

              if (cbs.onFriends) cbs.onFriends({ accepted, incoming, outgoing });
            },
            (err) => {
              if (cbs.onError) cbs.onError(friendlyDbError(err));
            }
          );
      } catch (err) {
        if (cbs.onError) cbs.onError(friendlyDbError(err));
      }

      // 2. Match Invites listener
      try {
        this._invitesUnsub = this.db
          .collection('matchInvites')
          .where('participants', 'array-contains', myUid)
          .onSnapshot(
            (snap) => {
              const incoming = [];
              const outgoing = [];
              const acceptedForMe = [];
              const cutoff = Date.now() - 4 * 60 * 60 * 1000;

              snap.forEach((doc) => {
                const d = doc.data();
                if (!d || (d.createdAt && d.createdAt < cutoff)) return;
                if (d.status === 'pending') {
                  if (d.to && d.to.uid === myUid) incoming.push(d);
                  else if (d.from && d.from.uid === myUid) outgoing.push(d);
                } else if (d.status === 'accepted' && d.roomId && d.from && d.from.uid === myUid) {
                  acceptedForMe.push(d);
                }
              });

              incoming.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
              outgoing.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
              acceptedForMe.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

              if (cbs.onInvites) cbs.onInvites({ incoming, outgoing, acceptedForMe });
            },
            (err) => {
              if (cbs.onError) cbs.onError(friendlyDbError(err));
            }
          );
      } catch (err) {
        if (cbs.onError) cbs.onError(friendlyDbError(err));
      }
    }

    unsubscribeSocial() {
      if (this._friendsUnsub) {
        try { this._friendsUnsub(); } catch (_) { }
        this._friendsUnsub = null;
      }
      if (this._invitesUnsub) {
        try { this._invitesUnsub(); } catch (_) { }
        this._invitesUnsub = null;
      }
    }

    // =========================================================================
    // Active Match Room Sync & Cleanup
    // =========================================================================

    async pushAction(roomId, action, extraUpdates) {
      this._ensureReady();
      if (!this.currentUser || !roomId) return { ok: false, message: 'Chưa kết nối phòng đấu.' };

      const ref = this.db.collection('rooms').doc(roomId);
      try {
        await this.db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists) throw { custom: true, message: 'Phòng đấu không còn tồn tại.' };
          const data = snap.data();
          const nextActions = Array.isArray(data.actions) ? data.actions.slice() : [];
          nextActions.push(Object.assign({ ts: Date.now(), uid: this.currentUser.uid }, action));

          const patch = Object.assign({
            actions: nextActions,
            version: (data.version || 0) + 1,
            updatedAt: Date.now()
          }, extraUpdates || {});

          tx.update(ref, patch);
        });
        return { ok: true };
      } catch (err) {
        if (err && err.custom) return { ok: false, message: err.message };
        return Object.assign({ ok: false }, friendlyDbError(err));
      }
    }

    async deleteRoom(roomId) {
      if (!this.db || !this.currentUser || !roomId) return { ok: false };
      try {
        await this.db.collection('rooms').doc(roomId).delete();
        return { ok: true };
      } catch (_) {
        return { ok: false };
      }
    }

    subscribeRoom(roomId, onUpdate, onError) {
      this.unsubscribeRoom();
      if (!this.db || !roomId) return;
      const ref = this.db.collection('rooms').doc(roomId);
      this._roomUnsub = ref.onSnapshot(
        (snap) => {
          if (!snap.exists) {
            if (onUpdate) onUpdate(null);
          } else {
            if (onUpdate) onUpdate(snap.data());
          }
        },
        (err) => {
          if (onError) onError(friendlyDbError(err));
        }
      );
    }

    unsubscribeRoom() {
      if (this._roomUnsub) {
        try { this._roomUnsub(); } catch (_) { }
        this._roomUnsub = null;
      }
    }
  }

  global.MixFirebase = new MixFirebaseService();
  global.MixLocalHistory = LocalMatchHistory;
  global.MixFirebaseConfig = FIREBASE_CONFIG;
})(window);
