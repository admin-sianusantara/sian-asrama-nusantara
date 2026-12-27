// =========================================================================
// MODUL BK ASRAMA (BIMBINGAN KONSELING SMP & SMA) — SIAN & SIAP
// Hak akses ketat: hanya Admin dan pengurus dengan role isBkSmp / isBkSma.
// =========================================================================
window.bkKonselingList = window.bkKonselingList || [];
window.bkFilterJenjang = window.bkFilterJenjang || 'ALL';
window.bkFilterTingkat = window.bkFilterTingkat || 'ALL';
window.bkSearchQuery = window.bkSearchQuery || '';

function hasBkAccess(u) {
    if (!u) return false;
    return isRecordAdmin(u) || u.isBkSmp === true || u.isBkSma === true;
}

function getBkAllowedJenjangs(u) {
    if (!u) return [];
    if (isRecordAdmin(u)) return ['SMP', 'SMA'];
    const out = [];
    if (u.isBkSmp === true) out.push('SMP');
    if (u.isBkSma === true) out.push('SMA');
    return out;
}

function detectSantriJenjangBk(s) {
    if (!s) return 'SMP';
    if (s.jenjang) {
        const j = String(s.jenjang).toUpperCase();
        if (j === 'SMP' || j === 'SMA') return j;
    }
    const k = String(s.kelas || '').trim().toUpperCase();
    if (/^(X|XI|XII|10|11|12)\b/.test(k)) return 'SMA';
    return 'SMP';
}

