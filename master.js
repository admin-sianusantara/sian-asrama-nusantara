import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, signInWithCustomToken, onAuthStateChanged, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, getDocs, query, where, orderBy, limit, doc, getDoc, setDoc, addDoc, deleteDoc, writeBatch } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { FIREBASE_SIAN, FIREBASE_SIAP } from "./config.js";

// =========================================================================
// CUSTOM PWA DIALOG HELPERS (appConfirm & appPrompt) — Pengganti Native Browser
// =========================================================================
(function initAppDialogHelpers() {
    if (window.appConfirm && window.appPrompt) return;
    function escapeDlg(str) {
        return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    window.appConfirm = function(message, options = {}) {
        return new Promise((resolve) => {
            const title = options.title || 'Konfirmasi';
            const okText = options.okText || 'Ya, Lanjutkan';
            const cancelText = options.cancelText || 'Batal';
            const wrap = document.createElement('div');
            wrap.className = 'fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4';
            wrap.innerHTML = `
                <div class="w-full max-w-sm bg-[#122131] border border-[#273647] rounded-2xl p-5 shadow-2xl space-y-4">
                    <h3 class="text-sm font-extrabold text-white">${escapeDlg(title)}</h3>
                    <p class="text-xs text-slate-200 whitespace-pre-line leading-relaxed">${escapeDlg(message)}</p>
                    <div class="flex justify-end gap-2 pt-1">
                        <button type="button" data-dlg="cancel" class="px-3.5 py-2 rounded-xl bg-[#051424] border border-[#273647] text-xs font-semibold text-slate-300 hover:text-white cursor-pointer">${escapeDlg(cancelText)}</button>
                        <button type="button" data-dlg="ok" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer">${escapeDlg(okText)}</button>
                    </div>
                </div>
            `;
            const finish = (val) => { wrap.remove(); resolve(val); };
            wrap.addEventListener('click', (e) => { if (e.target === wrap) finish(false); });
            wrap.querySelector('[data-dlg="cancel"]').addEventListener('click', () => finish(false));
            wrap.querySelector('[data-dlg="ok"]').addEventListener('click', () => finish(true));
            document.body.appendChild(wrap);
            wrap.querySelector('[data-dlg="ok"]').focus();
        });
    };
    window.appPrompt = function(message, defaultValue = '', options = {}) {
        return new Promise((resolve) => {
            const title = options.title || 'Input Data';
            const okText = options.okText || 'Simpan';
            const cancelText = options.cancelText || 'Batal';
            const wrap = document.createElement('div');
            wrap.className = 'fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4';
            wrap.innerHTML = `
                <div class="w-full max-w-sm bg-[#122131] border border-[#273647] rounded-2xl p-5 shadow-2xl space-y-3.5">
                    <h3 class="text-sm font-extrabold text-white">${escapeDlg(title)}</h3>
                    <p class="text-xs text-slate-200 whitespace-pre-line leading-relaxed">${escapeDlg(message)}</p>
                    <input type="text" data-dlg="input" value="${escapeDlg(defaultValue)}" class="w-full px-3 py-2 rounded-xl bg-[#051424] border border-[#273647] text-xs text-white focus:outline-none focus:border-emerald-400">
                    <div class="flex justify-end gap-2 pt-1">
                        <button type="button" data-dlg="cancel" class="px-3.5 py-2 rounded-xl bg-[#051424] border border-[#273647] text-xs font-semibold text-slate-300 hover:text-white cursor-pointer">${escapeDlg(cancelText)}</button>
                        <button type="button" data-dlg="ok" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer">${escapeDlg(okText)}</button>
                    </div>
                </div>
            `;
            const inp = wrap.querySelector('[data-dlg="input"]');
            const finish = (val) => { wrap.remove(); resolve(val); };
            wrap.addEventListener('click', (e) => { if (e.target === wrap) finish(null); });
            wrap.querySelector('[data-dlg="cancel"]').addEventListener('click', () => finish(null));
            wrap.querySelector('[data-dlg="ok"]').addEventListener('click', () => finish(inp.value));
            inp.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') finish(inp.value);
                if (e.key === 'Escape') finish(null);
            });
            document.body.appendChild(wrap);
            inp.focus();
            inp.select();
        });
    };
})();



// Inisialisasi 2 koneksi Firebase sekaligus (dengan Persistent Cache agar hemat kuota Spark)
const appSIAN = initializeApp(FIREBASE_SIAN, "SIAN");
const authSIAN = getAuth(appSIAN);
const dbSIAN = initializeFirestore(appSIAN, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

const isSiapConfigured = FIREBASE_SIAP.apiKey && !FIREBASE_SIAP.apiKey.includes("MASUKKAN_");
const appSIAP = isSiapConfigured ? initializeApp(FIREBASE_SIAP, "SIAP") : null;
const authSIAP = appSIAP ? getAuth(appSIAP) : null;
const dbSIAP = appSIAP ? initializeFirestore(appSIAP, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
}) : null;

function detectDefaultKegiatanByTime() {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    if (mins >= 405 && mins < 690) return "Sekolah";
    if (mins >= 990 && mins < 1065) return "Halaqoh Sore";
    if (mins >= 1140 && mins < 1290) return "Madin";
    return "ALL";
}

const state = {
    santri: [],
    absensi: [],
    izin: [],
    izin_sakit: [],
    izin_pulang: [],
    pelanggaran: [],
    activeTab: "santri",
    filterAsrama: "ALL",
    filterJenjang: [],
    filterKelas: [],
    filterTanggal: "MONTH",
    filterBulanBebas: "",
    filterKegiatan: detectDefaultKegiatanByTime(),
    filterTelatSub: "ALL",
    searchQuery: ""
};

// DOM Elements
const loginView = document.getElementById("master-login-view");
const dashboardView = document.getElementById("master-dashboard-view");
const loginForm = document.getElementById("master-login-form");
const loginError = document.getElementById("master-login-error");
const loginBtn = document.getElementById("master-login-btn");
const connStatus = document.getElementById("master-connection-status");

const PRIMARY_ADMIN_EMAILS = ["admin.sianusantara@gmail.com", "mryamin3@gmail.com"];
let simaAllowedEmails = [];
let simaAccessUsers = [];
let currentSimaAccess = { email: "", nama: "", jabatan: "", role: "super_admin", canViewBk: true, aktif: true };

const SIMA_ROLE_LABELS = {
    sekolah: { label: "Instansi Sekolah", badge: "bg-sky-500/20 text-sky-300 border-sky-500/40" },
    madin: { label: "Instansi Madin", badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" },
    halaqoh: { label: "Instansi Halaqoh Sore", badge: "bg-amber-500/20 text-amber-300 border-amber-500/40" },
    pengasuh: { label: "Pengasuh", badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" },
    sekretaris: { label: "Sekretaris", badge: "bg-sky-500/20 text-sky-300 border-sky-500/40" },
    pimpinan: { label: "Pimpinan Asrama", badge: "bg-amber-500/20 text-amber-300 border-amber-500/40" },
    super_admin: { label: "Super Admin", badge: "bg-purple-500/20 text-purple-300 border-purple-500/40" }
};

function isPrimaryAdmin(email) {
    return PRIMARY_ADMIN_EMAILS.includes(String(email || "").toLowerCase().trim());
}

function syncExportWaButtonVisibility() {
    const waBtn = document.getElementById("btn-export-wa");
    if (!waBtn) return;
    const canShareWa = currentSimaAccess?.canShareWa !== false;
    if (canShareWa && (state.activeTab === "izin_sakit" || state.activeTab === "izin_pulang" || state.activeTab === "absensi")) {
        waBtn.classList.remove("hidden");
        const lbl = state.activeTab === "absensi"
            ? "Salin / Kirim WA"
            : (state.activeTab === "izin_sakit" ? "Kirim / Salin WA Sakit" : "Kirim / Salin WA Pulang");
        waBtn.innerHTML = `<i class="ph-bold ph-whatsapp-logo text-sm"></i> ${lbl}`;
    } else {
        waBtn.classList.add("hidden");
    }
}

function applySimaRolePermissions() {
    const role = currentSimaAccess.role || "sekretaris";
    const isSuper = role === "super_admin";
    const isPimpinan = role === "pimpinan";
    const isPengasuh = role === "pengasuh";
    const isSekretaris = role === "sekretaris";
    const isInstansi = role === "sekolah" || role === "madin" || role === "halaqoh";
    const isSekolah = isInstansi;
    const canBk = isSuper || Boolean(currentSimaAccess.canViewBk);

    const setShow = (id, show) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle("hidden", !show);
    };

    // Sidebar Pemantauan
    setShow("btn-sima-sektor", isSuper || isPimpinan || isPengasuh);
    setShow("btn-sima-presensi-lantai", isSuper || isPimpinan || isPengasuh);
    setShow("btn-sima-telat-kembali", isSuper || isPimpinan || isSekretaris);
    setShow("btn-sima-bk", !isSekolah && canBk);
    setShow("btn-sima-sarpras", !isSekolah);
    setShow("btn-sima-izin-murobbi", !isSekolah);
    setShow("btn-kalender-akademik", isSuper || isPimpinan || isSekretaris);

    // Sidebar Pengaturan
    const showNotif = isSuper;
    const showWaTpl = isSuper || isPimpinan || isSekretaris;
    const showAccess = isSuper;
    setShow("btn-sima-notifikasi", showNotif);
    setShow("btn-sima-wa-tpl", showWaTpl);
    setShow("btn-sima-access", showAccess);
    setShow("btn-sima-audit", showAccess);
    setShow("sima-nav-group-pengaturan", showNotif || showWaTpl || showAccess);

    // Sidebar Laporan & Aksi
    setShow("btn-exec-summary", !isSekolah);
    setShow("btn-header-exec-summary", !isSekolah);
    setShow("btn-broadcast-info", isSuper || isPimpinan || isSekretaris);
    setShow("btn-backup-json", isSuper);
    setShow("sima-nav-footer-portal", !isSekolah);

    // Dashboard Cards & Analytics (Instansi: sesuai sesi & tab yang diizinkan)
    const instansiTabs = Array.isArray(window.currentSimaUserDoc?.allowedTabs) && window.currentSimaUserDoc.allowedTabs.length
        ? window.currentSimaUserDoc.allowedTabs
        : ["izin_sakit", "izin_pulang"];
    document.querySelectorAll(".master-tab").forEach((btn) => {
        const tab = btn.dataset.tab;
        if (isSekolah && !instansiTabs.includes(tab)) {
            btn.classList.add("hidden");
        } else {
            btn.classList.remove("hidden");
        }
    });
    if (isSekolah) {
        const sesiMap = { sekolah: "Sekolah", madin: "Madin", halaqoh: "Halaqoh Sore" };
        state.filterKegiatan = sesiMap[role] || "Sekolah";
        const kegEl = document.getElementById("filter-kegiatan");
        if (kegEl) {
            kegEl.value = state.filterKegiatan;
            kegEl.disabled = true;
        }
        if (!instansiTabs.includes(state.activeTab)) {
            state.activeTab = instansiTabs[0] || "izin_sakit";
        }
    }
    setShow("sima-analytics-comparison", !isSekolah);
    setShow("sima-analytics-trend", !isSekolah);
}

async function verifySimaAccess(email) {
    const clean = String(email || "").toLowerCase().trim();
    try {
        const snap = await getDoc(doc(dbSIAN, "settings", "simaAccess"));
        const data = snap.exists() ? snap.data() : {};
        simaAllowedEmails = Array.isArray(data.allowedEmails)
            ? data.allowedEmails.map((e) => String(e).toLowerCase().trim())
            : [];
        simaAccessUsers = Array.isArray(data.users)
            ? data.users.map((u) => ({
                email: String(u.email || "").toLowerCase().trim(),
                nama: String(u.nama || "").trim(),
                jabatan: String(u.jabatan || "").trim(),
                role: SIMA_ROLE_LABELS[u.role] ? u.role : "sekretaris",
                canViewBk: Boolean(u.canViewBk),
                canShareWa: u.canShareWa !== false,
                aktif: u.aktif !== false,
                lastLoginAt: u.lastLoginAt || ""
            })).filter((u) => u.email)
            : [];
        // Migrasi otomatis email lama yang belum ada di array users
        simaAllowedEmails.forEach((em) => {
            if (!simaAccessUsers.some((u) => u.email === em)) {
                simaAccessUsers.push({ email: em, nama: "", jabatan: "", role: "pimpinan", canViewBk: true, aktif: true });
            }
        });
    } catch (_) {
        simaAllowedEmails = [];
        simaAccessUsers = [];
    }

    if (isPrimaryAdmin(clean)) {
        currentSimaAccess = { email: clean, nama: "Admin Utama", jabatan: "Super Admin", role: "super_admin", canViewBk: true, aktif: true };
        applySimaRolePermissions();
        return true;
    }

    const found = simaAccessUsers.find((u) => u.email === clean);
    if (found && found.aktif !== false && !window._simaLastLoginRecorded) {
        window._simaLastLoginRecorded = true;
        found.lastLoginAt = new Date().toISOString();
        setDoc(doc(dbSIAN, "settings", "simaAccess"), { users: simaAccessUsers }, { merge: true }).catch(() => {});
    }
    if (found) {
        if (!found.aktif) {
            await Promise.all([signOut(authSIAN), authSIAP ? signOut(authSIAP) : Promise.resolve()]);
            showError("Akses Anda di SIMA sedang dinonaktifkan sementara oleh Admin Utama.");
            return false;
        }
        currentSimaAccess = found;
        applySimaRolePermissions();
        return true;
    }

    await Promise.all([signOut(authSIAN), authSIAP ? signOut(authSIAP) : Promise.resolve()]);
    showError("Akses ditolak: Email Anda belum terdaftar di SIMA.");
    return false;
}

function showError(msg) {
    loginError.textContent = msg;
    loginError.classList.remove("hidden");
}

function showMasterToast(message, type) {
    const container = document.getElementById("master-toast-container");
    if (!container) return;
    const msg = String(message || "");
    const resolvedType = type || (/gagal|wajib|tidak ada|pilih|belum/i.test(msg) ? "error" : (/berhasil|disimpan|disalin|terkirim/i.test(msg) ? "success" : "info"));
    const styleMap = {
        success: "bg-emerald-600/95 border-emerald-400/50 text-white",
        error: "bg-rose-600/95 border-rose-400/50 text-white",
        info: "bg-[#122131]/95 border-sky-400/50 text-slate-100"
    };
    const toast = document.createElement("div");
    toast.className = `pointer-events-auto px-4 py-2.5 rounded-xl border text-xs font-bold shadow-2xl backdrop-blur transition-opacity duration-300 ${styleMap[resolvedType] || styleMap.info}`;
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = "0";
        setTimeout(() => toast.remove(), 300);
    }, 3400);
}

// Auto-login (Quick Login) jika sesi Firebase sudah aktif
let autoLoginTriggered = false;
onAuthStateChanged(authSIAN, async (userSIAN) => {
    if (userSIAN && !autoLoginTriggered) {
        if (!authSIAP || authSIAP.currentUser) {
            autoLoginTriggered = true;
            const ok = await verifySimaAccess(userSIAN.email);
            if (!ok) { autoLoginTriggered = false; return; }
            document.getElementById("master-user-info").textContent = `Login sebagai: ${userSIAN.email || "Pimpinan"}`;
            loginView.classList.add("hidden");
            dashboardView.classList.remove("hidden");
            await fetchAllMasterData();
        }
    }
});
if (authSIAP) {
    onAuthStateChanged(authSIAP, async (userSIAP) => {
        if (userSIAP && authSIAN.currentUser && !autoLoginTriggered) {
            autoLoginTriggered = true;
            const ok = await verifySimaAccess(authSIAN.currentUser.email);
            if (!ok) { autoLoginTriggered = false; return; }
            document.getElementById("master-user-info").textContent = `Login sebagai: ${authSIAN.currentUser.email || "Pimpinan"}`;
            loginView.classList.add("hidden");
            dashboardView.classList.remove("hidden");
            await fetchAllMasterData();
        }
    });
}

// Login 1 Pintu (Promise.all ke kedua Firebase)
loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.classList.add("hidden");
    const email = document.getElementById("master-email").value.trim();
    const password = document.getElementById("master-password").value;

    loginBtn.disabled = true;
    loginBtn.textContent = "Menghubungkan ke SIAN & SIAP...";

    try {
        const authPromises = [signInWithEmailAndPassword(authSIAN, email, password)];
        if (authSIAP) {
            authPromises.push(signInWithEmailAndPassword(authSIAP, email, password));
        }

        await Promise.all(authPromises);
        const ok = await verifySimaAccess(email);
        if (!ok) return;

        document.getElementById("master-user-info").textContent = `Login sebagai: ${email}`;
        loginView.classList.add("hidden");
        dashboardView.classList.remove("hidden");

        await fetchAllMasterData();
    } catch (err) {
        console.error("Login SIMA gagal:", err);
        showError(`Login gagal: ${err.message}`);
    } finally {
        loginBtn.disabled = false;
        loginBtn.textContent = "Masuk ke Dashboard Gabungan";
    }
});

// Opsi 2: Login dengan Google (1 klik langsung masuk ke SIAN & SIAP via SSO)
const googleLoginBtn = document.getElementById("btn-master-google-login");

if (googleLoginBtn) {
    googleLoginBtn.addEventListener("click", async () => {
        loginError.classList.add("hidden");
        googleLoginBtn.disabled = true;
        autoLoginTriggered = true;
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });

        try {
            googleLoginBtn.textContent = "Menghubungkan Google...";
            const resSIAN = await signInWithPopup(authSIAN, provider);
            const email = resSIAN.user?.email || "";

            const ok = await verifySimaAccess(email);
            if (!ok) {
                autoLoginTriggered = false;
                return;
            }

            if (authSIAP) {
                googleLoginBtn.textContent = "Menghubungkan ke SIAP...";
                const idToken = await resSIAN.user.getIdToken();
                const ssoRes = await fetch("https://siaputra.vercel.app/api/sso", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ idToken })
                });
                const ssoData = await ssoRes.json();
                if (!ssoRes.ok || !ssoData.customToken) {
                    throw new Error(ssoData.error || "Gagal sinkronisasi login SIAP.");
                }
                await signInWithCustomToken(authSIAP, ssoData.customToken);
            }

            document.getElementById("master-user-info").textContent = `Login sebagai: ${email || "Akun Google"}`;
            loginView.classList.add("hidden");
            dashboardView.classList.remove("hidden");

            await fetchAllMasterData();
        } catch (err) {
            console.error("Login Google SIMA gagal:", err);
            autoLoginTriggered = false;
            showError(`Login Google gagal: ${err.message}`);
        } finally {
            googleLoginBtn.disabled = false;
            googleLoginBtn.innerHTML = `<i class="ph-bold ph-google-logo text-amber-300 text-base"></i> Masuk dengan Google`;
        }
    });
}

// Tarik koleksi dari 1 database & sisipkan asalAsrama
const SIMA_CACHEABLE_COLS = new Set(["santri", "pengurus"]);
const SIMA_LOCAL_CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchCollectionWithOrigin(db, colName, asalAsrama) {
    if (!db) return [];
    const cacheKey = `sima_cache_v1_${asalAsrama}_${colName}`;
    if (SIMA_CACHEABLE_COLS.has(colName) && !window._simaForceRefresh) {
        try {
            const raw = localStorage.getItem(cacheKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.items) && (Date.now() - Number(parsed.ts || 0)) < SIMA_LOCAL_CACHE_TTL_MS) {
                    return parsed.items;
                }
            }
        } catch (_) {}
    }
    try {
        const snap = await getDocs(collection(db, colName));
        const items = snap.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
            asalAsrama
        }));
        if (SIMA_CACHEABLE_COLS.has(colName)) {
            try { localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), items })); } catch (_) {}
        }
        return items;
    } catch (err) {
        console.warn(`Gagal mengambil ${colName} dari ${asalAsrama}:`, err.message);
        return [];
    }
}

let simaArchiveLoaded = false;
const SIMA_RECENT_DAYS = 30;

// Hemat kuota Spark: tarik hanya dokumen 60 hari terakhir (via single-field index createdAt)
async function fetchRecentCollectionWithOrigin(db, colName, asalAsrama, days = SIMA_RECENT_DAYS) {
    if (!db) return [];
    if (simaArchiveLoaded) return fetchCollectionWithOrigin(db, colName, asalAsrama);
    try {
        const cutoff = new Date(Date.now() - days * 86400 * 1000).toISOString();
        const q = query(collection(db, colName), where("createdAt", ">=", cutoff));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({
            id: d.id,
            ...d.data(),
            asalAsrama
        }));
    } catch (err) {
        console.warn(`Fallback penuh untuk ${colName} (${asalAsrama}):`, err.message);
        return fetchCollectionWithOrigin(db, colName, asalAsrama);
    }
}

