// =========================================================================
// MODUL IZIN MUROBBI (PULANG / ACARA) — SIAN & SIAP
// =========================================================================
window.izinMurobbiList = window.izinMurobbiList || [];
window.izinMurobbiTab = window.izinMurobbiTab || 'daftar';
window.izinMurobbiListenerAttached = Boolean(window.izinMurobbiListenerAttached);

function initIzinMurobbiListener() {
    if (window.izinMurobbiListenerAttached || !window.FB?.db) return;
    window.izinMurobbiListenerAttached = true;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 60);
    const cutoffIso = cutoff.toISOString();
    const q = window.FB.query(
        window.FB.collection(window.FB.db, 'izin_murobbi'),
        window.FB.where('createdAt', '>=', cutoffIso)
    );
    const unsub = window.FB.onSnapshot(q, (snap) => {
        window.izinMurobbiList = snap.docs.map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        if (typeof currentPage !== 'undefined' && currentPage === 'izin_murobbi') {
            renderCurrentPage();
        }
    });
    if (typeof window.registerRealtimeUnsubscribe === 'function') {
        window.registerRealtimeUnsubscribe(() => {
            try { unsub(); } catch (_) {}
            window.izinMurobbiListenerAttached = false;
            window.izinMurobbiList = [];
        });
    }
}

function renderIzinMurobbiPage() {
    initIzinMurobbiListener();
    const isAdmin = isRecordAdmin(currentUser);
    const isKa = isRecordKetuaAsrama(currentUser);
    const isKl = isRecordKetuaLantai(currentUser);
    const myEmail = String(currentUser?.email || '').toLowerCase().trim();
    const mySektor = currentUser?.sektor || '';

    const list = (window.izinMurobbiList || []).filter(item => {
        if (isAdmin || isKa) return true;
        if (isKl && isSameSektor(item.sektor, mySektor)) return true;
        return String(item.murobbiEmail || '').toLowerCase().trim() === myEmail;
    });

    const cntPending = list.filter(x => (x.status || 'pending') === 'pending').length;
    const cntAcc = list.filter(x => x.status === 'disetujui').length;

    const rekanSatuSektor = (typeof pengurusList !== 'undefined' ? pengurusList : []).filter(p =>
        String(p.email || '').toLowerCase().trim() !== myEmail &&
        String(p.status || 'aktif').toLowerCase() !== 'pending' &&
        isSameSektor(p.sektor, mySektor)
    ).sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));

    const stBadge = (st) => {
        if (st === 'disetujui') return `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">Disetujui (ACC)</span>`;
        if (st === 'ditolak') return `<span class="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold">Ditolak</span>`;
        return `<span class="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">Menunggu ACC Kepala Asrama</span>`;
    };

    const today = getTodayIso();

    return `
        <div class="space-y-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 class="text-xl font-extrabold text-white flex items-center gap-2">
                        <i class="ph-bold ph-suitcase-rolling text-sky-400"></i> Izin Murobbi (Pulang / Acara)
                    </h2>
                    <p class="text-xs text-slate-300 mt-0.5">Pengajuan izin Murobbi — diketahui Ketua Sektor dan di-ACC oleh Kepala Asrama.</p>
                </div>
                <button onclick="openAjukanIzinMurobbiModal()" class="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto">
                    <i class="ph-bold ph-plus"></i> Ajukan Izin Murobbi
                </button>
            </div>

            <div class="grid grid-cols-3 gap-3">
                <div class="bg-asrama-card border border-asrama-border rounded-2xl p-3.5">
                    <p class="text-[11px] text-slate-400">Total Pengajuan</p>
                    <p class="text-xl font-extrabold text-white mt-0.5">${list.length}</p>
                </div>
                <div class="bg-asrama-card border border-amber-500/30 rounded-2xl p-3.5">
                    <p class="text-[11px] text-amber-300">Menunggu ACC</p>
                    <p class="text-xl font-extrabold text-amber-300 mt-0.5">${cntPending}</p>
                </div>
                <div class="bg-asrama-card border border-emerald-500/30 rounded-2xl p-3.5">
                    <p class="text-[11px] text-emerald-300">Disetujui</p>
                    <p class="text-xl font-extrabold text-emerald-300 mt-0.5">${cntAcc}</p>
                </div>
            </div>

            <div class="space-y-3">
                ${list.length === 0 ? `
                    <div class="p-8 bg-asrama-card border border-asrama-border rounded-2xl text-center text-xs text-slate-400">
                        Belum ada pengajuan izin Murobbi.
                    </div>
                ` : list.map(item => `
                    <div class="bg-asrama-card border border-asrama-border rounded-2xl p-4 space-y-2.5">
                        <div class="flex flex-wrap items-start justify-between gap-2">
                            <div>
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-bold">${escapeHtml(item.jenis || 'Pulang')}</span>
                                    ${stBadge(item.status || 'pending')}
                                </div>
                                <h3 class="text-sm font-extrabold text-white mt-1.5">${escapeHtml(item.murobbiNama || '-')}</h3>
                                <p class="text-[11px] text-slate-400">${escapeHtml(formatShortSektor(item.sektor || '-'))}${item.kamar ? ` • ${escapeHtml(item.kamar)}` : ''}</p>
                            </div>
                            <div class="text-right text-[11px] text-slate-300">
                                <p>Pergi: <strong class="text-white">${formatTanggalHari(item.tanggalPergi)}</strong></p>
                                <p>Kembali: <strong class="text-amber-300">${formatTanggalHari(item.tanggalKembali)}</strong></p>
                            </div>
                        </div>
                        ${item.alasan ? `<p class="text-xs text-slate-200 bg-asrama-bg border border-asrama-border rounded-xl p-2.5">${escapeHtml(item.alasan)}</p>` : ''}
                        ${item.penggantiNama ? `<p class="text-[11px] text-teal-300 bg-teal-500/10 border border-teal-500/30 rounded-xl px-3 py-1.5"><i class="ph-bold ph-user-switch mr-1"></i> Titip Kamar ke: <strong>${escapeHtml(item.penggantiNama)}</strong></p>` : ''}
                        ${item.catatanAcc ? `<p class="text-[11px] text-slate-300 bg-asrama-bg border border-asrama-border rounded-xl px-3 py-1.5"><strong>Catatan Kepala Asrama:</strong> ${escapeHtml(item.catatanAcc)} ${item.diprosesOleh ? `(${escapeHtml(item.diprosesOleh)})` : ''}</p>` : ''}
                        ${(isKa || isAdmin) && (item.status || 'pending') === 'pending' ? `
                            <div class="flex flex-wrap items-center gap-2 pt-1">
                                <button onclick="prosesIzinMurobbi('${item.id}', 'disetujui')" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">Setujui (ACC)</button>
                                <button onclick="prosesIzinMurobbi('${item.id}', 'ditolak')" class="px-3.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-xs font-bold cursor-pointer">Tolak</button>
                            </div>
                        ` : ''}
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    // Simpan daftar rekan ke window untuk dipakai modal
    window._izinMurobbiRekanList = rekanSatuSektor;
}

