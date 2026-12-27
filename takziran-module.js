// =========================================================================
// MODUL PELANGGARAN, KONSEKUENSI & TAKZIRAN KEBERSIHAN (SIAN & SIAP)
// - 43 Peraturan Baku (Ringan / Sedang / Berat) dari PERATURAN_ASRAMA_PUTRA_FIX
// - Download Template .xlsx & Import Peraturan Terbaru (settings/peraturan_pelanggaran)
// - Mini-Kalender Peta Jadwal Takziran, Verifikasi 2 Tahap (Murobbi -> Kebersihan)
// - Mekanisme Tukar Sementara (Sakit / Pulang) dengan hitungan hari akurat
// - 0 Koleksi Baru & 0 Listener Baru (menempel di koleksi pelanggaran & settings)
// =========================================================================

const DEFAULT_PERATURAN_PELANGGARAN = [
    // PELANGGARAN RINGAN (10)
    { id: 'r1', kategori: 'ringan', nama: 'Melalaikan tugas piket harian', konsekuensi: 'Bimbingan Murobbi & kebijakan asrama', takziran: '', durasiHari: 0 },
    { id: 'r2', kategori: 'ringan', nama: 'Terlambat kembali ke asrama tanpa izin setelah pulang', konsekuensi: 'Bimbingan Murobbi & kebijakan asrama', takziran: '', durasiHari: 0 },
    { id: 'r3', kategori: 'ringan', nama: 'Tidak merapikan tempat tidur', konsekuensi: 'Bimbingan Murobbi & merapikan langsung', takziran: '', durasiHari: 0 },
    { id: 'r4', kategori: 'ringan', nama: 'Ramai atau membuat gaduh pada waktu dan tempat tertentu', konsekuensi: 'Bimbingan Murobbi & teguran', takziran: '', durasiHari: 0 },
    { id: 'r5', kategori: 'ringan', nama: 'Melanggar jam istirahat', konsekuensi: 'Bimbingan Murobbi & kembali ke kamar', takziran: '', durasiHari: 0 },
    { id: 'r6', kategori: 'ringan', nama: 'Memakai pakaian bertulisan/gambar tidak sopan', konsekuensi: 'Ganti pakaian & bimbingan Murobbi', takziran: '', durasiHari: 0 },
    { id: 'r7', kategori: 'ringan', nama: 'Menaruh sesuatu tidak pada tempatnya', konsekuensi: 'Merapikan kembali & bimbingan Murobbi', takziran: '', durasiHari: 0 },
    { id: 'r8', kategori: 'ringan', nama: 'Tidak memakai peci ketika shalat', konsekuensi: 'Bimbingan Murobbi & memakai peci', takziran: '', durasiHari: 0 },
    { id: 'r9', kategori: 'ringan', nama: 'Memakai baju lengan pendek saat kegiatan', konsekuensi: 'Ganti baju lengan panjang & bimbingan Murobbi', takziran: '', durasiHari: 0 },
    { id: 'r10', kategori: 'ringan', nama: 'Tidak memakai peci standar pondok', konsekuensi: 'Bimbingan Murobbi & ganti peci standar', takziran: '', durasiHari: 0 },

    // PELANGGARAN SEDANG (19)
    { id: 's1', kategori: 'sedang', nama: 'Pelanggaran ringan yang dilakukan berulang-ulang', konsekuensi: 'Sanksi kebijakan asrama tertulis', takziran: 'Piket kebersihan sesuai rekomendasi', durasiHari: 1 },
    { id: 's2', kategori: 'sedang', nama: 'Membuang sampah sembarangan', konsekuensi: 'Teguran tertulis & pembinaan', takziran: 'Menggantikan piket sesuai rekomendasi kebersihan', durasiHari: 1 },
    { id: 's3', kategori: 'sedang', nama: 'Mewarnai rambut (semiran)', konsekuensi: 'Menghilangkan warna rambut (gundul/cat ulang hitam)', takziran: 'Hafalan, membaca, atau menulis surah pendek', durasiHari: 1 },
    { id: 's4', kategori: 'sedang', nama: 'Membuka aurat di luar kamar', konsekuensi: 'Teguran & pembinaan', takziran: 'Membaca Al-Qur\'an 1 Juz', durasiHari: 1 },
    { id: 's5', kategori: 'sedang', nama: 'Menggunakan fasilitas orang lain tanpa izin (Ghosob)', konsekuensi: 'Mengembalikan barang & minta maaf', takziran: 'Hafalan, membaca, atau menulis surah pendek', durasiHari: 1 },
    { id: 's6', kategori: 'sedang', nama: 'Tidak mengikuti shalat berjamaah', konsekuensi: 'Pembinaan kedisiplinan ibadah', takziran: 'Istighfar 200x', durasiHari: 1 },
    { id: 's7', kategori: 'sedang', nama: 'Tidak mengikuti kegiatan pesantren', konsekuensi: 'Pembinaan kedisiplinan kegiatan', takziran: 'Istighfar 200x', durasiHari: 1 },
    { id: 's8', kategori: 'sedang', nama: 'Merusak barang yang bukan miliknya', konsekuensi: 'Mengganti barang yang telah dirusak', takziran: 'Membuang sampah 3x', durasiHari: 3 },
    { id: 's9', kategori: 'sedang', nama: 'Bermain bola di dalam asrama / kamar', konsekuensi: 'Bola dipecah dan disobek', takziran: '', durasiHari: 0 },
    { id: 's10', kategori: 'sedang', nama: 'Masuk kamar lain tanpa izin', konsekuensi: 'Teguran & pembinaan', takziran: 'Nata sampah & mencuci tong sampah kamar yang dimasuki', durasiHari: 1 },
    { id: 's11', kategori: 'sedang', nama: 'Mengganggu/merusak tanaman lingkungan pesantren', konsekuensi: 'Mengganti tanaman yang dirusak', takziran: '', durasiHari: 0 },
    { id: 's12', kategori: 'sedang', nama: 'Membawa peralatan yang berbau perjudian', konsekuensi: 'Barang disita & tidak dikembalikan', takziran: 'Menulis Istighfar 200x', durasiHari: 1 },
    { id: 's13', kategori: 'sedang', nama: 'Membawa sesuatu yang berbau porno', konsekuensi: 'Barang disita & pembinaan', takziran: 'Menulis Istighfar 200x', durasiHari: 1 },
    { id: 's14', kategori: 'sedang', nama: 'Menggunakan HP kecil selain pada waktunya', konsekuensi: 'HP disita dan menebus', takziran: '', durasiHari: 0 },
    { id: 's15', kategori: 'sedang', nama: 'Merokok atau membawa rokok dan sejenisnya', konsekuensi: 'Ke-1: Pembinaan | Ke-2: Peringatan ortu | Ke-3: Gundul & skors', takziran: 'Membuang sampah 1 minggu / Kuras KM', durasiHari: 7 },
    { id: 's16', kategori: 'sedang', nama: 'Melakukan komunikasi dengan lawan jenis dengan cara apapun', konsekuensi: 'Pembinaan & peringatan keras', takziran: 'Piket kebersihan / pembinaan', durasiHari: 3 },
    { id: 's17', kategori: 'sedang', nama: 'Berbuat tidak sopan', konsekuensi: 'Pembinaan adab & minta maaf', takziran: 'Piket kebersihan / pembinaan', durasiHari: 1 },
    { id: 's18', kategori: 'sedang', nama: 'Mencoret-coret atau mengotori dinding dan fasilitas asrama', konsekuensi: 'Membersihkan / mengecat ulang fasilitas', takziran: 'Piket kebersihan asrama', durasiHari: 3 },
    { id: 's19', kategori: 'sedang', nama: 'Mengoperasikan laptop di luar jam / tanpa izin', konsekuensi: 'Ke-1: Disita & tebus | Ke-2: Peringatan ortu | Ke-3: Dipecah', takziran: 'Membuang sampah 1 minggu / Kuras KM (opsional)', durasiHari: 7 },

    // PELANGGARAN BERAT (14)
    { id: 'b1', kategori: 'berat', nama: 'Pelanggaran sedang yang dilakukan berulang-ulang', konsekuensi: 'Ajukan ke Kepala Asrama — Pemanggilan orang tua / Skorsing', takziran: '', durasiHari: 0 },
    { id: 'b2', kategori: 'berat', nama: 'Pelanggaran yang berhubungan dengan asusila', konsekuensi: 'Pemanggilan orang tua / Skorsing / Disowankan ndalem', takziran: '', durasiHari: 0 },
    { id: 'b3', kategori: 'berat', nama: 'Merusak nama baik pesantren', konsekuensi: 'Pemanggilan orang tua / Skorsing pengurus pusat', takziran: '', durasiHari: 0 },
    { id: 'b4', kategori: 'berat', nama: 'Tidur berdua dalam satu ranjang', konsekuensi: 'Ajukan ke Kepala Asrama — Pemanggilan orang tua / Skorsing', takziran: '', durasiHari: 0 },
    { id: 'b5', kategori: 'berat', nama: 'Mandi bersama dalam satu kamar mandi', konsekuensi: 'Ajukan ke Kepala Asrama — Pemanggilan orang tua / Skorsing', takziran: '', durasiHari: 0 },
    { id: 'b6', kategori: 'berat', nama: 'Bertindak kekerasan atau aniaya (fisik maupun perkataan)', konsekuensi: 'Pemanggilan orang tua / Skorsing / Pengurus pusat', takziran: '', durasiHari: 0 },
    { id: 'b7', kategori: 'berat', nama: 'Membawa atau mengedarkan obat-obatan / barang terlarang', konsekuensi: 'Skorsing / Disowankan ndalem / Dikeluarkan', takziran: '', durasiHari: 0 },
    { id: 'b8', kategori: 'berat', nama: 'Melakukan pertemuan dengan lawan jenis secara langsung (pacaran)', konsekuensi: 'Pemanggilan orang tua / Skorsing / Disowankan ndalem', takziran: '', durasiHari: 0 },
    { id: 'b9', kategori: 'berat', nama: 'Membawa senjata tajam maupun senjata api', konsekuensi: 'Disita & diajukan ke Kepala Asrama / Pengurus pusat', takziran: '', durasiHari: 0 },
    { id: 'b10', kategori: 'berat', nama: 'Merencanakan dan kerjasama dalam kejahatan', konsekuensi: 'Pemanggilan orang tua / Skorsing / Dikeluarkan', takziran: '', durasiHari: 0 },
    { id: 'b11', kategori: 'berat', nama: 'Berkelahi / bertengkar dengan alasan apapun', konsekuensi: 'Pemanggilan orang tua / Skorsing pengurus pusat', takziran: '', durasiHari: 0 },
    { id: 'b12', kategori: 'berat', nama: 'Keluar atau meninggalkan asrama tanpa izin (kabur)', konsekuensi: 'Pemanggilan orang tua / Skorsing pengurus pusat', takziran: '', durasiHari: 0 },
    { id: 'b13', kategori: 'berat', nama: 'Membawa HP Smartphone / fasilitas terlarang', konsekuensi: 'Disita & ajukan ke Kepala Asrama / Pemanggilan orang tua', takziran: '', durasiHari: 0 },
    { id: 'b14', kategori: 'berat', nama: 'Mengambil barang orang lain tanpa izin (mencuri)', konsekuensi: 'Ganti barang & pemanggilan orang tua / Skorsing', takziran: '', durasiHari: 0 }
];

