// Vercel Serverless Function: Pengirim Notifikasi Push Firebase Cloud Messaging (FCM HTTP v1)
// Menggunakan Node.js built-in (crypto & fetch) tanpa perlu package.json atau npm install.
const crypto = require('crypto');

function base64UrlEncode(input) {
    const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input));
    return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getGoogleAccessToken(serviceAccount) {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', typ: 'JWT' };
    const claimSet = {
        iss: serviceAccount.client_email,
        scope: 'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600
    };

    const unsignedToken = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(claimSet))}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsignedToken);
    const privateKey = String(serviceAccount.private_key || '').replace(/\\n/g, '\n');
    const signature = signer.sign(privateKey);
    const jwt = `${unsignedToken}.${base64UrlEncode(signature)}`;

    const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: jwt
        })
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
        throw new Error(data.error_description || data.error || 'Gagal mendapatkan Google Access Token');
    }
    return data.access_token;
}

function norm(str) {
    return String(str || '').trim().toLowerCase();
}

function normSektor(str) {
    return norm(str)
        .replace(/^asrama\s+nusantara\s+/i, '')
        .replace(/^ns\s+/i, '')
        .replace(/\blantai\s*/gi, 'lt. ')
        .replace(/\blt\.?\s*/gi, 'lt. ')
        .replace(/\s+/g, ' ')
        .trim();
}

function extractFirestoreString(field) {
    return field && typeof field.stringValue === 'string' ? field.stringValue : '';
}

function extractFirestoreBool(field) {
    return Boolean(field && field.booleanValue === true);
}

function extractFirestoreTokens(field) {
    if (!field || !field.arrayValue || !Array.isArray(field.arrayValue.values)) return [];
    return field.arrayValue.values
        .map(v => v && v.stringValue)
        .filter(Boolean);
}

