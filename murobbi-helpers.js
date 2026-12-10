// =========================================================================
// MUROBBI HELPERS: Kotak "Tugas Hari Ini" & Sinkronisasi Sakit/Pulang Presensi
// =========================================================================
function isKelasSantriValid(kelasRaw) {
    const raw = String(kelasRaw || '').trim().toUpperCase().replace(/^(KELAS|KLS|SMP|SMA)\s*[:.\-]?\s*/g, '').trim();
    if (!raw) return false;
    return /^(XII|12|XI|11|IX|9|VIII|8|VII|7|X|10)(?:\b|[\s\-./]?[A-Z0-9]|$)/.test(raw);
}

function renderMurobbiTodoCard() {
    if (!currentUser || !currentUser.kamar || currentUser.kamar === 'Tanpa Kamar Binaan' || currentUser.kamar === 'Semua Kamar') {
        return '';
    }
    const today = getTodayIso();
    const myKamar = String(currentUser.kamar || '').trim().toLowerCase();
    const mySektor = currentUser.sektor || '';

    // 1. Santri kamar yang izin pulang aktif & batas kembalinya hari ini atau lewat
    const duePulang = (perizinanList || []).filter(p =>
        isIzinPulangRecord(p) &&
        p.status === 'disetujui' &&
        !p.sudahKembali &&
        isSameSektor(p.sektor, mySektor) &&
        String(p.kamar || '').trim().toLowerCase() === myKamar &&
        String(p.kembali || '').slice(0, 10) <= today
    );

    // 2. Jadwal Roan kamar hari ini
    const roanToday = (roanList || []).filter(r =>
        String(r.tanggal || '').slice(0, 10) === today &&
        String(r.kamar || '').toLowerCase().includes(myKamar)
    );

    // 3. Laporan Sarpras kamar yang belum selesai
    const sarprasOpen = (window.sarprasList || []).filter(r =>
        isSameSektor(r.sektor, mySektor) &&
        String(r.kamar || '').trim().toLowerCase() === myKamar &&
        String(r.status || '') !== 'selesai'
    );

    // 4. Santri di kamar yang data kelasnya kosong / belum jelas
    const unclearKelasSantri = (typeof santriList !== 'undefined' ? santriList : []).filter(s =>
        isSameSektor(s.sektor, mySektor) &&
        String(s.kamar || '').trim().toLowerCase() === myKamar &&
        !isKelasSantriValid(s.kelas)
    );

    const totalTasks = duePulang.length + roanToday.length + sarprasOpen.length + (unclearKelasSantri.length > 0 ? 1 : 0);

    if (totalTasks === 0) {
        return `
            <div class="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl px-4 py-3 flex items-center justify-between gap-2 text-xs">
                <span class="text-emerald-200 font-semibold flex items-center gap-2">
                    <i class="ph-bold ph-check-circle text-emerald-400 text-base"></i>
                    Tugas Hari Ini (${escapeHtml(currentUser.kamar)}): Semua beres, tidak ada tanggungan mendesak.
                </span>
            </div>
        `;
    }

    const unclearNamesPreview = unclearKelasSantri.slice(0, 4).map(s => escapeHtml(s.nama || '-')).join(', ')
        + (unclearKelasSantri.length > 4 ? ` +${unclearKelasSantri.length - 4} lainnya` : '');

    return `
        <div class="bg-asrama-card border border-emerald-500/40 rounded-2xl p-4 space-y-3 shadow-lg">
            <div class="flex items-center justify-between gap-2">
                <h4 class="text-xs md:text-sm font-extrabold text-white flex items-center gap-2">
                    <i class="ph-bold ph-list-checks text-emerald-400 text-base"></i>
                    Tugas Hari Ini — Kamar ${escapeHtml(currentUser.kamar)}
                </h4>
                <span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-extrabold">
                    ${totalTasks} Perlu Tindakan
                </span>
            </div>
            <div class="space-y-2 text-xs">
                ${unclearKelasSantri.length > 0 ? `
                    <div class="bg-asrama-bg border border-rose-500/40 rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div class="min-w-0">
                            <span class="px-2 py-0.5 rounded text-[10px] font-extrabold bg-rose-500/20 text-rose-300">Data Kelas Belum Jelas (${unclearKelasSantri.length} Santri)</span>
                            <p class="text-white font-bold mt-1">${unclearNamesPreview}</p>
                            <p class="text-[11px] text-slate-400 mt-0.5">Mohon segera perbarui kelas santri tersebut (contoh: VII A, X IPA 1) agar terbaca di laporan.</p>
                        </div>
                        <button onclick="navigate('santri')" class="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-[11px] font-bold shrink-0 cursor-pointer">
                            Perbaiki Data
                        </button>
                    </div>
                ` : ''}
                ${duePulang.map(p => {
                    const isLewat = String(p.kembali || '').slice(0, 10) < today;
                    return `
                        <div class="bg-asrama-bg border ${isLewat ? 'border-rose-500/40' : 'border-amber-500/40'} rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div class="min-w-0">
                                <span class="px-2 py-0.5 rounded text-[10px] font-extrabold ${isLewat ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'}">${isLewat ? 'Lewat Batas Kembali' : 'Batas Kembali Hari Ini'}</span>
                                <p class="text-white font-bold mt-1">${escapeHtml(p.santriNama)} <span class="text-slate-400 font-normal">• Batas ${formatTanggalHari(p.kembali)} (${escapeHtml(p.batasJamKembali || DEFAULT_BATAS_JAM_KEMBALI)} WIB)</span></p>
                            </div>
                            <button onclick="openKonfirmasiKembaliModal('${p.id}')" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0 cursor-pointer">
                                Tandai Kembali
                            </button>
                        </div>
                    `;
                }).join('')}
                ${roanToday.map(r => `
                    <div class="bg-asrama-bg border border-teal-500/35 rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div class="min-w-0">
                            <span class="px-2 py-0.5 rounded text-[10px] font-extrabold bg-teal-500/20 text-teal-300">Jadwal Roan Hari Ini</span>
                            <p class="text-white font-bold mt-1">${escapeHtml(r.zona || 'Area Kebersihan')} <span class="text-slate-400 font-normal">• Mulai ${escapeHtml(r.jamMulai || '-')} WIB</span></p>
                        </div>
                        <button onclick="navigate('div_kebersihan_roan')" class="px-3 py-1.5 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/40 text-teal-200 text-[11px] font-bold shrink-0 cursor-pointer">
                            Lihat Jadwal
                        </button>
                    </div>
                `).join('')}
                ${sarprasOpen.map(s => `
                    <div class="bg-asrama-bg border border-orange-500/35 rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div class="min-w-0">
                            <span class="px-2 py-0.5 rounded text-[10px] font-extrabold bg-orange-500/20 text-orange-300">Laporan Sarpras (${escapeHtml(s.status === 'dikerjakan' ? 'Dikerjakan' : 'Dilaporkan')})</span>
                            <p class="text-white font-bold mt-1">${escapeHtml(s.judul || '-')}</p>
                        </div>
                        <button onclick="navigate('div_sarpras')" class="px-3 py-1.5 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-200 text-[11px] font-bold shrink-0 cursor-pointer">
                            Lihat
                        </button>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

async function sinkronkanSakitPulangPresensi() {
    const list = getPresensiSantri();
    if (!list.length) {
        showToast('Tidak ada santri di kamar ini.', 'info');
        return;
    }
    const today = getTodayIso();
    const batch = window.FB.writeBatch(window.FB.db);
    let cntPulang = 0;
    let cntSakit = 0;

    list.forEach(s => {
        const matchSantri = (p) => (p.santriId && p.santriId === s.id) || (String(p.santriNama || '').trim().toLowerCase() === String(s.nama || '').trim().toLowerCase());
        const izinPulangAktif = (perizinanList || []).find(p =>
            matchSantri(p) && isIzinPulangRecord(p) && p.status === 'disetujui' && !p.sudahKembali
        );
        const izinSakitAktif = (perizinanList || []).find(p =>
            matchSantri(p) && isIzinSakitRecord(p) && p.status === 'disetujui' && !p.sudahSembuh && String(p.tanggal || '').slice(0, 10) === today
        );

        if (izinPulangAktif && s.status !== 'P') {
            batch.update(window.FB.doc(window.FB.db, 'santri', s.id), { status: 'P', catatan: izinPulangAktif.kategori || 'Izin Pulang Aktif' });
            cntPulang++;
        } else if (!izinPulangAktif && izinSakitAktif && s.status !== 'S') {
            batch.update(window.FB.doc(window.FB.db, 'santri', s.id), { status: 'S', catatan: izinSakitAktif.kategori || 'Izin Sakit Aktif' });
            cntSakit++;
        }
    });

    if (cntPulang === 0 && cntSakit === 0) {
        showToast('Semua status santri sakit & pulang aktif sudah sinkron.', 'info');
        return;
    }
    try {
        await batch.commit();
        showToast(`Sinkronisasi selesai: ${cntPulang} Pulang (P), ${cntSakit} Sakit (S).`, 'success');
    } catch (err) {
        showToast('Gagal sinkronisasi status: ' + err.message, 'error');
    }
}