window.cloudPeraturanPelanggaran = window.cloudPeraturanPelanggaran || null;
let takziranViewDate = '';

function getActivePeraturanList() {
    if (Array.isArray(window.cloudPeraturanPelanggaran) && window.cloudPeraturanPelanggaran.length > 0) {
        return window.cloudPeraturanPelanggaran;
    }
    return DEFAULT_PERATURAN_PELANGGARAN;
}

// Download Template Excel (.xlsx) Peraturan Terbaru
function downloadTemplatePeraturanExcel() {
    if (typeof XLSX === 'undefined') return showToast('Library Excel belum siap.', 'error');
    const rows = getActivePeraturanList().map((p, idx) => ({
        No: idx + 1,
        Kategori: p.kategori || 'sedang',
        'Nama Pelanggaran': p.nama || '',
        Konsekuensi: p.konsekuensi || '',
        'Takziran Kebersihan / Tambahan': p.takziran || '',
        'Durasi (Hari)': Number(p.durasiHari || 0)
    }));
    const panduan = [
        { Kolom: 'Kategori', Keterangan: 'Isi: ringan, sedang, atau berat' },
        { Kolom: 'Nama Pelanggaran', Keterangan: 'Wajib diisi. Nama jenis pelanggaran sesuai peraturan pondok.' },
        { Kolom: 'Konsekuensi', Keterangan: 'Sebab-akibat otomatis (mis. Gundul, Sita barang, Pemanggilan ortu).' },
        { Kolom: 'Takziran Kebersihan / Tambahan', Keterangan: 'Kosongkan jika tidak ada takziran tambahan.' },
        { Kolom: 'Durasi (Hari)', Keterangan: 'Angka jumlah hari takziran (mis. 7 untuk 1 minggu, 3 untuk 3x, 0 jika tanpa jadwal harian).' }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Peraturan Pelanggaran');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(panduan), 'Panduan');
    XLSX.writeFile(wb, `Template_Peraturan_Pelanggaran_${getTodayIso()}.xlsx`);
    showToast('Template Peraturan (.xlsx) berhasil diunduh.', 'success');
}

// Import Peraturan Terbaru (.xlsx / .json) -> settings/peraturan_pelanggaran
function triggerImportPeraturanFile() {
    let inp = document.getElementById('input-import-peraturan-file');
    if (!inp) {
        inp = document.createElement('input');
        inp.id = 'input-import-peraturan-file';
        inp.type = 'file';
        inp.accept = '.xlsx,.xls,.json';
        inp.className = 'hidden';
        inp.onchange = handleImportPeraturanFile;
        document.body.appendChild(inp);
    }
    inp.value = '';
    inp.click();
}

async function handleImportPeraturanFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
        let rawRows = [];
        if (file.name.toLowerCase().endsWith('.json')) {
            rawRows = JSON.parse(await file.text());
        } else {
            if (typeof XLSX === 'undefined') return showToast('Library Excel belum siap.', 'error');
            const buf = await file.arrayBuffer();
            const wb = XLSX.read(buf, { type: 'array' });
            rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        }
        const items = (Array.isArray(rawRows) ? rawRows : []).map((r, i) => {
            const katRaw = String(r.Kategori || r.kategori || 'sedang').trim().toLowerCase();
            const kategori = katRaw.includes('ringan') ? 'ringan' : (katRaw.includes('berat') ? 'berat' : 'sedang');
            const nama = String(r['Nama Pelanggaran'] || r.nama || '').trim();
            const konsekuensi = String(r.Konsekuensi || r.konsekuensi || '').trim();
            const takziran = String(r['Takziran Kebersihan / Tambahan'] || r.takziran || '').trim();
            const durasiHari = Math.max(0, parseInt(r['Durasi (Hari)'] ?? r.durasiHari ?? 0, 10) || 0);
            return { id: `p_${i + 1}`, kategori, nama, konsekuensi, takziran, durasiHari };
        }).filter(x => x.nama);

        if (!items.length) return showToast('Tidak ada baris peraturan valid di file tersebut.', 'error');
        if (!(await window.appConfirm(`Import ${items.length} daftar peraturan terbaru ke database?`))) return;

        const { db, doc, setDoc } = window.FB;
        await setDoc(doc(db, 'settings', 'peraturan_pelanggaran'), {
            items,
            updatedAt: new Date().toISOString(),
            updatedBy: currentUser?.email || 'Admin'
        }, { merge: true });
        window.cloudPeraturanPelanggaran = items;
        showToast(`Berhasil memperbarui ${items.length} daftar peraturan!`, 'success');
        renderCurrentPage();
    } catch (err) {
        showToast('Gagal import peraturan: ' + err.message, 'error');
    }
}