function parseTimeMinutesMaster(timeStr, fallback = "22:00") {
    const raw = String(timeStr || fallback).trim();
    const m = raw.match(/(\d{1,2}):(\d{2})/);
    if (!m) return 22 * 60;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function parseYmdLocalMaster(isoStr) {
    const clean = String(isoStr || "").trim().slice(0, 10);
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(dt.getTime()) ? null : dt;
}

function calcDiffDaysMaster(batasIso, aktualIso) {
    const d1 = parseYmdLocalMaster(batasIso);
    const d2 = parseYmdLocalMaster(aktualIso);
    if (!d1 || !d2) return 0;
    const diff = Math.floor((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff : 0;
}

function evaluateLateReturnMaster(batasIso, batasJamStr, aktualIso, aktualJamStr) {
    const dBatas = parseYmdLocalMaster(batasIso);
    const dAktual = parseYmdLocalMaster(aktualIso);
    if (!dBatas || !dAktual) return { isTelat: false, hari: 0, menit: 0, label: "" };

    const minBatas = Math.floor(dBatas.getTime() / 60000) + parseTimeMinutesMaster(batasJamStr, "22:00");
    const minAktual = Math.floor(dAktual.getTime() / 60000) + parseTimeMinutesMaster(aktualJamStr, "00:00");
    const diffMin = minAktual - minBatas;
    if (diffMin <= 0) return { isTelat: false, hari: 0, menit: 0, label: "" };

    const hari = calcDiffDaysMaster(batasIso, aktualIso);
    const jam = Math.floor((diffMin % 1440) / 60);
    const menit = diffMin % 60;
    let label = "";
    if (hari > 0) {
        const jamPart = diffMin >= hari * 1440 && jam > 0 ? ` ${jam} Jam` : "";
        label = `${hari} Hari${jamPart}`;
    } else if (jam > 0) {
        label = menit > 0 ? `${jam} Jam ${menit} Menit` : `${jam} Jam`;
    } else {
        label = `${menit} Menit`;
    }
    return { isTelat: true, hari, menit: diffMin, label };
}

function buildTelatKembaliRecords(santriAll, perizinanAll, kalenderAll) {
    const now = new Date();
    const todayIso = toLocalYmd(now);
    const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const results = [];
    const activePulangKeys = new Set();

    // Cek masa libur yang sedang aktif & masa libur terakhir yang baru berakhir
    const activeHoliday = (kalenderAll || []).find(
        (k) => k.jenis === "libur" && k.tanggalMulai <= todayIso && k.tanggalSelesai >= todayIso
    );
    const lastEndedHoliday = (kalenderAll || [])
        .filter((k) => k.jenis === "libur" && k.tanggalSelesai && k.tanggalSelesai < todayIso)
        .sort((a, b) => String(b.tanggalSelesai).localeCompare(String(a.tanggalSelesai)))[0];

    // 1. Evaluasi dari koleksi perizinan (Izin Pulang + Arsip Telat Liburan)
    (perizinanAll || []).forEach((p) => {
        const jenisLow = String(p.jenis || "").toLowerCase();

        // 1A. Arsip riwayat telat kembali liburan yang sudah tiba di pondok
        if (jenisLow === "telat_liburan") {
            const isOverdueType = !p.berizinTelat || Number(p.hariLewatJanji || 0) > 0;
            const durasiTxt = Number(p.hariTerlambat || 0) > 0 ? `${p.hariTerlambat} Hari` : "Berizin";
            results.push({
                id: `tl_arch_${p.asalAsrama}_${p.id}`,
                asalAsrama: p.asalAsrama,
                santriId: p.santriId || "",
                nama: p.santriNama || p.nama || "-",
                santriNama: p.santriNama || p.nama || "-",
                kelas: p.kelas || "",
                jenjang: p.jenjang || "",
                sektor: p.sektor || "-",
                kamar: p.kamar || "-",
                murobbi: p.murobbi || "-",
                sumberKode: "LIBURAN",
                sumberLabel: "Pulangan Liburan",
                isOverdue: isOverdueType,
                isActive: false,
                batasKembali: p.kembali || p.batasWajibPondok || "-",
                batasJam: "",
                aktualKembali: p.tanggalKembaliAktual || p.tanggal || "-",
                aktualJam: p.jamKembaliAktual || "",
                alasan: p.alasan || p.kategori || "-",
                durasiLabel: durasiTxt,
                statusLabel: p.berizinTelat
                    ? (Number(p.hariLewatJanji || 0) > 0 ? `Sudah Kembali (Lewat Janji ${p.hariLewatJanji} Hari)` : `Sudah Kembali (Izin Telat)`)
                    : `Sudah Kembali (Telat ${durasiTxt} Tanpa Izin)`,
                tanggal: p.tanggalKembaliAktual || p.tanggal || todayIso
            });
            return;
        }

        // Abaikan izin sakit & izin kegiatan
        const katLow = String(p.kategori || p.jenis || "").toLowerCase();
        const isPulang = jenisLow === "pulang" || (!jenisLow.includes("sakit") && jenisLow !== "kegiatan" && katLow.includes("pulang"));
        if (!isPulang || String(p.status || "").toLowerCase() !== "disetujui") return;

        const batasTgl = String(p.kembali || p.tanggal || "").slice(0, 10);
        const batasJam = p.batasJamKembali || "22:00";
        const sudahKembali = Boolean(p.sudahKembali);

        if (!sudahKembali) {
            if (p.santriId) activePulangKeys.add(`${p.asalAsrama}::${p.santriId}`);
            if (p.santriNama) activePulangKeys.add(`${p.asalAsrama}::name::${String(p.santriNama).trim().toLowerCase()}`);

            const evalNow = evaluateLateReturnMaster(batasTgl, batasJam, todayIso, nowHHMM);
            if (evalNow.isTelat) {
                results.push({
                    id: `ip_open_${p.asalAsrama}_${p.id}`,
                    asalAsrama: p.asalAsrama,
                    santriId: p.santriId || "",
                    nama: p.santriNama || p.nama || "-",
                    santriNama: p.santriNama || p.nama || "-",
                    kelas: p.kelas || "",
                    jenjang: p.jenjang || "",
                    sektor: p.sektor || "-",
                    kamar: p.kamar || "-",
                    murobbi: p.murobbi || "-",
                    sumberKode: "IZIN_PULANG",
                    sumberLabel: String(p.kategoriPulang || "").includes("keluarga") ? "Izin Pulang (Keluarga)" : "Izin Pulang (Sakit)",
                    isOverdue: true,
                    isActive: true,
                    batasKembali: batasTgl,
                    batasJam,
                    aktualKembali: "",
                    aktualJam: "",
                    alasan: p.kategori || p.alasan || "-",
                    durasiLabel: evalNow.label,
                    statusLabel: `Belum Kembali (Lewat ${evalNow.label})`,
                    tanggal: todayIso
                });
            }
        } else {
            const tglAktual = String(p.tanggalKembaliAktual || p.kembali || "").slice(0, 10);
            const jamAktual = p.jamKembaliAktual || batasJam;
            const evalDone = p.terlambatKembali === true && p.labelTerlambat
                ? { isTelat: true, label: p.labelTerlambat }
                : evaluateLateReturnMaster(batasTgl, batasJam, tglAktual, jamAktual);

            if (evalDone.isTelat) {
                results.push({
                    id: `ip_done_${p.asalAsrama}_${p.id}`,
                    asalAsrama: p.asalAsrama,
                    santriId: p.santriId || "",
                    nama: p.santriNama || p.nama || "-",
                    santriNama: p.santriNama || p.nama || "-",
                    kelas: p.kelas || "",
                    jenjang: p.jenjang || "",
                    sektor: p.sektor || "-",
                    kamar: p.kamar || "-",
                    murobbi: p.murobbi || "-",
                    sumberKode: "IZIN_PULANG",
                    sumberLabel: String(p.kategoriPulang || "").includes("keluarga") ? "Izin Pulang (Keluarga)" : "Izin Pulang (Sakit)",
                    isOverdue: true,
                    isActive: false,
                    batasKembali: batasTgl,
                    batasJam,
                    aktualKembali: tglAktual,
                    aktualJam: p.jamKembaliAktual || "",
                    alasan: p.kategori || p.alasan || "-",
                    durasiLabel: evalDone.label,
                    statusLabel: `Sudah Kembali (Telat ${evalDone.label})`,
                    tanggal: tglAktual || batasTgl
                });
            }
        }
    });

    // 2. Evaluasi santri yang sedang di luar pondok pada masa/pasca liburan
    (santriAll || []).forEach((s) => {
        const hasIzinTk = Boolean(s.izinTelatKembali || s.status === "Izin Telat Kembali");
        const isMasihPulang = s.status === "P";

        if (hasIzinTk) {
            const tk = s.izinTelatKembali || {};
            const tglJanji = String(tk.tanggalKembali || "").slice(0, 10);
            const hariLewatJanji = tglJanji ? calcDiffDaysMaster(tglJanji, todayIso) : 0;
            const isLewatJanji = hariLewatJanji > 0;
            results.push({
                id: `lib_tk_${s.asalAsrama}_${s.id}`,
                asalAsrama: s.asalAsrama,
                santriId: s.id,
                nama: s.nama || "-",
                santriNama: s.nama || "-",
                kelas: s.kelas || "",
                jenjang: s.jenjang || "",
                sektor: s.sektor || "-",
                kamar: s.kamar || "-",
                murobbi: s.murobbi || "-",
                sumberKode: "LIBURAN",
                sumberLabel: "Pulangan Liburan",
                isOverdue: isLewatJanji,
                isActive: true,
                batasKembali: tglJanji || "-",
                batasJam: "",
                aktualKembali: "",
                aktualJam: "",
                alasan: tk.alasan || "Izin Telat Kembali (SIMA)",
                durasiLabel: isLewatJanji ? `Lewat ${hariLewatJanji} Hari` : "Berizin",
                statusLabel: isLewatJanji
                    ? `Belum Kembali (Lewat Janji ${hariLewatJanji} Hari)`
                    : `Izin Telat s/d ${tglJanji || "-"}`,
                tanggal: todayIso
            });
            return;
        }

        // Santri masih berstatus 'P' setelah masa libur kalender berakhir & bukan izin pulang harian aktif
        if (isMasihPulang && !activeHoliday && lastEndedHoliday) {
            const keyById = `${s.asalAsrama}::${s.id}`;
            const keyByName = `${s.asalAsrama}::name::${String(s.nama || "").trim().toLowerCase()}`;
            if (activePulangKeys.has(keyById) || activePulangKeys.has(keyByName)) return;

            const batasLibur = lastEndedHoliday.tanggalSelesai;
            const diffFromEnd = calcDiffDaysMaster(batasLibur, todayIso);
            const jamBatas = lastEndedHoliday.jamBatasKembali || "22:00";
            const nowHm = new Date().toTimeString().slice(0, 5);
            if (diffFromEnd < 1) return;
            if (diffFromEnd === 1 && nowHm <= jamBatas) return;
            const hariTelat = diffFromEnd === 1 ? 1 : (diffFromEnd - 1);
            results.push({
                id: `lib_overdue_${s.asalAsrama}_${s.id}`,
                asalAsrama: s.asalAsrama,
                santriId: s.id,
                nama: s.nama || "-",
                santriNama: s.nama || "-",
                kelas: s.kelas || "",
                jenjang: s.jenjang || "",
                sektor: s.sektor || "-",
                kamar: s.kamar || "-",
                murobbi: s.murobbi || "-",
                sumberKode: "LIBURAN",
                sumberLabel: "Pulangan Liburan",
                isOverdue: true,
                isActive: true,
                batasKembali: batasLibur,
                batasJam: "",
                aktualKembali: "",
                aktualJam: "",
                alasan: `Belum kembali pasca ${lastEndedHoliday.judul || "Libur Pondok"}`,
                durasiLabel: `${hariTelat} Hari`,
                statusLabel: `Belum Kembali (Telat ${hariTelat} Hari Tanpa Izin)`,
                tanggal: todayIso
            });
        }
    });

    // Prioritaskan yang masih aktif belum kembali di urutan atas, lalu tanggal terbaru
    return results.sort((a, b) => {
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
        return String(b.tanggal || "").localeCompare(String(a.tanggal || ""));
    });
}

function refreshTelatKembaliState() {
    state.absensi = buildTelatKembaliRecords(state.santri, state.rawPerizinan || [], state.kalender || []);
}

// Penarik data paralel dari SIAN & SIAP
async function fetchAllMasterData() {
    connStatus.textContent = "Menarik data paralel dari Asrama Nusantara (SIAN) & Asrama Putra (SIAP)...";

    const [
        santriSIAN, santriSIAP,
        izinSIAN, izinSIAP,
        pelanggaranSIAN, pelanggaranSIAP,
        walasSIAN, walasSIAP,
        kelasSIAN, kelasSIAP,
        pengurusSIAN, pengurusSIAP,
        kalenderSIAN,
        sarprasSIAN, sarprasSIAP,
        roanSIAN, roanSIAP
    ] = await Promise.all([
        fetchCollectionWithOrigin(dbSIAN, "santri", "Asrama Nusantara"),
        fetchCollectionWithOrigin(dbSIAP, "santri", "Asrama Putra"),
        fetchRecentCollectionWithOrigin(dbSIAN, "perizinan", "Asrama Nusantara"),
        fetchRecentCollectionWithOrigin(dbSIAP, "perizinan", "Asrama Putra"),
        fetchRecentCollectionWithOrigin(dbSIAN, "pelanggaran", "Asrama Nusantara"),
        fetchRecentCollectionWithOrigin(dbSIAP, "pelanggaran", "Asrama Putra"),
        fetchCollectionWithOrigin(dbSIAN, "master_walas", "Asrama Nusantara"),
        fetchCollectionWithOrigin(dbSIAP, "master_walas", "Asrama Putra"),
        fetchCollectionWithOrigin(dbSIAN, "master_kelas", "Asrama Nusantara"),
        fetchCollectionWithOrigin(dbSIAP, "master_kelas", "Asrama Putra"),
        fetchCollectionWithOrigin(dbSIAN, "pengurus", "Asrama Nusantara"),
        fetchCollectionWithOrigin(dbSIAP, "pengurus", "Asrama Putra"),
        fetchCollectionWithOrigin(dbSIAN, "kalender_akademik", "SIMA"),
        fetchRecentCollectionWithOrigin(dbSIAN, "sarpras_laporan", "Asrama Nusantara"),
        fetchRecentCollectionWithOrigin(dbSIAP, "sarpras_laporan", "Asrama Putra"),
        fetchCollectionWithOrigin(dbSIAN, "roan", "Asrama Nusantara"),
        fetchCollectionWithOrigin(dbSIAP, "roan", "Asrama Putra")
    ]);

    const normPersonRow = (r) => ({
        ...r,
        nama: r.nama ? formatNamaSantri(r.nama) : r.nama,
        murobbi: r.murobbi ? formatNamaSantri(r.murobbi) : r.murobbi,
        pendamping: r.pendamping ? formatNamaSantri(r.pendamping) : r.pendamping
    });
    state.santri = [...santriSIAN, ...santriSIAP].map(normPersonRow);
    state.walas = [...walasSIAN, ...walasSIAP].map(normPersonRow);
    state.kelasList = [...kelasSIAN, ...kelasSIAP];
    state.pengurus = [...pengurusSIAN, ...pengurusSIAP].map(normPersonRow);
    const mapRoanToKal = (r) => {
        const tgl = String(r.tanggal || "").slice(0, 10);
        if (!tgl) return null;
        const isSiap = r.asalAsrama === "Asrama Putra";
        const tag = isSiap ? "SIAP" : "SIAN";
        const zona = r.zona || r.lokasi || "Area Kebersihan";
        const kamar = r.kamar || r.sektor || "Asrama";
        return {
            id: `roan_${tag.toLowerCase()}_${r.id}`,
            judul: `Roan [${tag}]: ${zona} (${kamar})`,
            tanggalMulai: tgl,
            tanggalSelesai: tgl,
            jenis: "kegiatan",
            kategori: "kebersihan",
            jenjang: "Semua",
            targetAsrama: tag,
            _isRoanSchedule: true
        };
    };
    state.roanEvents = [...(roanSIAN || []), ...(roanSIAP || [])].map(mapRoanToKal).filter(Boolean);
    state.kalender = [...(kalenderSIAN || []), ...state.roanEvents]
        .sort((a, b) => String(a.tanggalMulai || "").localeCompare(String(b.tanggalMulai || "")));
    state.sarpras = [...sarprasSIAN, ...sarprasSIAP];
    state.rawPerizinan = [...izinSIAN, ...izinSIAP];

    // Kecualikan arsip telat_liburan & izin kegiatan dari tab Izin Sakit / Izin Pulang
    state.izin = state.rawPerizinan.filter((i) => {
        const jenis = String(i.jenis || "").toLowerCase();
        return jenis !== "telat_liburan" && jenis !== "kegiatan";
    });
    state.izin_sakit = state.izin.filter((i) => {
        const jenis = String(i.jenis || "").toLowerCase();
        const kat = String(i.kategori || i.jenis || "").toLowerCase();
        return jenis.includes("sakit") || (!kat.includes("pulang") && jenis !== "pulang");
    });
    state.izin_pulang = state.izin.filter((i) => {
        const jenis = String(i.jenis || "").toLowerCase();
        const kat = String(i.kategori || i.jenis || "").toLowerCase();
        return jenis === "pulang" || kat.includes("pulang");
    });

    // Bangun daftar Telat Kembali ke Pondok (dari Izin Pulang & Pulangan Liburan)
    refreshTelatKembaliState();

    // Hanya tampilkan pelanggaran berat / keamanan (kecualikan telat & tidak ikut kegiatan harian)
    state.pelanggaran = [...pelanggaranSIAN, ...pelanggaranSIAP].filter((p) => {
        const jenis = String(p.jenis || p.kategori || p.keterangan || "").toLowerCase();
        if (jenis.includes("terlambat") || jenis.includes("tidak ikut kegiatan") || jenis === "telat" || jenis === "alpa") {
            return false;
        }
        return true;
    });

    const archiveBadge = simaArchiveLoaded
        ? `<span class="text-[11px] text-emerald-300 font-semibold">Semua arsip dimuat</span>`
        : `<button id="btn-load-archive" type="button" class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-bold cursor-pointer">Muat Arsip &gt;${SIMA_RECENT_DAYS} Hari</button>`;

    connStatus.innerHTML = isSiapConfigured
        ? `<span><span class="text-emerald-400 font-semibold">Terhubung ke SIAN & SIAP</span> • ${simaArchiveLoaded ? "Data penuh" : `Izin/Pelanggaran ${SIMA_RECENT_DAYS} hari terakhir`} • Diperbarui: ${new Date().toLocaleTimeString("id-ID")}</span>${archiveBadge}`
        : `<span><span class="text-amber-300 font-semibold">SIAN Terhubung • SIAP belum dikonfigurasi</span></span>${archiveBadge}`;

    document.getElementById("btn-load-archive")?.addEventListener("click", async () => {
        if (!(await window.appConfirm(`Muat seluruh arsip perizinan & pelanggaran lebih dari ${SIMA_RECENT_DAYS} hari? (Menambah pembacaan Firestore)`))) return;
        simaArchiveLoaded = true;
        await fetchAllMasterData();
    });

    updateSummaryCards();
    renderComparisonAndAttention();
    populateKelasDropdown();
    renderTable();
    renderWeeklyTrend();
}

function renderComparisonAndAttention() {
    const barsEl = document.getElementById("master-comparison-bars");
    const attEl = document.getElementById("master-attention-list");
    if (barsEl) {
        const activeList = getFilteredData();
        const total = activeList.length;
        const denom = total || 1;
        const sianCnt = activeList.filter((s) => s.asalAsrama === "Asrama Nusantara").length;
        const siapCnt = activeList.filter((s) => s.asalAsrama === "Asrama Putra").length;
        const smpCnt = activeList.filter((s) => resolveJenjang(s) === "SMP").length;
        const smaCnt = activeList.filter((s) => resolveJenjang(s) === "SMA").length;
        const pct = (n) => (total ? Math.round((n / denom) * 100) : 0);
        const sianDeg = total ? Math.round((sianCnt / denom) * 360) : 180;
        const tabLabelMap = {
            santri: "SANTRI",
            absensi: "TELAT KEMBALI",
            izin_sakit: "IZIN SAKIT",
            izin_pulang: "IZIN PULANG",
            pelanggaran: "PELANGGARAN"
        };

        const detailTingkat = ["VII", "VIII", "IX", "X", "XI", "XII"].map((t) => {
            const cnt = activeList.filter((x) => resolveTingkatKelas(x) === t).length;
            return `<span class="px-2 py-0.5 rounded bg-[#051424] border border-[#273647] text-[10px]">${t}: <b class="text-white">${cnt}</b></span>`;
        }).join("");

        barsEl.innerHTML = `
            <div class="flex flex-wrap items-center gap-5">
                <div class="relative w-24 h-24 rounded-full shrink-0 flex items-center justify-center" style="background: conic-gradient(#10b981 0deg ${sianDeg}deg, #0ea5e9 ${sianDeg}deg 360deg);">
                    <div class="w-16 h-16 rounded-full bg-[#122131] flex flex-col items-center justify-center text-center px-1">
                        <span class="text-sm font-extrabold text-white">${total}</span>
                        <span class="text-[8px] text-slate-400 uppercase leading-tight">${tabLabelMap[state.activeTab] || state.activeTab}</span>
                    </div>
                </div>
                <div class="flex-1 space-y-2 text-[11px]">
                    <div class="flex justify-between items-center">
                        <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Asrama Nusantara (SIAN)</span>
                        <span class="font-bold text-emerald-300">${sianCnt} (${pct(sianCnt)}%)</span>
                    </div>
                    <div class="flex justify-between items-center">
                        <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-sky-500"></span> Asrama Putra (SIAP)</span>
                        <span class="font-bold text-sky-300">${siapCnt} (${pct(siapCnt)}%)</span>
                    </div>
                    <div class="pt-1.5 border-t border-[#273647] flex flex-wrap gap-2">
                        <button type="button" onclick="window.setQuickJenjangFilter && window.setQuickJenjangFilter('SMP')" class="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 font-bold cursor-pointer">SMP: ${smpCnt}</button>
                        <button type="button" onclick="window.setQuickJenjangFilter && window.setQuickJenjangFilter('SMA')" class="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold cursor-pointer">SMA: ${smaCnt}</button>
                    </div>
                    <div class="flex flex-wrap gap-1 pt-1">${detailTingkat}</div>
                </div>
            </div>
        `;
    }
    if (attEl) {
        const overdueTelat = (state.absensi || []).filter((t) => t.isActive && t.isOverdue).slice(0, 4);
        const pendingIzin = state.izin.filter((i) => String(i.status || "").toLowerCase().includes("menunggu")).slice(0, 3);
        const recentPel = state.pelanggaran.slice(0, 3);
        const mkRow = (nama, asal, badgeHtml, rightTxt, rightCls) => {
            const safeNama = String(nama || "-").replace(/"/g, "&quot;");
            const safeAsal = String(asal || "").replace(/"/g, "&quot;");
            return `<button type="button" data-santri-nama="${safeNama}" data-asal="${safeAsal}" class="w-full text-left flex justify-between items-center gap-2 bg-[#051424] hover:bg-[#1c2b3c] border border-transparent hover:border-[#273647] px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"><span class="truncate">${badgeHtml} <span class="text-slate-100">${nama || "-"}</span> <span class="text-slate-400">(${asal || "-"})</span></span><span class="text-[10px] ${rightCls} shrink-0">${rightTxt}</span></button>`;
        };
        const items = [
            ...overdueTelat.map((t) => mkRow(t.nama, t.asalAsrama, `<b class="text-rose-400">[Telat Kembali]</b>`, t.statusLabel, "text-rose-300")),
            ...pendingIzin.map((i) => mkRow(i.nama || i.santriNama || "-", i.asalAsrama, `<b class="text-amber-300">[Menunggu ACC]</b>`, i.jenis || i.kategori || "-", "text-slate-400")),
            ...recentPel.map((p) => mkRow(p.nama || p.santriNama || "-", p.asalAsrama, `<b class="text-purple-300">[Pelanggaran]</b>`, p.jenis || p.keterangan || "-", "text-slate-400"))
        ];
        attEl.innerHTML = items.length ? items.join("") : `<p class="text-slate-400">Tidak ada antrean mendesak saat ini.</p>`;
    }
}

function resolveKelas(item) {
    if (item.kelas) return String(item.kelas).trim();
    const nama = String(item.nama || item.santriNama || item.namaSantri || "").trim().toLowerCase();
    const santriMatch = state.santri.find((s) =>
        (item.santriId && s.id === item.santriId) ||
        (nama && String(s.nama || "").trim().toLowerCase() === nama && s.asalAsrama === item.asalAsrama)
    );
    return String(santriMatch?.kelas || "").trim();
}

function formatNamaSantri(raw) {
    const str = String(raw || "").trim();
    if (!str || str === "-") return "-";
    return str
        .toLowerCase()
        .replace(/(^|[\s\-'.(])([a-z])/g, (_, sep, ch) => sep + ch.toUpperCase());
}

function getJenjangBadgeHtml(item) {
    const j = resolveJenjang(item);
    const t = resolveTingkatKelas(item);
    const suffix = t && t !== "-" ? ` · ${t}` : "";
    if (j === "SMP") {
        return `<span class="inline-block ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 align-middle">SMP${suffix}</span>`;
    }
    if (j === "SMA") {
        return `<span class="inline-block ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 align-middle">SMA${suffix}</span>`;
    }
    return `<span class="inline-block ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30 align-middle">Kelas ?</span>`;
}

function resolveTingkatKelas(item) {
    const raw = resolveKelas(item).toUpperCase().replace(/^(KELAS|KLS|SMP|SMA)\s*[:.\-]?\s*/g, "").trim();
    if (!raw) return "-";
    if (/^(XII|12)(?:\b|[\s\-./]?[A-Z0-9]|$)/.test(raw)) return "XII";
    if (/^(XI|11)(?:\b|[\s\-./]?[A-Z0-9]|$)/.test(raw)) return "XI";
    if (/^(IX|9)(?:\b|[\s\-./]?[A-Z0-9]|$)/.test(raw)) return "IX";
    if (/^(VIII|8)(?:\b|[\s\-./]?[A-Z0-9]|$)/.test(raw)) return "VIII";
    if (/^(VII|7)(?:\b|[\s\-./]?[A-Z0-9]|$)/.test(raw)) return "VII";
    if (/^(X|10)(?:\b|[\s\-./]?[A-Z0-9]|$)/.test(raw)) return "X";
    return "-";
}

function matchJenjangFilter(item) {
    return !Array.isArray(state.filterJenjang) || state.filterJenjang.length === 0
        || state.filterJenjang.includes(resolveJenjang(item));
}
function matchKelasFilter(item) {
    return !Array.isArray(state.filterKelas) || state.filterKelas.length === 0
        || state.filterKelas.includes(resolveTingkatKelas(item));
}
function formatJenjangFilterLabel() {
    return Array.isArray(state.filterJenjang) && state.filterJenjang.length
        ? state.filterJenjang.join(", ")
        : "Semua";
}
function formatKelasFilterLabel() {
    return Array.isArray(state.filterKelas) && state.filterKelas.length
        ? state.filterKelas.map((k) => (k === "-" ? "Belum Jelas" : `Kelas ${k}`)).join(", ")
        : "Semua";
}

function updateJenjangButtonUI() {
    const lbl = document.getElementById("label-filter-jenjang");
    const btn = document.getElementById("btn-filter-jenjang");
    const arr = Array.isArray(state.filterJenjang) ? state.filterJenjang : [];
    if (lbl) lbl.textContent = arr.length ? `Unit: ${arr.join(", ")}` : "Semua Unit / Jenjang";
    if (btn) btn.classList.toggle("border-sky-400", arr.length > 0);
    document.querySelectorAll(".chk-filter-jenjang").forEach((chk) => {
        chk.checked = arr.includes(chk.value);
    });
}

function updateKelasButtonUI() {
    const lbl = document.getElementById("label-filter-kelas");
    const btn = document.getElementById("btn-filter-kelas");
    const arr = Array.isArray(state.filterKelas) ? state.filterKelas : [];
    if (lbl) lbl.textContent = arr.length ? `Kelas: ${arr.join(", ")}` : "Semua Kelas";
    if (btn) btn.classList.toggle("border-sky-400", arr.length > 0);
}

function populateKelasDropdown() {
    updateJenjangButtonUI();
    const listEl = document.getElementById("list-filter-kelas");
    if (!listEl) return;
    const jArr = Array.isArray(state.filterJenjang) ? state.filterJenjang : [];
    const hasLower = jArr.length === 0 || jArr.includes("SMP") || jArr.includes("IIS");
    const hasUpper = jArr.length === 0 || jArr.includes("SMA");
    const opts = [
        ...(hasLower ? ["VII", "VIII", "IX"] : []),
        ...(hasUpper ? ["X", "XI", "XII"] : []),
        "-"
    ];
    state.filterKelas = (Array.isArray(state.filterKelas) ? state.filterKelas : []).filter((k) => opts.includes(k));
    listEl.innerHTML = opts.map((k) => `
        <label class="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#122131] cursor-pointer text-slate-200">
            <input type="checkbox" value="${k}" ${state.filterKelas.includes(k) ? "checked" : ""} class="chk-filter-kelas rounded accent-sky-400">
            <span>${k === "-" ? "Kelas Belum Jelas (-)" : `Kelas ${k}`}</span>
        </label>
    `).join("");
    updateKelasButtonUI();
}

function isInCurrentMonth(item) {
    const d = parseItemDate(item);
    if (!d) return false;
    const now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

const ID_MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function getActivePeriodLabel() {
    const now = new Date();
    const curMonth = `${ID_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonth = `${ID_MONTHS[prevDate.getMonth()]} ${prevDate.getFullYear()}`;
    const todayStr = `${now.getDate()} ${ID_MONTHS[now.getMonth()].slice(0, 3)} ${now.getFullYear()}`;
    if (state.filterTanggal === "TODAY") return `Hari Ini (${todayStr})`;
    if (state.filterTanggal === "WEEK") return "7 Hari Terakhir";
    if (state.filterTanggal === "MONTH") return `Bulan Ini — ${curMonth}`;
    if (state.filterTanggal === "PREV_MONTH") return `Bulan Lalu — ${prevMonth}`;
    if (state.filterTanggal === "CUSTOM_MONTH" && /^\d{4}-\d{2}$/.test(state.filterBulanBebas || "")) {
        const [yy, mm] = state.filterBulanBebas.split("-").map(Number);
        const mName = ID_MONTHS[mm - 1] || String(mm);
        return `Bulan ${mName} ${yy}`;
    }
    return simaArchiveLoaded ? "Semua (Arsip Penuh)" : "Semua (30 Hari Terakhir)";
}

function populateTanggalDropdown() {
    const sel = document.getElementById("filter-tanggal");
    if (!sel) return;
    const now = new Date();
    const curMonth = `${ID_MONTHS[now.getMonth()]} ${now.getFullYear()}`;
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonth = `${ID_MONTHS[prevDate.getMonth()]} ${prevDate.getFullYear()}`;
    const todayStr = `${now.getDate()} ${ID_MONTHS[now.getMonth()].slice(0, 3)}`;
    const opts = [
        { v: "MONTH", label: `Bulan Ini — ${curMonth}` },
        { v: "TODAY", label: `Hari Ini (${todayStr})` },
        { v: "WEEK", label: "7 Hari Terakhir" },
        { v: "PREV_MONTH", label: `Bulan Lalu — ${prevMonth}` },
        { v: "CUSTOM_MONTH", label: "Pilih Bulan Bebas..." },
        { v: "ALL", label: simaArchiveLoaded ? "Semua (Arsip Penuh)" : "Semua (30 Hari)" }
    ];
    sel.innerHTML = opts.map((o) => `<option value="${o.v}" ${state.filterTanggal === o.v ? "selected" : ""}>${o.label}</option>`).join("");
    const customInput = document.getElementById("filter-bulan-bebas");
    if (customInput) {
        const showCustom = state.filterTanggal === "CUSTOM_MONTH";
        customInput.classList.toggle("hidden", !showCustom);
        if (showCustom && state.filterBulanBebas) {
            customInput.value = state.filterBulanBebas;
        }
    }
}

function updateSummaryCards() {
    populateTanggalDropdown();
    const countBy = (arr, origin) => arr.filter((x) => x.asalAsrama === origin).length;

    const santriFiltered = filterListForTab("santri");
    const absensiFiltered = filterListForTab("absensi");
    const sakitFiltered = filterListForTab("izin_sakit");
    const pulangFiltered = filterListForTab("izin_pulang");
    const pelanggaranFiltered = filterListForTab("pelanggaran");

    document.getElementById("stat-total-santri").textContent = santriFiltered.length;
    document.getElementById("stat-santri-breakdown").textContent =
        `SIAN: ${countBy(santriFiltered, "Asrama Nusantara")} • SIAP: ${countBy(santriFiltered, "Asrama Putra")}`;

    document.getElementById("stat-total-absensi").textContent = absensiFiltered.length;
    document.getElementById("stat-absensi-breakdown").textContent =
        `SIAN: ${countBy(absensiFiltered, "Asrama Nusantara")} • SIAP: ${countBy(absensiFiltered, "Asrama Putra")}`;

    document.getElementById("stat-total-izin-sakit").textContent = sakitFiltered.length;
    document.getElementById("stat-izin-sakit-breakdown").textContent =
        `SIAN: ${countBy(sakitFiltered, "Asrama Nusantara")} • SIAP: ${countBy(sakitFiltered, "Asrama Putra")}`;

    document.getElementById("stat-total-izin-pulang").textContent = pulangFiltered.length;
    document.getElementById("stat-izin-pulang-breakdown").textContent =
        `SIAN: ${countBy(pulangFiltered, "Asrama Nusantara")} • SIAP: ${countBy(pulangFiltered, "Asrama Putra")}`;

    document.getElementById("stat-total-pelanggaran").textContent = pelanggaranFiltered.length;
    document.getElementById("stat-pelanggaran-breakdown").textContent =
        `SIAN: ${countBy(pelanggaranFiltered, "Asrama Nusantara")} • SIAP: ${countBy(pelanggaranFiltered, "Asrama Putra")}`;
}

const SIMA_IIS_CLASS_KEYWORDS = [
    "IIS", "ABUL WAFA", "AR RIFAI", "AL JAZOULI",
    "AL BADAWI", "AL BUSHIRI", "AL KARAJI", "IBNU HAYYAN", "MIRBATH"
];

function isKelasIISMaster(kelasRaw) {
    const clean = String(kelasRaw || "").toUpperCase().replace(/['`’\-_]/g, " ").replace(/\s+/g, " ").trim();
    if (!clean) return false;
    return SIMA_IIS_CLASS_KEYWORDS.some((k) => clean.includes(k));
}

function resolveJenjang(item) {
    const kelasStr = resolveKelas(item);
    if (isKelasIISMaster(kelasStr)) return "IIS";
    if (item.jenjang) {
        const j = String(item.jenjang).toUpperCase();
        if (j === "IIS") return "IIS";
        if (j === "SMA") return "SMA";
        if (j === "SMP") return "SMP";
    }
    const nama = String(item.nama || item.santriNama || item.namaSantri || "").trim().toLowerCase();
    const santriMatch = state.santri.find((s) =>
        (item.santriId && s.id === item.santriId) ||
        (nama && String(s.nama || "").trim().toLowerCase() === nama && s.asalAsrama === item.asalAsrama)
    );
    if (santriMatch && isKelasIISMaster(santriMatch.kelas)) return "IIS";
    if (santriMatch?.jenjang) return String(santriMatch.jenjang).toUpperCase();
    const tingkat = resolveTingkatKelas(item);
    if (["VII", "VIII", "IX"].includes(tingkat)) return "SMP";
    if (["X", "XI", "XII"].includes(tingkat)) return "SMA";
    return "-";
}

function parseItemDate(item) {
    const raw = item.tanggal || item.tanggalIzin || item.tanggalKeluar || item.hariTanggal || item.createdAt || item.updatedAt || "";
    if (!raw) return null;
    const str = String(raw).trim();
    // Format DD-MM-YYYY (bisa didahului nama hari, misal "Ahad, 29-11-2026")
    const dmy = str.match(/(\d{2})-(\d{2})-(\d{4})/);
    if (dmy) return new Date(`${dmy[3]}-${dmy[2]}-${dmy[1]}T00:00:00`);
    const ymd = str.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (ymd) return new Date(`${ymd[1]}-${ymd[2]}-${ymd[3]}T00:00:00`);
    const parsed = new Date(str);
    return isNaN(parsed.getTime()) ? null : parsed;
}

function toLocalYmd(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

function matchDateFilter(item, isSantriList = false) {
    if (state.filterTanggal === "ALL" || isSantriList) return true;
    const d = parseItemDate(item);
    if (!d) return false;
    const now = new Date();
    if (state.filterTanggal === "TODAY") return toLocalYmd(d) === toLocalYmd(now);
    if (state.filterTanggal === "WEEK") {
        const diffDays = (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
        return diffDays >= -1 && diffDays <= 7;
    }
    if (state.filterTanggal === "MONTH") {
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }
    if (state.filterTanggal === "PREV_MONTH") {
        const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        return d.getFullYear() === prev.getFullYear() && d.getMonth() === prev.getMonth();
    }
    if (state.filterTanggal === "CUSTOM_MONTH" && /^\d{4}-\d{2}$/.test(state.filterBulanBebas || "")) {
        const [yy, mm] = state.filterBulanBebas.split("-").map(Number);
        return d.getFullYear() === yy && (d.getMonth() + 1) === mm;
    }
    return true;
}

function filterListForTab(tabName) {
    const list = state[tabName] || [];
    const q = state.searchQuery.toLowerCase();
    const isSantri = tabName === "santri";

    const filtered = list.filter((item) => {
        if (state.filterAsrama !== "ALL" && item.asalAsrama !== state.filterAsrama) {
            return false;
        }
        if (!matchJenjangFilter(item)) {
            return false;
        }
        if (!matchKelasFilter(item)) {
            return false;
        }
        if (!matchDateFilter(item, isSantri)) {
            return false;
        }
        if (tabName === "absensi" && state.filterTelatSub !== "ALL") {
            if (state.filterTelatSub === "IZIN_PULANG" && item.sumberKode !== "IZIN_PULANG") return false;
            if (state.filterTelatSub === "LIBURAN" && item.sumberKode !== "LIBURAN") return false;
            if (state.filterTelatSub === "OVERDUE" && !item.isOverdue) return false;
        }
        if (state.filterKegiatan !== "ALL" && tabName === "izin_sakit") {
            const rawItemTxt = JSON.stringify(item).toLowerCase();
            if (!rawItemTxt.includes(state.filterKegiatan.toLowerCase())) return false;
        }
        if (!q) return true;
        const searchable = [
            item.nama,
            item.santriNama,
            item.namaSantri,
            item.kamar,
            item.sektor,
            item.kelas,
            item.walas,
            item.waliKelas,
            item.murobbi,
            item.pendamping,
            item.asalAsrama,
            item.sumberLabel,
            item.statusLabel,
            item.kegiatan,
            item.keterangan,
            item.alasan,
            item.kategori
        ].filter(Boolean).join(" ").toLowerCase();
        return searchable.includes(q);
    });

    if (isSantri) {
        filtered.sort((a, b) => {
            const asr = String(a.asalAsrama || "").localeCompare(String(b.asalAsrama || ""));
            if (asr !== 0) return asr;
            const sek = String(a.sektor || "").localeCompare(String(b.sektor || ""), "id", { numeric: true });
            if (sek !== 0) return sek;
            const kmr = String(a.kamar || "").localeCompare(String(b.kamar || ""), "id", { numeric: true });
            if (kmr !== 0) return kmr;
            return String(a.nama || "").localeCompare(String(b.nama || ""), "id");
        });
    } else {
        filtered.sort((a, b) => {
            const da = parseItemDate(a)?.getTime() || 0;
            const db = parseItemDate(b)?.getTime() || 0;
            return db - da;
        });
    }
    return filtered;
}

function getFilteredData() {
    return filterListForTab(state.activeTab);
}

function syncContextualFilters() {
    const tglEl = document.getElementById("filter-tanggal");
    const kegEl = document.getElementById("filter-kegiatan");
    if (tglEl) tglEl.classList.toggle("hidden", state.activeTab === "santri");
    if (kegEl) kegEl.classList.toggle("hidden", state.activeTab !== "absensi" && state.activeTab !== "izin_sakit");
}

function formatStatusPill(statusRaw) {
    const s = String(statusRaw || "Aktif").trim();
    const sl = s.toLowerCase();
    if (sl.includes("sakit")) return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">${s}</span>`;
    if (sl.includes("pulang")) return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">${s}</span>`;
    if (sl.includes("menunggu") || sl.includes("pending")) return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">${s}</span>`;
    if (sl.includes("tolak")) return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">${s}</span>`;
    return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">${s}</span>`;
}

function renderTable() {
    syncExportWaButtonVisibility();
    syncContextualFilters();
    const thead = document.getElementById("master-table-head");
    const tbody = document.getElementById("master-table-body");
    const mobileBox = document.getElementById("master-mobile-cards");
    const rows = getFilteredData();

    const countEl = document.getElementById("master-table-count");
    if (countEl) {
        const shown = Math.min(rows.length, 200);
        countEl.innerHTML = rows.length > 200
            ? `Menampilkan <strong class="text-white">${shown}</strong> dari <strong class="text-white">${rows.length}</strong> data <span class="text-amber-300 text-[11px]">(maks. 200 baris — gunakan filter/pencarian)</span>`
            : `Menampilkan <strong class="text-white">${rows.length}</strong> data`;
    }
    const periodBadge = document.getElementById("master-active-period-badge");
    if (periodBadge) {
        if (state.activeTab === "santri") {
            periodBadge.classList.add("hidden");
        } else {
            periodBadge.textContent = `Periode: ${getActivePeriodLabel()}`;
            periodBadge.classList.remove("hidden");
        }
    }
    const resetBtn = document.getElementById("btn-reset-master-filter");
    if (resetBtn) {
        const hasFilter = state.filterAsrama !== "ALL"
            || (Array.isArray(state.filterJenjang) && state.filterJenjang.length > 0)
            || (Array.isArray(state.filterKelas) && state.filterKelas.length > 0)
            || (state.activeTab !== "santri" && state.filterTanggal !== "MONTH")
            || state.filterTelatSub !== "ALL"
            || Boolean(state.searchQuery.trim());
        resetBtn.classList.toggle("hidden", !hasFilter);
    }

    const headers = {
        santri: ["#", "Asrama", "Nama Santri", "Kelas", "Kamar & Sektor", "Status"],
        absensi: ["#", "Asrama", "Nama Santri & Kamar", "Sumber & Alasan", "Batas → Aktual Kembali", "Status & Lama Telat"],
        izin_sakit: ["#", "Asrama", "Nama Santri", "Keluhan / Sakit", "Tanggal", "Status"],
        izin_pulang: ["#", "Asrama", "Nama Santri", "Alasan / Tujuan", "Tanggal", "Status"],
        pelanggaran: ["#", "Asrama", "Nama Santri", "Pelanggaran", "Tanggal", "Poin / Tindakan"]
    }[state.activeTab];

    thead.innerHTML = `<tr>${headers.map((h) => `<th class="px-3.5 py-3 font-bold">${h}</th>`).join("")}</tr>`;

    if (rows.length === 0) {
        const isTodayEmpty = state.activeTab !== "santri" && state.filterTanggal === "TODAY";
        const emptyInner = `<div class="flex flex-col items-center justify-center gap-2 text-slate-400 py-8 px-4 text-center">
            <i class="ph-duotone ph-tray text-3xl text-slate-500"></i>
            <p class="text-xs font-semibold text-slate-300">${isTodayEmpty ? "Belum ada data tercatat untuk Hari Ini." : "Tidak ada data yang cocok dengan filter saat ini."}</p>
            ${isTodayEmpty ? `<button type="button" class="btn-empty-show-month mt-1 px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-semibold transition-colors cursor-pointer">Lihat Bulan Ini</button>` : ""}
        </div>`;
        tbody.innerHTML = `<tr><td colspan="${headers.length}">${emptyInner}</td></tr>`;
        if (mobileBox) mobileBox.innerHTML = emptyInner;
        document.querySelectorAll(".btn-empty-show-month").forEach((b) => {
            b.addEventListener("click", () => {
                state.filterTanggal = "MONTH";
    state.filterBulanBebas = "";
    document.getElementById("filter-bulan-bebas")?.classList.add("hidden");
                const tglSel = document.getElementById("filter-tanggal");
                if (tglSel) tglSel.value = "MONTH";
                renderAll();
            });
        });
        return;
    }

    const sliced = rows.slice(0, 200);
    tbody.innerHTML = sliced.map((item, idx) => {
        const num = idx + 1;
        const isPutra = item.asalAsrama === "Asrama Putra";
        const badgeClass = isPutra
            ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
            : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
        const badge = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeClass}">${isPutra ? "SIAP" : "SIAN"}</span>`;
        const namaRaw = item.nama || item.santriNama || item.namaSantri || "-";
        const nama = formatNamaSantri(namaRaw);
        const jenjangBadge = getJenjangBadgeHtml(item);
        const safeNamaAttr = String(namaRaw).replace(/"/g, "&quot;");
        const kls = resolveKelas(item);
        const sekShort = formatShortSektorMaster(item.sektor, item.asalAsrama);

        if (state.activeTab === "santri") {
            return `<tr class="hover:bg-[#1c2b3c]/60 cursor-pointer" data-santri-nama="${safeNamaAttr}" data-asal="${item.asalAsrama}">
                <td class="px-3.5 py-3 text-slate-500 font-mono text-[11px]">${num}</td>
                <td class="px-3.5 py-3">${badge}</td>
                <td class="px-3.5 py-3 font-semibold text-white"><span class="underline decoration-sky-500/40 underline-offset-2">${nama}</span>${jenjangBadge}</td>
                <td class="px-3.5 py-3 text-slate-200 font-medium">${kls || '<span class="text-rose-400">-</span>'}</td>
                <td class="px-3.5 py-3 text-slate-300">${item.kamar || "-"} <span class="text-slate-500">•</span> <span class="text-[11px] text-slate-400">${sekShort || "-"}</span></td>
                <td class="px-3.5 py-3">${formatStatusPill(item.status || "Aktif")}</td>
            </tr>`;
        }
        if (state.activeTab === "absensi") {
            const sumberBadge = item.sumberKode === "IZIN_PULANG"
                ? `<span class="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-bold">${item.sumberLabel}</span>`
                : `<span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold">${item.sumberLabel}</span>`;
            const batasTxt = `${item.batasKembali || "-"}${item.batasJam ? ` (${item.batasJam} WIB)` : ""}`;
            const aktualTxt = item.aktualKembali
                ? `${item.aktualKembali}${item.aktualJam ? ` (${item.aktualJam} WIB)` : ""}`
                : `<span class="text-amber-300 font-semibold">Masih di Luar</span>`;
            const stBadgeCls = item.isActive
                ? (item.isOverdue ? "bg-rose-500/20 text-rose-300 border-rose-500/40" : "bg-amber-500/20 text-amber-300 border-amber-500/40")
                : (item.isOverdue ? "bg-rose-500/15 text-rose-200 border-rose-500/30" : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30");
            return `<tr class="hover:bg-[#1c2b3c]/60 cursor-pointer" data-santri-nama="${safeNamaAttr}" data-asal="${item.asalAsrama}">
                <td class="px-3.5 py-3 text-slate-500 font-mono text-[11px]">${num}</td>
                <td class="px-3.5 py-3">${badge}</td>
                <td class="px-3.5 py-3">
                    <p class="font-semibold text-white"><span class="underline decoration-sky-500/40 underline-offset-2">${nama}</span>${jenjangBadge}</p>
                    <p class="text-[11px] text-slate-400">${item.kamar || "-"} • ${sekShort}${kls ? ` • Kelas ${kls}` : ""}</p>
                </td>
                <td class="px-3.5 py-3">
                    <div>${sumberBadge}</div>
                    <p class="text-[11px] text-slate-300 mt-1">${item.alasan || "-"}</p>
                </td>
                <td class="px-3.5 py-3 text-[11px]">
                    <p><span class="text-slate-400">Batas:</span> <strong class="text-amber-200">${batasTxt}</strong></p>
                    <p class="mt-0.5"><span class="text-slate-400">Tiba:</span> ${aktualTxt}</p>
                </td>
                <td class="px-3.5 py-3">
                    <span class="inline-block px-2.5 py-1 rounded-lg border text-[11px] font-bold ${stBadgeCls}">${item.statusLabel || "-"}</span>
                </td>
            </tr>`;
        }
        if (state.activeTab === "izin_sakit" || state.activeTab === "izin_pulang") {
            return `<tr class="hover:bg-[#1c2b3c]/60 cursor-pointer" data-santri-nama="${safeNamaAttr}" data-asal="${item.asalAsrama}">
                <td class="px-3.5 py-3 text-slate-500 font-mono text-[11px]">${num}</td>
                <td class="px-3.5 py-3">${badge}</td>
                <td class="px-3.5 py-3 font-semibold text-white"><span class="underline decoration-sky-500/40 underline-offset-2">${nama}</span>${jenjangBadge}</td>
                <td class="px-3.5 py-3">${item.keluhan || item.alasan || item.keterangan || item.kategori || "-"}</td>
                <td class="px-3.5 py-3 whitespace-nowrap">${item.tanggal || item.tanggalKeluar || "-"}</td>
                <td class="px-3.5 py-3">${formatStatusPill(item.status || "-")}</td>
            </tr>`;
        }
        return `<tr class="hover:bg-[#1c2b3c]/60 cursor-pointer" data-santri-nama="${safeNamaAttr}" data-asal="${item.asalAsrama}">
            <td class="px-3.5 py-3 text-slate-500 font-mono text-[11px]">${num}</td>
            <td class="px-3.5 py-3">${badge}</td>
            <td class="px-3.5 py-3 font-semibold text-white"><span class="underline decoration-sky-500/40 underline-offset-2">${nama}</span>${jenjangBadge}</td>
            <td class="px-3.5 py-3">${item.jenis || item.keterangan || "-"}</td>
            <td class="px-3.5 py-3 whitespace-nowrap">${item.tanggal || "-"}</td>
            <td class="px-3.5 py-3">${item.poin || item.tindakan || "-"}</td>
        </tr>`;
    }).join("");

    // Render tampilan Kartu khusus Mobile (md:hidden)
    if (mobileBox) {
        mobileBox.innerHTML = sliced.map((item, idx) => {
            const isPutra = item.asalAsrama === "Asrama Putra";
            const badgeClass = isPutra
                ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
            const badge = `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold border ${badgeClass}">${isPutra ? "SIAP" : "SIAN"}</span>`;
            const namaRaw = item.nama || item.santriNama || item.namaSantri || "-";
            const nama = formatNamaSantri(namaRaw);
            const jenjangBadge = getJenjangBadgeHtml(item);
            const safeNamaAttr = String(namaRaw).replace(/"/g, "&quot;");
            const kls = resolveKelas(item);
            const sekShort = formatShortSektorMaster(item.sektor, item.asalAsrama);
            let subLine = `${item.kamar || "-"} • ${sekShort || "-"}${kls ? ` • Kelas ${kls}` : ""}`;
            let rightMeta = formatStatusPill(item.status || "Aktif");
            if (state.activeTab === "absensi") {
                subLine = `${item.sumberLabel || "Telat"} • Batas: ${item.batasKembali || "-"}`;
                rightMeta = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300">${item.statusLabel || "-"}</span>`;
            } else if (state.activeTab === "izin_sakit" || state.activeTab === "izin_pulang") {
                subLine = `${item.keluhan || item.alasan || item.keterangan || item.kategori || "-"} • ${item.tanggal || item.tanggalKeluar || "-"}`;
                rightMeta = formatStatusPill(item.status || "-");
            } else if (state.activeTab === "pelanggaran") {
                subLine = `${item.jenis || item.keterangan || "-"} • ${item.tanggal || "-"}`;
                rightMeta = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-300">${item.poin || item.tindakan || "-"}</span>`;
            }
            return `<div class="p-3.5 hover:bg-[#1c2b3c]/60 cursor-pointer flex items-start justify-between gap-2.5" data-santri-nama="${safeNamaAttr}" data-asal="${item.asalAsrama}">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="text-[10px] font-mono text-slate-500">#${idx + 1}</span>
                        ${badge}
                        <span class="font-bold text-white">${nama}</span>${jenjangBadge}
                    </div>
                    <p class="text-[11px] text-slate-400 mt-1 truncate">${subLine}</p>
                </div>
                <div class="shrink-0">${rightMeta}</div>
            </div>`;
        }).join("");
    }
}

// Event Listeners UI
document.getElementById("master-mobile-cards")?.addEventListener("click", (e) => {
    const card = e.target.closest("[data-santri-nama]");
    if (card) openSantriDetail(card.dataset.santriNama, card.dataset.asal);
});

document.getElementById("filter-asrama").addEventListener("change", (e) => {
    state.filterAsrama = e.target.value;
    populateKelasDropdown();
    updateSummaryCards();
    renderComparisonAndAttention();
    renderTable();
    renderWeeklyTrend();
});

function applyMultiFilterRefresh() {
    updateSummaryCards();
    renderComparisonAndAttention();
    renderTable();
    renderWeeklyTrend();
}

window.setQuickJenjangFilter = function(val) {
    state.filterJenjang = val ? [val] : [];
    populateKelasDropdown();
    applyMultiFilterRefresh();
};

document.getElementById("btn-filter-jenjang")?.addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("panel-filter-kelas")?.classList.add("hidden");
    document.getElementById("panel-filter-jenjang")?.classList.toggle("hidden");
});
document.getElementById("btn-filter-kelas")?.addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("panel-filter-jenjang")?.classList.add("hidden");
    document.getElementById("panel-filter-kelas")?.classList.toggle("hidden");
});
document.addEventListener("click", (e) => {
    if (!e.target.closest("#wrap-filter-jenjang")) document.getElementById("panel-filter-jenjang")?.classList.add("hidden");
    if (!e.target.closest("#wrap-filter-kelas")) document.getElementById("panel-filter-kelas")?.classList.add("hidden");
});

document.getElementById("panel-filter-jenjang")?.addEventListener("change", () => {
    state.filterJenjang = Array.from(document.querySelectorAll(".chk-filter-jenjang:checked")).map((c) => c.value);
    populateKelasDropdown();
    applyMultiFilterRefresh();
});
document.getElementById("btn-clear-jenjang")?.addEventListener("click", () => {
    state.filterJenjang = [];
    populateKelasDropdown();
    applyMultiFilterRefresh();
});
document.getElementById("list-filter-kelas")?.addEventListener("change", () => {
    state.filterKelas = Array.from(document.querySelectorAll(".chk-filter-kelas:checked")).map((c) => c.value);
    updateKelasButtonUI();
    applyMultiFilterRefresh();
});
document.getElementById("btn-clear-kelas")?.addEventListener("click", () => {
    state.filterKelas = [];
    populateKelasDropdown();
    applyMultiFilterRefresh();
});

async function ensureArchiveForCustomMonth(ym) {
    if (simaArchiveLoaded || !/^\d{4}-\d{2}$/.test(ym || "")) return;
    const [yy, mm] = ym.split("-").map(Number);
    const startOfSelected = new Date(yy, mm - 1, 1);
    const cutoff = new Date(Date.now() - SIMA_RECENT_DAYS * 86400 * 1000);
    if (startOfSelected < cutoff) {
        if (typeof showToast === "function") {
            const label = `${ID_MONTHS[mm - 1] || mm} ${yy}`;
            showToast(`Memuat arsip data untuk bulan ${label}...`, "info");
        }
        simaArchiveLoaded = true;
        await fetchAllMasterData();
    }
}

document.getElementById("filter-tanggal").addEventListener("change", async (e) => {
    state.filterTanggal = e.target.value;
    const customInput = document.getElementById("filter-bulan-bebas");
    if (state.filterTanggal === "PREV_MONTH" && !simaArchiveLoaded) {
        if (typeof showToast === "function") showToast("Memuat arsip data bulan lalu...", "info");
        simaArchiveLoaded = true;
        await fetchAllMasterData();
    }
    if (state.filterTanggal === "CUSTOM_MONTH") {
        if (!state.filterBulanBebas) {
            const now = new Date();
            state.filterBulanBebas = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        }
        if (customInput) {
            customInput.value = state.filterBulanBebas;
            customInput.classList.remove("hidden");
        }
        await ensureArchiveForCustomMonth(state.filterBulanBebas);
    } else if (customInput) {
        customInput.classList.add("hidden");
    }
    updateSummaryCards();
    renderComparisonAndAttention();
    renderTable();
    renderWeeklyTrend();
});

const customMonthEl = document.getElementById("filter-bulan-bebas");
if (customMonthEl) {
    customMonthEl.addEventListener("change", async (e) => {
        const val = String(e.target.value || "").trim();
        if (!/^\d{4}-\d{2}$/.test(val)) return;
        state.filterTanggal = "CUSTOM_MONTH";
        state.filterBulanBebas = val;
        await ensureArchiveForCustomMonth(val);
        updateSummaryCards();
        renderComparisonAndAttention();
        renderTable();
        renderWeeklyTrend();
    });
}

const kegiatanEl = document.getElementById("filter-kegiatan");
if (kegiatanEl) {
    kegiatanEl.value = state.filterKegiatan;
    kegiatanEl.addEventListener("change", (e) => {
        state.filterKegiatan = e.target.value;
        renderComparisonAndAttention();
        renderTable();
    });
}

document.getElementById("search-santri").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderComparisonAndAttention();
    renderTable();
    renderWeeklyTrend();
});

document.querySelectorAll(".telat-sub-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        state.filterTelatSub = btn.dataset.telatSub || "ALL";
        document.querySelectorAll(".telat-sub-btn").forEach((b) => {
            const active = b.dataset.telatSub === state.filterTelatSub;
            b.className = active
                ? "telat-sub-btn px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer"
                : `telat-sub-btn px-3 py-1 rounded-lg bg-[#051424] border border-[#273647] ${b.dataset.telatSub === "OVERDUE" ? "text-rose-300" : "text-slate-300"} hover:text-white font-semibold cursor-pointer`;
        });
        renderComparisonAndAttention();
        renderTable();
    });
});

document.querySelectorAll(".master-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".master-tab").forEach((b) => {
            b.classList.remove("border-2", "border-sky-500");
            b.classList.add("border", "border-[#273647]");
            const hint = b.querySelector(".master-tab-hint");
            if (hint) {
                hint.className = "master-tab-hint hidden group-hover:inline text-[10px] font-bold text-slate-400";
            }
        });
        btn.classList.remove("border", "border-[#273647]");
        btn.classList.add("border-2", "border-sky-500");
        const activeHint = btn.querySelector(".master-tab-hint");
        if (activeHint) {
            activeHint.className = "master-tab-hint text-[10px] font-bold text-sky-400";
        }
        state.activeTab = btn.dataset.tab;
        const waBtn = document.getElementById("btn-export-wa");
        syncExportWaButtonVisibility();
        const subTelatBar = document.getElementById("subfilter-telat-bar");
        if (subTelatBar) {
            subTelatBar.classList.toggle("hidden", state.activeTab !== "absensi");
        }
        if (kegiatanEl) {
            kegiatanEl.classList.toggle("hidden", state.activeTab === "absensi" || state.activeTab === "santri" || state.activeTab === "pelanggaran" || state.activeTab === "izin_pulang");
        }
        renderComparisonAndAttention();
        renderTable();
    });
});

