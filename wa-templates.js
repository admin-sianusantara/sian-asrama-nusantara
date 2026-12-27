// =========================================================================
// SHARED TEMPLATE & RENDERER FORMAT PESAN WHATSAPP (SIAN, SIAP & SIMA)
// Disimpan di Firestore: settings/wa_templates { templates: { [key]: "..." } }
// =========================================================================
(function () {
    const DEFINITIONS = [
        {
            key: 'presensi_kamar',
            scope: 'SIAN/SIAP',
            label: 'Rekap WA Presensi Kamar',
            tags: ['{asrama}', '{tanggal}', '{kegiatan}', '{kamar}', '{sektor}', '{hadir}', '{berhalangan}', '{daftar}'],
            defaultText:
                '*REKAP PRESENSI KAMAR ({asrama})*\n' +
                'Hari/Tgl: {tanggal}\n' +
                'Kegiatan: {kegiatan}\n' +
                'Kamar: {kamar} ({sektor})\n' +
                'Hadir: {hadir} | Berhalangan: {berhalangan}\n\n' +
                '{daftar}',
            sample: {
                asrama: 'SIAN', tanggal: 'Rabu, 09-12-2026', kegiatan: 'Sekolah Pagi',
                kamar: 'KUDUS', sektor: 'NS Lt. 1 Selatan', hadir: '14', berhalangan: '1',
                daftar: '1. Ahmad Fauzi — Sakit (Demam)'
            }
        },
        {
            key: 'rekap_calon_takziran',
            scope: 'SIAN/SIAP',
            label: 'Rekap WA Telat & Tidak Ikut Kegiatan (Calon Takziran)',
            tags: ['{tanggal}', '{daftar}'],
            defaultText:
                '*Calon takziran*\n\n' +
                '{daftar}',
            sample: {
                tanggal: 'Jumat, 18-12-2026',
                daftar: '*Granada*\nTelat kegiatan\n1. Evan 3\n2. Dafi\n\nTidak ikut kegiatan\n1.\n\n*Kairouan*\nTelat kegiatan\n1.\n\nTidak ikut kegiatan\n1. Baim\n2. Fardan'
            }
        },
        {
            key: 'sima_izin',
            scope: 'SIMA',
            label: 'Laporan Izin Santri (SIMA)',
            tags: ['{periode}', '{tanggal}', '{asrama}', '{jenjang}', '{kelas}', '{kegiatan}', '{total}', '{daftar}'],
            defaultText:
                '*LAPORAN IZIN SANTRI ({periode})*\n' +
                'Hari/Tgl: {tanggal}\n' +
                'Asrama: {asrama} | Jenjang: {jenjang} | Kelas: {kelas}\n' +
                'Kegiatan: {kegiatan}\n' +
                'Total: {total} santri\n\n' +
                '{daftar}',
            sample: {
                periode: 'HARI INI — SELASA, 15 DESEMBER 2026', tanggal: 'Selasa, 15 Desember 2026',
                asrama: 'Semua', jenjang: 'Semua', kelas: 'Semua',
                kegiatan: 'Sekolah', total: '2',
                daftar: '1. *Ahmad Fauzi* - X1 (KUDUS • NS 1 Selatan) - Demam\n2. *Budi Santoso* - XI A (P2-01 • P2) - Acara Keluarga'
            }
        },
        {
            key: 'sima_telat',
            scope: 'SIMA',
            label: 'Laporan Telat Kembali Pondok (SIMA)',
            tags: ['{periode}', '{tanggal}', '{asrama}', '{jenjang}', '{kelas}', '{total}', '{daftar}'],
            defaultText:
                '*LAPORAN TELAT KEMBALI PONDOK ({periode})*\n' +
                'Hari/Tgl: {tanggal}\n' +
                'Asrama: {asrama} | Jenjang: {jenjang} | Kelas: {kelas}\n' +
                'Total: {total} santri\n\n' +
                '{daftar}',
            sample: {
                periode: 'HARI INI — SELASA, 15 DESEMBER 2026', tanggal: 'Selasa, 15 Desember 2026',
                asrama: 'Semua', jenjang: 'Semua', kelas: 'Semua', total: '1',
                daftar: '1. *Ahmad Fauzi* - X1 (KUDUS • NS 1 Selatan)\n   [Izin Pulang] Belum Kembali (Lewat 1 Hari) | Batas: 2026-12-08 (22:00) | Alasan: Sakit'
            }
        },
        {
            key: 'sima_rekap_tk',
            scope: 'SIMA',
            label: 'Rekapan Izin Telat Kembali (SIMA)',
            tags: ['{asrama}', '{daftar}'],
            defaultText: '*REKAPAN IZIN TELAT KEMBALI ({asrama})*\n\n{daftar}',
            sample: {
                asrama: 'SIAN & SIAP',
                daftar: '1. *Ahmad Fauzi* (KUDUS • NS Lt. 1 Selatan)\n   Kembali: Kamis, 10 Desember 2026\n   Alasan: Acara Keluarga'
            }
        },
        {
            key: 'sima_wa_murobbi_izin',
            scope: 'SIMA',
            label: 'WA ke Murobbi — Info Izin Telat (SIMA)',
            tags: ['{murobbi}', '{nama}', '{kamar}', '{tanggalKembali}', '{alasan}'],
            defaultText: "Assalamu'alaikum {murobbi}, menginfokan santri *{nama}* (Kamar {kamar}) telah mendapat izin Kepala Asrama untuk kembali terlambat s/d *{tanggalKembali}*. Alasan: {alasan}.",
            sample: {
                murobbi: 'Ust. Yamin', nama: 'Ahmad Fauzi', kamar: 'KUDUS',
                tanggalKembali: 'Kamis, 10 Desember 2026', alasan: 'Acara Keluarga'
            }
        },
        {
            key: 'sima_wa_murobbi_belum',
            scope: 'SIMA',
            label: 'WA ke Murobbi — Tanya Kepulangan (SIMA)',
            tags: ['{murobbi}', '{nama}', '{kamar}'],
            defaultText: "Assalamu'alaikum {murobbi}, mohon info kepulangan santri *{nama}* (Kamar {kamar}) yang saat ini masih tercatat belum kembali ke pondok.",
            sample: { murobbi: 'Ust. Yamin', nama: 'Ahmad Fauzi', kamar: 'KUDUS' }
        }
    ];

    const DEF_MAP = Object.fromEntries(DEFINITIONS.map(d => [d.key, d]));

    function applyVars(tpl, vars) {
        return String(tpl || '').replace(/\{(\w+)\}/g, (_, k) =>
            (vars && vars[k] !== undefined && vars[k] !== null) ? String(vars[k]) : `{${k}}`
        );
    }

    function render(key, vars, customMap) {
        const def = DEF_MAP[key];
        const raw = (customMap && typeof customMap[key] === 'string' && customMap[key].trim())
            ? customMap[key]
            : (def ? def.defaultText : '');
        return applyVars(raw, vars);
    }

    function preview(key, customText) {
        const def = DEF_MAP[key];
        if (!def) return '';
        const raw = (typeof customText === 'string' && customText.trim()) ? customText : def.defaultText;
        return applyVars(raw, def.sample);
    }

    window.WA_TEMPLATES = { DEFINITIONS, DEF_MAP, render, preview };
})();