// Hitung kepadatan santri takziran per tanggal (untuk Mini-Kalender Peta Jadwal)
function getTakziranCountByDate(isoDate) {
    return (pelanggaranList || []).filter(p => {
        const tk = p.takziranJadwal;
        if (!tk || tk.status === 'tuntas' || !Array.isArray(tk.tanggalList)) return false;
        return tk.tanggalList.includes(isoDate);
    }).length;
}

function addDaysIso(isoStr, days) {
    const d = new Date(isoStr + 'T00:00:00');
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildMiniTakziranCalendarHtml(startIso, durasi) {
    const base = startIso || getTodayIso();
    const dCount = Math.max(0, parseInt(durasi || 0, 10) || 0);
    const selectedSet = new Set();
    for (let i = 0; i < dCount; i++) selectedSet.add(addDaysIso(base, i));
    const cells = [];
    for (let i = 0; i < 14; i++) {
        const iso = addDaysIso(getTodayIso(), i);
        const cnt = getTakziranCountByDate(iso);
        const isSel = selectedSet.has(iso);
        const dt = new Date(iso + 'T00:00:00');
        const dayNum = dt.getDate();
        const dayLbl = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][dt.getDay()];
        const cls = isSel
            ? 'bg-amber-500/25 border-amber-400 text-amber-100 ring-1 ring-amber-400/50'
            : (cnt >= 3 ? 'bg-rose-500/15 border-rose-500/40 text-rose-200' : 'bg-asrama-bg border-asrama-border text-slate-300');
        cells.push(`<button type="button" onclick="const el=document.getElementById('tkz-mulai'); if(el){el.value='${iso}'; updateTakziranPreviewCal();}" class="p-1.5 rounded-lg border text-center cursor-pointer transition ${cls}">
            <div class="text-[9px] opacity-75">${dayLbl}</div>
            <div class="text-xs font-extrabold">${dayNum}</div>
            <div class="text-[9px] ${cnt >= 3 ? 'text-rose-300 font-bold' : 'text-slate-400'}">${cnt} anak</div>
        </button>`);
    }
    return `<div class="grid grid-cols-7 gap-1">${cells.join('')}</div>`;
}