if (kegiatanEl) {
    kegiatanEl.classList.add("hidden");
}

document.getElementById("btn-refresh-master").addEventListener("click", fetchAllMasterData);

function formatShortSektorMaster(sektor, asalAsrama) {
    const s = String(sektor || "").trim();
    if (!s) return "-";
    if (asalAsrama === "Asrama Putra" || s.toLowerCase().includes("putra")) {
        const m = s.match(/(\d+)/);
        return m ? `P${m[1]}` : s;
    }
    return s.replace(/Asrama Nusantara\s*/i, "NS ").replace(/Lt\.\s*/i, "").trim();
}

let simaWaModalBound = false;
function openSimaWaPreviewModal(title, messageText) {
    const modal = document.getElementById("sima-wa-preview-modal");
    const titleEl = document.getElementById("sima-wa-modal-title");
    const ta = document.getElementById("sima-wa-preview-text");
    const noteEl = document.getElementById("sima-wa-copy-note");
    if (!modal || !ta) {
        window.open(`https://wa.me/?text=${encodeURIComponent(messageText)}`, "_blank");
        return;
    }
    if (titleEl) titleEl.textContent = title || "Kirim Rekap (Teks WhatsApp)";
    ta.value = messageText || "";
    modal.classList.remove("hidden");

    const doCopy = async (silent = false) => {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(ta.value);
            } else {
                ta.select();
                document.execCommand("copy");
            }
            if (noteEl) {
                noteEl.textContent = "Teks sudah otomatis disalin ke clipboard. Anda bisa langsung menempelkannya di grup WhatsApp atau klik tombol kirim langsung.";
            }
            if (!silent) showMasterToast("Teks WhatsApp berhasil disalin ke clipboard!", "success");
        } catch (_) {
            if (noteEl) {
                noteEl.textContent = "Klik tombol Salin Teks untuk menyalin pesan ke clipboard, atau klik Buka WhatsApp.";
            }
        }
    };

    if (!simaWaModalBound) {
        simaWaModalBound = true;
        const closeModal = () => modal.classList.add("hidden");
        document.getElementById("btn-sima-wa-close")?.addEventListener("click", closeModal);
        document.getElementById("btn-sima-wa-close-x")?.addEventListener("click", closeModal);
        modal.addEventListener("click", (e) => {
            if (e.target === modal) closeModal();
        });
        document.getElementById("btn-sima-wa-copy")?.addEventListener("click", () => doCopy(false));
        document.getElementById("btn-sima-wa-open")?.addEventListener("click", () => {
            const text = ta.value || "";
            window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
        });
    }

    doCopy(true);
}

document.getElementById("btn-export-wa").addEventListener("click", () => {
    const rows = getFilteredData();
    if (!rows.length) {
        showMasterToast("Tidak ada data untuk dikirim ke WhatsApp.");
        return;
    }
    const customMap = waTplByTenant?.SIAN || {};
    const hariTanggal = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const periode = state.filterTanggal === "TODAY" ? `HARI INI — ${hariTanggal.toUpperCase()}` : getActivePeriodLabel().toUpperCase();
    const asrama = state.filterAsrama === "ALL" ? "Semua" : state.filterAsrama;
    const jenjang = formatJenjangFilterLabel();
    const kelas = formatKelasFilterLabel();

    if (state.activeTab === "absensi") {
        const lines = rows.slice(0, 40).map((item, i) => {
            const nama = item.nama || item.santriNama || "-";
            const kls = resolveKelas(item) || "-";
            const kamar = item.kamar || "-";
            const sektor = formatShortSektorMaster(item.sektor, item.asalAsrama);
            const batas = `${item.batasKembali || "-"}${item.batasJam ? ` (${item.batasJam})` : ""}`;
            return `${i + 1}. *${nama}* - ${kls} (${kamar} • ${sektor})\n   [${item.sumberLabel}] ${item.statusLabel} | Batas: ${batas} | Alasan: ${item.alasan || "-"}`;
        }).join("\n");
        const footer = rows.length > 40 ? `\n\n...dan ${rows.length - 40} data lainnya.` : "";
        const msg = window.WA_TEMPLATES
            ? window.WA_TEMPLATES.render("sima_telat", { periode, tanggal: hariTanggal, asrama, jenjang, kelas, total: rows.length, daftar: lines + footer }, customMap)
            : `*LAPORAN TELAT KEMBALI PONDOK (${periode})*\nTotal: ${rows.length} santri\n\n${lines}${footer}`;
        openSimaWaPreviewModal("Kirim Rekap Telat Kembali (Teks WhatsApp)", msg);
        return;
    }
    const kegiatanSet = new Set(rows.map((r) => r.kegiatan || r.sesiIzin || r.sesi).filter(Boolean));
    const kegiatanLabel = state.filterKegiatan !== "ALL"
        ? state.filterKegiatan
        : (kegiatanSet.size > 0 ? Array.from(kegiatanSet).join(", ") : "Semua Kegiatan");
    const lines = rows.slice(0, 40).map((item, i) => {
        const nama = item.nama || item.santriNama || item.namaSantri || "-";
        const kls = resolveKelas(item) || "-";
        const kamar = item.kamar || "-";
        const sektor = formatShortSektorMaster(item.sektor, item.asalAsrama);
        const keluhan = item.keluhan || item.alasan || item.keterangan || item.kategori || "-";
        return `${i + 1}. *${nama}* - ${kls} (${kamar} • ${sektor}) - ${keluhan}`;
    }).join("\n");
    const footer = rows.length > 40 ? `\n\n...dan ${rows.length - 40} data lainnya.` : "";
    const msg = window.WA_TEMPLATES
        ? window.WA_TEMPLATES.render("sima_izin", { periode, tanggal: hariTanggal, asrama, jenjang, kelas, kegiatan: kegiatanLabel, total: rows.length, daftar: lines + footer }, customMap)
        : `*LAPORAN IZIN SANTRI (${periode})*\nTotal: ${rows.length} santri\n\n${lines}${footer}`;
    const modalTitle = state.activeTab === "izin_sakit"
        ? "Kirim Rekap Izin Sakit (Teks WhatsApp)"
        : "Kirim Rekap Izin Pulang (Teks WhatsApp)";
    openSimaWaPreviewModal(modalTitle, msg);
});

document.getElementById("btn-export-excel").addEventListener("click", () => {
    if (typeof XLSX === "undefined") {
        showMasterToast("Library Excel belum selesai dimuat. Coba sesaat lagi.");
        return;
    }
    const wb = XLSX.utils.book_new();
    const filterFn = (arr) => arr.filter((x) => {
        if (state.filterAsrama !== "ALL" && x.asalAsrama !== state.filterAsrama) return false;
        if (!matchJenjangFilter(x)) return false;
        if (!matchKelasFilter(x)) return false;
        return true;
    });

    const santriRows = filterFn(state.santri).map((s, idx) => ({
        No: idx + 1,
        "Asal Asrama": s.asalAsrama || "-",
        NIS: s.nis || "-",
        "Nama Santri": s.nama || "-",
        Jenjang: resolveJenjang(s),
        Kelas: resolveKelas(s) || "-",
        Sektor: s.sektor || "-",
        Kamar: s.kamar || "-",
        Status: s.status || "H"
    }));

    const telatRows = filterFn(state.absensi).map((t, idx) => ({
        No: idx + 1,
        "Asal Asrama": t.asalAsrama,
        "Nama Santri": t.nama,
        Kelas: resolveKelas(t) || "-",
        Sektor: t.sektor,
        Kamar: t.kamar,
        Murobbi: t.murobbi || "-",
        Sumber: t.sumberLabel,
        Alasan: t.alasan,
        "Batas Kembali": `${t.batasKembali || "-"}${t.batasJam ? ` (${t.batasJam} WIB)` : ""}`,
        "Aktual Kembali": t.aktualKembali ? `${t.aktualKembali}${t.aktualJam ? ` (${t.aktualJam} WIB)` : ""}` : "Belum Kembali",
        Status: t.statusLabel
    }));

    const izinRows = filterFn(state.izin).map((i, idx) => ({
        No: idx + 1,
        "Asal Asrama": i.asalAsrama || "-",
        "Nama Santri": i.santriNama || i.nama || "-",
        Kelas: resolveKelas(i) || "-",
        Sektor: i.sektor || "-",
        Kamar: i.kamar || "-",
        Jenis: i.jenis || "-",
        "Alasan / Keluhan": i.keluhan || i.alasan || i.kategori || i.keterangan || "-",
        Tanggal: i.tanggal || i.tanggalKeluar || "-",
        "Batas Kembali": i.kembali ? `${i.kembali}${i.batasJamKembali ? ` (${i.batasJamKembali} WIB)` : ""}` : "-",
        Status: i.status || "-"
    }));

    const pelRows = filterFn(state.pelanggaran).map((p, idx) => ({
        No: idx + 1,
        "Asal Asrama": p.asalAsrama || "-",
        "Nama Santri": p.santriNama || p.nama || "-",
        Kelas: resolveKelas(p) || "-",
        Sektor: p.sektor || "-",
        Kamar: p.kamar || "-",
        "Pelanggaran / Jenis": p.pelanggaran || p.jenis || p.kategori || p.keterangan || "-",
        Tanggal: p.tanggal || "-",
        "Poin / Tindakan": p.poin || p.tindakan || p.istighfar || "-"
    }));

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(santriRows), "Santri");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(telatRows), "Telat Kembali");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(izinRows), "Izin");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pelRows), "Pelanggaran");

    const tgl = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `SIMA-Laporan-Gabungan-${tgl}.xlsx`);
});

// 1. Tren 7 Hari Terakhir (SIAN + SIAP)
function renderWeeklyTrend() {
    const el = document.getElementById("master-trend-chart");
    if (!el) return;

    const days = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const iso = toLocalYmd(d);
        const label = d.toLocaleDateString("id-ID", { weekday: "short", day: "numeric" });
        days.push({ iso, label, alpa: 0, sakit: 0, pelanggaran: 0 });
    }

    const matchDay = (item) => {
        const parsed = parseItemDate(item);
        const raw = parsed ? toLocalYmd(parsed) : String(item.tanggal || item.createdAt || "").slice(0, 10);
        return days.find((d) => d.iso === raw);
    };

    const matchFilterScope = (item) => {
        if (state.filterAsrama !== "ALL" && item.asalAsrama !== state.filterAsrama) return false;
        if (!matchJenjangFilter(item)) return false;
        if (!matchKelasFilter(item)) return false;
        return true;
    };

    (state.absensi || []).filter(matchFilterScope).forEach((x) => {
        const d = matchDay(x);
        if (d) d.alpa++;
    });
    (state.izin_sakit || []).filter(matchFilterScope).forEach((x) => {
        const d = matchDay(x);
        if (d) d.sakit++;
    });
    (state.pelanggaran || []).filter(matchFilterScope).forEach((x) => {
        const d = matchDay(x);
        if (d) d.pelanggaran++;
    });

    const maxVal = Math.max(1, ...days.map((d) => Math.max(d.alpa, d.sakit, d.pelanggaran)));
    el.innerHTML = days.map((d) => {
        const hAlpa = Math.round((d.alpa / maxVal) * 72);
        const hSakit = Math.round((d.sakit / maxVal) * 72);
        const hPel = Math.round((d.pelanggaran / maxVal) * 72);
        return `
            <div class="flex flex-col items-center justify-end gap-1 h-full">
                <div class="flex items-end gap-1 h-20">
                    <div title="Telat Kembali: ${d.alpa}" class="w-2.5 rounded-t bg-rose-400" style="height:${Math.max(4, hAlpa)}px"></div>
                    <div title="Sakit: ${d.sakit}" class="w-2.5 rounded-t bg-emerald-400" style="height:${Math.max(4, hSakit)}px"></div>
                    <div title="Pelanggaran: ${d.pelanggaran}" class="w-2.5 rounded-t bg-amber-400" style="height:${Math.max(4, hPel)}px"></div>
                </div>
                <span class="text-[10px] text-slate-400 text-center leading-tight">${d.label}</span>
            </div>
        `;
    }).join("");
}

// 2. Modal Riwayat Santri Lintas Asrama
function openSantriDetail(nama, asalAsrama) {
    const modal = document.getElementById("modal-santri-detail");
    const titleEl = document.getElementById("detail-santri-nama");
    const metaEl = document.getElementById("detail-santri-meta");
    const bodyEl = document.getElementById("detail-santri-body");
    if (!modal || !bodyEl) return;

    const matchSantri = (x) =>
        String(x.nama || x.santriNama || x.namaSantri || "").toLowerCase() === String(nama).toLowerCase() &&
        (!asalAsrama || x.asalAsrama === asalAsrama);

    const profil = (state.santri || []).find(matchSantri);
    const sakitList = (state.izin_sakit || []).filter(matchSantri);
    const pulangList = (state.izin_pulang || []).filter(matchSantri);
    const pelanggaranList = (state.pelanggaran || []).filter(matchSantri);
    const telatKembaliList = (state.absensi || []).filter(matchSantri);

    titleEl.textContent = nama;
    const norm = (v) => String(v || "").trim().toLowerCase();
    const formatWa = (raw) => {
        const digits = String(raw || "").replace(/\D/g, "");
        if (!digits) return "";
        return digits.startsWith("0") ? "62" + digits.slice(1) : digits;
    };

    const kelasObj = profil
        ? (state.kelasList || []).find((k) => k.asalAsrama === profil.asalAsrama && norm(k.nama_kelas || k.kelas) === norm(profil.kelas))
        : null;
    const walasObj = kelasObj?.walas_id
        ? (state.walas || []).find((w) => w.asalAsrama === profil.asalAsrama && w.id === kelasObj.walas_id)
        : (profil ? (state.walas || []).find((w) => w.asalAsrama === profil.asalAsrama && norm(w.kelas || w.namaKelas) === norm(profil.kelas)) : null);
    const murobbiObj = profil
        ? (state.pengurus || []).find((p) => p.asalAsrama === profil.asalAsrama && norm(p.kamar) === norm(profil.kamar))
        : null;

    const walasNama = walasObj?.nama || walasObj?.walas || profil?.waliKelas || profil?.walas || "-";
    const walasWa = formatWa(walasObj?.no_wa || walasObj?.noHp || walasObj?.wa || walasObj?.noWa || walasObj?.telepon || walasObj?.hp);
    const murobbiNama = murobbiObj?.nama || profil?.murobbi || profil?.pendamping || "-";
    const murobbiWa = formatWa(murobbiObj?.no_wa || murobbiObj?.noHp || murobbiObj?.wa || murobbiObj?.noWa || murobbiObj?.telepon || murobbiObj?.hp);

    metaEl.textContent = `${asalAsrama || "-"}${profil ? ` • Kelas ${profil.kelas || "-"} • Kamar ${profil.kamar || "-"}` : ""}`;

    const contactHtml = `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div class="bg-[#122131] border border-[#273647] rounded-xl p-2.5 flex items-center justify-between gap-2">
                <div><p class="text-[10px] text-slate-400">Wali Kelas</p><p class="font-bold text-white">${walasNama}</p></div>
                ${walasWa ? `<a href="https://wa.me/${walasWa}" target="_blank" class="px-2.5 py-1 rounded-lg bg-green-500/20 hover:bg-green-500/30 border border-green-500/40 text-green-300 text-[11px] font-bold shrink-0">Chat WA</a>` : ""}
            </div>
            <div class="bg-[#122131] border border-[#273647] rounded-xl p-2.5 flex items-center justify-between gap-2">
                <div><p class="text-[10px] text-slate-400">Murobbi Kamar</p><p class="font-bold text-white">${murobbiNama}</p></div>
                ${murobbiWa ? `<a href="https://wa.me/${murobbiWa}" target="_blank" class="px-2.5 py-1 rounded-lg bg-green-500/20 hover:bg-green-500/30 border border-green-500/40 text-green-300 text-[11px] font-bold shrink-0">Chat WA</a>` : ""}
            </div>
        </div>
    `;

    const renderSection = (label, color, items, formatFn) => `
        <div class="bg-[#122131] border border-[#273647] rounded-xl p-3 space-y-1.5">
            <p class="font-bold ${color}">${label} (${items.length})</p>
            ${items.length ? items.slice(0, 8).map(formatFn).join("") : `<p class="text-slate-400 text-[11px]">Tidak ada catatan.</p>`}
        </div>
    `;

    bodyEl.innerHTML =
        contactHtml +
        renderSection("Riwayat Telat Kembali Pondok", "text-rose-300", telatKembaliList, (x) =>
            `<div class="text-[11px] flex justify-between gap-2 border-t border-[#273647] pt-1"><span>[${x.sumberLabel}] ${x.statusLabel} — ${x.alasan || "-"}</span><span class="text-slate-400 shrink-0">${x.tanggal || "-"}</span></div>`
        ) +
        renderSection("Riwayat Sakit", "text-emerald-300", sakitList, (x) =>
            `<div class="text-[11px] flex justify-between gap-2 border-t border-[#273647] pt-1"><span>${x.keluhan || x.kategori || x.sakit || "-"}</span><span class="text-slate-400 shrink-0">${x.tanggal || "-"}</span></div>`
        ) +
        renderSection("Riwayat Izin Pulang", "text-sky-300", pulangList, (x) =>
            `<div class="text-[11px] flex justify-between gap-2 border-t border-[#273647] pt-1"><span>${x.alasan || x.kategori || x.tujuan || "-"} (${x.status || "pending"})</span><span class="text-slate-400 shrink-0">${x.tanggal || "-"}</span></div>`
        ) +
        renderSection("Catatan Pelanggaran", "text-amber-300", pelanggaranList, (x) =>
            `<div class="text-[11px] flex justify-between gap-2 border-t border-[#273647] pt-1"><span>${x.pelanggaran || x.jenis || x.kategori || "-"}</span><span class="text-slate-400 shrink-0">${x.tanggal || "-"}</span></div>`
        );

    modal.classList.remove("hidden");
}

document.getElementById("master-table-body")?.addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-santri-nama]");
    if (tr) openSantriDetail(tr.dataset.santriNama, tr.dataset.asal);
});
document.getElementById("master-attention-list")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-santri-nama]");
    if (btn) openSantriDetail(btn.dataset.santriNama, btn.dataset.asal);
});
document.getElementById("btn-close-santri-detail")?.addEventListener("click", () => {
    document.getElementById("modal-santri-detail")?.classList.add("hidden");
});

// 3. Broadcast Pengumuman Pimpinan (Terarah + Kontrol Tayang + Riwayat Tayang Ulang)
const modalBroadcast = document.getElementById("modal-broadcast");
let broadcastHistoryCache = [];

async function loadBroadcastState() {
    const activeBox = document.getElementById("broadcast-active-box");
    const histEl = document.getElementById("broadcast-history-list");
    if (activeBox) activeBox.innerHTML = `<p class="text-[11px] text-slate-400">Memuat pengumuman aktif...</p>`;
    try {
        const [snapSIAN, snapSIAP] = await Promise.all([
            getDoc(doc(dbSIAN, "settings", "info_global")).catch(() => null),
            dbSIAP ? getDoc(doc(dbSIAP, "settings", "info_global")).catch(() => null) : Promise.resolve(null)
        ]);
        const dataSIAN = snapSIAN?.exists?.() ? snapSIAN.data() : {};
        const dataSIAP = snapSIAP?.exists?.() ? snapSIAP.data() : {};
        const textSIAN = String(dataSIAN.pengumuman || "").trim();
        const textSIAP = String(dataSIAP.pengumuman || "").trim();
        broadcastHistoryCache = Array.isArray(dataSIAN.riwayat) ? dataSIAN.riwayat : [];

        const renderActiveRow = (kode, label, txt) => `
            <div class="flex items-start justify-between gap-2 bg-[#051424] border border-[#273647] rounded-lg px-2.5 py-2">
                <div class="min-w-0">
                    <p class="text-[10px] font-bold ${kode === "SIAN" ? "text-emerald-300" : "text-sky-300"}">${label}</p>
                    <p class="text-[11px] ${txt ? "text-slate-200" : "text-slate-500 italic"} mt-0.5 break-words">${txt ? escapeNotifHtml(txt) : "Tidak ada pengumuman aktif."}</p>
                </div>
                ${txt ? `<button type="button" data-clear-broadcast="${kode}" class="shrink-0 px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[10px] font-bold cursor-pointer">Tarik</button>` : ""}
            </div>
        `;
        if (activeBox) {
            activeBox.innerHTML = `
                <p class="text-[11px] font-extrabold text-slate-300">Sedang Tayang Saat Ini</p>
                ${renderActiveRow("SIAN", "SIAN — Asrama Nusantara", textSIAN)}
                ${dbSIAP ? renderActiveRow("SIAP", "SIAP — Asrama Putra", textSIAP) : ""}
            `;
        }
        if (histEl) {
            if (!broadcastHistoryCache.length) {
                histEl.innerHTML = `<p class="text-slate-400 text-[11px]">Belum ada riwayat pengumuman.</p>`;
            } else {
                const targetLabelMap = { BOTH: "SIAN & SIAP", SIAN: "SIAN", SIAP: "SIAP" };
                histEl.innerHTML = broadcastHistoryCache.map((h, idx) => {
                    let tglTxt = "";
                    try {
                        tglTxt = h.createdAt ? new Date(h.createdAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "";
                    } catch (_) {}
                    return `
                        <div class="bg-[#122131] border border-[#273647] rounded-xl p-2.5 flex items-start justify-between gap-2">
                            <div class="min-w-0">
                                <p class="text-[11px] text-slate-200 break-words">${escapeNotifHtml(h.text || "")}</p>
                                <p class="text-[10px] text-slate-400 mt-1">${targetLabelMap[h.target] || "SIAN & SIAP"}${tglTxt ? ` • ${tglTxt}` : ""}</p>
                            </div>
                            <button type="button" data-republish-idx="${idx}" class="shrink-0 px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-purple-200 text-[10px] font-bold cursor-pointer">
                                Tayangkan Ulang
                            </button>
                        </div>
                    `;
                }).join("");
            }
        }
    } catch (err) {
        if (activeBox) activeBox.innerHTML = `<p class="text-rose-300 text-[11px]">Gagal memuat status pengumuman: ${escapeNotifHtml(err.message)}</p>`;
    }
}

document.getElementById("btn-broadcast-info")?.addEventListener("click", () => {
    modalBroadcast?.classList.remove("hidden");
    loadBroadcastState();
});
["btn-close-broadcast", "btn-cancel-broadcast"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => modalBroadcast?.classList.add("hidden"));
});

document.getElementById("broadcast-active-box")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-clear-broadcast]");
    if (!btn) return;
    const kode = btn.dataset.clearBroadcast;
    if (!(await window.appConfirm(`Tarik / nonaktifkan pengumuman aktif di ${kode === "SIAP" ? "SIAP (Asrama Putra)" : "SIAN (Asrama Nusantara)"}?`))) return;
    const targetDb = kode === "SIAP" ? dbSIAP : dbSIAN;
    if (!targetDb) return;
    await setDoc(doc(targetDb, "settings", "info_global"), { pengumuman: "" }, { merge: true });
    await loadBroadcastState();
});

document.getElementById("broadcast-history-list")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-republish-idx]");
    if (!btn) return;
    const item = broadcastHistoryCache[Number(btn.dataset.republishIdx)];
    if (!item) return;
    const txtEl = document.getElementById("broadcast-text");
    const tgtEl = document.getElementById("broadcast-target");
    if (txtEl) {
        txtEl.value = item.text || "";
        txtEl.focus();
    }
    if (tgtEl && item.target) tgtEl.value = item.target;
});

document.getElementById("btn-submit-broadcast")?.addEventListener("click", async () => {
    const text = document.getElementById("broadcast-text")?.value?.trim();
    const target = document.getElementById("broadcast-target")?.value || "BOTH";
    const sendPush = document.getElementById("broadcast-send-push")?.checked;
    const btn = document.getElementById("btn-submit-broadcast");
    if (!text) {
        showMasterToast("Tulis isi pengumuman terlebih dahulu.");
        return;
    }
    btn.disabled = true;
    btn.textContent = "Mengirim...";
    try {
        const nextHistory = [
            { text, target, createdAt: new Date().toISOString(), by: authSIAN.currentUser?.email || "SIMA" },
            ...broadcastHistoryCache.filter((h) => !(h.text === text && h.target === target))
        ].slice(0, 10);

        const writes = [];
        if (target === "BOTH" || target === "SIAN") {
            writes.push(setDoc(doc(dbSIAN, "settings", "info_global"), { pengumuman: text, riwayat: nextHistory }, { merge: true }));
        } else {
            writes.push(setDoc(doc(dbSIAN, "settings", "info_global"), { riwayat: nextHistory }, { merge: true }));
        }
        if ((target === "BOTH" || target === "SIAP") && dbSIAP) {
            writes.push(setDoc(doc(dbSIAP, "settings", "info_global"), { pengumuman: text }, { merge: true }));
        }
        await Promise.all(writes);
        broadcastHistoryCache = nextHistory;

        if (sendPush) {
            const idToken = await authSIAN.currentUser?.getIdToken().catch(() => "");
            const pushHeaders = {
                "Content-Type": "application/json",
                ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
            };
            const payload = JSON.stringify({
                eventType: "info_asrama",
                title: "Pengumuman Pimpinan (SIMA)",
                body: text,
                dedupId: "broadcast_" + Date.now()
            });
            const pushCalls = [];
            if (target === "BOTH" || target === "SIAN") {
                pushCalls.push(fetch("https://sianusa.vercel.app/api/send-push", { method: "POST", headers: pushHeaders, body: payload }));
            }
            if (target === "BOTH" || target === "SIAP") {
                pushCalls.push(fetch("https://siaputra.vercel.app/api/send-push", { method: "POST", headers: pushHeaders, body: payload }));
            }
            await Promise.allSettled(pushCalls);
        }
        document.getElementById("broadcast-text").value = "";
        await loadBroadcastState();
        const targetNama = target === "SIAN" ? "SIAN (Asrama Nusantara)" : (target === "SIAP" ? "SIAP (Asrama Putra)" : "SIAN & SIAP");
        showMasterToast(`Broadcast berhasil dikirim ke ${targetNama}!`);
    } catch (err) {
        showMasterToast("Gagal mengirim broadcast: " + err.message);
    } finally {
        btn.disabled = false;
        btn.textContent = "Kirim Broadcast";
    }
});

// 4. Kalender Akademik & Libur Nasional (Admin SIMA -> SIAN & SIAP)
const modalKalender = document.getElementById("modal-kalender");
let kalViewDate = new Date();
kalViewDate.setDate(1);
let kalShowAll = false;