function renderBkAsrama() {
    if (!hasBkAccess(currentUser)) {
        return `<div class="p-8 bg-asrama-card border border-asrama-border rounded-2xl text-center text-xs text-rose-300">Akses ditolak: Menu ini khusus tim BK Asrama &amp; Admin.</div>`;
    }
    const allowed = getBkAllowedJenjangs(currentUser);
    const q = (window.bkSearchQuery || '').toLowerCase();
    const fJenj = window.bkFilterJenjang || 'ALL';
    const fTing = window.bkFilterTingkat || 'ALL';

    const scoped = (window.bkKonselingList || []).filter(item => {
        const jenj = String(item.jenjang || 'SMP').toUpperCase();
        if (!allowed.includes(jenj)) return false;
        if (fJenj !== 'ALL' && jenj !== fJenj) return false;
        if (fTing !== 'ALL' && (item.tingkat || 'Ringan') !== fTing) return false;
        if (q) {
            const hay = `${item.santriNama || ''} ${item.kamar || ''} ${item.kategori || ''} ${item.catatan || ''} ${item.konselor || ''} ${item.tindakLanjut || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const cntRingan = scoped.filter(x => (x.tingkat || 'Ringan') === 'Ringan').length;
    const cntPantauan = scoped.filter(x => x.tingkat === 'Pantauan').length;
    const cntIntensif = scoped.filter(x => x.tingkat === 'Intensif').length;

    const tingkatBadge = (t) => {
        if (t === 'Intensif') return `<span class="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold">Pendampingan Intensif</span>`;
        if (t === 'Pantauan') return `<span class="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">Perlu Pantauan</span>`;
        return `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">Ringan / Aman</span>`;
    };

    return `
        <div class="space-y-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 class="text-xl font-extrabold text-white flex items-center gap-2">
                        <i class="ph-bold ph-heart-half text-pink-400"></i> BK Asrama — Catatan Konseling (${allowed.join(' & ')})
                    </h2>
                    <p class="text-xs text-slate-300 mt-0.5">
                        Ruang catatan rahasia khusus tim BK (${allowed.join(' / ')}) &amp; Pimpinan untuk mendampingi santri secara berkesinambungan.
                    </p>
                </div>
                <button onclick="openTambahBkModal()" class="px-4 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto">
                    <i class="ph-bold ph-plus-circle text-base"></i> Catat Konseling
                </button>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div class="bg-asrama-card border border-asrama-border rounded-2xl p-3 text-center">
                    <p class="text-[11px] text-slate-400 font-semibold">Total Sesi</p>
                    <p class="text-xl font-extrabold text-white mt-0.5">${scoped.length}</p>
                </div>
                <div class="bg-asrama-card border border-emerald-500/30 rounded-2xl p-3 text-center">
                    <p class="text-[11px] text-emerald-300 font-semibold">Ringan / Aman</p>
                    <p class="text-xl font-extrabold text-white mt-0.5">${cntRingan}</p>
                </div>
                <div class="bg-asrama-card border border-amber-500/30 rounded-2xl p-3 text-center">
                    <p class="text-[11px] text-amber-300 font-semibold">Perlu Pantauan</p>
                    <p class="text-xl font-extrabold text-white mt-0.5">${cntPantauan}</p>
                </div>
                <div class="bg-asrama-card border border-rose-500/30 rounded-2xl p-3 text-center">
                    <p class="text-[11px] text-rose-300 font-semibold">Intensif</p>
                    <p class="text-xl font-extrabold text-white mt-0.5">${cntIntensif}</p>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-asrama-card border border-asrama-border rounded-2xl p-3.5">
                <input type="text" value="${escapeHtml(window.bkSearchQuery || '')}" oninput="window.bkSearchQuery = this.value; renderCurrentPage();" placeholder="Cari nama santri, topik, catatan..." class="border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                ${allowed.length > 1 ? `
                    <select onchange="window.bkFilterJenjang = this.value; renderCurrentPage();" class="border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                        <option value="ALL" ${fJenj === 'ALL' ? 'selected' : ''}>Semua Jenjang (SMP &amp; SMA)</option>
                        <option value="SMP" ${fJenj === 'SMP' ? 'selected' : ''}>Jenjang SMP</option>
                        <option value="SMA" ${fJenj === 'SMA' ? 'selected' : ''}>Jenjang SMA</option>
                    </select>
                ` : `<div class="px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-pink-300 font-bold flex items-center">Jenjang: BK ${allowed[0]}</div>`}
                <select onchange="window.bkFilterTingkat = this.value; renderCurrentPage();" class="border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                    <option value="ALL" ${fTing === 'ALL' ? 'selected' : ''}>Semua Tingkat Perhatian</option>
                    <option value="Intensif" ${fTing === 'Intensif' ? 'selected' : ''}>Pendampingan Intensif</option>
                    <option value="Pantauan" ${fTing === 'Pantauan' ? 'selected' : ''}>Perlu Pantauan</option>
                    <option value="Ringan" ${fTing === 'Ringan' ? 'selected' : ''}>Ringan / Aman</option>
                </select>
            </div>

            <div class="space-y-3">
                ${scoped.length === 0 ? `
                    <div class="p-8 bg-asrama-card border border-asrama-border rounded-2xl text-center text-xs text-slate-400">
                        <i class="ph ph-heart-half text-3xl text-slate-500 mb-2 block"></i>
                        Belum ada catatan konseling pada filter ini.
                    </div>
                ` : scoped.map(item => `
                    <div class="bg-asrama-card border ${item.tingkat === 'Intensif' ? 'border-rose-500/45' : 'border-asrama-border'} rounded-2xl p-4 space-y-2.5">
                        <div class="flex flex-wrap items-start justify-between gap-2">
                            <div class="min-w-0">
                                <div class="flex flex-wrap items-center gap-2">
                                    <button type="button" onclick="openBkTimelineModal('${escapeHtml(item.santriId || '')}', '${escapeHtml(item.santriNama || '')}')" class="text-sm font-extrabold text-white hover:text-pink-300 underline decoration-pink-500/40 underline-offset-2 cursor-pointer">${escapeHtml(item.santriNama || '-')}</button>
                                    <span class="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-bold">${escapeHtml(item.jenjang || '-')}</span>
                                    ${tingkatBadge(item.tingkat || 'Ringan')}
                                </div>
                                <p class="text-[11px] text-slate-400 mt-1">
                                    ${escapeHtml(item.jenisSesi || 'Curhat')} • <strong>${escapeHtml(item.kategori || '-')}</strong> • Kamar ${escapeHtml(item.kamar || '-')} (${formatShortSektor(item.sektor)}) • Konselor: <strong class="text-slate-200">${escapeHtml(item.konselor || '-')}</strong> • ${item.tanggal ? formatTanggalHari(item.tanggal) : ''}
                                </p>
                            </div>
                        </div>
                        <p class="text-xs text-slate-200 bg-asrama-bg border border-asrama-border rounded-xl p-3 whitespace-pre-wrap leading-relaxed">${escapeHtml(item.catatan || '-')}</p>
                        ${(item.tindakLanjut || item.tanggalFollowUp) ? `
                            <div class="text-[11px] text-pink-200 bg-pink-500/10 border border-pink-500/30 rounded-xl px-3 py-2">
                                <strong>Tindak Lanjut:</strong> ${escapeHtml(item.tindakLanjut || '-')}
                                ${item.tanggalFollowUp ? `<span class="ml-2 text-amber-300 font-bold">(Follow-up: ${formatTanggalHari(item.tanggalFollowUp)})</span>` : ''}
                            </div>
                        ` : ''}
                        <div class="flex justify-end gap-2 pt-1">
                            <button onclick="openBkTimelineModal('${escapeHtml(item.santriId || '')}', '${escapeHtml(item.santriNama || '')}')" class="px-3 py-1 rounded-lg bg-asrama-bg border border-asrama-border text-slate-300 hover:text-white text-[11px] font-semibold cursor-pointer">Riwayat Santri</button>
                            ${(isRecordAdmin(currentUser) || item.konselorEmail === currentUser?.email) ? `
                                <button onclick="hapusCatatanBk('${item.id}')" class="px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] font-bold cursor-pointer">Hapus</button>
                            ` : ''}
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function openTambahBkModal() {
    const allowed = getBkAllowedJenjangs(currentUser);
    const pool = (santriList || []).filter(s => allowed.includes(detectSantriJenjangBk(s)))
        .sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || '')));

    openModal(
        `Catat Sesi Konseling BK (${allowed.join(' & ')})`,
        `
        <div class="space-y-3 text-left">
            <div>
                <label class="block text-xs font-semibold text-slate-200 mb-1">Cari &amp; Pilih Santri *</label>
                <input id="bk-santri-search" type="text" oninput="filterBkSantriDropdown(this.value)" placeholder="Ketik nama santri / kamar..." class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white mb-1.5">
                <select id="bk-santri-id" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                    ${pool.map(s => `<option value="${s.id}" data-search="${escapeHtml((s.nama + ' ' + s.kamar + ' ' + s.kelas).toLowerCase())}">${escapeHtml(s.nama)} — ${escapeHtml(s.kamar || '-')} (${detectSantriJenjangBk(s)} ${escapeHtml(s.kelas || '')})</option>`).join('')}
                </select>
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Jenis Sesi</label>
                    <select id="bk-jenis-sesi" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                        <option value="Curhat / Cerita Ringan">Curhat / Cerita Ringan</option>
                        <option value="Konseling Masalah">Konseling Masalah</option>
                        <option value="Follow-up">Follow-up</option>
                        <option value="Pendampingan Khusus">Pendampingan Khusus</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Kategori Topik</label>
                    <select id="bk-kategori" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                        <option value="Adaptasi & Betah di Pondok">Adaptasi &amp; Betah di Pondok</option>
                        <option value="Pertemanan & Sosial">Pertemanan &amp; Sosial</option>
                        <option value="Keluarga">Keluarga</option>
                        <option value="Akademik / Belajar">Akademik / Belajar</option>
                        <option value="Ibadah & Disiplin">Ibadah &amp; Disiplin</option>
                        <option value="Emosi / Kesehatan Mental">Emosi / Kesehatan Mental</option>
                        <option value="Lainnya">Lainnya</option>
                    </select>
                </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Tingkat Perhatian</label>
                    <select id="bk-tingkat" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                        <option value="Ringan">Ringan / Aman</option>
                        <option value="Pantauan">Perlu Pantauan</option>
                        <option value="Intensif">Pendampingan Intensif (Kirim Notif BK)</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Tanggal Follow-up (Opsional)</label>
                    <input id="bk-followup-tgl" type="date" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                </div>
            </div>
            <div>
                <label class="block text-xs font-semibold text-slate-200 mb-1">Ringkasan Cerita / Hasil Konseling *</label>
                <textarea id="bk-catatan" rows="3" placeholder="Tulis poin penting hasil curhat/konseling untuk diketahui bersama tim BK..." class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white"></textarea>
            </div>
            <div>
                <label class="block text-xs font-semibold text-slate-200 mb-1">Rencana Tindak Lanjut (Opsional)</label>
                <input id="bk-tindak-lanjut" type="text" placeholder="Contoh: Ajak ngobrol lagi pekan depan / koordinasi wali kelas" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
            </div>
        </div>
        `,
        `
        <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Batal</button>
        <button onclick="submitCatatanBk()" class="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-extrabold cursor-pointer">Simpan Catatan BK</button>
        `
    );
}

