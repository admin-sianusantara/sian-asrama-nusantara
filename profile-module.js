// =========================================================================
// MODUL PROFIL & PENGAJUAN MUTASI PENUGASAN MUROBBI — SIAN & SIAP
// =========================================================================
window.mutasiMurobbiList = window.mutasiMurobbiList || [];
window.mutasiMurobbiListenerAttached = Boolean(window.mutasiMurobbiListenerAttached);
window.mutasiMurobbiFilter = window.mutasiMurobbiFilter || 'ALL';

function goHomeFromLogo() {
    if (typeof navigate === 'function') {
        navigate('beranda');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const sb = document.getElementById('sidebar');
    const bd = document.getElementById('sidebar-backdrop');
    if (window.innerWidth < 768 && sb && !sb.classList.contains('-translate-x-full')) {
        sb.classList.add('-translate-x-full');
        if (bd) bd.classList.add('hidden');
    }
}

function initMutasiMurobbiListener() {
    if (window.mutasiMurobbiListenerAttached || !window.FB?.db) return;
    window.mutasiMurobbiListenerAttached = true;
    const cutoff = new Date(Date.now() - 60 * 86400 * 1000).toISOString();
    const colRef = window.FB.collection(window.FB.db, 'pengajuan_mutasi_murobbi');
    const q = (window.FB.query && window.FB.where)
        ? window.FB.query(colRef, window.FB.where('createdAt', '>=', cutoff))
        : colRef;
    const unsub = window.FB.onSnapshot(q, (snap) => {
        window.mutasiMurobbiList = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        if (typeof updatePendingBadge === 'function') updatePendingBadge();
        if (typeof currentPage !== 'undefined' && currentPage === 'acc_mutasi_murobbi') {
            renderCurrentPage();
        }
    });
    if (typeof window.registerRealtimeUnsubscribe === 'function') {
        window.registerRealtimeUnsubscribe(() => {
            try { unsub(); } catch (_) {}
            window.mutasiMurobbiListenerAttached = false;
            window.mutasiMurobbiList = [];
        });
    }
}

function canUserReviewMutasiMurobbi(item, user) {
    if (!item || !user) return false;
    if (isRecordAdmin(user)) return true;
    const isLintas = Boolean(item.isLintasSektor);
    if (isRecordKetuaAsrama(user)) {
        return isLintas;
    }
    if (isRecordKetuaLantai(user)) {
        return !isLintas && isSameSektor(item.sektorAsal, user.sektor);
    }
    return false;
}

function canUserViewMutasiMurobbi(item, user) {
    if (!item || !user) return false;
    if (isRecordAdmin(user) || isRecordKetuaAsrama(user)) return true;
    if (isRecordKetuaLantai(user)) {
        return isSameSektor(item.sektorAsal, user.sektor) || isSameSektor(item.sektorTujuan, user.sektor);
    }
    const myEmail = String(user.email || '').toLowerCase().trim();
    return Boolean(myEmail) && String(item.murobbiEmail || '').toLowerCase().trim() === myEmail;
}

function getPendingMutasiMurobbiCountForUser(user) {
    if (!user) return 0;
    return (window.mutasiMurobbiList || []).filter(item =>
        (item.status || 'menunggu') === 'menunggu' && canUserReviewMutasiMurobbi(item, user)
    ).length;
}

function formatDivisiLabelProfile(divRaw) {
    const d = String(divRaw || '').toLowerCase().trim();
    const map = {
        keamanan: 'Divisi Keamanan',
        kesehatan: 'Divisi Kesehatan',
        kebersihan: 'Divisi Kebersihan',
        kegiatan: 'Divisi Kegiatan',
        sarpras: 'Divisi Sarpras',
        administrator: 'Administrator',
        semua: 'Pimpinan Asrama'
    };
    return map[d] || divRaw || 'Murobbi Kamar';
}

function openProfilSayaModal() {
    if (!currentUser) return;
    initMutasiMurobbiListener();

    const isDemo = typeof window.isInDemoRoleMode === 'function' && window.isInDemoRoleMode();
    const myEmail = String(currentUser.email || '').toLowerCase().trim();
    const myPending = (window.mutasiMurobbiList || []).find(item =>
        String(item.murobbiEmail || '').toLowerCase().trim() === myEmail &&
        (item.status || 'menunggu') === 'menunggu'
    );

    const isAdminOrPimpinan = isRecordAdmin(currentUser) || isRecordKetuaAsrama(currentUser) || isRecordAdminKantor(currentUser);
    const notifGranted = ('Notification' in window) && Notification.permission === 'granted';

    openModal(
        'Profil & Pengaturan Saya',
        `
        <div class="space-y-4 text-xs">
            <!-- Data Pribadi -->
            <div class="bg-asrama-bg border border-asrama-border rounded-2xl p-3.5 space-y-3">
                <div class="flex items-center justify-between">
                    <h4 class="font-extrabold text-white flex items-center gap-1.5">
                        <i class="ph-bold ph-user-circle text-emerald-400 text-base"></i> Data Pribadi (Langsung Simpan)
                    </h4>
                    <span class="text-[10px] text-slate-400">${escapeHtml(currentUser.email || '-')}</span>
                </div>
                <div>
                    <label class="block text-slate-300 font-semibold mb-1">Nama Lengkap</label>
                    <input id="prof-nama" type="text" value="${escapeHtml(currentUser.nama || '')}" placeholder="Contoh: Ust. Ahmad Fauzi"
                        class="w-full px-3 py-2 rounded-xl bg-asrama-card border border-asrama-border text-white focus:border-emerald-400 focus:outline-none">
                    <p class="text-[10px] text-slate-400 mt-1">Otomatis dirapikan huruf kapital di awal tiap kata saat disimpan.</p>
                </div>
                <div>
                    <label class="block text-slate-300 font-semibold mb-1">Nomor WhatsApp Aktif</label>
                    <input id="prof-nohp" type="tel" value="${escapeHtml(formatDisplayPhone(currentUser.noHp || ''))}" placeholder="0812xxxxxxxx"
                        class="w-full px-3 py-2 rounded-xl bg-asrama-card border border-asrama-border text-white focus:border-emerald-400 focus:outline-none">
                </div>
                <div class="flex justify-end">
                    <button type="button" onclick="simpanProfilSaya()" ${isDemo ? 'disabled' : ''}
                        class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold cursor-pointer transition-colors">
                        <i class="ph-bold ph-floppy-disk mr-1"></i> Simpan Profil
                    </button>
                </div>
            </div>

            <!-- Penugasan Saat Ini -->
            <div class="bg-asrama-bg border border-asrama-border rounded-2xl p-3.5 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                    <h4 class="font-extrabold text-white flex items-center gap-1.5">
                        <i class="ph-bold ph-lock-key text-amber-400 text-base"></i> Penugasan Saat Ini
                    </h4>
                    <span class="text-[10px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-lg">${escapeHtml(getRoleBadgeLabel(currentUser))}</span>
                </div>
                <div class="flex flex-wrap gap-1.5">
                    <span class="px-2.5 py-1 rounded-lg bg-asrama-card border border-asrama-border text-slate-200 font-semibold">
                        Sektor: <strong class="text-white">${escapeHtml(formatShortSektor(currentUser.sektor || '-'))}</strong>
                    </span>
                    <span class="px-2.5 py-1 rounded-lg bg-asrama-card border border-asrama-border text-slate-200 font-semibold">
                        Kamar: <strong class="text-white">${escapeHtml(currentUser.kamar || '-')}</strong>
                    </span>
                    <span class="px-2.5 py-1 rounded-lg bg-asrama-card border border-asrama-border text-slate-200 font-semibold">
                        Divisi: <strong class="text-white">${escapeHtml(formatDivisiLabelProfile(currentUser.divisi))}</strong>
                    </span>
                </div>

                ${myPending ? `
                    <div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 space-y-1">
                        <p class="font-bold flex items-center gap-1.5"><i class="ph-bold ph-hourglass-high"></i> Pengajuan Perubahan Sedang Ditinjau</p>
                        <p class="text-[11px] text-slate-300">Tujuan: <strong>${escapeHtml(formatShortSektor(myPending.sektorTujuan))} • ${escapeHtml(myPending.kamarTujuan)} • ${escapeHtml(formatDivisiLabelProfile(myPending.divisiTujuan))}</strong></p>
                        <p class="text-[10px] text-amber-300">Peninjau: ${myPending.isLintasSektor ? 'Kepala Asrama & Admin' : 'Ketua Sektor & Admin'}</p>
                    </div>
                ` : (!isAdminOrPimpinan ? `
                    <div class="pt-1">
                        <button type="button" onclick="openAjukanMutasiMurobbiModal()" ${isDemo ? 'disabled' : ''}
                            class="w-full px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                            <i class="ph-bold ph-arrows-left-right"></i> Ajukan Pindah Kamar / Divisi →
                        </button>
                    </div>
                ` : '')}
            </div>

            <!-- Pintasan Perangkat & Akun -->
            <div class="bg-asrama-bg border border-asrama-border rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                    <span class="w-2.5 h-2.5 rounded-full ${notifGranted ? 'bg-emerald-400' : 'bg-amber-400'}"></span>
                    <span class="text-slate-300 font-semibold">${notifGranted ? 'Notifikasi Push HP Aktif' : 'Notifikasi Push Belum Aktif'}</span>
                </div>
                <div class="flex items-center gap-2">
                    <button type="button" onclick="closeModal(); openPwaInstallAndNotifModal();"
                        class="px-3 py-1.5 rounded-xl bg-asrama-card hover:bg-asrama-cardHover border border-asrama-border text-emerald-300 font-bold cursor-pointer">
                        Pengaturan Notif
                    </button>
                    <button type="button" onclick="closeModal(); handleLogout();"
                        class="px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 font-bold cursor-pointer">
                        Keluar
                    </button>
                </div>
            </div>
        </div>
        `,
        `<button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Tutup</button>`
    );
}

async function simpanProfilSaya() {
    if (!currentUser || !currentUser.id) return;
    let rawNama = (document.getElementById('prof-nama')?.value || '').trim();
    const rawHp = (document.getElementById('prof-nohp')?.value || '').trim();
    const cleanHp = cleanWaNumber(rawHp);

    if (!rawNama) {
        showToast('Nama lengkap tidak boleh kosong.', 'error');
        return;
    }
    const cleanNama = formatNamaSantri(rawNama);

    try {
        await window.FB.updateDoc(window.FB.doc(window.FB.db, 'pengurus', currentUser.id), {
            nama: cleanNama,
            noHp: cleanHp,
            updatedAt: new Date().toISOString()
        });
        currentUser.nama = cleanNama;
        currentUser.noHp = cleanHp;
        updateHeaderAndSidebarProfile();
        syncKamarMapFromAllSources();
        renderCurrentPage();
        closeModal();
        showToast('Profil Anda berhasil diperbarui!', 'success');
    } catch (err) {
        showToast('Gagal menyimpan profil: ' + err.message, 'error');
    }
}

function openAjukanMutasiMurobbiModal() {
    if (!currentUser) return;
    const curSektor = toCanonicalSektor(currentUser.sektor || SEKTOR_ASRAMA[0]);
    const curKamar = currentUser.kamar || '';
    const curDiv = String(currentUser.divisi || 'keamanan').toLowerCase();

    const buildKamarOptionsHtml = (sektorName, selectedKamar) => {
        const list = (kamarBySektor[toCanonicalSektor(sektorName)] || []);
        const opts = [
            `<option value="Tanpa Kamar Binaan" ${selectedKamar === 'Tanpa Kamar Binaan' ? 'selected' : ''}>Tanpa Kamar Binaan</option>`,
            ...list.map(k => `<option value="${escapeHtml(k.nama)}" ${k.nama === selectedKamar ? 'selected' : ''}>${escapeHtml(k.nama)}${k.murobbi && k.murobbi !== 'Belum Ada Murobbi' ? ` (${escapeHtml(k.murobbi)})` : ''}</option>`)
        ];
        return opts.join('');
    };

    window.onMutasiMurobbiSektorChange = function(newSec) {
        const kmrSel = document.getElementById('mut-mur-kamar');
        const infoEl = document.getElementById('mut-mur-routing-hint');
        if (kmrSel) {
            kmrSel.innerHTML = buildKamarOptionsHtml(newSec, '');
        }
        if (infoEl) {
            const lintas = !isSameSektor(newSec, curSektor);
            infoEl.innerHTML = lintas
                ? `<i class="ph-bold ph-info text-amber-300"></i> <span><strong>Lintas Sektor:</strong> Pengajuan ini akan ditinjau &amp; di-ACC oleh <strong>Kepala Asrama (Ust. Udin)</strong> atau <strong>Admin</strong> (Ketua Sektor asal tetap mendapat notifikasi info).</span>`
                : `<i class="ph-bold ph-info text-emerald-300"></i> <span><strong>Masih 1 Sektor / Pindah Divisi:</strong> Pengajuan ini akan ditinjau &amp; di-ACC oleh <strong>Ketua Sektor (${escapeHtml(formatShortSektor(curSektor))})</strong> atau <strong>Admin</strong>.</span>`;
        }
    };

    const divOpts = [
        { v: 'keamanan', l: 'Divisi Keamanan' },
        { v: 'kesehatan', l: 'Divisi Kesehatan' },
        { v: 'kebersihan', l: 'Divisi Kebersihan' },
        { v: 'kegiatan', l: 'Divisi Kegiatan' },
        { v: 'sarpras', l: 'Divisi Sarpras' }
    ];

    openModal(
        'Ajukan Perubahan Penugasan',
        `
        <div class="space-y-3 text-xs">
            <p class="text-slate-300">Penugasan saat ini: <strong class="text-white">${escapeHtml(formatShortSektor(curSektor))} • ${escapeHtml(curKamar || '-')} • ${escapeHtml(formatDivisiLabelProfile(curDiv))}</strong></p>

            <div>
                <label class="block text-slate-300 font-semibold mb-1">Sektor Tujuan</label>
                <select id="mut-mur-sektor" onchange="window.onMutasiMurobbiSektorChange(this.value)"
                    class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                    ${SEKTOR_ASRAMA.map(sec => `<option value="${escapeHtml(sec)}" ${isSameSektor(sec, curSektor) ? 'selected' : ''}>${escapeHtml(sec)}${isSameSektor(sec, curSektor) ? ' (Sektor Saat Ini)' : ' — Lintas Sektor'}</option>`).join('')}
                </select>
            </div>

            <div>
                <label class="block text-slate-300 font-semibold mb-1">Kamar Binaan Tujuan</label>
                <select id="mut-mur-kamar" class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                    ${buildKamarOptionsHtml(curSektor, curKamar)}
                </select>
            </div>

            <div>
                <label class="block text-slate-300 font-semibold mb-1">Divisi Tujuan</label>
                <select id="mut-mur-divisi" class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                    ${divOpts.map(d => `<option value="${d.v}" ${curDiv.includes(d.v) ? 'selected' : ''}>${d.l}</option>`).join('')}
                </select>
            </div>

            <div>
                <label class="block text-slate-300 font-semibold mb-1">Alasan Pengajuan</label>
                <textarea id="mut-mur-alasan" rows="3" placeholder="Tuliskan alasan pindah kamar atau perubahan divisi..."
                    class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white"></textarea>
            </div>

            <div id="mut-mur-routing-hint" class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-slate-200 flex items-start gap-2">
                <i class="ph-bold ph-info text-emerald-300 mt-0.5"></i>
                <span><strong>Masih 1 Sektor / Pindah Divisi:</strong> Pengajuan ini akan ditinjau &amp; di-ACC oleh <strong>Ketua Sektor (${escapeHtml(formatShortSektor(curSektor))})</strong> atau <strong>Admin</strong>.</span>
            </div>
        </div>
        `,
        `
        <button onclick="openProfilSayaModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 font-bold cursor-pointer">← Kembali</button>
        <button onclick="kirimPengajuanMutasiMurobbi()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-extrabold cursor-pointer">Kirim Pengajuan</button>
        `
    );
}

async function kirimPengajuanMutasiMurobbi() {
    if (!currentUser || !currentUser.id) return;
    const sektorAsal = toCanonicalSektor(currentUser.sektor || '');
    const kamarAsal = currentUser.kamar || 'Tanpa Kamar Binaan';
    const divisiAsal = String(currentUser.divisi || '').toLowerCase() || 'keamanan';

    const sektorTujuan = toCanonicalSektor(document.getElementById('mut-mur-sektor')?.value || sektorAsal);
    const kamarTujuan = document.getElementById('mut-mur-kamar')?.value || kamarAsal;
    const divisiTujuan = document.getElementById('mut-mur-divisi')?.value || divisiAsal;
    const alasan = (document.getElementById('mut-mur-alasan')?.value || '').trim();

    if (isSameSektor(sektorAsal, sektorTujuan) && kamarAsal === kamarTujuan && divisiAsal === divisiTujuan) {
        showToast('Tidak ada perubahan sektor, kamar, atau divisi yang dipilih.', 'error');
        return;
    }
    if (!alasan) {
        showToast('Mohon tuliskan alasan pengajuan perubahan.', 'error');
        return;
    }

    const isLintasSektor = !isSameSektor(sektorAsal, sektorTujuan);
    const createdAt = new Date().toISOString();

    try {
        await window.FB.addDoc(window.FB.collection(window.FB.db, 'pengajuan_mutasi_murobbi'), {
            murobbiId: currentUser.id,
            murobbiEmail: String(currentUser.email || '').toLowerCase().trim(),
            murobbiNama: currentUser.nama || '-',
            sektorAsal,
            kamarAsal,
            divisiAsal,
            sektorTujuan,
            kamarTujuan,
            divisiTujuan,
            isLintasSektor,
            alasan,
            status: 'menunggu',
            createdAt
        });

        closeModal();
        showToast('Pengajuan perubahan penugasan berhasil dikirim!', 'success');

        const ringkasanPerubahan = isLintasSektor
            ? `Pindah Lintas Sektor: ${formatShortSektor(sektorAsal)} (${kamarAsal}) → ${formatShortSektor(sektorTujuan)} (${kamarTujuan}), Div. ${divisiTujuan}`
            : `Perubahan 1 Sektor (${formatShortSektor(sektorAsal)}): ${kamarAsal} (${divisiAsal}) → ${kamarTujuan} (${divisiTujuan})`;

        if (typeof sendServerPush === 'function') {
            sendServerPush({
                eventType: 'pengajuan_mutasi_murobbi',
                sektor: sektorAsal,
                dariSektor: sektorAsal,
                keSektor: sektorTujuan,
                isLintasSektor,
                title: isLintasSektor ? 'Pengajuan Pindah Murobbi (Lintas Sektor)' : 'Pengajuan Pindah Kamar/Divisi Murobbi',
                body: `${currentUser.nama}: ${ringkasanPerubahan}. Alasan: ${alasan}`,
                page: 'acc_mutasi_murobbi'
            });
        }
    } catch (err) {
        showToast('Gagal mengirim pengajuan: ' + err.message, 'error');
    }
}

function renderAccMutasiMurobbiPage() {
    initMutasiMurobbiListener();
    const filter = window.mutasiMurobbiFilter || 'ALL';
    const visible = (window.mutasiMurobbiList || []).filter(item => canUserViewMutasiMurobbi(item, currentUser));
    const pendingCount = visible.filter(x => (x.status || 'menunggu') === 'menunggu').length;

    const filtered = visible.filter(item => {
        const st = item.status || 'menunggu';
        if (filter !== 'ALL' && st !== filter) return false;
        return true;
    });

    const stBadge = (st) => {
        if (st === 'disetujui') return `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">Disetujui (ACC)</span>`;
        if (st === 'ditolak') return `<span class="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold">Ditolak</span>`;
        return `<span class="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">Menunggu Tinjauan</span>`;
    };

    return `
        <div class="space-y-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 class="text-xl font-extrabold text-white flex items-center gap-2">
                        <i class="ph-bold ph-user-gear text-amber-400"></i> Pengajuan Pindah Kamar / Divisi Murobbi
                    </h2>
                    <p class="text-xs text-slate-300 mt-0.5">
                        1 Sektor / Pindah Divisi ditinjau Ketua Sektor &amp; Admin • Lintas Sektor ditinjau Kepala Asrama &amp; Admin.
                    </p>
                </div>
                <select onchange="window.mutasiMurobbiFilter = this.value; renderCurrentPage();"
                    class="px-3 py-2 rounded-xl bg-asrama-card border border-asrama-border text-xs text-white font-semibold self-start sm:self-auto">
                    <option value="ALL" ${filter === 'ALL' ? 'selected' : ''}>Semua Status (${visible.length})</option>
                    <option value="menunggu" ${filter === 'menunggu' ? 'selected' : ''}>Menunggu ACC (${pendingCount})</option>
                    <option value="disetujui" ${filter === 'disetujui' ? 'selected' : ''}>Disetujui</option>
                    <option value="ditolak" ${filter === 'ditolak' ? 'selected' : ''}>Ditolak</option>
                </select>
            </div>

            <div class="space-y-3">
                ${filtered.length === 0 ? `
                    <div class="p-8 bg-asrama-card border border-asrama-border rounded-2xl text-center text-xs text-slate-400">
                        <i class="ph ph-tray text-3xl text-slate-500 mb-2 block"></i>
                        Belum ada pengajuan perubahan kamar / divisi Murobbi pada filter ini.
                    </div>
                ` : filtered.map(item => {
                    const st = item.status || 'menunggu';
                    const canAct = st === 'menunggu' && canUserReviewMutasiMurobbi(item, currentUser);
                    const scopeBadge = item.isLintasSektor
                        ? `<span class="px-2 py-0.5 rounded bg-purple-500/20 border border-purple-500/40 text-purple-300 text-[10px] font-bold">Lintas Sektor (ACC Kepala Asrama / Admin)</span>`
                        : `<span class="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[10px] font-bold">1 Sektor / Divisi (ACC Ketua Sektor / Admin)</span>`;
                    return `
                        <div class="bg-asrama-card border border-asrama-border rounded-2xl p-4 space-y-2.5 text-xs">
                            <div class="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <div class="flex items-center gap-1.5 flex-wrap">
                                        ${scopeBadge}
                                        ${stBadge(st)}
                                    </div>
                                    <h3 class="text-sm font-extrabold text-white mt-1.5">${escapeHtml(formatNamaSantri(item.murobbiNama || '-'))}</h3>
                                    <p class="text-[11px] text-slate-400">${escapeHtml(item.murobbiEmail || '-')}</p>
                                </div>
                                <span class="text-[11px] text-slate-400">${item.createdAt ? formatTanggalHari(String(item.createdAt).slice(0, 10)) : '-'}</span>
                            </div>

                            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-asrama-bg border border-asrama-border rounded-xl p-3">
                                <div>
                                    <p class="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Penugasan Asal</p>
                                    <p class="text-slate-200 font-semibold mt-0.5">${escapeHtml(formatShortSektor(item.sektorAsal))} • ${escapeHtml(item.kamarAsal || '-')}</p>
                                    <p class="text-[11px] text-slate-400">${escapeHtml(formatDivisiLabelProfile(item.divisiAsal))}</p>
                                </div>
                                <div>
                                    <p class="text-[10px] uppercase tracking-wider text-emerald-400 font-bold">Penugasan Tujuan</p>
                                    <p class="text-white font-extrabold mt-0.5">${escapeHtml(formatShortSektor(item.sektorTujuan))} • ${escapeHtml(item.kamarTujuan || '-')}</p>
                                    <p class="text-[11px] text-emerald-300">${escapeHtml(formatDivisiLabelProfile(item.divisiTujuan))}</p>
                                </div>
                            </div>

                            ${item.alasan ? `<p class="text-slate-200 bg-asrama-bg border border-asrama-border rounded-xl p-2.5"><strong>Alasan:</strong> ${escapeHtml(item.alasan)}</p>` : ''}
                            ${item.catatanAcc ? `<p class="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-2"><strong>Catatan Peninjau:</strong> ${escapeHtml(item.catatanAcc)} (${escapeHtml(item.diprosesOleh || '-')})</p>` : ''}

                            ${canAct ? `
                                <div class="flex flex-wrap items-center gap-2 pt-1">
                                    <button onclick="prosesMutasiMurobbi('${item.id}', 'disetujui')"
                                        class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer">
                                        Setujui (ACC) &amp; Terapkan
                                    </button>
                                    <button onclick="prosesMutasiMurobbi('${item.id}', 'ditolak')"
                                        class="px-3.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-bold cursor-pointer">
                                        Tolak
                                    </button>
                                </div>
                            ` : (st === 'menunggu' ? `<p class="text-[11px] text-amber-300 italic">Menunggu persetujuan ${item.isLintasSektor ? 'Kepala Asrama / Admin' : 'Ketua Sektor / Admin'}.</p>` : '')}
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;
}

async function prosesMutasiMurobbi(id, newStatus) {
    const item = (window.mutasiMurobbiList || []).find(x => x.id === id);
    if (!item) return;
    if (!canUserReviewMutasiMurobbi(item, currentUser)) {
        showToast('Anda tidak memiliki wewenang untuk memproses pengajuan ini.', 'error');
        return;
    }
    const catatan = await window.appPrompt(newStatus === 'disetujui' ? 'Catatan persetujuan (opsional):' : 'Alasan penolakan (opsional):', '');
    if (catatan === null) return;

    try {
        const nowIso = new Date().toISOString();
        await window.FB.updateDoc(window.FB.doc(window.FB.db, 'pengajuan_mutasi_murobbi', id), {
            status: newStatus,
            catatanAcc: catatan.trim(),
            diprosesOleh: currentUser?.nama || 'Pimpinan',
            updatedAt: nowIso
        });

        if (newStatus === 'disetujui') {
            let targetDocId = item.murobbiId;
            if (!targetDocId && item.murobbiEmail) {
                const matchP = (pengurusList || []).find(p => String(p.email || '').toLowerCase() === String(item.murobbiEmail || '').toLowerCase());
                if (matchP) targetDocId = matchP.id;
            }
            if (targetDocId) {
                await window.FB.updateDoc(window.FB.doc(window.FB.db, 'pengurus', targetDocId), {
                    sektor: toCanonicalSektor(item.sektorTujuan),
                    kamar: item.kamarTujuan || 'Tanpa Kamar Binaan',
                    divisi: item.divisiTujuan || 'keamanan',
                    updatedAt: nowIso
                });
            }
        }

        // Simpan juga ke murobbi_notif supaya muncul di lonceng aplikasi Murobbi
        try {
            await window.FB.addDoc(window.FB.collection(window.FB.db, 'murobbi_notif'), {
                sektor: toCanonicalSektor(item.sektorTujuan || item.sektorAsal),
                kamar: item.kamarTujuan || item.kamarAsal || '',
                targetEmail: item.murobbiEmail || '',
                judul: `Pengajuan Pindah Kamar/Divisi ${newStatus === 'disetujui' ? 'Disetujui' : 'Ditolak'}`,
                pesan: `Pengajuan perubahan ke ${formatShortSektor(item.sektorTujuan)} • ${item.kamarTujuan} (${formatDivisiLabelProfile(item.divisiTujuan)}) telah ${newStatus} oleh ${currentUser?.nama || 'Pimpinan'}.${catatan.trim() ? ` Catatan: ${catatan.trim()}` : ''}`,
                oleh: currentUser?.nama || 'Pimpinan',
                dibaca: false,
                createdAt: nowIso
            });
        } catch (_) {}

        if (typeof sendServerPush === 'function') {
            sendServerPush({
                eventType: 'pengajuan_mutasi_murobbi_hasil',
                targetEmail: item.murobbiEmail || '',
                sektor: toCanonicalSektor(item.sektorTujuan || item.sektorAsal),
                kamar: item.kamarTujuan || item.kamarAsal || '',
                title: `Perubahan Penugasan ${newStatus === 'disetujui' ? 'Disetujui (ACC)' : 'Ditolak'}`,
                body: `Pengajuan pindah ke ${formatShortSektor(item.sektorTujuan)} • ${item.kamarTujuan} (${formatDivisiLabelProfile(item.divisiTujuan)}) telah ${newStatus} oleh ${currentUser?.nama || 'Pimpinan'}.${catatan.trim() ? ` Catatan: ${catatan.trim()}` : ''}`,
                page: 'beranda'
            });
        }

        showToast(`Pengajuan Murobbi berhasil ${newStatus}!`, 'success');
    } catch (err) {
        showToast('Gagal memproses pengajuan: ' + err.message, 'error');
    }
}
