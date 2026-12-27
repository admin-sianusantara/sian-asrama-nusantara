// =========================================================================
// MODUL DIVISI SARPRAS (SARANA & PRASARANA) — SIAN & SIAP
// Dipisah ke file JS mandiri agar index.html tetap rapi & mudah dirawat.
// =========================================================================
window.sarprasList = window.sarprasList || [];
window.sarprasStatusFilter = window.sarprasStatusFilter || 'ALL';
window.sarprasSearchQuery = window.sarprasSearchQuery || '';
window.sarprasCrossMode = Boolean(window.sarprasCrossMode);
window.sarprasCrossList = window.sarprasCrossList || [];

function getCrossAsramaTarget() {
    const isSiap = typeof APP_ASAL_ASRAMA !== 'undefined' && APP_ASAL_ASRAMA === 'Asrama Putra';
    return {
        code: isSiap ? 'SIAN' : 'SIAP',
        label: isSiap ? 'Asrama Nusantara (SIAN)' : 'Asrama Putra (SIAP)'
    };
}

async function toggleSarprasCrossMode() {
    window.sarprasCrossMode = !window.sarprasCrossMode;
    if (window.sarprasCrossMode) {
        try {
            showToast(`Memuat laporan ${getCrossAsramaTarget().label}...`, 'info');
            const idToken = await window.FB.auth.currentUser?.getIdToken?.();
            const resp = await fetch('/api/cross-asrama', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken || ''}` },
                body: JSON.stringify({
                    action: 'list_sarpras',
                    targetAsrama: getCrossAsramaTarget().code,
                    apiKey: window.FB.app?.options?.apiKey
                })
            });
            const d = await resp.json();
            if (!resp.ok) throw new Error(d.error || 'Gagal memuat laporan asrama seberang.');
            window.sarprasCrossList = d.list || [];
        } catch (err) {
            window.sarprasCrossMode = false;
            showToast(err.message, 'error');
        }
    }
    renderCurrentPage();
}

function isSarprasHandler() {
    if (!currentUser) return false;
    return isRecordAdmin(currentUser)
        || isRecordKetuaAsrama(currentUser)
        || isRecordKetuaLantai(currentUser)
        || hasDivisiAccess('sarpras');
}

function renderDivSarpras() {
    const canManage = isSarprasHandler();
    const isAdminOrKa = isRecordAdmin(currentUser) || isRecordKetuaAsrama(currentUser);
    const q = (window.sarprasSearchQuery || '').toLowerCase();
    const stFilter = window.sarprasStatusFilter || 'ALL';
    const crossTarget = getCrossAsramaTarget();
    const isCross = canManage && window.sarprasCrossMode;

    const coveredSektors = Array.isArray(currentUser?.sektorBinaanDivisi) && currentUser.sektorBinaanDivisi.length > 0
        ? currentUser.sektorBinaanDivisi
        : (currentUser?.sektor ? [currentUser.sektor] : []);

    const myEmail = String(currentUser?.email || '').toLowerCase().trim();
    const myKamar = String(currentUser?.kamar || '').trim().toLowerCase();
    const mySektor = currentUser?.sektor || '';

    const sourceList = isCross ? (window.sarprasCrossList || []) : (window.sarprasList || []);
    const scoped = sourceList.filter(item => {
        if (!canManage) {
            const sameRoom = myKamar && myKamar !== 'tanpa kamar binaan' && myKamar !== 'semua kamar'
                && isSameSektor(item.sektor, mySektor)
                && String(item.kamar || '').trim().toLowerCase() === myKamar;
            const ownReport = myEmail && String(item.pelaporEmail || '').toLowerCase().trim() === myEmail;
            if (!sameRoom && !ownReport) return false;
        } else if (!isCross && !isAdminOrKa && coveredSektors.length > 0) {
            if (!coveredSektors.some(sec => isSameSektor(item.sektor, sec))) return false;
        }
        if (stFilter !== 'ALL' && (item.status || 'dilaporkan') !== stFilter) return false;
        if (q) {
            const hay = `${item.judul || ''} ${item.kategori || ''} ${item.kamar || ''} ${item.sektor || ''} ${item.pelapor || ''} ${item.deskripsi || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const cntDilaporkan = scoped.filter(x => (x.status || 'dilaporkan') === 'dilaporkan').length;
    const cntDikerjakan = scoped.filter(x => x.status === 'dikerjakan').length;
    const cntSelesai = scoped.filter(x => x.status === 'selesai').length;

    const sektorRecapMap = {};
    if (canManage) {
        scoped.forEach(item => {
            const sec = item.sektor || 'Lainnya';
            if (!sektorRecapMap[sec]) sektorRecapMap[sec] = { dilaporkan: 0, dikerjakan: 0, selesai: 0 };
            const st = item.status || 'dilaporkan';
            if (st === 'selesai') sektorRecapMap[sec].selesai++;
            else if (st === 'dikerjakan') sektorRecapMap[sec].dikerjakan++;
            else sektorRecapMap[sec].dilaporkan++;
        });
    }
    const sektorRecapHtml = canManage && Object.keys(sektorRecapMap).length > 0 ? `
        <div class="bg-asrama-card border border-asrama-border rounded-2xl p-3.5 space-y-2">
            <p class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Rekap Kerusakan per Sektor</p>
            <div class="flex flex-wrap gap-2">
                ${Object.entries(sektorRecapMap).map(([sec, c]) => `
                    <div class="px-3 py-1.5 rounded-xl bg-asrama-bg border border-asrama-border text-[11px] flex items-center gap-2">
                        <span class="font-bold text-white">${escapeHtml(formatShortSektor(sec))}</span>
                        <span class="text-rose-300 font-semibold">${c.dilaporkan} baru</span>
                        <span class="text-amber-300 font-semibold">${c.dikerjakan} proses</span>
                        <span class="text-emerald-300 font-semibold">${c.selesai} selesai</span>
                    </div>
                `).join('')}
            </div>
        </div>
    ` : '';

    const statusBadge = (st) => {
        if (st === 'selesai') return `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">Selesai</span>`;
        if (st === 'dikerjakan') return `<span class="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold">Dikerjakan</span>`;
        return `<span class="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold">Dilaporkan</span>`;
    };

    const urgBadge = (u) => {
        if (u === 'Darurat') return `<span class="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-extrabold">DARURAT</span>`;
        if (u === 'Penting') return `<span class="px-2 py-0.5 rounded bg-amber-500/25 text-amber-300 border border-amber-500/40 text-[10px] font-bold">Penting</span>`;
        return `<span class="px-2 py-0.5 rounded bg-slate-700/60 text-slate-300 text-[10px] font-semibold">Normal</span>`;
    };

    return `
        <div class="space-y-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 class="text-xl font-extrabold text-white flex items-center gap-2">
                        <i class="ph-bold ph-wrench text-orange-400"></i> Divisi Sarpras — Laporan &amp; Perbaikan
                    </h2>
                    <p class="text-xs text-slate-300 mt-0.5">
                        Pelaporan kerusakan sarana &amp; prasarana kamar/sektor serta pemantauan progres perbaikan.
                    </p>
                </div>
                <button onclick="openTambahSarprasModal()" class="px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto">
                    <i class="ph-bold ph-plus-circle text-base"></i> Lapor Kerusakan
                </button>
            </div>

            <div class="grid grid-cols-3 gap-2.5">
                <div class="bg-asrama-card border border-rose-500/30 rounded-2xl p-3 text-center">
                    <p class="text-[11px] text-rose-300 font-semibold">Dilaporkan</p>
                    <p class="text-xl font-extrabold text-white mt-0.5">${cntDilaporkan}</p>
                </div>
                <div class="bg-asrama-card border border-amber-500/30 rounded-2xl p-3 text-center">
                    <p class="text-[11px] text-amber-300 font-semibold">Dikerjakan</p>
                    <p class="text-xl font-extrabold text-white mt-0.5">${cntDikerjakan}</p>
                </div>
                <div class="bg-asrama-card border border-emerald-500/30 rounded-2xl p-3 text-center">
                    <p class="text-[11px] text-emerald-300 font-semibold">Selesai</p>
                    <p class="text-xl font-extrabold text-white mt-0.5">${cntSelesai}</p>
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-asrama-card border border-asrama-border rounded-2xl p-3.5">
                <input type="text" value="${escapeHtml(window.sarprasSearchQuery || '')}" oninput="window.sarprasSearchQuery = this.value; renderCurrentPage();" placeholder="Cari judul kerusakan, kamar, pelapor..." class="border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                <select onchange="window.sarprasStatusFilter = this.value; renderCurrentPage();" class="border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                    <option value="ALL" ${stFilter === 'ALL' ? 'selected' : ''}>Semua Status</option>
                    <option value="dilaporkan" ${stFilter === 'dilaporkan' ? 'selected' : ''}>Dilaporkan (Menunggu)</option>
                    <option value="dikerjakan" ${stFilter === 'dikerjakan' ? 'selected' : ''}>Sedang Dikerjakan</option>
                    <option value="selesai" ${stFilter === 'selesai' ? 'selected' : ''}>Selesai Diperbaiki</option>
                </select>
            </div>

            ${sektorRecapHtml}

            <div class="space-y-3">
                ${scoped.length === 0 ? `
                    <div class="p-8 bg-asrama-card border border-asrama-border rounded-2xl text-center text-xs text-slate-400">
                        <i class="ph ph-wrench text-3xl text-slate-500 mb-2 block"></i>
                        ${canManage ? 'Belum ada laporan kerusakan sarpras pada filter ini.' : 'Belum ada laporan kerusakan dari kamar Anda.'}
                    </div>
                ` : scoped.map(item => `
                    <div class="bg-asrama-card border border-asrama-border rounded-2xl p-4 space-y-2.5">
                        <div class="flex flex-wrap items-start justify-between gap-2">
                            <div class="min-w-0">
                                <div class="flex flex-wrap items-center gap-2">
                                    <h3 class="text-sm font-extrabold text-white">${escapeHtml(item.judul || '-')}</h3>
                                    ${statusBadge(item.status || 'dilaporkan')}
                                    ${urgBadge(item.urgensi || 'Normal')}
                                </div>
                                <p class="text-[11px] text-slate-400 mt-1">
                                    ${escapeHtml(item.kategori || 'Sarpras')} • <strong class="text-slate-200">${escapeHtml(item.kamar || '-')}</strong> (${formatShortSektor(item.sektor)}) • Dilaporkan oleh ${escapeHtml(item.pelapor || '-')} • ${item.createdAt ? formatTanggalHari(String(item.createdAt).slice(0, 10)) : ''}
                                </p>
                            </div>
                        </div>
                        ${item.deskripsi ? `<p class="text-xs text-slate-200 bg-asrama-bg border border-asrama-border rounded-xl p-2.5">${escapeHtml(item.deskripsi)}</p>` : ''}
                        ${item.catatanPerbaikan ? `<p class="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-2.5"><strong>Catatan Perbaikan:</strong> ${escapeHtml(item.catatanPerbaikan)} ${item.diprosesOleh ? `(${escapeHtml(item.diprosesOleh)})` : ''}</p>` : ''}
                        <div class="flex flex-wrap items-center gap-2 pt-1">
                            ${item.status !== 'selesai' ? `<button onclick="followUpSarprasWa('${item.id}')" class="px-3 py-1.5 rounded-xl bg-green-600/20 hover:bg-green-600/30 border border-green-500/40 text-green-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"><i class="ph-bold ph-whatsapp-logo text-sm"></i> Follow Up WA</button>` : ''}
                            ${canManage ? `
                                ${item.status !== 'dikerjakan' && item.status !== 'selesai' ? `<button onclick="updateStatusSarpras('${item.id}', 'dikerjakan')" class="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold cursor-pointer">Tandai Dikerjakan</button>` : ''}
                                ${item.status !== 'selesai' ? `<button onclick="updateStatusSarpras('${item.id}', 'selesai')" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer">Tandai Selesai</button>` : ''}
                                <button onclick="hapusLaporanSarpras('${item.id}')" class="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer ml-auto">Hapus</button>
                            ` : ''}
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function openTambahSarprasModal() {
    const defSec = (currentUser?.sektor && SEKTOR_ASRAMA.includes(toCanonicalSektor(currentUser.sektor)))
        ? toCanonicalSektor(currentUser.sektor)
        : SEKTOR_ASRAMA[0];
    const kamarOpts = (kamarBySektor[defSec] || []).map(k => `<option value="${k.nama}" ${k.nama === currentUser?.kamar ? 'selected' : ''}>${k.nama}</option>`).join('');

    openModal(
        'Lapor Kerusakan Sarana & Prasarana',
        `
        <div class="space-y-3 text-left">
            <div>
                <label class="block text-xs font-semibold text-slate-200 mb-1">Judul Kerusakan *</label>
                <input id="sarpras-judul" type="text" placeholder="Contoh: Lampu kamar mati / Keran bocor" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Kategori</label>
                    <select id="sarpras-kategori" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                        <option value="Listrik / Lampu">Listrik / Lampu</option>
                        <option value="Air / Keran / KM">Air / Keran / KM</option>
                        <option value="Pintu / Jendela">Pintu / Jendela</option>
                        <option value="Kasur / Lemari">Kasur / Lemari</option>
                        <option value="Fasilitas Umum">Fasilitas Umum</option>
                        <option value="Lainnya">Lainnya</option>
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Tingkat Urgensi</label>
                    <select id="sarpras-urgensi" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                        <option value="Normal">Normal</option>
                        <option value="Penting">Penting</option>
                        <option value="Darurat">Darurat</option>
                    </select>
                </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Sektor</label>
                    <select id="sarpras-sektor" onchange="updateKamarDropdown('sarpras-sektor', 'sarpras-kamar')" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                        ${SEKTOR_ASRAMA.map(s => `<option value="${s}" ${s === defSec ? 'selected' : ''}>${s}</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Kamar / Lokasi</label>
                    <select id="sarpras-kamar" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white">
                        ${kamarOpts}
                        <option value="Area Umum Sektor">Area Umum Sektor</option>
                    </select>
                </div>
            </div>
            <div>
                <label class="block text-xs font-semibold text-slate-200 mb-1">Detail Kerusakan (Opsional)</label>
                <textarea id="sarpras-deskripsi" rows="2" placeholder="Jelaskan lokasi/kondisi kerusakan..." class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs bg-asrama-bg text-white"></textarea>
            </div>
        </div>
        `,
        `
        <button onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Batal</button>
        <button onclick="submitLaporanSarpras()" class="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-extrabold cursor-pointer">Kirim Laporan</button>
        `
    );
}

async function submitLaporanSarpras() {
    const judul = (document.getElementById('sarpras-judul')?.value || '').trim();
    const kategori = document.getElementById('sarpras-kategori')?.value || 'Lainnya';
    const urgensi = document.getElementById('sarpras-urgensi')?.value || 'Normal';
    const sektor = toCanonicalSektor(document.getElementById('sarpras-sektor')?.value || currentUser?.sektor || '');
    const kamar = document.getElementById('sarpras-kamar')?.value || currentUser?.kamar || '-';
    const deskripsi = (document.getElementById('sarpras-deskripsi')?.value || '').trim();
    if (!judul) {
        showToast('Judul kerusakan wajib diisi!', 'error');
        return;
    }
    try {
        const ref = await window.FB.addDoc(window.FB.collection(window.FB.db, 'sarpras_laporan'), {
            judul,
            kategori,
            urgensi,
            sektor,
            kamar,
            deskripsi,
            status: 'dilaporkan',
            pelapor: currentUser?.nama || 'Pengurus',
            pelaporEmail: currentUser?.email || '',
            createdAt: new Date().toISOString()
        });
        closeModal();
        showToast('Laporan kerusakan Sarpras berhasil dikirim!', 'success');
        sendServerPush({
            eventType: 'sarpras_laporan',
            sektor,
            kamar,
            title: `SIAN · Laporan Sarpras (${urgensi})`,
            body: `${judul} — ${kamar} (${formatShortSektor(sektor)}). Dilaporkan oleh ${currentUser?.nama || 'Pengurus'}.`,
            targetUrl: '/?nav=div_sarpras',
            dedupId: `sarpras_${ref.id}`
        });
    } catch (err) {
        showToast('Gagal mengirim laporan: ' + err.message, 'error');
    }
}

async function updateStatusSarpras(id, newStatus) {
    const catatan = newStatus === 'selesai'
        ? ((await window.appPrompt('Catatan perbaikan (opsional, misal: Lampu sudah diganti):', '')) || '')
        : '';
    try {
        const payload = {
            status: newStatus,
            diprosesOleh: currentUser?.nama || 'Div. Sarpras',
            updatedAt: new Date().toISOString()
        };
        if (catatan.trim()) payload.catatanPerbaikan = catatan.trim();
        if (window.sarprasCrossMode) {
            const idToken = await window.FB.auth.currentUser?.getIdToken?.();
            const resp = await fetch('/api/cross-asrama', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken || ''}` },
                body: JSON.stringify({
                    action: 'update_sarpras',
                    targetAsrama: getCrossAsramaTarget().code,
                    apiKey: window.FB.app?.options?.apiKey,
                    payload: { docId: id, updates: payload }
                })
            });
            const d = await resp.json();
            if (!resp.ok) throw new Error(d.error || 'Gagal memperbarui status asrama seberang.');
            const idx = (window.sarprasCrossList || []).findIndex(x => x.id === id);
            if (idx >= 0) window.sarprasCrossList[idx] = { ...window.sarprasCrossList[idx], ...payload };
            renderCurrentPage();
        } else {
            await window.FB.updateDoc(window.FB.doc(window.FB.db, 'sarpras_laporan', id), payload);
            const item = (window.sarprasList || []).find(x => x.id === id);
            if (item && typeof sendServerPush === 'function') {
                const stTxt = newStatus === 'selesai' ? 'Selesai Diperbaiki' : 'Sedang Dikerjakan';
                sendServerPush({
                    eventType: 'sarpras_status',
                    sektor: item.sektor || '',
                    kamar: item.kamar || '',
                    title: `Status Sarpras: ${stTxt}`,
                    body: `${item.judul || 'Laporan Sarpras'} (${item.kamar || '-'}) kini berstatus ${stTxt}.${catatan.trim() ? ` Catatan: ${catatan.trim()}` : ''}`,
                    page: 'div_sarpras'
                });
            }
        }
        showToast(`Status laporan diubah menjadi ${newStatus}.`, 'success');
    } catch (err) {
        showToast('Gagal mengubah status: ' + err.message, 'error');
    }
}

async function hapusLaporanSarpras(id) {
    if (!(await window.appConfirm('Hapus laporan kerusakan sarpras ini?'))) return;
    try {
        await window.FB.deleteDoc(window.FB.doc(window.FB.db, 'sarpras_laporan', id));
        showToast('Laporan sarpras dihapus.', 'info');
    } catch (err) {
        showToast('Gagal menghapus: ' + err.message, 'error');
    }
}

function followUpSarprasWa(id) {
    const item = (window.sarprasList || []).find(x => x.id === id);
    if (!item) {
        showToast('Data laporan tidak ditemukan.', 'error');
        return;
    }
    const asramaLabel = (typeof APP_ASAL_ASRAMA !== 'undefined' && APP_ASAL_ASRAMA) ? APP_ASAL_ASRAMA : 'Asrama';
    const statusMap = { dilaporkan: 'Dilaporkan (Menunggu)', dikerjakan: 'Sedang Dikerjakan', selesai: 'Selesai' };
    const statusTxt = statusMap[item.status || 'dilaporkan'] || (item.status || 'Dilaporkan');
    const tglTxt = item.createdAt ? formatTanggalHari(String(item.createdAt).slice(0, 10)) : '-';

    const lines = [
        `*FOLLOW UP LAPORAN SARPRAS (${asramaLabel})*`,
        ``,
        `• *Judul:* ${item.judul || '-'}`,
        `• *Kategori:* ${item.kategori || '-'}`,
        `• *Prioritas:* ${item.urgensi || 'Normal'}`,
        `• *Lokasi:* ${formatShortSektor(item.sektor || '-')} — ${item.kamar || '-'}`,
        `• *Pelapor:* ${item.pelapor || '-'} (${tglTxt})`,
        `• *Status Saat Ini:* ${statusTxt}`,
        item.deskripsi ? `• *Detail Kerusakan:* ${item.deskripsi}` : null,
        ``,
        `Mohon bantuannya untuk tindak lanjut perbaikan. Terima kasih.`
    ].filter(v => v !== null).join('\n');

    window.open(`https://wa.me/?text=${encodeURIComponent(lines)}`, '_blank');
}