const KAL_CATEGORIES = {
    libur: { label: "Libur", dot: "bg-rose-500", badge: "bg-rose-500/20 text-rose-300 border-rose-500/40" },
    pondok: { label: "Pondok", dot: "bg-amber-400", badge: "bg-amber-500/20 text-amber-300 border-amber-500/40" },
    sekolah: { label: "Sekolah", dot: "bg-sky-400", badge: "bg-sky-500/20 text-sky-300 border-sky-500/40" },
    madin: { label: "Madin", dot: "bg-purple-400", badge: "bg-purple-500/20 text-purple-300 border-purple-500/40" },
    kebersihan: { label: "Kebersihan", dot: "bg-emerald-400", badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" },
    kegiatan: { label: "Kegiatan", dot: "bg-teal-400", badge: "bg-teal-500/20 text-teal-300 border-teal-500/40" }
};
let kalFilterKategori = "ALL";
let kalSelectedDate = "";

function resolveKalKategori(k) {
    if (k?.kategori && KAL_CATEGORIES[k.kategori]) return k.kategori;
    if (k?.jenis === "libur") return "libur";
    if (k?.createdByDivisi === "kebersihan") return "kebersihan";
    if (k?.createdByDivisi === "kegiatan") return "kegiatan";
    return "pondok";
}

function renderKalenderGrid() {
    const gridEl = document.getElementById("kalender-grid");
    const labelEl = document.getElementById("kal-month-label");
    if (!gridEl || !labelEl) return;

    const year = kalViewDate.getFullYear();
    const month = kalViewDate.getMonth();
    labelEl.textContent = kalViewDate.toLocaleDateString("id-ID", { month: "long", year: "numeric" });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayIso = toLocalYmd(new Date());
    const items = (state.kalender || []).filter((k) => kalFilterKategori === "ALL" || resolveKalKategori(k) === kalFilterKategori);

    let html = "";
    for (let i = 0; i < firstDay; i++) {
        html += `<div class="p-1.5"></div>`;
    }
    for (let day = 1; day <= daysInMonth; day++) {
        const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const dayEvents = items.filter((k) => k.tanggalMulai <= iso && k.tanggalSelesai >= iso);
        const hasLibur = dayEvents.some((k) => resolveKalKategori(k) === "libur");
        const cats = [...new Set(dayEvents.map(resolveKalKategori))];
        const dotsHtml = cats.map((c) => `<span class="w-1.5 h-1.5 rounded-full ${KAL_CATEGORIES[c].dot}"></span>`).join("");

        let cls = hasLibur
            ? "bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 border border-rose-500/50 font-bold"
            : "bg-[#051424] hover:bg-[#1c2b3c] text-slate-200 border border-[#273647]";
        if (iso === todayIso) cls += " ring-2 ring-teal-400";
        if (iso === kalSelectedDate) cls += " ring-2 ring-sky-400";

        const titleTxt = dayEvents.length ? dayEvents.map((e) => e.judul).join(" | ") : "Klik/drag untuk pilih tanggal";
        html += `<button type="button" data-kal-date="${iso}" title="${String(titleTxt).replace(/"/g, "&quot;")}" class="p-1 rounded-lg text-[11px] cursor-pointer transition flex flex-col items-center justify-between min-h-[34px] ${cls}">
            <span>${day}</span>
            <span class="flex items-center justify-center gap-0.5 h-2">${dotsHtml}</span>
        </button>`;
    }
    gridEl.innerHTML = html;
}

document.getElementById("btn-kal-prev")?.addEventListener("click", () => {
    kalViewDate.setMonth(kalViewDate.getMonth() - 1);
    renderKalenderList();
});
document.getElementById("btn-kal-next")?.addEventListener("click", () => {
    kalViewDate.setMonth(kalViewDate.getMonth() + 1);
    renderKalenderList();
});
document.getElementById("btn-kal-filter-month")?.addEventListener("click", (e) => {
    kalShowAll = !kalShowAll;
    e.currentTarget.textContent = kalShowAll ? "Filter Bulan Ini" : "Tampilkan Semua";
    renderKalenderList();
});
const kalGridEl = document.getElementById("kalender-grid");
let kalDragStart = null;
let kalDragEnd = null;
let isKalDragging = false;

function highlightKalDragRange() {
    if (!kalGridEl || !kalDragStart || !kalDragEnd) return;
    const [minD, maxD] = kalDragStart <= kalDragEnd ? [kalDragStart, kalDragEnd] : [kalDragEnd, kalDragStart];
    kalGridEl.querySelectorAll("[data-kal-date]").forEach((btn) => {
        const d = btn.dataset.kalDate;
        const inRange = d >= minD && d <= maxD;
        btn.classList.toggle("bg-teal-500/40", inRange);
        btn.classList.toggle("ring-2", inRange);
        btn.classList.toggle("ring-teal-300", inRange);
    });
}

kalGridEl?.addEventListener("pointerdown", (e) => {
    const btn = e.target.closest("[data-kal-date]");
    if (!btn) return;
    isKalDragging = true;
    kalDragStart = btn.dataset.kalDate;
    kalDragEnd = kalDragStart;
    highlightKalDragRange();
});

window.addEventListener("pointermove", (e) => {
    if (!isKalDragging) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const btn = el?.closest?.("[data-kal-date]");
    if (btn && btn.dataset.kalDate !== kalDragEnd) {
        kalDragEnd = btn.dataset.kalDate;
        highlightKalDragRange();
    }
});

window.addEventListener("pointerup", () => {
    if (!isKalDragging) return;
    isKalDragging = false;
    if (kalDragStart && kalDragEnd) {
        const [minD, maxD] = kalDragStart <= kalDragEnd ? [kalDragStart, kalDragEnd] : [kalDragEnd, kalDragStart];
        const mulaiEl = document.getElementById("kal-mulai");
        const selesaiEl = document.getElementById("kal-selesai");
        if (mulaiEl) mulaiEl.value = minD;
        if (selesaiEl) selesaiEl.value = maxD;
        kalSelectedDate = minD;
        renderKalenderList();
    }
});

function getActiveHolidayToday() {
    const today = new Date().toISOString().slice(0, 10);
    return (state.kalender || []).find((k) => k.jenis === "libur" && k.tanggalMulai <= today && k.tanggalSelesai >= today);
}

function formatIndoDate(iso) {
    if (!iso) return "-";
    const d = new Date(iso + "T00:00:00");
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
}

function renderKalFilterPills() {
    const pillsEl = document.getElementById("kal-filter-pills");
    if (!pillsEl) return;
    const opts = [["ALL", "Semua"], ...Object.entries(KAL_CATEGORIES).map(([k, v]) => [k, v.label])];
    pillsEl.innerHTML = opts.map(([key, label]) => {
        const active = kalFilterKategori === key;
        return `<button type="button" data-kal-cat="${key}" class="px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer ${active ? "bg-teal-500/25 border-teal-400 text-teal-200" : "bg-[#122131] border-[#273647] text-slate-300 hover:text-white"}">${label}</button>`;
    }).join("");
}

document.getElementById("kal-filter-pills")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-kal-cat]");
    if (!btn) return;
    kalFilterKategori = btn.dataset.kalCat;
    renderKalenderList();
});

function renderKalenderList() {
    if (!kalSelectedDate) kalSelectedDate = toLocalYmd(new Date());
    if (typeof renderKalSelectedDetail === "function") renderKalSelectedDetail();
    renderKalFilterPills();
    renderKalenderGrid();
    const listEl = document.getElementById("kalender-list");
    if (!listEl) return;
    let items = (state.kalender || []).filter((k) => kalFilterKategori === "ALL" || resolveKalKategori(k) === kalFilterKategori);
    if (!kalShowAll) {
        const ym = `${kalViewDate.getFullYear()}-${String(kalViewDate.getMonth() + 1).padStart(2, "0")}`;
        items = items.filter((k) => String(k.tanggalMulai || "").slice(0, 7) <= ym && String(k.tanggalSelesai || k.tanggalMulai || "").slice(0, 7) >= ym);
    }
    if (!items.length) {
        listEl.innerHTML = `<p class="text-slate-400 text-center py-4 col-span-full">${kalShowAll ? "Belum ada jadwal kalender." : "Tidak ada jadwal di bulan ini."}</p>`;
        return;
    }
    listEl.innerHTML = items.map((k) => {
        const kat = resolveKalKategori(k);
        const cfg = KAL_CATEGORIES[kat] || KAL_CATEGORIES.pondok;
        const isMatch = Boolean(kalSelectedDate && k.tanggalMulai <= kalSelectedDate && (k.tanggalSelesai || k.tanggalMulai) >= kalSelectedDate);
        const cardCls = isMatch
            ? "bg-sky-500/15 border-sky-400 ring-1 ring-sky-400/40 shadow-lg shadow-sky-500/10"
            : "bg-[#122131] border-[#273647]";
        const isTodaySel = kalSelectedDate === toLocalYmd(new Date());
        const matchBadge = isMatch ? `<span class="px-1.5 py-0.5 rounded bg-sky-500/25 text-sky-200 border border-sky-400/40 text-[9px] font-extrabold">${isTodaySel ? "Hari Ini" : "Tanggal Dipilih"}</span>` : "";
        const badge = `<span class="px-2 py-0.5 rounded border text-[10px] font-bold ${cfg.badge}">${cfg.label.toUpperCase()}</span>`;
        const jenjangBadge = getKalJenjangBadge(k.jenjang);
        const targetBadge = k.targetAsrama && k.targetAsrama !== "Semua" ? `<span class="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[9px] font-bold">${k.targetAsrama}</span>` : "";
        return `
            <div class="${cardCls} border rounded-xl p-2.5 flex items-center justify-between gap-2 transition-all">
                <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">${badge}${matchBadge}${jenjangBadge}${targetBadge}<span class="font-bold text-white truncate">${k.judul || "-"}</span></div>
                    <p class="text-[11px] ${isMatch ? "text-sky-200" : "text-slate-400"} mt-0.5">${(!k.tanggalSelesai || k.tanggalMulai === k.tanggalSelesai) ? formatIndoDate(k.tanggalMulai) : `${formatIndoDate(k.tanggalMulai)} s/d ${formatIndoDate(k.tanggalSelesai)}`}</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" data-kal-edit="${k.id}" class="px-2 py-1 rounded bg-amber-500/20 text-amber-300 text-[11px] font-bold cursor-pointer">Edit</button>
                    <button type="button" data-kal-del="${k.id}" class="px-2 py-1 rounded bg-rose-500/20 text-rose-300 text-[11px] font-bold cursor-pointer">Hapus</button>
                </div>
            </div>
        `;
    }).join("");
}

function resetKalenderForm() {
    document.getElementById("kal-edit-id").value = "";
    document.getElementById("kal-judul").value = "";
    document.getElementById("kal-mulai").value = "";
    document.getElementById("kal-selesai").value = "";
    document.getElementById("kal-jenis").value = "libur";
}

function showSimaView(viewName) {
    const dashView = document.getElementById("sima-view-dashboard");
    const kalView = document.getElementById("sima-view-kalender");
    const tkView = document.getElementById("sima-view-telat-kembali");
    const notifView = document.getElementById("sima-view-notifikasi");
    const sektorView = document.getElementById("sima-view-sektor");
    const presensiLantaiView = document.getElementById("sima-view-presensi-lantai");
    const waTplView = document.getElementById("sima-view-wa-tpl");
    const bkView = document.getElementById("sima-view-bk");
    const sarprasView = document.getElementById("sima-view-sarpras");
    const izinMurobbiView = document.getElementById("sima-view-izin-murobbi");
    const accessView = document.getElementById("sima-view-access");
    const auditView = document.getElementById("sima-view-audit");
    dashView?.classList.add("hidden");
    kalView?.classList.add("hidden");
    tkView?.classList.add("hidden");
    notifView?.classList.add("hidden");
    sektorView?.classList.add("hidden");
    presensiLantaiView?.classList.add("hidden");
    waTplView?.classList.add("hidden");
    bkView?.classList.add("hidden");
    sarprasView?.classList.add("hidden");
    izinMurobbiView?.classList.add("hidden");
    accessView?.classList.add("hidden");
    auditView?.classList.add("hidden");

    const titleMap = {
        dashboard: "Dashboard Gabungan",
        kalender: "Kalender Akademik",
        telat_kembali: "Izin Telat Kembali",
        sektor: "Pantau Sektor & Divisi",
        presensi_lantai: "Presensi per Lantai",
        bk: "BK Asrama",
        sarpras: "Laporan Sarpras",
        izin_murobbi: "Izin Murobbi",
        notifikasi: "Pengaturan Notifikasi",
        wa_tpl: "Format Pesan WA",
        access: "Kelola Akses SIMA",
        audit: "Log Aktivitas (Audit Trail)"
    };
    const subtitleMap = {
        dashboard: "Pantau santri, perizinan, dan kedisiplinan SIAN & SIAP secara real-time",
        kalender: "Atur jadwal libur nasional, libur pondok, dan agenda akademik",
        telat_kembali: "Catat dan pantau santri yang terlambat kembali ke asrama",
        sektor: "Audit kepatuhan presensi, kebersihan, dan laporan 5 divisi per sektor",
        presensi_lantai: "Pantauan kehadiran santri & kepatuhan setor presensi SIAN & SIAP (Khusus Pengasuh, Pimpinan & Super Admin)",
        bk: "Pantau statistik dan catatan konseling BK SMP & SMA secara terpusat",
        sarpras: "Pantau rekap aduan kerusakan sarana & prasarana SIAN dan SIAP",
        izin_murobbi: "Pantau rekap Murobbi yang sedang izin pulang / acara di SIAN & SIAP",
        notifikasi: "Atur siapa saja yang menerima notifikasi push untuk setiap kejadian",
        wa_tpl: "Sesuaikan format pesan WhatsApp untuk rekap izin & kedisiplinan",
        access: "Atur akun, peran & instansi, akses BK, reset password, dan buat akun Email/Password",
        audit: "Catatan aksi penting (Kelola Akses, Format WA, ACC Telat Kembali, dll.) — lazy-load 100 terbaru"
    };
    const currentView = viewName || "dashboard";
    const titleEl = document.getElementById("master-page-title");
    if (titleEl) titleEl.textContent = titleMap[currentView] || "Dashboard Gabungan";
    const subtitleEl = document.getElementById("master-page-subtitle");
    if (subtitleEl) subtitleEl.textContent = subtitleMap[currentView] || subtitleMap.dashboard;
    const backBtn = document.getElementById("btn-sima-back-dashboard");
    if (backBtn) backBtn.classList.toggle("hidden", currentView === "dashboard");

    const navMap = [
        { key: "dashboard", id: "btn-sima-dashboard" },
        { key: "sektor", id: "btn-sima-sektor" },
        { key: "presensi_lantai", id: "btn-sima-presensi-lantai" },
        { key: "telat_kembali", id: "btn-sima-telat-kembali" },
        { key: "bk", id: "btn-sima-bk" },
        { key: "sarpras", id: "btn-sima-sarpras" },
        { key: "izin_murobbi", id: "btn-sima-izin-murobbi" },
        { key: "kalender", id: "btn-kalender-akademik" },
        { key: "notifikasi", id: "btn-sima-notifikasi" },
        { key: "wa_tpl", id: "btn-sima-wa-tpl" },
        { key: "access", id: "btn-sima-access" },
        { key: "audit", id: "btn-sima-audit" }
    ];
    navMap.forEach((n) => {
        const el = document.getElementById(n.id);
        if (!el) return;
        const active = currentView === n.key;
        el.className = active
            ? "w-full px-3 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer"
            : "w-full px-3 py-2.5 rounded-xl hover:bg-[#122131] text-slate-300 hover:text-white text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer";
        const dot = el.querySelector(".sima-nav-dot");
        if (dot) dot.classList.toggle("hidden", !active);
    });

    const revealView = (el) => {
        if (!el) return;
        el.classList.remove("hidden", "sima-fade-in");
        void el.offsetWidth;
        el.classList.add("sima-fade-in");
    };

    if (currentView === "kalender") {
        revealView(kalView);
        renderKalenderList();
    } else if (currentView === "telat_kembali") {
        revealView(tkView);
        const tkTglEl = document.getElementById("tk-tanggal");
        if (tkTglEl && !tkTglEl.value) {
            const hol = getActiveHolidayToday();
            const baseDate = hol?.tanggalSelesai ? new Date(hol.tanggalSelesai + "T00:00:00") : new Date();
            baseDate.setDate(baseDate.getDate() + 1);
            tkTglEl.value = baseDate.toISOString().slice(0, 10);
        }
        loadTkMurobbiToggleState();
        renderTkMurobbiQueue();
        renderTkSantriList();
        populateTkSektorOptions();
        renderTkRekapList();
    } else if (currentView === "sektor") {
        revealView(sektorView);
        renderSektorAudit();
    } else if (currentView === "presensi_lantai") {
        revealView(presensiLantaiView);
        renderPresensiPerLantai();
    } else if (currentView === "audit") {
        revealView(auditView);
        loadAuditTrail(false);
    } else if (currentView === "bk") {
        revealView(bkView);
        loadSimaBkData(false);
    } else if (currentView === "sarpras") {
        revealView(sarprasView);
        renderSimaSarprasView();
    } else if (currentView === "izin_murobbi") {
        revealView(izinMurobbiView);
        loadSimaIzinMurobbiData(false);
    } else if (currentView === "notifikasi") {
        revealView(notifView);
        openNotifSettingsView();
    } else if (currentView === "wa_tpl") {
        revealView(waTplView);
        loadWaTplTenant(activeWaTplTenant, false);
    } else if (currentView === "access") {
        revealView(accessView);
        renderSimaAccessPage();
    } else {
        revealView(dashView);
    }
    document.getElementById("sima-sidebar")?.classList.add("-translate-x-full");
    document.getElementById("sima-sidebar-backdrop")?.classList.add("hidden");
}

document.getElementById("btn-sima-dashboard")?.addEventListener("click", () => showSimaView("dashboard"));
document.getElementById("btn-sima-back-dashboard")?.addEventListener("click", () => showSimaView("dashboard"));
document.getElementById("btn-header-exec-summary")?.addEventListener("click", () => document.getElementById("btn-exec-summary")?.click());
document.getElementById("btn-kalender-akademik")?.addEventListener("click", () => showSimaView("kalender"));
document.getElementById("btn-sima-telat-kembali")?.addEventListener("click", () => showSimaView("telat_kembali"));
document.getElementById("btn-sima-sektor")?.addEventListener("click", () => showSimaView("sektor"));
document.getElementById("btn-sima-presensi-lantai")?.addEventListener("click", () => showSimaView("presensi_lantai"));
document.getElementById("btn-sima-audit")?.addEventListener("click", () => showSimaView("audit"));
document.getElementById("btn-sima-bk")?.addEventListener("click", () => showSimaView("bk"));
document.getElementById("btn-sima-sarpras")?.addEventListener("click", () => showSimaView("sarpras"));
document.getElementById("btn-sima-izin-murobbi")?.addEventListener("click", () => showSimaView("izin_murobbi"));
document.getElementById("btn-sima-notifikasi")?.addEventListener("click", () => showSimaView("notifikasi"));
document.getElementById("btn-sima-wa-tpl")?.addEventListener("click", () => showSimaView("wa_tpl"));
document.getElementById("btn-sima-access")?.addEventListener("click", () => showSimaView("access"));
document.getElementById("btn-reset-kalender")?.addEventListener("click", resetKalenderForm);

function syncDashboardAfterTelatChange() {
    refreshTelatKembaliState();
    updateSummaryCards();
    renderComparisonAndAttention();
    renderTable();
    renderWeeklyTrend();
}

document.getElementById("btn-save-kalender")?.addEventListener("click", async () => {
    const editId = document.getElementById("kal-edit-id").value;
    const judul = document.getElementById("kal-judul").value.trim();
    const tanggalMulai = document.getElementById("kal-mulai").value;
    const tanggalSelesai = document.getElementById("kal-selesai").value || tanggalMulai;
    const kategori = document.getElementById("kal-jenis").value || "pondok";
    const jenis = kategori === "libur" ? "libur" : "kegiatan";
    const jamBatasKembali = document.getElementById("kal-jam-kembali")?.value || "22:00";
    const jenjang = document.getElementById("kal-jenjang")?.value || "Semua";
    const targetAsrama = document.getElementById("kal-target")?.value || "Semua";
    if (!judul || !tanggalMulai) {
        showMasterToast("Judul dan tanggal mulai wajib diisi.");
        return;
    }
    const docId = editId || ("kal_" + Date.now());
    const payload = { judul, tanggalMulai, tanggalSelesai, jenis, kategori, jenjang, targetAsrama, jamBatasKembali, updatedAt: new Date().toISOString() };
    if (targetAsrama === "Semua" || targetAsrama === "SIAN") {
        await setDoc(doc(dbSIAN, "kalender_akademik", docId), payload, { merge: true });
    }
    if ((targetAsrama === "Semua" || targetAsrama === "SIAP") && dbSIAP) {
        await setDoc(doc(dbSIAP, "kalender_akademik", docId), payload, { merge: true });
    }

    state.kalender = (state.kalender || []).filter((x) => x.id !== docId);
    state.kalender.push({ id: docId, ...payload });
    state.kalender.sort((a, b) => String(a.tanggalMulai).localeCompare(String(b.tanggalMulai)));
    syncKalenderCacheToAllDbs();
    resetKalenderForm();
    renderKalenderList();
    syncDashboardAfterTelatChange();
});

async function syncKalenderCacheToAllDbs(showFeedback = false) {
    try {
        // Selalu baca ulang penuh seluruh dokumen kalender_akademik tanpa filter kategori/jenjang
        const snap = await getDocs(collection(dbSIAN, "kalender_akademik"));
        const allItems = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(a.tanggalMulai || "").localeCompare(String(b.tanggalMulai || "")));
        state.kalender = [...allItems, ...(state.roanEvents || [])]
            .sort((a, b) => String(a.tanggalMulai || "").localeCompare(String(b.tanggalMulai || "")));
        const cachePayload = { items: allItems, updatedAt: new Date().toISOString() };
        const tasks = [setDoc(doc(dbSIAN, "settings", "kaldik_cache"), cachePayload)];
        if (dbSIAP) tasks.push(setDoc(doc(dbSIAP, "settings", "kaldik_cache"), cachePayload));
        await Promise.allSettled(tasks);
        if (typeof renderKalenderList === "function") renderKalenderList();
        if (typeof syncDashboardAfterTelatChange === "function") syncDashboardAfterTelatChange();
        if (showFeedback) {
            showMasterToast(`Cache kalender berhasil disinkronkan (${allItems.length} agenda) ke SIAN & SIAP!`);
        }
        return allItems.length;
    } catch (e) {
        console.warn("syncKalenderCacheToAllDbs skipped:", e);
        if (showFeedback) showMasterToast("Gagal sinkron cache kalender: " + (e.message || e));
        return 0;
    }
}

document.getElementById("btn-kal-sync-cache")?.addEventListener("click", async () => {
    const btn = document.getElementById("btn-kal-sync-cache");
    if (btn) { btn.disabled = true; btn.textContent = "Menyinkronkan..."; }
    await syncKalenderCacheToAllDbs(true);
    if (btn) { btn.disabled = false; btn.textContent = "Sync Ulang Cache"; }
});

document.getElementById("kalender-list")?.addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-kal-edit]");
    const delBtn = e.target.closest("[data-kal-del]");
    if (editBtn) {
        const item = (state.kalender || []).find((x) => x.id === editBtn.dataset.kalEdit);
        if (!item) return;
        document.getElementById("kal-edit-id").value = item.id;
        document.getElementById("kal-judul").value = item.judul || "";
        document.getElementById("kal-mulai").value = item.tanggalMulai || "";
        document.getElementById("kal-selesai").value = item.tanggalSelesai || "";
        document.getElementById("kal-jenis").value = item.jenis || "libur";
    } else if (delBtn) {
        const id = delBtn.dataset.kalDel;
        if (!(await window.appConfirm("Hapus jadwal ini dari SIAN & SIAP?"))) return;
        await deleteDoc(doc(dbSIAN, "kalender_akademik", id));
        if (dbSIAP) await deleteDoc(doc(dbSIAP, "kalender_akademik", id));
        state.kalender = (state.kalender || []).filter((x) => x.id !== id);
        syncKalenderCacheToAllDbs();
        renderKalenderList();
        syncDashboardAfterTelatChange();
    }
});

// Template, Import (.xlsx / .json) & Export Kaldik
let pendingKalImportRows = [];

function normalizeExcelDate(val) {
    if (typeof val === "number" && val > 20000) {
        const d = new Date(Math.round((val - 25569) * 86400 * 1000));
        return d.toISOString().slice(0, 10);
    }
    const s = String(val || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return "";
}

document.getElementById("btn-kal-template")?.addEventListener("click", () => {
    if (typeof XLSX === "undefined") { showMasterToast("Library Excel belum siap."); return; }
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet([
        { "Tanggal Mulai": "2027-01-04", "Tanggal Selesai": "2027-01-04", "Judul": "Hari Pertama Masuk Semester Genap", "Kategori": "pondok", "Jenjang": "Semua", "Target Asrama": "Semua" },
        { "Tanggal Mulai": "2027-03-10", "Tanggal Selesai": "2027-03-15", "Judul": "PTS Genap SMA", "Kategori": "sekolah", "Jenjang": "SMA", "Target Asrama": "Semua" }
    ]);
    const ws2 = XLSX.utils.json_to_sheet([
        { "Kolom": "Kategori", "Nilai Valid": "libur, pondok, sekolah, madin, kebersihan, kegiatan" },
        { "Kolom": "Jenjang", "Nilai Valid": "Semua, SMP, SMA, IIS" },
        { "Kolom": "Target Asrama", "Nilai Valid": "Semua, SIAN, SIAP" },
        { "Kolom": "Format Tanggal", "Nilai Valid": "YYYY-MM-DD (contoh: 2027-01-04)" }
    ]);
    XLSX.utils.book_append_sheet(wb, ws1, "Template Kaldik");
    XLSX.utils.book_append_sheet(wb, ws2, "Panduan");
    XLSX.writeFile(wb, "Template_Kalender_Akademik.xlsx");
});

document.getElementById("btn-kal-export")?.addEventListener("click", () => {
    if (typeof XLSX === "undefined") { showMasterToast("Library Excel belum siap."); return; }
    const rows = (state.kalender || []).map((k) => ({
        "Tanggal Mulai": k.tanggalMulai || "",
        "Tanggal Selesai": k.tanggalSelesai || k.tanggalMulai || "",
        "Judul": k.judul || "",
        "Kategori": resolveKalKategori(k),
        "Jenjang": k.jenjang || "Semua",
        "Target Asrama": k.targetAsrama || "Semua"
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Kalender Akademik");
    XLSX.writeFile(wb, `Kalender_Akademik_${new Date().toISOString().slice(0, 10)}.xlsx`);
});

document.getElementById("btn-kal-import")?.addEventListener("click", () => {
    document.getElementById("kal-import-file")?.click();
});

document.getElementById("kal-import-file")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
        let rawRows = [];
        if (file.name.toLowerCase().endsWith(".json")) {
            rawRows = JSON.parse(await file.text());
        } else {
            const buf = await file.arrayBuffer();
            const wb = XLSX.read(buf, { type: "array" });
            wb.SheetNames.forEach((sheetName) => {
                if (String(sheetName || "").trim().toLowerCase() === "panduan") return;
                const sheetRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: "" });
                if (Array.isArray(sheetRows) && sheetRows.length) rawRows.push(...sheetRows);
            });
        }
        const mapImportKategori = (raw) => {
            const k = String(raw || "").trim().toLowerCase();
            if (KAL_CATEGORIES[k]) return k;
            if (k.includes("madin") || k.includes("diniyah")) return "madin";
            if (k.includes("sekolah") || k.includes("smp") || k.includes("sma") || k.includes("iis")) return "sekolah";
            if (k.includes("libur") || k.includes("pulang")) return "libur";
            if (k.includes("kebersihan") || k.includes("roan")) return "kebersihan";
            if (k.includes("kegiatan")) return "kegiatan";
            return "pondok";
        };
        pendingKalImportRows = (Array.isArray(rawRows) ? rawRows : []).map((r) => {
            const tanggalMulai = normalizeExcelDate(r["Tanggal Mulai"] || r.tanggalMulai || r.start);
            const tanggalSelesai = normalizeExcelDate(r["Tanggal Selesai"] || r.tanggalSelesai || r.end) || tanggalMulai;
            const judul = String(r["Judul"] || r.judul || r.title || "").trim();
            const kategori = mapImportKategori(r["Kategori"] || r.kategori || "pondok");
            const jenjang = String(r["Jenjang"] || r.jenjang || "Semua").trim() || "Semua";
            const targetAsrama = String(r["Target Asrama"] || r.targetAsrama || "Semua").trim() || "Semua";
            return { judul, tanggalMulai, tanggalSelesai, kategori, jenis: kategori === "libur" ? "libur" : "kegiatan", jenjang, targetAsrama };
        }).filter((r) => r.judul && r.tanggalMulai);

        if (!pendingKalImportRows.length) {
            showMasterToast("Tidak ada baris valid yang terbaca. Pastikan kolom 'Tanggal Mulai' dan 'Judul' terisi.");
            return;
        }
        const existingAll = state.kalender || [];
        let dupCount = 0;
        pendingKalImportRows = pendingKalImportRows.map((r, idx) => {
            const matchExisting = existingAll.find((ex) => areKalEventsSimilar(r, ex));
            const matchPrev = pendingKalImportRows.slice(0, idx).find((pr) => areKalEventsSimilar(r, pr));
            const dupReason = matchExisting
                ? `Mirip dgn tersimpan: "${matchExisting.judul}"`
                : (matchPrev ? `Dobel di file: "${matchPrev.judul}"` : "");
            if (dupReason) dupCount++;
            return { ...r, _dupReason: dupReason };
        });
        const sumEl = document.getElementById("kal-import-summary");
        if (sumEl) {
            sumEl.innerHTML = dupCount > 0
                ? `Ditemukan <strong>${pendingKalImportRows.length}</strong> agenda (<span class="text-amber-300 font-bold">${dupCount} terdeteksi dobel/mirip</span>). <label class="inline-flex items-center gap-1.5 ml-2 cursor-pointer text-amber-200"><input id="chk-kal-skip-dup" type="checkbox" checked class="rounded accent-amber-400"> Lewati yang dobel/mirip</label>`
                : `Ditemukan <strong>${pendingKalImportRows.length}</strong> agenda siap di-import (tidak ada yang dobel/mirip):`;
        }
        document.getElementById("kal-import-table").innerHTML = `<table class="w-full text-left"><thead class="bg-[#122131] text-slate-300"><tr><th class="p-2">Tanggal</th><th class="p-2">Judul</th><th class="p-2">Kategori</th><th class="p-2">Jenjang</th><th class="p-2">Status</th></tr></thead><tbody class="divide-y divide-[#273647]">${pendingKalImportRows.slice(0, 60).map((r) => `<tr class="${r._dupReason ? "bg-amber-500/10" : ""}"><td class="p-2 text-slate-300">${r.tanggalMulai}</td><td class="p-2 text-white font-semibold">${escapeNotifHtml(r.judul)}</td><td class="p-2 text-teal-300">${r.kategori}</td><td class="p-2">${getKalJenjangBadge(r.jenjang) || `<span class="text-slate-400">Semua</span>`}</td><td class="p-2">${r._dupReason ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold" title="${escapeNotifHtml(r._dupReason)}">Mirip / Dobel</span>` : `<span class="text-emerald-300 text-[10px] font-bold">Baru</span>`}</td></tr>`).join("")}</tbody></table>`;
        document.getElementById("modal-kal-import-preview")?.classList.remove("hidden");
    } catch (err) {
        showMasterToast("Gagal membaca file: " + err.message);
    } finally {
        e.target.value = "";
    }
});

["btn-close-kal-import", "btn-cancel-kal-import"].forEach((id) => {
    document.getElementById(id)?.addEventListener("click", () => document.getElementById("modal-kal-import-preview")?.classList.add("hidden"));
});

document.getElementById("btn-confirm-kal-import")?.addEventListener("click", async () => {
    if (!pendingKalImportRows.length) return;
    const btn = document.getElementById("btn-confirm-kal-import");
    btn.disabled = true;
    btn.textContent = "Mengimport...";
    try {
        const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 28);
        const skipDup = Boolean(document.getElementById("chk-kal-skip-dup")?.checked);
        const rowsToImport = skipDup ? pendingKalImportRows.filter((r) => !r._dupReason) : pendingKalImportRows;
        if (!rowsToImport.length) {
            document.getElementById("modal-kal-import-preview")?.classList.add("hidden");
            showMasterToast("Semua baris dilewati karena sudah ada/mirip.", "info");
            return;
        }
        const commitToDb = async (targetDb, filterFn) => {
            if (!targetDb) return;
            const rows = rowsToImport.filter(filterFn);
            for (let i = 0; i < rows.length; i += 400) {
                const batch = writeBatch(targetDb);
                rows.slice(i, i + 400).forEach((r) => {
                    const docId = `imp_${r.tanggalMulai}_${slug(r.kategori)}_${slug(r.jenjang)}_${slug(r.judul)}`;
                    const { _dupReason, ...cleanRow } = r;
                    const payload = { ...cleanRow, updatedAt: new Date().toISOString() };
                    batch.set(doc(targetDb, "kalender_akademik", docId), payload, { merge: true });
                    state.kalender = (state.kalender || []).filter((x) => x.id !== docId);
                    state.kalender.push({ id: docId, ...payload });
                });
                await batch.commit();
            }
        };
        await commitToDb(dbSIAN, (r) => r.targetAsrama === "Semua" || r.targetAsrama === "SIAN");
        await commitToDb(dbSIAP, (r) => r.targetAsrama === "Semua" || r.targetAsrama === "SIAP");
        state.kalender.sort((a, b) => String(a.tanggalMulai).localeCompare(String(b.tanggalMulai)));
        document.getElementById("modal-kal-import-preview")?.classList.add("hidden");
        renderKalenderList();
        showMasterToast(`Berhasil mengimport ${rowsToImport.length} agenda kalender!${skipDup && rowsToImport.length < pendingKalImportRows.length ? ` (${pendingKalImportRows.length - rowsToImport.length} agenda dobel/mirip dilewati)` : ""}`);
    } catch (err) {
        showMasterToast("Gagal import: " + err.message);
    } finally {
        btn.disabled = false;
        btn.textContent = "Import ke SIAN & SIAP";
    }
});

document.getElementById("btn-kal-set-pulang")?.addEventListener("click", async () => {
    if (!(await window.appConfirm("Ubah status seluruh santri (SIAN & SIAP) menjadi 'Pulang' untuk masa liburan? (Santri yang sudah punya Izin Telat Kembali tidak akan tertimpa)"))) return;
    const btn = document.getElementById("btn-kal-set-pulang");
    btn.disabled = true;
    btn.textContent = "Memproses...";
    try {
        const updateInDb = async (targetDb, asal) => {
            if (!targetDb) return 0;
            const targets = (state.santri || []).filter((s) => s.asalAsrama === asal && s.status !== "Izin Telat Kembali" && !s.izinTelatKembali);
            for (let i = 0; i < targets.length; i += 400) {
                const batch = writeBatch(targetDb);
                targets.slice(i, i + 400).forEach((s) => {
                    batch.set(doc(targetDb, "santri", s.id), { status: "P" }, { merge: true });
                    s.status = "P";
                });
                await batch.commit();
            }
            return targets.length;
        };
        const [c1, c2] = await Promise.all([
            updateInDb(dbSIAN, "Asrama Nusantara"),
            updateInDb(dbSIAP, "Asrama Putra")
        ]);
        syncDashboardAfterTelatChange();
        showMasterToast(`Berhasil mengubah ${c1 + c2} santri menjadi status 'Pulang'!`);
    } catch (err) {
        showMasterToast("Gagal mengubah status massal: " + err.message);
    } finally {
        btn.disabled = false;
        btn.textContent = "Set Semua Santri: Pulang";
    }
});