function updateTakziranPreviewCal() {
    const startEl = document.getElementById('tkz-mulai');
    const durEl = document.getElementById('tkz-durasi');
    const box = document.getElementById('tkz-mini-cal-box');
    if (box) box.innerHTML = buildMiniTakziranCalendarHtml(startEl?.value || getTodayIso(), durEl?.value || 0);
}

function onSelectPeraturanBaku(selId) {
    const item = getActivePeraturanList().find(p => p.id === selId);
    if (!item) return;
    const katEl = document.getElementById('tkz-kategori');
    const namaEl = document.getElementById('tkz-nama-pelanggaran');
    const konsEl = document.getElementById('tkz-konsekuensi');
    const takEl = document.getElementById('tkz-takziran');
    const durEl = document.getElementById('tkz-durasi');
    if (katEl) katEl.value = item.kategori || 'sedang';
    if (namaEl) namaEl.value = item.nama || '';
    if (konsEl) konsEl.value = item.konsekuensi || '';
    if (takEl) takEl.value = item.takziran || '';
    if (durEl) durEl.value = String(item.durasiHari || 0);
    updateTakziranPreviewCal();
}

function openInputPelanggaranTakziranModal() {
    const rules = getActivePeraturanList();
    const grouped = { ringan: [], sedang: [], berat: [] };
    rules.forEach(r => { (grouped[r.kategori] || grouped.sedang).push(r); });
    const mySantri = (isRecordAdmin(currentUser) || isRecordKetuaAsrama(currentUser) || isRecordKetuaDivisi(currentUser))
        ? santriList
        : santriList.filter(s => !currentUser?.sektor || isSameSektor(s.sektor, currentUser.sektor));
    const today = getTodayIso();

    const body = `
        <div class="space-y-3 text-xs">
            <div>
                <label class="block text-slate-300 font-semibold mb-1">Pilih Santri</label>
                <select id="tkz-santri" class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                    <option value="">-- Pilih Santri --</option>
                    ${mySantri.sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || ''))).map(s =>
                        `<option value="${s.id}">${escapeHtml(s.nama)} (${escapeHtml(s.kamar || '-')} • ${escapeHtml(formatShortSektor(s.sektor || ''))})</option>`
                    ).join('')}
                </select>
            </div>
            <div>
                <label class="block text-slate-300 font-semibold mb-1">Pilih Pelanggaran Baku (Otomatis Isi Konsekuensi &amp; Takziran)</label>
                <select onchange="onSelectPeraturanBaku(this.value)" class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                    <option value="">-- Pilih dari Daftar Peraturan --</option>
                    <optgroup label="PELANGGARAN RINGAN">${grouped.ringan.map(r => `<option value="${r.id}">${escapeHtml(r.nama)}</option>`).join('')}</optgroup>
                    <optgroup label="PELANGGARAN SEDANG">${grouped.sedang.map(r => `<option value="${r.id}">${escapeHtml(r.nama)}</option>`).join('')}</optgroup>
                    <optgroup label="PELANGGARAN BERAT">${grouped.berat.map(r => `<option value="${r.id}">${escapeHtml(r.nama)}</option>`).join('')}</optgroup>
                </select>
            </div>
            <div class="grid grid-cols-3 gap-2">
                <div>
                    <label class="block text-slate-300 font-semibold mb-1">Kategori</label>
                    <select id="tkz-kategori" class="w-full px-2.5 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                        <option value="ringan">Ringan</option>
                        <option value="sedang" selected>Sedang</option>
                        <option value="berat">Berat</option>
                    </select>
                </div>
                <div class="col-span-2">
                    <label class="block text-slate-300 font-semibold mb-1">Nama Pelanggaran</label>
                    <input id="tkz-nama-pelanggaran" type="text" placeholder="Ketik atau pilih dari daftar di atas..." class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white" />
                </div>
            </div>
            <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border space-y-2">
                <label class="block text-amber-300 font-bold">1. Konsekuensi (Otomatis / Langsung)</label>
                <input id="tkz-konsekuensi" type="text" placeholder="Mis. Gundul, Sita barang, Pemanggilan orang tua..." class="w-full px-3 py-2 rounded-xl bg-asrama-card border border-asrama-border text-white" />
                <label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                    <input id="tkz-konsekuensi-done" type="checkbox" class="rounded accent-emerald-400">
                    <span>Konsekuensi sudah dijalankan</span>
                </label>
            </div>
            <div class="p-3 rounded-xl bg-asrama-bg border border-teal-500/30 space-y-2">
                <label class="block text-teal-300 font-bold">2. Takziran Tambahan &amp; Peta Jadwal (14 Hari)</label>
                <input id="tkz-takziran" type="text" placeholder="Mis. Membuang sampah 1 minggu / Ngepel lobi..." class="w-full px-3 py-2 rounded-xl bg-asrama-card border border-asrama-border text-white" />
                <div class="grid grid-cols-2 gap-2">
                    <div>
                        <label class="block text-[10px] text-slate-400 mb-1">Tanggal Mulai Takziran</label>
                        <input id="tkz-mulai" type="date" value="${today}" onchange="updateTakziranPreviewCal()" class="w-full px-2.5 py-1.5 rounded-lg bg-asrama-card border border-asrama-border text-white" />
                    </div>
                    <div>
                        <label class="block text-[10px] text-slate-400 mb-1">Durasi (Hari, 0 = tanpa jadwal)</label>
                        <input id="tkz-durasi" type="number" min="0" max="30" value="0" oninput="updateTakziranPreviewCal()" class="w-full px-2.5 py-1.5 rounded-lg bg-asrama-card border border-asrama-border text-white" />
                    </div>
                </div>
                <div id="tkz-mini-cal-box">${buildMiniTakziranCalendarHtml(today, 0)}</div>
            </div>
        </div>`;

    const footer = `
        <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs font-bold text-slate-300 cursor-pointer">Batal</button>
        <button type="button" onclick="simpanPelanggaranTakziranBaru()" class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer">Simpan &amp; Jadwalkan</button>`;
    openModal('Input Pelanggaran, Konsekuensi & Takziran', body, footer);
}