function openAjukanIzinMurobbiModal() {
    const today = getTodayIso();
    const mySektor = currentUser?.sektor || '';
    const myEmail = String(currentUser?.email || '').toLowerCase().trim();
    const rekanList = (typeof pengurusList !== 'undefined' ? pengurusList : []).filter(p =>
        String(p.email || '').toLowerCase().trim() !== myEmail &&
        String(p.status || 'aktif').toLowerCase() !== 'pending' &&
        isSameSektor(p.sektor, mySektor)
    ).sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));

    openModal('Ajukan Izin Murobbi', `
        <div class="space-y-3 text-xs">
            <div>
                <label class="block text-slate-300 font-semibold mb-1">Jenis Izin</label>
                <select id="im-jenis" class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                    <option value="Pulang">Pulang</option>
                    <option value="Sakit">Sakit</option>
                    <option value="Acara Keluarga / Pribadi">Acara Keluarga / Pribadi</option>
                    <option value="Tugas Luar">Tugas Luar</option>
                </select>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-slate-300 font-semibold mb-1">Tanggal Pergi</label>
                    <input id="im-pergi" type="date" value="${today}" class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                </div>
                <div>
                    <label class="block text-slate-300 font-semibold mb-1">Tanggal Kembali</label>
                    <input id="im-kembali" type="date" value="${today}" class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                </div>
            </div>
            <div>
                <label class="block text-slate-300 font-semibold mb-1">Titip Kamar ke Ustadz (1 Sektor — Opsional)</label>
                <select id="im-pengganti" class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                    <option value="">-- Tidak titip / opsional --</option>
                    ${rekanList.map(r => `<option value="${escapeHtml(r.nama)}">${escapeHtml(r.nama)}${r.kamar && r.kamar !== 'Semua Kamar' ? ` (${escapeHtml(r.kamar)})` : ''}</option>`).join('')}
                </select>
            </div>
            <div>
                <label class="block text-slate-300 font-semibold mb-1">Alasan / Keterangan</label>
                <textarea id="im-alasan" rows="3" placeholder="Tuliskan keperluan izin..." class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white"></textarea>
            </div>
        </div>
    `, `
        <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-card border border-asrama-border text-slate-300 text-xs font-bold cursor-pointer">Batal</button>
        <button type="button" onclick="simpanIzinMurobbi()" class="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold cursor-pointer">Kirim Pengajuan</button>
    `);
}