document.getElementById("btn-fetch-harilibur")?.addEventListener("click", async () => {
    const btn = document.getElementById("btn-fetch-harilibur");
    btn.disabled = true;
    btn.textContent = "Menarik data...";
    try {
        const year = Number(document.getElementById("kal-fetch-year")?.value) || kalViewDate.getFullYear();
        const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/ID`);
        const list = await res.json();
        const nasional = Array.isArray(list) ? list : [];
        if (!nasional.length) throw new Error("Daftar libur nasional kosong.");
        const batchSIAN = writeBatch(dbSIAN);
        const batchSIAP = dbSIAP ? writeBatch(dbSIAP) : null;
        for (const h of nasional) {
            const tgl = String(h.date || h.holiday_date).slice(0, 10);
            const docId = "nasional_" + tgl;
            const payload = { judul: h.localName || h.name || h.holiday_name, tanggalMulai: tgl, tanggalSelesai: tgl, jenis: "libur", updatedAt: new Date().toISOString() };
            batchSIAN.set(doc(dbSIAN, "kalender_akademik", docId), payload, { merge: true });
            if (batchSIAP) batchSIAP.set(doc(dbSIAP, "kalender_akademik", docId), payload, { merge: true });
            state.kalender = (state.kalender || []).filter((x) => x.id !== docId);
            state.kalender.push({ id: docId, ...payload });
        }
        await Promise.all([
            batchSIAN.commit(),
            batchSIAP ? batchSIAP.commit() : Promise.resolve()
        ]);
        state.kalender.sort((a, b) => String(a.tanggalMulai).localeCompare(String(b.tanggalMulai)));
        renderKalenderList();
        syncDashboardAfterTelatChange();
        showMasterToast(`Berhasil menarik ${nasional.length} hari libur nasional tahun ${year}!`);
    } catch (err) {
        showMasterToast("Gagal menarik libur nasional: " + err.message);
    } finally {
        btn.disabled = false;
        btn.textContent = "Tarik Libur Nasional";
    }
});

// 5. Izin Telat Kembali (Multi-Santri + Notif Murobbi + Rekapan WA)
const tkSelectedIds = new Set();

function renderTkSantriList() {
    const listEl = document.getElementById("tk-santri-list");
    if (!listEl) return;
    const q = (document.getElementById("tk-search-santri")?.value || "").toLowerCase();
    const filtered = (state.santri || []).filter((s) => {
        if (!q) return true;
        return `${s.nama || ""} ${s.kamar || ""} ${s.asalAsrama || ""}`.toLowerCase().includes(q);
    }).slice(0, 60);

    if (!filtered.length) {
        listEl.innerHTML = `<p class="text-slate-400 text-center py-3">Santri tidak ditemukan.</p>`;
        return;
    }
    listEl.innerHTML = filtered.map((s) => {
        const key = `${s.asalAsrama}::${s.id}`;
        const checked = tkSelectedIds.has(key) ? "checked" : "";
        return `<label class="flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-[#1c2b3c] cursor-pointer">
            <span class="flex items-center gap-2 min-w-0">
                <input type="checkbox" data-tk-key="${key}" ${checked} class="accent-rose-500 rounded">
                <span class="text-white font-semibold truncate">${s.nama || "-"}</span>
            </span>
            <span class="text-[10px] text-slate-400 shrink-0">${s.kamar || "-"} • ${s.sektor || "-"} • ${s.asalAsrama === "Asrama Putra" ? "SIAP" : "SIAN"}</span>
        </label>`;
    }).join("");
}

document.getElementById("tk-search-santri")?.addEventListener("input", renderTkSantriList);
document.getElementById("tk-santri-list")?.addEventListener("change", (e) => {
    const cb = e.target.closest("[data-tk-key]");
    if (!cb) return;
    if (cb.checked) tkSelectedIds.add(cb.dataset.tkKey);
    else tkSelectedIds.delete(cb.dataset.tkKey);
});

document.getElementById("tk-alasan-select")?.addEventListener("change", (e) => {
    const customEl = document.getElementById("tk-alasan-custom");
    if (!customEl) return;
    customEl.classList.toggle("hidden", e.target.value !== "LAINNYA");
});

function populateTkSektorOptions() {
    const filterAsrama = document.getElementById("tk-rekap-filter")?.value || "ALL";
    const sektorEl = document.getElementById("tk-rekap-sektor");
    if (!sektorEl) return;
    const prev = sektorEl.value;
    const sektors = [...new Set((state.santri || [])
        .filter((s) => filterAsrama === "ALL" || s.asalAsrama === filterAsrama)
        .map((s) => s.sektor).filter(Boolean))].sort();
    sektorEl.innerHTML = `<option value="ALL">Semua Sektor</option>` + sektors.map((sec) => `<option value="${sec}">${sec}</option>`).join("");
    if (sektors.includes(prev)) sektorEl.value = prev;
}

let tkActiveSummaryMode = "izin";

function renderTkRekapList() {
    const listEl = document.getElementById("tk-rekap-list");
    const sumEl = document.getElementById("tk-summary-bar");
    if (!listEl) return;
    const filterAsrama = document.getElementById("tk-rekap-filter")?.value || "ALL";
    const filterSektor = document.getElementById("tk-rekap-sektor")?.value || "ALL";

    const scopedSantri = (state.santri || []).filter((s) => {
        if (filterAsrama !== "ALL" && s.asalAsrama !== filterAsrama) return false;
        if (filterSektor !== "ALL" && s.sektor !== filterSektor) return false;
        return true;
    });

    const isKembali = (s) => s.status === "H" || s.status === "Hadir";
    const isIzin = (s) => Boolean(s.izinTelatKembali || s.status === "Izin Telat Kembali");

    if (sumEl) {
        const jmlKembali = scopedSantri.filter(isKembali).length;
        const jmlIzin = scopedSantri.filter(isIzin).length;
        const jmlBelum = scopedSantri.length - jmlKembali - jmlIzin;
        sumEl.innerHTML = `
            <button type="button" data-tk-mode="belum" class="bg-[#122131] border border-amber-500/30 rounded-xl p-2 cursor-pointer ${tkActiveSummaryMode === "belum" ? "ring-2 ring-amber-400" : ""}"><p class="text-[10px] text-amber-300">Belum Kembali</p><p class="text-base font-extrabold text-white">${jmlBelum}</p></button>
            <button type="button" data-tk-mode="izin" class="bg-[#122131] border border-rose-500/30 rounded-xl p-2 cursor-pointer ${tkActiveSummaryMode === "izin" ? "ring-2 ring-rose-400" : ""}"><p class="text-[10px] text-rose-300">Izin Telat</p><p class="text-base font-extrabold text-white">${jmlIzin}</p></button>
            <button type="button" data-tk-mode="kembali" class="bg-[#122131] border border-emerald-500/30 rounded-xl p-2 cursor-pointer ${tkActiveSummaryMode === "kembali" ? "ring-2 ring-emerald-400" : ""}"><p class="text-[10px] text-emerald-300">Sudah Kembali</p><p class="text-base font-extrabold text-white">${jmlKembali}</p></button>
        `;
    }

    const items = scopedSantri.filter((s) => {
        if (tkActiveSummaryMode === "belum") return !isKembali(s) && !isIzin(s);
        if (tkActiveSummaryMode === "kembali") return isKembali(s);
        return isIzin(s);
    });

    if (!items.length) {
        const emptyMsg = tkActiveSummaryMode === "belum"
            ? "Semua santri pada filter ini sudah kembali atau memiliki izin telat."
            : (tkActiveSummaryMode === "kembali"
                ? "Belum ada santri yang ditandai sudah kembali."
                : "Belum ada santri dengan izin telat kembali.");
        listEl.innerHTML = `<p class="text-slate-400 text-center py-6">${emptyMsg}</p>`;
        return;
    }

    const norm = (v) => String(v || "").trim().toLowerCase();
    const formatWa = (raw) => {
        const d = String(raw || "").replace(/\D/g, "");
        return !d ? "" : (d.startsWith("0") ? "62" + d.slice(1) : d);
    };

    listEl.innerHTML = items.map((s) => {
        const info = s.izinTelatKembali || {};
        const murobbiObj = (state.pengurus || []).find((p) => p.asalAsrama === s.asalAsrama && norm(p.kamar) === norm(s.kamar));
        const waNum = formatWa(murobbiObj?.no_wa || murobbiObj?.noHp || murobbiObj?.wa);

        if (tkActiveSummaryMode === "belum") {
            const tplMapBelum = waTplByTenant?.[s.asalAsrama === "SIAP" ? "SIAP" : "SIAN"] || waTplByTenant?.SIAN || {};
            const rawBelum = window.WA_TEMPLATES
                ? window.WA_TEMPLATES.render("sima_wa_murobbi_belum", { murobbi: murobbiObj?.nama || "Murobbi", nama: s.nama || "-", kamar: s.kamar || "-" }, tplMapBelum)
                : `Assalamu'alaikum ${murobbiObj?.nama || "Murobbi"}, mohon info kepulangan santri *${s.nama}* (Kamar ${s.kamar || "-"}) yang saat ini masih tercatat belum kembali ke pondok.`;
            const waText = encodeURIComponent(rawBelum);
            const waBtn = waNum
                ? `<a href="https://wa.me/${waNum}?text=${waText}" target="_blank" class="px-2.5 py-1 rounded-lg bg-green-500/20 hover:bg-green-500/30 border border-green-500/40 text-green-300 text-[10px] font-bold shrink-0">WA Murobbi</a>`
                : `<span class="text-[10px] text-slate-500 shrink-0">No WA -</span>`;
            return `<div class="bg-[#122131] border border-amber-500/25 rounded-xl p-3 flex items-center justify-between gap-2">
                <div class="min-w-0">
                    <p class="font-bold text-white truncate">${s.nama || "-"} <span class="text-[10px] text-slate-400 font-normal">(${s.kamar || "-"} • ${s.sektor || "-"} • ${s.asalAsrama})</span></p>
                    <p class="text-[11px] text-amber-300 mt-0.5">Status: Belum Kembali (${s.status || "P"})</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">${waBtn}</div>
            </div>`;
        }

        if (tkActiveSummaryMode === "kembali") {
            return `<div class="bg-[#122131] border border-emerald-500/25 rounded-xl p-3 flex items-center justify-between gap-2">
                <div class="min-w-0">
                    <p class="font-bold text-white truncate">${s.nama || "-"} <span class="text-[10px] text-slate-400 font-normal">(${s.kamar || "-"} • ${s.sektor || "-"} • ${s.asalAsrama})</span></p>
                    <p class="text-[11px] text-emerald-300 mt-0.5">Status: Sudah Kembali di Pondok (Hadir)</p>
                </div>
                <span class="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold shrink-0">Hadir</span>
            </div>`;
        }

        const tplMapIzin = waTplByTenant?.[s.asalAsrama === "SIAP" ? "SIAP" : "SIAN"] || waTplByTenant?.SIAN || {};
        const rawIzin = window.WA_TEMPLATES
            ? window.WA_TEMPLATES.render("sima_wa_murobbi_izin", { murobbi: murobbiObj?.nama || "Murobbi", nama: s.nama || "-", kamar: s.kamar || "-", tanggalKembali: formatIndoDate(info.tanggalKembali), alasan: info.alasan || "-" }, tplMapIzin)
            : `Assalamu'alaikum ${murobbiObj?.nama || "Murobbi"}, menginfokan santri *${s.nama}* (Kamar ${s.kamar || "-"}) telah mendapat izin Kepala Asrama untuk kembali terlambat s/d *${formatIndoDate(info.tanggalKembali)}*. Alasan: ${info.alasan || "-"}.`;
        const waText = encodeURIComponent(rawIzin);
        const waBtn = waNum
            ? `<a href="https://wa.me/${waNum}?text=${waText}" target="_blank" class="px-2.5 py-1 rounded-lg bg-green-500/20 hover:bg-green-500/30 border border-green-500/40 text-green-300 text-[10px] font-bold shrink-0">WA Murobbi</a>`
            : `<span class="text-[10px] text-slate-500 shrink-0">No WA -</span>`;

        return `<div class="bg-[#122131] border border-[#273647] rounded-xl p-3 flex items-center justify-between gap-2">
            <div class="min-w-0">
                <p class="font-bold text-white truncate">${s.nama || "-"} <span class="text-[10px] text-slate-400 font-normal">(${s.kamar || "-"} • ${s.sektor || "-"} • ${s.asalAsrama})</span></p>
                <p class="text-[11px] text-rose-300 mt-0.5">Kembali: ${formatIndoDate(info.tanggalKembali)} • ${info.alasan || "-"}</p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
                ${waBtn}
                <button type="button" data-tk-edit="${s.asalAsrama}::${s.id}" class="px-2 py-1 rounded-lg bg-amber-500/20 text-amber-300 text-[10px] font-bold cursor-pointer">Edit</button>
                <button type="button" data-tk-del="${s.asalAsrama}::${s.id}" class="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-[10px] font-bold cursor-pointer">Hapus</button>
            </div>
        </div>`;
    }).join("");
}

document.getElementById("tk-rekap-list")?.addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-tk-edit]");
    const delBtn = e.target.closest("[data-tk-del]");
    if (editBtn) {
        const [asal, id] = editBtn.dataset.tkEdit.split("::");
        const s = (state.santri || []).find((x) => x.asalAsrama === asal && x.id === id);
        if (!s) return;
        tkSelectedIds.clear();
        tkSelectedIds.add(`${asal}::${id}`);
        renderTkSantriList();
        const info = s.izinTelatKembali || {};
        if (document.getElementById("tk-tanggal")) document.getElementById("tk-tanggal").value = info.tanggalKembali || "";
        const sel = document.getElementById("tk-alasan-select");
        const custom = document.getElementById("tk-alasan-custom");
        if (sel && custom) {
            const hasOpt = Array.from(sel.options).some((o) => o.value === info.alasan);
            if (hasOpt) {
                sel.value = info.alasan;
                custom.classList.add("hidden");
            } else {
                sel.value = "LAINNYA";
                custom.value = info.alasan || "";
                custom.classList.remove("hidden");
            }
        }
    } else if (delBtn) {
        const [asal, id] = delBtn.dataset.tkDel.split("::");
        if (!(await window.appConfirm("Hapus/batalkan izin telat kembali santri ini?"))) return;
        const targetDb = asal === "Asrama Putra" ? dbSIAP : dbSIAN;
        if (!targetDb) return;
        const newStatus = getActiveHolidayToday() ? "P" : "H";
        await setDoc(doc(targetDb, "santri", id), { status: newStatus, izinTelatKembali: null }, { merge: true });
        const s = (state.santri || []).find((x) => x.asalAsrama === asal && x.id === id);
        if (s) {
            s.status = newStatus;
            s.izinTelatKembali = null;
        }
        renderTkRekapList();
        syncDashboardAfterTelatChange();
    }
});

document.getElementById("tk-summary-bar")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tk-mode]");
    if (!btn) return;
    tkActiveSummaryMode = btn.dataset.tkMode;
    renderTkRekapList();
});

document.getElementById("tk-rekap-filter")?.addEventListener("change", () => {
    populateTkSektorOptions();
    renderTkRekapList();
});
document.getElementById("tk-rekap-sektor")?.addEventListener("change", renderTkRekapList);

document.getElementById("btn-tk-wa-rekap")?.addEventListener("click", () => {
    const filterAsrama = document.getElementById("tk-rekap-filter")?.value || "ALL";
    const items = (state.santri || []).filter((s) => {
        if (!s.izinTelatKembali && s.status !== "Izin Telat Kembali") return false;
        if (filterAsrama !== "ALL" && s.asalAsrama !== filterAsrama) return false;
        return true;
    });
    if (!items.length) {
        showMasterToast("Tidak ada data rekapan untuk dikirim.");
        return;
    }
    const asramaLabel = filterAsrama === "ALL" ? "SIAN & SIAP" : filterAsrama;
    const lines = items.map((s, idx) => {
        const info = s.izinTelatKembali || {};
        return `${idx + 1}. *${s.nama}* (${s.kamar || "-"} • ${s.sektor || "-"})\n   Kembali: ${formatIndoDate(info.tanggalKembali)}\n   Alasan: ${info.alasan || "-"}`;
    }).join("\n");
    const tplMapRekap = waTplByTenant?.[filterAsrama === "SIAP" ? "SIAP" : "SIAN"] || waTplByTenant?.SIAN || {};
    const msgRekap = window.WA_TEMPLATES
        ? window.WA_TEMPLATES.render("sima_rekap_tk", { asrama: asramaLabel, daftar: lines }, tplMapRekap)
        : `*REKAPAN IZIN TELAT KEMBALI (${asramaLabel})*\n\n${lines}`;
    openSimaWaPreviewModal("Kirim Rekapan Izin Telat Kembali (Teks WhatsApp)", msgRekap);
});

document.getElementById("btn-tk-submit")?.addEventListener("click", async () => {
    if (!tkSelectedIds.size) {
        showMasterToast("Pilih minimal 1 santri terlebih dahulu.");
        return;
    }
    const tanggalKembali = document.getElementById("tk-tanggal")?.value;
    const selAlasan = document.getElementById("tk-alasan-select")?.value;
    const alasan = selAlasan === "LAINNYA" ? (document.getElementById("tk-alasan-custom")?.value?.trim() || "Alasan lainnya") : selAlasan;
    if (!tanggalKembali) {
        showMasterToast("Tanggal janji kembali wajib diisi.");
        return;
    }
    const btn = document.getElementById("btn-tk-submit");
    btn.disabled = true;
    btn.textContent = "Menyimpan & Mengirim Notif...";
    try {
        const infoObj = { tanggalKembali, alasan, approvedAt: new Date().toISOString() };
        for (const key of tkSelectedIds) {
            const [asal, id] = key.split("::");
            const targetDb = asal === "Asrama Putra" ? dbSIAP : dbSIAN;
            if (!targetDb) continue;
            await setDoc(doc(targetDb, "santri", id), { status: "Izin Telat Kembali", izinTelatKembali: infoObj }, { merge: true });
            const santriObj = (state.santri || []).find((s) => s.asalAsrama === asal && s.id === id);
            if (santriObj) {
                santriObj.status = "Izin Telat Kembali";
                santriObj.izinTelatKembali = infoObj;
                const pushUrl = asal === "Asrama Putra" ? "https://siaputra.vercel.app/api/send-push" : "https://sianusa.vercel.app/api/send-push";
                const tkIdToken = await authSIAN.currentUser?.getIdToken().catch(() => "");
                fetch(pushUrl, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        ...(tkIdToken ? { Authorization: `Bearer ${tkIdToken}` } : {})
                    },
                    body: JSON.stringify({
                        eventType: "izin_telat_liburan",
                        sektor: santriObj.sektor || "",
                        kamar: santriObj.kamar || "",
                        title: "Izin Telat Kembali Disetujui",
                        body: `${santriObj.nama} (Kamar ${santriObj.kamar || "-"}) izin kembali s/d ${formatIndoDate(tanggalKembali)}. Alasan: ${alasan}`,
                        dedupId: `tk_${id}_${Date.now()}`
                    })
                }).catch(() => {});
            }
        }
        tkSelectedIds.clear();
        renderTkSantriList();
        populateTkSektorOptions();
        renderTkRekapList();
        syncDashboardAfterTelatChange();
        showMasterToast("Izin telat kembali berhasil disimpan & notifikasi dikirim ke murobbi!");
    } catch (err) {
        showMasterToast("Gagal menyimpan izin: " + err.message);
    } finally {
        btn.disabled = false;
        btn.textContent = "Simpan Izin & Kirim Notif ke Murobbi";
    }
});

async function bukaAplikasiDenganSso(targetBaseUrl) {
    const user = authSIAN.currentUser || (authSIAP ? authSIAP.currentUser : null);
    if (!user) {
        showMasterToast("Silakan login Google terlebih dahulu.");
        return;
    }
    try {
        const idToken = await user.getIdToken();
        const res = await fetch(`${targetBaseUrl}/api/sso`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken })
        });
        const data = await res.json();
        if (!res.ok || !data.customToken) {
            showMasterToast("Gagal masuk otomatis: " + (data.error || "Terjadi kesalahan"));
            return;
        }
        window.open(`${targetBaseUrl}/?sso=${encodeURIComponent(data.customToken)}`, "_blank");
    } catch (err) {
        showMasterToast("Gagal membuka aplikasi: " + err.message);
    }
}

document.getElementById("btn-open-sian")?.addEventListener("click", () => {
    bukaAplikasiDenganSso("https://sianusa.vercel.app");
});
document.getElementById("btn-open-siap")?.addEventListener("click", () => {
    bukaAplikasiDenganSso("https://siaputra.vercel.app");
});

document.getElementById("btn-master-logout").addEventListener("click", async () => {
    autoLoginTriggered = false;
    notifLoadedFromDb = { SIAN: false, SIAP: false };
    notifDraftByTenant = { SIAN: null, SIAP: null };
    notifDirtyByTenant = { SIAN: false, SIAP: false };
    await Promise.all([
        signOut(authSIAN),
        authSIAP ? signOut(authSIAP) : Promise.resolve()
    ]);
    dashboardView.classList.add("hidden");
    loginView.classList.remove("hidden");
});