async function simpanPelanggaranTakziranBaru() {
    const sid = document.getElementById('tkz-santri')?.value || '';
    const kategori = document.getElementById('tkz-kategori')?.value || 'sedang';
    const namaPelanggaran = (document.getElementById('tkz-nama-pelanggaran')?.value || '').trim();
    const konsekuensi = (document.getElementById('tkz-konsekuensi')?.value || '').trim();
    const konsekuensiDone = Boolean(document.getElementById('tkz-konsekuensi-done')?.checked);
    const takziranText = (document.getElementById('tkz-takziran')?.value || '').trim();
    const mulai = document.getElementById('tkz-mulai')?.value || getTodayIso();
    const durasi = Math.max(0, parseInt(document.getElementById('tkz-durasi')?.value || '0', 10) || 0);

    if (!sid) return showToast('Pilih santri terlebih dahulu.', 'error');
    if (!namaPelanggaran) return showToast('Pilih atau ketik nama pelanggaran.', 'error');

    const s = santriList.find(x => x.id === sid);
    if (!s) return showToast('Data santri tidak ditemukan.', 'error');

    const tanggalList = [];
    for (let i = 0; i < durasi; i++) tanggalList.push(addDaysIso(mulai, i));

    const payload = {
        santriId: s.id,
        santriNama: s.nama,
        kamar: s.kamar || '-',
        sektor: toCanonicalSektor(s.sektor || ''),
        kelas: s.kelas || '-',
        kategori: kategori.toUpperCase(),
        jenisPelanggaran: namaPelanggaran,
        keterangan: namaPelanggaran,
        konsekuensi,
        konsekuensiSelesai: konsekuensiDone,
        takziran: takziranText,
        tanggal: getTodayIso(),
        dicatatOleh: currentUser?.nama || currentUser?.email || 'Keamanan',
        createdAt: new Date().toISOString()
    };

    if (durasi > 0 && takziranText) {
        payload.takziranJadwal = {
            tugas: takziranText,
            targetHari: durasi,
            selesaiHari: 0,
            tanggalList,
            logHarian: {}, // { 'YYYY-MM-DD': { status: 'dilaporkan_murobbi' | 'selesai' | 'ulangi' | 'berhalangan', oleh, at } }
            status: 'aktif'
        };
    }

    try {
        const { db, collection, addDoc } = window.FB;
        await addDoc(collection(db, 'pelanggaran'), payload);
        closeModal();
        showToast(`Pelanggaran ${s.nama} (${kategori.toUpperCase()}) berhasil dicatat!`, 'success');
        renderCurrentPage();
    } catch (err) {
        showToast('Gagal menyimpan pelanggaran: ' + err.message, 'error');
    }
}

