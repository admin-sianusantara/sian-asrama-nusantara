// =========================================================================
// MODUL PUSAT FORMAT PESAN WHATSAPP (wa-template-module.js)
// Tahap 1: Editor terpusat, helper global siap pakai, 1 dokumen Firestore
// (settings/wa_templates via getDoc 1x + cache localStorage), mobile-first.
// =========================================================================
(function () {
    const isSiapEnv = () => (typeof window !== 'undefined' && window.location && window.location.hostname.includes('siaputra'));
    const getDefaultFooter = () => isSiapEnv()
        ? '_Dikirim melalui SIAP · Asrama Putra_'
        : '_Dikirim melalui SIAN · Asrama Nusantara_';
    const LS_KEY = () => isSiapEnv() ? 'siap_wa_templates_v1' : 'sian_wa_templates_v1';

    const CATEGORIES = ['Semua', 'Presensi', 'Perizinan', 'Keamanan & Sitaan', 'Kebersihan & Kegiatan', 'Umum'];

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
        if (low.includes('keamanan') || low.includes('sitaan')) return CATEGORY_COLORS['Keamanan & Sitaan'];
        if (low.includes('kebersihan') || low.includes('kegiatan') || low.includes('roan')) return CATEGORY_COLORS['Kebersihan & Kegiatan'];
        return CATEGORY_COLORS['Umum'];
    }

    const DEFAULT_WA_TEMPLATES = {
        rekap_presensi_kamar: {
            id: 'rekap_presensi_kamar',
            kategori: 'Presensi',
            nama: 'Rekap Presensi Kamar',
            deskripsi: 'Ringkasan kehadiran santri per kamar pada kegiatan harian.',
            variabel: ['{kamar}', '{sektor}', '{kegiatan}', '{tanggal}', '{hadir}', '{sakit}', '{izin}', '{pulang}', '{alpa}', '{daftar_tidak_hadir}', '{footer_asrama}'],
            contohData: {
                kamar: 'KUDUS',
                sektor: 'NS Lt. 1 Selatan',
                kegiatan: 'Jamaah Subuh',
                tanggal: 'Senin, 28 Des 2026',
                hadir: '18',
                sakit: '1',
                izin: '0',
                pulang: '1',
                alpa: '0',
                daftar_tidak_hadir: '- Ahmad Fauzi (Sakit)\n- Budi Santoso (Pulang)'
            },
            template: `*REKAP PRESENSI KAMAR {kamar}*\nSektor: {sektor}\nKegiatan: {kegiatan}\nTanggal: {tanggal}\n\nHadir: {hadir} | Sakit: {sakit} | Izin: {izin} | Pulang: {pulang} | Alpa: {alpa}\n\n*Keterangan Tidak Hadir:*\n{daftar_tidak_hadir}\n\n{footer_asrama}`
        },
        laporan_absen_semua: {
            id: 'laporan_absen_semua',
            kategori: 'Presensi',
            nama: 'Laporan Absen Semua Santri',
            deskripsi: 'Rekap gabungan santri tidak hadir lintas kamar/sektor.',
            variabel: ['{sektor}', '{kegiatan}', '{tanggal}', '{total_tidak_hadir}', '{daftar_santri}', '{footer_asrama}'],
            contohData: {
                sektor: 'Semua Sektor',
                kegiatan: 'Jamaah Maghrib',
                tanggal: 'Senin, 28 Des 2026',
                total_tidak_hadir: '3',
                daftar_santri: '1. Ahmad Fauzi (KUDUS) - Sakit\n2. M. Rifqi (DEMAK) - Pulang\n3. Zaki Akbar (MADINAH) - Izin'
            },
            template: `*LAPORAN ABSEN SANTRI*\nCakupan: {sektor}\nKegiatan: {kegiatan}\nTanggal: {tanggal}\nTotal Tidak Hadir: *{total_tidak_hadir} santri*\n\n{daftar_santri}\n\n{footer_asrama}`
        },
        izin_sakit: {
            id: 'izin_sakit',
            kategori: 'Perizinan',
            nama: 'Pemberitahuan Izin Sakit',
            deskripsi: 'Info santri sakit untuk Murobbi, Kesehatan, atau Wali Kelas.',
            variabel: ['{nama_santri}', '{kelas}', '{kamar}', '{sektor}', '{tanggal}', '{keterangan}', '{status}', '{footer_asrama}'],
            contohData: {
                nama_santri: 'Ahmad Fauzi',
                kelas: 'VIII - A',
                kamar: 'KUDUS',
                sektor: 'NS Lt. 1 Selatan',
                tanggal: 'Senin, 28 Des 2026',
                keterangan: 'Demam & pusing, istirahat di kamar',
                status: 'Disetujui Kesehatan'
            },
            template: `*INFO IZIN SAKIT SANTRI*\nNama: *{nama_santri}* ({kelas})\nKamar: {kamar} ({sektor})\nTanggal: {tanggal}\nKeluhan: {keterangan}\nStatus: _{status}_\n\n{footer_asrama}`
        },
        izin_pulang: {
            id: 'izin_pulang',
            kategori: 'Perizinan',
            nama: 'Pemberitahuan Izin Pulang',
            deskripsi: 'Info santri izin pulang (sakit/acara keluarga) dan batas kembalinya.',
            variabel: ['{nama_santri}', '{kelas}', '{kamar}', '{sektor}', '{tanggal}', '{batas_kembali}', '{keterangan}', '{acc_oleh}', '{footer_asrama}'],
            contohData: {
                nama_santri: 'M. Rifqi Hakim',
                kelas: 'X - IPA 1',
                kamar: 'DEMAK',
                sektor: 'NS Lt. 1 Utara',
                tanggal: 'Senin, 28 Des 2026',
                batas_kembali: 'Rabu, 30 Des 2026 (22:00 WIB)',
                keterangan: 'Acara keluarga (walimah saudara)',
                acc_oleh: 'Ust. Udin'
            },
            template: `*INFO IZIN PULANG SANTRI*\nNama: *{nama_santri}* ({kelas})\nKamar: {kamar} ({sektor})\nTgl Pulang: {tanggal}\nBatas Kembali: *{batas_kembali}*\nAlasan: {keterangan}\nACC: {acc_oleh}\n\n{footer_asrama}`
        },
        stempel_izin_kantor: {
            id: 'stempel_izin_kantor',
            kategori: 'Perizinan',
            nama: 'Konfirmasi Stempel Izin Kantor',
            deskripsi: 'Pemberitahuan bahwa surat izin pulang telah distempel oleh Admin Kantor.',
            variabel: ['{nama_santri}', '{kamar}', '{sektor}', '{batas_kembali}', '{petugas_stempel}', '{footer_asrama}'],
            contohData: {
                nama_santri: 'M. Rifqi Hakim',
                kamar: 'DEMAK',
                sektor: 'NS Lt. 1 Utara',
                batas_kembali: 'Rabu, 30 Des 2026 (22:00 WIB)',
                petugas_stempel: 'Admin Kantor'
            },
            template: `*STEMPEL IZIN KANTOR SELESAI*\nSantri *{nama_santri}* (Kamar {kamar}, {sektor}) telah mengurus stempel izin pulang.\nBatas Kembali: *{batas_kembali}*\nPetugas: {petugas_stempel}\n\n{footer_asrama}`
        },
        pengingat_kembali: {
            id: 'pengingat_kembali',
            kategori: 'Perizinan',
            nama: 'Pengingat Batas Kembali',
            deskripsi: 'Pesan pengingat kepada Wali Santri / Murobbi terkait jadwal kembali ke pondok.',
            variabel: ['{nama_santri}', '{kamar}', '{batas_kembali}', '{status_telat}', '{footer_asrama}'],
            contohData: {
                nama_santri: 'M. Rifqi Hakim',
                kamar: 'DEMAK',
                batas_kembali: 'Rabu, 30 Des 2026 (22:00 WIB)',
                status_telat: 'H-1 Batas Kembali'
            },
            template: `Assalamu'alaikum Wr. Wb.\nMengingatkan batas kembali ke pondok ananda *{nama_santri}* (Kamar {kamar}):\nJadwal Kembali: *{batas_kembali}*\nStatus: _{status_telat}_\n\nMohon konfirmasi jika ada kendala perjalanan.\n\n{footer_asrama}`
        },
        info_pelanggaran: {
            id: 'info_pelanggaran',
            kategori: 'Keamanan & Sitaan',
            nama: 'Info Pelanggaran & Takziran',
            deskripsi: 'Pemberitahuan pelanggaran santri dan jadwal takziran ke Murobbi kamar.',
            variabel: ['{nama_santri}', '{kamar}', '{sektor}', '{tanggal}', '{jenis_pelanggaran}', '{takziran}', '{footer_asrama}'],
            contohData: {
                nama_santri: 'Zaki Akbar',
                kamar: 'MADINAH',
                sektor: 'NS Lt. 2 Selatan',
                tanggal: 'Senin, 28 Des 2026',
                jenis_pelanggaran: 'Terlambat jamaah 3x berturut-turut',
                takziran: 'Membersihkan lobi asrama (3 hari)'
            },
            template: `*INFO PELANGGARAN & TAKZIRAN*\nNama: *{nama_santri}*\nKamar: {kamar} ({sektor})\nTanggal: {tanggal}\nPelanggaran: {jenis_pelanggaran}\nTakziran: *{takziran}*\n\nMohon pendampingan Murobbi kamar.\n\n{footer_asrama}`
        },
        info_sitaan_tebusan: {
            id: 'info_sitaan_tebusan',
            kategori: 'Keamanan & Sitaan',
            nama: 'Info Barang Sitaan & Tebusan',
            deskripsi: 'Pemberitahuan penyitaan atau penebusan barang santri oleh Divisi Keamanan.',
            variabel: ['{kode_label}', '{nama_santri}', '{kamar}', '{barang}', '{nominal_tebusan}', '{status}', '{footer_asrama}'],
            contohData: {
                kode_label: '#007',
                nama_santri: 'Ahmad Fauzi',
                kamar: 'KUDUS',
                barang: 'Modem • Bolt • Hitam',
                nominal_tebusan: 'Rp 50.000',
                status: 'Boleh Ditebus'
            },
            template: `*INFO BARANG SITAAN ({kode_label})*\nPemilik: *{nama_santri}* (Kamar {kamar})\nBarang: {barang}\nStatus: _{status}_\nNominal Tebusan: *{nominal_tebusan}*\n\n{footer_asrama}`
        },
        jadwal_roan: {
            id: 'jadwal_roan',
            kategori: 'Kebersihan & Kegiatan',
            nama: 'Pengingat Jadwal Roan',
            deskripsi: 'Pemberitahuan jadwal piket roan kamar dari Divisi Kebersihan.',
            variabel: ['{kamar}', '{sektor}', '{tanggal}', '{jam_mulai}', '{zona}', '{murobbi}', '{footer_asrama}'],
            contohData: {
                kamar: 'KUDUS',
                sektor: 'NS Lt. 1 Selatan',
                tanggal: 'Selasa, 29 Des 2026',
                jam_mulai: '06:00 WIB',
                zona: 'Aula & Halaman Barat',
                murobbi: 'Ust. Yamin'
            },
            template: `*PENGINGAT JADWAL ROAN*\nKamar Bertugas: *{kamar}* ({sektor})\nPendamping: {murobbi}\nTanggal: {tanggal}\nMulai: *{jam_mulai}*\nArea/Zona: *{zona}*\n\nMohon dipersiapkan tepat waktu.\n\n{footer_asrama}`
        },
        rekap_kas_denda: {
            id: 'rekap_kas_denda',
            kategori: 'Kebersihan & Kegiatan',
            nama: 'Rekap Kas & Denda Sampah',
            deskripsi: 'Laporan ringkas pemasukan denda sampah & saldo kas kebersihan sektor.',
            variabel: ['{sektor}', '{tanggal}', '{total_denda}', '{total_belanja}', '{saldo_akhir}', '{footer_asrama}'],
            contohData: {
                sektor: 'NS Lt. 1 Selatan',
                tanggal: 'Senin, 28 Des 2026',
                total_denda: 'Rp 120.000',
                total_belanja: 'Rp 45.000',
                saldo_akhir: 'Rp 75.000'
            },
            template: `*REKAP KAS & DENDA KEBERSIHAN*\nSektor: {sektor}\nPer Tanggal: {tanggal}\nTotal Denda Masuk: {total_denda}\nPengeluaran Perlengkapan: {total_belanja}\nSaldo Akhir: *{saldo_akhir}*\n\n{footer_asrama}`
        },
        izin_murobbi: {
            id: 'izin_murobbi',
            kategori: 'Umum',
            nama: 'Pemberitahuan Izin Murobbi',
            deskripsi: 'Info pengajuan atau persetujuan izin tidak bertugas Murobbi.',
            variabel: ['{nama_murobbi}', '{kamar}', '{sektor}', '{tanggal}', '{keterangan}', '{pengganti}', '{footer_asrama}'],
            contohData: {
                nama_murobbi: 'Ust. Ahmad Fauzi',
                kamar: 'KUDUS',
                sektor: 'NS Lt. 1 Selatan',
                tanggal: 'Selasa, 29 Des 2026',
                keterangan: 'Sakit / kontrol dokter',
                pengganti: 'Ust. Hasan (Kamar DEMAK)'
            },
            template: `*INFO IZIN MUROBBI*\nNama: *{nama_murobbi}*\nKamar: {kamar} ({sektor})\nTanggal: {tanggal}\nKeperluan: {keterangan}\nBadal/Pengganti: {pengganti}\n\n{footer_asrama}`
        },
        info_umum_asrama: {
            id: 'info_umum_asrama',
            kategori: 'Umum',
            nama: 'Pengumuman Umum Asrama',
            deskripsi: 'Format pengumuman singkat untuk grup Murobbi atau pengurus asrama.',
            variabel: ['{judul}', '{tanggal}', '{isi_pesan}', '{pengirim}', '{footer_asrama}'],
            contohData: {
                judul: 'Rapat Koordinasi Bulanan',
                tanggal: 'Rabu, 30 Des 2026 (20:30 WIB)',
                isi_pesan: 'Dimohon kehadiran seluruh Murobbi di Aula Asrama tepat waktu.',
                pengirim: 'Ketua Asrama'
            },
            template: `*PENGUMUMAN: {judul}*\nWaktu: {tanggal}\n\n{isi_pesan}\n\nPengirim: _{pengirim}_\n{footer_asrama}`
        }
    };

    const waState = {
        loaded: false,
        loadingPromise: null,
        selectedCategory: 'Semua',
        linkMode: 'auto', // 'auto' | 'whatsapp_scheme' | 'wa_me'
        footerGlobal: getDefaultFooter(),
        customTemplates: {} // { [key]: string }
    };

    function esc(v) {
        return typeof escapeHtml === 'function'
            ? escapeHtml(String(v ?? ''))
            : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function readLocalCache() {
        try {
            const raw = localStorage.getItem(LS_KEY());
            if (!raw) return null;
            return JSON.parse(raw);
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

        // Hydrate cepat dari localStorage dulu agar UI instan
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
                            waState.customTemplates = { ...d.templates };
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

    function buildWaMessage(templateKey, dataObj = {}) {
        let tpl = getActiveTemplateText(templateKey);
        if (!tpl) return '';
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

        let url = '';
        if (useScheme) {
            url = phone ? `whatsapp://send?phone=${phone}&text=${encoded}` : `whatsapp://send?text=${encoded}`;
            window.location.href = url;
        } else {
            url = phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
            window.open(url, '_blank', 'noopener,noreferrer');
        }
    }

    function renderWaPreviewHtml(rawText) {
        let safe = esc(rawText || '');
        safe = safe.replace(/\*([^*\n]+)\*/g, '<strong class="font-extrabold text-white">$1</strong>');
        safe = safe.replace(/_([^_\n]+)_/g, '<em class="italic text-emerald-100/90">$1</em>');
        return safe.replace(/\n/g, '<br>');
    }

    function renderWaTemplateManager() {
        if (!waState.loaded) loadWaTemplatesOnce();

        const allKeys = Object.keys(DEFAULT_WA_TEMPLATES);
        const filteredKeys = allKeys.filter(k =>
            waState.selectedCategory === 'Semua' || DEFAULT_WA_TEMPLATES[k].kategori === waState.selectedCategory
        );

        return `
            <div class="space-y-5 overflow-x-hidden max-w-full">
                <!-- Header -->
                <div>
                    <h2 class="text-xl font-extrabold text-white flex items-center gap-2">
                        <i class="ph-bold ph-whatsapp-logo text-emerald-400"></i> Format Pesan WhatsApp
                    </h2>
                    <p class="text-xs text-slate-400 mt-0.5">Kelola seluruh template pesan WA, variabel otomatis, footer asrama, dan mode pembukaan link WA di satu tempat.</p>
                </div>

                <!-- Panel Pengaturan Global -->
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

                <!-- Tab Filter Kategori -->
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

                <!-- Daftar Kartu Template -->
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

                <!-- Chip Variabel Siap Klik -->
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

                <!-- Textarea Editor -->
                <div>
                    <label class="block text-[11px] font-bold text-slate-200 mb-1">Isi Template Pesan</label>
                    <textarea id="wa-tpl-editor-ta" rows="7" oninput="window.waTplMod.updateLivePreview('${key}')" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs font-mono leading-relaxed">${esc(currentText)}</textarea>
                </div>

                <!-- Live Preview Gaya Bubble Chat WA -->
                <div class="space-y-1.5">
                    <span class="text-[11px] font-bold text-emerald-300 block">Pratinjau Langsung (Gaya Chat WA):</span>
                    <div class="p-3.5 rounded-2xl rounded-tl-sm bg-[#0b3d2e] border border-emerald-500/35 text-xs text-emerald-50 leading-relaxed break-words" id="wa-tpl-live-preview">
                        ${renderWaPreviewHtml(samplePreview)}
                    </div>
                </div>

                <!-- Tombol Aksi Tambahan -->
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

    // Expose global APIs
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
