const crypto = require('crypto');

function base64UrlEncode(input) {
    const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
    return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(str) {
    const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
    return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

async function verifyFirebaseIdToken(idToken) {
    const parts = String(idToken || '').split('.');
    if (parts.length !== 3) throw new Error('Format token tidak valid.');

    const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8'));
    const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8'));

    if (!header.kid || header.alg !== 'RS256') {
        throw new Error('Header token tidak didukung.');
    }
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now) {
        throw new Error('Sesi login SIMA sudah kedaluwarsa, silakan login ulang.');
    }
    if (!payload.email || !payload.email_verified) {
        throw new Error('Email Google belum terverifikasi.');
    }

    const certsRes = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
    const certs = await certsRes.json();
    const cert = certs[header.kid];
    if (!cert) throw new Error('Sertifikat Google tidak ditemukan.');

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    const valid = verifier.verify(cert, base64UrlDecode(parts[2]));
    if (!valid) throw new Error('Tanda tangan token tidak valid.');

    return payload;
}

async function getGoogleAccessToken(serviceAccount) {
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claim = base64UrlEncode(JSON.stringify({
        iss: serviceAccount.client_email,
        scope: 'https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/cloud-platform',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600
    }));
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${header}.${claim}`);
    const signature = base64UrlEncode(signer.sign(serviceAccount.private_key));

    const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: `${header}.${claim}.${signature}`
        })
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
        throw new Error(data.error_description || 'Gagal mendapatkan access token Google.');
    }
    return data.access_token;
}

function createFirebaseCustomToken(serviceAccount, uid) {
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64UrlEncode(JSON.stringify({
        iss: serviceAccount.client_email,
        sub: serviceAccount.client_email,
        aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
        iat: now,
        exp: now + 3600,
        uid
    }));
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${header}.${payload}`);
    const signature = base64UrlEncode(signer.sign(serviceAccount.private_key));
    return `${header}.${payload}.${signature}`;
}

module.exports = async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

    if (req.method === 'OPTIONS') return res.status(200).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

    try {
        const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT;
        if (!rawSa) {
            return res.status(500).json({ error: 'FIREBASE_SERVICE_ACCOUNT belum diisi di Vercel.' });
        }

        const serviceAccount = JSON.parse(rawSa);
        const projectId = serviceAccount.project_id;
        const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
        if (!body.idToken) {
            return res.status(400).json({ error: 'idToken wajib dikirim.' });
        }

        const tokenPayload = await verifyFirebaseIdToken(body.idToken);
        const email = String(tokenPayload.email).toLowerCase();
        const accessToken = await getGoogleAccessToken(serviceAccount);

        const lookupRes = await fetch(
            `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:lookup`,
            {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email: [email] })
            }
        );
        const lookupData = await lookupRes.json();
        let uid = lookupData?.users?.[0]?.localId;

        if (!uid) {
            const createRes = await fetch(
                `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts`,
                {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        email,
                        emailVerified: true,
                        displayName: tokenPayload.name || email.split('@')[0]
                    })
                }
            );
            const createData = await createRes.json();
            uid = createData?.localId;
            if (!uid) {
                throw new Error(createData?.error?.message || 'Gagal menyiapkan akun SSO.');
            }
        }

        const customToken = createFirebaseCustomToken(serviceAccount, uid);
        return res.status(200).json({ ok: true, customToken });
    } catch (err) {
        return res.status(401).json({ error: err.message });
    }
};