function filterBkSantriDropdown(q) {
    const low = String(q || '').toLowerCase();
    const sel = document.getElementById('bk-santri-id');
    if (!sel) return;
    let firstVisible = -1;
    Array.from(sel.options).forEach((opt, idx) => {
        const match = !low || String(opt.dataset.search || '').includes(low);
        opt.hidden = !match;
        if (match && firstVisible === -1) firstVisible = idx;
    });
    if (firstVisible !== -1) sel.selectedIndex = firstVisible;
}

async function submitCatatanBk() {
    const santriId = document.getElementById('bk-santri-id')?.value;
    const s = (santriList || []).find(x => x.id === santriId);
    const catatan = (document.getElementById('bk-catatan')?.value || '').trim();
    if (!s || !catatan) {
        showToast('Pilih santri dan isi catatan konseling!', 'error');
        return;
    }
    const jenjang = detectSantriJenjangBk(s);
    const jenisSesi = document.getElementById('bk-jenis-sesi')?.value || 'Curhat / Cerita Ringan';
    const kategori = document.getElementById('bk-kategori')?.value || 'Lainnya';
    const tingkat = document.getElementById('bk-tingkat')?.value || 'Ringan';
    const tanggalFollowUp = document.getElementById('bk-followup-tgl')?.value || '';
    const tindakLanjut = (document.getElementById('bk-tindak-lanjut')?.value || '').trim();
    const today = getTodayIso();

    try {
        const ref = await window.FB.addDoc(window.FB.collection(window.FB.db, 'bk_konseling'), {
            santriId: s.id,
            santriNama: s.nama || '-',
            kelas: s.kelas || '',
            jenjang,
            sektor: toCanonicalSektor(s.sektor),
            kamar: s.kamar || '-',
            jenisSesi,
            kategori,
            tingkat,
            catatan,
            tindakLanjut,
            tanggalFollowUp,
            tanggal: today,
            konselor: currentUser?.nama || 'BK Asrama',
            konselorEmail: currentUser?.email || '',
            createdAt: new Date().toISOString()
        });
        closeModal();
        showToast('Catatan konseling BK berhasil disimpan.', 'success');

        if (tingkat === 'Intensif') {
            sendServerPush({
                eventType: 'bk_intensif',
                jenjang,
                sektor: toCanonicalSektor(s.sektor),
                kamar: s.kamar || '',
                title: `SIAN · BK ${jenjang} (Pendampingan Intensif)`,
                body: `${s.nama} (${s.kamar || '-'}) — ${kategori}. Dicatat oleh ${currentUser?.nama || 'BK Asrama'}.`,
                targetUrl: '/?nav=bk_asrama',
                dedupId: `bk_intensif_${ref.id}`
            });
        }
    } catch (err) {
        showToast('Gagal menyimpan catatan BK: ' + err.message, 'error');
    }
}