// Tahap 1 (Murobbi): Lapor Selesai Harian
async function murobbiLaporTakziranSelesai(pelId, isoDate) {
    const p = (pelanggaranList || []).find(x => x.id === pelId);
    if (!p || !p.takziranJadwal) return;
    const tk = p.takziranJadwal;
    const log = { ...(tk.logHarian || {}) };
    log[isoDate] = { status: 'dilaporkan_murobbi', oleh: currentUser?.nama || 'Murobbi', at: new Date().toISOString() };
    try {
        const { db, doc, updateDoc } = window.FB;
        await updateDoc(doc(db, 'pelanggaran', pelId), { 'takziranJadwal.logHarian': log });
        showToast(`Takziran ${p.santriNama} dilaporkan selesai ke Divisi Kebersihan.`, 'success');
    } catch (err) {
        showToast('Gagal melapor: ' + err.message, 'error');
    }
}

// Tahap 2 (Divisi Kebersihan): Verifikasi Selesai / Ulangi
async function kebersihanVerifikasiTakziran(pelId, isoDate, keputusan) {
    const p = (pelanggaranList || []).find(x => x.id === pelId);
    if (!p || !p.takziranJadwal) return;
    const tk = p.takziranJadwal;
    const log = { ...(tk.logHarian || {}) };
    log[isoDate] = { status: keputusan, oleh: currentUser?.nama || 'Kebersihan', at: new Date().toISOString() };
    const selesaiHari = Object.values(log).filter(v => v && v.status === 'selesai').length;
    const isTuntas = selesaiHari >= Number(tk.targetHari || 1);
    try {
        const { db, doc, updateDoc } = window.FB;
        await updateDoc(doc(db, 'pelanggaran', pelId), {
            'takziranJadwal.logHarian': log,
            'takziranJadwal.selesaiHari': selesaiHari,
            'takziranJadwal.status': isTuntas ? 'tuntas' : 'aktif'
        });
        showToast(
            keputusan === 'selesai'
                ? `Terverifikasi selesai (${selesaiHari}/${tk.targetHari} hari)${isTuntas ? ' — TUNTAS!' : ''}`
                : `Ditandai perlu diulangi untuk ${p.santriNama}.`,
            keputusan === 'selesai' ? 'success' : 'info'
        );
    } catch (err) {
        showToast('Gagal memverifikasi: ' + err.message, 'error');
    }
}

