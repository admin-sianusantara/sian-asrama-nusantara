// Vercel Serverless Function: Akses Lintas Asrama (Kebersihan Silang & Sarpras SIAN <-> SIAP)
const crypto = require('crypto');

const PROJECT_IDS = {
    SIAN: 'sian-asrama-nusantara',
    SIAP: 'siap-asrama-putra'
};

function getServiceAccount(target) {
    const raw = target === 'SIAP'
        ? (process.env.FIREBASE_SERVICE_ACCOUNT_SIAP || process.env.FIREBASE_SERVICE_ACCOUNT)
        : (process.env.FIREBASE_SERVICE_ACCOUNT_SIAN || process.env.FIREBASE_SERVICE_ACCOUNT);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return null;
    }
}

async function getAccessToken(sa) {
    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claim = Buffer.from(JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600
    })).toString('base64url');
    const sign = crypto.createSign('RSA-SHA256');
    sign.update(`${header}.${claim}`);
    const sig = sign.sign(sa.private_key, 'base64url');
    const jwt = `${header}.${claim}.${sig}`;

    const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`
    });
    const d = await r.json();
    if (!r.ok || !d.access_token) throw new Error('Gagal mendapatkan access token Firebase.');
    return d.access_token;
}

function fromFsValue(v) {
    if (!v) return null;
    if (v.stringValue !== undefined) return v.stringValue;
    if (v.integerValue !== undefined) return Number(v.integerValue);
    if (v.doubleValue !== undefined) return Number(v.doubleValue);
    if (v.booleanValue !== undefined) return Boolean(v.booleanValue);
    if (v.arrayValue !== undefined) return (v.arrayValue.values || []).map(fromFsValue);
    if (v.mapValue !== undefined) {
        const obj = {};
        for (const [k, val] of Object.entries(v.mapValue.fields || {})) obj[k] = fromFsValue(val);
        return obj;
    }
    return null;
}

function toFsValue(val) {
    if (val === null || val === undefined) return { nullValue: null };
    if (typeof val === 'boolean') return { booleanValue: val };
    if (typeof val === 'number') return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    if (typeof val === 'string') return { stringValue: val };
    if (Array.isArray(val)) return { arrayValue: { values: val.map(toFsValue) } };
    if (typeof val === 'object') {
        const fields = {};
        for (const [k, v] of Object.entries(val)) {
            if (v !== undefined) fields[k] = toFsValue(v);
        }
        return { mapValue: { fields } };
    }
    return { stringValue: String(val) };
}

function docToObj(doc) {
    const id = String(doc.name || '').split('/').pop();
    const out = { id };
    for (const [k, v] of Object.entries(doc.fields || {})) {
        out[k] = fromFsValue(v);
    }
    return out;
}

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const authHeader = String(req.headers.authorization || '');
        const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        if (!idToken) return res.status(401).json({ error: 'Unauthorized: Token tidak ditemukan.' });

        const { action, targetAsrama, apiKey, payload } = req.body || {};
        const target = targetAsrama === 'SIAP' ? 'SIAP' : 'SIAN';
        const projectId = PROJECT_IDS[target];

        // Verifikasi token pemanggil pada proyek asalnya
        if (!apiKey) return res.status(400).json({ error: 'API Key asal wajib disertakan.' });
        const lookupRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken })
        });
        const lookupData = await lookupRes.json();
        if (!lookupRes.ok || !lookupData?.users?.[0]?.email) {
            return res.status(401).json({ error: 'Sesi login tidak valid.' });
        }

        const sa = getServiceAccount(target);
        if (!sa || (sa.project_id && sa.project_id !== projectId)) {
            return res.status(400).json({
                error: `Kredensial server untuk ${target} belum dikonfigurasi.`
            });
        }

        const accessToken = await getAccessToken(sa);
        const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

        if (action === 'list_kamar') {
            const r = await fetch(`${baseUrl}/kamar?pageSize=300`, {
                headers: { Authorization: `Bearer ${accessToken}` }
            });
            const d = await r.json();
            if (!r.ok) throw new Error(d?.error?.message || 'Gagal memuat daftar kamar.');
            const list = (d.documents || []).map(docToObj);
            return res.status(200).json({ ok: true, kamar: list });
        }

        if (action === 'save_kebersihan') {
            const fields = {};
            for (const [k, v] of Object.entries(payload || {})) {
                if (v !== undefined) fields[k] = toFsValue(v);
            }
            const r = await fetch(`${baseUrl}/kebersihan_nilai`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ fields })
            });
            const d = await r.json();
            if (!r.ok) throw new Error(d?.error?.message || 'Gagal menyimpan penilaian.');
            return res.status(200).json({ ok: true, id: String(d.name || '').split('/').pop() });
        }

        if (action === 'list_sarpras') {
            const r = await fetch(`${baseUrl}/sarpras_laporan?pageSize=200`, {
                headers: { Authorization: `Bearer ${accessToken}` }
            });
            const d = await r.json();
            if (!r.ok) throw new Error(d?.error?.message || 'Gagal memuat laporan sarpras.');
            const list = (d.documents || []).map(docToObj).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
            return res.status(200).json({ ok: true, list });
        }

        if (action === 'update_sarpras') {
            const { docId, updates } = payload || {};
            if (!docId || !updates) return res.status(400).json({ error: 'docId dan updates wajib diisi.' });
            const fields = {};
            const maskParams = [];
            for (const [k, v] of Object.entries(updates)) {
                if (v !== undefined) {
                    fields[k] = toFsValue(v);
                    maskParams.push(`updateMask.fieldPaths=${encodeURIComponent(k)}`);
                }
            }
            const r = await fetch(`${baseUrl}/sarpras_laporan/${encodeURIComponent(docId)}?${maskParams.join('&')}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ fields })
            });
            const d = await r.json();
            if (!r.ok) throw new Error(d?.error?.message || 'Gagal memperbarui status sarpras.');
            return res.status(200).json({ ok: true });
        }

        if (action === 'search_santri') {
            const q = String(payload?.query || '').trim().toLowerCase();
            if (q.length < 2) return res.status(200).json({ ok: true, list: [] });
const crossSearchCache = {};
const CROSS_CACHE_TTL_MS = 5 * 60 * 1000;

            const cacheKey = `${targetEnv}_${baseUrl}`;
            let cached = crossSearchCache[cacheKey];
            if (!cached || (Date.now() - cached.ts) > CROSS_CACHE_TTL_MS) {
                const [r, rp] = await Promise.all([
                    fetch(`${baseUrl}/santri?pageSize=500`, { headers: { Authorization: `Bearer ${accessToken}` } }),
                    fetch(`${baseUrl}/pengurus?pageSize=200`, { headers: { Authorization: `Bearer ${accessToken}` } })
                ]);
                const d = await r.json();
                if (!r.ok) throw new Error(d?.error?.message || 'Gagal mencari santri.');
                const dp = await rp.json().catch(() => ({}));
                cached = { ts: Date.now(), santriDocs: (d.documents || []).map(docToObj), pengurusDocs: (dp.documents || []).map(docToObj) };
                crossSearchCache[cacheKey] = cached;
            }
            const santriList = cached.santriDocs;
            const pengurusList = cached.pengurusDocs;
            const murobbiByKamar = {};
            pengurusList.forEach((p) => {
                const km = String(p.kamar || '').trim().toLowerCase();
                if (km && km !== 'semua kamar' && !murobbiByKamar[km]) {
                    const rawWa = String(p.no_wa || p.noHp || p.wa || p.telepon || '').replace(/\D/g, '');
                    const wa = !rawWa ? '' : (rawWa.startsWith('0') ? '62' + rawWa.slice(1) : rawWa);
                    murobbiByKamar[km] = { nama: p.nama || '-', wa };
                }
            });
            const list = santriList.filter((s) => {
                const hay = `${s.nama || ''} ${s.kamar || ''} ${s.sektor || ''} ${s.kelas || ''}`.toLowerCase();
                return hay.includes(q);
            }).slice(0, 20).map((s) => {
                const mur = murobbiByKamar[String(s.kamar || '').trim().toLowerCase()] || {};
                return {
                    id: s.id,
                    nama: s.nama || '-',
                    kamar: s.kamar || '-',
                    sektor: s.sektor || '-',
                    kelas: s.kelas || '-',
                    status: s.status || 'Aktif',
                    murobbiNama: mur.nama || s.murobbi || '-',
                    murobbiWa: mur.wa || ''
                };
            });
            return res.status(200).json({ ok: true, list });
        }

        return res.status(400).json({ error: 'Action tidak dikenali.' });
    } catch (err) {
        return res.status(500).json({ error: err.message || 'Internal server error' });
    }
};
