// =========================================================================
// CRON HARIAN: Pengingat santri lewat batas kembali tapi belum ditandai kembali
// -------------------------------------------------------------------------
// Dijalankan Vercel Cron 1x sehari (lihat vercel.json). Hemat kuota Spark:
//  - Izin pulang: hanya query `perizinan` dengan rentang `kembali` 14 hari
//    terakhir (index single-field otomatis, tanpa composite index).
//  - Liburan: `santri` hanya di-query jika ada libur yang selesai <= 7 hari lalu.
//  - Token pengurus memakai cache dari send-push. Tidak ada write sama sekali.
//  - 1 notifikasi per kamar (bukan per santri).
// =========================================================================
const {
    getGoogleAccessToken,
    fetchPengurusDocsCached,
    fetchNotifSettingsCached,
    resolveEventConfig,
    isRecipientEligible,
    extractFirestoreTokens,
    sendSingleFcmMessage,
    norm,
    normSektor
} = require('./send-push').helpers;

const DEFAULT_BATAS_JAM_KEMBALI = '22:00';
const WINDOW_IZIN_HARI = 14;
const WINDOW_LIBUR_HARI = 7;

function decodeValue(v) {
    if (!v || typeof v !== 'object') return null;
    if ('stringValue' in v) return v.stringValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return v.doubleValue;
    if ('nullValue' in v) return null;
    if ('timestampValue' in v) return v.timestampValue;
    if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue);
    return null;
}

function decodeFields(fields) {
    const out = {};
    Object.keys(fields || {}).forEach(k => { out[k] = decodeValue(fields[k]); });
    return out;
}

function isoMinusDays(iso, days) {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - days);
    return d.toISOString().slice(0, 10);
}

async function runQuery(projectId, accessToken, structuredQuery) {
    const res = await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery`,
        {
            method: 'POST',
            headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ structuredQuery })
        }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(JSON.stringify(data).slice(0, 300));
    return (Array.isArray(data) ? data : [])
        .filter(r => r.document)
        .map(r => ({ id: r.document.name.split('/').pop(), ...decodeFields(r.document.fields) }));
}

async function listCollection(projectId, accessToken, col) {
    const res = await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${col}?pageSize=300`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const data = await res.json();
    return (data.documents || []).map(d => ({ id: d.name.split('/').pop(), ...decodeFields(d.fields) }));
}

function isIzinPulangAktif(p) {
    const jenis = norm(p.jenis);
    if (jenis === 'sakit' || jenis === 'kegiatan' || jenis === 'telat_liburan') return false;
    return p.status === 'disetujui' && !p.sudahKembali;
}