function isRecipientEligible(userFields, eventPayload, settings) {
    const status = norm(extractFirestoreString(userFields.status));
    if (status === 'pending' || status === 'menunggu' || status === 'rejected' || status === 'ditolak') return false;

    const email = norm(extractFirestoreString(userFields.email));
    const isAdmin = email === 'admin.sianusantara@gmail.com'
        || email === 'mryamin3@gmail.com'
        || extractFirestoreBool(userFields.isAdmin)
        || extractFirestoreBool(userFields.dualAdmin)
        || extractFirestoreBool(userFields.isAdminPembantu)
        || norm(extractFirestoreString(userFields.role)) === 'admin'
        || norm(extractFirestoreString(userFields.role)) === 'admin_pembantu';
    const isKetuaAsrama = !isAdmin && (
        extractFirestoreBool(userFields.isKetuaAsrama)
        || norm(extractFirestoreString(userFields.role)) === 'ketua_asrama'
    );
    const isKetuaLantai = !isAdmin && !isKetuaAsrama && (
        extractFirestoreBool(userFields.isKetuaLantai)
        || norm(extractFirestoreString(userFields.role)) === 'ketua_sektor'
    );
    const userSektor = normSektor(extractFirestoreString(userFields.sektor));
    const userKamar = norm(extractFirestoreString(userFields.kamar));
    const userDivisi = norm(extractFirestoreString(userFields.divisi));
    const ketuaUtamaDiv = norm(extractFirestoreString(userFields.ketuaUtamaDivisi));
    const isBkSmp = extractFirestoreBool(userFields.isBkSmp);
    const isBkSma = extractFirestoreBool(userFields.isBkSma);

    const rawEventType = eventPayload.eventType;
    let eventType = rawEventType === 'stempel_izin_selesai' ? 'stempel_izin' : rawEventType;
    if (eventType === 'izin_baru') {
        const jenis = norm(eventPayload.jenis);
        const kategoriPulang = norm(eventPayload.kategoriPulang);
        const tujuan = norm(eventPayload.divisiTujuan);
        if (jenis === 'sakit' || tujuan === 'kesehatan') eventType = 'izin_sakit_baru';
        else if (kategoriPulang === 'pulang_keluarga' || tujuan === 'pimpinan') eventType = 'izin_pulang_keluarga_baru';
        else eventType = 'izin_pulang_sakit_baru';
    }

    // 0. Tes Notifikasi Personal ke User yang login (tidak bisa diatur)
    if (eventType === 'test_notif') {
        const targetEmail = norm(eventPayload.targetEmail);
        return email === targetEmail;
    }

    const cfg = resolveEventConfig(eventType, settings);
    if (!cfg || !cfg.enabled) return false;

    // Sektor & kamar target dari payload
    let hasSektorFilter = false;
    let inSektor = true;
    if (eventType === 'rubrik_baru') {
        const tSec = normSektor(eventPayload.targetSektor);
        hasSektorFilter = eventPayload.cakupan !== 'semua_asrama' && Boolean(tSec);
        inSektor = !hasSektorFilter || userSektor === tSec;
    } else if (eventType === 'pindah_kamar' || eventType === 'pengajuan_santri_baru' || eventType === 'pengajuan_mutasi_murobbi') {
        const s1 = normSektor(eventPayload.dariSektor || eventPayload.sektor);
        const s2 = normSektor(eventPayload.keSektor);
        hasSektorFilter = Boolean(s1 || s2);
        inSektor = !hasSektorFilter || (Boolean(s1) && userSektor === s1) || (Boolean(s2) && userSektor === s2);
    } else {
        const s1 = normSektor(eventPayload.sektor);
        const strictSektorEvents = new Set([
            'izin_sakit_baru', 'izin_pulang_sakit_baru', 'izin_pulang_keluarga_baru',
            'izin_pulang_baru', 'pelanggaran_baru', 'takziran_fix',
            'sarpras_baru', 'kebersihan_temuan', 'roan_baru', 'roan_reminder'
        ]);
        hasSektorFilter = Boolean(s1) || strictSektorEvents.has(eventType);
        inSektor = hasSektorFilter ? (Boolean(s1) && Boolean(userSektor) && userSektor === s1) : true;
    }

    const targetEventSektor = normSektor(eventPayload.sektor || eventPayload.dariSektor || eventPayload.targetSektor);
    const userDivisiSektors = extractFirestoreTokens(userFields.sektorBinaanDivisi).map(normSektor).filter(Boolean);
    const inDivisiSektor = userDivisiSektors.length > 0
        ? (Boolean(targetEventSektor) && userDivisiSektors.includes(targetEventSektor))
        : inSektor;

    // Ketua Divisi Utama maupun anggota divisi biasa hanya menerima notifikasi dari sektornya sendiri (tidak pernah lintas sektor)
    const matchDiv = (d) => (ketuaUtamaDiv === d && inDivisiSektor)
        || (userDivisi.includes(d) && inDivisiSektor);

    // Event izin_baru dipetakan ke izin_sakit_baru / izin_pulang_keluarga_baru / izin_pulang_sakit_baru
    // sehingga seluruh penerima mengikuti pengaturan detail di SIMA.
    const rubrikKhusus = eventType === 'rubrik_baru'
        && eventPayload.penugasanMode === 'khusus' && Array.isArray(eventPayload.penugasanList);
    if (rubrikKhusus && eventPayload.penugasanList.some(a => norm(a.pengujiEmail) === email)) return true;

    const targetKamar = norm(eventPayload.kamar);
    const hasUserKamar = Boolean(userKamar && userKamar !== 'tanpa kamar binaan');
    const isRoan = eventType === 'roan_baru' || eventType === 'roan_reminder';

    function murobbiKamarMatch() {
        if (isRoan) {
            if (!hasUserKamar) return false;
            const arr = Array.isArray(eventPayload.kamarList)
                ? eventPayload.kamarList.map(norm).filter(Boolean)
                : targetKamar.split(/[,&/]/).map(k => k.trim()).filter(Boolean);
            return arr.some(k => k === userKamar || userKamar.includes(k) || k.includes(userKamar));
        }
        if (eventType === 'info_asrama') {
            if (!targetKamar) return true;
            return hasUserKamar && userKamar === targetKamar && inSektor;
        }
        if (eventType === 'konfirmasi_sakit_sesi' && !targetKamar) {
            return hasSektorFilter && inSektor;
        }
        if (eventType === 'pindah_kamar') {
            if (!hasUserKamar) return false;
            const s1 = normSektor(eventPayload.dariSektor || eventPayload.sektor);
            const s2 = normSektor(eventPayload.keSektor);
            const k2 = norm(eventPayload.keKamar);
            const matchAsal = Boolean(targetKamar) && (!s1 || userSektor === s1) && userKamar === targetKamar;
            const matchTujuan = Boolean(k2) && (!s2 || userSektor === s2) && userKamar === k2;
            return matchAsal || matchTujuan;
        }
        const directEmail = norm(eventPayload.targetEmail);
        if (directEmail) {
            return email === directEmail;
        }
        return hasUserKamar && Boolean(targetKamar) && userKamar === targetKamar && inSektor;
    }

    const targetJenjang = norm(eventPayload.jenjang);
    const isAcaraKeluargaPulang = /acara keluarga/i.test(`${eventPayload.kategori || ''} ${eventPayload.title || ''} ${eventPayload.body || ''}`);

    for (const role of cfg.roles) {
        if (eventType === 'izin_pulang_baru' && !isAcaraKeluargaPulang && (role === 'ketua_asrama' || role === 'ketua_lantai')) {
            continue;
        }
        if (eventType === 'pengajuan_mutasi_murobbi' && !eventPayload.isLintasSektor && role === 'ketua_asrama') {
            continue;
        }
        if (role === 'admin' && isAdmin) return true;
        if (role === 'ketua_asrama' && isKetuaAsrama) return true;
        if (role === 'ketua_lantai' && isKetuaLantai && inSektor) return true;
        if (role === 'bk_smp' && isBkSmp && (!targetJenjang || targetJenjang === 'smp')) return true;
        if (role === 'bk_sma' && isBkSma && (!targetJenjang || targetJenjang === 'sma')) return true;
        if (role.startsWith('div_')) {
            if (matchDiv(role.slice(4))) return true;
        }
        if (rubrikKhusus) continue; // mode khusus: Murobbi diganti penguji yang ditunjuk
        if (role === 'murobbi_sektor' && inSektor) return true;
        if (role === 'murobbi_kamar' && murobbiKamarMatch()) return true;
    }
    return false;
}