// =========================================================================
// UI EDITOR FORMAT PESAN WA UNTUK MENU ADMIN SIAN & SIAP (index.html)
// =========================================================================
window.cloudWaTemplates = window.cloudWaTemplates || {};
window._adminWaTplDraft = window._adminWaTplDraft || null;

function renderAdminWaTemplates() {
    if (!window.WA_TEMPLATES) return '<p class="text-xs text-slate-400">Modul template WA belum dimuat.</p>';
    if (!window._adminWaTplDraft) {
        window._adminWaTplDraft = { ...(window.cloudWaTemplates || {}) };
    }
    const draft = window._adminWaTplDraft;
    const kode = window.ACTIVE_CONFIG?.kode || 'SIAN';

    return `
        <div class="space-y-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 class="text-xl font-extrabold text-white flex items-center gap-2">
                        <i class="ph-bold ph-whatsapp-logo text-green-400"></i> Format Pesan WhatsApp (${kode})
                    </h2>
                    <p class="text-xs text-slate-300 mt-0.5">
                        Khusus Admin: ubah format teks rekap WA sesuai kebutuhan. Tag dalam kurung kurawal seperti <code>{nama}</code> otomatis terisi saat dikirim.
                    </p>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button onclick="resetAdminWaTemplates()" class="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold cursor-pointer">
                        Reset Default
                    </button>
                    <button onclick="saveAdminWaTemplates()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer">
                        Simpan Format WA
                    </button>
                </div>
            </div>

            <div class="space-y-4">
                ${window.WA_TEMPLATES.DEFINITIONS.map(def => {
                    const val = typeof draft[def.key] === 'string' ? draft[def.key] : def.defaultText;
                    const prev = window.WA_TEMPLATES.preview(def.key, val);
                    return `
                        <div class="bg-asrama-card border border-asrama-border rounded-2xl p-4 space-y-3">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <h3 class="text-sm font-extrabold text-white">${escapeHtml(def.label)}</h3>
                                <span class="px-2 py-0.5 rounded bg-asrama-bg border border-asrama-border text-[10px] font-bold text-slate-300">${escapeHtml(def.scope)}</span>
                            </div>
                            <div class="flex flex-wrap gap-1">
                                ${def.tags.map(t => `<span class="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono">${escapeHtml(t)}</span>`).join('')}
                            </div>
                            <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
                                <div>
                                    <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Template Teks</label>
                                    <textarea rows="5" oninput="onAdminWaTplInput('${def.key}', this.value)" class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-white font-mono">${escapeHtml(val)}</textarea>
                                </div>
                                <div>
                                    <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">Pratinjau Hasil WA</label>
                                    <pre id="admin-watpl-prev-${def.key}" class="w-full h-[116px] overflow-y-auto px-3 py-2 rounded-xl bg-asrama-bg/70 border border-asrama-border text-[11px] text-slate-200 whitespace-pre-wrap font-sans">${escapeHtml(prev)}</pre>
                                </div>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}

function onAdminWaTplInput(key, val) {
    if (!window._adminWaTplDraft) window._adminWaTplDraft = { ...(window.cloudWaTemplates || {}) };
    window._adminWaTplDraft[key] = val;
    const prevEl = document.getElementById(`admin-watpl-prev-${key}`);
    if (prevEl && window.WA_TEMPLATES) {
        prevEl.textContent = window.WA_TEMPLATES.preview(key, val);
    }
}

async function resetAdminWaTemplates() {
    if (!(await window.appConfirm('Kembalikan semua format pesan WA ke bawaan awal?'))) return;
    window._adminWaTplDraft = {};
    renderCurrentPage();
}

async function saveAdminWaTemplates() {
    try {
        const templates = window._adminWaTplDraft || {};
        await window.FB.setDoc(window.FB.doc(window.FB.db, 'settings', 'wa_templates'), {
            templates,
            updatedAt: new Date().toISOString(),
            updatedBy: currentUser?.email || 'Admin'
        });
        window.cloudWaTemplates = { ...templates };
        showToast('Format pesan WA berhasil disimpan!', 'success');
    } catch (err) {
        showToast('Gagal menyimpan format WA: ' + err.message, 'error');
    }
}