module.exports = async (req, res) => {
    // Hanya Vercel Cron (atau pemanggil yang tahu CRON_SECRET)
    const secret = process.env.CRON_SECRET;
    const auth = req.headers.authorization || '';
    const ua = String(req.headers['user-agent'] || '');
    if (secret ? auth !== `Bearer ${secret}` : !ua.includes('vercel-cron')) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    // SIMA hanya membaca data; pengingat dikirim dari deployment SIAN & SIAP saja
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    if (host.includes('simasrama')) {
        return res.status(200).json({ skipped: 'sima' });
    }

    try {
        const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT;
        if (!rawSa) return res.status(200).json({ skipped: 'no service account' });
        const serviceAccount = JSON.parse(rawSa);
        const projectId = serviceAccount.project_id;
        const accessToken = await getGoogleAccessToken(serviceAccount);
        const notifSettings = await fetchNotifSettingsCached(projectId, accessToken);
        const reminderCfg = resolveEventConfig('telat_reminder', notifSettings);
        if (!reminderCfg || !reminderCfg.enabled) {
            return res.status(200).json({ ok: true, skipped: 'disabled' });
        }

        const nowWib = new Date(Date.now() + 7 * 3600 * 1000);
        const today = nowWib.toISOString().slice(0, 10);
        const jamNow = nowWib.toISOString().slice(11, 16);

        // key "sektor||kamar" -> { sektor, kamar, nama: [] }
        const groups = new Map();
        const addToGroup = (sektor, kamar, label) => {
            if (!kamar) return;
            const key = `${normSektor(sektor)}||${norm(kamar)}`;
            if (!groups.has(key)) groups.set(key, { sektor, kamar, nama: [] });
            groups.get(key).nama.push(label);
        };

        // 1) Izin pulang yang lewat batas (tanggal + jam)
        const izinList = await runQuery(projectId, accessToken, {
            from: [{ collectionId: 'perizinan' }],
            where: {
                compositeFilter: {
                    op: 'AND',
                    filters: [
                        { fieldFilter: { field: { fieldPath: 'kembali' }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: isoMinusDays(today, WINDOW_IZIN_HARI) } } },
                        { fieldFilter: { field: { fieldPath: 'kembali' }, op: 'LESS_THAN_OR_EQUAL', value: { stringValue: today } } }
                    ]
                }
            }
        });
        const izinSantriIds = new Set();
        izinList.filter(isIzinPulangAktif).forEach(p => {
            const batasJam = p.batasJamKembali || DEFAULT_BATAS_JAM_KEMBALI;
            const lewat = p.kembali < today || (p.kembali === today && jamNow > batasJam);
            if (!lewat) return;
            if (p.santriId) izinSantriIds.add(p.santriId);
            addToGroup(p.sektor, p.kamar, `${p.santriNama || '-'} (izin pulang, batas ${p.kembali} ${batasJam})`);
        });

        // 2) Pulangan liburan: hanya jika ada libur yang baru selesai
        const kalender = await listCollection(projectId, accessToken, 'kalender_akademik');
        const liburSelesai = kalender
            .filter(k => k.jenis === 'libur' && k.tanggalSelesai && k.tanggalSelesai < today
                && k.tanggalSelesai >= isoMinusDays(today, WINDOW_LIBUR_HARI))
            .sort((a, b) => String(b.tanggalSelesai).localeCompare(String(a.tanggalSelesai)))[0];

        if (liburSelesai) {
            const [pulang, izinTelat] = await Promise.all(['P', 'Izin Telat Kembali'].map(st => runQuery(projectId, accessToken, {
                from: [{ collectionId: 'santri' }],
                where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: st } } }
            })));
            pulang.forEach(s => {
                if (izinSantriIds.has(s.id)) return; // sudah tercakup dari izin pulang
                addToGroup(s.sektor, s.kamar, `${s.nama || '-'} (belum kembali pasca ${liburSelesai.judul || 'libur'})`);
            });
            izinTelat.forEach(s => {
                const janji = s.izinTelatKembali && s.izinTelatKembali.tanggalKembali;
                if (janji && janji >= today) return; // masih dalam janji izin telat
                addToGroup(s.sektor, s.kamar, `${s.nama || '-'} (lewat janji izin telat${janji ? ' ' + janji : ''})`);
            });
        }

        if (groups.size === 0) return res.status(200).json({ ok: true, groups: 0, sent: 0 });

        const { docs } = await fetchPengurusDocsCached(projectId, accessToken);
        let sent = 0;
        for (const g of groups.values()) {
            const payload = { eventType: 'telat_reminder', sektor: g.sektor, kamar: g.kamar };
            const tokens = new Set();
            docs.forEach(d => {
                const f = d.fields || {};
                if (isRecipientEligible(f, payload, notifSettings)) extractFirestoreTokens(f.fcmTokens).forEach(t => tokens.add(t));
            });
            if (tokens.size === 0) continue;
            const daftar = g.nama.slice(0, 5).join(', ') + (g.nama.length > 5 ? `, +${g.nama.length - 5} lainnya` : '');
            const title = `Pengingat · ${g.nama.length} Santri Belum Kembali`;
            const body = `Kamar ${g.kamar}: ${daftar}. Tandai "Sudah Kembali" jika santri sudah tiba.`;
            for (const t of tokens) {
                const r = await sendSingleFcmMessage(projectId, accessToken, t, title, body, `telat_reminder_${today}_${g.kamar}`, '/?page=pimpinan_acc_pulang');
                if (r.ok) sent++;
            }
        }
        return res.status(200).json({ ok: true, groups: groups.size, sent });
    } catch (err) {
        console.error('cron-telat error:', err);
        return res.status(500).json({ error: err.message });
    }
};