// Mekanisme Tukar Sementara (Bila Santri Sakit / Pulang)
function openTukarTakziranModal(pelId, isoDate) {
    const src = (pelanggaranList || []).find(x => x.id === pelId);
    if (!src || !src.takziranJadwal) return;
    const candidates = (pelanggaranList || []).filter(p =>
        p.id !== pelId && p.takziranJadwal && p.takziranJadwal.status === 'aktif' &&
        !((p.takziranJadwal.tanggalList || []).includes(isoDate))
    );
    const body = `
        <div class="space-y-3 text-xs">
            <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border">
                <p class="text-slate-400">Santri Berhalangan (${formatTanggalIndo(isoDate)}):</p>
                <p class="font-bold text-white mt-0.5">${escapeHtml(src.santriNama)} (${escapeHtml(src.kamar || '-')}) — ${escapeHtml(src.takziranJadwal.tugas)}</p>
                <p class="text-[11px] text-amber-300 mt-1">Jadwal santri ini akan mundur +1 hari di akhir masa takziran (total tetap ${src.takziranJadwal.targetHari} hari).</p>
            </div>
            <div>
                <label class="block text-slate-300 font-semibold mb-1">Pilih Santri Pengganti Sementara (Opsional)</label>
                <select id="tukar-tkz-pengganti" class="w-full px-3 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-white">
                    <option value="">-- Hanya geser jadwal (+1 hari tanpa pengganti) --</option>
                    ${candidates.map(c => `<option value="${c.id}">${escapeHtml(c.santriNama)} (${escapeHtml(c.kamar || '-')}) • ${c.takziranJadwal.selesaiHari || 0}/${c.takziranJadwal.targetHari} hari</option>`).join('')}
                </select>
            </div>
        </div>`;
    const footer = `
        <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs font-bold text-slate-300 cursor-pointer">Batal</button>
        <button type="button" onclick="eksekusiTukarTakziran('${pelId}', '${isoDate}')" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer">Simpan Perubahan Jadwal</button>`;
    openModal('Tukar Sementara / Berhalangan Takziran', body, footer);
}

async function eksekusiTukarTakziran(pelId, isoDate) {
    const src = (pelanggaranList || []).find(x => x.id === pelId);
    if (!src || !src.takziranJadwal) return;
    const penggantiId = document.getElementById('tukar-tkz-pengganti')?.value || '';
    const { db, doc, updateDoc } = window.FB;
    try {
        // 1. Geser santri berhalangan: hapus isoDate (tandai berhalangan) & tambah 1 hari setelah tanggal terakhir
        const srcList = [...(src.takziranJadwal.tanggalList || [])].filter(d => d !== isoDate);
        const lastDate = srcList.length ? srcList[srcList.length - 1] : isoDate;
        srcList.push(addDaysIso(lastDate, 1));
        const srcLog = { ...(src.takziranJadwal.logHarian || {}), [isoDate]: { status: 'berhalangan', oleh: currentUser?.nama || 'Petugas', at: new Date().toISOString() } };
        const tasks = [
            updateDoc(doc(db, 'pelanggaran', src.id), {
                'takziranJadwal.tanggalList': srcList,
                'takziranJadwal.logHarian': srcLog
            })
        ];
        // 2. Jika ada pengganti: masukkan isoDate ke jadwal pengganti & kurangi 1 hari terakhirnya (total tetap sama!)
        if (penggantiId) {
            const sub = (pelanggaranList || []).find(x => x.id === penggantiId);
            if (sub && sub.takziranJadwal) {
                const subList = [...(sub.takziranJadwal.tanggalList || [])];
                if (subList.length > 0) subList.pop();
                subList.unshift(isoDate);
                subList.sort();
                tasks.push(updateDoc(doc(db, 'pelanggaran', sub.id), {
                    'takziranJadwal.tanggalList': subList
                }));
            }
        }
        await Promise.all(tasks);
        closeModal();
        showToast('Jadwal takziran berhasil disesuaikan (hitungan total hari tetap sama).', 'success');
    } catch (err) {
        showToast('Gagal menukar jadwal: ' + err.message, 'error');
    }
}

