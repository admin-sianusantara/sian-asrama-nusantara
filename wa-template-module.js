// =========================================================================
// MODUL PUSAT FORMAT PESAN WHATSAPP (wa-template-module.js)
// 100% Sinkron 1-on-1 dengan seluruh tombol Share/Rekap WA nyata di aplikasi.
// 1 dokumen Firestore (settings/wa_templates via getDoc 1x + cache localStorage).
// =========================================================================
(function () {
    const isSiapEnv = () => (typeof window !== 'undefined' && window.location && window.location.hostname.includes('siaputra'));
    const getDefaultFooter = () => isSiapEnv()
        ? '_Dikirim melalui SIAP · Asrama Putra_'
        : '_Dikirim melalui SIAN · Asrama Nusantara_';
    const LS_KEY = () => isSiapEnv() ? 'siap_wa_templates_v2' : 'sian_wa_templates_v2';

    const CATEGORIES = ['Semua', 'Presensi', 'Perizinan', 'Keamanan & Sitaan', 'Kebersihan & Kegiatan'];

    const CATEGORY_COLORS = {
        'Presensi': {
            tabActive: 'bg-emerald-600 border-emerald-400 text-white',
            badge: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
            borderL: 'border-l-4 border-l-emerald-500'
        },
        'Perizinan': {
            tabActive: 'bg-sky-600 border-sky-400 text-white',
            badge: 'bg-sky-500/15 border-sky-500/35 text-sky-300',
            borderL: 'border-l-4 border-l-sky-500'
        },
        'Keamanan & Sitaan': {
            tabActive: 'bg-purple-600 border-purple-400 text-white',
            badge: 'bg-purple-500/15 border-purple-500/35 text-purple-300',
            borderL: 'border-l-4 border-l-purple-500'
        },
        'Kebersihan & Kegiatan': {
            tabActive: 'bg-teal-600 border-teal-400 text-white',
            badge: 'bg-teal-500/15 border-teal-500/35 text-teal-300',
            borderL: 'border-l-4 border-l-teal-500'
        },
        'Umum': {
            tabActive: 'bg-amber-500 border-amber-300 text-slate-950',
            badge: 'bg-amber-500/15 border-amber-500/35 text-amber-300',
            borderL: 'border-l-4 border-l-amber-500'
        }
    };

    function getCatStyle(kat) {
        const k = String(kat || '').trim();
        if (CATEGORY_COLORS[k]) return CATEGORY_COLORS[k];
        const low = k.toLowerCase();
        if (low.includes('presensi')) return CATEGORY_COLORS['Presensi'];
        if (low.includes('izin') || low.includes('perizinan')) return CATEGORY_COLORS['Perizinan'];
        if (low.includes('keamanan') || low.includes('sitaan') || low.includes('pelanggaran')) return CATEGORY_COLORS['Keamanan & Sitaan'];
        if (low.includes('kebersihan') || low.includes('kegiatan') || low.includes('roan')) return CATEGORY_COLORS['Kebersihan & Kegiatan'];
        return CATEGORY_COLORS['Umum'];
    }

    // HANYA template yang 100% terhubung 1-on-1 ke tombol Share/Rekap WA nyata di aplikasi
    const DEFAULT_WA_TEMPLATES = {
        rekap_presensi_kamar: {
            id: 'rekap_presensi_kamar',
            kategori: 'Presensi',
            nama: 'Rekap Presensi Kamar',
            deskripsi: 'Dipakai tombol "Rekap WA" di halaman Presensi Kamar & Kegiatan.',
            variabel: ['{kamar}', '{tanggal}', '{kegiatan}', '{total}', '{hadir}', '{berhalangan}', '{daftar_berhalangan}', '{footer_asrama}'],
            contohData: {
                kamar: 'KUDUS',
                tanggal: 'Senin, 28 Des 2026',
                kegiatan: 'Jamaah Subuh',
                total: '20',
                hadir: '18',
                berhalangan: '2',
                daftar_berhalangan: '1. Ahmad Fauzi [S] - Demam\n2. Budi Santoso [P] - Acara keluarga'
            },
            template: `*LAPORAN PRESENSI KAMAR {kamar}*\nHari/Tanggal: {tanggal}\nKegiatan: {kegiatan}\nTotal Santri: {total} | Hadir: {hadir} | Berhalangan: {berhalangan}\n\n*Daftar Berhalangan:*\n{daftar_berhalangan}\n\n{footer_asrama}`
        },
        rekap_izin_sakit: {
            id: 'rekap_izin_sakit',
            kategori: 'Perizinan',
            nama: 'Rekap Izin Sakit',
            deskripsi: 'Dipakai tombol "Rekap WA" di halaman ACC & Rekap Izin Sakit (Divisi Kesehatan).',
            variabel: ['{tanggal}', '{total}', '{daftar_sakit}', '{footer_asrama}'],
            contohData: {
                tanggal: 'Senin, 28 Des 2026',
                total: '2',
                daftar_sakit: '1. Ahmad Fauzi (KUDUS) — Demam\n2. M. Rifqi (DEMAK) — Pusing'
            },
            template: `*REKAP IZIN SAKIT SANTRI*\nHari/Tanggal: {tanggal}\nTotal: *{total} santri*\n\n{daftar_sakit}\n\n{footer_asrama}`
        },
        tiket_telat_kembali: {
            id: 'tiket_telat_kembali',
            kategori: 'Perizinan',
            nama: 'Pesan Tiket Izin Telat Kembali (Walsan)',
            deskripsi: 'Dipakai tombol "Pesan Walsan" pada Izin Telat Kembali Liburan.',
            variabel: ['{nama_santri}', '{kamar}', '{kode_tiket}', '{rencana_kembali}', '{footer_asrama}'],
            contohData: {
                nama_santri: 'M. Rifqi Hakim',
                kamar: 'DEMAK',
                kode_tiket: 'NS-104',
                rencana_kembali: 'Rabu, 30 Des 2026'
            },
            template: `Assalamu'alaikum Wr. Wb.\nBerikut *Kode Tiket Izin Telat Kembali* ananda *{nama_santri}* ({kamar}):\n\n🎟️ Kode Tiket: *{kode_tiket}*\n📅 Rencana Kembali: {rencana_kembali}\n\nMohon kirimkan kode tiket ini ke Ustadz Udin (Kepala Asrama) saat konfirmasi alasan izin telat kembali melalui WhatsApp agar data langsung terverifikasi. Terima kasih.\n\n{footer_asrama}`
        },
        rekap_telat_takziran: {
            id: 'rekap_telat_takziran',
            kategori: 'Keamanan & Sitaan',
            nama: 'Rekap Catatan Telat & Calon Takziran',
            deskripsi: 'Dipakai tombol "Rekap WA" di halaman Catatan Telat / Alpa (Daftar Takziran & Keterlambatan Sektor).',
            variabel: ['{tanggal}', '{daftar_kamar}', '{footer_asrama}'],
            contohData: {
                tanggal: 'Senin, 28 Des 2026',
                daftar_kamar: '*Ust. Yamin (KUDUS)*\nTelat kegiatan\n1. Ahmad Fauzi — Istighfar 100✅\n\nTidak ikut kegiatan\n1. Zaki Akbar — Istighfar 200'
            },
            template: `*REKAP TELAT & TIDAK IKUT KEGIATAN*\nHari/Tanggal: {tanggal}\n\n{daftar_kamar}\n\n{footer_asrama}`
        },
        rekap_pelanggaran_keamanan: {
            id: 'rekap_pelanggaran_keamanan',
            kategori: 'Keamanan & Sitaan',
            nama: 'Rekap Pelanggaran & Takziran (Keamanan)',
            deskripsi: 'Dipakai tombol "Rekap WA" di halaman Pelanggaran & Takziran (Divisi Keamanan).',
            variabel: ['{tanggal}', '{total}', '{daftar_pelanggaran}', '{footer_asrama}'],
            contohData: {
                tanggal: 'Senin, 28 Des 2026',
                total: '1',
                daftar_pelanggaran: '1. Zaki Akbar (MADINAH) — Keluar tanpa izin • Takziran: Bersih lobi 3 hari'
            },
            template: `*REKAP PELANGGARAN & TAKZIRAN KEAMANAN*\nHari/Tanggal: {tanggal}\nTotal: *{total} catatan*\n\n{daftar_pelanggaran}\n\n{footer_asrama}`
        },
        jadwal_roan_satuan: {
            id: 'jadwal_roan_satuan',
            kategori: 'Kebersihan & Kegiatan',
            nama: 'Pemberitahuan Jadwal Piket Roan (Per Kamar)',
            deskripsi: 'Dipakai tombol "Share WA" pada masing-masing kartu di Jadwal & Piket Roan.',
            variabel: ['{kamar}', '{sektor}', '{murobbi}', '{tanggal}', '{jam_mulai}', '{zona}', '{instruksi}', '{footer_asrama}'],
            contohData: {
                kamar: 'KUDUS',
                sektor: 'NS Lt. 1 Selatan',
                murobbi: 'Ust. Yamin',
                tanggal: 'Selasa, 29 Des 2026',
                jam_mulai: '05:15 WIB',
                zona: 'Aula & Halaman Barat',
                instruksi: 'Wajib hadir tepat waktu dan membawa perlengkapan kebersihan.'
            },
            template: `🧹 *PEMBERITAHUAN JADWAL PIKET ROAN ASRAMA* 🧹\n\nKepada Yth. Murobbi & Santri:\n🏠 *Kamar Bertugas*: Kamar {kamar} ({sektor})\n👤 *Murobbi Kamar*: {murobbi}\n📅 *Hari/Tanggal*: {tanggal}\n⏰ *Waktu Mulai*: {jam_mulai}\n📍 *Zona / Area*: {zona}\n\n📝 *Instruksi / Arahan*:\n{instruksi}\n\nMohon Murobbi kamar dapat mengondisikan santri binaannya agar hadir tepat waktu. Terima kasih atas kerja samanya! 🙏\n\n{footer_asrama}`
        },
        jadwal_roan_harian: {
            id: 'jadwal_roan_harian',
            kategori: 'Kebersihan & Kegiatan',
            nama: 'Jadwal Piket Roan Harian (Semua Kamar)',
            deskripsi: 'Dipakai tombol "Share WA Harian" di halaman Jadwal & Piket Roan.',
            variabel: ['{tanggal}', '{daftar_tugas}', '{footer_asrama}'],
            contohData: {
                tanggal: 'Selasa, 29 Des 2026',
                daftar_tugas: '*[1] Kamar KUDUS (NS Lt. 1 Selatan)*\n  • Jam Mulai: 05:15 WIB\n  • Zona: Aula & Halaman Barat\n  • Murobbi: Ust. Yamin'
            },
            template: `🧹 *JADWAL PIKET ROAN ASRAMA* 🧹\n📅 *Hari/Tanggal*: {tanggal}\n\nBerikut pembagian tugas kamar yang bertugas:\n\n{daftar_tugas}\n\nMohon seluruh Murobbi kamar terkait dapat mengarahkan santri binaannya agar hadir tepat waktu. Terima kasih! 🙏\n\n{footer_asrama}`
        },
        rekap_kebersihan_kamar: {
            id: 'rekap_kebersihan_kamar',
            kategori: 'Kebersihan & Kegiatan',
            nama: 'Rekap Penilaian Kebersihan Kamar',
            deskripsi: 'Dipakai tombol "Rekap WA" di halaman Penilaian Kebersihan Kamar.',
            variabel: ['{tanggal}', '{sektor}', '{daftar_nilai}', '{footer_asrama}'],
            contohData: {
                tanggal: 'Senin, 28 Des 2026',
                sektor: 'NS Lt. 1 Selatan',
                daftar_nilai: '1. Kamar KUDUS — Skor 64/70\n2. Kamar DEMAK — Skor 60/70'
            },
            template: `*REKAP PENILAIAN KEBERSIHAN KAMAR*\nHari/Tanggal: {tanggal}\nSektor: {sektor}\n\n{daftar_nilai}\n\n{footer_asrama}`
        }
    };

    const waState = {
        loaded: false,
        loadingPromise: null,
        selectedCategory: 'Semua',
        linkMode: 'auto',
        footerGlobal: getDefaultFooter(),
        customTemplates: {}
    };

    function esc(v) {
        return typeof escapeHtml === 'function'
            ? escapeHtml(String(v ?? ''))
            : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function readLocalCache() {
        try {
            const raw = localStorage.getItem(LS_KEY());
            return raw ? JSON.parse(raw) : null;
        } catch (_) {
            return null;
        }
    }

    function writeLocalCache() {
        try {
            localStorage.setItem(LS_KEY(), JSON.stringify({
                linkMode: waState.linkMode,
                footerGlobal: waState.footerGlobal,
                customTemplates: waState.customTemplates,
                ts: Date.now()
            }));
        } catch (_) {}
    }

    async function loadWaTemplatesOnce(forceRefresh = false) {
        if (waState.loaded && !forceRefresh) return waState;
        if (waState.loadingPromise && !forceRefresh) return waState.loadingPromise;

        const cached = readLocalCache();
        if (cached && !forceRefresh) {
            if (cached.linkMode) waState.linkMode = cached.linkMode;
            if (typeof cached.footerGlobal === 'string' && cached.footerGlobal.trim()) waState.footerGlobal = cached.footerGlobal;
            if (cached.customTemplates && typeof cached.customTemplates === 'object') waState.customTemplates = { ...cached.customTemplates };
        }

        waState.loadingPromise = (async () => {
            try {
                if (window.FB?.db && window.FB?.getDoc && window.FB?.doc) {
                    const snap = await window.FB.getDoc(window.FB.doc(window.FB.db, 'settings', 'wa_templates'));
                    if (snap.exists()) {
                        const d = snap.data() || {};
                        if (d.linkMode) waState.linkMode = d.linkMode;
                        if (typeof d.footerGlobal === 'string' && d.footerGlobal.trim()) waState.footerGlobal = d.footerGlobal;
                        if (d.templates && typeof d.templates === 'object') {
                            // Hanya ambil key yang valid ada di DEFAULT_WA_TEMPLATES (abaikan key fiktif lama)
                            const clean = {};
                            Object.keys(DEFAULT_WA_TEMPLATES).forEach(k => {
                                if (typeof d.templates[k] === 'string' && d.templates[k].trim()) {
                                    clean[k] = d.templates[k];
                                }
                            });
                            waState.customTemplates = clean;
                        }
                        writeLocalCache();
                    }
                }
            } catch (e) {
                console.warn('loadWaTemplatesOnce fallback ke default:', e?.message || e);
            } finally {
                waState.loaded = true;
                waState.loadingPromise = null;
                if (typeof currentPage !== 'undefined' && currentPage === 'admin_wa_tpl' && typeof renderCurrentPage === 'function') {
                    renderCurrentPage();
                }
            }
            return waState;
        })();

        return waState.loadingPromise;
    }

    async function saveWaTemplatesDoc() {
        if (!window.FB?.db || !window.FB?.setDoc || !window.FB?.doc) {
            throw new Error('Koneksi Firestore belum siap.');
        }
        await window.FB.setDoc(
            window.FB.doc(window.FB.db, 'settings', 'wa_templates'),
            {
                linkMode: waState.linkMode,
                footerGlobal: waState.footerGlobal,
                templates: waState.customTemplates,
                updatedAt: new Date().toISOString()
            },
            { merge: true }
        );
        writeLocalCache();
    }

    function getActiveTemplateText(templateKey) {
        const custom = waState.customTemplates[templateKey];
        if (typeof custom === 'string' && custom.trim()) return custom;
        return DEFAULT_WA_TEMPLATES[templateKey]?.template || '';
    }

    function buildWaMessageFromRaw(rawTemplate, dataObj = {}) {
        let tpl = String(rawTemplate || '');
        const merged = {
            ...dataObj,
            footer_asrama: dataObj.footer_asrama !== undefined ? dataObj.footer_asrama : waState.footerGlobal
        };
        Object.keys(merged).forEach(k => {
            const cleanKey = k.replace(/^\{|\}$/g, '');
            const re = new RegExp(`\\{${cleanKey}\\}`, 'g');
            const val = merged[k];
            tpl = tpl.replace(re, (val === undefined || val === null || val === '') ? '-' : String(val));
        });
        tpl = tpl.replace(/\{[a-zA-Z0-9_]+\}/g, '-');
        return tpl;
    }

    function buildWaMessage(templateKey, dataObj = {}) {
        if (!waState.loaded) {
            const cached = readLocalCache();
            if (cached) {
                if (cached.linkMode) waState.linkMode = cached.linkMode;
                if (typeof cached.footerGlobal === 'string' && cached.footerGlobal.trim()) waState.footerGlobal = cached.footerGlobal;
                if (cached.customTemplates && typeof cached.customTemplates === 'object') waState.customTemplates = { ...cached.customTemplates };
            }
        }
        const tpl = getActiveTemplateText(templateKey);
        if (!tpl) return '';
        return buildWaMessageFromRaw(tpl, dataObj);
    }

    function normalizePhoneWa(phone) {
        let digits = String(phone || '').replace(/\D/g, '');
        if (!digits) return '';
        if (digits.startsWith('0')) digits = '62' + digits.slice(1);
        else if (digits.startsWith('8')) digits = '62' + digits;
        return digits;
    }

    function openWaLink(phoneOrEmpty, messageText) {
        const phone = normalizePhoneWa(phoneOrEmpty);
        const encoded = encodeURIComponent(String(messageText || ''));
        const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
        const useScheme = waState.linkMode === 'whatsapp_scheme' || (waState.linkMode === 'auto' && isMobile);

        if (useScheme) {
            const url = phone ? `whatsapp://send?phone=${phone}&text=${encoded}` : `whatsapp://send?text=${encoded}`;
            window.location.href = url;
        } else {
            const url = phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
            window.open(url, '_blank', 'noopener,noreferrer');
        }
    }

    function renderWaPreviewHtml(rawText) {
        let safe = esc(rawText || '');
        safe = safe.replace(/\*([^*\n]+)\*/g, '<strong class="font-extrabold text-white">$1</strong>');
        safe = safe.replace(/_([^_\n]+)_/g, '<em class="italic text-emerald-100/90">$1</em>');
        return safe.replace(/\n/g, '<br>');
    }

    let previewModalPhone = '';
    function copyTextFallback(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text).catch(() => {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); } catch (_) {}
                ta.remove();
            });
        }
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (_) {}
        ta.remove();
        return Promise.resolve();
    }

    function openWaPreviewModal(options = {}) {
        const title = options.title || 'Pratinjau Pesan WA';
        const message = String(options.message || '');
        previewModalPhone = String(options.phone || '');
        const kategori = options.kategori || 'Umum';
        const cs = getCatStyle(kategori);

        openModal(
            title,
            `
            <div class="space-y-3 overflow-x-hidden max-w-full">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="px-2.5 py-0.5 rounded-md border ${cs.badge} text-[10px] font-bold">${esc(kategori)}</span>
                    <div class="inline-flex p-0.5 rounded-lg bg-asrama-bg border border-asrama-border text-[11px] font-bold">
                        <button id="wa-prev-tab-chat" type="button" onclick="window.waTplMod.switchPreviewTab('chat')" class="px-2.5 py-1 rounded-md bg-emerald-600 text-white cursor-pointer">Pratinjau Chat</button>
                        <button id="wa-prev-tab-edit" type="button" onclick="window.waTplMod.switchPreviewTab('edit')" class="px-2.5 py-1 rounded-md text-slate-400 hover:text-white cursor-pointer">Edit Cepat</button>
                    </div>
                </div>

                <div id="wa-prev-pane-chat" class="p-3.5 rounded-2xl rounded-tl-sm bg-[#0b3d2e] border border-emerald-500/35 text-xs text-emerald-50 leading-relaxed break-words max-h-64 overflow-y-auto">
                    ${renderWaPreviewHtml(message)}
                </div>

                <div id="wa-prev-pane-edit" class="hidden space-y-1">
                    <textarea id="wa-prev-textarea" rows="8" oninput="window.waTplMod.syncPreviewBubble()" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs font-mono leading-relaxed">${esc(message)}</textarea>
                    <p class="text-[10px] text-slate-400">Anda bisa menambah catatan singkat sebelum menyalin atau mengirim ke WA.</p>
                </div>

                <div class="grid grid-cols-2 gap-2 pt-1">
                    <button type="button" onclick="window.waTplMod.copyPreviewMessage()" class="w-full py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                        <i class="ph-bold ph-copy text-sm"></i> Salin Pesan
                    </button>
                    <button type="button" onclick="window.waTplMod.sendPreviewViaWa()" class="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                        <i class="ph-bold ph-whatsapp-logo text-sm"></i> Kirim via WA
                    </button>
                </div>
            </div>
            `,
            `<button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Tutup</button>`
        );
    }

    function renderWaTemplateManager() {
        if (!waState.loaded) loadWaTemplatesOnce();

        const allKeys = Object.keys(DEFAULT_WA_TEMPLATES);
        const filteredKeys = allKeys.filter(k =>
            waState.selectedCategory === 'Semua' || DEFAULT_WA_TEMPLATES[k].kategori === waState.selectedCategory
        );

        return `
            <div class="space-y-5 overflow-x-hidden max-w-full">
                <div>
                    <h2 class="text-xl font-extrabold text-white flex items-center gap-2">
                        <i class="ph-bold ph-whatsapp-logo text-emerald-400"></i> Format Pesan WhatsApp
                    </h2>
                    <p class="text-xs text-slate-400 mt-0.5">Seluruh template di bawah ini terhubung langsung 1-on-1 ke tombol Share / Rekap WA di aplikasi.</p>
                </div>

                <div class="p-4 rounded-2xl bg-asrama-card border border-asrama-border space-y-3">
                    <h3 class="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                        <i class="ph-bold ph-sliders-horizontal"></i> Pengaturan Global WA
                    </h3>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div class="min-w-0">
                            <label class="block text-[11px] font-semibold text-slate-300 mb-1">Mode Link WA</label>
                            <select id="wa-global-mode" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                                <option value="auto" ${waState.linkMode === 'auto' ? 'selected' : ''}>Otomatis (HP: whatsapp://, Laptop: wa.me)</option>
                                <option value="whatsapp_scheme" ${waState.linkMode === 'whatsapp_scheme' ? 'selected' : ''}>Selalu whatsapp://send (Aplikasi WA)</option>
                                <option value="wa_me" ${waState.linkMode === 'wa_me' ? 'selected' : ''}>Selalu https://wa.me (Browser / WA Web)</option>
                            </select>
                        </div>
                        <div class="min-w-0">
                            <label class="block text-[11px] font-semibold text-slate-300 mb-1">Footer / Tanda Tangan Global (<code class="text-emerald-300">{footer_asrama}</code>)</label>
                            <input id="wa-global-footer" type="text" value="${esc(waState.footerGlobal)}" placeholder="Contoh: _Dikirim melalui SIAN · Asrama Nusantara_" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                        </div>
                    </div>
                    <div class="flex justify-end">
                        <button type="button" onclick="window.waTplMod.saveGlobalSettings()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                            <i class="ph-bold ph-floppy-disk"></i> Simpan Pengaturan Global
                        </button>
                    </div>
                </div>

                <div class="flex flex-wrap gap-1.5">
                    ${CATEGORIES.map(cat => {
                        const activeCls = cat === 'Semua'
                            ? 'bg-slate-200 border-white text-slate-950'
                            : getCatStyle(cat).tabActive;
                        return `
                            <button type="button" onclick="window.waTplMod.setCategory('${cat}')" class="px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${waState.selectedCategory === cat ? activeCls : 'bg-asrama-card border-asrama-border text-slate-300 hover:text-white'}">
                                ${esc(cat)}
                            </button>
                        `;
                    }).join('')}
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    ${filteredKeys.map(key => {
                        const def = DEFAULT_WA_TEMPLATES[key];
                        const cs = getCatStyle(def.kategori);
                        const isCustom = Boolean(waState.customTemplates[key] && waState.customTemplates[key].trim() && waState.customTemplates[key] !== def.template);
                        return `
                            <div class="p-4 rounded-2xl bg-asrama-card border border-asrama-border ${cs.borderL} flex flex-col justify-between gap-3">
                                <div class="space-y-1.5 min-w-0">
                                    <div class="flex items-center justify-between gap-2">
                                        <span class="px-2 py-0.5 rounded-md border ${cs.badge} text-[10px] font-bold">${esc(def.kategori)}</span>
                                        <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${isCustom ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300' : 'bg-slate-700/50 border border-slate-600 text-slate-300'}">${isCustom ? 'Custom' : 'Default'}</span>
                                    </div>
                                    <h4 class="text-sm font-extrabold text-white">${esc(def.nama)}</h4>
                                    <p class="text-[11px] text-slate-400 leading-relaxed">${esc(def.deskripsi)}</p>
                                </div>
                                <div class="flex items-center justify-between gap-2 pt-2 border-t border-asrama-border/70">
                                    <span class="text-[10px] text-slate-500 truncate">${def.variabel.length} variabel tersedia</span>
                                    <button type="button" onclick="window.waTplMod.openEditTemplate('${key}')" class="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0">
                                        <i class="ph-bold ph-pencil-simple"></i> Edit Format
                                    </button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    function openEditTemplate(key) {
        const def = DEFAULT_WA_TEMPLATES[key];
        if (!def) return;
        const currentText = getActiveTemplateText(key);
        const samplePreview = buildWaMessageFromRaw(currentText, def.contohData);

        openModal(
            `Edit Format: ${def.nama}`,
            `
            <div class="space-y-3.5 overflow-x-hidden max-w-full">
                <p class="text-[11px] text-slate-400">${esc(def.deskripsi)}</p>

                <div class="space-y-1.5">
                    <span class="text-[11px] font-bold text-sky-300 block">Klik variabel untuk menyisipkan ke posisi kursor:</span>
                    <div class="flex flex-wrap gap-1.5">
                        ${def.variabel.map(v => `
                            <button type="button" onclick="window.waTplMod.insertVar('${esc(v)}')" class="px-2 py-1 rounded-lg bg-asrama-bg hover:bg-sky-500/20 border border-asrama-border hover:border-sky-400 text-[11px] font-mono text-sky-200 cursor-pointer">
                                ${esc(v)}
                            </button>
                        `).join('')}
                    </div>
                </div>

                <div>
                    <label class="block text-[11px] font-bold text-slate-200 mb-1">Isi Template Pesan</label>
                    <textarea id="wa-tpl-editor-ta" rows="7" oninput="window.waTplMod.updateLivePreview('${key}')" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs font-mono leading-relaxed">${esc(currentText)}</textarea>
                </div>

                <div class="space-y-1.5">
                    <span class="text-[11px] font-bold text-emerald-300 block">Pratinjau Langsung (Gaya Chat WA):</span>
                    <div class="p-3.5 rounded-2xl rounded-tl-sm bg-[#0b3d2e] border border-emerald-500/35 text-xs text-emerald-50 leading-relaxed break-words" id="wa-tpl-live-preview">
                        ${renderWaPreviewHtml(samplePreview)}
                    </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button type="button" onclick="window.waTplMod.resetTemplate('${key}')" class="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-bold cursor-pointer">
                        Reset ke Default
                    </button>
                    <button type="button" onclick="window.waTplMod.testOpenWa('${key}')" class="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-xs font-bold flex items-center gap-1 cursor-pointer">
                        <i class="ph-bold ph-paper-plane-tilt"></i> Tes Buka di WA
                    </button>
                </div>
            </div>
            `,
            `
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Batal</button>
            <button type="button" onclick="window.waTplMod.saveTemplate('${key}')" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-bold cursor-pointer">Simpan Template</button>
            `
        );
    }

    window.DEFAULT_WA_TEMPLATES = DEFAULT_WA_TEMPLATES;
    window.loadWaTemplatesOnce = loadWaTemplatesOnce;
    window.buildWaMessage = buildWaMessage;
    window.openWaLink = openWaLink;
    window.renderWaTemplateManager = renderWaTemplateManager;
    window.openWaPreviewModal = openWaPreviewModal;

    window.waTplMod = {
        switchPreviewTab(mode) {
            const chatPane = document.getElementById('wa-prev-pane-chat');
            const editPane = document.getElementById('wa-prev-pane-edit');
            const tabChat = document.getElementById('wa-prev-tab-chat');
            const tabEdit = document.getElementById('wa-prev-tab-edit');
            if (!chatPane || !editPane) return;
            const isChat = mode === 'chat';
            chatPane.classList.toggle('hidden', !isChat);
            editPane.classList.toggle('hidden', isChat);
            if (tabChat) tabChat.className = isChat ? 'px-2.5 py-1 rounded-md bg-emerald-600 text-white cursor-pointer' : 'px-2.5 py-1 rounded-md text-slate-400 hover:text-white cursor-pointer';
            if (tabEdit) tabEdit.className = !isChat ? 'px-2.5 py-1 rounded-md bg-emerald-600 text-white cursor-pointer' : 'px-2.5 py-1 rounded-md text-slate-400 hover:text-white cursor-pointer';
            if (isChat) this.syncPreviewBubble();
        },
        syncPreviewBubble() {
            const ta = document.getElementById('wa-prev-textarea');
            const chatPane = document.getElementById('wa-prev-pane-chat');
            if (ta && chatPane) chatPane.innerHTML = renderWaPreviewHtml(ta.value);
        },
        async copyPreviewMessage() {
            const ta = document.getElementById('wa-prev-textarea');
            const txt = ta ? ta.value : '';
            await copyTextFallback(txt);
            showToast('Pesan berhasil disalin! Siap ditempel di WA.', 'success');
        },
        sendPreviewViaWa() {
            const ta = document.getElementById('wa-prev-textarea');
            const txt = ta ? ta.value : '';
            openWaLink(previewModalPhone, txt);
        },
        setCategory(cat) {
            waState.selectedCategory = cat;
            if (typeof renderCurrentPage === 'function') renderCurrentPage();
        },
        async saveGlobalSettings() {
            const mode = document.getElementById('wa-global-mode')?.value || 'auto';
            const footer = String(document.getElementById('wa-global-footer')?.value || '').trim() || getDefaultFooter();
            waState.linkMode = mode;
            waState.footerGlobal = footer;
            try {
                await saveWaTemplatesDoc();
                showToast('Pengaturan global WA berhasil disimpan.', 'success');
                if (typeof renderCurrentPage === 'function') renderCurrentPage();
            } catch (err) {
                showToast('Gagal menyimpan pengaturan WA: ' + (err.message || err), 'error');
            }
        },
        openEditTemplate,
        insertVar(varText) {
            const ta = document.getElementById('wa-tpl-editor-ta');
            if (!ta) return;
            const start = ta.selectionStart ?? ta.value.length;
            const end = ta.selectionEnd ?? ta.value.length;
            ta.value = ta.value.slice(0, start) + varText + ta.value.slice(end);
            ta.focus();
            ta.setSelectionRange(start + varText.length, start + varText.length);
            ta.dispatchEvent(new Event('input'));
        },
        updateLivePreview(key) {
            const ta = document.getElementById('wa-tpl-editor-ta');
            const prev = document.getElementById('wa-tpl-live-preview');
            const def = DEFAULT_WA_TEMPLATES[key];
            if (!ta || !prev || !def) return;
            const rendered = buildWaMessageFromRaw(ta.value, def.contohData);
            prev.innerHTML = renderWaPreviewHtml(rendered);
        },
        testOpenWa(key) {
            const ta = document.getElementById('wa-tpl-editor-ta');
            const def = DEFAULT_WA_TEMPLATES[key];
            if (!ta || !def) return;
            const previewText = buildWaMessageFromRaw(ta.value, def.contohData);
            openWaLink('', previewText);
        },
        async saveTemplate(key) {
            const ta = document.getElementById('wa-tpl-editor-ta');
            const val = String(ta?.value || '').trim();
            if (!val) {
                showToast('Isi template tidak boleh kosong.', 'error');
                return;
            }
            waState.customTemplates[key] = val;
            try {
                await saveWaTemplatesDoc();
                closeModal();
                showToast('Template WA berhasil disimpan.', 'success');
                if (typeof renderCurrentPage === 'function') renderCurrentPage();
            } catch (err) {
                showToast('Gagal menyimpan template: ' + (err.message || err), 'error');
            }
        },
        async resetTemplate(key) {
            const def = DEFAULT_WA_TEMPLATES[key];
            if (!def) return;
            const ok = await window.appConfirm(`Kembalikan format "${def.nama}" ke teks bawaan awal?`);
            if (!ok) return;
            delete waState.customTemplates[key];
            try {
                await saveWaTemplatesDoc();
                const ta = document.getElementById('wa-tpl-editor-ta');
                if (ta) {
                    ta.value = def.template;
                    ta.dispatchEvent(new Event('input'));
                }
                showToast(`Format "${def.nama}" dikembalikan ke default.`, 'info');
                if (typeof renderCurrentPage === 'function') renderCurrentPage();
            } catch (err) {
                showToast('Gagal mereset template: ' + (err.message || err), 'error');
            }
        }
    };
})();