// Halaman Kelola Akses SIMA (Khusus Admin Utama)
let simaAccessPageBound = false;
function renderSimaAccessPage() {
    const noteEl = document.getElementById("sima-access-admin-note");
    if (noteEl) {
        noteEl.textContent = `Admin Utama (${PRIMARY_ADMIN_EMAILS.join(", ")}) selalu memiliki akses Super Admin.`;
    }

    const persistUsers = async () => {
        const activeEmails = simaAccessUsers.filter((u) => u.aktif !== false).map((u) => u.email);
        simaAllowedEmails = activeEmails;
        await setDoc(doc(dbSIAN, "settings", "simaAccess"), {
            users: simaAccessUsers,
            allowedEmails: activeEmails
        }, { merge: true });
    };

    const resetAccessForm = () => {
        const emailEl = document.getElementById("input-sima-email");
        if (emailEl) {
            emailEl.value = "";
            emailEl.readOnly = false;
            emailEl.classList.remove("opacity-70");
        }
        const passEl = document.getElementById("input-sima-password");
        if (passEl) passEl.value = "";
        const namaEl = document.getElementById("input-sima-nama");
        if (namaEl) namaEl.value = "";
        const jabEl = document.getElementById("input-sima-jabatan");
        if (jabEl) jabEl.value = "";
        const bkEl = document.getElementById("input-sima-bk");
        if (bkEl) bkEl.checked = false;
        const waEl = document.getElementById("input-sima-wa");
        if (waEl) waEl.checked = true;
        const saveBtn = document.getElementById("btn-add-sima-email");
        if (saveBtn) saveBtn.textContent = "Simpan Akses";
        document.getElementById("btn-cancel-sima-edit")?.classList.add("hidden");
    };

    const formatLastLogin = (iso) => {
        if (!iso) return "";
        const dt = new Date(iso);
        if (isNaN(dt.getTime())) return "";
        return dt.toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    };

    const renderList = () => {
        const box = document.getElementById("sima-email-list");
        if (!box) return;
        const q = String(document.getElementById("sima-access-search")?.value || "").trim().toLowerCase();
        const roleFilter = String(document.getElementById("sima-access-role-filter")?.value || "ALL");

        const filteredEntries = simaAccessUsers
            .map((u, idx) => ({ u, idx }))
            .filter(({ u }) => {
                if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
                if (q) {
                    const hay = `${u.nama || ""} ${u.email || ""} ${u.jabatan || ""}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                }
                return true;
            });

        if (!filteredEntries.length) {
            box.innerHTML = `<p class="text-slate-400 text-center py-6">${simaAccessUsers.length ? "Tidak ada akun yang cocok dengan filter." : "Belum ada akun tambahan yang terdaftar."}</p>`;
            return;
        }
        box.innerHTML = filteredEntries.map(({ u, idx }) => {
            const rInfo = SIMA_ROLE_LABELS[u.role] || SIMA_ROLE_LABELS.sekretaris;
            const isAktif = u.aktif !== false;
            const lastLoginTxt = formatLastLogin(u.lastLoginAt);
            return `
                <div class="flex flex-wrap items-center justify-between gap-2 bg-[#051424] px-3.5 py-2.5 rounded-xl border ${isAktif ? "border-[#273647]" : "border-rose-500/30 opacity-65"}">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="font-bold text-white">${u.nama || u.email}</span>
                            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${rInfo.badge}">${rInfo.label}</span>
                            ${u.canViewBk && u.role !== "sekolah" ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-pink-500/15 text-pink-300 border border-pink-500/30">BK</span>` : ""}
                            ${u.canShareWa === false ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-700/70 text-slate-400 border border-slate-600">WA Off</span>` : `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">WA</span>`}
                            ${!isAktif ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-300">Nonaktif</span>` : ""}
                        </div>
                        <p class="text-[11px] text-slate-400 truncate mt-0.5">${u.email}${u.jabatan ? ` • ${u.jabatan}` : ""}${lastLoginTxt ? ` • Login terakhir: ${lastLoginTxt}` : ""}</p>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button data-idx="${idx}" class="btn-edit-sima-user px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-[11px] font-semibold cursor-pointer">
                            Edit
                        </button>
                        <button data-idx="${idx}" class="btn-reset-pw-sima px-2.5 py-1 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/30 text-violet-300 text-[11px] font-semibold cursor-pointer" title="Kirim link reset password ke email ini">
                            Reset PW
                        </button>
                        <button data-idx="${idx}" class="btn-toggle-sima-user px-2.5 py-1 rounded-lg bg-[#122131] hover:bg-[#1c2b3c] border border-[#273647] text-[11px] font-semibold ${isAktif ? "text-amber-300" : "text-emerald-300"} cursor-pointer">
                            ${isAktif ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                        <button data-idx="${idx}" class="btn-del-sima-email px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[11px] font-bold cursor-pointer">
                            Hapus
                        </button>
                    </div>
                </div>
            `;
        }).join("");

        box.querySelectorAll(".btn-edit-sima-user").forEach((b) => {
            b.addEventListener("click", () => {
                const u = simaAccessUsers[Number(b.dataset.idx)];
                if (!u) return;
                const emailEl = document.getElementById("input-sima-email");
                const passEl = document.getElementById("input-sima-password");
                const namaEl = document.getElementById("input-sima-nama");
                const jabEl = document.getElementById("input-sima-jabatan");
                const roleEl = document.getElementById("input-sima-role");
                const bkEl = document.getElementById("input-sima-bk");
                const saveBtn = document.getElementById("btn-add-sima-email");
                if (emailEl) {
                    emailEl.value = u.email || "";
                    emailEl.readOnly = true;
                    emailEl.classList.add("opacity-70");
                }
                if (passEl) passEl.value = "";
                if (namaEl) namaEl.value = u.nama || "";
                if (jabEl) jabEl.value = u.jabatan || "";
                if (roleEl) roleEl.value = u.role || "sekretaris";
                if (bkEl) bkEl.checked = Boolean(u.canViewBk);
                const waEl = document.getElementById("input-sima-wa");
                if (waEl) waEl.checked = u.canShareWa !== false;
                if (saveBtn) saveBtn.textContent = "Simpan Perubahan";
                document.getElementById("btn-cancel-sima-edit")?.classList.remove("hidden");
                emailEl?.scrollIntoView({ behavior: "smooth", block: "center" });
                showMasterToast(`Mode edit: ${u.email}`, "info");
            });
        });

        box.querySelectorAll(".btn-reset-pw-sima").forEach((b) => {
            b.addEventListener("click", async () => {
                const u = simaAccessUsers[Number(b.dataset.idx)];
                if (!u || !u.email) return;
                if (!(await window.appConfirm(`Kirim email link Reset Password ke ${u.email}?`))) return;
                b.disabled = true;
                try {
                    const tasks = [sendPasswordResetEmail(authSIAN, u.email)];
                    if (authSIAP) tasks.push(sendPasswordResetEmail(authSIAP, u.email).catch(() => {}));
                    await Promise.all(tasks);
                    showMasterToast(`Link reset password terkirim ke ${u.email}.`, "success");
                } catch (err) {
                    showMasterToast(`Gagal kirim reset password: ${err.message}`, "error");
                } finally {
                    b.disabled = false;
                }
            });
        });

        box.querySelectorAll(".btn-toggle-sima-user").forEach((b) => {
            b.addEventListener("click", async () => {
                const u = simaAccessUsers[Number(b.dataset.idx)];
                if (!u) return;
                u.aktif = !(u.aktif !== false);
                await persistUsers();
                renderList();
                logSimaAudit("Kelola Akses", `${u.aktif ? "Mengaktifkan" : "Menonaktifkan"} akun ${u.email} (${u.role})`);
                showMasterToast(`Akses ${u.email} ${u.aktif ? "diaktifkan" : "dinonaktifkan"}.`, "info");
            });
        });

        box.querySelectorAll(".btn-del-sima-email").forEach((b) => {
            b.addEventListener("click", async () => {
                const target = simaAccessUsers[Number(b.dataset.idx)];
                if (!target) return;
                if (!(await window.appConfirm(`Hapus akses SIMA untuk ${target.nama || target.email} (${target.email})?`))) return;
                const removed = simaAccessUsers.splice(Number(b.dataset.idx), 1)[0];
                await persistUsers();
                renderList();
                if (removed) {
                    logSimaAudit("Hapus Akses", `Menghapus akun SIMA ${removed.email} (${removed.nama || "-"})`);
                    showMasterToast(`Akses ${removed.email} dihapus.`, "info");
                }
            });
        });
    };

    if (!simaAccessPageBound) {
        simaAccessPageBound = true;
        document.getElementById("btn-cancel-sima-edit")?.addEventListener("click", () => {
            resetAccessForm();
            showMasterToast("Mode edit dibatalkan.", "info");
        });
        document.getElementById("sima-access-search")?.addEventListener("input", () => renderList());
        document.getElementById("sima-access-role-filter")?.addEventListener("change", () => renderList());
        document.getElementById("btn-add-sima-email")?.addEventListener("click", async () => {
            const btn = document.getElementById("btn-add-sima-email");
            const email = document.getElementById("input-sima-email").value.trim().toLowerCase();
            const password = document.getElementById("input-sima-password").value;
            const nama = document.getElementById("input-sima-nama").value.trim();
            const jabatan = document.getElementById("input-sima-jabatan").value.trim();
            const role = document.getElementById("input-sima-role").value;
            const canViewBk = role !== "sekolah" && document.getElementById("input-sima-bk").checked;
            const canShareWa = document.getElementById("input-sima-wa") ? document.getElementById("input-sima-wa").checked : true;

            if (!email || !email.includes("@")) {
                showMasterToast("Masukkan alamat email yang valid.", "error");
                return;
            }
            if (password && password.length < 6) {
                showMasterToast("Password minimal 6 karakter.", "error");
                return;
            }

            if (btn) {
                btn.disabled = true;
                btn.textContent = "Menyimpan...";
            }
            try {
                if (password) {
                    const idToken = await authSIAN.currentUser?.getIdToken?.();
                    const resp = await fetch("/api/sima-create-user", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            Authorization: `Bearer ${idToken || ""}`
                        },
                        body: JSON.stringify({
                            email,
                            password,
                            sianApiKey: firebaseConfigSIAN?.apiKey,
                            siapApiKey: firebaseConfigSIAP?.apiKey
                        })
                    });
                    const resData = await resp.json();
                    if (!resp.ok) {
                        throw new Error(resData.error || "Gagal membuat akun password.");
                    }
                }

                const existingIdx = simaAccessUsers.findIndex((u) => u.email === email);
                const prevRec = existingIdx >= 0 ? simaAccessUsers[existingIdx] : null;
                const rec = {
                    email, nama, jabatan, role, canViewBk, canShareWa,
                    aktif: prevRec ? (prevRec.aktif !== false) : true,
                    ...(prevRec?.lastLoginAt ? { lastLoginAt: prevRec.lastLoginAt } : {})
                };
                if (existingIdx >= 0) {
                    simaAccessUsers[existingIdx] = rec;
                } else {
                    simaAccessUsers.push(rec);
                }
                await persistUsers();
                logSimaAudit(existingIdx >= 0 ? "Edit Akses" : "Tambah Akses", `${email} (${SIMA_ROLE_LABELS[role]?.label || role})${password ? " + Password baru" : ""}`);
                resetAccessForm();
                renderList();
                showMasterToast(
                    password
                        ? `Akun ${email} + Password berhasil dibuat di SIAN & SIAP!`
                        : `Akses ${email} (${SIMA_ROLE_LABELS[role]?.label || role}) disimpan.`,
                    "success"
                );
            } catch (err) {
                showMasterToast(err.message || "Gagal menyimpan akses.", "error");
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = "Simpan Akses";
                }
            }
        });
    }

    renderList();
}

// =========================================================================
// MODUL PENGATURAN NOTIFIKASI PUSH (SIAN Asrama Nusantara & SIAP Asrama Putra)
// =========================================================================
let notifCatalog = null;
let activeNotifTenant = "SIAN";
let notifLoadedFromDb = { SIAN: false, SIAP: false };
let notifDraftByTenant = { SIAN: null, SIAP: null };
let notifDirtyByTenant = { SIAN: false, SIAP: false };

const NOTIF_CAT_STYLES = {
    rose: "text-rose-400 bg-rose-500/15 border-rose-500/30",
    sky: "text-sky-400 bg-sky-500/15 border-sky-500/30",
    teal: "text-teal-400 bg-teal-500/15 border-teal-500/30",
    amber: "text-amber-400 bg-amber-500/15 border-amber-500/30",
    indigo: "text-indigo-400 bg-indigo-500/15 border-indigo-500/30",
    purple: "text-purple-400 bg-purple-500/15 border-purple-500/30"
};

function escapeNotifHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getNotifTenantLabel(tenant) {
    return tenant === "SIAP" ? "SIAP (Asrama Putra)" : "SIAN (Asrama Nusantara)";
}

function buildNormalizedNotifState(catalog, rawDoc) {
    const events = {};
    Object.entries(catalog.events || {}).forEach(([evKey, def]) => {
        const saved = rawDoc?.events?.[evKey];
        const roles = Array.isArray(saved?.roles)
            ? saved.roles.filter((r) => Boolean(catalog.roles[r]))
            : [...(def.roles || [])];
        const enabled = saved
            ? (saved.enabled !== false && (roles.length > 0 || Boolean(def.tetap)))
            : true;
        events[evKey] = { enabled, roles };
    });
    return {
        events,
        koorUtamaSemuaSektor: rawDoc?.koorUtamaSemuaSektor === true,
        updatedAt: rawDoc?.updatedAt || "",
        updatedBy: rawDoc?.updatedBy || ""
    };
}

async function ensureNotifCatalog() {
    if (notifCatalog) return notifCatalog;
    const res = await fetch("./notif-catalog.json");
    if (!res.ok) throw new Error(`Gagal memuat katalog notifikasi (HTTP ${res.status})`);
    notifCatalog = await res.json();
    return notifCatalog;
}

async function openNotifSettingsView() {
    await loadNotifTenantSettings(activeNotifTenant, false);
}

async function loadNotifTenantSettings(tenant, forceReload = false) {
    const container = document.getElementById("notif-categories-container");
    try {
        await ensureNotifCatalog();
    } catch (err) {
        if (container) {
            container.innerHTML = `
                <div class="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-5 text-xs text-rose-200">
                    Gagal memuat katalog notifikasi: ${escapeNotifHtml(err.message)}
                </div>
            `;
        }
        return;
    }

    if (tenant === "SIAP" && !dbSIAP) {
        renderNotifSettingsUI();
        return;
    }

    if (!notifLoadedFromDb[tenant] || forceReload) {
        if (container) {
            container.innerHTML = `
                <div class="bg-[#122131] border border-[#273647] rounded-2xl p-6 text-center text-xs text-slate-400">
                    Memuat pengaturan notifikasi ${escapeNotifHtml(getNotifTenantLabel(tenant))}...
                </div>
            `;
        }
        try {
            const targetDb = tenant === "SIAP" ? dbSIAP : dbSIAN;
            const snap = await getDoc(doc(targetDb, "settings", "notifikasi"));
            const rawDoc = snap.exists() ? snap.data() : null;
            notifDraftByTenant[tenant] = buildNormalizedNotifState(notifCatalog, rawDoc);
            notifLoadedFromDb[tenant] = true;
            notifDirtyByTenant[tenant] = false;
        } catch (err) {
            if (container) {
                container.innerHTML = `
                    <div class="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-5 text-xs text-rose-200">
                        Gagal membaca pengaturan ${escapeNotifHtml(getNotifTenantLabel(tenant))}: ${escapeNotifHtml(err.message)}
                    </div>
                `;
            }
            return;
        }
    }

    renderNotifSettingsUI();
}

function renderNotifSettingsUI() {
    document.querySelectorAll(".notif-tenant-tab").forEach((btn) => {
        const t = btn.dataset.notifTenant;
        const isActive = t === activeNotifTenant;
        const isDirty = Boolean(notifDirtyByTenant[t]);
        btn.className = isActive
            ? "notif-tenant-tab px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-500 text-slate-950 transition-colors cursor-pointer flex items-center gap-1.5"
            : "notif-tenant-tab px-3.5 py-2 rounded-lg text-xs font-bold text-slate-300 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5";
        btn.innerHTML = `${escapeNotifHtml(getNotifTenantLabel(t))}${isDirty ? `<span class="w-2 h-2 rounded-full ${isActive ? "bg-slate-950" : "bg-amber-400"}" title="Belum disimpan"></span>` : ""}`;
    });

    const container = document.getElementById("notif-categories-container");
    const statusEl = document.getElementById("notif-save-status");
    const saveBtn = document.getElementById("btn-notif-save");
    const resetBtn = document.getElementById("btn-notif-reset-default");

    if (activeNotifTenant === "SIAP" && !dbSIAP) {
        if (container) {
            container.innerHTML = `
                <div class="bg-[#122131] border border-[#273647] rounded-2xl p-6 text-center text-xs text-slate-300">
                    Firebase <strong>SIAP (Asrama Putra)</strong> belum dikonfigurasi pada <code>config.js</code>.
                </div>
            `;
        }
        if (statusEl) {
            statusEl.innerHTML = `<span class="font-bold text-white">SIAP — Asrama Putra</span><span class="text-amber-300">Database belum tersedia</span>`;
        }
        if (saveBtn) saveBtn.disabled = true;
        if (resetBtn) resetBtn.disabled = true;
        return;
    }

    if (saveBtn) saveBtn.disabled = false;
    if (resetBtn) resetBtn.disabled = false;

    const draft = notifDraftByTenant[activeNotifTenant];
    if (!notifCatalog || !draft || !container) return;

    const koorBtn = document.getElementById("btn-notif-koor-global");
    if (koorBtn) {
        const kOn = Boolean(draft.koorUtamaSemuaSektor);
        koorBtn.setAttribute("aria-checked", String(kOn));
        koorBtn.className = kOn
            ? "shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold bg-emerald-500 text-slate-950 transition-colors cursor-pointer"
            : "shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold bg-slate-700 text-slate-300 transition-colors cursor-pointer";
        koorBtn.innerHTML = `<span class="w-2 h-2 rounded-full ${kOn ? "bg-slate-950" : "bg-slate-400"}"></span>${kOn ? "ON (1 Asrama)" : "OFF (Ditahan)"}`;
    }

    const roleEntries = Object.entries(notifCatalog.roles || {});
    const allEvents = Object.entries(notifCatalog.events || {});

    container.innerHTML = (notifCatalog.categories || []).map((cat) => {
        const evEntries = allEvents.filter(([, def]) => def.kategori === cat.id);
        const activeCount = evEntries.filter(([k]) => draft.events[k]?.enabled).length;
        const anyActive = activeCount > 0;
        const catIconClass = NOTIF_CAT_STYLES[cat.color] || NOTIF_CAT_STYLES.sky;

        const cardsHtml = evEntries.map(([evKey, def]) => {
            const item = draft.events[evKey] || { enabled: true, roles: [...(def.roles || [])] };
            const isOn = Boolean(item.enabled);
            const cardCls = isOn
                ? "bg-[#122131] border border-[#273647] rounded-2xl p-4 space-y-3 transition-opacity"
                : "bg-[#0d1927] border border-[#1f2c3c] rounded-2xl p-4 space-y-3 opacity-70 transition-opacity";

            const scopedRoleEntries = Array.isArray(def.allowedRoles) ? roleEntries.filter(([rk]) => def.allowedRoles.includes(rk)) : roleEntries;
            const roleChipsHtml = scopedRoleEntries.map(([roleKey, roleLabel]) => {
                const checked = item.roles.includes(roleKey);
                const chipCls = checked
                    ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-200"
                    : "bg-[#051424] border-[#273647] text-slate-400 hover:text-slate-200";
                const iconCls = checked
                    ? "ph-fill ph-check-square text-emerald-400 text-sm"
                    : "ph ph-square text-slate-500 text-sm";
                return `
                    <button type="button" data-notif-role-ev="${escapeNotifHtml(evKey)}" data-notif-role="${escapeNotifHtml(roleKey)}" aria-pressed="${checked}"
                        class="px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${chipCls}">
                        <i class="${iconCls}"></i>
                        <span>${escapeNotifHtml(roleLabel)}</span>
                    </button>
                `;
            }).join("");

            return `
                <div class="${cardCls}">
                    <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0">
                            <h4 class="text-sm font-extrabold text-white leading-snug">${escapeNotifHtml(def.label)}</h4>
                        </div>
                        <button type="button" role="switch" aria-checked="${isOn}" data-notif-toggle="${escapeNotifHtml(evKey)}"
                            class="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold transition-colors cursor-pointer ${isOn ? "bg-emerald-500 text-slate-950" : "bg-slate-700 text-slate-300"}">
                            <span class="w-2 h-2 rounded-full ${isOn ? "bg-slate-950" : "bg-slate-400"}"></span>
                            ${isOn ? "ON" : "OFF"}
                        </button>
                    </div>

                    <p class="text-[11px] text-slate-300 leading-relaxed">
                        <span class="text-slate-400 font-semibold">Kapan:</span> ${escapeNotifHtml(def.kapan)}
                    </p>

                    ${def.tetap ? `
                        <div class="bg-amber-500/10 border border-amber-500/30 text-amber-200 text-[11px] rounded-xl px-3 py-2 leading-relaxed">
                            <strong class="text-amber-300">Penerima Otomatis:</strong> ${escapeNotifHtml(def.tetap)}
                        </div>
                    ` : ""}

                    <div>
                        <p class="text-[11px] font-semibold text-slate-400 mb-1.5">Penerima:</p>
                        <div class="flex flex-wrap gap-1.5">
                            ${roleChipsHtml}
                        </div>
                    </div>
                </div>
            `;
        }).join("");

        return `
            <section class="space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                        <span class="w-8 h-8 rounded-xl border flex items-center justify-center ${catIconClass}">
                            <i class="ph-bold ${escapeNotifHtml(cat.icon)} text-base"></i>
                        </span>
                        <div>
                            <h3 class="text-sm font-extrabold text-white">${escapeNotifHtml(cat.label)}</h3>
                        </div>
                        <span class="px-2 py-0.5 rounded-full bg-[#122131] border border-[#273647] text-[11px] font-bold text-slate-300">
                            ${activeCount}/${evEntries.length} aktif
                        </span>
                    </div>
                    <button type="button" data-notif-cat-toggle="${escapeNotifHtml(cat.id)}"
                        class="px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${anyActive ? "bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/30 text-rose-300" : "bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300"}">
                        ${anyActive ? "Matikan Semua" : "Nyalakan Semua"}
                    </button>
                </div>
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                    ${cardsHtml}
                </div>
            </section>
        `;
    }).join("");

    if (statusEl) {
        const tenantTitle = activeNotifTenant === "SIAP" ? "SIAP — Asrama Putra" : "SIAN — Asrama Nusantara";
        let updatedTxt = "Menggunakan konfigurasi default";
        if (draft.updatedAt) {
            let formattedTime = draft.updatedAt;
            try {
                formattedTime = new Date(draft.updatedAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
            } catch (_) {}
            updatedTxt = `Terakhir disimpan: ${formattedTime}${draft.updatedBy ? ` oleh ${draft.updatedBy}` : ""}`;
        }
        const dirtyBadge = notifDirtyByTenant[activeNotifTenant]
            ? `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-bold">Ada perubahan belum disimpan</span>`
            : `<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold">Tersinkron</span>`;

        statusEl.innerHTML = `
            <span class="font-bold text-white">${escapeNotifHtml(tenantTitle)}</span>
            <span class="text-slate-400">·</span>
            <span class="text-slate-300">${escapeNotifHtml(updatedTxt)}</span>
            ${dirtyBadge}
        `;
    }
}

document.querySelectorAll(".notif-tenant-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
        const nextTenant = btn.dataset.notifTenant === "SIAP" ? "SIAP" : "SIAN";
        if (nextTenant === activeNotifTenant) return;
        activeNotifTenant = nextTenant;
        loadNotifTenantSettings(activeNotifTenant, false);
    });
});

document.getElementById("notif-categories-container")?.addEventListener("click", (e) => {
    const draft = notifDraftByTenant[activeNotifTenant];
    if (!notifCatalog || !draft) return;

    const toggleBtn = e.target.closest("[data-notif-toggle]");
    if (toggleBtn) {
        const evKey = toggleBtn.dataset.notifToggle;
        const def = notifCatalog.events[evKey];
        const item = draft.events[evKey];
        if (!def || !item) return;
        item.enabled = !item.enabled;
        if (item.enabled && item.roles.length === 0 && !def.tetap) {
            item.roles = [...(def.roles || [])];
        }
        notifDirtyByTenant[activeNotifTenant] = true;
        renderNotifSettingsUI();
        return;
    }

    const roleBtn = e.target.closest("[data-notif-role-ev]");
    if (roleBtn) {
        const evKey = roleBtn.dataset.notifRoleEv;
        const roleKey = roleBtn.dataset.notifRole;
        const def = notifCatalog.events[evKey];
        const item = draft.events[evKey];
        if (!def || !item || !notifCatalog.roles[roleKey]) return;
        const idx = item.roles.indexOf(roleKey);
        if (idx >= 0) {
            item.roles.splice(idx, 1);
        } else {
            item.roles.push(roleKey);
        }
        if (item.roles.length === 0 && !def.tetap) {
            item.enabled = false;
        } else if (item.roles.length > 0 && !item.enabled) {
            item.enabled = true;
        }
        notifDirtyByTenant[activeNotifTenant] = true;
        renderNotifSettingsUI();
        return;
    }

    const catToggleBtn = e.target.closest("[data-notif-cat-toggle]");
    if (catToggleBtn) {
        const catId = catToggleBtn.dataset.notifCatToggle;
        const evEntries = Object.entries(notifCatalog.events || {}).filter(([, def]) => def.kategori === catId);
        const anyActive = evEntries.some(([k]) => draft.events[k]?.enabled);
        evEntries.forEach(([evKey, def]) => {
            const item = draft.events[evKey];
            if (!item) return;
            if (anyActive) {
                item.enabled = false;
            } else {
                item.enabled = true;
                if (item.roles.length === 0 && !def.tetap) {
                    item.roles = [...(def.roles || [])];
                }
            }
        });
        notifDirtyByTenant[activeNotifTenant] = true;
        renderNotifSettingsUI();
    }
});

document.getElementById("btn-notif-reload")?.addEventListener("click", async () => {
    if (notifDirtyByTenant[activeNotifTenant]) {
        if (!(await window.appConfirm(`Ada perubahan belum disimpan untuk ${getNotifTenantLabel(activeNotifTenant)}. Muat ulang dari server?`))) return;
    }
    loadNotifTenantSettings(activeNotifTenant, true);
});

document.getElementById("btn-notif-reset-default")?.addEventListener("click", async () => {
    if (!notifCatalog) return;
    if (!(await window.appConfirm(`Kembalikan pengaturan notifikasi ${getNotifTenantLabel(activeNotifTenant)} ke bawaan awal? (Klik "Simpan Perubahan" untuk menerapkan ke server)`))) return;
    const prev = notifDraftByTenant[activeNotifTenant];
    const nextState = buildNormalizedNotifState(notifCatalog, null);
    nextState.updatedAt = prev?.updatedAt || "";
    nextState.updatedBy = prev?.updatedBy || "";
    notifDraftByTenant[activeNotifTenant] = nextState;
    notifDirtyByTenant[activeNotifTenant] = true;
    renderNotifSettingsUI();
});

document.getElementById("btn-notif-koor-global")?.addEventListener("click", () => {
    const draft = notifDraftByTenant[activeNotifTenant];
    if (!draft) return;
    draft.koorUtamaSemuaSektor = !draft.koorUtamaSemuaSektor;
    notifDirtyByTenant[activeNotifTenant] = true;
    renderNotifSettingsUI();
});

document.getElementById("btn-notif-save")?.addEventListener("click", async () => {
    const draft = notifDraftByTenant[activeNotifTenant];
    const targetDb = activeNotifTenant === "SIAP" ? dbSIAP : dbSIAN;
    if (!draft || !targetDb) return;

    const btn = document.getElementById("btn-notif-save");
    btn.disabled = true;
    btn.innerHTML = `<i class="ph-bold ph-spinner-gap animate-spin text-sm"></i> Menyimpan...`;
    try {
        const updatedAt = new Date().toISOString();
        const updatedBy = authSIAN.currentUser?.email || "SIMA";
        await setDoc(doc(targetDb, "settings", "notifikasi"), {
            events: draft.events,
            koorUtamaSemuaSektor: Boolean(draft.koorUtamaSemuaSektor),
            updatedAt,
            updatedBy
        });
        draft.updatedAt = updatedAt;
        draft.updatedBy = updatedBy;
        notifDirtyByTenant[activeNotifTenant] = false;
        renderNotifSettingsUI();
        showMasterToast(`Pengaturan notifikasi ${getNotifTenantLabel(activeNotifTenant)} berhasil disimpan! Server akan menerapkan perubahan dalam ±5 menit.`);
    } catch (err) {
        console.error("Gagal menyimpan pengaturan notifikasi:", err);
        showMasterToast("Gagal menyimpan pengaturan notifikasi: " + err.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<i class="ph-bold ph-floppy-disk text-sm"></i> Simpan Perubahan`;
    }
});


// =========================================================================
// LEVEL 3A: PANTAU KESIAPAN SEKTOR & AUDIT 5 DIVISI (0 READ TAMBAHAN)
// =========================================================================
const FIVE_DIVISIONS = [
    { key: "keamanan", label: "Keamanan" },
    { key: "kesehatan", label: "Kesehatan" },
    { key: "kebersihan", label: "Kebersihan" },
    { key: "kegiatan", label: "Kegiatan" },
    { key: "sarpras", label: "Sarpras" }
];

function renderSektorAudit() {
    const grid = document.getElementById("sektor-audit-grid");
    if (!grid) return;
    const filterAsrama = document.getElementById("sektor-audit-filter")?.value || "ALL";
    const normStr = (v) => String(v || "").trim().toLowerCase();

    const groups = new Map();
    (state.santri || []).forEach((s) => {
        if (filterAsrama !== "ALL" && s.asalAsrama !== filterAsrama) return;
        const sec = String(s.sektor || "Tanpa Sektor").trim();
        const key = `${s.asalAsrama}||${sec}`;
        if (!groups.has(key)) {
            groups.set(key, { asalAsrama: s.asalAsrama, sektor: sec, santri: [], kamars: new Set() });
        }
        const g = groups.get(key);
        g.santri.push(s);
        if (s.kamar) g.kamars.add(String(s.kamar).trim());
    });

    const sorted = Array.from(groups.values()).sort((a, b) =>
        `${a.asalAsrama} ${a.sektor}`.localeCompare(`${b.asalAsrama} ${b.sektor}`)
    );

    if (!sorted.length) {
        grid.innerHTML = `<div class="col-span-full bg-[#122131] border border-[#273647] rounded-2xl p-6 text-center text-xs text-slate-400">Belum ada data sektor untuk ditampilkan.</div>`;
        return;
    }

    const activePengurus = (state.pengurus || []).filter((p) => {
        const st = normStr(p.status);
        return st !== "pending" && st !== "menunggu" && st !== "rejected" && st !== "ditolak";
    });

    grid.innerHTML = sorted.map((g) => {
        const total = g.santri.length;
        const hadir = g.santri.filter((s) => !s.status || s.status === "H" || s.status === "Hadir").length;
        const pctHadir = total ? Math.round((hadir / total) * 100) : 100;

        const pendingIzin = (state.izin || []).filter((i) =>
            i.asalAsrama === g.asalAsrama &&
            normStr(i.sektor) === normStr(g.sektor) &&
            normStr(i.status).includes("menunggu")
        ).length;

        const telatAktif = (state.absensi || []).filter((t) =>
            t.asalAsrama === g.asalAsrama &&
            normStr(t.sektor) === normStr(g.sektor) &&
            t.isActive && t.isOverdue
        ).length;

        const sarprasAktif = (state.sarpras || []).filter((r) =>
            r.asalAsrama === g.asalAsrama &&
            normStr(r.sektor) === normStr(g.sektor) &&
            normStr(r.status) !== "selesai"
        ).length;

        const secPengurus = activePengurus.filter((p) =>
            p.asalAsrama === g.asalAsrama && normStr(p.sektor) === normStr(g.sektor)
        );

        const divBadges = FIVE_DIVISIONS.map((d) => {
            const cnt = secPengurus.filter((p) =>
                normStr(p.divisi).includes(d.key) || normStr(p.ketuaUtamaDivisi) === d.key
            ).length;
            const cls = cnt > 0
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                : "bg-rose-500/15 border-rose-500/40 text-rose-300";
            return `<span class="px-2 py-0.5 rounded-lg border text-[10px] font-bold ${cls}">${d.label}: ${cnt}</span>`;
        }).join("");

        const kamarTanpaMurobbi = [];
        const kamarTanpaWa = [];
        Array.from(g.kamars).sort().forEach((kmr) => {
            const m = secPengurus.find((p) => normStr(p.kamar) === normStr(kmr));
            if (!m) {
                kamarTanpaMurobbi.push(kmr);
            } else {
                const wa = String(m.noHp || m.no_wa || m.wa || "").replace(/\D/g, "");
                if (!wa) kamarTanpaWa.push(`${kmr} (${m.nama || "-"})`);
            }
        });

        const badgeAsrama = g.asalAsrama === "Asrama Putra"
            ? `<span class="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-bold">SIAP</span>`
            : `<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">SIAN</span>`;

        return `
            <div class="bg-[#122131] border border-[#273647] rounded-2xl p-4 space-y-3">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <div class="flex items-center gap-2">
                            ${badgeAsrama}
                            <h3 class="text-sm font-extrabold text-white truncate">${escapeNotifHtml(g.sektor)}</h3>
                        </div>
                        <p class="text-[11px] text-slate-400 mt-0.5">${g.kamars.size} kamar • ${total} santri • ${secPengurus.length} pengurus aktif</p>
                    </div>
                    <div class="text-right shrink-0">
                        <p class="text-sm font-extrabold ${pctHadir >= 90 ? "text-emerald-300" : "text-amber-300"}">${pctHadir}%</p>
                        <p class="text-[10px] text-slate-400">${hadir}/${total} hadir</p>
                    </div>
                </div>

                <div class="w-full h-2 rounded-full bg-[#051424] overflow-hidden">
                    <div class="h-full ${pctHadir >= 90 ? "bg-emerald-500" : "bg-amber-500"}" style="width:${pctHadir}%"></div>
                </div>

                <div class="grid grid-cols-3 gap-2 text-xs">
                    <div class="bg-[#051424] border border-[#273647] rounded-xl px-2.5 py-2 flex items-center justify-between gap-1">
                        <span class="text-slate-400 text-[10px]">Izin Menunggu</span>
                        <span class="font-extrabold ${pendingIzin > 0 ? "text-amber-300" : "text-slate-300"}">${pendingIzin}</span>
                    </div>
                    <div class="bg-[#051424] border border-[#273647] rounded-xl px-2.5 py-2 flex items-center justify-between gap-1">
                        <span class="text-slate-400 text-[10px]">Telat Kembali</span>
                        <span class="font-extrabold ${telatAktif > 0 ? "text-rose-300" : "text-slate-300"}">${telatAktif}</span>
                    </div>
                    <div class="bg-[#051424] border border-[#273647] rounded-xl px-2.5 py-2 flex items-center justify-between gap-1">
                        <span class="text-slate-400 text-[10px]">Laporan Sarpras</span>
                        <span class="font-extrabold ${sarprasAktif > 0 ? "text-orange-300" : "text-slate-300"}">${sarprasAktif}</span>
                    </div>
                </div>

                <div>
                    <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Kelengkapan 5 Divisi</p>
                    <div class="flex flex-wrap gap-1.5">${divBadges}</div>
                </div>

                ${(kamarTanpaMurobbi.length || kamarTanpaWa.length) ? `
                    <div class="bg-amber-500/10 border border-amber-500/30 rounded-xl p-2.5 text-[11px] space-y-1 text-amber-200">
                        ${kamarTanpaMurobbi.length ? `<p><strong>Kamar tanpa Murobbi:</strong> ${escapeNotifHtml(kamarTanpaMurobbi.join(", "))}</p>` : ""}
                        ${kamarTanpaWa.length ? `<p><strong>Murobbi belum isi No WA:</strong> ${escapeNotifHtml(kamarTanpaWa.slice(0, 6).join(", "))}${kamarTanpaWa.length > 6 ? `, +${kamarTanpaWa.length - 6} lainnya` : ""}</p>` : ""}
                    </div>
                ` : `
                    <p class="text-[11px] text-emerald-300/90 flex items-center gap-1.5"><i class="ph-bold ph-check-circle"></i> Semua kamar memiliki Murobbi &amp; nomor WA.</p>
                `}
            </div>
        `;
    }).join("");

    const sarprasDetailEl = document.getElementById("sektor-sarpras-detail");
    if (sarprasDetailEl) {
        const urgRank = { Darurat: 0, Penting: 1, Normal: 2 };
        const openSarpras = (state.sarpras || [])
            .filter((r) => (filterAsrama === "ALL" || r.asalAsrama === filterAsrama) && normStr(r.status) !== "selesai")
            .sort((a, b) => (urgRank[a.urgensi] ?? 2) - (urgRank[b.urgensi] ?? 2));
        if (!openSarpras.length) {
            sarprasDetailEl.innerHTML = "";
        } else {
            sarprasDetailEl.innerHTML = `
                <div class="bg-[#122131] border border-orange-500/35 rounded-2xl p-4 space-y-2.5">
                    <h3 class="text-xs font-extrabold text-orange-300 flex items-center gap-1.5">
                        <i class="ph-bold ph-wrench"></i> Antrean Laporan Sarpras Belum Selesai (${openSarpras.length})
                    </h3>
                    <div class="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        ${openSarpras.slice(0, 15).map((r) => {
                            const urgCls = r.urgensi === "Darurat"
                                ? "bg-red-600 text-white"
                                : (r.urgensi === "Penting" ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" : "bg-slate-700 text-slate-300");
                            return `<div class="bg-[#051424] border border-[#273647] rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div class="min-w-0">
                                    <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${urgCls} mr-1.5">${escapeNotifHtml(r.urgensi || "Normal")}</span>
                                    <strong class="text-white">${escapeNotifHtml(r.judul || "-")}</strong>
                                    <span class="text-slate-400 text-[11px]"> • ${escapeNotifHtml(r.kamar || "-")} (${escapeNotifHtml(r.sektor || "-")} • ${r.asalAsrama === "Asrama Putra" ? "SIAP" : "SIAN"})</span>
                                </div>
                                <span class="text-[10px] font-bold ${r.status === "dikerjakan" ? "text-amber-300" : "text-rose-300"} shrink-0">${r.status === "dikerjakan" ? "Dikerjakan" : "Dilaporkan"}</span>
                            </div>`;
                        }).join("")}
                    </div>
                </div>
            `;
        }
    }
}

document.getElementById("sektor-audit-filter")?.addEventListener("change", renderSektorAudit);

// =========================================================================
// LEVEL 3B: RINGKASAN EKSEKUTIF 1-KLIK UNTUK GRUP PIMPINAN / YAYASAN
// =========================================================================
function matchExecPeriod(item, period) {
    const d = parseItemDate(item);
    if (!d) return false;
    const now = new Date();
    if (period === "TODAY") return toLocalYmd(d) === toLocalYmd(now);
    if (period === "WEEK") {
        const diff = (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
        return diff >= -1 && diff <= 7;
    }
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

function buildExecSummaryText(period) {
    const periodLabel = period === "TODAY" ? "HARI INI" : (period === "WEEK" ? "7 HARI TERAKHIR" : "BULAN INI");
    const tglLabel = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });

    const summarize = (asal) => {
        const santri = (state.santri || []).filter((s) => s.asalAsrama === asal);
        const hadir = santri.filter((s) => !s.status || s.status === "H" || s.status === "Hadir").length;
        const pct = santri.length ? Math.round((hadir / santri.length) * 100) : 100;
        const telat = (state.absensi || []).filter((x) => x.asalAsrama === asal && matchExecPeriod(x, period));
        const telatAktif = (state.absensi || []).filter((x) => x.asalAsrama === asal && x.isActive && x.isOverdue).length;
        const sakit = (state.izin_sakit || []).filter((x) => x.asalAsrama === asal && matchExecPeriod(x, period)).length;
        const pulang = (state.izin_pulang || []).filter((x) => x.asalAsrama === asal && matchExecPeriod(x, period)).length;
        const pending = (state.izin || []).filter((x) => x.asalAsrama === asal && String(x.status || "").toLowerCase().includes("menunggu")).length;
        const pel = (state.pelanggaran || []).filter((x) => x.asalAsrama === asal && matchExecPeriod(x, period)).length;
        return { total: santri.length, hadir, pct, telatCount: telat.length, telatAktif, sakit, pulang, pending, pel };
    };

    const sian = summarize("Asrama Nusantara");
    const siap = summarize("Asrama Putra");

    const lines = [
        `*RINGKASAN EKSEKUTIF ASRAMA (${periodLabel})*`,
        `Tanggal: ${tglLabel}`,
        ``,
        `1. *SIAN — Asrama Nusantara*`,
        `   • Santri: ${sian.total} (Hadir di pondok: ${sian.hadir} / ${sian.pct}%)`,
        `   • Telat Kembali: ${sian.telatCount} kasus (Belum kembali: ${sian.telatAktif})`,
        `   • Izin Sakit: ${sian.sakit} | Izin Pulang: ${sian.pulang} (Menunggu ACC: ${sian.pending})`,
        `   • Pelanggaran: ${sian.pel}`,
        ``,
        `2. *SIAP — Asrama Putra*`,
        `   • Santri: ${siap.total} (Hadir di pondok: ${siap.hadir} / ${siap.pct}%)`,
        `   • Telat Kembali: ${siap.telatCount} kasus (Belum kembali: ${siap.telatAktif})`,
        `   • Izin Sakit: ${siap.sakit} | Izin Pulang: ${siap.pulang} (Menunggu ACC: ${siap.pending})`,
        `   • Pelanggaran: ${siap.pel}`,
        ``,
        `*Total Gabungan:* ${sian.total + siap.total} santri • Belum kembali: ${sian.telatAktif + siap.telatAktif} • Menunggu ACC: ${sian.pending + siap.pending}`,
        `_Dikirim dari SIMA (Portal Pimpinan)_`
    ];
    return lines.join("\n");
}

function refreshExecSummaryModal() {
    const period = document.getElementById("exec-summary-period")?.value || "WEEK";
    const txtEl = document.getElementById("exec-summary-text");
    if (txtEl) txtEl.value = buildExecSummaryText(period);
}

document.getElementById("btn-exec-summary")?.addEventListener("click", () => {
    document.getElementById("modal-exec-summary")?.classList.remove("hidden");
    refreshExecSummaryModal();
});
document.getElementById("btn-close-exec")?.addEventListener("click", () => {
    document.getElementById("modal-exec-summary")?.classList.add("hidden");
});
document.getElementById("exec-summary-period")?.addEventListener("change", refreshExecSummaryModal);
document.getElementById("btn-copy-exec")?.addEventListener("click", async () => {
    const txt = document.getElementById("exec-summary-text")?.value || "";
    try {
        await navigator.clipboard.writeText(txt);
        showMasterToast("Ringkasan eksekutif berhasil disalin!");
    } catch (_) {
        showMasterToast("Gagal menyalin otomatis. Silakan blok teks lalu salin manual.");
    }
});
document.getElementById("btn-wa-exec")?.addEventListener("click", () => {
    const txt = document.getElementById("exec-summary-text")?.value || "";
    if (!txt) return;
    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank");
});

// Backup Data 1-Klik JSON (0 Read Tambahan — memakai data di memori SIMA)
document.getElementById("btn-backup-json")?.addEventListener("click", () => {
    const payload = {
        exportedAt: new Date().toISOString(),
        exportedBy: authSIAN.currentUser?.email || "SIMA",
        counts: {
            santri: (state.santri || []).length,
            pengurus: (state.pengurus || []).length,
            kalender: (state.kalender || []).length,
            walas: (state.walas || []).length,
            kelas: (state.kelasList || []).length
        },
        santri: state.santri || [],
        pengurus: state.pengurus || [],
        kalender_akademik: state.kalender || [],
        master_walas: state.walas || [],
        master_kelas: state.kelasList || []
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `SIMA-Backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
});

// =========================================================================
// MODUL FORMAT PESAN WHATSAPP (SIAN Asrama Nusantara & SIAP Asrama Putra)
// =========================================================================
let activeWaTplTenant = "SIAN";
let waTplLoaded = { SIAN: false, SIAP: false };
let waTplByTenant = { SIAN: {}, SIAP: {} };

async function loadWaTplTenant(tenant, forceReload = false) {
    const container = document.getElementById("watpl-cards-container");
    if (tenant === "SIAP" && !dbSIAP) {
        renderWaTplUI();
        return;
    }
    if (!waTplLoaded[tenant] || forceReload) {
        if (container) container.innerHTML = `<div class="bg-[#122131] border border-[#273647] rounded-2xl p-6 text-center text-xs text-slate-400">Memuat format pesan WA...</div>`;
        try {
            const targetDb = tenant === "SIAP" ? dbSIAP : dbSIAN;
            const snap = await getDoc(doc(targetDb, "settings", "wa_templates"));
            waTplByTenant[tenant] = snap.exists() && snap.data()?.templates ? { ...snap.data().templates } : {};
            waTplLoaded[tenant] = true;
        } catch (err) {
            if (container) container.innerHTML = `<div class="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 text-xs text-rose-200">Gagal memuat format WA: ${escapeNotifHtml(err.message)}</div>`;
            return;
        }
    }
    renderWaTplUI();
}

function formatWaPreviewHtml(rawText) {
    let safe = escapeNotifHtml(String(rawText || ""));
    safe = safe.replace(/\*([^\n*]+)\*/g, '<strong class="text-white font-bold">$1</strong>');
    safe = safe.replace(/(^|[\s(>])_([^\n_]+)_(?=[\s.,!?)<]|$)/g, '$1<em class="italic text-slate-100">$2</em>');
    safe = safe.replace(/~([^\n~]+)~/g, '<del class="line-through text-slate-400">$1</del>');
    return safe;
}

function renderWaTplUI() {
    document.querySelectorAll(".watpl-tenant-tab").forEach((btn) => {
        const active = btn.dataset.watplTenant === activeWaTplTenant;
        btn.className = active
            ? "watpl-tenant-tab px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-500 text-slate-950 cursor-pointer"
            : "watpl-tenant-tab px-3.5 py-2 rounded-lg text-xs font-bold text-slate-300 hover:text-white cursor-pointer";
    });
    const container = document.getElementById("watpl-cards-container");
    const statusEl = document.getElementById("watpl-status");
    const copyLabelEl = document.getElementById("btn-watpl-copy-label");
    if (statusEl) statusEl.textContent = activeWaTplTenant === "SIAP" ? "SIAP — Asrama Putra" : "SIAN — Asrama Nusantara";
    if (copyLabelEl) copyLabelEl.textContent = activeWaTplTenant === "SIAP" ? "Salin ke SIAN" : "Salin ke SIAP";
    if (!container || !window.WA_TEMPLATES) return;

    const map = waTplByTenant[activeWaTplTenant] || {};
    container.innerHTML = window.WA_TEMPLATES.DEFINITIONS.map((def) => {
        const val = typeof map[def.key] === "string" ? map[def.key] : def.defaultText;
        const previewHtml = formatWaPreviewHtml(window.WA_TEMPLATES.preview(def.key, val));
        return `
            <div class="bg-[#122131] border border-[#273647] rounded-2xl p-4 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h4 class="text-sm font-extrabold text-white">${escapeNotifHtml(def.label)}</h4>
                    <div class="flex items-center gap-2">
                        <span class="px-2 py-0.5 rounded bg-[#051424] border border-[#273647] text-[10px] font-bold text-slate-300">${escapeNotifHtml(def.scope)}</span>
                        <button type="button" data-watpl-reset-key="${escapeNotifHtml(def.key)}" class="px-2 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-[10px] font-bold text-amber-300 cursor-pointer" title="Kembalikan template ini ke bawaan">Reset</button>
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-1">
                    <span class="text-[10px] text-slate-400 mr-1">Klik tag untuk sisipkan:</span>
                    ${def.tags.map((t) => `<button type="button" data-watpl-tag="${escapeNotifHtml(t)}" data-watpl-target-key="${escapeNotifHtml(def.key)}" class="px-2 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono cursor-pointer transition-colors" title="Sisipkan ${escapeNotifHtml(t)}">${escapeNotifHtml(t)}</button>`).join("")}
                </div>
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div>
                        <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Template Teks</label>
                        <textarea rows="5" data-watpl-key="${escapeNotifHtml(def.key)}" class="watpl-input w-full px-3 py-2 rounded-xl bg-[#051424] border border-[#273647] text-xs text-white font-mono">${escapeNotifHtml(val)}</textarea>
                    </div>
                    <div>
                        <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Pratinjau Hasil WA</label>
                        <div data-watpl-preview="${escapeNotifHtml(def.key)}" class="w-full h-[116px] overflow-y-auto px-3 py-2 rounded-xl bg-[#0b1f1a]/80 border border-emerald-500/25 text-[11px] text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">${previewHtml}</div>
                    </div>
                </div>
            </div>
        `;
    }).join("");
}

document.querySelectorAll(".watpl-tenant-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
        activeWaTplTenant = btn.dataset.watplTenant === "SIAP" ? "SIAP" : "SIAN";
        loadWaTplTenant(activeWaTplTenant, false);
    });
});

document.getElementById("watpl-cards-container")?.addEventListener("input", (e) => {
    const ta = e.target.closest("[data-watpl-key]");
    if (!ta || !window.WA_TEMPLATES) return;
    const key = ta.dataset.watplKey;
    waTplByTenant[activeWaTplTenant][key] = ta.value;
    const prev = document.querySelector(`[data-watpl-preview="${key}"]`);
    if (prev) prev.innerHTML = formatWaPreviewHtml(window.WA_TEMPLATES.preview(key, ta.value));
});

document.getElementById("watpl-cards-container")?.addEventListener("click", async (e) => {
    const tagBtn = e.target.closest("[data-watpl-tag]");
    if (tagBtn && window.WA_TEMPLATES) {
        const tag = tagBtn.dataset.watplTag;
        const key = tagBtn.dataset.watplTargetKey;
        const ta = document.querySelector(`textarea[data-watpl-key="${key}"]`);
        if (ta) {
            const start = ta.selectionStart ?? ta.value.length;
            const end = ta.selectionEnd ?? ta.value.length;
            ta.value = ta.value.slice(0, start) + tag + ta.value.slice(end);
            ta.focus();
            ta.setSelectionRange(start + tag.length, start + tag.length);
            waTplByTenant[activeWaTplTenant][key] = ta.value;
            const prev = document.querySelector(`[data-watpl-preview="${key}"]`);
            if (prev) prev.innerHTML = formatWaPreviewHtml(window.WA_TEMPLATES.preview(key, ta.value));
        }
        return;
    }
    const resetBtn = e.target.closest("[data-watpl-reset-key]");
    if (resetBtn && window.WA_TEMPLATES) {
        const key = resetBtn.dataset.watplResetKey;
        const def = window.WA_TEMPLATES.DEF_MAP?.[key];
        if (!def) return;
        if (!(await window.appConfirm(`Kembalikan template "${def.label}" ke bawaan awal?`))) return;
        delete waTplByTenant[activeWaTplTenant][key];
        renderWaTplUI();
        showMasterToast(`Template "${def.label}" dikembalikan ke bawaan.`);
    }
});

document.getElementById("btn-watpl-copy")?.addEventListener("click", async () => {
    const src = activeWaTplTenant;
    const dst = src === "SIAP" ? "SIAN" : "SIAP";
    const dstDb = dst === "SIAP" ? dbSIAP : dbSIAN;
    if (!dstDb) {
        showMasterToast(`Database ${dst} belum terkonfigurasi.`);
        return;
    }
    if (!(await window.appConfirm(`Salin seluruh format pesan WA dari ${src} ke ${dst} dan langsung simpan?`))) return;
    const btn = document.getElementById("btn-watpl-copy");
    if (btn) btn.disabled = true;
    try {
        const copied = { ...(waTplByTenant[src] || {}) };
        await setDoc(doc(dstDb, "settings", "wa_templates"), {
            templates: copied,
            updatedAt: new Date().toISOString(),
            updatedBy: authSIAN.currentUser?.email || "SIMA"
        });
        waTplByTenant[dst] = copied;
        waTplLoaded[dst] = true;
        showMasterToast(`Format pesan WA berhasil disalin dari ${src} ke ${dst}!`);
    } catch (err) {
        showMasterToast("Gagal menyalin format WA: " + err.message);
    } finally {
        if (btn) btn.disabled = false;
    }
});

document.getElementById("btn-watpl-reset")?.addEventListener("click", async () => {
    if (!(await window.appConfirm(`Kembalikan seluruh format pesan WA ${activeWaTplTenant === "SIAP" ? "SIAP (Asrama Putra)" : "SIAN (Asrama Nusantara)"} ke bawaan awal?`))) return;
    waTplByTenant[activeWaTplTenant] = {};
    renderWaTplUI();
});

document.getElementById("btn-watpl-save")?.addEventListener("click", async () => {
    const targetDb = activeWaTplTenant === "SIAP" ? dbSIAP : dbSIAN;
    if (!targetDb) return;
    const btn = document.getElementById("btn-watpl-save");
    btn.disabled = true;
    btn.textContent = "Menyimpan...";
    try {
        await setDoc(doc(targetDb, "settings", "wa_templates"), {
            templates: waTplByTenant[activeWaTplTenant] || {},
            updatedAt: new Date().toISOString(),
            updatedBy: authSIAN.currentUser?.email || "SIMA"
        });
        logSimaAudit("Format WA", `Menyimpan template pesan WA untuk ${activeWaTplTenant}`);
        showMasterToast(`Format pesan WA ${activeWaTplTenant === "SIAP" ? "SIAP (Asrama Putra)" : "SIAN (Asrama Nusantara)"} berhasil disimpan!`);
    } catch (err) {
        showMasterToast("Gagal menyimpan format WA: " + err.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<i class="ph-bold ph-floppy-disk text-sm"></i> Simpan Format WA`;
    }
});

// =========================================================================
// MODUL BK ASRAMA DI SIMA (LAZY-LOAD STATISTIK & CATATAN KONSELING)
// =========================================================================
let simaBkLoaded = false;
let simaBkList = [];

async function loadSimaBkData(force = false) {
    const listEl = document.getElementById("sima-bk-list");
    if (!simaBkLoaded || force) {
        if (listEl) listEl.innerHTML = `<div class="bg-[#122131] border border-[#273647] rounded-2xl p-6 text-center text-xs text-slate-400">Memuat data konseling BK dari SIAN &amp; SIAP...</div>`;
        const [bkSIAN, bkSIAP] = await Promise.all([
            fetchRecentCollectionWithOrigin(dbSIAN, "bk_konseling", "Asrama Nusantara"),
            fetchRecentCollectionWithOrigin(dbSIAP, "bk_konseling", "Asrama Putra")
        ]);
        simaBkList = [...bkSIAN, ...bkSIAP].sort((a, b) => String(b.createdAt || b.tanggal || "").localeCompare(String(a.createdAt || a.tanggal || "")));
        simaBkLoaded = true;
    }
    renderSimaBkView();
}

function renderSimaBkView() {
    const statsEl = document.getElementById("sima-bk-stats");
    const listEl = document.getElementById("sima-bk-list");
    if (!listEl) return;

    const q = (document.getElementById("sima-bk-search")?.value || "").toLowerCase();
    const fAsrama = document.getElementById("sima-bk-asrama")?.value || "ALL";
    const fJenjang = document.getElementById("sima-bk-jenjang")?.value || "ALL";
    const fTingkat = document.getElementById("sima-bk-tingkat")?.value || "ALL";

    const filtered = simaBkList.filter((x) => {
        if (fAsrama !== "ALL" && x.asalAsrama !== fAsrama) return false;
        if (fJenjang !== "ALL" && String(x.jenjang || "").toUpperCase() !== fJenjang) return false;
        if (fTingkat !== "ALL" && (x.tingkat || "Ringan") !== fTingkat) return false;
        if (q) {
            const hay = `${x.santriNama || ""} ${x.kamar || ""} ${x.kategori || ""} ${x.catatan || ""} ${x.konselor || ""}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    if (statsEl) {
        const smpCnt = filtered.filter((x) => String(x.jenjang || "").toUpperCase() === "SMP").length;
        const smaCnt = filtered.filter((x) => String(x.jenjang || "").toUpperCase() === "SMA").length;
        const pantauan = filtered.filter((x) => x.tingkat === "Pantauan").length;
        const intensif = filtered.filter((x) => x.tingkat === "Intensif").length;
        statsEl.innerHTML = `
            <div class="bg-[#122131] border border-[#273647] rounded-2xl p-3 text-center"><p class="text-[10px] text-slate-400">Total Sesi</p><p class="text-xl font-extrabold text-white">${filtered.length}</p></div>
            <div class="bg-[#122131] border border-sky-500/30 rounded-2xl p-3 text-center"><p class="text-[10px] text-sky-300">BK SMP</p><p class="text-xl font-extrabold text-white">${smpCnt}</p></div>
            <div class="bg-[#122131] border border-emerald-500/30 rounded-2xl p-3 text-center"><p class="text-[10px] text-emerald-300">BK SMA</p><p class="text-xl font-extrabold text-white">${smaCnt}</p></div>
            <div class="bg-[#122131] border border-amber-500/30 rounded-2xl p-3 text-center"><p class="text-[10px] text-amber-300">Perlu Pantauan</p><p class="text-xl font-extrabold text-white">${pantauan}</p></div>
            <div class="bg-[#122131] border border-rose-500/30 rounded-2xl p-3 text-center"><p class="text-[10px] text-rose-300">Intensif</p><p class="text-xl font-extrabold text-white">${intensif}</p></div>
        `;
    }

    if (!filtered.length) {
        listEl.innerHTML = `<div class="bg-[#122131] border border-[#273647] rounded-2xl p-6 text-center text-xs text-slate-400">Belum ada catatan konseling BK pada filter ini.</div>`;
        return;
    }

    listEl.innerHTML = filtered.slice(0, 100).map((x) => {
        const badgeAsrama = x.asalAsrama === "Asrama Putra"
            ? `<span class="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-bold">SIAP</span>`
            : `<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">SIAN</span>`;
        const tingCls = x.tingkat === "Intensif"
            ? "bg-rose-600 text-white"
            : (x.tingkat === "Pantauan" ? "bg-amber-500/20 border border-amber-500/40 text-amber-300" : "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300");
        return `
            <div class="bg-[#122131] border ${x.tingkat === "Intensif" ? "border-rose-500/45" : "border-[#273647]"} rounded-2xl p-4 space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                        ${badgeAsrama}
                        <strong class="text-sm text-white">${escapeNotifHtml(x.santriNama || "-")}</strong>
                        <span class="px-2 py-0.5 rounded bg-[#051424] border border-[#273647] text-[10px] font-bold text-slate-300">${escapeNotifHtml(x.jenjang || "-")}</span>
                        <span class="px-2 py-0.5 rounded text-[10px] font-extrabold ${tingCls}">${escapeNotifHtml(x.tingkat || "Ringan")}</span>
                    </div>
                    <span class="text-[11px] text-slate-400">${escapeNotifHtml(x.tanggal || "")}</span>
                </div>
                <p class="text-[11px] text-slate-400">
                    ${escapeNotifHtml(x.jenisSesi || "Curhat")} • <strong class="text-slate-200">${escapeNotifHtml(x.kategori || "-")}</strong> • Kamar ${escapeNotifHtml(x.kamar || "-")} (${escapeNotifHtml(x.sektor || "-")}) • Konselor: <strong class="text-pink-300">${escapeNotifHtml(x.konselor || "-")}</strong>
                </p>
                <p class="text-xs text-slate-200 bg-[#051424] border border-[#273647] rounded-xl p-3 whitespace-pre-wrap leading-relaxed">${escapeNotifHtml(x.catatan || "-")}</p>
                ${(x.tindakLanjut || x.tanggalFollowUp) ? `
                    <p class="text-[11px] text-pink-200 bg-pink-500/10 border border-pink-500/30 rounded-xl px-3 py-2">
                        <strong>Tindak Lanjut:</strong> ${escapeNotifHtml(x.tindakLanjut || "-")}${x.tanggalFollowUp ? ` <span class="text-amber-300 font-bold">(Follow-up: ${escapeNotifHtml(x.tanggalFollowUp)})</span>` : ""}
                    </p>
                ` : ""}
            </div>
        `;
    }).join("");
}

["sima-bk-search", "sima-bk-asrama", "sima-bk-jenjang", "sima-bk-tingkat"].forEach((id) => {
    document.getElementById(id)?.addEventListener(id === "sima-bk-search" ? "input" : "change", renderSimaBkView);
});
document.getElementById("btn-sima-bk-reload")?.addEventListener("click", () => loadSimaBkData(true));

// Tombol 1-Klik Reset Filter Dashboard SIMA
document.getElementById("btn-reset-master-filter")?.addEventListener("click", () => {
    state.filterAsrama = "ALL";
    state.filterJenjang = [];
    state.filterKelas = [];
    state.filterTanggal = "MONTH";
    state.filterTelatSub = "ALL";
    state.searchQuery = "";
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal("filter-asrama", "ALL");
    document.getElementById("panel-filter-jenjang")?.classList.add("hidden");
    document.getElementById("panel-filter-kelas")?.classList.add("hidden");
    setVal("filter-tanggal", "MONTH");
    setVal("search-santri", "");
    document.querySelectorAll(".telat-sub-btn").forEach((b) => {
        const active = b.dataset.telatSub === "ALL";
        b.className = active
            ? "telat-sub-btn px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer"
            : `telat-sub-btn px-3 py-1 rounded-lg bg-[#051424] border border-[#273647] ${b.dataset.telatSub === "OVERDUE" ? "text-rose-300" : "text-slate-300"} hover:text-white font-semibold cursor-pointer`;
    });
    populateKelasDropdown();
    updateSummaryCards();
    renderComparisonAndAttention();
    renderTable();
    renderWeeklyTrend();
    showMasterToast("Semua filter telah direset.", "info");
});

// ==========================================
// PENCARIAN CEPAT PROFIL SANTRI (GLOBAL SEARCH)
// ==========================================
function openGlobalSearchModal() {
    const modal = document.getElementById("modal-global-search");
    const input = document.getElementById("input-global-search");
    if (!modal) return;
    modal.classList.remove("hidden");
    if (input) {
        input.value = "";
        input.focus();
    }
    renderGlobalSearchResults("");
}

function closeGlobalSearchModal() {
    document.getElementById("modal-global-search")?.classList.add("hidden");
}

function renderGlobalSearchResults(query) {
    const box = document.getElementById("global-search-results");
    if (!box) return;
    const q = String(query || "").trim().toLowerCase();
    if (q.length < 2) {
        box.innerHTML = `<p class="px-3 py-6 text-center text-slate-400">Ketik minimal 2 huruf untuk mencari santri, kamar, atau murobbi (SIAN &amp; SIAP)...</p>`;
        return;
    }

    // 1. Cari Murobbi / Pengurus
    const murobbiMatches = (state.pengurus || []).filter((p) => {
        const hay = [p.nama, p.kamar, p.sektor, p.divisi, p.email, p.asalAsrama].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(q);
    }).slice(0, 6);

    // 2. Cari Kamar (dikelompokkan dari state.santri)
    const kamarMap = new Map();
    (state.santri || []).forEach((s) => {
        const km = String(s.kamar || "").trim();
        if (!km) return;
        const key = `${s.asalAsrama || "Asrama Nusantara"}||${km.toLowerCase()}`;
        if (!kamarMap.has(key)) {
            kamarMap.set(key, { kamar: km, sektor: s.sektor || "-", asalAsrama: s.asalAsrama || "Asrama Nusantara", count: 0 });
        }
        kamarMap.get(key).count++;
    });
    const kamarMatches = Array.from(kamarMap.values()).filter((k) => {
        const hay = `${k.kamar} ${k.sektor} ${k.asalAsrama}`.toLowerCase();
        return hay.includes(q);
    }).slice(0, 6);

    // 3. Cari Santri
    const santriMatches = (state.santri || []).filter((s) => {
        const hay = [s.nama, s.kamar, s.sektor, s.kelas, s.jenjang, s.asalAsrama].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(q);
    }).slice(0, 10);

    if (!murobbiMatches.length && !kamarMatches.length && !santriMatches.length) {
        box.innerHTML = `<p class="px-3 py-6 text-center text-slate-400">Data "${q.replace(/</g, "&lt;")}" tidak ditemukan di Santri, Kamar, maupun Murobbi.</p>`;
        return;
    }

    const asramaBadge = (asal) => asal === "Asrama Putra"
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30 shrink-0">SIAP</span>`
        : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">SIAN</span>`;

    let html = "";

    if (murobbiMatches.length) {
        html += `<p class="px-3 pt-2 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">Murobbi / Pengurus (${murobbiMatches.length})</p>`;
        html += murobbiMatches.map((p) => {
            const waNum = plFormatWa(p.no_wa || p.noHp || p.wa);
            const waBtn = waNum
                ? `<a href="https://wa.me/${waNum}" target="_blank" onclick="event.stopPropagation()" class="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold shrink-0">WA</a>`
                : "";
            const meta = [p.kamar ? `Kamar ${p.kamar}` : "", p.sektor || "", p.divisi ? `Divisi ${p.divisi}` : ""].filter(Boolean).join(" • ");
            return `<div class="px-3 py-2 hover:bg-[#16273a] rounded-xl flex items-center justify-between gap-2 transition-colors">
                <div class="min-w-0">
                    <p class="font-bold text-white truncate">${escapeNotifHtml(p.nama || p.email || "-")}</p>
                    <p class="text-[11px] text-slate-400 truncate">${escapeNotifHtml(meta || p.asalAsrama)}</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">${waBtn}${asramaBadge(p.asalAsrama)}</div>
            </div>`;
        }).join("");
    }

    if (kamarMatches.length) {
        html += `<p class="px-3 pt-2.5 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-teal-300">Kamar (${kamarMatches.length})</p>`;
        html += kamarMatches.map((k) => {
            const mur = (state.pengurus || []).find((p) => p.asalAsrama === k.asalAsrama && plNorm(p.kamar) === plNorm(k.kamar));
            const waNum = plFormatWa(mur?.no_wa || mur?.noHp || mur?.wa);
            const waBtn = waNum
                ? `<a href="https://wa.me/${waNum}" target="_blank" onclick="event.stopPropagation()" class="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold shrink-0">WA Murobbi</a>`
                : "";
            return `<button type="button" data-gs-kamar="${escapeNotifHtml(k.kamar)}" class="w-full px-3 py-2 text-left hover:bg-[#16273a] rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer">
                <div class="min-w-0">
                    <p class="font-bold text-white truncate">Kamar ${escapeNotifHtml(k.kamar)} <span class="text-[10px] text-teal-300 font-semibold">(${k.count} santri)</span></p>
                    <p class="text-[11px] text-slate-400 truncate">${escapeNotifHtml(k.sektor)} • Murobbi: ${escapeNotifHtml(mur?.nama || "-")}</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">${waBtn}${asramaBadge(k.asalAsrama)}</div>
            </button>`;
        }).join("");
    }

    if (santriMatches.length) {
        html += `<p class="px-3 pt-2.5 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-sky-300">Santri (${santriMatches.length})</p>`;
        html += santriMatches.map((s) => {
            const safeNama = String(s.nama || "-").replace(/"/g, "&quot;");
            const displayNama = formatNamaSantri(s.nama || "-");
            const jenjangBadge = getJenjangBadgeHtml(s);
            const safeAsal = String(s.asalAsrama || "").replace(/"/g, "&quot;");
            const meta = [s.kamar ? `Kamar ${s.kamar}` : "", s.sektor || "", s.kelas ? `Kelas ${s.kelas}` : ""].filter(Boolean).join(" • ");
            return `<button type="button" data-gs-nama="${safeNama}" data-gs-asal="${safeAsal}"
                class="w-full px-3 py-2 text-left hover:bg-[#16273a] rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer">
                <div class="min-w-0">
                    <p class="font-bold text-white truncate">${displayNama}${jenjangBadge}</p>
                    <p class="text-[11px] text-slate-400 truncate">${meta || s.asalAsrama}</p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    ${asramaBadge(s.asalAsrama)}
                    <i class="ph-bold ph-caret-right text-slate-500"></i>
                </div>
            </button>`;
        }).join("");
    }

    box.innerHTML = html;
}

document.getElementById("btn-header-global-search")?.addEventListener("click", openGlobalSearchModal);
document.getElementById("btn-close-global-search")?.addEventListener("click", closeGlobalSearchModal);
document.getElementById("modal-global-search")?.addEventListener("click", (e) => {
    if (e.target.id === "modal-global-search") closeGlobalSearchModal();
});
document.getElementById("input-global-search")?.addEventListener("input", (e) => {
    renderGlobalSearchResults(e.target.value);
});
document.getElementById("global-search-results")?.addEventListener("click", (e) => {
    const kamBtn = e.target.closest("button[data-gs-kamar]");
    if (kamBtn) {
        closeGlobalSearchModal();
        showSimaView("dashboard");
        state.activeTab = "santri";
        state.searchQuery = kamBtn.dataset.gsKamar || "";
        const searchInp = document.getElementById("master-search");
        if (searchInp) searchInp.value = state.searchQuery;
        renderTable();
        return;
    }
    const btn = e.target.closest("button[data-gs-nama]");
    if (!btn) return;
    closeGlobalSearchModal();
    openSantriDetail(btn.dataset.gsNama, btn.dataset.gsAsal);
});

// ==========================================
// PANDUAN SINGKAT SIMA (NEW USER GUIDE)
// ==========================================
function openSimaHelpModal() {
    document.getElementById("modal-sima-help")?.classList.remove("hidden");
}
function closeSimaHelpModal() {
    document.getElementById("modal-sima-help")?.classList.add("hidden");
}
document.getElementById("btn-header-help")?.addEventListener("click", openSimaHelpModal);
document.getElementById("btn-close-sima-help")?.addEventListener("click", closeSimaHelpModal);
document.getElementById("btn-ok-sima-help")?.addEventListener("click", closeSimaHelpModal);
document.getElementById("modal-sima-help")?.addEventListener("click", (e) => {
    if (e.target.id === "modal-sima-help") closeSimaHelpModal();
});

// Pintasan Keyboard: Ctrl+K / Cmd+K & Esc
document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        const dash = document.getElementById("master-dashboard-view");
        if (dash && !dash.classList.contains("hidden")) {
            e.preventDefault();
            openGlobalSearchModal();
        }
    } else if (e.key === "Escape") {
        closeGlobalSearchModal();
        closeSimaHelpModal();
    }
});

// ==========================================
// HALAMAN LAPORAN SARPRAS (SIAN + SIAP)
// ==========================================
function renderSimaSarprasView() {
    const statsEl = document.getElementById("sima-sarpras-stats");
    const listEl = document.getElementById("sima-sarpras-list");
    if (!statsEl || !listEl) return;

    const asramaFilter = document.getElementById("sima-sarpras-asrama")?.value || "ALL";
    const statusFilter = document.getElementById("sima-sarpras-status")?.value || "ALL";
    const q = String(document.getElementById("sima-sarpras-search")?.value || "").trim().toLowerCase();

    const all = (state.sarpras || []).slice().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    const byAsrama = all.filter((x) => asramaFilter === "ALL" || x.asalAsrama === asramaFilter);

    const cntBaru = byAsrama.filter((x) => (x.status || "dilaporkan") === "dilaporkan").length;
    const cntProses = byAsrama.filter((x) => x.status === "dikerjakan").length;
    const cntSelesai = byAsrama.filter((x) => x.status === "selesai").length;

    statsEl.innerHTML = `
        <div class="p-3 rounded-xl bg-[#051424] border border-[#273647]">
            <p class="text-[11px] text-slate-400">Total Aduan</p>
            <p class="text-xl font-extrabold text-white mt-0.5">${byAsrama.length}</p>
        </div>
        <div class="p-3 rounded-xl bg-[#051424] border border-rose-500/30">
            <p class="text-[11px] text-rose-300">Dilaporkan (Baru)</p>
            <p class="text-xl font-extrabold text-rose-400 mt-0.5">${cntBaru}</p>
        </div>
        <div class="p-3 rounded-xl bg-[#051424] border border-amber-500/30">
            <p class="text-[11px] text-amber-300">Sedang Dikerjakan</p>
            <p class="text-xl font-extrabold text-amber-300 mt-0.5">${cntProses}</p>
        </div>
        <div class="p-3 rounded-xl bg-[#051424] border border-emerald-500/30">
            <p class="text-[11px] text-emerald-300">Selesai</p>
            <p class="text-xl font-extrabold text-emerald-300 mt-0.5">${cntSelesai}</p>
        </div>
    `;

    const filtered = byAsrama.filter((item) => {
        const st = item.status || "dilaporkan";
        if (statusFilter !== "ALL" && st !== statusFilter) return false;
        if (q) {
            const hay = `${item.judul || ""} ${item.kategori || ""} ${item.kamar || ""} ${item.sektor || ""} ${item.pelapor || ""} ${item.deskripsi || ""}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    if (filtered.length === 0) {
        listEl.innerHTML = `<p class="text-center text-xs text-slate-400 py-8">Tidak ada aduan sarpras pada filter ini.</p>`;
        return;
    }

    listEl.innerHTML = filtered.map((item) => {
        const isPutra = item.asalAsrama === "Asrama Putra";
        const asramaBadge = isPutra
            ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">SIAP</span>`
            : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">SIAN</span>`;
        const st = item.status || "dilaporkan";
        const stBadge = st === "selesai"
            ? `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">Selesai</span>`
            : st === "dikerjakan"
                ? `<span class="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">Dikerjakan</span>`
                : `<span class="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold">Dilaporkan</span>`;
        const sekShort = formatShortSektorMaster(item.sektor, item.asalAsrama);
        return `
            <div class="p-3.5 rounded-xl bg-[#051424] border border-[#273647] space-y-1.5 text-xs">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        ${asramaBadge}
                        ${stBadge}
                        <span class="px-2 py-0.5 rounded bg-[#122131] text-slate-300 text-[10px] font-semibold">${item.kategori || "Umum"}</span>
                        ${item.urgensi === "Darurat" ? `<span class="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-extrabold">DARURAT</span>` : ""}
                    </div>
                    <span class="text-[11px] text-slate-400">${String(item.createdAt || "").slice(0, 10) || "-"}</span>
                </div>
                <p class="font-bold text-white text-sm">${item.judul || "-"}</p>
                <p class="text-[11px] text-slate-400">${sekShort || "-"} • <strong class="text-slate-200">${item.kamar || "-"}</strong> • Pelapor: ${item.pelapor || "-"}</p>
                ${item.deskripsi ? `<p class="text-slate-300 bg-[#122131] rounded-lg p-2 mt-1">${item.deskripsi}</p>` : ""}
                ${item.catatanPerbaikan ? `<p class="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2"><strong>Catatan Perbaikan:</strong> ${item.catatanPerbaikan} ${item.diprosesOleh ? `(${item.diprosesOleh})` : ""}</p>` : ""}
            </div>
        `;
    }).join("");
}

["sima-sarpras-asrama", "sima-sarpras-status", "sima-sarpras-search"].forEach((id) => {
    document.getElementById(id)?.addEventListener(id === "sima-sarpras-search" ? "input" : "change", renderSimaSarprasView);
});

// ==========================================
// HALAMAN REKAP IZIN MUROBBI (SIAN + SIAP)
// ==========================================
let simaIzinMurobbiCache = [];
let simaIzinMurobbiLoaded = false;

async function loadSimaIzinMurobbiData(force = false) {
    const listEl = document.getElementById("sima-im-list");
    if (simaIzinMurobbiLoaded && !force) {
        renderSimaIzinMurobbiView();
        return;
    }
    if (listEl) listEl.innerHTML = `<p class="text-center text-xs text-slate-400 py-6">Memuat data izin Murobbi...</p>`;
    try {
        const fetchFrom = async (db, asal) => {
            if (!db) return [];
            const snap = await getDocs(collection(db, "izin_murobbi"));
            return snap.docs.map((d) => ({ id: d.id, asalAsrama: asal, ...d.data() }));
        };
        const [sianRows, siapRows] = await Promise.all([
            fetchFrom(dbSIAN, "Asrama Nusantara"),
            fetchFrom(dbSIAP, "Asrama Putra")
        ]);
        simaIzinMurobbiCache = [...sianRows, ...siapRows].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
        simaIzinMurobbiLoaded = true;
        renderSimaIzinMurobbiView();
    } catch (err) {
        if (listEl) listEl.innerHTML = `<p class="text-center text-xs text-rose-400 py-6">Gagal memuat: ${err.message}</p>`;
    }
}

function renderSimaIzinMurobbiView() {
    const statsEl = document.getElementById("sima-im-stats");
    const listEl = document.getElementById("sima-im-list");
    if (!statsEl || !listEl) return;

    const asramaFilter = document.getElementById("sima-im-asrama")?.value || "ALL";
    const statusFilter = document.getElementById("sima-im-status")?.value || "ALL";
    const byAsrama = simaIzinMurobbiCache.filter((x) => asramaFilter === "ALL" || x.asalAsrama === asramaFilter);
    const today = new Date().toISOString().slice(0, 10);

    const cntPending = byAsrama.filter((x) => (x.status || "pending") === "pending").length;
    const cntAcc = byAsrama.filter((x) => x.status === "disetujui").length;
    const cntSedangIzin = byAsrama.filter((x) => x.status === "disetujui" && String(x.tanggalPergi || "") <= today && String(x.tanggalKembali || "") >= today).length;

    statsEl.innerHTML = `
        <div class="p-3 rounded-xl bg-[#051424] border border-[#273647]">
            <p class="text-[11px] text-slate-400">Total Pengajuan</p>
            <p class="text-xl font-extrabold text-white mt-0.5">${byAsrama.length}</p>
        </div>
        <div class="p-3 rounded-xl bg-[#051424] border border-sky-500/30">
            <p class="text-[11px] text-sky-300">Sedang Izin Hari Ini</p>
            <p class="text-xl font-extrabold text-sky-300 mt-0.5">${cntSedangIzin}</p>
        </div>
        <div class="p-3 rounded-xl bg-[#051424] border border-amber-500/30">
            <p class="text-[11px] text-amber-300">Menunggu ACC</p>
            <p class="text-xl font-extrabold text-amber-300 mt-0.5">${cntPending}</p>
        </div>
        <div class="p-3 rounded-xl bg-[#051424] border border-emerald-500/30">
            <p class="text-[11px] text-emerald-300">Disetujui</p>
            <p class="text-xl font-extrabold text-emerald-300 mt-0.5">${cntAcc}</p>
        </div>
    `;

    const filtered = byAsrama.filter((x) => statusFilter === "ALL" || (x.status || "pending") === statusFilter);
    if (filtered.length === 0) {
        listEl.innerHTML = `<p class="text-center text-xs text-slate-400 py-8">Belum ada data izin Murobbi pada filter ini.</p>`;
        return;
    }

    listEl.innerHTML = filtered.map((item) => {
        const isPutra = item.asalAsrama === "Asrama Putra";
        const asramaBadge = isPutra
            ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">SIAP</span>`
            : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">SIAN</span>`;
        const st = item.status || "pending";
        const stBadge = st === "disetujui"
            ? `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">Disetujui (ACC)</span>`
            : st === "ditolak"
                ? `<span class="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold">Ditolak</span>`
                : `<span class="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">Menunggu ACC</span>`;
        const sekShort = formatShortSektorMaster(item.sektor, item.asalAsrama);
        return `
            <div class="p-3.5 rounded-xl bg-[#051424] border border-[#273647] space-y-1.5 text-xs">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        ${asramaBadge}
                        ${stBadge}
                        <span class="px-2 py-0.5 rounded bg-[#122131] text-sky-300 text-[10px] font-semibold">${item.jenis || "Pulang"}</span>
                    </div>
                    <span class="text-[11px] text-slate-300">${item.tanggalPergi || "-"} s/d <strong class="text-amber-300">${item.tanggalKembali || "-"}</strong></span>
                </div>
                <p class="font-bold text-white text-sm">${formatNamaSantri(item.murobbiNama || "-")}</p>
                <p class="text-[11px] text-slate-400">${sekShort || "-"}${item.kamar ? ` • ${item.kamar}` : ""}${item.penggantiNama ? ` • Titip ke: <strong class="text-teal-300">${formatNamaSantri(item.penggantiNama)}</strong>` : ""}</p>
                ${item.alasan ? `<p class="text-slate-300 bg-[#122131] rounded-lg p-2 mt-1">${item.alasan}</p>` : ""}
                ${item.catatanAcc ? `<p class="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2"><strong>Catatan:</strong> ${item.catatanAcc} ${item.diprosesOleh ? `(${item.diprosesOleh})` : ""}</p>` : ""}
                ${(st === "pending" || st === "menunggu") && ["super_admin", "pimpinan", "pengasuh"].includes(currentSimaAccess?.role) ? `
                <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-[#273647]/60">
                    <button type="button" data-sima-im-acc="${escapeNotifHtml(item.id)}" data-sima-im-asrama="${escapeNotifHtml(item.asalAsrama)}" class="btn-sima-im-proses px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer">Setujui (ACC)</button>
                    <button type="button" data-sima-im-rej="${escapeNotifHtml(item.id)}" data-sima-im-asrama="${escapeNotifHtml(item.asalAsrama)}" class="btn-sima-im-proses px-3.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-bold cursor-pointer">Tolak</button>
                </div>` : ""}
            </div>
        `;
    }).join("");

    listEl.querySelectorAll(".btn-sima-im-proses").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const isAcc = Boolean(btn.dataset.simaImAcc);
            const docId = btn.dataset.simaImAcc || btn.dataset.simaImRej;
            const asal = btn.dataset.simaImAsrama;
            const item = simaIzinMurobbiCache.find((x) => x.id === docId && x.asalAsrama === asal);
            if (!item) return;
            const targetDb = asal === "Asrama Putra" ? dbSIAP : dbSIAN;
            if (!targetDb) return;
            const newStatus = isAcc ? "disetujui" : "ditolak";
            const catatan = (await window.appPrompt(isAcc ? `Catatan persetujuan untuk ${item.murobbiNama || "Murobbi"} (opsional):` : `Alasan penolakan untuk ${item.murobbiNama || "Murobbi"} (opsional):`, ""));
            if (catatan === null) return;
            btn.disabled = true;
            try {
                const actor = currentSimaAccess?.nama || authSIAN.currentUser?.email || "Pimpinan SIMA";
                const patch = {
                    status: newStatus,
                    catatanAcc: String(catatan || "").trim(),
                    diprosesOleh: actor,
                    diprosesAt: new Date().toISOString()
                };
                await setDoc(doc(targetDb, "izin_murobbi", docId), patch, { merge: true });
                Object.assign(item, patch);
                if (typeof logSimaAudit === "function") {
                    logSimaAudit(isAcc ? "ACC Izin Murobbi" : "Tolak Izin Murobbi", `${item.murobbiNama || "-"} (${asal}) ${item.tanggalPergi || ""} s/d ${item.tanggalKembali || ""}`);
                }
                renderSimaIzinMurobbiView();
                showMasterToast(`Izin Murobbi ${item.murobbiNama || ""} ${isAcc ? "disetujui (ACC)" : "ditolak"}.`, isAcc ? "success" : "info");
            } catch (err) {
                showMasterToast("Gagal memproses izin Murobbi: " + err.message, "error");
                btn.disabled = false;
            }
        });
    });
}

["sima-im-asrama", "sima-im-status"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderSimaIzinMurobbiView);
});
document.getElementById("btn-sima-im-reload")?.addEventListener("click", () => loadSimaIzinMurobbiData(true));