// ---------------------------------------------------------------------
// Pengaturan notifikasi (diatur dari SIMA, dokumen settings/notifikasi)
// ---------------------------------------------------------------------
const NOTIF_CATALOG = require('../notif-catalog.json');
const VALID_ROLES = Object.keys(NOTIF_CATALOG.roles);

function resolveEventConfig(eventType, settings) {
    const def = NOTIF_CATALOG.events[eventType];
    if (!def) return null;
    const saved = settings && settings.events && settings.events[eventType];
    if (!saved) return { enabled: true, roles: def.roles.slice() };
    const roles = Array.isArray(saved.roles) ? saved.roles.filter(r => VALID_ROLES.includes(r)) : def.roles.slice();
    const punyaAturanTetap = Boolean(def.tetap);
    return {
        enabled: saved.enabled !== false && (roles.length > 0 || punyaAturanTetap),
        roles
    };
}

const settingsCacheByProject = {};
const SETTINGS_CACHE_TTL_MS = 5 * 60 * 1000;

function decodeFsValue(v) {
    if (!v || typeof v !== 'object') return null;
    if ('stringValue' in v) return v.stringValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('mapValue' in v) {
        const out = {};
        const f = v.mapValue.fields || {};
        Object.keys(f).forEach(k => { out[k] = decodeFsValue(f[k]); });
        return out;
    }
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeFsValue);
    return null;
}