// Panel Verifikasi Takziran untuk Divisi Kebersihan (ditampilkan di Jadwal & Piket Roan)
function renderKebersihanTakziranPanel() {
    if (!takziranViewDate) takziranViewDate = getTodayIso();
    const today = getTodayIso();
    const stripDates = Array.from({ length: 7 }, (_, i) => addDaysIso(today, i - 1));
    const activeItems = (pelanggaranList || []).filter(p => {
        const tk = p.takziranJadwal;
        if (!tk || tk.status === 'tuntas' || !Array.isArray(tk.tanggalList)) return false;
        return tk.tanggalList.includes(takziranViewDate);
    });

    return `
        <div class="bg-asrama-card border border-amber-500/35 rounded-2xl p-4 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 class="text-sm font-extrabold text-amber-300 flex items-center gap-2">
                        <i class="ph-bold ph-broom text-base"></i> Verifikasi Takziran Kebersihan Harian (${activeItems.length})
                    </h3>
                    <p class="text-[11px] text-slate-400">Alur 2 tahap: Murobbi mengawasi &amp; melapor → Divisi Kebersihan memverifikasi.</p>
                </div>
                <div class="flex flex-wrap gap-1">
                    ${stripDates.map(iso => {
                        const dt = new Date(iso + 'T00:00:00');
                        const lbl = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][dt.getDay()];
                        const isSel = iso === takziranViewDate;
                        return `<button type="button" onclick="takziranViewDate='${iso}'; renderCurrentPage();" class="px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${isSel ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-asrama-bg text-slate-300 border-asrama-border'}">${lbl} ${dt.getDate()}</button>`;
                    }).join('')}
                </div>
            </div>
            ${activeItems.length === 0 ? `<p class="text-xs text-slate-400 py-2">Tidak ada santri yang dijadwalkan takziran kebersihan pada ${formatTanggalIndo(takziranViewDate)}.</p>` : `
                <div class="space-y-2">
                    ${activeItems.map(p => {
                        const tk = p.takziranJadwal;
                        const dayLog = (tk.logHarian || {})[takziranViewDate];
                        const st = dayLog?.status || 'menunggu';
                        const badge = st === 'selesai'
                            ? `<span class="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">Terverifikasi Selesai</span>`
                            : (st === 'dilaporkan_murobbi'
                                ? `<span class="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">Dilaporkan Murobbi</span>`
                                : (st === 'ulangi'
                                    ? `<span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">Perlu Diulangi</span>`
                                    : `<span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">Menunggu Murobbi</span>`));
                        return `<div class="bg-asrama-bg border border-asrama-border rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div class="min-w-0">
                                <div class="flex flex-wrap items-center gap-1.5">
                                    <span class="font-bold text-white">${escapeHtml(p.santriNama)}</span>
                                    <span class="text-[10px] text-slate-400">(${escapeHtml(p.kamar || '-')} • ${escapeHtml(formatShortSektor(p.sektor || ''))})</span>
                                    ${badge}
                                </div>
                                <p class="text-[11px] text-teal-300 mt-0.5">${escapeHtml(tk.tugas)} • Progress: <strong>${tk.selesaiHari || 0}/${tk.targetHari} hari</strong></p>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                                ${st !== 'selesai' ? `<button type="button" onclick="kebersihanVerifikasiTakziran('${p.id}', '${takziranViewDate}', 'selesai')" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-extrabold cursor-pointer">Verifikasi Selesai</button>` : ''}
                                ${st !== 'selesai' ? `<button type="button" onclick="kebersihanVerifikasiTakziran('${p.id}', '${takziranViewDate}', 'ulangi')" class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-bold cursor-pointer">Ulangi</button>` : ''}
                                <button type="button" onclick="openTukarTakziranModal('${p.id}', '${takziranViewDate}')" class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-[11px] font-bold cursor-pointer">Tukar</button>
                            </div>
                        </div>`;
                    }).join('')}
                </div>
            `}
        </div>`;
}

// Panel Pengawasan Takziran untuk Murobbi Kamar (Tahap 1)
function renderMurobbiTakziranPanel() {
    const today = getTodayIso();
    const myItems = (pelanggaranList || []).filter(p => {
        const tk = p.takziranJadwal;
        if (!tk || tk.status === 'tuntas' || !Array.isArray(tk.tanggalList)) return false;
        if (!tk.tanggalList.includes(today)) return false;
        return currentUser?.kamar && p.kamar === currentUser.kamar && isSameSektor(p.sektor, currentUser.sektor);
    });
    if (!myItems.length) return '';
    return `
        <div class="bg-amber-500/10 border border-amber-500/35 rounded-2xl p-4 space-y-2.5">
            <h3 class="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                <i class="ph-bold ph-broom text-base"></i> Pengawasan Takziran Kamar Hari Ini (${myItems.length})
            </h3>
            <div class="space-y-2">
                ${myItems.map(p => {
                    const tk = p.takziranJadwal;
                    const st = (tk.logHarian || {})[today]?.status || 'menunggu';
                    return `<div class="bg-asrama-card border border-asrama-border rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                            <p class="font-bold text-white">${escapeHtml(p.santriNama)} — <span class="text-teal-300">${escapeHtml(tk.tugas)}</span></p>
                            <p class="text-[11px] text-slate-400">Progress: ${tk.selesaiHari || 0}/${tk.targetHari} hari</p>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            ${st === 'selesai'
                                ? `<span class="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">Terverifikasi Selesai</span>`
                                : (st === 'dilaporkan_murobbi'
                                    ? `<span class="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 text-[10px] font-bold">Menunggu Verifikasi Kebersihan</span>`
                                    : `<button type="button" onclick="murobbiLaporTakziranSelesai('${p.id}', '${today}')" class="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-extrabold cursor-pointer">Lapor Selesai</button>`)}
                            <button type="button" onclick="openTukarTakziranModal('${p.id}', '${today}')" class="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[10px] font-bold cursor-pointer">Berhalangan</button>
                        </div>
                    </div>`;
                }).join('')}
            </div>
        </div>`;
}