// =========================================================================
// MODUL PRESENSI PER LANTAI (KHUSUS PENGASUH, PIMPINAN & SUPER ADMIN)
// =========================================================================
function plNorm(v) {
    return String(v || "").trim().toLowerCase();
}
function plFormatWa(raw) {
    let digits = String(raw || "").replace(/[^0-9]/g, "");
    if (!digits) return "";
    if (digits.startsWith("0")) digits = "62" + digits.slice(1);
    return digits;
}
let plAsramaFilter = "ALL";
let plSesiFilter = "CURRENT";
let plSelectedFloorKey = "";
let plBound = false;

function normalizeSantriStatusCode(raw) {
    const low = String(raw || "H").trim().toLowerCase();
    if (low === "hadir" || low === "h") return "H";
    if (low === "sakit" || low === "s") return "S";
    if (low === "izin" || low === "i") return "I";
    if (low === "alpa" || low === "alfa" || low === "a") return "A";
    if (low.includes("pulang") || low === "p" || low.includes("telat")) return "P";
    return "H";
}

function resolveSantriStatusForSesi(s, sesi, todayIso) {
    if (sesi && sesi !== "CURRENT" && s.presensiByKegiatan && typeof s.presensiByKegiatan === "object") {
        const dayMap = s.presensiByKegiatan[todayIso];
        if (dayMap && typeof dayMap === "object") {
            const matchKey = Object.keys(dayMap).find((k) => k.toLowerCase().includes(sesi.toLowerCase()));
            if (matchKey && dayMap[matchKey]) {
                return { code: normalizeSantriStatusCode(dayMap[matchKey]), hasSetorToday: true };
            }
        }
    }
    const updatedToday = String(s.updatedAt || s.presensiTerakhir || s.lastPresensiAt || "").slice(0, 10) === todayIso
        || Boolean(s.presensiByKegiatan && s.presensiByKegiatan[todayIso]);
    return { code: normalizeSantriStatusCode(s.status), hasSetorToday: updatedToday };
}

function hasRecentIzinForSantri(s, todayIso) {
    const targetName = plNorm(s.nama);
    const cutoffMs = Date.now() - 7 * 86400 * 1000;
    return (state.rawPerizinan || []).some((p) => {
        if (!p || p.asalAsrama !== s.asalAsrama) return false;
        const st = String(p.status || "").toLowerCase();
        if (st === "ditolak") return false;
        const matchId = p.santriId && s.id && p.santriId === s.id;
        const matchName = targetName && plNorm(p.santriNama || p.namaSantri || p.nama) === targetName;
        if (!matchId && !matchName) return false;
        // Cocok jika izin masih aktif (belum sembuh/belum kembali) atau dibuat dalam 7 hari terakhir
        if (!p.sudahKembali && !p.sudahSembuh) return true;
        const dt = parseItemDate(p);
        if (!dt) return true;
        return toLocalYmd(dt) === todayIso || dt.getTime() >= cutoffMs;
    });
}

function buildPresensiPerLantaiData() {
    const todayIso = toLocalYmd(new Date());
    const floorMap = new Map();
    const tanpaIzinList = [];

    (state.santri || []).forEach((s) => {
        if (plAsramaFilter !== "ALL" && s.asalAsrama !== plAsramaFilter) return;
        const sektorRaw = String(s.sektor || "Tanpa Sektor").trim();
        const floorKey = `${s.asalAsrama || "SIAN"}||${sektorRaw}`;
        const shortName = formatShortSektorMaster(sektorRaw, s.asalAsrama);
        if (!floorMap.has(floorKey)) {
            floorMap.set(floorKey, {
                key: floorKey,
                asalAsrama: s.asalAsrama || "Asrama Nusantara",
                sektorRaw,
                label: shortName || sektorRaw,
                total: 0,
                counts: { H: 0, S: 0, I: 0, P: 0, A: 0 },
                rooms: new Map()
            });
        }
        const fl = floorMap.get(floorKey);
        const kamarName = String(s.kamar || "Tanpa Kamar").trim();
        if (!fl.rooms.has(kamarName)) {
            const mur = (state.pengurus || []).find((p) => p.asalAsrama === s.asalAsrama && plNorm(p.kamar) === plNorm(kamarName));
            fl.rooms.set(kamarName, {
                kamar: kamarName,
                murobbi: mur?.nama || "-",
                noWa: plFormatWa(mur?.no_wa || mur?.noHp || mur?.wa),
                total: 0,
                counts: { H: 0, S: 0, I: 0, P: 0, A: 0 },
                sudahSetor: false,
                absenSantri: []
            });
        }
        const rm = fl.rooms.get(kamarName);
        const { code, hasSetorToday } = resolveSantriStatusForSesi(s, plSesiFilter, todayIso);
        fl.total++;
        fl.counts[code] = (fl.counts[code] || 0) + 1;
        rm.total++;
        rm.counts[code] = (rm.counts[code] || 0) + 1;
        if (hasSetorToday) rm.sudahSetor = true;
        if (code !== "H") {
            const tanpaIzin = (code === "S" || code === "I") && !hasRecentIzinForSantri(s, todayIso);
            rm.absenSantri.push({ nama: s.nama || "-", kelas: resolveKelas(s) || "-", code, catatan: s.catatan || "", tanpaIzin });
            if (tanpaIzin) {
                tanpaIzinList.push({
                    nama: s.nama || "-",
                    kelas: resolveKelas(s) || "-",
                    kamar: kamarName,
                    lantai: fl.label,
                    asalAsrama: s.asalAsrama || "Asrama Nusantara",
                    code,
                    murobbi: rm.murobbi,
                    noWa: rm.noWa
                });
            }
        }
    });

    const floors = Array.from(floorMap.values()).map((fl) => {
        const roomList = Array.from(fl.rooms.values()).sort((a, b) => a.kamar.localeCompare(b.kamar));
        const setorCount = roomList.filter((r) => r.sudahSetor).length;
        const pct = fl.total > 0 ? Math.round((fl.counts.H / fl.total) * 100) : 0;
        return { ...fl, roomList, setorCount, totalRooms: roomList.length, pct };
    }).sort((a, b) => {
        if (a.asalAsrama !== b.asalAsrama) return a.asalAsrama.localeCompare(b.asalAsrama);
        return a.label.localeCompare(b.label, "id", { numeric: true });
    });

    floors.tanpaIzinList = tanpaIzinList;
    return floors;
}