// 1 read per 5 menit per project (hanya saat ada notifikasi). Gagal/kosong = default.
async function fetchNotifSettingsCached(projectId, accessToken) {
    const cached = settingsCacheByProject[projectId];
    if (cached && (Date.now() - cached.ts) < SETTINGS_CACHE_TTL_MS) return cached.data;
    let data = null;
    try {
        const r = await fetch(
            `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/settings/notifikasi`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (r.ok) {
            const j = await r.json();
            data = decodeFsValue({ mapValue: { fields: j.fields || {} } });
        }
    } catch (_) { data = null; }
    settingsCacheByProject[projectId] = { ts: Date.now(), data };
    return data;
}

async function sendSingleFcmMessage(projectId, accessToken, token, title, body, dedupId, targetUrl = '/') {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            message: {
                token,
                notification: {
                    title,
                    body
                },
                android: {
                    priority: 'high',
                    ttl: '86400s',
                    notification: {
                        sound: 'default',
                        icon: 'stock_ticker_update',
                        color: '#10b981'
                    }
                },
                webpush: {
                    headers: {
                        Urgency: 'high',
                        TTL: '86400'
                    },
                    notification: {
                        title,
                        body,
                        icon: '/icon-192.png',
                        badge: '/icon-192.png',
                        requireInteraction: true
                    },
                    fcm_options: {
                        link: targetUrl
                    }
                },
                data: {
                    title,
                    body,
                    page: (() => {
                        const m = String(targetUrl || '').match(/[?&](?:page|nav)=([^&]+)/);
                        return m ? decodeURIComponent(m[1]) : '';
                    })(),
                    url: targetUrl,
                    dedupId: String(dedupId || '')
                }
            }
        })
    });
    if (res.ok) return { ok: true, error: null };
    const errText = await res.text().catch(() => res.statusText);
    return { ok: false, error: errText };
}

