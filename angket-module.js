/* ============================================================================
 * SISTEM ANGKET DINAMIS MANDIRI — SIAN / SIAP
 * File: angket-module.js (dimuat oleh angket.html)
 * Hemat Kuota Firestore: 100% one-time getDoc/getDocs (0 onSnapshot)
 * ============================================================================ */

(function () {
    'use strict';

    const PRIMARY_ADMIN_EMAILS = ['admin.sianusantara@gmail.com', 'mryamin3@gmail.com'];
    const CACHE_TTL_MS = 30 * 60 * 1000; // 30 menit
    const PROFILE_CACHE_KEY = 'sian_angket_profile_cache';
    const PENGURUS_CACHE_KEY = 'sian_angket_pengurus_cache';

    const QUESTION_TYPES = [
        { value: 'text', label: 'Jawaban Singkat' },
        { value: 'textarea', label: 'Uraian / Paragraf' },
        { value: 'radio', label: 'Pilihan Ganda (1 Jawaban)' },
        { value: 'checkbox', label: 'Kotak Centang (Multi-Pilihan)' },
        { value: 'select', label: 'Dropdown Pilihan' },
        { value: 'rating', label: 'Skala Penilaian (1–5)' },
        { value: 'number', label: 'Angka' },
        { value: 'date', label: 'Tanggal (YYYY-MM-DD)' }
    ];

    const state = {
        fbReady: false,
        authChecked: false,
        firebaseUser: null,
        currentUser: null,
        authError: '',
        // Routing
        activeSlug: null, // null = daftar angket, string = detail angket
        // Data
        formsList: [],
        formsLoaded: false,
        currentForm: null,
        myResponse: null,
        isEditingMyResponse: false,
        // Rekap (lazy loaded)
        activeTab: 'isi', // 'isi' | 'rekap'
        rekapList: [],
        rekapLoadedSlug: null,
        pengurusList: [],
        rekapFilterSektor: 'ALL',
        rekapSearch: '',
        // Builder state
        builderMode: 'create', // 'create' | 'edit'
        builderDraft: null
    };

    // ========================================================================
    // UTILITIES
    // ========================================================================
    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function sanitizeDocId(email) {
        return String(email || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '_');
    }

    function slugify(str) {
        return String(str || '')
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 60);
    }

    function normalizeSektor(s) {
        return String(s || '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();
    }

    function isSameSektor(a, b) {
        const na = normalizeSektor(a);
        const nb = normalizeSektor(b);
        if (!na || !nb) return false;
        return na === nb;
    }

    function formatDateTime(iso) {
        if (!iso) return '-';
        try {
            const d = new Date(iso);
            if (isNaN(d.getTime())) return String(iso);
            return d.toLocaleDateString('id-ID', {
                day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            });
        } catch (_) {
            return String(iso);
        }
    }

    // ========================================================================
    // ROLE HELPERS (Konsisten dengan index.html)
    // ========================================================================
    function isPrimaryAdminEmail(email) {
        return PRIMARY_ADMIN_EMAILS.includes(String(email || '').toLowerCase().trim());
    }

    function isAdmin(u) {
        if (!u) return false;
        return isPrimaryAdminEmail(u.email) || u.isAdmin === true || u.dualAdmin === true || u.role === 'admin';
    }

    function isKetuaAsrama(u) {
        if (!u || isAdmin(u)) return false;
        return u.isKetuaAsrama === true || u.role === 'ketua_asrama';
    }

    function isKetuaSektor(u) {
        if (!u || isAdmin(u) || isKetuaAsrama(u)) return false;
        return u.isKetuaLantai === true || u.role === 'ketua_sektor';
    }

    function canViewRekap(u) {
        return isAdmin(u) || isKetuaAsrama(u) || isKetuaSektor(u);
    }

    function canExportRekap(u) {
        return canViewRekap(u);
    }

    function getRoleLabel(u) {
        if (!u) return 'Tamu';
        if (isAdmin(u)) return 'Admin';
        if (isKetuaAsrama(u)) return 'Ketua Asrama';
        if (isKetuaSektor(u)) return 'Ketua Sektor';
        return 'Murobbi';
    }

    function getRoleBadgeClass(u) {
        if (isAdmin(u)) return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40';
        if (isKetuaAsrama(u)) return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
        if (isKetuaSektor(u)) return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    }

    // ========================================================================
    // CUSTOM UI: TOAST, MODAL, CONFIRM (NO NATIVE DIALOG)
    // ========================================================================
    function showToast(message, type = 'info') {
        const container = document.getElementById('angket-toast-container');
        if (!container) return;
        const colors = {
            success: 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100',
            error: 'bg-rose-950/95 border-rose-500/50 text-rose-100',
            warning: 'bg-amber-950/95 border-amber-500/50 text-amber-100',
            info: 'bg-slate-900/95 border-slate-600/70 text-slate-100'
        };
        const icons = {
            success: 'ph-bold ph-check-circle text-emerald-400',
            error: 'ph-bold ph-x-circle text-rose-400',
            warning: 'ph-bold ph-warning-circle text-amber-400',
            info: 'ph-bold ph-info text-sky-400'
        };
        const el = document.createElement('div');
        el.className = `toast-enter pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-xl text-xs font-medium ${colors[type] || colors.info}`;
        el.innerHTML = `<i class="${icons[type] || icons.info} text-base shrink-0"></i><span class="leading-snug">${escapeHtml(message)}</span>`;
        container.appendChild(el);
        setTimeout(() => {
            el.style.opacity = '0';
            el.style.transition = 'opacity 0.2s ease';
            setTimeout(() => el.remove(), 220);
        }, 3200);
    }

    function openAngketModal(title, bodyHtml) {
        const backdrop = document.getElementById('angket-modal-backdrop');
        const titleEl = document.getElementById('angket-modal-title');
        const bodyEl = document.getElementById('angket-modal-body');
        if (!backdrop || !titleEl || !bodyEl) return;
        titleEl.textContent = title;
        bodyEl.innerHTML = bodyHtml;
        backdrop.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    }

    function closeAngketModal() {
        const backdrop = document.getElementById('angket-modal-backdrop');
        if (!backdrop) return;
        backdrop.classList.add('hidden');
        document.body.style.overflow = '';
    }

    function appConfirm(message, options = {}) {
        return new Promise((resolve) => {
            const backdrop = document.getElementById('angket-confirm-backdrop');
            const titleEl = document.getElementById('angket-confirm-title');
            const msgEl = document.getElementById('angket-confirm-msg');
            const okBtn = document.getElementById('angket-confirm-ok');
            const cancelBtn = document.getElementById('angket-confirm-cancel');
            if (!backdrop || !okBtn || !cancelBtn) return resolve(false);

            titleEl.textContent = options.title || 'Konfirmasi';
            msgEl.textContent = message;
            okBtn.textContent = options.okText || 'Ya, Lanjutkan';
            okBtn.className = options.danger
                ? 'px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer'
                : 'px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer';

            backdrop.classList.remove('hidden');

            const cleanup = (val) => {
                backdrop.classList.add('hidden');
                okBtn.onclick = null;
                cancelBtn.onclick = null;
                resolve(val);
            };
            okBtn.onclick = () => cleanup(true);
            cancelBtn.onclick = () => cleanup(false);
        });
    }

    async function copyToClipboard(text, successMsg = 'Link berhasil disalin!') {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
            } else {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                ta.remove();
            }
            showToast(successMsg, 'success');
        } catch (_) {
            showToast('Gagal menyalin ke clipboard.', 'error');
        }
    }

    // ========================================================================
    // ROUTING (/angket & /angket/:slug)
    // ========================================================================
    function parseSlugFromUrl() {
        const path = window.location.pathname.replace(/\/+$/, '');
        const match = path.match(/^\/angket\/([^/]+)$/);
        if (match && match[1]) {
            return decodeURIComponent(match[1]).trim();
        }
        const params = new URLSearchParams(window.location.search);
        const qSlug = params.get('slug');
        return qSlug ? qSlug.trim() : null;
    }

    function navigateTo(slug, push = true) {
        state.activeSlug = slug || null;
        state.activeTab = 'isi';
        state.isEditingMyResponse = false;
        state.rekapSearch = '';
        state.rekapFilterSektor = 'ALL';
        const targetUrl = slug ? `/angket/${encodeURIComponent(slug)}` : '/angket';
        if (push && window.location.pathname !== targetUrl) {
            window.history.pushState({ slug: state.activeSlug }, '', targetUrl);
        }
        if (state.currentUser) {
            if (state.activeSlug) {
                loadAndRenderFormDetail(state.activeSlug);
            } else {
                loadAndRenderFormList();
            }
        } else {
            renderApp();
        }
    }

    window.addEventListener('popstate', () => {
        state.activeSlug = parseSlugFromUrl();
        state.activeTab = 'isi';
        state.isEditingMyResponse = false;
        if (state.currentUser) {
            if (state.activeSlug) {
                loadAndRenderFormDetail(state.activeSlug);
            } else {
                loadAndRenderFormList();
            }
        } else {
            renderApp();
        }
    });

    // ========================================================================
    // AUTH & PROFIL PENGURUS (Hemat Kuota: 1x getDoc + sessionStorage 30 mnt)
    // ========================================================================
    function getActiveTenantCode() {
        return window.ANGKET_FB?.ACTIVE_CONFIG?.kode || 'SIAN';
    }

    function readSessionCache(key, expectedEmail = null) {
        try {
            const raw = sessionStorage.getItem(key);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !parsed.timestamp) return null;
            if (parsed.tenant !== getActiveTenantCode()) return null;
            if (expectedEmail && parsed.email !== expectedEmail) return null;
            if (Date.now() - parsed.timestamp > CACHE_TTL_MS) return null;
            return parsed.data;
        } catch (_) {
            return null;
        }
    }

    function writeSessionCache(key, data, email = null) {
        try {
            sessionStorage.setItem(key, JSON.stringify({
                timestamp: Date.now(),
                tenant: getActiveTenantCode(),
                email: email || undefined,
                data
            }));
        } catch (_) {
            // Ignore quota errors
        }
    }

    async function loadUserProfile(firebaseUser) {
        const { db, doc, getDoc, getDocs, collection, query, where, signOut, auth } = window.ANGKET_FB;
        const email = String(firebaseUser.email || '').toLowerCase().trim();
        const docId = sanitizeDocId(email);

        // 1. Cek cache sessionStorage (30 menit) -> 0 read Firestore
        const cachedProfile = readSessionCache(PROFILE_CACHE_KEY, email);
        if (cachedProfile) {
            return cachedProfile;
        }

        if (isPrimaryAdminEmail(email)) {
            const snap = await getDoc(doc(db, 'pengurus', docId));
            const adminProfile = snap.exists()
                ? { id: snap.id, ...snap.data(), email, isAdmin: true }
                : {
                    id: docId,
                    email,
                    nama: firebaseUser.displayName || 'Administrator Pusat',
                    role: 'admin',
                    isAdmin: true,
                    sektor: 'Semua Sektor',
                    kamar: 'Semua Kamar',
                    status: 'approved'
                };
            writeSessionCache(PROFILE_CACHE_KEY, adminProfile, email);
            return adminProfile;
        }

        // 2. Ambil profil milik sendiri cukup 1x getDoc (tidak pernah tarik seluruh koleksi /pengurus)
        let userRecord = null;
        const snapDoc = await getDoc(doc(db, 'pengurus', docId));
        if (snapDoc.exists()) {
            userRecord = { id: snapDoc.id, ...snapDoc.data() };
        } else {
            const q = query(collection(db, 'pengurus'), where('email', '==', email));
            const qSnap = await getDocs(q);
            if (!qSnap.empty) {
                const d = qSnap.docs[0];
                userRecord = { id: d.id, ...d.data() };
            }
        }

        if (!userRecord) {
            await signOut(auth);
            state.authError = `Email ${email} belum terdaftar sebagai pengurus di sistem asrama.`;
            return null;
        }

        const st = String(userRecord.status || '').toLowerCase();
        if (st === 'pending' || st === 'menunggu') {
            await signOut(auth);
            state.authError = `Akun ${email} masih menunggu persetujuan Admin.`;
            return null;
        }
        if (st === 'rejected' || st === 'ditolak') {
            await signOut(auth);
            state.authError = `Pendaftaran akun ${email} ditolak oleh Admin.`;
            return null;
        }

        writeSessionCache(PROFILE_CACHE_KEY, userRecord, email);
        return userRecord;
    }

    async function handleGoogleLogin() {
        const { auth, provider, signInWithPopup, signInWithRedirect } = window.ANGKET_FB;
        state.authError = '';
        const btn = document.getElementById('btn-angket-login');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `<span class="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin"></span> <span>Menghubungkan Google...</span>`;
        }
        try {
            await signInWithPopup(auth, provider);
        } catch (err) {
            if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request')) {
                try {
                    await signInWithRedirect(auth, provider);
                    return;
                } catch (e2) {
                    state.authError = 'Gagal login Google: ' + (e2.message || e2.code);
                }
            } else if (err && err.code !== 'auth/popup-closed-by-user') {
                state.authError = 'Gagal login Google: ' + (err.message || err.code);
            }
            renderApp();
        }
    }

    async function handleLogout() {
        const ok = await appConfirm('Keluar dari akun SIAN di halaman angket ini?', {
            title: 'Keluar Akun',
            okText: 'Keluar'
        });
        if (!ok) return;
        const { auth, signOut } = window.ANGKET_FB;
        await signOut(auth);
        try {
            sessionStorage.removeItem(PROFILE_CACHE_KEY);
            sessionStorage.removeItem(PENGURUS_CACHE_KEY);
        } catch (_) {}
        state.currentUser = null;
        state.firebaseUser = null;
        state.formsList = [];
        state.formsLoaded = false;
        state.currentForm = null;
        state.myResponse = null;
        state.rekapList = [];
        state.rekapLoadedSlug = null;
        state.pengurusList = [];
        showToast('Berhasil keluar.', 'info');
        renderHeaderUser();
        renderApp();
    }

    // ========================================================================
    // FIRESTORE DATA OPERATIONS (ONE-TIME FETCH)
    // ========================================================================
    async function fetchFormsList(force = false) {
        if (state.formsLoaded && !force) return state.formsList;
        const { db, collection, getDocs } = window.ANGKET_FB;
        const snap = await getDocs(collection(db, 'angket_forms'));
        const list = [];
        snap.forEach((d) => {
            list.push({ slug: d.id, ...d.data() });
        });
        list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        state.formsList = list;
        state.formsLoaded = true;
        return list;
    }

    async function loadAndRenderFormList(force = false) {
        renderLoading('Memuat daftar angket...');
        try {
            await fetchFormsList(force);
            renderFormListView();
        } catch (err) {
            renderErrorBox('Gagal memuat daftar angket', err.message || String(err));
        }
    }

    async function loadAndRenderFormDetail(slug) {
        renderLoading('Memuat angket...');
        try {
            const { db, doc, getDoc } = window.ANGKET_FB;
            const formSnap = await getDoc(doc(db, 'angket_forms', slug));
            if (!formSnap.exists()) {
                state.currentForm = null;
                renderNotFoundView(slug);
                return;
            }
            state.currentForm = { slug: formSnap.id, ...formSnap.data() };

            // Cek apakah user ini sudah pernah mengisi (1 read)
            const myDocId = sanitizeDocId(state.currentUser.email);
            const respSnap = await getDoc(doc(db, 'angket_forms', slug, 'responses', myDocId));
            state.myResponse = respSnap.exists() ? { id: respSnap.id, ...respSnap.data() } : null;
            state.isEditingMyResponse = false;

            if (state.rekapLoadedSlug !== slug) {
                state.rekapList = [];
                state.rekapLoadedSlug = null;
            }

            renderFormDetailView();
        } catch (err) {
            renderErrorBox('Gagal memuat angket', err.message || String(err));
        }
    }

    async function loadRekapResponses(slug, force = false) {
        if (!canViewRekap(state.currentUser)) return;
        if (state.rekapLoadedSlug === slug && !force) return;
        const { db, collection, getDocs } = window.ANGKET_FB;
        const snap = await getDocs(collection(db, 'angket_forms', slug, 'responses'));
        const list = [];
        snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        list.sort((a, b) => String(b.updatedAt || b.submittedAt || '').localeCompare(String(a.updatedAt || a.submittedAt || '')));
        state.rekapList = list;
        state.rekapLoadedSlug = slug;
    }

    async function loadPengurusListCached(force = false) {
        // Murobbi biasa DILARANG menarik daftar seluruh pengurus
        if (!canViewRekap(state.currentUser)) return [];

        if (!force) {
            const cached = readSessionCache(PENGURUS_CACHE_KEY);
            if (Array.isArray(cached)) {
                state.pengurusList = cached;
                return cached;
            }
        }

        const { db, doc, getDoc, collection, getDocs } = window.ANGKET_FB;
        let list = [];

        // Prioritaskan 1 dokumen cache/pengurus_all (1 read) jika tersedia
        try {
            const cacheSnap = await getDoc(doc(db, 'cache', 'pengurus_all'));
            if (cacheSnap.exists() && Array.isArray(cacheSnap.data()?.items) && cacheSnap.data().items.length > 0) {
                list = cacheSnap.data().items;
            }
        } catch (_) {
            // Fallback ke koleksi pengurus jika cache/pengurus_all belum ada / tidak diizinkan
        }

        if (list.length === 0) {
            const snap = await getDocs(collection(db, 'pengurus'));
            snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
        }

        state.pengurusList = list;
        writeSessionCache(PENGURUS_CACHE_KEY, list);
        return list;
    }

    // ========================================================================
    // RENDERERS: HEADER, LOGIN, LOADING, ERROR
    // ========================================================================
    function renderHeaderUser() {
        const el = document.getElementById('header-user-area');
        if (!el) return;
        if (!state.currentUser) {
            el.innerHTML = '';
            return;
        }
        const u = state.currentUser;
        el.innerHTML = `
            <div class="hidden sm:flex flex-col items-end leading-tight mr-1">
                <span class="text-xs font-bold text-white max-w-[160px] truncate">${escapeHtml(u.nama || u.email)}</span>
                <span class="text-[10px] text-slate-400">${escapeHtml(getRoleLabel(u))}</span>
            </div>
            <button type="button" onclick="window.angketLogout()" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer" title="Keluar">
                <i class="ph-bold ph-sign-out text-sm"></i>
                <span class="hidden sm:inline">Keluar</span>
            </button>
        `;
    }

    function renderLoading(text = 'Memuat...') {
        const root = document.getElementById('app-root');
        if (!root) return;
        root.innerHTML = `
            <div class="flex flex-col items-center justify-center py-20 text-center">
                <div class="w-9 h-9 rounded-full border-2 border-emerald-500/30 border-t-emerald-400 animate-spin mb-3"></div>
                <p class="text-sm text-slate-400 font-medium">${escapeHtml(text)}</p>
            </div>
        `;
    }

    function renderErrorBox(title, detail) {
        const root = document.getElementById('app-root');
        if (!root) return;
        root.innerHTML = `
            <div class="bg-[#1e293b] border border-rose-500/40 rounded-2xl p-5 text-center max-w-md mx-auto mt-8">
                <div class="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-3">
                    <i class="ph-bold ph-warning-octagon text-2xl"></i>
                </div>
                <h2 class="text-base font-bold text-white">${escapeHtml(title)}</h2>
                <p class="text-xs text-slate-400 mt-1.5 break-words">${escapeHtml(detail)}</p>
                <button type="button" onclick="window.navigateToAngketList()" class="mt-4 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white cursor-pointer">
                    Kembali ke Daftar Angket
                </button>
            </div>
        `;
    }

    function renderLoginView() {
        const root = document.getElementById('app-root');
        if (!root) return;
        const cfg = window.ANGKET_FB?.ACTIVE_CONFIG || { kode: 'SIAN', nama: 'Sistem Informasi Asrama Nusantara' };
        root.innerHTML = `
            <div class="max-w-md mx-auto mt-6 sm:mt-12 bg-[#1e293b] border border-slate-700/80 rounded-2xl p-6 shadow-2xl">
                <div class="flex flex-col items-center text-center">
                    <div class="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mb-4">
                        <i class="ph-bold ph-clipboard-text text-3xl"></i>
                    </div>
                    <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 mb-2">
                        Portal Angket ${escapeHtml(cfg.kode)}
                    </span>
                    <h1 class="text-lg font-extrabold text-white">Masuk dengan Akun ${escapeHtml(cfg.kode)}</h1>
                    <p class="text-xs text-slate-400 mt-1.5 leading-relaxed">
                        Gunakan akun Google yang terdaftar di ${escapeHtml(cfg.kode)}. Nama, Kamar, dan Sektor akan terisi otomatis tanpa perlu diketik ulang.
                    </p>
                </div>

                ${state.authError ? `
                    <div class="mt-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs leading-relaxed">
                        <i class="ph-bold ph-warning-circle mr-1"></i>${escapeHtml(state.authError)}
                    </div>
                ` : ''}

                <button type="button" id="btn-angket-login" onclick="window.angketGoogleLogin()" class="mt-5 w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2.5 shadow-lg shadow-emerald-950/40 transition cursor-pointer">
                    <i class="ph-bold ph-google-logo text-lg"></i>
                    <span>Login dengan Google</span>
                </button>

                <p class="text-[11px] text-slate-500 text-center mt-4">
                    ${state.activeSlug ? `Setelah login, Anda langsung diarahkan ke angket <span class="text-slate-300 font-semibold">${escapeHtml(state.activeSlug)}</span>.` : 'Akses khusus Pengurus, Murobbi, Ketua Sektor, Ketua Asrama & Admin.'}
                </p>
            </div>
        `;
    }

    function renderNotFoundView(slug) {
        const root = document.getElementById('app-root');
        if (!root) return;
        root.innerHTML = `
            <div class="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-6 text-center max-w-md mx-auto mt-8">
                <div class="w-12 h-12 rounded-2xl bg-slate-800 border border-slate-700 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <i class="ph-bold ph-magnifying-glass text-2xl"></i>
                </div>
                <h2 class="text-base font-bold text-white">Angket Tidak Ditemukan</h2>
                <p class="text-xs text-slate-400 mt-1.5">
                    Link angket <span class="text-slate-200 font-mono">/angket/${escapeHtml(slug)}</span> tidak tersedia atau sudah dihapus.
                </p>
                <button type="button" onclick="window.navigateToAngketList()" class="mt-4 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">
                    Lihat Daftar Angket
                </button>
            </div>
        `;
    }

    // ========================================================================
    // RENDER: DAFTAR ANGKET (/angket)
    // ========================================================================
    function renderFormListView() {
        const root = document.getElementById('app-root');
        if (!root) return;
        const u = state.currentUser;
        const admin = isAdmin(u);

        const visibleForms = admin
            ? state.formsList
            : state.formsList.filter((f) => f.status === 'aktif');

        const cardsHtml = visibleForms.length === 0
            ? `
                <div class="bg-[#1e293b] border border-slate-700/70 rounded-2xl p-8 text-center">
                    <i class="ph-bold ph-clipboard-text text-3xl text-slate-500 mb-2"></i>
                    <p class="text-sm font-bold text-slate-300">Belum ada angket aktif</p>
                    <p class="text-xs text-slate-400 mt-1">${admin ? 'Klik tombol "+ Buat Angket Baru" di atas untuk membuat angket pertama.' : 'Silakan cek kembali nanti atau buka link angket yang dibagikan Admin.'}</p>
                </div>
            `
            : visibleForms.map((f) => {
                const isAktif = f.status === 'aktif';
                const qCount = Array.isArray(f.questions) ? f.questions.length : 0;
                const fullUrl = `${window.location.origin}/angket/${encodeURIComponent(f.slug)}`;
                return `
                    <div class="bg-[#1e293b] border border-slate-700/80 hover:border-slate-600 rounded-2xl p-4 transition flex flex-col gap-3">
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0 flex-1">
                                <div class="flex items-center flex-wrap gap-1.5 mb-1">
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${isAktif ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-slate-700/60 text-slate-400 border-slate-600'}">
                                        ${isAktif ? 'Aktif' : 'Ditutup'}
                                    </span>
                                    <span class="text-[11px] text-slate-400 font-medium">${qCount} pertanyaan</span>
                                </div>
                                <h3 class="text-sm sm:text-base font-bold text-white leading-snug break-words">${escapeHtml(f.judul)}</h3>
                                ${f.deskripsi ? `<p class="text-xs text-slate-400 mt-1 line-clamp-2 leading-relaxed">${escapeHtml(f.deskripsi)}</p>` : ''}
                                <p class="text-[11px] text-slate-500 font-mono mt-1.5 truncate">/angket/${escapeHtml(f.slug)}</p>
                            </div>
                        </div>

                        <div class="flex items-center flex-wrap gap-2 pt-2 border-t border-slate-700/60">
                            <button type="button" onclick="window.openAngketSlug('${escapeHtml(f.slug)}')" class="flex-1 sm:flex-none px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                                <i class="ph-bold ph-arrow-right text-sm"></i>
                                <span>${canViewRekap(u) ? 'Buka & Rekap' : 'Isi Angket'}</span>
                            </button>
                            <button type="button" onclick="window.copyAngketLink('${escapeHtml(fullUrl)}')" class="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer" title="Salin Link">
                                <i class="ph-bold ph-link text-sm"></i>
                                <span>Salin Link</span>
                            </button>
                            ${admin ? `
                                <button type="button" onclick="window.openAngketBuilder('edit', '${escapeHtml(f.slug)}')" class="px-2.5 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-xs font-semibold flex items-center gap-1 cursor-pointer" title="Edit Angket">
                                    <i class="ph-bold ph-pencil-simple text-sm"></i>
                                </button>
                                <button type="button" onclick="window.toggleAngketStatus('${escapeHtml(f.slug)}')" class="px-2.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-1 cursor-pointer" title="${isAktif ? 'Tutup Angket' : 'Aktifkan Kembali'}">
                                    <i class="ph-bold ${isAktif ? 'ph-lock-simple' : 'ph-lock-simple-open'} text-sm"></i>
                                </button>
                                <button type="button" onclick="window.deleteAngketForm('${escapeHtml(f.slug)}')" class="px-2.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer" title="Hapus Angket">
                                    <i class="ph-bold ph-trash text-sm"></i>
                                </button>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('');

        root.innerHTML = `
            <!-- Kartu Profil User -->
            <div class="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                        <i class="ph-bold ph-user-circle text-2xl"></i>
                    </div>
                    <div class="min-w-0">
                        <div class="flex items-center flex-wrap gap-1.5">
                            <h2 class="text-sm font-bold text-white truncate">${escapeHtml(u.nama || u.email)}</h2>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${getRoleBadgeClass(u)}">${escapeHtml(getRoleLabel(u))}</span>
                        </div>
                        <p class="text-xs text-slate-400 truncate mt-0.5">
                            ${escapeHtml(u.kamar || '-')} • ${escapeHtml(u.sektor || '-')}
                        </p>
                    </div>
                </div>
                ${admin ? `
                    <button type="button" onclick="window.openAngketBuilder('create')" class="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-950/40 cursor-pointer shrink-0">
                        <i class="ph-bold ph-plus text-sm"></i>
                        <span>Buat Angket Baru</span>
                    </button>
                ` : ''}
            </div>

            <!-- Header Daftar -->
            <div class="flex items-center justify-between mb-3">
                <h1 class="text-base font-extrabold text-white flex items-center gap-2">
                    <i class="ph-bold ph-clipboard-text text-emerald-400"></i>
                    <span>Daftar Angket</span>
                </h1>
                <button type="button" onclick="window.refreshAngketList()" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer">
                    <i class="ph-bold ph-arrows-clockwise text-sm"></i>
                    <span>Muat Ulang</span>
                </button>
            </div>

            <div class="grid grid-cols-1 gap-3.5">
                ${cardsHtml}
            </div>
        `;
    }

    // ========================================================================
    // RENDER: DETAIL ANGKET (/angket/:slug)
    // ========================================================================
    function renderFormDetailView() {
        const root = document.getElementById('app-root');
        if (!root || !state.currentForm) return;
        const f = state.currentForm;
        const u = state.currentUser;
        const showRekapTab = canViewRekap(u);
        const isAktif = f.status === 'aktif';
        const fullUrl = `${window.location.origin}/angket/${encodeURIComponent(f.slug)}`;

        root.innerHTML = `
            <!-- Breadcrumb & Aksi Cepat -->
            <div class="flex items-center justify-between gap-2 mb-4">
                <button type="button" onclick="window.navigateToAngketList()" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                    <i class="ph-bold ph-arrow-left text-sm"></i>
                    <span>Daftar Angket</span>
                </button>
                <button type="button" onclick="window.copyAngketLink('${escapeHtml(fullUrl)}')" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                    <i class="ph-bold ph-link text-sm"></i>
                    <span>Salin Link</span>
                </button>
            </div>

            <!-- Header Kartu Angket -->
            <div class="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-4 sm:p-5 mb-4">
                <div class="flex items-center flex-wrap gap-1.5 mb-2">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${isAktif ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-rose-500/15 text-rose-300 border-rose-500/30'}">
                        ${isAktif ? 'Angket Aktif' : 'Angket Ditutup'}
                    </span>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${getRoleBadgeClass(u)}">
                        ${escapeHtml(getRoleLabel(u))}
                    </span>
                </div>
                <h1 class="text-lg sm:text-xl font-extrabold text-white leading-snug break-words">${escapeHtml(f.judul)}</h1>
                ${f.deskripsi ? `<p class="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed whitespace-pre-line">${escapeHtml(f.deskripsi)}</p>` : ''}

                <!-- Info Identitas Otomatis -->
                <div class="mt-4 p-3 rounded-xl bg-[#0f172a] border border-slate-700/70 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div class="min-w-0">
                        <span class="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">Nama Pengisi</span>
                        <span class="text-slate-100 font-semibold truncate block">${escapeHtml(u.nama || u.email)}</span>
                    </div>
                    <div class="min-w-0">
                        <span class="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">Kamar</span>
                        <span class="text-slate-100 font-semibold truncate block">${escapeHtml(u.kamar || '-')}</span>
                    </div>
                    <div class="min-w-0">
                        <span class="text-[10px] uppercase tracking-wider text-slate-500 font-bold block">Sektor</span>
                        <span class="text-slate-100 font-semibold truncate block">${escapeHtml(u.sektor || '-')}</span>
                    </div>
                </div>
            </div>

            ${showRekapTab ? `
                <!-- Tab Switcher (Hanya Ketua Sektor / Ketua Asrama / Admin) -->
                <div class="grid grid-cols-2 gap-2 p-1 bg-[#0f172a] border border-slate-800 rounded-xl mb-4">
                    <button type="button" onclick="window.switchAngketTab('isi')" class="py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${state.activeTab === 'isi' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}">
                        <i class="ph-bold ph-pencil-line text-sm"></i>
                        <span>Isi Angket</span>
                    </button>
                    <button type="button" onclick="window.switchAngketTab('rekap')" class="py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${state.activeTab === 'rekap' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'}">
                        <i class="ph-bold ph-chart-bar text-sm"></i>
                        <span>Rekap Jawaban</span>
                    </button>
                </div>
            ` : ''}

            <div id="angket-tab-content"></div>
        `;

        if (state.activeTab === 'rekap' && showRekapTab) {
            renderRekapTab();
        } else {
            renderIsiAngketTab();
        }
    }

    // ========================================================================
    // TAB 1: ISI ANGKET / JAWABAN SAYA
    // ========================================================================
    function renderIsiAngketTab() {
        const container = document.getElementById('angket-tab-content');
        if (!container || !state.currentForm) return;
        const f = state.currentForm;
        const questions = Array.isArray(f.questions) ? f.questions : [];
        const isAktif = f.status === 'aktif';
        const allowEdit = f.allowEdit !== false;

        // Jika sudah mengisi dan tidak sedang mode edit -> tampilkan ringkasan jawaban sendiri
        if (state.myResponse && !state.isEditingMyResponse) {
            const ans = state.myResponse.answers || {};
            const summaryHtml = questions.map((q, idx) => {
                const rawVal = ans[q.id];
                const displayVal = Array.isArray(rawVal)
                    ? (rawVal.length ? rawVal.join(', ') : '-')
                    : (rawVal !== undefined && rawVal !== '' ? String(rawVal) : '-');
                return `
                    <div class="p-3.5 rounded-xl bg-[#0f172a] border border-slate-700/70">
                        <p class="text-xs font-semibold text-slate-400">${idx + 1}. ${escapeHtml(q.label)}</p>
                        <p class="text-sm font-semibold text-white mt-1 whitespace-pre-line break-words">${escapeHtml(displayVal)}</p>
                    </div>
                `;
            }).join('');

            container.innerHTML = `
                <div class="bg-[#1e293b] border border-emerald-500/40 rounded-2xl p-4 sm:p-5">
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-700/70">
                        <div class="flex items-center gap-3">
                            <div class="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                                <i class="ph-bold ph-check-circle text-2xl"></i>
                            </div>
                            <div>
                                <h3 class="text-sm font-bold text-emerald-300">Anda Sudah Mengisi Angket Ini</h3>
                                <p class="text-[11px] text-slate-400">Terakhir disimpan: ${escapeHtml(formatDateTime(state.myResponse.updatedAt || state.myResponse.submittedAt))}</p>
                            </div>
                        </div>
                        ${(isAktif && allowEdit) ? `
                            <button type="button" onclick="window.startEditMyResponse()" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                                <i class="ph-bold ph-pencil-simple text-sm"></i>
                                <span>Edit Jawaban Saya</span>
                            </button>
                        ` : ''}
                    </div>
                    <div class="mt-4 space-y-2.5">
                        ${summaryHtml}
                    </div>
                </div>
            `;
            return;
        }

        // Jika angket ditutup dan belum mengisi
        if (!isAktif && !state.myResponse) {
            container.innerHTML = `
                <div class="bg-[#1e293b] border border-rose-500/30 rounded-2xl p-6 text-center">
                    <i class="ph-bold ph-lock-simple text-3xl text-rose-400 mb-2"></i>
                    <h3 class="text-sm font-bold text-white">Angket Sudah Ditutup</h3>
                    <p class="text-xs text-slate-400 mt-1">Pengisian jawaban baru tidak lagi diterima untuk angket ini.</p>
                </div>
            `;
            return;
        }

        // Form Pengisian / Edit Jawaban
        const existingAns = state.myResponse?.answers || {};
        const fieldsHtml = questions.map((q, idx) => {
            const val = existingAns[q.id];
            const reqMark = q.required ? `<span class="text-rose-400 ml-0.5">*</span>` : '';
            let inputHtml = '';

            if (q.type === 'text') {
                inputHtml = `<input type="text" name="q_${escapeHtml(q.id)}" value="${escapeHtml(val || '')}" placeholder="${escapeHtml(q.placeholder || 'Ketik jawaban Anda...')}" class="w-full px-3.5 py-2.5 rounded-xl bg-[#0f172a] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white placeholder-slate-500">`;
            } else if (q.type === 'number') {
                inputHtml = `<input type="number" name="q_${escapeHtml(q.id)}" value="${escapeHtml(val ?? '')}" placeholder="${escapeHtml(q.placeholder || 'Masukkan angka...')}" class="w-full px-3.5 py-2.5 rounded-xl bg-[#0f172a] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white placeholder-slate-500">`;
            } else if (q.type === 'date') {
                inputHtml = `<input type="date" name="q_${escapeHtml(q.id)}" value="${escapeHtml(val || '')}" onclick="this.showPicker && this.showPicker()" style="color-scheme: dark;" class="w-full px-3.5 py-2.5 rounded-xl bg-[#0f172a] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white cursor-pointer">`;
            } else if (q.type === 'textarea') {
                inputHtml = `<textarea name="q_${escapeHtml(q.id)}" rows="3" placeholder="${escapeHtml(q.placeholder || 'Tuliskan uraian Anda...')}" class="w-full px-3.5 py-2.5 rounded-xl bg-[#0f172a] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white placeholder-slate-500">${escapeHtml(val || '')}</textarea>`;
            } else if (q.type === 'select') {
                const opts = Array.isArray(q.options) ? q.options : [];
                inputHtml = `
                    <select name="q_${escapeHtml(q.id)}" class="w-full px-3.5 py-2.5 rounded-xl bg-[#0f172a] border border-slate-700 focus:border-emerald-500 focus:outline-none text-sm text-white">
                        <option value="">-- Pilih Jawaban --</option>
                        ${opts.map((opt) => `<option value="${escapeHtml(opt)}" ${val === opt ? 'selected' : ''}>${escapeHtml(opt)}</option>`).join('')}
                    </select>
                `;
            } else if (q.type === 'radio') {
                const opts = Array.isArray(q.options) ? q.options : [];
                inputHtml = `
                    <div class="space-y-2">
                        ${opts.map((opt, oi) => `
                            <label class="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#0f172a] border border-slate-700/80 hover:border-emerald-500/50 cursor-pointer">
                                <input type="radio" name="q_${escapeHtml(q.id)}" value="${escapeHtml(opt)}" ${val === opt ? 'checked' : ''} class="w-4 h-4 accent-emerald-500 shrink-0">
                                <span class="text-xs sm:text-sm text-slate-200 break-words">${escapeHtml(opt)}</span>
                            </label>
                        `).join('')}
                    </div>
                `;
            } else if (q.type === 'checkbox') {
                const opts = Array.isArray(q.options) ? q.options : [];
                const checkedArr = Array.isArray(val) ? val : [];
                inputHtml = `
                    <div class="space-y-2">
                        ${opts.map((opt) => `
                            <label class="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#0f172a] border border-slate-700/80 hover:border-emerald-500/50 cursor-pointer">
                                <input type="checkbox" name="q_${escapeHtml(q.id)}" value="${escapeHtml(opt)}" ${checkedArr.includes(opt) ? 'checked' : ''} class="w-4 h-4 accent-emerald-500 rounded shrink-0">
                                <span class="text-xs sm:text-sm text-slate-200 break-words">${escapeHtml(opt)}</span>
                            </label>
                        `).join('')}
                    </div>
                `;
            } else if (q.type === 'rating') {
                const cur = Number(val) || 0;
                inputHtml = `
                    <div class="grid grid-cols-5 gap-2" data-rating-group="${escapeHtml(q.id)}">
                        ${[1, 2, 3, 4, 5].map((n) => `
                            <label class="cursor-pointer">
                                <input type="radio" name="q_${escapeHtml(q.id)}" value="${n}" ${cur === n ? 'checked' : ''} class="peer sr-only">
                                <div class="py-2.5 rounded-xl bg-[#0f172a] border border-slate-700 peer-checked:bg-emerald-600 peer-checked:border-emerald-400 peer-checked:text-white text-slate-300 text-center text-sm font-bold transition">
                                    ${n}
                                </div>
                            </label>
                        `).join('')}
                    </div>
                    <div class="flex justify-between text-[10px] text-slate-500 mt-1 px-1">
                        <span>1 = Sangat Kurang</span>
                        <span>5 = Sangat Baik</span>
                    </div>
                `;
            }

            const showHint = ['date', 'radio', 'checkbox'].includes(q.type) && q.placeholder;
            const hintHtml = showHint
                ? `<p class="text-xs text-slate-400 mt-1.5 leading-snug">${escapeHtml(q.placeholder)}</p>`
                : '';

            return `
                <div class="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-4">
                    <label class="block text-sm font-bold text-white mb-2.5 leading-snug">
                        <span class="text-emerald-400 mr-1">${idx + 1}.</span>${escapeHtml(q.label)}${reqMark}
                    </label>
                    ${inputHtml}
                    ${hintHtml}
                </div>
            `;
        }).join('');

        container.innerHTML = `
            <form id="angket-submit-form" onsubmit="window.handleSubmitAngket(event)" class="space-y-3.5">
                ${fieldsHtml}
                <div class="flex items-center justify-end gap-2 pt-2">
                    ${state.isEditingMyResponse ? `
                        <button type="button" onclick="window.cancelEditMyResponse()" class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer">
                            Batal
                        </button>
                    ` : ''}
                    <button type="submit" id="btn-submit-angket" class="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 cursor-pointer">
                        <i class="ph-bold ph-paper-plane-tilt text-base"></i>
                        <span>${state.isEditingMyResponse ? 'Simpan Perubahan Jawaban' : 'Kirim Jawaban'}</span>
                    </button>
                </div>
            </form>
        `;
    }

    async function handleSubmitAngket(event) {
        event.preventDefault();
        const formEl = event.target;
        const f = state.currentForm;
        const u = state.currentUser;
        if (!f || !u) return;

        const questions = Array.isArray(f.questions) ? f.questions : [];
        const answers = {};

        for (let i = 0; i < questions.length; i++) {
            const q = questions[i];
            const fieldName = `q_${q.id}`;
            if (q.type === 'checkbox') {
                const checked = Array.from(formEl.querySelectorAll(`input[name="${fieldName}"]:checked`)).map((el) => el.value);
                if (q.required && checked.length === 0) {
                    showToast(`Pertanyaan no. ${i + 1} wajib diisi.`, 'warning');
                    return;
                }
                answers[q.id] = checked;
            } else if (q.type === 'radio' || q.type === 'rating') {
                const sel = formEl.querySelector(`input[name="${fieldName}"]:checked`);
                const val = sel ? sel.value : '';
                if (q.required && !val) {
                    showToast(`Pertanyaan no. ${i + 1} wajib dipilih.`, 'warning');
                    return;
                }
                answers[q.id] = q.type === 'rating' && val ? Number(val) : val;
            } else {
                const el = formEl.querySelector(`[name="${fieldName}"]`);
                const val = el ? el.value.trim() : '';
                if (q.required && !val) {
                    showToast(`Pertanyaan no. ${i + 1} wajib diisi.`, 'warning');
                    if (el) el.focus();
                    return;
                }
                answers[q.id] = q.type === 'number' && val !== '' ? Number(val) : val;
            }
        }

        const btn = document.getElementById('btn-submit-angket');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = `<span class="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin"></span> <span>Menyimpan...</span>`;
        }

        try {
            const { db, doc, setDoc } = window.ANGKET_FB;
            const myDocId = sanitizeDocId(u.email);
            const now = new Date().toISOString();
            const payload = {
                uid: state.firebaseUser?.uid || myDocId,
                docId: myDocId,
                email: String(u.email || '').toLowerCase(),
                nama: u.nama || u.email,
                kamar: u.kamar || '-',
                sektor: u.sektor || '-',
                roleLabel: getRoleLabel(u),
                answers,
                submittedAt: state.myResponse?.submittedAt || now,
                updatedAt: now
            };

            await setDoc(doc(db, 'angket_forms', f.slug, 'responses', myDocId), payload);
            state.myResponse = { id: myDocId, ...payload };
            state.isEditingMyResponse = false;
            state.rekapLoadedSlug = null; // invalidate cache rekap agar segar jika dibuka
            showToast('Jawaban angket berhasil disimpan!', 'success');
            renderIsiAngketTab();
        } catch (err) {
            showToast('Gagal menyimpan jawaban: ' + (err.message || err), 'error');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<i class="ph-bold ph-paper-plane-tilt text-base"></i> <span>Kirim Jawaban</span>`;
            }
        }
    }

    // ========================================================================
    // TAB 2: REKAP JAWABAN (Ketua Sektor / Ketua Asrama / Admin)
    // ========================================================================
    function getScopedRekapList() {
        const u = state.currentUser;
        let list = state.rekapList || [];

        // Ketua Sektor: TERKUNCI hanya sektornya sendiri
        if (isKetuaSektor(u)) {
            list = list.filter((r) => isSameSektor(r.sektor, u.sektor));
        } else if (state.rekapFilterSektor !== 'ALL') {
            list = list.filter((r) => isSameSektor(r.sektor, state.rekapFilterSektor));
        }

        const q = state.rekapSearch.trim().toLowerCase();
        if (q) {
            list = list.filter((r) =>
                String(r.nama || '').toLowerCase().includes(q) ||
                String(r.kamar || '').toLowerCase().includes(q) ||
                String(r.sektor || '').toLowerCase().includes(q)
            );
        }
        return list;
    }

    async function renderRekapTab(force = false) {
        const container = document.getElementById('angket-tab-content');
        if (!container || !state.currentForm) return;
        const f = state.currentForm;
        const u = state.currentUser;

        if (!canViewRekap(u)) {
            container.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">Akses terbatas.</div>`;
            return;
        }

        if (state.rekapLoadedSlug !== f.slug || force) {
            container.innerHTML = `
                <div class="flex flex-col items-center justify-center py-12">
                    <div class="w-8 h-8 rounded-full border-2 border-indigo-500/30 border-t-indigo-400 animate-spin mb-2"></div>
                    <p class="text-xs text-slate-400">Memuat rekap jawaban...</p>
                </div>
            `;
            try {
                await Promise.all([
                    loadRekapResponses(f.slug, force),
                    loadPengurusListCached(force)
                ]);
            } catch (err) {
                container.innerHTML = `<div class="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs">Gagal memuat rekap: ${escapeHtml(err.message || err)}</div>`;
                return;
            }
        } else if (!state.pengurusList || state.pengurusList.length === 0) {
            try {
                await loadPengurusListCached(false);
            } catch (_) {}
        }

        const filtered = getScopedRekapList();

        // Hitung pengurus yang belum mengisi sesuai scope sektor (dari cache sessionStorage)
        const filledEmails = new Set((state.rekapList || []).map((r) => String(r.email || '').toLowerCase().trim()));
        const belumMengisiList = (state.pengurusList || []).filter((p) => {
            const st = String(p.status || '').toLowerCase();
            if (st === 'pending' || st === 'menunggu' || st === 'rejected' || st === 'ditolak') return false;
            if (isAdmin(p) || isKetuaAsrama(p)) return false;
            const em = String(p.email || '').toLowerCase().trim();
            if (!em || filledEmails.has(em)) return false;
            if (isKetuaSektor(u)) return isSameSektor(p.sektor, u.sektor);
            if (state.rekapFilterSektor !== 'ALL') return isSameSektor(p.sektor, state.rekapFilterSektor);
            return true;
        });
        const questions = Array.isArray(f.questions) ? f.questions : [];
        const cfgSektor = window.ANGKET_FB?.ACTIVE_CONFIG?.sektor || [];
        const sektorSet = new Set(cfgSektor);
        (state.rekapList || []).forEach((r) => { if (r.sektor && r.sektor !== '-') sektorSet.add(r.sektor); });
        const allSektors = Array.from(sektorSet);

        // Ringkasan Visual per Pertanyaan (untuk radio, checkbox, select, rating)
        const summaryCardsHtml = questions.map((q, idx) => {
            if (q.type === 'radio' || q.type === 'checkbox' || q.type === 'select') {
                const counts = {};
                (q.options || []).forEach((o) => { counts[o] = 0; });
                filtered.forEach((r) => {
                    const v = r.answers?.[q.id];
                    if (Array.isArray(v)) {
                        v.forEach((item) => { counts[item] = (counts[item] || 0) + 1; });
                    } else if (v) {
                        counts[v] = (counts[v] || 0) + 1;
                    }
                });
                const total = filtered.length || 1;
                const bars = Object.entries(counts).map(([label, cnt]) => {
                    const pct = Math.round((cnt / total) * 100);
                    return `
                        <div>
                            <div class="flex justify-between text-xs mb-1">
                                <span class="text-slate-200 truncate pr-2">${escapeHtml(label)}</span>
                                <span class="text-slate-400 font-semibold shrink-0">${cnt} (${pct}%)</span>
                            </div>
                            <div class="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                                <div class="h-full rounded-full bg-emerald-500" style="width:${pct}%"></div>
                            </div>
                        </div>
                    `;
                }).join('');
                return `
                    <div class="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-4">
                        <p class="text-xs font-bold text-white mb-3">${idx + 1}. ${escapeHtml(q.label)}</p>
                        <div class="space-y-2.5">${bars}</div>
                    </div>
                `;
            }
            if (q.type === 'rating') {
                const nums = filtered.map((r) => Number(r.answers?.[q.id])).filter((n) => n >= 1 && n <= 5);
                const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : '-';
                return `
                    <div class="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-4 flex items-center justify-between gap-3">
                        <p class="text-xs font-bold text-white">${idx + 1}. ${escapeHtml(q.label)}</p>
                        <div class="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-extrabold shrink-0">
                            Rata-rata: ${avg} / 5
                        </div>
                    </div>
                `;
            }
            return '';
        }).filter(Boolean).join('');

        // Daftar Responden
        const rowsHtml = filtered.length === 0
            ? `<div class="p-6 text-center text-xs text-slate-400">Belum ada responden yang cocok dengan filter.</div>`
            : filtered.map((r) => {
                const previewAns = questions.slice(0, 2).map((q) => {
                    const v = r.answers?.[q.id];
                    const str = Array.isArray(v) ? v.join(', ') : (v ?? '-');
                    return `<div class="text-[11px] text-slate-300 truncate"><span class="text-slate-500">${escapeHtml(q.label)}:</span> ${escapeHtml(str || '-')}</div>`;
                }).join('');
                return `
                    <div class="p-3.5 rounded-xl bg-[#0f172a] border border-slate-700/70 flex flex-col gap-2">
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0">
                                <p class="text-sm font-bold text-white truncate">${escapeHtml(r.nama || r.email)}</p>
                                <p class="text-[11px] text-slate-400 truncate">${escapeHtml(r.kamar || '-')} • ${escapeHtml(r.sektor || '-')}</p>
                            </div>
                            <button type="button" onclick="window.openRespondenDetail('${escapeHtml(r.id)}')" class="px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 text-[11px] font-bold shrink-0 cursor-pointer">
                                Detail
                            </button>
                        </div>
                        <div class="space-y-0.5 pt-1 border-t border-slate-800">
                            ${previewAns}
                        </div>
                        <p class="text-[10px] text-slate-500">${escapeHtml(formatDateTime(r.updatedAt || r.submittedAt))}</p>
                    </div>
                `;
            }).join('');

        container.innerHTML = `
            <!-- Info Scope & Toolbar -->
            <div class="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-4 mb-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="text-xs font-bold text-white">Sudah Mengisi: <span class="text-emerald-400 text-sm">${filtered.length}</span></span>
                            ${belumMengisiList.length > 0 ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 border border-amber-500/30 text-amber-300">Belum Mengisi: ${belumMengisiList.length}</span>` : ''}
                        </div>
                        ${isKetuaSektor(u) ? `<p class="text-[11px] text-sky-300 mt-0.5">Terkunci khusus sektor Anda: ${escapeHtml(u.sektor || '-')}</p>` : ''}
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <button type="button" onclick="window.refreshRekapAngket()" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer" title="Paksa tarik data terbaru dari server">
                            <i class="ph-bold ph-arrows-clockwise text-sm"></i>
                            <span>Muat Ulang Data</span>
                        </button>
                        ${canExportRekap(u) ? `
                            <button type="button" onclick="window.exportRekapXlsx('template')" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer" title="Export .xlsx persis mengikuti header template asli">
                                <i class="ph-bold ph-file-xls text-sm"></i>
                                <span>Export Excel (Format Template)</span>
                            </button>
                            <button type="button" onclick="window.exportRekapXlsx('lengkap')" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer" title="Export .xlsx lengkap dengan kolom identitas SIAN">
                                <i class="ph-bold ph-table text-sm"></i>
                                <span>Export Rekap Lengkap</span>
                            </button>
                        ` : ''}
                    </div>
                </div>

                <div class="grid grid-cols-1 ${isKetuaSektor(u) ? '' : 'sm:grid-cols-2'} gap-2">
                    ${!isKetuaSektor(u) ? `
                        <select onchange="window.onRekapSektorChange(this.value)" class="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500">
                            <option value="ALL" ${state.rekapFilterSektor === 'ALL' ? 'selected' : ''}>Semua Sektor</option>
                            ${allSektors.map((sec) => `<option value="${escapeHtml(sec)}" ${isSameSektor(state.rekapFilterSektor, sec) ? 'selected' : ''}>${escapeHtml(sec)}</option>`).join('')}
                        </select>
                    ` : ''}
                    <input type="text" value="${escapeHtml(state.rekapSearch)}" oninput="window.onRekapSearchInput(this.value)" placeholder="Cari nama murobbi / kamar..." class="px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500">
                </div>
            </div>

            ${summaryCardsHtml ? `
                <div class="mb-4 space-y-3">
                    <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Ringkasan Jawaban</h3>
                    ${summaryCardsHtml}
                </div>
            ` : ''}

            <div class="bg-[#1e293b] border border-slate-700/80 rounded-2xl p-4">
                <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-3">Daftar Responden (${filtered.length})</h3>
                <div class="space-y-2.5">
                    ${rowsHtml}
                </div>
            </div>
        `;
    }

    function openRespondenDetail(respId) {
        const r = (state.rekapList || []).find((item) => item.id === respId);
        const f = state.currentForm;
        if (!r || !f) return;
        const questions = Array.isArray(f.questions) ? f.questions : [];
        const body = `
            <div class="p-3 rounded-xl bg-[#0f172a] border border-slate-700/70 mb-4 text-xs space-y-1">
                <p class="font-bold text-white text-sm">${escapeHtml(r.nama || r.email)}</p>
                <p class="text-slate-400">${escapeHtml(r.kamar || '-')} • ${escapeHtml(r.sektor || '-')} (${escapeHtml(r.roleLabel || 'Murobbi')})</p>
                <p class="text-slate-500 text-[11px]">Waktu isi: ${escapeHtml(formatDateTime(r.updatedAt || r.submittedAt))}</p>
            </div>
            <div class="space-y-2.5">
                ${questions.map((q, idx) => {
                    const v = r.answers?.[q.id];
                    const str = Array.isArray(v) ? (v.length ? v.join(', ') : '-') : (v !== undefined && v !== '' ? String(v) : '-');
                    return `
                        <div class="p-3 rounded-xl bg-[#0f172a] border border-slate-700/60">
                            <p class="text-xs font-semibold text-slate-400">${idx + 1}. ${escapeHtml(q.label)}</p>
                            <p class="text-sm font-semibold text-white mt-1 whitespace-pre-line break-words">${escapeHtml(str)}</p>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        openAngketModal(`Detail Jawaban — ${r.nama || 'Responden'}`, body);
    }

    function exportRekapXlsx(mode = 'template') {
        if (!canExportRekap(state.currentUser) || !state.currentForm) return;
        const f = state.currentForm;
        const filtered = getScopedRekapList();
        if (filtered.length === 0) {
            showToast('Tidak ada data responden untuk diekspor.', 'warning');
            return;
        }
        if (typeof window.XLSX === 'undefined') {
            showToast('Library Excel belum termuat, mengunduh format CSV...', 'warning');
            exportRekapCsv();
            return;
        }

        const questions = Array.isArray(f.questions) ? f.questions : [];
        const qHeaders = questions.map((q) => q.originalHeader || q.label || '');
        const isTemplateMode = mode === 'template';

        const headerRow = isTemplateMode
            ? qHeaders
            : ['No', 'Nama Akun', 'Kamar', 'Sektor', 'Waktu Isi', ...qHeaders];

        const dataRows = filtered.map((r, idx) => {
            const ansCells = questions.map((q) => {
                const v = r.answers?.[q.id];
                if (Array.isArray(v)) return v.join('; ');
                return v == null ? '' : String(v);
            });
            if (isTemplateMode) return ansCells;
            return [
                String(idx + 1),
                String(r.nama || r.email || ''),
                String(r.kamar || '-'),
                String(r.sektor || '-'),
                String(formatDateTime(r.updatedAt || r.submittedAt)),
                ...ansCells
            ];
        });

        const aoa = [headerRow, ...dataRows];
        const ws = window.XLSX.utils.aoa_to_sheet(aoa);

        // Paksa semua sel data sebagai String/Text agar NIK 16 digit & No. Telp tidak berubah menjadi E+15
        const range = window.XLSX.utils.decode_range(ws['!ref'] || 'A1');
        for (let R = range.s.r; R <= range.e.r; R++) {
            for (let C = range.s.c; C <= range.e.c; C++) {
                const addr = window.XLSX.utils.encode_cell({ r: R, c: C });
                if (!ws[addr]) continue;
                ws[addr].v = ws[addr].v == null ? '' : String(ws[addr].v);
                ws[addr].t = 's';
                ws[addr].z = '@';
            }
        }

        // Lebar kolom otomatis agar rapi saat dibuka di Excel
        ws['!cols'] = headerRow.map((h) => ({ wch: Math.min(Math.max(String(h || '').length + 4, 14), 38) }));

        const wb = window.XLSX.utils.book_new();
        window.XLSX.utils.book_append_sheet(wb, ws, isTemplateMode ? 'Template' : 'Rekap_Lengkap');
        const suffix = isTemplateMode ? 'template' : 'lengkap';
        window.XLSX.writeFile(wb, `rekap-angket-${f.slug}-${suffix}.xlsx`);
        showToast(
            isTemplateMode
                ? 'Excel (Format Template Asli) berhasil diunduh!'
                : 'Excel (Rekap Lengkap SIAN) berhasil diunduh!',
            'success'
        );
    }

    function exportRekapCsv() {
        if (!canExportRekap(state.currentUser) || !state.currentForm) return;
        const f = state.currentForm;
        const filtered = getScopedRekapList();
        if (filtered.length === 0) {
            showToast('Tidak ada data responden untuk diekspor.', 'warning');
            return;
        }
        const questions = Array.isArray(f.questions) ? f.questions : [];
        const csvCell = (val) => `"${String(val == null ? '' : val).replace(/"/g, '""')}"`;

        const headers = ['No', 'Nama', 'Email', 'Role', 'Kamar', 'Sektor', 'Waktu Isi', ...questions.map((q) => q.label)];
        const lines = [headers.map(csvCell).join(',')];

        filtered.forEach((r, idx) => {
            const row = [
                idx + 1,
                r.nama || '',
                r.email || '',
                r.roleLabel || '',
                r.kamar || '',
                r.sektor || '',
                formatDateTime(r.updatedAt || r.submittedAt),
                ...questions.map((q) => {
                    const v = r.answers?.[q.id];
                    return Array.isArray(v) ? v.join('; ') : (v ?? '');
                })
            ];
            lines.push(row.map(csvCell).join(','));
        });

        const bom = '\uFEFF';
        const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rekap-angket-${f.slug}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('File rekap CSV/Excel berhasil diunduh!', 'success');
    }

    // ========================================================================
    // ADMIN FORM BUILDER (CREATE / EDIT ANGKET)
    // ========================================================================
    function openAngketBuilder(mode, slug = null) {
        if (!isAdmin(state.currentUser)) return;
        state.builderMode = mode;
        if (mode === 'edit' && slug) {
            const existing = state.formsList.find((f) => f.slug === slug);
            if (!existing) return;
            state.builderDraft = {
                slug: existing.slug,
                judul: existing.judul || '',
                deskripsi: existing.deskripsi || '',
                status: existing.status || 'aktif',
                allowEdit: existing.allowEdit !== false,
                questions: JSON.parse(JSON.stringify(existing.questions || []))
            };
        } else {
            state.builderDraft = {
                slug: '',
                judul: '',
                deskripsi: '',
                status: 'aktif',
                allowEdit: true,
                questions: [
                    { id: 'q_' + Date.now(), label: '', type: 'text', required: true, options: [], placeholder: '' }
                ]
            };
        }
        renderBuilderModal();
    }

    function syncBuilderDraftFromDom() {
        const d = state.builderDraft;
        if (!d) return;
        const judulEl = document.getElementById('bld-judul');
        const slugEl = document.getElementById('bld-slug');
        const deskEl = document.getElementById('bld-deskripsi');
        const statusEl = document.getElementById('bld-status');
        const allowEl = document.getElementById('bld-allow-edit');
        if (judulEl) d.judul = judulEl.value;
        if (slugEl && state.builderMode === 'create') d.slug = slugEl.value;
        if (deskEl) d.deskripsi = deskEl.value;
        if (statusEl) d.status = statusEl.value;
        if (allowEl) d.allowEdit = allowEl.checked;

        d.questions.forEach((q, idx) => {
            const lbl = document.getElementById(`bld-q-label-${idx}`);
            const typ = document.getElementById(`bld-q-type-${idx}`);
            const req = document.getElementById(`bld-q-req-${idx}`);
            const ph = document.getElementById(`bld-q-ph-${idx}`);
            const opt = document.getElementById(`bld-q-opt-${idx}`);
            if (lbl) q.label = lbl.value;
            if (typ) q.type = typ.value;
            if (req) q.required = req.checked;
            if (ph) q.placeholder = ph.value;
            if (opt) {
                q.options = opt.value.split('\n').map((s) => s.trim()).filter(Boolean);
            }
        });
    }

    function renderBuilderModal() {
        const d = state.builderDraft;
        if (!d) return;
        const isEdit = state.builderMode === 'edit';

        const qListHtml = d.questions.map((q, idx) => {
            const needsOptions = ['radio', 'checkbox', 'select'].includes(q.type);
            return `
                <div class="p-3.5 rounded-xl bg-[#0f172a] border border-slate-700/80 space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-extrabold text-emerald-400">Pertanyaan #${idx + 1}</span>
                        <div class="flex items-center gap-1">
                            <button type="button" onclick="window.builderMoveQ(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 flex items-center justify-center cursor-pointer" title="Geser Atas">
                                <i class="ph-bold ph-arrow-up text-xs"></i>
                            </button>
                            <button type="button" onclick="window.builderMoveQ(${idx}, 1)" ${idx === d.questions.length - 1 ? 'disabled' : ''} class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 flex items-center justify-center cursor-pointer" title="Geser Bawah">
                                <i class="ph-bold ph-arrow-down text-xs"></i>
                            </button>
                            <button type="button" onclick="window.builderRemoveQ(${idx})" class="w-7 h-7 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 flex items-center justify-center cursor-pointer" title="Hapus Pertanyaan">
                                <i class="ph-bold ph-trash text-xs"></i>
                            </button>
                        </div>
                    </div>

                    <input type="text" id="bld-q-label-${idx}" value="${escapeHtml(q.label)}" placeholder="Tulis teks pertanyaan..." class="w-full px-3 py-2 rounded-lg bg-[#1e293b] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500">

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                        <select id="bld-q-type-${idx}" onchange="window.builderChangeQType(${idx}, this.value)" class="px-3 py-2 rounded-lg bg-[#1e293b] border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500">
                            ${QUESTION_TYPES.map((t) => `<option value="${t.value}" ${q.type === t.value ? 'selected' : ''}>${t.label}</option>`).join('')}
                        </select>
                        <label class="flex items-center gap-2 text-xs text-slate-300 cursor-pointer px-1">
                            <input type="checkbox" id="bld-q-req-${idx}" ${q.required ? 'checked' : ''} class="w-4 h-4 accent-emerald-500 rounded">
                            <span>Wajib diisi</span>
                        </label>
                    </div>

                    <div>
                        <label class="block text-[11px] text-slate-400 mb-1">Teks Bayangan / Contoh Isian (opsional):</label>
                        <input type="text" id="bld-q-ph-${idx}" value="${escapeHtml(q.placeholder || '')}" placeholder="Contoh: Staff Administrasi" class="w-full px-3 py-2 rounded-lg bg-[#1e293b] border border-slate-700 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
                    </div>

                    ${needsOptions ? `
                        <div>
                            <label class="block text-[11px] text-slate-400 mb-1">Opsi Pilihan (tulis 1 opsi per baris):</label>
                            <textarea id="bld-q-opt-${idx}" rows="3" placeholder="Opsi 1&#10;Opsi 2&#10;Opsi 3" class="w-full px-3 py-2 rounded-lg bg-[#1e293b] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500">${escapeHtml((q.options || []).join('\n'))}</textarea>
                        </div>
                    ` : ''}
                </div>
            `;
        }).join('');

        const bodyHtml = `
            <div class="space-y-4">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-bold text-slate-300 mb-1">Judul Angket *</label>
                        <input type="text" id="bld-judul" value="${escapeHtml(d.judul)}" oninput="window.builderOnJudulInput(this.value)" placeholder="Contoh: Evaluasi Program Ramadhan 2027" class="w-full px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-slate-300 mb-1">Slug URL Pendek *</label>
                        <div class="flex items-center rounded-xl bg-[#0f172a] border border-slate-700 overflow-hidden">
                            <span class="px-2.5 text-[11px] text-slate-500 font-mono bg-slate-900 py-2 border-r border-slate-700">/angket/</span>
                            <input type="text" id="bld-slug" value="${escapeHtml(d.slug)}" ${isEdit ? 'readonly' : ''} placeholder="evaluasi-ramadhan" class="w-full px-2.5 py-2 bg-transparent text-xs font-mono text-emerald-300 focus:outline-none ${isEdit ? 'opacity-60 cursor-not-allowed' : ''}">
                        </div>
                    </div>
                </div>

                <div>
                    <label class="block text-xs font-bold text-slate-300 mb-1">Deskripsi / Petunjuk Pengisian</label>
                    <textarea id="bld-deskripsi" rows="2" placeholder="Penjelasan singkat tujuan angket..." class="w-full px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500">${escapeHtml(d.deskripsi)}</textarea>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                        <label class="block text-xs font-bold text-slate-300 mb-1">Status Angket</label>
                        <select id="bld-status" class="w-full px-3 py-2 rounded-xl bg-[#0f172a] border border-slate-700 text-xs text-white">
                            <option value="aktif" ${d.status === 'aktif' ? 'selected' : ''}>Aktif (Bisa Diisi)</option>
                            <option value="ditutup" ${d.status === 'ditutup' ? 'selected' : ''}>Ditutup</option>
                        </select>
                    </div>
                    <label class="flex items-center gap-2 text-xs text-slate-200 cursor-pointer pt-4">
                        <input type="checkbox" id="bld-allow-edit" ${d.allowEdit ? 'checked' : ''} class="w-4 h-4 accent-emerald-500 rounded">
                        <span>Izinkan responden mengedit jawabannya</span>
                    </label>
                </div>

                <div class="pt-2 border-t border-slate-700/70">
                    <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-300">Daftar Pertanyaan (${d.questions.length})</h4>
                        <div class="flex flex-wrap items-center gap-1.5">
                            <input type="file" id="bld-excel-import" accept=".xlsx,.xls,.csv" class="hidden" onchange="window.builderImportExcel(this)">
                            <button type="button" onclick="document.getElementById('bld-excel-import').click()" class="px-3 py-1.5 rounded-lg bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer" title="Baca baris pertama Sheet 1 (.xlsx / .csv) menjadi daftar pertanyaan otomatis">
                                <i class="ph-bold ph-file-arrow-up text-xs"></i>
                                <span>Import dari Excel</span>
                            </button>
                            <button type="button" onclick="window.builderAddQ()" class="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1 cursor-pointer">
                                <i class="ph-bold ph-plus text-xs"></i>
                                <span>Tambah Pertanyaan</span>
                            </button>
                        </div>
                    </div>
                    <div class="space-y-2.5">
                        ${qListHtml}
                    </div>
                </div>

                <div class="flex items-center justify-end gap-2 pt-3 border-t border-slate-700/70">
                    <button type="button" onclick="window.closeAngketModal()" class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer">Batal</button>
                    <button type="button" id="btn-save-builder" onclick="window.saveAngketBuilder()" class="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer">
                        ${isEdit ? 'Simpan Perubahan' : 'Terbitkan Angket'}
                    </button>
                </div>
            </div>
        `;

        openAngketModal(isEdit ? 'Edit Angket' : 'Buat Angket Baru', bodyHtml);
    }

    async function saveAngketBuilder() {
        syncBuilderDraftFromDom();
        const d = state.builderDraft;
        if (!d) return;

        const judul = String(d.judul || '').trim();
        const slug = slugify(d.slug || judul);
        if (!judul) {
            showToast('Judul angket wajib diisi.', 'warning');
            return;
        }
        if (!slug) {
            showToast('Slug URL tidak valid.', 'warning');
            return;
        }
        if (!d.questions.length) {
            showToast('Minimal harus ada 1 pertanyaan.', 'warning');
            return;
        }

        for (let i = 0; i < d.questions.length; i++) {
            const q = d.questions[i];
            if (!String(q.label || '').trim()) {
                showToast(`Teks pertanyaan #${i + 1} belum diisi.`, 'warning');
                return;
            }
            if (['radio', 'checkbox', 'select'].includes(q.type) && (!q.options || q.options.length < 1)) {
                showToast(`Pertanyaan #${i + 1} memerlukan minimal 1 opsi pilihan.`, 'warning');
                return;
            }
        }

        const btn = document.getElementById('btn-save-builder');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Menyimpan...';
        }

        try {
            const { db, doc, getDoc, setDoc } = window.ANGKET_FB;
            if (state.builderMode === 'create') {
                const exists = await getDoc(doc(db, 'angket_forms', slug));
                if (exists.exists()) {
                    showToast(`Slug "${slug}" sudah dipakai angket lain. Gunakan slug berbeda.`, 'warning');
                    if (btn) { btn.disabled = false; btn.textContent = 'Terbitkan Angket'; }
                    return;
                }
            }

            const now = new Date().toISOString();
            const existing = state.formsList.find((f) => f.slug === slug);
            const payload = {
                slug,
                judul,
                deskripsi: String(d.deskripsi || '').trim(),
                status: d.status || 'aktif',
                allowEdit: d.allowEdit !== false,
                questions: d.questions.map((q, idx) => ({
                    id: q.id || `q_${Date.now()}_${idx}`,
                    label: String(q.label || '').trim(),
                    originalHeader: String(q.originalHeader || q.label || '').trim(),
                    placeholder: String(q.placeholder || '').trim(),
                    type: q.type || 'text',
                    required: Boolean(q.required),
                    options: ['radio', 'checkbox', 'select'].includes(q.type) ? (q.options || []) : []
                })),
                createdBy: existing?.createdBy || state.currentUser.nama || state.currentUser.email,
                createdByEmail: existing?.createdByEmail || state.currentUser.email,
                createdAt: existing?.createdAt || now,
                updatedAt: now
            };

            await setDoc(doc(db, 'angket_forms', slug), payload, { merge: true });
            closeAngketModal();
            showToast(state.builderMode === 'edit' ? 'Angket berhasil diperbarui!' : 'Angket baru berhasil diterbitkan!', 'success');
            await loadAndRenderFormList(true);
        } catch (err) {
            showToast('Gagal menyimpan angket: ' + (err.message || err), 'error');
            if (btn) { btn.disabled = false; btn.textContent = 'Simpan'; }
        }
    }

    async function toggleAngketStatus(slug) {
        if (!isAdmin(state.currentUser)) return;
        const f = state.formsList.find((item) => item.slug === slug);
        if (!f) return;
        const nextStatus = f.status === 'aktif' ? 'ditutup' : 'aktif';
        const ok = await appConfirm(
            nextStatus === 'ditutup'
                ? `Tutup angket "${f.judul}"? Responden tidak akan bisa mengirim jawaban baru.`
                : `Aktifkan kembali angket "${f.judul}"?`,
            { title: nextStatus === 'ditutup' ? 'Tutup Angket' : 'Aktifkan Angket' }
        );
        if (!ok) return;
        try {
            const { db, doc, updateDoc } = window.ANGKET_FB;
            await updateDoc(doc(db, 'angket_forms', slug), {
                status: nextStatus,
                updatedAt: new Date().toISOString()
            });
            showToast(`Status angket diubah menjadi ${nextStatus}.`, 'success');
            await loadAndRenderFormList(true);
        } catch (err) {
            showToast('Gagal mengubah status: ' + (err.message || err), 'error');
        }
    }

    async function deleteAngketForm(slug) {
        if (!isAdmin(state.currentUser)) return;
        const f = state.formsList.find((item) => item.slug === slug);
        if (!f) return;
        const ok = await appConfirm(
            `Hapus angket "${f.judul}"? Link /angket/${slug} tidak akan bisa dibuka lagi.`,
            { title: 'Hapus Angket', okText: 'Ya, Hapus', danger: true }
        );
        if (!ok) return;
        try {
            const { db, doc, deleteDoc } = window.ANGKET_FB;
            await deleteDoc(doc(db, 'angket_forms', slug));
            showToast('Angket berhasil dihapus.', 'success');
            await loadAndRenderFormList(true);
        } catch (err) {
            showToast('Gagal menghapus angket: ' + (err.message || err), 'error');
        }
    }

    // ========================================================================
    // MAIN RENDER & BOOTSTRAP
    // ========================================================================
    function renderApp() {
        renderHeaderUser();
        if (!state.authChecked) {
            renderLoading('Memeriksa sesi login...');
            return;
        }
        if (!state.currentUser) {
            renderLoginView();
            return;
        }
        if (state.activeSlug) {
            loadAndRenderFormDetail(state.activeSlug);
        } else {
            loadAndRenderFormList();
        }
    }

    function initAngketApp() {
        if (state.fbReady || !window.ANGKET_FB) return;
        state.fbReady = true;
        state.activeSlug = parseSlugFromUrl();

        const { auth, onAuthStateChanged, getRedirectResult } = window.ANGKET_FB;
        getRedirectResult(auth).catch(() => {});

        onAuthStateChanged(auth, async (firebaseUser) => {
            state.firebaseUser = firebaseUser;
            if (firebaseUser) {
                renderLoading('Memuat profil pengurus...');
                try {
                    const profile = await loadUserProfile(firebaseUser);
                    state.currentUser = profile;
                } catch (err) {
                    state.currentUser = null;
                    state.authError = 'Gagal memuat profil: ' + (err.message || err);
                }
            } else {
                state.currentUser = null;
            }
            state.authChecked = true;
            renderApp();
        });
    }

    // ========================================================================
    // EXPOSE HANDLERS TO WINDOW
    // ========================================================================
    window.closeAngketModal = closeAngketModal;
    window.angketGoogleLogin = handleGoogleLogin;
    window.angketLogout = handleLogout;
    window.navigateToAngketList = (ev) => {
        if (ev && ev.preventDefault) ev.preventDefault();
        navigateTo(null, true);
    };
    window.openAngketSlug = (slug) => navigateTo(slug, true);
    window.refreshAngketList = () => loadAndRenderFormList(true);
    window.copyAngketLink = (url) => copyToClipboard(url, 'Link angket berhasil disalin!');
    window.handleSubmitAngket = handleSubmitAngket;
    window.startEditMyResponse = () => {
        state.isEditingMyResponse = true;
        renderIsiAngketTab();
    };
    window.cancelEditMyResponse = () => {
        state.isEditingMyResponse = false;
        renderIsiAngketTab();
    };
    window.switchAngketTab = (tab) => {
        state.activeTab = tab;
        renderFormDetailView();
    };
    window.refreshRekapAngket = () => renderRekapTab(true);
    window.onRekapSektorChange = (val) => {
        state.rekapFilterSektor = val;
        renderRekapTab(false);
    };
    window.onRekapSearchInput = (val) => {
        state.rekapSearch = val;
        renderRekapTab(false);
    };
    window.openRespondenDetail = openRespondenDetail;
    window.exportRekapCsv = exportRekapCsv;
    window.exportRekapXlsx = exportRekapXlsx;
    window.openAngketBuilder = openAngketBuilder;
    window.saveAngketBuilder = saveAngketBuilder;
    window.toggleAngketStatus = toggleAngketStatus;
    window.deleteAngketForm = deleteAngketForm;

    window.builderImportExcel = async (inputEl) => {
        const file = inputEl && inputEl.files && inputEl.files[0];
        if (!file) return;
        if (typeof window.XLSX === 'undefined') {
            showToast('Library SheetJS (Excel) belum termuat. Muat ulang halaman.', 'error');
            inputEl.value = '';
            return;
        }

        try {
            syncBuilderDraftFromDom();
            const buf = await file.arrayBuffer();
            const wb = window.XLSX.read(buf, { type: 'array' });
            const firstSheetName = wb.SheetNames && wb.SheetNames[0];
            if (!firstSheetName) {
                showToast('File Excel tidak memiliki sheet.', 'warning');
                inputEl.value = '';
                return;
            }
            const sheet = wb.Sheets[firstSheetName];
            const rows = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false });
            const headerRow = Array.isArray(rows) && rows.length > 0 ? rows[0] : [];
            const sampleRow = Array.isArray(rows) && rows.length > 1 ? rows[1] : [];

            const baseTs = Date.now();
            const importedQuestions = [];

            headerRow.forEach((cell, colIdx) => {
                const header = String(cell == null ? '' : cell).trim();
                if (!header) return;

                const sampleRaw = sampleRow[colIdx] != null ? String(sampleRow[colIdx]).trim() : '';
                let placeholder = '';
                if (sampleRaw) {
                    placeholder = /^contoh\b/i.test(sampleRaw) ? sampleRaw : `Contoh: ${sampleRaw}`;
                }

                const lower = header.toLowerCase();
                const required = !lower.includes('opsional');
                let type = 'text';
                let options = [];

                const parenSlashMatch = header.match(/\(([^()]*\/[^()]*)\)/);
                if (lower.includes('tanggal') || /\btgl\b/.test(lower) || lower.includes('yyyy-mm-dd')) {
                    type = 'date';
                } else if (parenSlashMatch) {
                    const parsedOpts = parenSlashMatch[1]
                        .split('/')
                        .map((s) => s.trim())
                        .filter(Boolean);
                    if (parsedOpts.length >= 2) {
                        type = 'radio';
                        options = parsedOpts;
                    }
                } else if (lower.includes('jumlah')) {
                    type = 'number';
                } else if (lower.includes('alamat')) {
                    type = 'textarea';
                }

                importedQuestions.push({
                    id: `q_${baseTs}_${colIdx}`,
                    label: header,
                    originalHeader: header,
                    placeholder,
                    type,
                    required,
                    options
                });
            });

            if (importedQuestions.length === 0) {
                showToast('Baris pertama (header) pada Sheet 1 kosong.', 'warning');
                inputEl.value = '';
                return;
            }

            state.builderDraft.questions = importedQuestions;
            renderBuilderModal();
            showToast(`Berhasil mengimpor ${importedQuestions.length} pertanyaan dari Excel!`, 'success');
        } catch (err) {
            showToast('Gagal membaca file Excel: ' + (err.message || err), 'error');
        } finally {
            inputEl.value = '';
        }
    };

    window.builderOnJudulInput = (val) => {
        if (state.builderMode !== 'create') return;
        const slugEl = document.getElementById('bld-slug');
        if (slugEl && !slugEl.dataset.manualEdit) {
            slugEl.value = slugify(val);
        }
    };
    window.builderAddQ = () => {
        syncBuilderDraftFromDom();
        state.builderDraft.questions.push({
            id: 'q_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            label: '',
            placeholder: '',
            type: 'text',
            required: true,
            options: []
        });
        renderBuilderModal();
    };
    window.builderRemoveQ = (idx) => {
        syncBuilderDraftFromDom();
        if (state.builderDraft.questions.length <= 1) {
            showToast('Minimal harus ada 1 pertanyaan.', 'warning');
            return;
        }
        state.builderDraft.questions.splice(idx, 1);
        renderBuilderModal();
    };
    window.builderMoveQ = (idx, dir) => {
        syncBuilderDraftFromDom();
        const arr = state.builderDraft.questions;
        const target = idx + dir;
        if (target < 0 || target >= arr.length) return;
        [arr[idx], arr[target]] = [arr[target], arr[idx]];
        renderBuilderModal();
    };
    window.builderChangeQType = (idx, newType) => {
        syncBuilderDraftFromDom();
        if (state.builderDraft.questions[idx]) {
            state.builderDraft.questions[idx].type = newType;
        }
        renderBuilderModal();
    };

    // Start
    if (window.ANGKET_FB) {
        initAngketApp();
    } else {
        window.addEventListener('angket-fb-ready', initAngketApp);
    }
})();
