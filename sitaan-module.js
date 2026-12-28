// =========================================================================
// MODUL PENDATAAN LAPTOP, BARANG SITAAN & TEBUSAN (sitaan-module.js)
// Mobile-first, hemat kuota Spark (settings/sitaan_catalog via getDoc 1x),
// isolasi sektor ketat, dan 100% kompatibel dengan data lama.
// =========================================================================
(function () {
    const DEFAULT_CATALOG = {
        tebus: ['Laptop', 'Modem', 'HP Kecil'],
        permanen: ['Kipas', 'Pemanas', 'POD/Vape/Rokok', 'Korek', 'Kamera', 'MP4'],
        merksByJenis: {
            'Modem': ['Telkomsel', 'Bolt', 'Huawei', 'Smartfren'],
            'HP Kecil': ['Samsung', 'Nokia', 'Mito', 'Evercoss'],
            'Laptop': ['Asus', 'Lenovo', 'Acer', 'HP', 'Dell']
        },
        warnas: ['Hitam', 'Putih', 'Biru', 'Silver', 'Merah', 'Abu-abu', 'Hijau']
    };

    const stState = {
        tab: 'sitaan', // 'sitaan' | 'laptop'
        search: '',
        statusFilter: 'ALL', // 'ALL' | 'disita' | 'tanpa_pemilik' | 'boleh_tebus' | 'tidak_kembali' | 'ditebus'
        sektorFilter: null,
        catalogLoaded: false,
        catalog: JSON.parse(JSON.stringify(DEFAULT_CATALOG)),
        // Form state for Catat Barang Sitaan
        form: {
            editingId: null,
            editingKode: '',
            status: 'Disita',
            pemilikDiketahui: true,
            santriQuery: '',
            santriId: '',
            lokasiTemuan: '',
            bolehDitebus: true,
            jenisBarang: 'Modem',
            merk: '',
            warna: 'Hitam',
            ciriKhusus: '',
            nominalMode: '50000', // '50000' | '25000' | '0' | 'lain'
            nominalCustom: ''
        },
        // Form state for Catat Laptop
        laptopForm: {
            editingId: null,
            santriQuery: '',
            santriId: '',
            merk: ''
        },
        pickers: {
            sitaan: { santriId: '', query: '' },
            klaim: { santriId: '', query: '' },
            taut: { santriId: '', query: '' },
            laptop: { santriId: '', query: '' }
        }
    };

    function esc(v) {
        return typeof escapeHtml === 'function'
            ? escapeHtml(String(v ?? ''))
            : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function fmtRp(n) {
        return typeof formatRupiah === 'function'
            ? formatRupiah(Number(n || 0))
            : 'Rp ' + Number(n || 0).toLocaleString('id-ID');
    }

    function fmtTgl(t) {
        if (!t) return '-';
        return typeof formatTanggalHari === 'function' ? formatTanggalHari(t) : String(t).slice(0, 10);
    }

    function fmtSektor(s) {
        if (!s) return '-';
        return typeof formatShortSektor === 'function' ? formatShortSektor(s) : s;
    }

    function canonSec(s) {
        if (!s) return '';
        return typeof toCanonicalSektor === 'function' ? toCanonicalSektor(s) : String(s).trim();
    }

    function sameSec(a, b) {
        if (!a || !b) return false;
        return typeof isSameSektor === 'function' ? isSameSektor(a, b) : canonSec(a).toLowerCase() === canonSec(b).toLowerCase();
    }

    function getAccessInfo() {
        const u = typeof currentUser !== 'undefined' ? currentUser : null;
        if (!u) return { blocked: true };
        if ((typeof isRecordKetuaAsrama === 'function' && isRecordKetuaAsrama(u)) || (typeof isRecordAdmin === 'function' && isRecordAdmin(u))) {
            return { blocked: true };
        }
        const isKetuaSektor = typeof isRecordKetuaLantai === 'function' && isRecordKetuaLantai(u);
        const canEdit = isKetuaSektor || (typeof hasDivisiAccess === 'function' && hasDivisiAccess('keamanan'));
        const isKoorUtama = !isKetuaSektor && canEdit && String(u.ketuaUtamaDivisi || '').toLowerCase() === 'keamanan';
        const mySektor = u.sektor && u.sektor !== 'Semua Sektor' ? canonSec(u.sektor) : '';
        return {
            blocked: false,
            canEdit,
            isKoorUtama,
            isReadOnly: !canEdit,
            mySektor
        };
    }

    async function ensureCatalogLoaded() {
        if (stState.catalogLoaded || !window.FB?.db || !window.FB?.getDoc) return;
        stState.catalogLoaded = true;
        try {
            const snap = await window.FB.getDoc(window.FB.doc(window.FB.db, 'settings', 'sitaan_catalog'));
            if (snap.exists()) {
                const d = snap.data() || {};
                stState.catalog = {
                    tebus: Array.isArray(d.tebus) && d.tebus.length ? d.tebus : [...DEFAULT_CATALOG.tebus],
                    permanen: Array.isArray(d.permanen) && d.permanen.length ? d.permanen : [...DEFAULT_CATALOG.permanen],
                    merksByJenis: (d.merksByJenis && typeof d.merksByJenis === 'object')
                        ? { ...DEFAULT_CATALOG.merksByJenis, ...d.merksByJenis }
                        : JSON.parse(JSON.stringify(DEFAULT_CATALOG.merksByJenis)),
                    warnas: Array.isArray(d.warnas) && d.warnas.length ? d.warnas : [...DEFAULT_CATALOG.warnas]
                };
                if (typeof renderCurrentPage === 'function') renderCurrentPage();
            }
        } catch (e) {
            console.warn('Gagal memuat settings/sitaan_catalog, memakai katalog default:', e?.message || e);
        }
    }

    async function saveCatalogToCloud() {
        if (!window.FB?.db || !window.FB?.setDoc) return;
        try {
            await window.FB.setDoc(
                window.FB.doc(window.FB.db, 'settings', 'sitaan_catalog'),
                { ...stState.catalog, updatedAt: new Date().toISOString() },
                { merge: true }
            );
        } catch (e) {
            console.warn('Gagal menyimpan settings/sitaan_catalog:', e?.message || e);
        }
    }

    function getNextKodeLabel() {
        const list = typeof sitaanList !== 'undefined' && Array.isArray(sitaanList) ? sitaanList : [];
        let maxNum = 0;
        list.forEach(item => {
            const m = String(item.kodeLabel || '').match(/(\d+)/);
            if (m) {
                const n = parseInt(m[1], 10);
                if (!Number.isNaN(n) && n > maxNum) maxNum = n;
            }
        });
        return '#' + String(maxNum + 1).padStart(3, '0');
    }

    function getAllSantriSafe() {
        if (Array.isArray(window.santriList) && window.santriList.length) return window.santriList;
        if (typeof santriList !== 'undefined' && Array.isArray(santriList)) return santriList;
        return [];
    }

    function getScopedSantri(sektorTarget) {
        const all = getAllSantriSafe();
        if (!sektorTarget || sektorTarget === 'ALL') return all;
        return all.filter(s => sameSec(s.sektor, sektorTarget));
    }

    function getPickerPool() {
        const acc = getAccessInfo();
        return getScopedSantri(acc.isKoorUtama ? 'ALL' : acc.mySektor);
    }

    function setPickerState(pickerKey, santriId = '', query = '') {
        stState.pickers[pickerKey] = { santriId: santriId || '', query: query || '' };
        if (pickerKey === 'sitaan') stState.form.santriId = santriId || '';
        if (pickerKey === 'laptop') stState.laptopForm.santriId = santriId || '';
    }

    function renderSantriPickerInner(pickerKey) {
        const pk = stState.pickers[pickerKey] || { santriId: '', query: '' };
        const selected = pk.santriId ? getAllSantriSafe().find(s => s.id === pk.santriId) : null;
        if (selected) {
            return `
                <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-center justify-between gap-2">
                    <div class="min-w-0">
                        <p class="text-xs font-bold text-white truncate">${esc(selected.nama || '-')}</p>
                        <p class="text-[11px] text-emerald-300 truncate">${esc(selected.kamar || '-')} • ${esc(fmtSektor(selected.sektor))}</p>
                    </div>
                    <button type="button" onclick="window.sitaanMod.clearSantriPicker('${pickerKey}')" class="px-2.5 py-1 rounded-lg bg-asrama-card hover:bg-asrama-cardHover border border-asrama-border text-[11px] font-bold text-slate-300 shrink-0 cursor-pointer">
                        Ganti ×
                    </button>
                </div>
            `;
        }
        return `
            <div class="space-y-1.5">
                <input id="st-picker-inp-${pickerKey}" type="text" value="${esc(pk.query || '')}"
                    oninput="window.sitaanMod.onSantriPickerInput('${pickerKey}', this.value)"
                    onfocus="window.sitaanMod.onSantriPickerInput('${pickerKey}', this.value)"
                    placeholder="Ketik nama santri atau kamar..."
                    autocomplete="off"
                    class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                <div id="st-picker-list-${pickerKey}" class="max-h-44 overflow-y-auto rounded-xl border border-asrama-border bg-asrama-card divide-y divide-asrama-border hidden"></div>
            </div>
        `;
    }

    function renderSantriPickerHtml(pickerKey) {
        return `<div id="st-picker-wrap-${pickerKey}" class="w-full min-w-0">${renderSantriPickerInner(pickerKey)}</div>`;
    }

    function onSantriPickerInput(pickerKey, query) {
        if (!stState.pickers[pickerKey]) stState.pickers[pickerKey] = { santriId: '', query: '' };
        stState.pickers[pickerKey].query = query;
        const listEl = document.getElementById(`st-picker-list-${pickerKey}`);
        if (!listEl) return;
        const pool = getPickerPool();
        const q = String(query || '').trim().toLowerCase();
        const matched = q
            ? pool.filter(s =>
                String(s.nama || '').toLowerCase().includes(q) ||
                String(s.kamar || '').toLowerCase().includes(q) ||
                String(s.sektor || '').toLowerCase().includes(q)
            ).slice(0, 10)
            : pool.slice(0, 8);

        listEl.classList.remove('hidden');
        if (matched.length === 0) {
            listEl.innerHTML = `<div class="p-3 text-center text-[11px] text-slate-400">Santri tidak ditemukan di sektor ini.</div>`;
            return;
        }
        listEl.innerHTML = matched.map(s => `
            <button type="button" onclick="window.sitaanMod.selectSantriPicker('${pickerKey}', '${esc(s.id).replace(/'/g, "\'")}')" class="w-full text-left px-3 py-2 hover:bg-emerald-500/15 flex items-center justify-between gap-2 cursor-pointer transition-colors">
                <span class="text-xs font-bold text-white truncate">${esc(s.nama || '-')}</span>
                <span class="px-2 py-0.5 rounded bg-asrama-bg border border-asrama-border text-[10px] text-sky-300 shrink-0 whitespace-nowrap">${esc(s.kamar || '-')} • ${esc(fmtSektor(s.sektor))}</span>
            </button>
        `).join('');
    }

    function selectSantriPicker(pickerKey, santriId) {
        setPickerState(pickerKey, santriId, '');
        const wrap = document.getElementById(`st-picker-wrap-${pickerKey}`);
        if (wrap) wrap.innerHTML = renderSantriPickerInner(pickerKey);
    }

    function clearSantriPicker(pickerKey) {
        setPickerState(pickerKey, '', '');
        const wrap = document.getElementById(`st-picker-wrap-${pickerKey}`);
        if (wrap) {
            wrap.innerHTML = renderSantriPickerInner(pickerKey);
            const inp = document.getElementById(`st-picker-inp-${pickerKey}`);
            if (inp) {
                inp.focus();
                onSantriPickerInput(pickerKey, '');
            }
        }
    }

    function getItemSektor(item) {
        if (item.sektor) return canonSec(item.sektor);
        if (item.kamar && typeof getSektorByKamar === 'function') return canonSec(getSektorByKamar(item.kamar));
        return '';
    }

    function renderSitaanModule() {
        const acc = getAccessInfo();
        if (acc.blocked) {
            return `
                <div class="p-8 text-center bg-asrama-card border border-asrama-border rounded-2xl text-slate-400 space-y-2">
                    <i class="ph ph-lock-key text-4xl text-amber-400 block"></i>
                    <p class="text-sm font-bold text-white">Akses Khusus Divisi Keamanan & Ketua Sektor</p>
                    <p class="text-xs">Laporan barang sitaan dan tebusan keamanan hanya ditampilkan untuk Divisi Keamanan dan Ketua Sektor terkait.</p>
                </div>
            `;
        }

        ensureCatalogLoaded();

        if (stState.sektorFilter === null) {
            stState.sektorFilter = acc.mySektor || 'ALL';
        }
        const activeSektor = acc.isKoorUtama ? stState.sektorFilter : (acc.mySektor || 'ALL');

        const rawSitaan = (typeof sitaanList !== 'undefined' && Array.isArray(sitaanList)) ? sitaanList : [];
        const rawLaptop = (typeof laptopList !== 'undefined' && Array.isArray(laptopList)) ? laptopList : [];

        const matchSektor = (item) => {
            if (!activeSektor || activeSektor === 'ALL') return true;
            const iSec = getItemSektor(item);
            return !iSec || sameSec(iSec, activeSektor);
        };

        const scopedSitaan = rawSitaan.filter(matchSektor);
        const scopedLaptop = rawLaptop.filter(matchSektor);

        // 4 KPIs
        const kpiDisita = scopedSitaan.filter(x => x.status !== 'Ditebus').length;
        const kpiTanpaPemilik = scopedSitaan.filter(x => x.status !== 'Ditebus' && x.pemilikDiketahui === false).length;
        const kpiDitebus = scopedSitaan.filter(x => x.status === 'Ditebus').length;
        const kpiTotalTebusan = scopedSitaan
            .filter(x => x.status === 'Ditebus')
            .reduce((sum, x) => sum + Number(x.nominalTebusan || 0), 0);

        const q = String(stState.search || '').trim().toLowerCase();
        const filteredSitaan = scopedSitaan.filter(x => {
            const isDitebus = x.status === 'Ditebus';
            const isTanpaPemilik = x.pemilikDiketahui === false;
            const isBolehTebus = x.bolehDitebus !== false;
            if (stState.statusFilter === 'disita' && isDitebus) return false;
            if (stState.statusFilter === 'tanpa_pemilik' && !(isTanpaPemilik && !isDitebus)) return false;
            if (stState.statusFilter === 'boleh_tebus' && !isBolehTebus) return false;
            if (stState.statusFilter === 'tidak_kembali' && isBolehTebus) return false;
            if (stState.statusFilter === 'ditebus' && !isDitebus) return false;
            if (q) {
                const hay = [
                    x.kodeLabel, x.santriNama, x.kamar, x.lokasiTemuan,
                    x.jenisBarang, x.merk, x.warna, x.ciriKhusus, x.barang
                ].map(v => String(v || '').toLowerCase()).join(' ');
                if (!hay.includes(q)) return false;
            }
            return true;
        }).sort((a, b) => String(b.createdAt || b.tanggal || '').localeCompare(String(a.createdAt || a.tanggal || '')));

        const filteredLaptop = scopedLaptop.filter(l => {
            if (!q) return true;
            const hay = [l.santriNama, l.kamar, l.merk, l.status].map(v => String(v || '').toLowerCase()).join(' ');
            return hay.includes(q);
        });

        const sektorOpts = (typeof SEKTOR_ASRAMA !== 'undefined' && Array.isArray(SEKTOR_ASRAMA)) ? SEKTOR_ASRAMA : [];

        return `
            <div class="space-y-5">
                <!-- Header -->
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <div class="flex flex-wrap items-center gap-2">
                            <h2 class="text-xl font-extrabold text-white">Pendataan Laptop, Barang Sitaan & Tebusan</h2>
                            ${acc.isReadOnly ? `<span class="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[11px] font-bold">Mode Pantau • Read-Only${acc.mySektor ? ` (${esc(fmtSektor(acc.mySektor))})` : ''}</span>` : ''}
                        </div>
                        <p class="text-xs text-slate-400 mt-0.5">Kelola inventaris laptop santri, barang sitaan berlabel, temuan tanpa pemilik, dan uang tebusan.</p>
                    </div>
                    ${acc.canEdit ? `
                        <div class="flex flex-wrap gap-2">
                            <button type="button" onclick="window.sitaanMod.openLaptopModal()" class="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                                <i class="ph-bold ph-laptop"></i> + Catat Laptop
                            </button>
                            <button type="button" onclick="window.sitaanMod.openSitaanModal()" class="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                                <i class="ph-bold ph-package"></i> + Catat Barang Sitaan
                            </button>
                        </div>
                    ` : ''}
                </div>

                <!-- 4 KPI Mini -->
                <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <button type="button" onclick="window.sitaanMod.setQuickFilter('disita')" class="text-left p-3.5 rounded-2xl bg-asrama-card hover:bg-asrama-cardHover border ${stState.statusFilter === 'disita' ? 'border-purple-400 ring-1 ring-purple-400' : 'border-asrama-border'} cursor-pointer transition-all">
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Masih Disita</p>
                        <p class="text-xl font-black text-purple-300 mt-0.5">${kpiDisita}</p>
                    </button>
                    <button type="button" onclick="window.sitaanMod.setQuickFilter('tanpa_pemilik')" class="text-left p-3.5 rounded-2xl bg-amber-500/10 hover:bg-amber-500/15 border ${stState.statusFilter === 'tanpa_pemilik' ? 'border-amber-400 ring-1 ring-amber-400' : 'border-amber-500/35'} cursor-pointer transition-all">
                        <p class="text-[10px] font-bold uppercase tracking-wider text-amber-300">Tanpa Pemilik</p>
                        <p class="text-xl font-black text-amber-300 mt-0.5">${kpiTanpaPemilik}</p>
                    </button>
                    <button type="button" onclick="window.sitaanMod.setQuickFilter('ditebus')" class="text-left p-3.5 rounded-2xl bg-asrama-card hover:bg-asrama-cardHover border ${stState.statusFilter === 'ditebus' ? 'border-emerald-400 ring-1 ring-emerald-400' : 'border-asrama-border'} cursor-pointer transition-all">
                        <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Sudah Ditebus</p>
                        <p class="text-xl font-black text-emerald-300 mt-0.5">${kpiDitebus}</p>
                    </button>
                    <div class="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
                        <p class="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Total Uang Tebusan</p>
                        <p class="text-lg font-black text-emerald-300 mt-0.5 truncate">${fmtRp(kpiTotalTebusan)}</p>
                    </div>
                </div>

                <!-- 2 Tab Navigasi -->
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="inline-flex p-1 rounded-xl bg-asrama-card border border-asrama-border">
                        <button type="button" onclick="window.sitaanMod.setTab('sitaan')" class="px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-all ${stState.tab === 'sitaan' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'}">
                            Barang Sitaan & Tebusan (${scopedSitaan.length})
                        </button>
                        <button type="button" onclick="window.sitaanMod.setTab('laptop')" class="px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-all ${stState.tab === 'laptop' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'}">
                            Inventaris Laptop Santri (${scopedLaptop.length})
                        </button>
                    </div>
                </div>

                <!-- Filter Bar -->
                <div class="grid grid-cols-1 sm:grid-cols-2 ${acc.isKoorUtama ? 'lg:grid-cols-3' : ''} gap-2.5 p-3 rounded-2xl bg-asrama-card border border-asrama-border">
                    <input type="text" value="${esc(stState.search)}" oninput="window.sitaanMod.setSearch(this.value)" placeholder="Cari kode #001, nama santri, kamar, lokasi, merk, warna..." class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                    ${stState.tab === 'sitaan' ? `
                        <select onchange="window.sitaanMod.setStatusFilter(this.value)" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                            <option value="ALL" ${stState.statusFilter === 'ALL' ? 'selected' : ''}>Semua Status</option>
                            <option value="disita" ${stState.statusFilter === 'disita' ? 'selected' : ''}>Masih Disita</option>
                            <option value="tanpa_pemilik" ${stState.statusFilter === 'tanpa_pemilik' ? 'selected' : ''}>Tanpa Pemilik (Temuan)</option>
                            <option value="boleh_tebus" ${stState.statusFilter === 'boleh_tebus' ? 'selected' : ''}>Boleh Ditebus</option>
                            <option value="tidak_kembali" ${stState.statusFilter === 'tidak_kembali' ? 'selected' : ''}>Tidak Kembali</option>
                            <option value="ditebus" ${stState.statusFilter === 'ditebus' ? 'selected' : ''}>Sudah Ditebus</option>
                        </select>
                    ` : ''}
                    ${acc.isKoorUtama ? `
                        <select onchange="window.sitaanMod.setSektorFilter(this.value)" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                            <option value="ALL" ${activeSektor === 'ALL' ? 'selected' : ''}>Semua Sektor</option>
                            ${sektorOpts.map(s => `<option value="${esc(s)}" ${sameSec(activeSektor, s) ? 'selected' : ''}>${esc(fmtSektor(s))}</option>`).join('')}
                        </select>
                    ` : ''}
                </div>

                <!-- Content -->
                ${stState.tab === 'sitaan' ? renderSitaanListHtml(filteredSitaan, acc.canEdit) : renderLaptopListHtml(filteredLaptop, acc.canEdit)}
            </div>
        `;
    }

    function renderSitaanListHtml(items, canEdit) {
        if (items.length === 0) {
            return `<div class="p-8 text-center bg-asrama-card border border-asrama-border rounded-2xl text-xs text-slate-400">Tidak ada data barang sitaan yang cocok dengan filter saat ini.</div>`;
        }
        return `
            <div class="space-y-3">
                ${items.map(st => {
                    const isDitebus = st.status === 'Ditebus';
                    const isTanpaPemilik = st.pemilikDiketahui === false;
                    const isBolehTebus = st.bolehDitebus !== false;
                    const labelBarang = st.barang || [st.jenisBarang, st.merk, st.warna].filter(Boolean).join(' • ') || 'Barang Sitaan';
                    const ownerLine = isTanpaPemilik
                        ? `<span class="text-amber-300 font-bold">Pemilik Belum Diketahui</span> <span class="text-slate-400">• Lokasi: ${esc(st.lokasiTemuan || '-')}</span>`
                        : `<span class="text-white font-bold">${esc(st.santriNama || '-')}</span> <span class="text-slate-400">(${esc(st.kamar || '-')}${st.sektor ? ' • ' + esc(fmtSektor(st.sektor)) : ''})</span>`;

                    let actionHtml = '';
                    if (isDitebus) {
                        actionHtml = `<span class="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold whitespace-nowrap">Sudah Ditebus</span>`;
                    } else if (!canEdit) {
                        actionHtml = `<span class="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-bold whitespace-nowrap">${isBolehTebus ? 'Masih Disita' : 'Tidak Kembali'}</span>`;
                    } else if (isBolehTebus && !isTanpaPemilik) {
                        actionHtml = `<button type="button" onclick="window.sitaanMod.openTebusModal('${st.id}')" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap">Tebus / Kembalikan</button>`;
                    } else if (isBolehTebus && isTanpaPemilik) {
                        actionHtml = `<button type="button" onclick="window.sitaanMod.openKlaimTebusModal('${st.id}')" class="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer whitespace-nowrap">Klaim & Tebus</button>`;
                    } else if (!isBolehTebus && isTanpaPemilik) {
                        actionHtml = `<button type="button" onclick="window.sitaanMod.openTautkanPemilikModal('${st.id}')" class="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap">Tautkan Pemilik</button>`;
                    } else {
                        actionHtml = `<span class="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[11px] font-bold whitespace-nowrap">Disita Permanen</span>`;
                    }

                    return `
                        <div class="p-4 rounded-2xl bg-asrama-card border ${isTanpaPemilik && !isDitebus ? 'border-amber-500/45' : 'border-asrama-border'} flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div class="space-y-1 min-w-0">
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${st.kodeLabel ? `<span class="px-2 py-0.5 rounded-md bg-purple-500/20 border border-purple-500/40 text-purple-200 text-[11px] font-black">${esc(st.kodeLabel)}</span>` : ''}
                                    <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${isBolehTebus ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30' : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'}">${isBolehTebus ? 'Boleh Ditebus' : 'Tidak Kembali'}</span>
                                    ${isTanpaPemilik && !isDitebus ? `<span class="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px] font-bold">Temuan</span>` : ''}
                                </div>
                                <p class="text-xs">${ownerLine}</p>
                                <p class="text-xs font-bold text-purple-200">${esc(labelBarang)}${st.ciriKhusus ? ` <span class="font-normal text-slate-400">(${esc(st.ciriKhusus)})</span>` : ''}</p>
                                <p class="text-[11px] text-slate-400">
                                    ${isBolehTebus ? `Tebusan: <strong class="text-white">${fmtRp(st.nominalTebusan)}</strong> • ` : ''}
                                    Tanggal: ${fmtTgl(st.tanggal)}
                                    ${isDitebus && st.petugasPenyerah ? ` • Diserahkan oleh: <strong class="text-emerald-300">${esc(st.petugasPenyerah)}</strong>` : ''}
                                </p>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0 self-start sm:self-center">
                                ${actionHtml}
                                <button type="button" onclick="window.sitaanMod.shareSitaanWa('${st.id}')" class="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 cursor-pointer" title="Bagikan Info ke WhatsApp">
                                    <i class="ph-bold ph-whatsapp-logo text-xs"></i>
                                </button>
                                ${canEdit ? `
                                    <button type="button" onclick="window.sitaanMod.openEditSitaanModal('${st.id}')" class="p-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 cursor-pointer" title="Edit Data Sitaan">
                                        <i class="ph-bold ph-pencil-simple text-xs"></i>
                                    </button>
                                    <button type="button" onclick="window.sitaanMod.hapusSitaan('${st.id}')" class="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 cursor-pointer" title="Hapus Data Sitaan">
                                        <i class="ph-bold ph-trash text-xs"></i>
                                    </button>
                                ` : ''}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    function renderLaptopListHtml(items, canEdit) {
        if (items.length === 0) {
            return `<div class="p-8 text-center bg-asrama-card border border-asrama-border rounded-2xl text-xs text-slate-400">Belum ada data laptop santri yang cocok.</div>`;
        }
        return `
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                ${items.map(l => {
                    const isDititipkan = String(l.status || '').includes('Dititipkan');
                    return `
                        <div class="p-3.5 rounded-2xl bg-asrama-card border border-asrama-border flex items-center justify-between gap-3">
                            <div class="min-w-0 space-y-0.5">
                                <p class="text-xs font-bold text-white truncate">${esc(l.santriNama || '-')} <span class="text-slate-400 font-normal">(${esc(l.kamar || '-')})</span></p>
                                <p class="text-[11px] font-semibold text-sky-300 truncate">${esc(l.merk || '-')}</p>
                                <p class="text-[11px] ${isDititipkan ? 'text-emerald-300' : 'text-amber-300'}">${esc(l.status || 'Dititipkan di Lemari Keamanan')}</p>
                                ${l.petugasTerakhir ? `<p class="text-[10px] text-slate-500">Update: ${esc(l.petugasTerakhir)}</p>` : ''}
                            </div>
                            ${canEdit ? `
                                <div class="flex items-center gap-1.5 shrink-0">
                                    <button type="button" onclick="window.sitaanMod.toggleLaptopStatus('${l.id}')" class="px-2.5 py-1.5 rounded-xl bg-asrama-bg hover:bg-asrama-cardHover border border-asrama-border text-[11px] text-emerald-300 font-bold cursor-pointer whitespace-nowrap">
                                        Ubah Status
                                    </button>
                                    <button type="button" onclick="window.sitaanMod.openEditLaptopModal('${l.id}')" class="p-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 cursor-pointer" title="Edit Laptop">
                                        <i class="ph-bold ph-pencil-simple text-xs"></i>
                                    </button>
                                    <button type="button" onclick="window.sitaanMod.hapusLaptop('${l.id}')" class="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 cursor-pointer" title="Hapus Laptop">
                                        <i class="ph-bold ph-trash text-xs"></i>
                                    </button>
                                </div>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    // =========================================================================
    // MODAL: CATAT BARANG SITAAN BARU (Mobile-First, Zero Overflow)
    // =========================================================================
    function openSitaanModal() {
        const acc = getAccessInfo();
        if (!acc.canEdit) return;
        const firstJenis = stState.catalog.tebus[0] || 'Modem';
        stState.form = {
            editingId: null,
            editingKode: '',
            status: 'Disita',
            pemilikDiketahui: true,
            santriQuery: '',
            santriId: '',
            lokasiTemuan: '',
            bolehDitebus: true,
            jenisBarang: firstJenis,
            merk: '',
            warna: stState.catalog.warnas[0] || 'Hitam',
            ciriKhusus: '',
            nominalMode: '50000',
            nominalCustom: ''
        };
        setPickerState('sitaan', '', '');
        renderSitaanModalBody();
    }

    function openEditSitaanModal(id) {
        const acc = getAccessInfo();
        if (!acc.canEdit) return;
        const st = (typeof sitaanList !== 'undefined' ? sitaanList : []).find(x => x.id === id);
        if (!st) return;
        const nom = Number(st.nominalTebusan || 0);
        const nomStr = String(nom);
        const isPreset = nomStr === '50000' || nomStr === '25000' || nomStr === '0';
        const boleh = st.bolehDitebus !== false;
        const fallbackJenis = boleh ? (stState.catalog.tebus[0] || 'Modem') : (stState.catalog.permanen[0] || 'Kipas');
        stState.form = {
            editingId: st.id,
            editingKode: st.kodeLabel || '',
            status: st.status === 'Ditebus' ? 'Ditebus' : 'Disita',
            pemilikDiketahui: st.pemilikDiketahui !== false,
            santriQuery: '',
            santriId: st.santriId || '',
            lokasiTemuan: st.lokasiTemuan || '',
            bolehDitebus: boleh,
            jenisBarang: st.jenisBarang || fallbackJenis,
            merk: st.merk || '',
            warna: st.warna || stState.catalog.warnas[0] || 'Hitam',
            ciriKhusus: st.ciriKhusus || '',
            nominalMode: isPreset ? nomStr : 'lain',
            nominalCustom: isPreset ? '' : nomStr
        };
        setPickerState('sitaan', st.santriId || '', '');
        renderSitaanModalBody();
    }

    async function hapusSitaan(id) {
        const ok = await window.appConfirm('Hapus data barang sitaan ini? Tindakan ini tidak bisa dibatalkan.');
        if (!ok) return;
        try {
            await window.FB.deleteDoc(window.FB.doc(window.FB.db, 'sitaan', id));
            showToast('Data barang sitaan dihapus.', 'info');
        } catch (err) {
            showToast('Gagal menghapus barang sitaan: ' + (err.message || err), 'error');
        }
    }

    function renderSitaanModalBody() {
        const acc = getAccessInfo();
        const f = stState.form;
        const isEdit = Boolean(f.editingId);
        const nextKode = isEdit ? (f.editingKode || '-') : getNextKodeLabel();
        const scopedSantri = getScopedSantri(acc.isKoorUtama ? 'ALL' : acc.mySektor);
        const sq = String(f.santriQuery || '').trim().toLowerCase();
        const filteredSantri = scopedSantri.filter(s =>
            !sq || String(s.nama || '').toLowerCase().includes(sq) || String(s.kamar || '').toLowerCase().includes(sq)
        ).slice(0, 60);

        const kamarsInSec = (acc.mySektor && typeof kamarBySektor !== 'undefined' && kamarBySektor[acc.mySektor])
            ? kamarBySektor[acc.mySektor].map(k => k.nama)
            : [];
        const lokasiOpts = [...kamarsInSec, 'Koridor', 'Masjid', 'Kamar Mandi', 'Area Umum Lainnya'];
        if (!f.lokasiTemuan && lokasiOpts.length) f.lokasiTemuan = lokasiOpts[0];

        const jenisList = f.bolehDitebus ? stState.catalog.tebus : stState.catalog.permanen;
        if (!jenisList.includes(f.jenisBarang) && jenisList.length > 0) {
            f.jenisBarang = jenisList[0];
        }
        const merkList = (stState.catalog.merksByJenis && Array.isArray(stState.catalog.merksByJenis[f.jenisBarang]))
            ? stState.catalog.merksByJenis[f.jenisBarang]
            : [];

        openModal(
            isEdit ? `Edit Barang Sitaan ${f.editingKode || ''}` : 'Catat Barang Sitaan Baru',
            `
            <div class="space-y-4 overflow-x-hidden max-w-full">
                <!-- Preview Kode Label -->
                <div class="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/35 flex items-center justify-between gap-2">
                    <span class="text-xs text-purple-200 font-semibold">${isEdit ? 'Kode Label Barang:' : 'Kode Label Fisik Otomatis:'}</span>
                    <span class="px-2.5 py-0.5 rounded-lg bg-purple-600 text-white text-xs font-black">${esc(nextKode)}</span>
                </div>
                ${isEdit ? `
                    <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border space-y-2">
                        <span class="text-xs font-bold text-amber-300 block">Status Penebusan</span>
                        <div class="grid grid-cols-2 gap-2">
                            <button type="button" onclick="window.sitaanMod.setFormField('status', 'Disita')" class="py-1.5 px-2 rounded-xl border text-xs font-bold cursor-pointer ${f.status !== 'Ditebus' ? 'bg-purple-600 border-purple-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-400'}">Masih Disita</button>
                            <button type="button" onclick="window.sitaanMod.setFormField('status', 'Ditebus')" class="py-1.5 px-2 rounded-xl border text-xs font-bold cursor-pointer ${f.status === 'Ditebus' ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-400'}">Sudah Ditebus</button>
                        </div>
                    </div>
                ` : ''}

                <!-- Bagian 1: Status Pemilik -->
                <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border space-y-2.5 overflow-hidden">
                    <span class="text-xs font-bold text-sky-300 block">1. Status Pemilik</span>
                    <div class="grid grid-cols-2 gap-2">
                        <button type="button" onclick="window.sitaanMod.setFormField('pemilikDiketahui', true)" class="py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer ${f.pemilikDiketahui ? 'bg-sky-600 border-sky-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-400'}">Pemilik Diketahui</button>
                        <button type="button" onclick="window.sitaanMod.setFormField('pemilikDiketahui', false)" class="py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer ${!f.pemilikDiketahui ? 'bg-amber-500 border-amber-300 text-slate-950' : 'bg-asrama-card border-asrama-border text-slate-400'}">Belum Diketahui (Temuan)</button>
                    </div>
                    ${f.pemilikDiketahui ? renderSantriPickerHtml('sitaan') : `
                        <div>
                            <label class="block text-[11px] text-slate-300 mb-1">Lokasi Temuan *</label>
                            <select onchange="window.sitaanMod.setFormField('lokasiTemuan', this.value, false)" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                                ${lokasiOpts.map(loc => `<option value="${esc(loc)}" ${f.lokasiTemuan === loc ? 'selected' : ''}>${esc(loc)}</option>`).join('')}
                            </select>
                        </div>
                    `}
                </div>

                <!-- Bagian 2: Kategori & Jenis Barang -->
                <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border space-y-2.5 overflow-hidden">
                    <span class="text-xs font-bold text-purple-300 block">2. Kategori & Jenis Barang</span>
                    <div class="grid grid-cols-2 gap-2">
                        <button type="button" onclick="window.sitaanMod.setFormField('bolehDitebus', true)" class="py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer ${f.bolehDitebus ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-400'}">Boleh Ditebus</button>
                        <button type="button" onclick="window.sitaanMod.setFormField('bolehDitebus', false)" class="py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer ${!f.bolehDitebus ? 'bg-rose-600 border-rose-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-400'}">Tidak Kembali</button>
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                        ${jenisList.map(j => `
                            <button type="button" onclick="window.sitaanMod.setFormField('jenisBarang', '${esc(j).replace(/'/g, "\\'")}')" class="px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${f.jenisBarang === j ? 'bg-purple-600 border-purple-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-300'}">${esc(j)}</button>
                        `).join('')}
                    </div>
                    <div class="flex gap-2 w-full min-w-0">
                        <input id="st-new-jenis" type="text" placeholder="Tambah jenis baru..." class="flex-1 min-w-0 border border-asrama-border rounded-xl px-3 py-1.5 text-xs">
                        <button type="button" onclick="window.sitaanMod.addCatalogJenis()" class="px-3 py-1.5 rounded-xl bg-purple-500/20 border border-purple-500/40 text-purple-200 text-xs font-bold shrink-0 cursor-pointer">+ Tambah</button>
                    </div>
                </div>

                <!-- Bagian 3: Merk, Warna & Ciri Khusus -->
                <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border space-y-3 overflow-hidden">
                    <span class="text-xs font-bold text-teal-300 block">3. Rincian Barang (${esc(f.jenisBarang)})</span>
                    <div class="space-y-1.5">
                        <p class="text-[11px] text-slate-400">Merk / Tipe:</p>
                        <div class="flex flex-wrap gap-1.5">
                            ${merkList.map(m => `
                                <button type="button" onclick="window.sitaanMod.setFormField('merk', '${esc(m).replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${f.merk === m ? 'bg-teal-600 border-teal-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-300'}">${esc(m)}</button>
                            `).join('')}
                        </div>
                        <div class="flex gap-2 w-full min-w-0">
                            <input id="st-new-merk" type="text" placeholder="Tambah merk baru..." class="flex-1 min-w-0 border border-asrama-border rounded-xl px-3 py-1.5 text-xs">
                            <button type="button" onclick="window.sitaanMod.addCatalogMerk()" class="px-3 py-1.5 rounded-xl bg-teal-500/20 border border-teal-500/40 text-teal-200 text-xs font-bold shrink-0 cursor-pointer">+</button>
                        </div>
                    </div>
                    <div class="space-y-1.5">
                        <p class="text-[11px] text-slate-400">Warna:</p>
                        <div class="flex flex-wrap gap-1.5">
                            ${stState.catalog.warnas.map(w => `
                                <button type="button" onclick="window.sitaanMod.setFormField('warna', '${esc(w).replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${f.warna === w ? 'bg-sky-600 border-sky-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-300'}">${esc(w)}</button>
                            `).join('')}
                        </div>
                        <div class="flex gap-2 w-full min-w-0">
                            <input id="st-new-warna" type="text" placeholder="Tambah warna baru..." class="flex-1 min-w-0 border border-asrama-border rounded-xl px-3 py-1.5 text-xs">
                            <button type="button" onclick="window.sitaanMod.addCatalogWarna()" class="px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-500/40 text-sky-200 text-xs font-bold shrink-0 cursor-pointer">+</button>
                        </div>
                    </div>
                    <div>
                        <label class="block text-[11px] text-slate-400 mb-1">Ciri Khusus (opsional)</label>
                        <input type="text" value="${esc(f.ciriKhusus)}" oninput="window.sitaanMod.setFormField('ciriKhusus', this.value, false)" placeholder="Contoh: ada stiker, casing retak, tanpa tutup baterai" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                    </div>
                </div>

                <!-- Bagian 4: Nominal Tebusan -->
                ${f.bolehDitebus ? `
                    <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border space-y-2 overflow-hidden">
                        <span class="text-xs font-bold text-emerald-300 block">4. Nominal Tebusan</span>
                        <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            ${[['50000', 'Rp 50.000'], ['25000', 'Rp 25.000'], ['0', 'Rp 0'], ['lain', 'Nominal Lain']].map(([val, lbl]) => `
                                <button type="button" onclick="window.sitaanMod.setFormField('nominalMode', '${val}')" class="py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${f.nominalMode === val ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-300'}">${lbl}</button>
                            `).join('')}
                        </div>
                        ${f.nominalMode === 'lain' ? `
                            <input type="number" min="0" value="${esc(f.nominalCustom)}" oninput="window.sitaanMod.setFormField('nominalCustom', this.value, false)" placeholder="Masukkan nominal tebusan (Rp)..." class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                        ` : ''}
                    </div>
                ` : ''}
            </div>
            `,
            `
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Batal</button>
            <button type="button" onclick="window.sitaanMod.saveSitaan()" class="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs text-white font-bold cursor-pointer">${isEdit ? 'Simpan Perubahan' : 'Simpan Barang Sitaan'}</button>
            `
        );
    }

    async function saveSitaan() {
        const acc = getAccessInfo();
        const f = stState.form;
        let santriId = '';
        let santriNama = 'Belum Diketahui (Temuan)';
        let kamar = '';
        let sektor = acc.mySektor || '';

        if (f.pemilikDiketahui) {
            const selId = stState.pickers.sitaan?.santriId || f.santriId;
            const sObj = getAllSantriSafe().find(x => x.id === selId);
            if (!sObj) {
                showToast('Pilih santri pemilik barang terlebih dahulu.', 'error');
                return;
            }
            santriId = sObj.id;
            santriNama = sObj.nama;
            kamar = sObj.kamar || '';
            sektor = canonSec(sObj.sektor || acc.mySektor || '');
        } else {
            if (!f.lokasiTemuan) {
                showToast('Pilih lokasi temuan barang.', 'error');
                return;
            }
        }

        const nominalTebusan = f.bolehDitebus
            ? (f.nominalMode === 'lain' ? Number(f.nominalCustom || 0) : Number(f.nominalMode || 0))
            : 0;
        const kodeLabel = getNextKodeLabel();
        const barangSummary = [f.jenisBarang, f.merk, f.warna].filter(Boolean).join(' • ') || f.jenisBarang || 'Barang Sitaan';

        try {
            if (f.editingId) {
                await window.FB.updateDoc(window.FB.doc(window.FB.db, 'sitaan', f.editingId), {
                    pemilikDiketahui: Boolean(f.pemilikDiketahui),
                    santriId,
                    santriNama,
                    kamar,
                    sektor,
                    lokasiTemuan: f.pemilikDiketahui ? '' : f.lokasiTemuan,
                    bolehDitebus: Boolean(f.bolehDitebus),
                    jenisBarang: f.jenisBarang,
                    merk: f.merk,
                    warna: f.warna,
                    ciriKhusus: String(f.ciriKhusus || '').trim(),
                    barang: barangSummary,
                    nominalTebusan,
                    status: f.status === 'Ditebus' ? 'Ditebus' : 'Disita',
                    updatedAt: new Date().toISOString(),
                    diubahOleh: currentUser?.nama || 'Keamanan'
                });
                closeModal();
                showToast(`Perubahan barang sitaan ${f.editingKode || ''} berhasil disimpan.`, 'success');
            } else {
                await window.FB.addDoc(window.FB.collection(window.FB.db, 'sitaan'), {
                    kodeLabel,
                    pemilikDiketahui: Boolean(f.pemilikDiketahui),
                    santriId,
                    santriNama,
                    kamar,
                    sektor,
                    lokasiTemuan: f.pemilikDiketahui ? '' : f.lokasiTemuan,
                    bolehDitebus: Boolean(f.bolehDitebus),
                    jenisBarang: f.jenisBarang,
                    merk: f.merk,
                    warna: f.warna,
                    ciriKhusus: String(f.ciriKhusus || '').trim(),
                    barang: barangSummary,
                    nominalTebusan,
                    tanggal: typeof getTodayIso === 'function' ? getTodayIso() : new Date().toISOString().slice(0, 10),
                    status: 'Disita',
                    dicatatOleh: currentUser?.nama || 'Keamanan',
                    createdAt: new Date().toISOString()
                });
                closeModal();
                showToast(`Barang sitaan ${kodeLabel} berhasil dicatat.`, 'success');
            }
        } catch (err) {
            showToast('Gagal menyimpan barang sitaan: ' + (err.message || err), 'error');
        }
    }

    // =========================================================================
    // MODAL AKSI: TEBUS, KLAIM & TEBUS, TAUTKAN PEMILIK
    // =========================================================================
    function openTebusModal(id) {
        const st = (typeof sitaanList !== 'undefined' ? sitaanList : []).find(x => x.id === id);
        if (!st) return;
        openModal(
            `Tebus / Kembalikan Barang ${st.kodeLabel || ''}`,
            `
            <div class="space-y-3">
                <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border text-xs space-y-1">
                    <p class="font-bold text-white">${esc(st.santriNama || '-')} <span class="text-slate-400">(${esc(st.kamar || '-')})</span></p>
                    <p class="text-purple-200">${esc(st.barang || st.jenisBarang || '-')}</p>
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Nominal Tebusan Diterima (Rp)</label>
                    <input id="st-tebus-nominal" type="number" min="0" value="${Number(st.nominalTebusan || 0)}" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs">
                </div>
            </div>
            `,
            `
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Batal</button>
            <button type="button" onclick="window.sitaanMod.confirmTebus('${id}')" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-bold cursor-pointer">Konfirmasi Ditebus</button>
            `
        );
    }

    async function confirmTebus(id) {
        const nominal = Number(document.getElementById('st-tebus-nominal')?.value || 0);
        try {
            await window.FB.updateDoc(window.FB.doc(window.FB.db, 'sitaan', id), {
                status: 'Ditebus',
                nominalTebusan: nominal,
                tanggalDitebus: typeof getTodayIso === 'function' ? getTodayIso() : new Date().toISOString().slice(0, 10),
                petugasPenyerah: currentUser?.nama || 'Keamanan'
            });
            closeModal();
            showToast('Barang sitaan berhasil ditandai sudah ditebus.', 'success');
        } catch (err) {
            showToast('Gagal memproses tebusan: ' + (err.message || err), 'error');
        }
    }

    function openKlaimTebusModal(id) {
        const st = (typeof sitaanList !== 'undefined' ? sitaanList : []).find(x => x.id === id);
        if (!st) return;
        setPickerState('klaim', '', '');
        openModal(
            `Klaim & Tebus Barang ${st.kodeLabel || ''}`,
            `
            <div class="space-y-3 overflow-x-hidden">
                <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs space-y-1">
                    <p class="font-bold text-amber-200">${esc(st.barang || st.jenisBarang || '-')}</p>
                    <p class="text-slate-300">Lokasi Temuan: <strong>${esc(st.lokasiTemuan || '-')}</strong></p>
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Cari & Pilih Santri Pemilik *</label>
                    ${renderSantriPickerHtml('klaim')}
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Nominal Tebusan Diterima (Rp)</label>
                    <input id="st-klaim-nominal" type="number" min="0" value="${Number(st.nominalTebusan || 0)}" class="w-full border border-asrama-border rounded-xl px-3 py-2 text-xs">
                </div>
            </div>
            `,
            `
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Batal</button>
            <button type="button" onclick="window.sitaanMod.confirmKlaimTebus('${id}')" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs text-slate-950 font-extrabold cursor-pointer">Simpan Klaim & Tebus</button>
            `
        );
    }

    async function confirmKlaimTebus(id) {
        const sId = stState.pickers.klaim?.santriId;
        const sObj = getAllSantriSafe().find(x => x.id === sId);
        if (!sObj) {
            showToast('Pilih santri pemilik terlebih dahulu.', 'error');
            return;
        }
        const nominal = Number(document.getElementById('st-klaim-nominal')?.value || 0);
        try {
            await window.FB.updateDoc(window.FB.doc(window.FB.db, 'sitaan', id), {
                pemilikDiketahui: true,
                santriId: sObj.id,
                santriNama: sObj.nama,
                kamar: sObj.kamar || '',
                sektor: canonSec(sObj.sektor || ''),
                status: 'Ditebus',
                nominalTebusan: nominal,
                tanggalDitebus: typeof getTodayIso === 'function' ? getTodayIso() : new Date().toISOString().slice(0, 10),
                petugasPenyerah: currentUser?.nama || 'Keamanan'
            });
            closeModal();
            showToast(`Barang diklaim & ditebus oleh ${sObj.nama}.`, 'success');
        } catch (err) {
            showToast('Gagal memproses klaim: ' + (err.message || err), 'error');
        }
    }

    function openTautkanPemilikModal(id) {
        const st = (typeof sitaanList !== 'undefined' ? sitaanList : []).find(x => x.id === id);
        if (!st) return;
        setPickerState('taut', '', '');
        openModal(
            `Tautkan Pemilik Barang ${st.kodeLabel || ''}`,
            `
            <div class="space-y-3 overflow-x-hidden">
                <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border text-xs space-y-1">
                    <p class="font-bold text-purple-200">${esc(st.barang || st.jenisBarang || '-')}</p>
                    <p class="text-slate-400">Status tetap <strong>Disita (Tidak Kembali)</strong> setelah ditautkan.</p>
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Cari & Pilih Santri Pemilik *</label>
                    ${renderSantriPickerHtml('taut')}
                </div>
            </div>
            `,
            `
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Batal</button>
            <button type="button" onclick="window.sitaanMod.confirmTautkanPemilik('${id}')" class="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs text-white font-bold cursor-pointer">Tautkan Pemilik</button>
            `
        );
    }

    async function confirmTautkanPemilik(id) {
        const sId = stState.pickers.taut?.santriId;
        const sObj = getAllSantriSafe().find(x => x.id === sId);
        if (!sObj) {
            showToast('Pilih santri pemilik terlebih dahulu.', 'error');
            return;
        }
        try {
            await window.FB.updateDoc(window.FB.doc(window.FB.db, 'sitaan', id), {
                pemilikDiketahui: true,
                santriId: sObj.id,
                santriNama: sObj.nama,
                kamar: sObj.kamar || '',
                sektor: canonSec(sObj.sektor || '')
            });
            closeModal();
            showToast(`Pemilik ditautkan ke ${sObj.nama}.`, 'success');
        } catch (err) {
            showToast('Gagal menautkan pemilik: ' + (err.message || err), 'error');
        }
    }

    // =========================================================================
    // MODAL: CATAT LAPTOP SANTRI (Upgraded — Pilih Santri dari santriList)
    // =========================================================================
    function openLaptopModal() {
        const acc = getAccessInfo();
        if (!acc.canEdit) return;
        stState.laptopForm = { editingId: null, santriQuery: '', santriId: '', merk: '' };
        setPickerState('laptop', '', '');
        renderLaptopModalBody();
    }

    function openEditLaptopModal(id) {
        const acc = getAccessInfo();
        if (!acc.canEdit) return;
        const l = (typeof laptopList !== 'undefined' ? laptopList : []).find(x => x.id === id);
        if (!l) return;
        stState.laptopForm = {
            editingId: l.id,
            santriQuery: '',
            santriId: l.santriId || '',
            merk: l.merk || ''
        };
        setPickerState('laptop', l.santriId || '', '');
        renderLaptopModalBody();
    }

    async function hapusLaptop(id) {
        const ok = await window.appConfirm('Hapus data laptop santri ini?');
        if (!ok) return;
        try {
            await window.FB.deleteDoc(window.FB.doc(window.FB.db, 'laptop', id));
            showToast('Data laptop dihapus.', 'info');
        } catch (err) {
            showToast('Gagal menghapus laptop: ' + (err.message || err), 'error');
        }
    }

    function renderLaptopModalBody() {
        const acc = getAccessInfo();
        const lf = stState.laptopForm;
        const santris = getScopedSantri(acc.isKoorUtama ? 'ALL' : acc.mySektor);
        const sq = String(lf.santriQuery || '').trim().toLowerCase();
        const filtered = santris.filter(s =>
            !sq || String(s.nama || '').toLowerCase().includes(sq) || String(s.kamar || '').toLowerCase().includes(sq)
        ).slice(0, 60);

        openModal(
            lf.editingId ? 'Edit Data Laptop Santri' : 'Catat Laptop Santri',
            `
            <div class="space-y-3 overflow-x-hidden">
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Cari & Pilih Santri *</label>
                    ${renderSantriPickerHtml('laptop')}
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-200 mb-1">Merk & Tipe Laptop *</label>
                    <input id="st-lap-merk" type="text" value="${esc(lf.merk)}" oninput="window.sitaanMod.setLaptopField('merk', this.value, false)" placeholder="Contoh: Lenovo ThinkPad X280 / Asus VivoBook" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                </div>
            </div>
            `,
            `
            <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Batal</button>
            <button type="button" onclick="window.sitaanMod.saveLaptop()" class="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs text-white font-bold cursor-pointer">Simpan Laptop</button>
            `
        );
    }

    async function saveLaptop() {
        const sId = stState.pickers.laptop?.santriId || stState.laptopForm.santriId;
        const merk = String(document.getElementById('st-lap-merk')?.value || stState.laptopForm.merk || '').trim();
        const sObj = getAllSantriSafe().find(x => x.id === sId);
        if (!sObj || !merk) {
            showToast('Pilih santri dan isi merk/tipe laptop!', 'error');
            return;
        }
        try {
            if (stState.laptopForm.editingId) {
                await window.FB.updateDoc(window.FB.doc(window.FB.db, 'laptop', stState.laptopForm.editingId), {
                    santriId: sObj.id,
                    santriNama: sObj.nama,
                    kamar: sObj.kamar || '',
                    sektor: canonSec(sObj.sektor || ''),
                    merk,
                    petugasTerakhir: currentUser?.nama || 'Keamanan',
                    updatedAt: new Date().toISOString()
                });
                closeModal();
                showToast(`Data laptop ${sObj.nama} diperbarui.`, 'success');
            } else {
                await window.FB.addDoc(window.FB.collection(window.FB.db, 'laptop'), {
                    santriId: sObj.id,
                    santriNama: sObj.nama,
                    kamar: sObj.kamar || '',
                    sektor: canonSec(sObj.sektor || ''),
                    merk,
                    status: 'Dititipkan di Lemari Keamanan',
                    petugasTerakhir: currentUser?.nama || 'Keamanan',
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                });
                closeModal();
                showToast(`Laptop ${sObj.nama} berhasil dicatat.`, 'success');
            }
        } catch (err) {
            showToast('Gagal menyimpan laptop: ' + (err.message || err), 'error');
        }
    }

    async function toggleLaptopStatus(id) {
        const l = (typeof laptopList !== 'undefined' ? laptopList : []).find(x => x.id === id);
        if (!l) return;
        const nextStatus = String(l.status || '').includes('Dititipkan')
            ? 'Dipinjam Santri'
            : 'Dititipkan di Lemari Keamanan';
        try {
            await window.FB.updateDoc(window.FB.doc(window.FB.db, 'laptop', id), {
                status: nextStatus,
                petugasTerakhir: currentUser?.nama || 'Keamanan',
                updatedAt: new Date().toISOString()
            });
            showToast(`Status laptop diubah: ${nextStatus}`, 'success');
        } catch (err) {
            showToast('Gagal mengubah status laptop: ' + (err.message || err), 'error');
        }
    }

    // Expose public API
    window.renderDivKeamananAsetModule = renderSitaanModule;
    window.sitaanMod = {
        setTab(t) { stState.tab = t; if (typeof renderCurrentPage === 'function') renderCurrentPage(); },
        setSearch(v) { stState.search = v; if (typeof renderCurrentPage === 'function') renderCurrentPage(); },
        setStatusFilter(v) { stState.statusFilter = v; if (typeof renderCurrentPage === 'function') renderCurrentPage(); },
        setSektorFilter(v) { stState.sektorFilter = v; if (typeof renderCurrentPage === 'function') renderCurrentPage(); },
        setQuickFilter(f) {
            stState.tab = 'sitaan';
            stState.statusFilter = stState.statusFilter === f ? 'ALL' : f;
            if (typeof renderCurrentPage === 'function') renderCurrentPage();
        },
        setFormField(key, val, rerender = true) {
            stState.form[key] = val;
            if (key === 'jenisBarang') stState.form.merk = '';
            if (rerender) renderSitaanModalBody();
        },
        setLaptopField(key, val, rerender = true) {
            stState.laptopForm[key] = val;
            if (rerender) renderLaptopModalBody();
        },
        async addCatalogJenis() {
            const val = String(document.getElementById('st-new-jenis')?.value || '').trim();
            if (!val) return;
            const bucket = stState.form.bolehDitebus ? 'tebus' : 'permanen';
            if (!stState.catalog[bucket].includes(val)) {
                stState.catalog[bucket].push(val);
                await saveCatalogToCloud();
            }
            stState.form.jenisBarang = val;
            stState.form.merk = '';
            renderSitaanModalBody();
            showToast(`Jenis "${val}" disimpan ke katalog.`, 'success');
        },
        async addCatalogMerk() {
            const val = String(document.getElementById('st-new-merk')?.value || '').trim();
            if (!val) return;
            const j = stState.form.jenisBarang;
            if (!Array.isArray(stState.catalog.merksByJenis[j])) stState.catalog.merksByJenis[j] = [];
            if (!stState.catalog.merksByJenis[j].includes(val)) {
                stState.catalog.merksByJenis[j].push(val);
                await saveCatalogToCloud();
            }
            stState.form.merk = val;
            renderSitaanModalBody();
            showToast(`Merk "${val}" disimpan ke katalog.`, 'success');
        },
        async addCatalogWarna() {
            const val = String(document.getElementById('st-new-warna')?.value || '').trim();
            if (!val) return;
            if (!stState.catalog.warnas.includes(val)) {
                stState.catalog.warnas.push(val);
                await saveCatalogToCloud();
            }
            stState.form.warna = val;
            renderSitaanModalBody();
            showToast(`Warna "${val}" disimpan ke katalog.`, 'success');
        },
        shareSitaanWa(id) {
            const st = (typeof sitaanList !== 'undefined' ? sitaanList : []).find(x => x.id === id);
            if (!st) return;
            const labelBarang = st.barang || [st.jenisBarang, st.merk, st.warna].filter(Boolean).join(' • ') || 'Barang Sitaan';
            const statusTxt = st.status === 'Ditebus'
                ? 'Sudah Ditebus'
                : (st.bolehDitebus !== false ? 'Disita (Boleh Ditebus)' : 'Disita (Tidak Kembali)');
            const data = {
                kode_label: st.kodeLabel || '-',
                nama_santri: st.pemilikDiketahui === false ? `Temuan (${st.lokasiTemuan || '-'})` : (st.santriNama || '-'),
                kamar: st.kamar || st.lokasiTemuan || '-',
                barang: labelBarang + (st.ciriKhusus ? ` (${st.ciriKhusus})` : ''),
                nominal_tebusan: st.bolehDitebus !== false ? fmtRp(st.nominalTebusan) : 'Tidak Ditebus',
                status: statusTxt
            };
            const msg = typeof window.buildWaMessage === 'function'
                ? window.buildWaMessage('info_sitaan_tebusan', data)
                : `*INFO BARANG SITAAN (${data.kode_label})*
Pemilik: ${data.nama_santri} (${data.kamar})
Barang: ${data.barang}
Status: ${data.status}
Tebusan: ${data.nominal_tebusan}`;
            if (typeof window.openWaPreviewModal === 'function') {
                window.openWaPreviewModal({
                    title: 'Pratinjau Pesan WA — Barang Sitaan',
                    message: msg,
                    kategori: 'Keamanan & Sitaan'
                });
            }
        },
        openSitaanModal,
        openEditSitaanModal,
        hapusSitaan,
        saveSitaan,
        openTebusModal,
        confirmTebus,
        openKlaimTebusModal,
        confirmKlaimTebus,
        openTautkanPemilikModal,
        confirmTautkanPemilik,
        onSantriPickerInput,
        selectSantriPicker,
        clearSantriPicker,
        openLaptopModal,
        openEditLaptopModal,
        hapusLaptop,
        saveLaptop,
        toggleLaptopStatus
    };
})();