const pengurusCacheByProject = {};
const PENGURUS_CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchPengurusDocsCached(projectId, accessToken, forceRefresh = false) {
    const cached = pengurusCacheByProject[projectId];
    if (!forceRefresh && cached && (Date.now() - cached.ts) < PENGURUS_CACHE_TTL_MS && cached.docs.length > 0) {
        return { docs: cached.docs, error: null };
    }
    try {
        const cacheRes = await fetch(
            `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/cache/fcm_tokens`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (cacheRes.ok) {
            const cacheDoc = await cacheRes.json();
            const arr = cacheDoc?.fields?.items?.arrayValue?.values;
            if (Array.isArray(arr) && arr.length > 0) {
                const docs = arr.map(v => ({ fields: v?.mapValue?.fields || {} }));
                pengurusCacheByProject[projectId] = { ts: Date.now(), docs };
                return { docs, error: null };
            }
        }
    } catch (_) {}

    const fsRes = await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/pengurus?pageSize=200`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const fsData = await fsRes.json();
    const docs = Array.isArray(fsData.documents) ? fsData.documents : [];
    if (docs.length > 0) {
        pengurusCacheByProject[projectId] = { ts: Date.now(), docs };
    }
    return { docs, error: fsData.error || null };
}

let googleCertsCache = { ts: 0, certs: null };
const GOOGLE_CERTS_TTL_MS = 60 * 60 * 1000;
const ALLOWED_FIREBASE_PROJECTS = new Set(['sian-asrama-nusantara', 'siap-asrama-putra']);

function base64UrlDecode(str) {
    const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
    return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

async function verifyFirebaseIdTokenCached(idToken, activeProjectId) {
    const parts = String(idToken || '').split('.');
    if (parts.length !== 3) throw new Error('Token login tidak valid.');
    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8'));
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8'));
    if (!header.kid || header.alg !== 'RS256') throw new Error('Header token tidak didukung.');
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now) throw new Error('Sesi login kedaluwarsa, silakan login ulang.');
    const validAud = payload.aud === activeProjectId || ALLOWED_FIREBASE_PROJECTS.has(payload.aud);
    if (!validAud) throw new Error('Token bukan dari proyek SIAN/SIAP.');

    if (!googleCertsCache.certs || (Date.now() - googleCertsCache.ts) > GOOGLE_CERTS_TTL_MS || !googleCertsCache.certs[header.kid]) {
        const certsRes = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
        const certs = await certsRes.json();
        googleCertsCache = { ts: Date.now(), certs };
    }
    const cert = googleCertsCache.certs && googleCertsCache.certs[header.kid];
    if (!cert) throw new Error('Sertifikat verifikasi token tidak ditemukan.');

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    if (!verifier.verify(cert, base64UrlDecode(parts[2]))) throw new Error('Tanda tangan token tidak valid.');
    return payload;
}

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

    if (req.method === 'OPTIONS') {
        return res.status(204).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    try {
        const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT;
        if (!rawSa) {
            return res.status(500).json({
                error: 'Environment variable FIREBASE_SERVICE_ACCOUNT belum diisi di Vercel.'
            });
        }

        const serviceAccount = JSON.parse(rawSa);
        const projectId = serviceAccount.project_id;
        const payload = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

        // Verifikasi token login Firebase (kecuali pendaftaran_baru karena calon pengurus belum login)
        if (payload.eventType !== 'pendaftaran_baru') {
            const authHeader = String(req.headers.authorization || '');
            const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
            if (!idToken) {
                return res.status(401).json({ error: 'Unauthorized: Token login diperlukan.' });
            }
            try {
                await verifyFirebaseIdTokenCached(idToken, projectId);
            } catch (authErr) {
                return res.status(401).json({ error: 'Unauthorized: ' + authErr.message });
            }
        }

        const title = payload.title || 'SIAN · Pemberitahuan Baru';
        const body = payload.body || 'Ada pembaruan data baru di SIAN.';
        const dedupId = payload.dedupId || '';
        const resolveDefaultNotifUrl = (pl) => {
            if (pl && pl.targetUrl && pl.targetUrl !== '/') return pl.targetUrl;
            const ev = String(pl?.eventType || '');
            if (ev === 'izin_baru') {
                const j = norm(pl.jenis);
                const kp = norm(pl.kategoriPulang);
                const t = norm(pl.divisiTujuan);
                if (j === 'sakit' || t === 'kesehatan') return '/?nav=div_kesehatan_izin';
                if (kp === 'pulang_keluarga' || t === 'pimpinan') return '/?nav=pimpinan_acc_pulang';
                return '/?nav=div_keamanan_izin';
            }
            const map = {
                izin_sakit_baru: '/?nav=div_kesehatan_izin',
                izin_pulang_keluarga_baru: '/?page=pimpinan_acc_pulang',
                izin_pulang_baru: '/?page=pimpinan_acc_pulang',
                telat_reminder: '/?page=pimpinan_acc_pulang',
                izin_pulang_sakit_baru: '/?page=div_keamanan_izin',
                izin_status_update: '/?nav=murobbi_izin',
                izin_dihapus: '/?nav=murobbi_izin',
                stempel_izin: '/?nav=murobbi_izin',
                stempel_izin_selesai: '/?nav=murobbi_izin',
                izin_murobbi_baru: '/?nav=izin_murobbi',
                izin_murobbi_hasil: '/?nav=izin_murobbi',
                pengajuan_mutasi_murobbi: '/?nav=acc_mutasi_murobbi',
                pengajuan_mutasi_murobbi_hasil: '/?nav=beranda',
                pindah_kamar: '/?nav=ketua_acc_santri',
                pengajuan_santri_baru: '/?nav=ketua_acc_santri',
                pengurus_baru: '/?nav=admin_pengurus',
                takziran_fix: '/?nav=murobbi_pelanggaran',
                roan_baru: '/?nav=div_kebersihan_roan',
                roan_reminder: '/?nav=div_kebersihan_roan',
                kebersihan_temuan: '/?nav=div_kebersihan_nilai',
                sarpras_baru: '/?nav=div_sarpras',
                sarpras_status: '/?nav=div_sarpras',
                rubrik_baru: '/?nav=murobbi_penilaian',
                izin_telat_liburan: '/?nav=murobbi_izin'
            };
            return map[ev] || '/';
        };
        const targetUrl = resolveDefaultNotifUrl(payload);

        const accessToken = await getGoogleAccessToken(serviceAccount);

        if (payload.testToken) {
            const result = await sendSingleFcmMessage(projectId, accessToken, payload.testToken, title, body, dedupId, targetUrl);
            return res.status(result.ok ? 200 : 500).json({
                sent: result.ok ? 1 : 0,
                error: result.ok ? null : (result.error || 'Token ditolak oleh FCM.')
            });
        }

        const [{ docs, error: firestoreErr }, notifSettings] = await Promise.all([
            fetchPengurusDocsCached(projectId, accessToken, payload.eventType === 'test_notif'),
            fetchNotifSettingsCached(projectId, accessToken)
        ]);

        const targetTokens = new Set();
        const tokenOwners = new Map();
        docs.forEach(docItem => {
            const fields = docItem.fields || {};
            if (isRecipientEligible(fields, payload, notifSettings)) {
                extractFirestoreTokens(fields.fcmTokens).forEach(t => {
                    targetTokens.add(t);
                    if (docItem.name) {
                        if (!tokenOwners.has(t)) tokenOwners.set(t, []);
                        tokenOwners.get(t).push(docItem);
                    }
                });
            }
        });

        let sentCount = 0;
        const fcmErrors = [];
        const deadTokensByDoc = new Map();
        for (const token of targetTokens) {
            const result = await sendSingleFcmMessage(projectId, accessToken, token, title, body, dedupId, targetUrl);
            if (result.ok) {
                sentCount++;
            } else {
                const errStr = String(result.error || '');
                if (fcmErrors.length < 2) fcmErrors.push(errStr);
                if (errStr.includes('UNREGISTERED') || errStr.includes('NOT_FOUND')) {
                    const owners = tokenOwners.get(token) || [];
                    owners.forEach(docItem => {
                        if (!deadTokensByDoc.has(docItem.name)) {
                            deadTokensByDoc.set(docItem.name, { docItem, dead: new Set() });
                        }
                        deadTokensByDoc.get(docItem.name).dead.add(token);
                    });
                }
            }
        }

        // Bersihkan token mati dari dokumen pengurus secara best-effort agar tidak terus gagal
        if (deadTokensByDoc.size > 0) {
            await Promise.allSettled(Array.from(deadTokensByDoc.entries()).map(async ([docName, { docItem, dead }]) => {
                const remaining = extractFirestoreTokens(docItem.fields?.fcmTokens).filter(t => !dead.has(t));
                const patchUrl = `https://firestore.googleapis.com/v1/${docName}?updateMask.fieldPaths=fcmTokens`;
                await fetch(patchUrl, {
                    method: 'PATCH',
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        fields: {
                            fcmTokens: {
                                arrayValue: {
                                    values: remaining.map(t => ({ stringValue: t }))
                                }
                            }
                        }
                    })
                });
            }));
            delete pengurusCacheByProject[projectId];
        }

        return res.status(200).json({
            ok: true,
            sent: sentCount,
            cleanedTokens: deadTokensByDoc.size > 0 ? deadTokensByDoc.size : undefined,
            debug: sentCount === 0 ? { projectId, docCount: docs.length, tokenCount: targetTokens.size, firestoreError: firestoreErr, fcmErrors } : undefined
        });
    } catch (err) {
        console.error('Error send-push Vercel:', err);
        return res.status(500).json({ error: err.message });
    }
};

// Dipakai ulang oleh api/cron-telat.js (tanpa duplikasi logika penerima)
module.exports.helpers = {
    getGoogleAccessToken,
    fetchPengurusDocsCached,
    isRecipientEligible,
    resolveEventConfig,
    fetchNotifSettingsCached,
    extractFirestoreTokens,
    sendSingleFcmMessage,
    norm,
    normSektor
};
