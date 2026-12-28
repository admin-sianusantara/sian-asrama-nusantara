// =========================================================================
// MODUL SALIN DAFTAR SANTRI PER KAMAR (copy-santri-module.js)
// 0 Kuota Firestore (mengambil langsung dari santriList di memori),
// mobile-first (zero overflow 360px), 3 format, preset judul, & checklist.
// =========================================================================
(function () {
    const csState = {
        kamar: '',
        sektor: '',
        santris: [],
        selectedIds: new Set(),
        format: 'nama_kelas', // 'nama_kelas' | 'nama_saja' | 'per_kelas'
        judul: '',
        checklistOpen: false
    };

    function esc(v) {
        return typeof escapeHtml === 'function'
            ? escapeHtml(String(v ?? ''))
            : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function fmtSektor(s) {
        if (!s) return '';
        return typeof formatShortSektor === 'function' ? formatShortSektor(s) : s;
    }

    function sameSec(a, b) {
        if (!a || !b) return true;
        return typeof isSameSektor === 'function'
            ? isSameSektor(a, b)
            : String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
    }

    function getAllSantriSafe() {
        if (Array.isArray(window.santriList) && window.santriList.length) return window.santriList;
        if (typeof santriList !== 'undefined' && Array.isArray(santriList)) return santriList;
        return [];
    }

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

    function buildFormattedText() {
        const picked = csState.santris.filter(s => csState.selectedIds.has(s.id));
        const header = String(csState.judul || '').trim();
        let body = '';

        if (picked.length === 0) {
            body = '(Belum ada santri terpilih)';
        } else if (csState.format === 'nama_saja') {
            body = picked.map((s, i) => `${i + 1}. ${s.nama || '-'}`).join('\n');
        } else if (csState.format === 'per_kelas') {
            const groups = new Map();
            picked.forEach(s => {
                const kls = String(s.kelas || 'Tanpa Kelas').trim() || 'Tanpa Kelas';
                if (!groups.has(kls)) groups.set(kls, []);
                groups.get(kls).push(s);
            });
            const blocks = [];
            Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'id')).forEach(kls => {
                const items = groups.get(kls);
                const lines = items.map((s, i) => `${i + 1}. ${s.nama || '-'}`).join('\n');
                blocks.push(`*Kelas ${kls}:*\n${lines}`);
            });
            body = blocks.join('\n\n');
        } else {
            // Default: nama_kelas
            body = picked.map((s, i) => {
                const kls = String(s.kelas || '').trim();
                return `${i + 1}. ${s.nama || '-'}${kls ? ` (${kls})` : ''}`;
            }).join('\n');
        }

        return header ? `${header}\n\n${body}` : body;
    }

    function updatePreviewOnly() {
        const ta = document.getElementById('cs-preview-ta');
        if (ta) ta.value = buildFormattedText();
        const badge = document.getElementById('cs-count-badge');
        if (badge) badge.textContent = `${csState.selectedIds.size} / ${csState.santris.length} santri`;
        const sumLbl = document.getElementById('cs-checklist-summary');
        if (sumLbl) sumLbl.textContent = `Pilih / Kecualikan Santri (${csState.selectedIds.size}/${csState.santris.length} terpilih)`;
    }

    function renderCopySantriModal() {
        const kamarUpper = String(csState.kamar || '-').toUpperCase();
        const secShort = fmtSektor(csState.sektor);
        const previewText = buildFormattedText();

        openModal(
            `Salin Daftar Santri — Kamar ${kamarUpper}`,
            `
            <div class="space-y-3.5 overflow-x-hidden max-w-full">
                <!-- Header Info -->
                <div class="p-2.5 rounded-xl bg-asrama-bg border border-asrama-border flex flex-wrap items-center justify-between gap-2">
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold text-white truncate">Kamar ${esc(kamarUpper)}</p>
                        ${secShort ? `<p class="text-[11px] text-slate-400 truncate">${esc(secShort)}</p>` : ''}
                    </div>
                    <span id="cs-count-badge" class="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold shrink-0">
                        ${csState.selectedIds.size} / ${csState.santris.length} santri
                    </span>
                </div>

                <!-- 1. Pilih Format -->
                <div class="space-y-1.5">
                    <span class="text-[11px] font-bold text-sky-300 block">1. Pilih Format Daftar</span>
                    <div class="grid grid-cols-3 gap-1.5">
                        ${[
                            ['nama_kelas', 'Nama + Kelas'],
                            ['nama_saja', 'Nama Saja'],
                            ['per_kelas', 'Per Kelas']
                        ].map(([val, lbl]) => `
                            <button type="button" onclick="window.copySantriMod.setFormat('${val}')" class="py-2 px-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-all ${csState.format === val ? 'bg-sky-600 border-sky-400 text-white' : 'bg-asrama-bg border-asrama-border text-slate-300 hover:text-white'}">
                                ${lbl}
                            </button>
                        `).join('')}
                    </div>
                </div>

                <!-- 2. Judul / Keterangan Atas -->
                <div class="space-y-1.5">
                    <span class="text-[11px] font-bold text-amber-300 block">2. Judul / Keterangan Atas (Opsional)</span>
                    <input id="cs-judul-input" type="text" value="${esc(csState.judul)}" oninput="window.copySantriMod.setJudul(this.value)" placeholder="Contoh: Daftar santri tidak boleh ambil laptop" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs">
                    <div class="flex flex-wrap gap-1.5">
                        <button type="button" onclick="window.copySantriMod.applyPreset('none')" class="px-2 py-1 rounded-lg bg-asrama-bg hover:bg-asrama-cardHover border border-asrama-border text-[10px] font-bold text-slate-300 cursor-pointer">Tanpa Judul</button>
                        <button type="button" onclick="window.copySantriMod.applyPreset('daftar')" class="px-2 py-1 rounded-lg bg-asrama-bg hover:bg-asrama-cardHover border border-asrama-border text-[10px] font-bold text-emerald-300 cursor-pointer">Daftar Santri</button>
                        <button type="button" onclick="window.copySantriMod.applyPreset('laptop')" class="px-2 py-1 rounded-lg bg-asrama-bg hover:bg-asrama-cardHover border border-asrama-border text-[10px] font-bold text-amber-300 cursor-pointer">Tidak Boleh Ambil Laptop</button>
                        <button type="button" onclick="window.copySantriMod.applyPreset('piket')" class="px-2 py-1 rounded-lg bg-asrama-bg hover:bg-asrama-cardHover border border-asrama-border text-[10px] font-bold text-sky-300 cursor-pointer">Piket / Kegiatan</button>
                    </div>
                </div>

                <!-- 3. Checklist Pengecualian Santri (Collapsible) -->
                <details ${csState.checklistOpen ? 'open' : ''} ontoggle="window.copySantriMod.setChecklistOpen(this.open)" class="rounded-xl bg-asrama-bg border border-asrama-border overflow-hidden">
                    <summary class="px-3 py-2.5 text-xs font-bold text-slate-200 cursor-pointer flex items-center justify-between select-none">
                        <span id="cs-checklist-summary">Pilih / Kecualikan Santri (${csState.selectedIds.size}/${csState.santris.length} terpilih)</span>
                        <i class="ph-bold ph-caret-down text-slate-400"></i>
                    </summary>
                    <div class="px-3 pb-3 pt-1 border-t border-asrama-border/70 space-y-2">
                        <div class="flex items-center gap-2">
                            <button type="button" onclick="window.copySantriMod.selectAll(true)" class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold cursor-pointer">Pilih Semua</button>
                            <button type="button" onclick="window.copySantriMod.selectAll(false)" class="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[10px] font-bold cursor-pointer">Hapus Semua</button>
                        </div>
                        <div class="max-h-40 overflow-y-auto space-y-1 pr-1">
                            ${csState.santris.length === 0 ? `<p class="text-[11px] text-slate-400 py-2 text-center">Belum ada data santri di kamar ini.</p>` : csState.santris.map(s => `
                                <label class="flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-asrama-card cursor-pointer text-xs">
                                    <span class="flex items-center gap-2 min-w-0">
                                        <input type="checkbox" ${csState.selectedIds.has(s.id) ? 'checked' : ''} onchange="window.copySantriMod.toggleSantri('${esc(s.id).replace(/'/g, "\\'")}', this.checked)" class="accent-emerald-500 shrink-0">
                                        <span class="text-white font-semibold truncate">${esc(s.nama || '-')}</span>
                                    </span>
                                    <span class="text-[10px] text-slate-400 shrink-0">${esc(s.kelas || '-')}</span>
                                </label>
                            `).join('')}
                        </div>
                    </div>
                </details>

                <!-- 4. Pratinjau & Edit Cepat -->
                <div class="space-y-1">
                    <span class="text-[11px] font-bold text-emerald-300 block">3. Pratinjau & Edit Cepat</span>
                    <textarea id="cs-preview-ta" rows="7" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs font-mono leading-relaxed">${esc(previewText)}</textarea>
                </div>

                <!-- Tombol Aksi Utama -->
                <div class="grid grid-cols-2 gap-2 pt-1">
                    <button type="button" onclick="window.copySantriMod.copyText()" class="w-full py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                        <i class="ph-bold ph-copy text-sm"></i> Salin Teks
                    </button>
                    <button type="button" onclick="window.copySantriMod.sendWa()" class="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                        <i class="ph-bold ph-whatsapp-logo text-sm"></i> Kirim via WA
                    </button>
                </div>
            </div>
            `,
            `<button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Tutup</button>`
        );
    }

    function openCopySantriModal(kamarNama, sektorNama = '') {
        const kClean = String(kamarNama || '').trim();
        if (!kClean) {
            if (typeof showToast === 'function') showToast('Nama kamar tidak ditemukan.', 'error');
            return;
        }
        const kLow = kClean.toLowerCase();
        const all = getAllSantriSafe();
        const matched = all
            .filter(s => String(s.kamar || '').trim().toLowerCase() === kLow && (!sektorNama || sameSec(s.sektor, sektorNama)))
            .sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || ''), 'id'));

        csState.kamar = kClean;
        csState.sektor = sektorNama || (matched[0]?.sektor || (typeof currentUser !== 'undefined' ? currentUser?.sektor : '') || '');
        csState.santris = matched;
        csState.selectedIds = new Set(matched.map(s => s.id));
        csState.format = 'nama_kelas';
        csState.judul = `*DAFTAR SANTRI KAMAR ${kClean.toUpperCase()}*`;
        csState.checklistOpen = false;

        renderCopySantriModal();
    }

    window.openCopySantriModal = openCopySantriModal;
    window.copySantriMod = {
        setFormat(fmt) {
            csState.format = fmt;
            renderCopySantriModal();
        },
        setJudul(val) {
            csState.judul = val;
            updatePreviewOnly();
        },
        applyPreset(key) {
            const kUp = String(csState.kamar || '-').toUpperCase();
            if (key === 'none') csState.judul = '';
            else if (key === 'daftar') csState.judul = `*DAFTAR SANTRI KAMAR ${kUp}*`;
            else if (key === 'laptop') csState.judul = `*DAFTAR SANTRI TIDAK BOLEH AMBIL LAPTOP — KAMAR ${kUp}*`;
            else if (key === 'piket') csState.judul = `*DAFTAR SANTRI PIKET / KEGIATAN — KAMAR ${kUp}*`;
            const inp = document.getElementById('cs-judul-input');
            if (inp) inp.value = csState.judul;
            updatePreviewOnly();
        },
        setChecklistOpen(isOpen) {
            csState.checklistOpen = Boolean(isOpen);
        },
        toggleSantri(id, checked) {
            if (checked) csState.selectedIds.add(id);
            else csState.selectedIds.delete(id);
            updatePreviewOnly();
        },
        selectAll(flag) {
            csState.selectedIds = flag ? new Set(csState.santris.map(s => s.id)) : new Set();
            renderCopySantriModal();
        },
        async copyText() {
            const ta = document.getElementById('cs-preview-ta');
            const txt = ta ? ta.value : buildFormattedText();
            await copyTextFallback(txt);
            if (typeof showToast === 'function') showToast('Daftar santri berhasil disalin!', 'success');
        },
        sendWa() {
            const ta = document.getElementById('cs-preview-ta');
            const txt = ta ? ta.value : buildFormattedText();
            if (typeof window.openWaLink === 'function') {
                window.openWaLink('', txt);
            } else {
                window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener,noreferrer');
            }
        }
    };
})();
