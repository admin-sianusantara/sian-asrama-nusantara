// Service Worker SIAN · Sistem Informasi Asrama Nusantara
const CACHE_NAME = 'sian-pwa-v7';

self.addEventListener('install', (event) => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

// Menangani push notification dari server (FCM HTTP v1 & Web Push)
self.addEventListener('push', (event) => {
    const isSiap = self.location && self.location.hostname && self.location.hostname.includes('siaputra');
    const appShort = isSiap ? 'SIAP' : 'SIAN';
    let title = `${appShort} · Pemberitahuan Baru`;
    let body = `Ada pembaruan data perizinan atau kamar di ${appShort}.`;
    let targetPage = '';
    let targetUrl = '/';
    try {
        if (event.data) {
            const raw = event.data.json();
            title = raw?.notification?.title || raw?.data?.title || raw?.title || title;
            body = raw?.notification?.body || raw?.data?.body || raw?.body || body;
            targetPage = raw?.data?.page || '';
            targetUrl = raw?.data?.url || raw?.fcmOptions?.link || (targetPage ? `/?page=${targetPage}` : '/');
            if (!targetPage && targetUrl) {
                const m = String(targetUrl).match(/[?&](?:page|nav)=([^&]+)/);
                if (m) targetPage = decodeURIComponent(m[1]);
            }
        }
    } catch (_) {
        if (event.data) body = event.data.text();
    }
    event.waitUntil(
        self.registration.showNotification(title, {
            body,
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            // Pola getar kuat & berulang agar terasa jelas di saku HP (500ms getar, 200ms jeda, berulang 3x)
            vibrate: [500, 200, 500, 200, 500],
            requireInteraction: true,
            tag: 'sian-push-' + Date.now(),
            data: { page: targetPage, url: targetUrl }
        })
    );
});

// Jika browser merotasi langganan push di latar belakang, beri tahu tab aktif untuk menyegarkan token FCM
self.addEventListener('pushsubscriptionchange', (event) => {
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            clientList.forEach((client) => {
                try { client.postMessage({ type: 'FCM_SUBSCRIPTION_CHANGED' }); } catch (_) {}
            });
        })
    );
});

// Membuka / memfokuskan aplikasi saat notifikasi di panel atas HP diketuk
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const d = event.notification.data || {};
    let targetPage = d.page || '';
    let targetUrl = d.url || (targetPage ? `/?page=${targetPage}` : '/');
    if (!targetPage && targetUrl) {
        const m = String(targetUrl).match(/[?&](?:page|nav)=([^&]+)/);
        if (m) targetPage = decodeURIComponent(m[1]);
    }
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
            for (const client of clientList) {
                if ('focus' in client) {
                    try {
                        client.postMessage({ type: 'NAVIGATE_FROM_NOTIF', page: targetPage, url: targetUrl });
                    } catch (_) {}
                    try {
                        await client.focus();
                    } catch (_) {}
                    if ('navigate' in client && targetUrl && targetUrl !== '/' && client.url !== new URL(targetUrl, self.location.origin).href) {
                        try { await client.navigate(targetUrl); } catch (_) {}
                    }
                    return;
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
        })
    );
});