function renderPresensiPerLantai() {
    if (!plBound) {
        plBound = true;
        document.querySelectorAll(".pl-asrama-tab").forEach((btn) => {
            btn.addEventListener("click", () => {
                plAsramaFilter = btn.dataset.plAsrama || "ALL";
                plSelectedFloorKey = "";
                renderPresensiPerLantai();
            });
        });
        document.getElementById("pl-sesi-filter")?.addEventListener("change", (e) => {
            plSesiFilter = e.target.value || "CURRENT";
            renderPresensiPerLantai();
        });
        document.getElementById("btn-pl-copy-wa")?.addEventListener("click", () => {
            const floors = buildPresensiPerLantaiData();
            if (!floors.length) {
                showMasterToast("Belum ada data presensi lantai.");
                return;
            }
            const hariTanggal = new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
            const sesiLbl = plSesiFilter === "CURRENT" ? "Status Saat Ini" : plSesiFilter;
            const lines = floors.map((fl, i) =>
                `${i + 1}. *${fl.label}* (${fl.asalAsrama === "Asrama Putra" ? "SIAP" : "SIAN"}) — *${fl.pct}% Hadir*\n   H:${fl.counts.H} | S:${fl.counts.S} | I:${fl.counts.I} | P:${fl.counts.P} | A:${fl.counts.A} (${fl.setorCount}/${fl.totalRooms} kamar setor)`
            ).join("\n");
            const msg = `*REKAP PRESENSI PER LANTAI (SIMA)*\nHari/Tgl: ${hariTanggal}\nSesi: ${sesiLbl}\n\n${lines}`;
            openSimaWaPreviewModal("Kirim Rekap Presensi per Lantai (Teks WhatsApp)", msg);
        });
    }

    document.querySelectorAll(".pl-asrama-tab").forEach((btn) => {
        const active = (btn.dataset.plAsrama || "ALL") === plAsramaFilter;
        btn.className = active
            ? "pl-asrama-tab px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 text-slate-950 cursor-pointer"
            : "pl-asrama-tab px-3 py-1.5 rounded-lg text-xs font-bold text-slate-300 hover:text-white cursor-pointer";
    });

    const floors = buildPresensiPerLantaiData();
    const grid = document.getElementById("pl-cards-grid");
    const detailBox = document.getElementById("pl-room-detail");
    const alertBox = document.getElementById("pl-no-izin-alert");
    if (!grid || !detailBox) return;

    const tanpaIzinList = floors.tanpaIzinList || [];
    if (alertBox) {
        if (!tanpaIzinList.length) {
            alertBox.classList.add("hidden");
            alertBox.innerHTML = "";
        } else {
            alertBox.classList.remove("hidden");
            alertBox.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="text-xs font-extrabold text-rose-300 flex items-center gap-1.5">
                        <i class="ph-bold ph-warning-circle text-base"></i> ${tanpaIzinList.length} Santri Berstatus Sakit/Izin Tanpa Pengajuan Izin Resmi
                    </h3>
                    <span class="text-[10px] text-rose-200/80">Status S/I di presensi kamar, belum ada form izin di sistem</span>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                    ${tanpaIzinList.map((t) => {
                        const lbl = t.code === "S" ? "Sakit" : "Izin";
                        const waTxt = encodeURIComponent(`Assalamu'alaikum ${t.murobbi}, mohon konfirmasi santri *${t.nama}* (${t.kamar} • ${t.lantai}) tercatat *${lbl}* di presensi kamar tetapi belum ada pengajuan izin resmi di aplikasi.`);
                        const waBtn = t.noWa
                            ? `<a href="https://wa.me/${t.noWa}?text=${waTxt}" target="_blank" class="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold shrink-0">WA Murobbi</a>`
                            : `<span class="text-[10px] text-slate-500 shrink-0">No WA -</span>`;
                        return `
                            <div class="bg-[#051424]/80 border border-rose-500/25 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                                <div class="min-w-0">
                                    <p class="font-bold text-white truncate">${escapeNotifHtml(t.nama)} <span class="px-1.5 py-0.5 rounded text-[9px] font-bold ${t.code === "S" ? "bg-amber-500/20 text-amber-300" : "bg-sky-500/20 text-sky-300"}">${lbl}</span></p>
                                    <p class="text-[10px] text-slate-400 truncate">${escapeNotifHtml(t.kamar)} • ${escapeNotifHtml(t.lantai)} (${t.asalAsrama === "Asrama Putra" ? "SIAP" : "SIAN"}) • ${escapeNotifHtml(t.murobbi)}</p>
                                </div>
                                ${waBtn}
                            </div>
                        `;
                    }).join("")}
                </div>
            `;
        }
    }

    if (!floors.length) {
        grid.innerHTML = `<div class="col-span-full bg-[#122131] border border-[#273647] rounded-2xl p-6 text-center text-xs text-slate-400">Belum ada data santri untuk ditampilkan.</div>`;
        detailBox.innerHTML = "";
        return;
    }

    if (!plSelectedFloorKey || !floors.some((f) => f.key === plSelectedFloorKey)) {
        plSelectedFloorKey = floors[0].key;
    }

    grid.innerHTML = floors.map((fl) => {
        const isSelected = fl.key === plSelectedFloorKey;
        const pctColor = fl.pct >= 90
            ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
            : (fl.pct >= 75 ? "bg-amber-500/20 text-amber-300 border-amber-500/40" : "bg-rose-500/20 text-rose-300 border-rose-500/40");
        const barColor = fl.pct >= 90 ? "bg-emerald-400" : (fl.pct >= 75 ? "bg-amber-400" : "bg-rose-400");
        const setorAll = fl.setorCount >= fl.totalRooms && fl.totalRooms > 0;
        return `
            <div data-pl-floor-key="${escapeNotifHtml(fl.key)}" class="pl-floor-card bg-[#122131] rounded-2xl p-4 space-y-3 cursor-pointer transition-all border ${isSelected ? "border-emerald-400 ring-1 ring-emerald-400/40" : "border-[#273647] hover:border-slate-500"}">
                <div class="flex items-center justify-between gap-2">
                    <div class="min-w-0">
                        <h4 class="text-sm font-extrabold text-white truncate">${escapeNotifHtml(fl.label)}</h4>
                        <p class="text-[10px] text-slate-400">${fl.asalAsrama === "Asrama Putra" ? "SIAP • Asrama Putra" : "SIAN • Asrama Nusantara"} • ${fl.total} santri</p>
                    </div>
                    <span class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold border shrink-0 ${pctColor}">${fl.pct}% Hadir</span>
                </div>
                <div class="w-full h-1.5 rounded-full bg-[#051424] overflow-hidden">
                    <div class="h-full ${barColor} rounded-full" style="width:${fl.pct}%"></div>
                </div>
                <div class="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">H: ${fl.counts.H}</span>
                    <span class="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">S: ${fl.counts.S}</span>
                    <span class="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">I: ${fl.counts.I}</span>
                    <span class="px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30">P: ${fl.counts.P}</span>
                    <span class="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">A: ${fl.counts.A}</span>
                </div>
                <div class="text-[11px] font-semibold flex items-center gap-1.5 ${setorAll ? "text-emerald-300" : "text-amber-300"}">
                    <i class="ph-bold ${setorAll ? "ph-check-circle" : "ph-warning-circle"}"></i>
                    <span>${fl.setorCount}/${fl.totalRooms} Kamar Sudah Update Hari Ini</span>
                </div>
            </div>
        `;
    }).join("");

    grid.querySelectorAll(".pl-floor-card").forEach((card) => {
        card.addEventListener("click", () => {
            plSelectedFloorKey = card.dataset.plFloorKey;
            renderPresensiPerLantai();
        });
    });

    const activeFloor = floors.find((f) => f.key === plSelectedFloorKey) || floors[0];
    const badgeColorMap = {
        S: "bg-amber-500/20 text-amber-300 border-amber-500/40",
        I: "bg-sky-500/20 text-sky-300 border-sky-500/40",
        P: "bg-purple-500/20 text-purple-300 border-purple-500/40",
        A: "bg-rose-500/20 text-rose-300 border-rose-500/40"
    };
    const labelMap = { S: "Sakit", I: "Izin", P: "Pulang", A: "Alfa" };

    detailBox.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#273647]">
            <div>
                <h3 class="text-sm font-extrabold text-white">Rincian Kamar — ${escapeNotifHtml(activeFloor.label)}</h3>
                <p class="text-[11px] text-slate-400">${activeFloor.asalAsrama} • ${activeFloor.totalRooms} kamar • ${activeFloor.total} santri</p>
            </div>
        </div>
        <div class="divide-y divide-[#273647]/60">
            ${activeFloor.roomList.map((rm) => {
                const waMsg = encodeURIComponent(`Assalamu'alaikum ${rm.murobbi}, mohon konfirmasi presensi kamar ${rm.kamar} (${activeFloor.label}) hari ini.`);
                const waBtn = rm.noWa
                    ? `<a href="https://wa.me/${rm.noWa}?text=${waMsg}" target="_blank" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold flex items-center gap-1 shrink-0"><i class="ph-bold ph-whatsapp-logo"></i> WA Murobbi</a>`
                    : `<span class="text-[10px] text-slate-500 shrink-0">No WA -</span>`;
                const summaryParts = [
                    `<span class="text-emerald-300">${rm.counts.H} Hadir</span>`,
                    rm.counts.S ? `<span class="text-amber-300">${rm.counts.S} Sakit</span>` : "",
                    rm.counts.I ? `<span class="text-sky-300">${rm.counts.I} Izin</span>` : "",
                    rm.counts.P ? `<span class="text-purple-300">${rm.counts.P} Pulang</span>` : "",
                    rm.counts.A ? `<span class="text-rose-300">${rm.counts.A} Alfa</span>` : ""
                ].filter(Boolean).join(" • ");
                const absenHtml = rm.absenSantri.length
                    ? `<div class="mt-2 flex flex-wrap gap-1.5">${rm.absenSantri.map((a) => `<span class="px-2 py-0.5 rounded-md border text-[10px] font-semibold ${badgeColorMap[a.code] || ""}">${escapeNotifHtml(a.nama)} (${labelMap[a.code] || a.code})${a.tanpaIzin ? ` <strong class="ml-1 px-1 py-0.2 rounded bg-rose-500/30 text-rose-200 text-[9px]">Tanpa Izin</strong>` : ""}</span>`).join("")}</div>`
                    : "";
                return `
                    <div class="py-3 flex flex-col gap-1">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex flex-wrap items-center gap-2 min-w-0">
                                <span class="font-extrabold text-white text-xs">${escapeNotifHtml(rm.kamar)}</span>
                                <span class="text-[11px] text-slate-400">${escapeNotifHtml(rm.murobbi)}</span>
                                <span class="px-2 py-0.5 rounded text-[10px] font-bold ${rm.sudahSetor ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30" : "bg-amber-500/15 text-amber-300 border border-amber-500/30"}">${rm.sudahSetor ? "Sudah Update" : "Belum Update"}</span>
                            </div>
                            <div class="flex items-center gap-3">
                                <div class="text-[11px] font-semibold">${summaryParts}</div>
                                ${waBtn}
                            </div>
                        </div>
                        ${absenHtml}
                    </div>
                `;
            }).join("")}
        </div>
    `;
}


// =========================================================================
// IZIN TELAT KEMBALI 2 ARAH (SAKLAR MENU MUROBBI + ANTREAN ACC DI SIMA)
// =========================================================================
let tkMurobbiToggleLoaded = false;
let tkMurobbiToggleBound = false;

function updateTkMurobbiToggleUI(isOn) {
    const chk = document.getElementById("toggle-tk-murobbi-menu");
    const lbl = document.getElementById("tk-murobbi-toggle-label");
    const desc = document.getElementById("tk-murobbi-toggle-desc");
    if (chk) chk.checked = Boolean(isOn);
    if (lbl) {
        lbl.textContent = isOn ? "AKTIF" : "OFF";
        lbl.className = isOn
            ? "px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
            : "px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-slate-700/60 text-slate-300 border border-slate-600";
    }
    if (desc) {
        desc.innerHTML = isOn
            ? `Saat ini <strong class="text-emerald-300">AKTIF</strong>. Menu <em>Ajukan Telat Kembali</em> tampil di HP Murobbi SIAN &amp; SIAP.`
            : `Saat ini <strong>NONAKTIF</strong> (default). Aktifkan hanya saat momen kembalian liburan pondok agar Murobbi bisa ikut mengajukan.`;
    }
}

async function loadTkMurobbiToggleState() {
    if (!tkMurobbiToggleBound) {
        tkMurobbiToggleBound = true;
        document.getElementById("toggle-tk-murobbi-menu")?.addEventListener("change", async (e) => {
            const nextVal = Boolean(e.target.checked);
            updateTkMurobbiToggleUI(nextVal);
            try {
                const payload = {
                    pengajuanTelatMurobbiAktif: nextVal,
                    updatedAt: new Date().toISOString(),
                    updatedBy: authSIAN.currentUser?.email || "SIMA"
                };
                const tasks = [setDoc(doc(dbSIAN, "settings", "app_config"), payload, { merge: true })];
                if (dbSIAP) tasks.push(setDoc(doc(dbSIAP, "settings", "app_config"), payload, { merge: true }));
                await Promise.all(tasks);
                showMasterToast(
                    nextVal
                        ? "Menu Pengajuan Telat Kembali Murobbi DIAKTIFKAN di SIAN & SIAP."
                        : "Menu Pengajuan Telat Kembali Murobbi DINONAKTIFKAN.",
                    "success"
                );
            } catch (err) {
                showMasterToast("Gagal menyimpan pengaturan: " + err.message, "error");
            }
        });
    }
    if (tkMurobbiToggleLoaded) return;
    try {
        const snap = await getDoc(doc(dbSIAN, "settings", "app_config"));
        const isOn = snap.exists() && snap.data()?.pengajuanTelatMurobbiAktif === true;
        updateTkMurobbiToggleUI(isOn);
        tkMurobbiToggleLoaded = true;
    } catch (_) {
        updateTkMurobbiToggleUI(false);
    }
}

function renderTkMurobbiQueue() {
    const box = document.getElementById("tk-murobbi-queue-box");
    const listEl = document.getElementById("tk-murobbi-queue-list");
    const countEl = document.getElementById("tk-murobbi-queue-count");
    if (!box || !listEl) return;

    const searchEl = document.getElementById("tk-murobbi-queue-search");
    if (searchEl && !searchEl._bound) {
        searchEl._bound = true;
        searchEl.addEventListener("input", renderTkMurobbiQueue);
    }
    const allPending = (state.santri || []).filter((s) => s.pengajuanTelatKembali && s.pengajuanTelatKembali.status === "menunggu");
    if (countEl) countEl.textContent = String(allPending.length);
    if (!allPending.length) {
        box.classList.add("hidden");
        listEl.innerHTML = "";
        return;
    }
    box.classList.remove("hidden");
    const qStr = String(searchEl?.value || "").trim().toLowerCase();
    const pending = qStr
        ? allPending.filter((s) => {
            const tik = String(s.pengajuanTelatKembali?.kodeTiket || "").toLowerCase();
            const nm = String(s.nama || "").toLowerCase();
            const km = String(s.kamar || "").toLowerCase();
            return tik.includes(qStr) || nm.includes(qStr) || km.includes(qStr);
        })
        : allPending;
    if (!pending.length) {
        listEl.innerHTML = `<p class="text-slate-400 text-center py-3">Tidak ada pengajuan dengan kode tiket / nama "${escapeNotifHtml(qStr)}".</p>`;
        return;
    }
    listEl.innerHTML = pending.map((s) => {
        const q = s.pengajuanTelatKembali || {};
        const tikBadge = q.kodeTiket
            ? `<span class="px-2 py-0.5 rounded bg-purple-500/25 border border-purple-400/50 text-purple-200 font-mono text-[11px] font-extrabold">${escapeNotifHtml(q.kodeTiket)}</span>`
            : "";
        return `
            <div class="bg-[#122131] border border-purple-500/30 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                        ${tikBadge}
                        <span class="font-bold text-white">${escapeNotifHtml(s.nama || "-")}</span>
                        <span class="px-1.5 py-0.5 rounded bg-[#051424] border border-[#273647] text-[10px] text-slate-300">${escapeNotifHtml(s.kamar || "-")} • ${escapeNotifHtml(s.asalAsrama === "Asrama Putra" ? "SIAP" : "SIAN")}</span>
                    </div>
                    <p class="text-[11px] text-purple-200 mt-0.5">Rencana Kembali: <strong>${escapeNotifHtml(formatIndoDate(q.tanggalKembali))}</strong> • Alasan: ${escapeNotifHtml(q.alasan || "-")}</p>
                    <p class="text-[10px] text-slate-400 mt-0.5">Diajukan oleh: ${escapeNotifHtml(q.diajukanOleh || "Murobbi")}</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" data-tk-acc-id="${escapeNotifHtml(s.id)}" data-tk-asrama="${escapeNotifHtml(s.asalAsrama)}" class="btn-tk-acc-murobbi px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold cursor-pointer">ACC</button>
                    <button type="button" data-tk-rej-id="${escapeNotifHtml(s.id)}" data-tk-asrama="${escapeNotifHtml(s.asalAsrama)}" class="btn-tk-rej-murobbi px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-bold cursor-pointer">Tolak</button>
                </div>
            </div>
        `;
    }).join("");

    listEl.querySelectorAll(".btn-tk-acc-murobbi").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const sid = btn.dataset.tkAccId;
            const asal = btn.dataset.tkAsrama;
            const s = (state.santri || []).find((x) => x.id === sid && x.asalAsrama === asal);
            if (!s || !s.pengajuanTelatKembali) return;
            const targetDb = asal === "Asrama Putra" ? dbSIAP : dbSIAN;
            if (!targetDb) return;
            btn.disabled = true;
            try {
                const q = s.pengajuanTelatKembali;
                const izinObj = {
                    tanggalKembali: q.tanggalKembali || "",
                    alasan: q.alasan || "-",
                    kodeTiket: q.kodeTiket || "",
                    dicatatOleh: authSIAN.currentUser?.email || "Pimpinan SIMA",
                    diajukanOleh: q.diajukanOleh || "Murobbi",
                    createdAt: new Date().toISOString()
                };
                const updatedPengajuan = { ...q, status: "disetujui", diprosesOleh: authSIAN.currentUser?.email || "SIMA", diprosesAt: new Date().toISOString() };
                await setDoc(doc(targetDb, "santri", sid), {
                    status: "P",
                    izinTelatKembali: izinObj,
                    pengajuanTelatKembali: updatedPengajuan
                }, { merge: true });
                s.status = "P";
                s.izinTelatKembali = izinObj;
                s.pengajuanTelatKembali = updatedPengajuan;
                renderTkMurobbiQueue();
                renderTkRekapList();
                logSimaAudit("ACC Telat Kembali", `Menyetujui izin telat kembali ${s.nama} (${s.kamar || "-"} • ${asal}) s/d ${q.tanggalKembali || "-"}`);
                showMasterToast(`Pengajuan telat kembali ${s.nama} disetujui (ACC).`, "success");
            } catch (err) {
                showMasterToast("Gagal ACC pengajuan: " + err.message, "error");
                btn.disabled = false;
            }
        });
    });

    listEl.querySelectorAll(".btn-tk-rej-murobbi").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const sid = btn.dataset.tkRejId;
            const asal = btn.dataset.tkAsrama;
            const s = (state.santri || []).find((x) => x.id === sid && x.asalAsrama === asal);
            if (!s || !s.pengajuanTelatKembali) return;
            const targetDb = asal === "Asrama Putra" ? dbSIAP : dbSIAN;
            if (!targetDb) return;
            if (!(await window.appConfirm(`Tolak pengajuan telat kembali untuk ${s.nama}?`))) return;
            btn.disabled = true;
            try {
                const updatedPengajuan = { ...s.pengajuanTelatKembali, status: "ditolak", diprosesOleh: authSIAN.currentUser?.email || "SIMA", diprosesAt: new Date().toISOString() };
                await setDoc(doc(targetDb, "santri", sid), { pengajuanTelatKembali: updatedPengajuan }, { merge: true });
                s.pengajuanTelatKembali = updatedPengajuan;
                renderTkMurobbiQueue();
                logSimaAudit("Tolak Telat Kembali", `Menolak pengajuan telat kembali ${s.nama} (${s.kamar || "-"} • ${asal})`);
                showMasterToast(`Pengajuan telat kembali ${s.nama} ditolak.`, "info");
            } catch (err) {
                showMasterToast("Gagal menolak pengajuan: " + err.message, "error");
                btn.disabled = false;
            }
        });
    });
}


// =========================================================================
// MODUL LOG AKTIVITAS / AUDIT TRAIL (KHUSUS SUPER ADMIN, HEMAT SPARK)
// =========================================================================
let auditLogsCache = [];
let auditLogsLoaded = false;
let auditLogsBound = false;

function logSimaAudit(aksi, detail = "", sumber = "SIMA") {
    try {
        if (!dbSIAN) return;
        const actor = authSIAN.currentUser?.email || currentSimaAccess?.email || "SIMA";
        const actorName = currentSimaAccess?.nama || actor;
        addDoc(collection(dbSIAN, "audit_log"), {
            aksi: String(aksi || "Aktivitas"),
            detail: String(detail || ""),
            sumber: String(sumber || "SIMA"),
            actor,
            actorName,
            createdAt: new Date().toISOString()
        }).catch(() => {});
    } catch (_) {}
}

async function fetchAuditFromDb(db, defaultSumber) {
    if (!db) return [];
    try {
        const q = query(collection(db, "audit_log"), orderBy("createdAt", "desc"), limit(80));
        const snap = await getDocs(q);
        return snap.docs.map((d) => ({ id: d.id, sumber: defaultSumber, ...d.data() }));
    } catch (_) {
        try {
            const snap = await getDocs(query(collection(db, "audit_log"), limit(80)));
            return snap.docs.map((d) => ({ id: d.id, sumber: defaultSumber, ...d.data() }));
        } catch (__) {
            return [];
        }
    }
}

async function loadAuditTrail(forceReload = false) {
    if (!auditLogsBound) {
        auditLogsBound = true;
        document.getElementById("audit-sumber-filter")?.addEventListener("change", renderAuditTrailList);
        document.getElementById("audit-search-input")?.addEventListener("input", renderAuditTrailList);
        document.getElementById("btn-audit-reload")?.addEventListener("click", () => loadAuditTrail(true));
    }
    const listEl = document.getElementById("audit-log-list");
    if (!auditLogsLoaded || forceReload) {
        if (listEl) listEl.innerHTML = `<p class="text-slate-400 text-center py-6">Memuat log aktivitas terbaru...</p>`;
        const [sianLogs, siapLogs] = await Promise.all([
            fetchAuditFromDb(dbSIAN, "SIAN"),
            dbSIAP ? fetchAuditFromDb(dbSIAP, "SIAP") : Promise.resolve([])
        ]);
        auditLogsCache = [...sianLogs, ...siapLogs]
            .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
            .slice(0, 100);
        auditLogsLoaded = true;
    }
    renderAuditTrailList();
}

function renderAuditTrailList() {
    const listEl = document.getElementById("audit-log-list");
    if (!listEl) return;
    const sumberFilter = document.getElementById("audit-sumber-filter")?.value || "ALL";
    const q = String(document.getElementById("audit-search-input")?.value || "").trim().toLowerCase();

    const rows = auditLogsCache.filter((r) => {
        if (sumberFilter !== "ALL" && String(r.sumber || "").toUpperCase() !== sumberFilter) return false;
        if (q) {
            const hay = `${r.aksi || ""} ${r.detail || ""} ${r.actor || ""} ${r.actorName || ""}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    if (!rows.length) {
        listEl.innerHTML = `<p class="text-slate-400 text-center py-8">Belum ada catatan aktivitas yang cocok. Aksi penting mulai tercatat otomatis mulai sekarang.</p>`;
        return;
    }

    const badgeMap = {
        SIMA: "bg-purple-500/20 text-purple-300 border-purple-500/40",
        SIAN: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
        SIAP: "bg-sky-500/20 text-sky-300 border-sky-500/40"
    };

    listEl.innerHTML = rows.map((r) => {
        const dt = r.createdAt ? new Date(r.createdAt) : null;
        const waktu = dt && !isNaN(dt.getTime())
            ? dt.toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
            : "-";
        const src = String(r.sumber || "SIMA").toUpperCase();
        return `
            <div class="bg-[#051424] border border-[#273647] rounded-xl px-3.5 py-2.5 flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                        <span class="px-2 py-0.5 rounded text-[10px] font-bold border ${badgeMap[src] || badgeMap.SIMA}">${escapeNotifHtml(src)}</span>
                        <span class="font-extrabold text-white">${escapeNotifHtml(r.aksi || "-")}</span>
                    </div>
                    <p class="text-[11px] text-slate-300 mt-1">${escapeNotifHtml(r.detail || "-")}</p>
                    <p class="text-[10px] text-slate-400 mt-0.5">Oleh: ${escapeNotifHtml(r.actorName || r.actor || "-")}</p>
                </div>
                <span class="text-[10px] text-slate-400 shrink-0">${escapeNotifHtml(waktu)}</span>
            </div>
        `;
    }).join("");
}


// Panel detail agenda tanggal terpilih + tombol Hari Ini + Salin WA + toggle Jam Batas Kembali
function renderKalSelectedDetail() {
    const box = document.getElementById("kal-selected-detail");
    if (!box) return;
    if (!kalSelectedDate) {
        box.classList.add("hidden");
        box.innerHTML = "";
        return;
    }
    const dayEvents = (state.kalender || []).filter((k) => k.tanggalMulai <= kalSelectedDate && (k.tanggalSelesai || k.tanggalMulai) >= kalSelectedDate);
    box.classList.remove("hidden");
    const isToday = kalSelectedDate === toLocalYmd(new Date());
    const headerTitle = isToday ? "AGENDA HARI INI" : "AGENDA TANGGAL DIPILIH";
    if (!dayEvents.length) {
        box.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                    <i class="ph-bold ph-calendar-star text-teal-300 text-lg"></i>
                    <div>
                        <p class="text-xs font-extrabold tracking-wide text-teal-200">${headerTitle}</p>
                        <p class="text-[11px] text-slate-300">${formatIndoDate(kalSelectedDate)}</p>
                    </div>
                </div>
                <span class="px-2.5 py-1 rounded-lg bg-[#051424]/70 border border-[#273647] text-xs text-slate-300 font-semibold">Tidak ada agenda</span>
            </div>`;
        return;
    }
    box.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-teal-400/25">
            <div class="flex items-center gap-2">
                <i class="ph-bold ph-calendar-star text-teal-300 text-lg"></i>
                <div>
                    <p class="text-xs sm:text-sm font-extrabold tracking-wide text-teal-200">${headerTitle} (${dayEvents.length})</p>
                    <p class="text-[11px] text-sky-200 font-semibold">${formatIndoDate(kalSelectedDate)}</p>
                </div>
            </div>
        </div>
        <div class="space-y-1.5 pt-0.5">
            ${dayEvents.map((k) => {
                const kat = resolveKalKategori(k);
                const cfg = KAL_CATEGORIES[kat] || KAL_CATEGORIES.pondok;
                return `<div class="bg-[#051424]/75 border border-[#273647] rounded-xl px-3 py-2 flex flex-wrap items-center gap-2">
                    <span class="px-2 py-0.5 rounded border text-[10px] font-extrabold ${cfg.badge} shrink-0">${cfg.label.toUpperCase()}</span>
                    ${getKalJenjangBadge(k.jenjang)}
                    <span class="text-xs sm:text-sm text-white font-extrabold">${escapeNotifHtml(k.judul || "-")}</span>
                </div>`;
            }).join("")}
        </div>
    `;
}

function syncKalJamKembaliVisibility() {
    const jenisEl = document.getElementById("kal-jenis");
    const wrapEl = document.getElementById("wrap-kal-jam-kembali");
    if (!jenisEl || !wrapEl) return;
    wrapEl.classList.toggle("hidden", jenisEl.value !== "libur");
}

document.getElementById("kal-jenis")?.addEventListener("change", syncKalJamKembaliVisibility);
syncKalJamKembaliVisibility();

document.getElementById("btn-kal-today")?.addEventListener("click", () => {
    const now = new Date();
    kalViewDate = new Date(now.getFullYear(), now.getMonth(), 1);
    kalSelectedDate = toLocalYmd(now);
    renderKalenderList();
});

document.getElementById("btn-kal-copy-wa")?.addEventListener("click", () => {
    const y = kalViewDate.getFullYear();
    const m = kalViewDate.getMonth();
    const monthPrefix = `${y}-${String(m + 1).padStart(2, "0")}`;
    const monthLabel = kalViewDate.toLocaleDateString("id-ID", { month: "long", year: "numeric" }).toUpperCase();
    const items = (state.kalender || [])
        .filter((k) => (k.tanggalMulai && k.tanggalMulai.startsWith(monthPrefix)) || (k.tanggalSelesai && k.tanggalSelesai.startsWith(monthPrefix)))
        .sort((a, b) => String(a.tanggalMulai || "").localeCompare(String(b.tanggalMulai || "")));
    if (!items.length) {
        showMasterToast("Belum ada agenda pada bulan ini.");
        return;
    }
    const lines = items.map((k, idx) => {
        const kat = resolveKalKategori(k);
        const cfg = KAL_CATEGORIES[kat] || KAL_CATEGORIES.pondok;
        const tglStr = (!k.tanggalSelesai || k.tanggalMulai === k.tanggalSelesai)
            ? formatIndoDate(k.tanggalMulai)
            : `${formatIndoDate(k.tanggalMulai)} s/d ${formatIndoDate(k.tanggalSelesai)}`;
        return `${idx + 1}. *${k.judul || "-"}* [${cfg.label}]\n   ${tglStr}`;
    }).join("\n");
    const msg = `*KALENDER AKADEMIK & ASRAMA (${monthLabel})*\n\n${lines}`;
    openSimaWaPreviewModal("Kirim Agenda Kalender Bulan Ini (Teks WhatsApp)", msg);
});


// =========================================================================
// BADGE WARNA JENJANG KALENDER (SMP / IIS / SMA) & VERIFIKASI AGENDA DOBEL
// =========================================================================
function getKalJenjangBadge(jenjang) {
    const j = String(jenjang || "").trim().toUpperCase();
    if (!j || j === "SEMUA") return "";
    if (j === "SMP") return `<span class="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[9px] font-extrabold">SMP</span>`;
    if (j === "IIS") return `<span class="px-1.5 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40 text-[9px] font-extrabold">IIS</span>`;
    if (j === "SMA") return `<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[9px] font-extrabold">SMA</span>`;
    return `<span class="px-1.5 py-0.5 rounded bg-slate-700/70 text-slate-200 text-[9px] font-bold">${escapeNotifHtml(jenjang)}</span>`;
}

function tokenizeKalTitle(title) {
    return String(title || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/(gasal|ganjil)/g, "ganjil")
        .replace(/(pengembalian|kembalian)/g, "kembalian")
        .replace(/(liburan|libur)/g, "libur")
        .split(/\s+/)
        .filter((w) => w.length >= 3);
}

function areKalEventsSimilar(a, b) {
    if (!a || !b) return false;
    const aStart = String(a.tanggalMulai || "");
    const aEnd = String(a.tanggalSelesai || a.tanggalMulai || "");
    const bStart = String(b.tanggalMulai || "");
    const bEnd = String(b.tanggalSelesai || b.tanggalMulai || "");
    if (!aStart || !bStart) return false;
    // Tanggal harus tumpang tindih
    if (!(aStart <= bEnd && bStart <= aEnd)) return false;
    // Jenjang: jika keduanya spesifik dan berbeda (mis. SMP vs SMA), bukan dobel
    const ja = String(a.jenjang || "Semua").trim().toUpperCase();
    const jb = String(b.jenjang || "Semua").trim().toUpperCase();
    if (ja !== "SEMUA" && jb !== "SEMUA" && ja !== jb) return false;
    // Bandingkan kemiripan judul
    const ta = tokenizeKalTitle(a.judul);
    const tb = tokenizeKalTitle(b.judul);
    if (!ta.length || !tb.length) return false;
    if (ta.join(" ") === tb.join(" ")) return true;
    const setB = new Set(tb);
    const overlap = ta.filter((w) => setB.has(w)).length;
    const ratio = overlap / Math.min(ta.length, tb.length);
    return ratio >= 0.6;
}

function renderKalDuplicatePanel() {
    const panel = document.getElementById("kal-dup-panel");
    if (!panel) return;
    const list = state.kalender || [];
    const pairs = [];
    for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
            if (areKalEventsSimilar(list[i], list[j])) {
                pairs.push([list[i], list[j]]);
            }
        }
    }
    panel.classList.remove("hidden");
    if (!pairs.length) {
        panel.innerHTML = `<div class="flex items-center justify-between"><span class="text-emerald-300 font-bold"><i class="ph-bold ph-check-circle"></i> Tidak ditemukan agenda dobel atau mirip.</span><button type="button" onclick="document.getElementById('kal-dup-panel').classList.add('hidden')" class="text-slate-400 hover:text-white text-xs cursor-pointer">Tutup</button></div>`;
        return;
    }
    panel.innerHTML = `
        <div class="flex items-center justify-between gap-2">
            <span class="font-extrabold text-amber-300"><i class="ph-bold ph-warning"></i> Ditemukan ${pairs.length} pasangan agenda dobel / mirip:</span>
            <button type="button" onclick="document.getElementById('kal-dup-panel').classList.add('hidden')" class="text-slate-400 hover:text-white text-xs cursor-pointer">Tutup</button>
        </div>
        <div class="space-y-2 max-h-60 overflow-y-auto pr-1">
            ${pairs.map(([a, b]) => `
                <div class="bg-[#051424] border border-amber-500/25 rounded-lg p-2.5 space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <span class="font-bold text-white">${escapeNotifHtml(a.judul)}</span> ${getKalJenjangBadge(a.jenjang)}
                            <span class="text-[10px] text-slate-400 ml-1">(${a.tanggalMulai}${a.tanggalSelesai && a.tanggalSelesai !== a.tanggalMulai ? " s/d " + a.tanggalSelesai : ""})</span>
                        </div>
                        <button type="button" data-kal-dup-del="${escapeNotifHtml(a.id)}" class="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[10px] font-bold cursor-pointer shrink-0">Hapus Ini</button>
                    </div>
                    <div class="flex items-center justify-between gap-2 pt-1 border-t border-[#273647]/60">
                        <div class="min-w-0">
                            <span class="font-bold text-white">${escapeNotifHtml(b.judul)}</span> ${getKalJenjangBadge(b.jenjang)}
                            <span class="text-[10px] text-slate-400 ml-1">(${b.tanggalMulai}${b.tanggalSelesai && b.tanggalSelesai !== b.tanggalMulai ? " s/d " + b.tanggalSelesai : ""})</span>
                        </div>
                        <button type="button" data-kal-dup-del="${escapeNotifHtml(b.id)}" class="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[10px] font-bold cursor-pointer shrink-0">Hapus Ini</button>
                    </div>
                </div>
            `).join("")}
        </div>
    `;
    panel.querySelectorAll("[data-kal-dup-del]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            const id = btn.dataset.kalDupDel;
            if (!id || !(await window.appConfirm("Hapus agenda duplikat ini dari SIAN & SIAP?"))) return;
            btn.disabled = true;
            try {
                await deleteDoc(doc(dbSIAN, "kalender_akademik", id));
                if (dbSIAP) await deleteDoc(doc(dbSIAP, "kalender_akademik", id));
                state.kalender = (state.kalender || []).filter((x) => x.id !== id);
                renderKalenderList();
                renderKalDuplicatePanel();
                showMasterToast("Agenda duplikat berhasil dihapus.", "success");
            } catch (err) {
                showMasterToast("Gagal menghapus: " + err.message, "error");
                btn.disabled = false;
            }
        });
    });
}

document.getElementById("btn-kal-check-dup")?.addEventListener("click", renderKalDuplicatePanel);


document.getElementById("btn-print-sima-pdf")?.addEventListener("click", () => {
    const periodeEl = document.getElementById("sima-print-periode");
    const waktuEl = document.getElementById("sima-print-waktu");
    const filterWaktu = document.getElementById("filter-waktu");
    const filterBulan = document.getElementById("filter-bulan-bebas");
    if (periodeEl) {
        const lbl = filterWaktu && filterWaktu.selectedOptions?.[0]?.textContent
            ? filterWaktu.selectedOptions[0].textContent.trim()
            : "Semua Data Aktif";
        periodeEl.textContent = (filterWaktu?.value === "bulan_bebas" && filterBulan?.value)
            ? `Bulan ${filterBulan.value}`
            : lbl;
    }
    if (waktuEl) {
        waktuEl.textContent = new Date().toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" }) + " WIB";
    }
    window.print();
});