async function simpanIzinMurobbi() {
    const jenis = document.getElementById('im-jenis')?.value || 'Pulang';
    const tanggalPergi = document.getElementById('im-pergi')?.value || getTodayIso();
    const tanggalKembali = document.getElementById('im-kembali')?.value || tanggalPergi;
    const penggantiNama = document.getElementById('im-pengganti')?.value || '';
    const alasan = document.getElementById('im-alasan')?.value.trim() || '';

    if (!alasan) {
        showToast('Mohon isi alasan/keterangan izin.', 'error');
        return;
    }

    try {
        await window.FB.addDoc(window.FB.collection(window.FB.db, 'izin_murobbi'), {
            murobbiNama: currentUser?.nama || '-',
            murobbiEmail: String(currentUser?.email || '').toLowerCase().trim(),
            sektor: toCanonicalSektor(currentUser?.sektor || ''),
            kamar: currentUser?.kamar || '-',
            jenis,
            tanggalPergi,
            tanggalKembali,
            penggantiNama,
            alasan,
            status: 'pending',
            createdAt: new Date().toISOString()
        });
        closeModal();
        showToast('Pengajuan izin Murobbi berhasil dikirim!', 'success');

        if (typeof sendServerPush === 'function') {
            sendServerPush({
                eventType: 'izin_murobbi_baru',
                sektor: toCanonicalSektor(currentUser?.sektor || ''),
                title: `Pengajuan Izin Murobbi (${jenis})`,
                body: `${currentUser?.nama || 'Murobbi'} (${formatShortSektor(currentUser?.sektor || '')}) mengajukan izin ${jenis} (${tanggalPergi} s/d ${tanggalKembali}).${penggantiNama ? ` Titip ke: ${penggantiNama}.` : ''}`,
                page: 'izin_murobbi'
            });
        }
    } catch (err) {
        showToast('Gagal mengirim pengajuan: ' + err.message, 'error');
    }
}

async function prosesIzinMurobbi(id, newStatus) {
    const catatanAcc = (await window.appPrompt(newStatus === 'disetujui' ? 'Catatan ACC (opsional):' : 'Alasan penolakan (opsional):', '')) ?? null;
    if (catatanAcc === null) return;
    try {
        await window.FB.updateDoc(window.FB.doc(window.FB.db, 'izin_murobbi', id), {
            status: newStatus,
            catatanAcc: catatanAcc.trim(),
            diprosesOleh: currentUser?.nama || 'Kepala Asrama',
            updatedAt: new Date().toISOString()
        });
        showToast(`Pengajuan izin Murobbi ${newStatus === 'disetujui' ? 'disetujui' : 'ditolak'}.`, 'success');
        const item = (window.izinMurobbiList || []).find(x => x.id === id);
        if (item && typeof sendServerPush === 'function') {
            sendServerPush({
                eventType: 'izin_murobbi_hasil',
                targetEmail: item.murobbiEmail || '',
                title: `Izin Murobbi ${newStatus === 'disetujui' ? 'Disetujui' : 'Ditolak'}`,
                body: `Pengajuan izin ${item.jenis || 'Pulang'} Anda telah ${newStatus === 'disetujui' ? 'disetujui (ACC)' : 'ditolak'} oleh ${currentUser?.nama || 'Kepala Asrama'}.${catatanAcc.trim() ? ` Catatan: ${catatanAcc.trim()}` : ''}`,
                page: 'izin_murobbi'
            });
        }
    } catch (err) {
        showToast('Gagal memproses: ' + err.message, 'error');
    }
}
