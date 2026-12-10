// Vercel Serverless Function: Buat akun Email/Password SIMA di SIAN & SIAP sekaligus
// Aman karena tidak menimpa sesi login Admin di browser.

const PRIMARY_ADMIN_EMAILS = new Set(['admin.sianusantara@gmail.com', 'mryamin3@gmail.com']);

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const authHeader = String(req.headers.authorization || '');
        const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
        if (!idToken) {
            return res.status(401).json({ error: 'Unauthorized: Token tidak ditemukan.' });
        }

        const { email, password, sianApiKey, siapApiKey } = req.body || {};
        const cleanEmail = String(email || '').trim().toLowerCase();
        const cleanPass = String(password || '');

        if (!cleanEmail || !cleanEmail.includes('@')) {
            return res.status(400).json({ error: 'Format email tidak valid.' });
        }
        if (cleanPass.length < 6) {
            return res.status(400).json({ error: 'Password minimal 6 karakter.' });
        }
        if (!sianApiKey || !siapApiKey) {
            return res.status(400).json({ error: 'Konfigurasi API Key SIAN/SIAP tidak lengkap.' });
        }

        // Verifikasi token pemanggil via Firebase Auth lookup
        const lookupRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(sianApiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken })
        });
        const lookupData = await lookupRes.json();
        const callerEmail = String(lookupData?.users?.[0]?.email || '').toLowerCase().trim();
        if (!lookupRes.ok || !PRIMARY_ADMIN_EMAILS.has(callerEmail)) {
            return res.status(403).json({ error: 'Forbidden: Hanya Admin Utama yang dapat membuat akun.' });
        }

        const createInProject = async (apiKey, label) => {
            const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: cleanEmail, password: cleanPass, returnSecureToken: false })
            });
            const d = await r.json();
            if (r.ok) return { ok: true, status: 'created' };
            const msg = String(d?.error?.message || '');
            if (msg.includes('EMAIL_EXISTS')) {
                return { ok: true, status: 'already_exists' };
            }
            return { ok: false, error: `${label}: ${msg || 'Gagal membuat akun'}` };
        };

        const [resSian, resSiap] = await Promise.all([
            createInProject(sianApiKey, 'SIAN'),
            createInProject(siapApiKey, 'SIAP')
        ]);

        if (!resSian.ok || !resSiap.ok) {
            return res.status(400).json({
                error: [resSian.error, resSiap.error].filter(Boolean).join(' | ')
            });
        }

        return res.status(200).json({
            ok: true,
            sian: resSian.status,
            siap: resSiap.status
        });
    } catch (err) {
        return res.status(500).json({ error: err.message || 'Internal server error' });
    }
};
