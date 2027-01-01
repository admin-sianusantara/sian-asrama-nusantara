// =========================================================================
// MODUL SEBARAN & KOMPOSISI KELAS PER KAMAR (sebaran-kelas-module.js)
// 0 Kuota Firestore (membaca langsung dari santriList di memori),
// mobile-first (zero overflow 360px), deteksi anomali 12 + 10 di luar NS 1.
// =========================================================================
(function () {
    const skState = {
        selectedAngkatan: new Set(['12', '10']), // default: Kelas 12 + Kelas 10
        wilayahMode: 'all', // 'all' | 'ns1' | 'luar_ns1' | 'specific'
        specificSektor: '',
        previewMode: false,
        rekapFormat: 'lengkap' // 'lengkap' | 'ringkas'
    };

    function esc(v) {
        return typeof escapeHtml === 'function'
            ? escapeHtml(String(v ?? ''))
            : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function fmtSektor(s) {
        if (!s) return '-';
        return typeof formatShortSektor === 'function' ? formatShortSektor(s) : s;
    }

    function getAllSantriSafe() {
        if (Array.isArray(window.santriList) && window.santriList.length) return window.santriList;
        if (typeof santriList !== 'undefined' && Array.isArray(santriList)) return santriList;
        return [];
    }

    function parseAngkatan(kelasStr) {
        const raw = String(kelasStr || '').trim().toUpperCase();
        if (!raw) return 'Lainnya';
        if (/\b12\b|^12(?=[A-Z\s\-]|$)/.test(raw) || /^XII(?=\b|[\s\-]|$)/.test(raw) || raw.includes('12')) return '12';
        if (/\b11\b|^11(?=[A-Z\s\-]|$)/.test(raw) || /^XI(?=\b|[\s\-]|$)/.test(raw) || raw.includes('11')) return '11';
        if (/\b10\b|^10(?=[A-Z\s\-]|$)/.test(raw) || /^X(?=\b|[\s\-]|$)/.test(raw) || raw.includes('10')) return '10';
        return 'Lainnya';
    }

    function isSektorNS1(sektorStr) {
        const s = String(sektorStr || '').trim().toLowerCase();
        return /lt\.?\s*1\b|lantai\s*1\b|\bns\s*1\b/.test(s);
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

    function computeRoomData() {
        const allSantri = getAllSantriSafe();
        const sektorSet = new Set();
        const roomMap = new Map();

        allSantri.forEach(s => {
            const sec = String(s.sektor || 'Tanpa Sektor').trim();
            const kam = String(s.kamar || 'Tanpa Kamar').trim();
            if (sec && sec !== 'Tanpa Sektor') sektorSet.add(sec);
            const key = `${sec.toLowerCase()}||${kam.toLowerCase()}`;
            if (!roomMap.has(key)) {
                let murobbi = '';
                if (typeof getKamarObj === 'function') {
                    const kObj = getKamarObj(sec, kam);
                    if (kObj && kObj.murobbi && kObj.murobbi !== 'Belum Ada Murobbi') murobbi = kObj.murobbi;
                }
                roomMap.set(key, {
                    sektor: sec,
                    kamar: kam,
                    murobbi,
                    isNS1: isSektorNS1(sec),
                    byAngkatan: { '10': [], '11': [], '12': [], 'Lainnya': [] },
                    total: 0
                });
            }
            const rm = roomMap.get(key);
            const angk = parseAngkatan(s.kelas);
            rm.byAngkatan[angk].push(s);
            rm.total++;
        });

        // Sort santri alphabetically inside each angkatan
        roomMap.forEach(rm => {
            ['10', '11', '12', 'Lainnya'].forEach(a => {
                rm.byAngkatan[a].sort((x, y) => String(x.nama || '').localeCompare(String(y.nama || ''), 'id'));
            });
        });

        const selectedArr = Array.from(skState.selectedAngkatan);
        let rooms = Array.from(roomMap.values()).filter(rm => {
            if (selectedArr.length > 0) {
                const matchAll = selectedArr.every(a => rm.byAngkatan[a].length > 0);
                if (!matchAll) return false;
            }
            if (skState.wilayahMode === 'ns1' && !rm.isNS1) return false;
            if (skState.wilayahMode === 'luar_ns1' && rm.isNS1) return false;
            if (skState.wilayahMode === 'specific' && skState.specificSektor) {
                if (rm.sektor.toLowerCase() !== skState.specificSektor.toLowerCase()) return false;
            }
            return true;
        });

        // Auto-sort: Luar NS 1 (anomali) di atas, lalu NS 1, lalu abjad sektor & kamar
        rooms.sort((a, b) => {
            if (a.isNS1 !== b.isNS1) return a.isNS1 ? 1 : -1;
            const sCmp = a.sektor.localeCompare(b.sektor, 'id');
            if (sCmp !== 0) return sCmp;
            return a.kamar.localeCompare(b.kamar, 'id');
        });

        return {
            rooms,
            allSektors: Array.from(sektorSet).sort((a, b) => a.localeCompare(b, 'id')),
            selectedArr
        };
    }

    function buildRekapText(formatMode = 'lengkap') {
        const { rooms, selectedArr } = computeRoomData();
        const angkLabel = selectedArr.length > 0
            ? selectedArr.sort((a, b) => Number(b) - Number(a)).map(a => `Kelas ${a}`).join(' + ')
            : 'Semua Angkatan';
        const wilLabel = skState.wilayahMode === 'ns1'
            ? 'Khusus NS 1'
            : (skState.wilayahMode === 'luar_ns1'
                ? 'Di Luar NS 1'
                : (skState.wilayahMode === 'specific' && skState.specificSektor ? fmtSektor(skState.specificSektor) : 'Semua Sektor'));

        let out = `*SEBARAN & KOMPOSISI KELAS PER KAMAR*\n`;
        out += `Filter: ${angkLabel} | Wilayah: ${wilLabel}\n`;
        out += `Total Kamar Cocok: *${rooms.length} kamar*\n\n`;

        if (rooms.length === 0) {
            return out + '_Tidak ada kamar yang cocok dengan filter ini._';
        }

        const displayAngks = selectedArr.length > 0 ? [...selectedArr].sort((a, b) => Number(b) - Number(a)) : ['12', '11', '10'];

        rooms.forEach((rm, idx) => {
            const tagWil = rm.isNS1 ? '[NS 1]' : '[LUAR NS 1]';
            const counts = displayAngks
                .filter(a => rm.byAngkatan[a].length > 0)
                .map(a => `${rm.byAngkatan[a].length} Kls ${a}`)
                .join(' • ');
            out += `${idx + 1}. *Kamar ${rm.kamar}* (${fmtSektor(rm.sektor)}) ${tagWil}\n`;
            if (rm.murobbi) out += `   Murobbi: ${rm.murobbi}\n`;
            out += `   Komposisi: ${counts || `${rm.total} santri`}\n`;

            if (formatMode === 'lengkap') {
                displayAngks.forEach(a => {
                    const list = rm.byAngkatan[a];
                    if (list.length > 0) {
                        out += `   _Kelas ${a}:_\n`;
                        list.forEach(s => {
                            out += `   - ${s.nama || '-'}${s.kelas ? ` (${s.kelas})` : ''}\n`;
                        });
                    }
                });
            }
            out += `\n`;
        });

        return out.trim();
    }

    function renderModalContent() {
        if (skState.previewMode) {
            const txt = buildRekapText(skState.rekapFormat);
            openModal(
                'Pratinjau & Share WA — Sebaran Kelas',
                `
                <div class="space-y-3 overflow-x-hidden max-w-full">
                    <div class="grid grid-cols-2 gap-2">
                        <button type="button" onclick="window.sebaranMod.setRekapFormat('lengkap')" class="py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer ${skState.rekapFormat === 'lengkap' ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-asrama-bg border-asrama-border text-slate-300'}">Lengkap (Dengan Nama)</button>
                        <button type="button" onclick="window.sebaranMod.setRekapFormat('ringkas')" class="py-2 px-2 rounded-xl border text-xs font-bold cursor-pointer ${skState.rekapFormat === 'ringkas' ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-asrama-bg border-asrama-border text-slate-300'}">Ringkas (Kamar & Jml)</button>
                    </div>
                    <textarea id="sk-preview-ta" rows="10" class="w-full min-w-0 border border-asrama-border rounded-xl px-3 py-2 text-xs font-mono leading-relaxed">${esc(txt)}</textarea>
                    <div class="grid grid-cols-2 gap-2">
                        <button type="button" onclick="window.sebaranMod.copyPreviewText()" class="w-full py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                            <i class="ph-bold ph-copy text-sm"></i> Salin Teks
                        </button>
                        <button type="button" onclick="window.sebaranMod.sendPreviewWa()" class="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                            <i class="ph-bold ph-whatsapp-logo text-sm"></i> Kirim via WA
                        </button>
                    </div>
                </div>
                `,
                `
                <button type="button" onclick="window.sebaranMod.setPreviewMode(false)" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-200 font-bold cursor-pointer">← Kembali</button>
                <button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-400 cursor-pointer">Tutup</button>
                `
            );
            return;
        }

        const { rooms, allSektors, selectedArr } = computeRoomData();
        const isMix1210 = skState.selectedAngkatan.has('12') && skState.selectedAngkatan.has('10');
        const anomaliCount = rooms.filter(r => !r.isNS1).length;
        const totByAngk = {
            '12': rooms.reduce((s, r) => s + r.byAngkatan['12'].length, 0),
            '11': rooms.reduce((s, r) => s + r.byAngkatan['11'].length, 0),
            '10': rooms.reduce((s, r) => s + r.byAngkatan['10'].length, 0)
        };
        const priorityAngk = skState.selectedAngkatan.has('12')
            ? '12'
            : (skState.selectedAngkatan.has('11') ? '11' : (skState.selectedAngkatan.has('10') ? '10' : '12'));

        openModal(
            'Sebaran & Komposisi Kelas per Kamar',
            `
            <div class="space-y-3.5 overflow-x-hidden max-w-full">
                <!-- Tombol Pintas Cepat -->
                <button type="button" onclick="window.sebaranMod.quickCheck1210LuarNS1()" class="w-full py-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer">
                    <i class="ph-bold ph-warning-circle text-sm text-rose-400"></i> Cek Cepat: 12 + 10 (Luar NS 1)
                </button>

                <!-- Filter Baris 1: Angkatan (Multi-Select) -->
                <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border space-y-2.5">
                    <div class="space-y-1.5">
                        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">1. Pilih Angkatan (Bisa Pilih Lebih dari 1 untuk Cek Kamar Campur)</span>
                        <div class="grid grid-cols-3 gap-1.5">
                            ${['10', '11', '12'].map(a => {
                                const on = skState.selectedAngkatan.has(a);
                                return `
                                    <button type="button" onclick="window.sebaranMod.toggleAngkatan('${a}')" class="py-1.5 px-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${on ? 'bg-sky-600 border-sky-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-400 hover:text-white'}">
                                        Kelas ${a}
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>

                    <!-- Filter Baris 2: Wilayah / Sektor -->
                    <div class="space-y-1.5 pt-1 border-t border-asrama-border/60">
                        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">2. Wilayah / Sektor</span>
                        <div class="grid grid-cols-3 gap-1.5">
                            ${[
                                ['all', 'Semua Sektor'],
                                ['ns1', 'Khusus NS 1'],
                                ['luar_ns1', 'Di Luar NS 1']
                            ].map(([val, lbl]) => `
                                <button type="button" onclick="window.sebaranMod.setWilayah('${val}')" class="py-1.5 px-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-all ${skState.wilayahMode === val ? 'bg-emerald-600 border-emerald-400 text-white' : 'bg-asrama-card border-asrama-border text-slate-400 hover:text-white'}">
                                    ${lbl}
                                </button>
                            `).join('')}
                        </div>
                        <select onchange="window.sebaranMod.setSpecificSektor(this.value)" class="w-full min-w-0 border border-asrama-border rounded-xl px-2.5 py-1.5 text-xs">
                            <option value="">-- Atau pilih 1 sektor spesifik --</option>
                            ${allSektors.map(s => `<option value="${esc(s)}" ${skState.wilayahMode === 'specific' && skState.specificSektor === s ? 'selected' : ''}>${esc(fmtSektor(s))}</option>`).join('')}
                        </select>
                    </div>
                </div>

                <!-- Summary Bar -->
                <div class="p-3 rounded-xl bg-asrama-bg border border-asrama-border flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="font-extrabold text-white">${rooms.length} Kamar</span>
                        ${['12', '11', '10'].filter(a => selectedArr.length === 0 || skState.selectedAngkatan.has(a)).map(a => `
                            <span class="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-bold">Kls ${a}: ${totByAngk[a]}</span>
                        `).join('')}
                    </div>
                    ${isMix1210 && anomaliCount > 0 ? `
                        <span class="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-extrabold">${anomaliCount} Kamar Luar NS 1</span>
                    ` : ''}
                </div>

                <!-- Daftar Kartu Kamar -->
                <div class="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
                    ${rooms.length === 0 ? `
                        <div class="p-6 text-center rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-400">
                            Tidak ada kamar yang cocok dengan filter saat ini.
                        </div>
                    ` : rooms.map(rm => {
                        const prioList = rm.byAngkatan[priorityAngk] || [];
                        const otherAngks = ['12', '11', '10', 'Lainnya'].filter(a => a !== priorityAngk && rm.byAngkatan[a].length > 0);
                        return `
                            <div class="p-3 rounded-xl bg-asrama-bg border ${!rm.isNS1 ? 'border-rose-500/45' : 'border-asrama-border'} space-y-2">
                                <div class="flex flex-wrap items-center justify-between gap-1.5">
                                    <div class="min-w-0">
                                        <p class="text-xs font-extrabold text-white truncate">Kamar ${esc(rm.kamar)} <span class="font-normal text-slate-400">• ${esc(fmtSektor(rm.sektor))}</span></p>
                                        ${rm.murobbi ? `<p class="text-[10px] text-emerald-300 truncate">Murobbi: ${esc(rm.murobbi)}</p>` : ''}
                                    </div>
                                    <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 ${!rm.isNS1 ? 'bg-rose-500/20 border border-rose-500/40 text-rose-300' : 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-300'}">
                                        ${!rm.isNS1 ? 'Luar NS 1' : 'NS 1'}
                                    </span>
                                </div>
                                <div class="flex flex-wrap gap-1.5">
                                    ${['12', '11', '10'].filter(a => rm.byAngkatan[a].length > 0).map(a => `
                                        <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${a === '12' ? 'bg-purple-500/20 text-purple-200 border border-purple-500/35' : (a === '11' ? 'bg-amber-500/15 text-amber-200 border border-amber-500/35' : 'bg-sky-500/15 text-sky-200 border border-sky-500/35')}">
                                            ${rm.byAngkatan[a].length} Kls ${a}
                                        </span>
                                    `).join('')}
                                </div>
                                ${prioList.length > 0 ? `
                                    <div class="pt-1 border-t border-asrama-border/60 space-y-0.5">
                                        <p class="text-[10px] font-bold text-purple-300">Santri Kelas ${priorityAngk} (${prioList.length}):</p>
                                        ${prioList.map(s => `<p class="text-[11px] text-slate-200 pl-2">• ${esc(s.nama || '-')} <span class="text-slate-400">(${esc(s.kelas || '-')})</span></p>`).join('')}
                                    </div>
                                ` : ''}
                                ${otherAngks.length > 0 ? `
                                    <details class="pt-1 border-t border-asrama-border/50">
                                        <summary class="text-[10px] font-bold text-slate-400 hover:text-white cursor-pointer select-none">
                                            Lihat santri angkatan lainnya (${otherAngks.reduce((acc, a) => acc + rm.byAngkatan[a].length, 0)} santri) ▾
                                        </summary>
                                        <div class="mt-1.5 space-y-1.5 pl-2">
                                            ${otherAngks.map(a => `
                                                <div>
                                                    <p class="text-[10px] font-bold text-sky-300">Kelas ${a} (${rm.byAngkatan[a].length}):</p>
                                                    ${rm.byAngkatan[a].map(s => `<p class="text-[11px] text-slate-300">• ${esc(s.nama || '-')} <span class="text-slate-500">(${esc(s.kelas || '-')})</span></p>`).join('')}
                                                </div>
                                            `).join('')}
                                        </div>
                                    </details>
                                ` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>

                <!-- Sticky Footer Actions -->
                <div class="grid grid-cols-2 gap-2 pt-1">
                    <button type="button" onclick="window.sebaranMod.copyDirect()" class="w-full py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                        <i class="ph-bold ph-copy text-sm"></i> Salin Rekap
                    </button>
                    <button type="button" onclick="window.sebaranMod.setPreviewMode(true)" class="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                        <i class="ph-bold ph-whatsapp-logo text-sm"></i> Pratinjau & WA
                    </button>
                </div>
            </div>
            `,
            `<button type="button" onclick="closeModal()" class="px-4 py-2 rounded-xl bg-asrama-bg border border-asrama-border text-xs text-slate-300 cursor-pointer">Tutup</button>`
        );
    }

    function openSebaranKelasModal() {
        skState.selectedAngkatan = new Set(['12', '10']);
        skState.wilayahMode = 'all';
        skState.specificSektor = '';
        skState.previewMode = false;
        skState.rekapFormat = 'lengkap';
        renderModalContent();
    }

    window.openSebaranKelasModal = openSebaranKelasModal;
    window.sebaranMod = {
        quickCheck1210LuarNS1() {
            skState.selectedAngkatan = new Set(['12', '10']);
            skState.wilayahMode = 'luar_ns1';
            skState.specificSektor = '';
            renderModalContent();
        },
        toggleAngkatan(a) {
            if (skState.selectedAngkatan.has(a)) {
                skState.selectedAngkatan.delete(a);
            } else {
                skState.selectedAngkatan.add(a);
            }
            renderModalContent();
        },
        setWilayah(mode) {
            skState.wilayahMode = mode;
            if (mode !== 'specific') skState.specificSektor = '';
            renderModalContent();
        },
        setSpecificSektor(sec) {
            if (!sec) {
                skState.wilayahMode = 'all';
                skState.specificSektor = '';
            } else {
                skState.wilayahMode = 'specific';
                skState.specificSektor = sec;
            }
            renderModalContent();
        },
        setPreviewMode(flag) {
            skState.previewMode = Boolean(flag);
            renderModalContent();
        },
        setRekapFormat(fmt) {
            skState.rekapFormat = fmt;
            renderModalContent();
        },
        async copyDirect() {
            const txt = buildRekapText('lengkap');
            await copyTextFallback(txt);
            if (typeof showToast === 'function') showToast('Rekap sebaran berhasil disalin!', 'success');
        },
        async copyPreviewText() {
            const ta = document.getElementById('sk-preview-ta');
            const txt = ta ? ta.value : buildRekapText(skState.rekapFormat);
            await copyTextFallback(txt);
            if (typeof showToast === 'function') showToast('Rekap sebaran berhasil disalin!', 'success');
        },
        sendPreviewWa() {
            const ta = document.getElementById('sk-preview-ta');
            const txt = ta ? ta.value : buildRekapText(skState.rekapFormat);
            if (typeof window.openWaLink === 'function') {
                window.openWaLink('', txt);
            } else {
                window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener,noreferrer');
            }
        }
    };
})();
