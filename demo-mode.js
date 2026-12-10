// =========================================================================
// MODE DEMO ROLE (SIMULASI TAMPILAN PER ROLE & DIVISI) — SIAN & SIAP
// Dapat dipakai oleh Admin dan akun yang diberi centang isDemoAccount = true.
// =========================================================================
window._realUserBeforeDemo = window._realUserBeforeDemo || null;

function canUseDemoMode(u) {
    if (window._realUserBeforeDemo) return true;
    if (!u) return false;
    return isRecordAdmin(u) || u.isDemoAccount === true;
}

const DEMO_ROLE_PRESETS = [
    { key: 'murobbi', label: 'Murobbi Kamar', desc: 'Tampilan standar Murobbi 1 kamar', patch: { role: 'murobbi', isAdmin: false, isKetuaAsrama: false, isKetuaLantai: false, isAdminKantor: false, divisi: 'murobbi', ketuaUtamaDivisi: '', isBkSmp: false, isBkSma: false } },
    { key: 'ketua_sektor', label: 'Ketua Sektor (Lantai)', desc: 'ACC Pindah/Hapus, Izin Pulang Keluarga & Presensi 1 sektor', patch: { role: 'ketua_sektor', isAdmin: false, isKetuaAsrama: false, isKetuaLantai: true, isAdminKantor: false, divisi: 'murobbi', ketuaUtamaDivisi: '', isBkSmp: false, isBkSma: false } },
    { key: 'ketua_asrama', label: 'Ketua Asrama', desc: 'Pimpinan asrama keseluruhan sektor', patch: { role: 'ketua_asrama', isAdmin: false, isKetuaAsrama: true, isKetuaLantai: false, isAdminKantor: false, divisi: 'pimpinan', ketuaUtamaDivisi: '', isBkSmp: false, isBkSma: false } },
    { key: 'admin_kantor', label: 'Admin Kantor Asrama', desc: 'Stempel izin pulang & administrasi kantor', patch: { role: 'admin_kantor', isAdmin: false, isKetuaAsrama: false, isKetuaLantai: false, isAdminKantor: true, divisi: 'kantor', ketuaUtamaDivisi: '', isBkSmp: false, isBkSma: false } },
    { key: 'div_keamanan', label: 'Divisi Keamanan', desc: 'ACC Izin Pulang (Sakit), Ubah Batas, Pelanggaran & Sitaan', patch: { role: 'murobbi', isAdmin: false, isKetuaAsrama: false, isKetuaLantai: false, isAdminKantor: false, divisi: 'keamanan', ketuaUtamaDivisi: '', isBkSmp: false, isBkSma: false } },
    { key: 'div_kesehatan', label: 'Divisi Kesehatan', desc: 'ACC & Rekap Izin Sakit, Konfirmasi Sakit per Sesi', patch: { role: 'murobbi', isAdmin: false, isKetuaAsrama: false, isKetuaLantai: false, isAdminKantor: false, divisi: 'kesehatan', ketuaUtamaDivisi: '', isBkSmp: false, isBkSma: false } },
    { key: 'div_kebersihan', label: 'Divisi Kebersihan', desc: 'Jadwal Roan, Kas/Denda & Penilaian Kebersihan', patch: { role: 'murobbi', isAdmin: false, isKetuaAsrama: false, isKetuaLantai: false, isAdminKantor: false, divisi: 'kebersihan', ketuaUtamaDivisi: '', isBkSmp: false, isBkSma: false } },
    { key: 'div_kegiatan', label: 'Divisi Kegiatan', desc: 'Atur Jadwal Harian & Rubrik Penilaian', patch: { role: 'murobbi', isAdmin: false, isKetuaAsrama: false, isKetuaLantai: false, isAdminKantor: false, divisi: 'kegiatan', ketuaUtamaDivisi: '', isBkSmp: false, isBkSma: false } },
    { key: 'div_sarpras', label: 'Divisi Sarpras', desc: 'Laporan & Tindak Lanjut Kerusakan Sarpras', patch: { role: 'murobbi', isAdmin: false, isKetuaAsrama: false, isKetuaLantai: false, isAdminKantor: false, divisi: 'sarpras', ketuaUtamaDivisi: '', isBkSmp: false, isBkSma: false } },
    { key: 'bk_smp', label: 'BK Asrama (SMP)', desc: 'Catatan Konseling & Riwayat Santri SMP', patch: { role: 'murobbi', isAdmin: false, isKetuaAsrama: false, isKetuaLantai: false, isAdminKantor: false, divisi: 'murobbi', ketuaUtamaDivisi: '', isBkSmp: true, isBkSma: false } },
    { key: 'bk_sma', label: 'BK Asrama (SMA)', desc: 'Catatan Konseling & Riwayat Santri SMA', patch: { role: 'murobbi', isAdmin: false, isKetuaAsrama: false, isKetuaLantai: false, isAdminKantor: false, divisi: 'murobbi', ketuaUtamaDivisi: '', isBkSmp: false, isBkSma: true } }
];