function openBkTimelineModal(santriId, santriNama) {
    const items = (window.bkKonselingList || []).filter(x =>
        (santriId && x.santriId === santriId) ||
        (santriNama && String(x.santriNama || '').toLowerCase() === String(santriNama).toLowerCase())
    );
    openModal(
        `Riwayat Konseling BK — ${santriNama || '-'}`,
        `
        <div class="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1 text-left">
            ${items.length === 0 ? `<p class="text-xs text-slate-400">Belum ada riwayat konseling.</p>` : items.map(x => `
                <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border space-y-1 text-xs">
                    <div class="flex items-center justify-between gap-2">
                        <span class="font-bold text-pink-300">${escapeHtml(x.kategori || '-')} (${escapeHtml(x.tingkat || 'Ringan')})</span>
                        <span class="text-[10px] text-slate-400">${x.tanggal ? formatTanggalHari(x.tanggal) : ''}</span>
                    </div>
                    <p class="text-slate-200 whitespace-pre-wrap">${escapeHtml(x.catatan || '-')}</p>
                    ${x.tindakLanjut ? `<p class="text-[11px] text-amber-300">Tindak lanjut: ${escapeHtml(x.tindakLanjut)}</p>` : ''}
                    <p class="text-[10px] text-slate-400">Konselor: ${escapeHtml(x.konselor || '-')}</p>
                </div>
            `).join('')}
        </div>
        `,
        `<button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-emerald-600 text-xs text-white font-bold cursor-pointer">Tutup</button>`
    );
}

async function hapusCatatanBk(id) {
    if (!(await window.appConfirm('Hapus catatan konseling BK ini?'))) return;
    try {
        await window.FB.deleteDoc(window.FB.doc(window.FB.db, 'bk_konseling', id));
        showToast('Catatan konseling dihapus.', 'info');
    } catch (err) {
        showToast('Gagal menghapus: ' + err.message, 'error');
    }
}