function openDemoRoleModal() {
    if (!canUseDemoMode(currentUser)) return;
    const baseUser = window._realUserBeforeDemo || currentUser;
    const defSec = (baseUser?.sektor && SEKTOR_ASRAMA.includes(toCanonicalSektor(baseUser.sektor)))
        ? toCanonicalSektor(baseUser.sektor)
        : SEKTOR_ASRAMA[0];
    const kamarOpts = (kamarBySektor[defSec] || []).map(k => `<option value="${escapeHtml(k.nama)}" ${k.nama === baseUser?.kamar ? 'selected' : ''}>${escapeHtml(k.nama)}</option>`).join('');

    openModal(
        'Mode Demo — Simulasi Tampilan Role & Divisi',
        `
        <div class="space-y-3 text-left">
            <p class="text-xs text-slate-300">Pilih role/divisi yang ingin disimulasikan. Tidak mengubah data akun di database (0 write).</p>
            <div class="grid grid-cols-2 gap-2">
                <div>
                    <label class="block text-[11px] font-semibold text-slate-300 mb-1">Sektor Simulasi</label>
                    <select id="demo-sektor" onchange="updateKamarDropdown('demo-sektor','demo-kamar')" class="w-full border border-asrama-border rounded-xl px-2.5 py-1.5 text-xs bg-asrama-bg text-white">
                        ${SEKTOR_ASRAMA.map(s => `<option value="${escapeHtml(s)}" ${s === defSec ? 'selected' : ''}>${formatShortSektor(s)}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-[11px] font-semibold text-slate-300 mb-1">Kamar Simulasi</label>
                    <select id="demo-kamar" class="w-full border border-asrama-border rounded-xl px-2.5 py-1.5 text-xs bg-asrama-bg text-white">${kamarOpts}</select>
                </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                ${DEMO_ROLE_PRESETS.map(p => `
                    <button type="button" onclick="activateDemoRole('${p.key}')" class="text-left p-3 rounded-xl bg-asrama-bg hover:bg-asrama-cardHover border border-asrama-border hover:border-amber-400/60 transition-colors cursor-pointer">
                        <p class="text-xs font-extrabold text-white">${escapeHtml(p.label)}</p>
                        <p class="text-[10px] text-slate-400 mt-0.5">${escapeHtml(p.desc)}</p>
                    </button>
                `).join('')}
            </div>
        </div>
        `,
        `
        ${window._realUserBeforeDemo ? `<button onclick="exitDemoRole(); closeModal();" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">Keluar Mode Demo</button>` : ''}
        <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Tutup</button>
        `
    );
}

function activateDemoRole(presetKey) {
    const preset = DEMO_ROLE_PRESETS.find(p => p.key === presetKey);
    if (!preset) return;
    if (!window._realUserBeforeDemo) {
        window._realUserBeforeDemo = { ...currentUser };
    }
    const simSektor = document.getElementById('demo-sektor')?.value || window._realUserBeforeDemo.sektor || SEKTOR_ASRAMA[0];
    const simKamar = document.getElementById('demo-kamar')?.value || window._realUserBeforeDemo.kamar || '';

    currentUser = {
        ...window._realUserBeforeDemo,
        ...preset.patch,
        sektor: (preset.patch.isKetuaAsrama || preset.patch.isAdminKantor) ? 'Semua Sektor' : simSektor,
        kamar: (preset.patch.isKetuaAsrama || preset.patch.isAdminKantor) ? 'Tanpa Kamar Binaan' : simKamar,
        dualAdmin: false
    };
    window._ketuaKamarInitialized = false;
    closeModal();
    renderDemoModeBanner(preset.label);
    updateHeaderAndSidebarProfile();
    renderSidebarNav();
    navigate('beranda');
    showToast(`Mode Demo aktif: ${preset.label}`, 'info');
}

function renderDemoModeBanner(label) {
    let banner = document.getElementById('demo-mode-banner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'demo-mode-banner';
        banner.className = 'fixed top-0 inset-x-0 z-50 bg-amber-500 text-slate-950 px-4 py-2 text-xs font-extrabold flex flex-wrap items-center justify-between gap-2 shadow-lg';
        document.body.prepend(banner);
    }
    banner.innerHTML = `
        <span class="flex items-center gap-1.5">
            <i class="ph-bold ph-eye text-base"></i>
            MODE DEMO: <u>${escapeHtml(label)}</u> (${escapeHtml(currentUser?.kamar || '-')} • ${formatShortSektor(currentUser?.sektor || '')})
        </span>
        <div class="flex items-center gap-2">
            <button type="button" onclick="openDemoRoleModal()" class="px-2.5 py-1 rounded-lg bg-slate-950/15 hover:bg-slate-950/25 text-slate-950 text-[11px] font-bold cursor-pointer">Ganti Role</button>
            <button type="button" onclick="exitDemoRole()" class="px-2.5 py-1 rounded-lg bg-slate-950 text-amber-300 text-[11px] font-bold cursor-pointer">Keluar Demo</button>
        </div>
    `;
}

function exitDemoRole() {
    if (!window._realUserBeforeDemo) return;
    currentUser = { ...window._realUserBeforeDemo };
    window._realUserBeforeDemo = null;
    window._ketuaKamarInitialized = false;
    document.getElementById('demo-mode-banner')?.remove();
    updateHeaderAndSidebarProfile();
    renderSidebarNav();
    navigate('beranda');
    showToast('Kembali ke akun asli.', 'success');
}
