    const $ = s => document.querySelector(s);
    const SUPABASE_URL = 'https://kmifcxoaabqncuoumiiv.supabase.co';
    const SUPABASE_ANON_KEY = 'sb_publishable_UZ-aqUB_JVUMS5qX0zhK5Q_gL48nqAm';
    const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false } }); // sesi tidak disimpan: setiap file dibuka wajib login ulang
    let ME = null; // {user, prof} bila karyawan sudah masuk
    const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const tgl = d => d ? new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
    const idOrd = o => 'EDU-ORD-' + String(o.dibuat).slice(0, 7).replace('-', '') + '-' + String(o.id).padStart(3, '0');
    async function bukaPortal(user) {
      const { data: p } = await db.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (!p || p.peran !== 'karyawan') return false;
      ME = { user: user, prof: p };
      $('#me-nama').textContent = p.nama || p.kode || 'Karyawan';
      $('#me-sub').textContent = 'Karyawan (NIK: ' + (p.kode || '-') + ')';
      await muatDS(); await muatTambahan(); showView('dash'); tulis('lo-id', 'ID: ' + (p.kode || '-')); tulis('lo-sync', _dsErr ? 'SINKRON GAGAL' : 'SINKRON OTOMATIS'); muatSemua();
      return true;
    }
    async function masuk() {
      const e = $('#lerr'), say = m => { e.textContent = m; e.style.display = m ? 'block' : 'none' };
      say('');
      const nik = $('#nik').value.trim(), pw = $('#pw').value;
      if (!nik || !pw) return say('Isi NIK dan kata sandi.');
      const btn = document.querySelector('#login .bp'); btn.disabled = true;
      try {
        const { data, error } = await db.auth.signInWithPassword({ email: nik.toLowerCase() + '@karyawan.eduservice.id', password: pw });
        if (error) return say('NIK atau kata sandi salah.');
        if (!(await mfaGerbang())) return;
        if (!(await bukaPortal(data.user))) { await db.auth.signOut(); say('Akun ini bukan akun karyawan.') }
      } finally { btn.disabled = false }
    }
    async function keluar() {
      const cb = document.getElementById('lg-shift');
      if (ME && cb && cb.checked) {
        try { const e = await mintaBantuan('selesai_shift', ME.prof.kode, 'Selesai shift saat logout', { status: 'nonaktif', waktu: new Date().toISOString() }); if (e) alert('Status shift belum tercatat di sistem: ' + e.message) } catch (x) { console.warn(x) }
        try { lsSet(K('jeda'), 0) } catch (x) { }
      }
      leave();
    }
    function leave() { db.auth.signOut().catch(e => console.warn(e)); ME = null; showView('login') }
    document.querySelectorAll('.mdl').forEach(m => m.addEventListener('click', e => { if (e.target == m) md() }));

    const ST = [['dikerjakan', 'Dikerjakan'], ['selesai', 'Selesai']]; let MAXK = 5;
    let BURSA = [], MINE = [], AKTIF = [], REVISI = [], SELESAI = [], SERAH = null, prevIds = null;
    const rp = n => n == null ? '—' : 'Rp ' + Number(n).toLocaleString('id-ID');
    let BAGI_KAR = 55, BAGI_KAR_T = 0; // bagian karyawan (%): selalu sama dengan pengaturan admin (default 55%; admin 35%, influencer 10% bila pakai kode referral)
    const persenOf = o => BAGI_KAR;
    async function muatBagiKar() {
      if (Date.now() - BAGI_KAR_T < 60000) return; BAGI_KAR_T = Date.now();
      try { const r = await db.from('pengaturan_admin').select('nilai').eq('kunci', 'bagi_karyawan').maybeSingle(); const n = r && !r.error && r.data ? Number(r.data.nilai) : NaN; if (isFinite(n) && n > 0 && n <= 100) BAGI_KAR = n } catch (e) { }
    }
    const honorOf = o => { if (o && o.honor_final != null && !isNaN(Number(o.honor_final))) return Number(o.honor_final); if (o && o.honor_karyawan != null && !isNaN(Number(o.honor_karyawan))) return Number(o.honor_karyawan); for (const k of ['honor', 'harga', 'biaya', 'upah', 'nominal', 'total']) { if (o[k] != null && !isNaN(Number(o[k]))) return k === 'harga' ? Math.round(Number(o[k]) * persenOf(o) / 100) : Number(o[k]) } return null };
    const sumHonor = a => { const h = a.map(honorOf).filter(x => x != null); return h.length ? h.reduce((x, y) => x + y, 0) : null };
    const sisa = d => { if (!d) return '-'; const t = new Date(d) - Date.now(); if (t <= 0) return 'Lewat tenggat'; const m = Math.floor(t / 60000), h = Math.floor(m / 60); return h >= 24 ? Math.floor(h / 24) + ' hari ' + (h % 24) + ' jam' : h + ' jam ' + (m % 60) + ' menit' };
    const kosong = t => `<div class="xc"><small>${t}</small></div>`;
    const tulis = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v };
    const toast = (m, ms) => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', ms || 3500) };
    const notifOn = () => ls(K('notif'), true) !== false;
    const unduhBtn = (o, c) => `<button class="xbt ${c === 'bp' ? 'xbp' : ''}" data-act="unduh" data-id="${o.id}" ${o.file_url ? '' : 'disabled title="Belum ada berkas dilampirkan"'}>&#11015; Unduh Berkas</button>`;
    const stSel = o => `<span class="st-lbl ${o.status === 'selesai' ? 'ok' : o.status === 'revisi' ? 'rv' : ''}">${o.status === 'selesai' ? 'Selesai' : o.status === 'revisi' ? 'Revisi' : 'Dikerjakan'}</span>`;
    const kartu = (o, mine) => `<div class="card tk"><div class="tags"><span>#${idOrd(o)}</span><span class="c">${esc(o.layanan)}</span></div><h4>${esc(o.judul)}</h4><div class="sb">${esc(o.catatan || 'Tanpa catatan')}</div><div class="ib"><div>Honor Penyelesaian<span class="hn">${rp(honorOf(o))}</span></div><div>Tenggat Waktu<span class="dl2 rd">${tgl(o.deadline)}</span></div><div>Sisa Waktu<span class="fl">${sisa(o.deadline)}</span></div></div><div class="acts"><a href="#" data-act="detail" data-id="${o.id}">Lihat Detail &amp; Berkas</a>${mine ? stSel(o) : `<a href="#" class="k" data-act="klaim" data-id="${o.id}">Klaim</a>`}</div></div>`;
    const tugasCard = o => `<div class="card"><div class="hd"><h3>#${idOrd(o)} &bull; ${esc(o.layanan)}</h3><span class="tag amber">&#9201; ${sisa(o.deadline)}</span></div><div class="box"><h4>${esc(o.judul)}</h4><div class="m">Honor <b>${rp(honorOf(o))}</b> &bull; Deadline ${tgl(o.deadline)}</div><div class="m" style="margin-top:8px">Catatan klien: ${esc(o.catatan || 'Tanpa catatan')}</div><div class="st" style="margin-top:12px;flex-wrap:wrap">STATUS:${stSel(o)}<a class="btn" href="#" data-act="unduh" data-id="${o.id}">Unduh Berkas</a><a class="btn" href="#" data-act="detail" data-id="${o.id}">Detail</a><a class="btn" href="#" data-act="chat" data-id="${o.id}">💬 Chat ke Klien</a><a class="btn" href="#" data-act="serah" data-id="${o.id}">Kirim Hasil</a></div></div></div>`;
    async function unduh(path) {
      const { data, error } = await db.storage.from('berkas').createSignedUrl(path, 300);
      if (error) return alert('Gagal membuka berkas: ' + error.message);
      window.open(data.signedUrl, '_blank');
    }
    // ===== Alur revisi: selesai oleh klien / otomatis setelah revisi ke-3 =====
    const MAKS_REVISI = 3;
    const jmlRevisi = o => Math.max(Number(o.jumlah_revisi || 0), (String(o.catatan || '').match(/\[Revisi ke-\d+\]/g) || []).length);
    const diterimaKlien = o => /\[Diterima klien\]/.test(String(o.catatan || ''));
    let LIVE_KAR = null, LIVE_KAR_T = null;
    function pantauPesanan() {
      if (LIVE_KAR || !ME || !db.channel) return;
      const _muat = () => { clearTimeout(LIVE_KAR_T); LIVE_KAR_T = setTimeout(() => muatSemua(true), 400) };
      LIVE_KAR = db.channel('kar-pesanan-' + ME.user.id)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pesanan' }, _muat)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pesanan' }, _muat)
        .subscribe();
      setInterval(() => { if (ME && !document.hidden) muatSemua(true) }, 30000);
    }
    // Tutup popup yang masih terbuka untuk pesanan yang baru diselesaikan klien
    function cekDiterima(lama) {
      MINE.filter(o => o.status === 'selesai' && diterimaKlien(o)).forEach(o => {
        const l = lama.find(x => x.id === o.id); if (!l || diterimaKlien(l)) return;
        if (CH && CH.id === o.id) chatTutup();
        if (SERAH && SERAH.id === o.id) { const m = $('#m-serah'); if (m && !m.hidden) md(); SERAH = null }
        delete RV_D[o.id];
        pushNotif('Klien menyatakan selesai: ' + o.judul); toast('✓ Klien menyatakan pesanan #' + idOrd(o) + ' selesai');
      });
    }
    // Data asli pemesan dari Supabase (fungsi SQL pemesan_tugas)
    async function isiPemesan(list) {
      if (!db.rpc || !list.length) return;
      try {
        const { data, error } = await db.rpc('pemesan_tugas');
        if (error) return console.warn('Data pemesan belum aktif, jalankan data-pemesan.sql:', error.message);
        const peta = new Map((data || []).map(x => [String(x.pesanan_id), x]));
        list.forEach(o => { const x = peta.get(String(o.id)); if (x) { o.nama_pemesan = x.nama; o.kampus = x.kampus; o.jurusan = x.jurusan } });
      } catch (e) { console.warn(e) }
    }
    // ringkasan angka di halaman Bursa Tugas
    function renderStatBursa() {
      const now = Date.now();
      const sp = (pfData().spes || []).map(x => String(x && x.nama || x).trim().toLowerCase()).filter(Boolean);
      const cocok = sp.length ? BURSA.filter(o => sp.some(x => (String(o.layanan || '') + ' ' + String(o.judul || '')).toLowerCase().includes(x))) : BURSA;
      tulis('bs-n', cocok.length); tulis('bs-n-s', sp.length ? 'Dari ' + BURSA.length + ' tugas di bursa' : 'Spesialisasi belum diisi, semua tugas dihitung');
      // total honor karyawan: tugas selesai + yang sedang dikerjakan/revisi
      const punya = MINE.filter(o => ['dikerjakan', 'revisi', 'selesai'].includes(o.status)), sel = punya.filter(o => o.status === 'selesai');
      const total = sumHonor(punya) || 0, tuntas = sumHonor(sel) || 0;
      tulis('bs-honor', rp(total)); tulis('bs-honor-s', 'Selesai ' + rp(tuntas) + ' \u2022 Berjalan ' + rp(total - tuntas) + ' \u2022 Di bursa ' + rp(sumHonor(BURSA) || 0));
      // rata-rata sisa waktu tugas di bursa yang belum lewat tenggat
      const sisaMs = BURSA.filter(o => o.deadline).map(o => new Date(o.deadline) - now), aktif = sisaMs.filter(t => t > 0), lewat = sisaMs.length - aktif.length;
      const rata = aktif.length ? aktif.reduce((a, t) => a + t, 0) / aktif.length : 0;
      tulis('bs-dl', !aktif.length ? '\u2014' : rata >= 864e5 ? (rata / 864e5).toFixed(1) : rata >= 36e5 ? (rata / 36e5).toFixed(1) : Math.max(1, Math.round(rata / 6e4)));
      tulis('bs-dl-u', !aktif.length ? '' : rata >= 864e5 ? 'Hari Lagi' : rata >= 36e5 ? 'Jam Lagi' : 'Menit Lagi');
      tulis('bs-dl-s', (aktif.length ? 'Dari ' + aktif.length + ' tugas di bursa' : 'Belum ada tugas di bursa') + (lewat ? ' \u2022 ' + lewat + ' lewat tenggat' : ''));
    }
    function renderBursa() {
      const kartuAman = o => { try { return kartu(o, false) } catch (e) { console.error('kartu', o && o.id, e); return `<div class="card tk"><h4>${esc((o && o.judul) || 'Tugas')}</h4><div class="acts"><a href="#" class="k" data-act="klaim" data-id="${esc(o && o.id)}">Klaim</a></div></div>` } };
      $('#bursa').innerHTML = BURSA.length ? BURSA.map(kartuAman).join('') : kosong('Belum ada tugas di bursa.' + (BURSA_LAIN > 0 ? ' Ada ' + BURSA_LAIN + ' tugas yang dipilih klien untuk karyawan lain.' : ''));
    }
    let URUT_MUAT = 0, BURSA_LAIN = 0;
    async function muatSemua(quiet) {
      if (!ME) return; await muatBagiKar(); const urut = ++URUT_MUAT, uid = ME.user.id;
      if (!quiet) { $('#bursa').textContent = 'Memuat…'; $('#tugasku').textContent = 'Memuat…' }
      const [b, m] = await Promise.all([
        db.from('pesanan').select('*').is('spesialis_id', null).eq('status', 'menunggu').order('deadline'),
        db.from('pesanan').select('*').eq('spesialis_id', ME.user.id).order('deadline')]);
      if (!ME || ME.user.id !== uid || urut !== URUT_MUAT) return;
      if (b.error || m.error) { const msg = 'Gagal memuat: ' + (b.error || m.error).message; $('#bursa').textContent = msg; $('#tugasku').textContent = msg; if (!quiet) toast(msg); return }
      const lama = MINE; BURSA = (b.data || []).filter(x => !x.spesialis_pilih_id || x.spesialis_pilih_id === ME.user.id); MINE = m.data || [];
      BURSA_LAIN = (b.data || []).length - BURSA.length;
      await isiPemesan(MINE);
      if (!ME || ME.user.id !== uid || urut !== URUT_MUAT) return;
      if (!prevIds && BURSA.length) pushNotif(BURSA.length + ' tugas tersedia di bursa', true);
      if (prevIds && quiet && notifOn() && ls(K('ck:c2'), true) !== false) { const baru = BURSA.filter(o => !prevIds.has(o.id)); if (baru.length) pushNotif(baru.length + ' tugas baru masuk di bursa') }
      prevIds = new Set(BURSA.map(o => o.id));
      renderAll();
      cekDiterima(lama); pantauPesanan();
    }
    function renderAll() {
      fotoTampil();
      if (!PF_OK) MAXK = Number(pfData().kuota) || 5;
      REVISI = MINE.filter(o => o.status === 'revisi');
      { const rid = new Set(REVISI.map(o => o.id)); if (seenRev === null) { if (rid.size) pushNotif(rid.size + ' tiket revisi memerlukan tindakan', true) } else REVISI.filter(o => !seenRev.has(o.id)).forEach(o => pushNotif('Revisi baru: ' + o.judul)); seenRev = rid }
      SELESAI = MINE.filter(o => o.status === 'selesai').sort((x, y) => new Date(y.deadline) - new Date(x.deadline));
      AKTIF = MINE.filter(o => o.status !== 'selesai' && o.status !== 'revisi');
      const used = AKTIF.length + REVISI.length, nama = ME.prof.nama || ME.prof.kode || 'Karyawan';
      // nav badges
      const nb = (id, n, t) => { const e = document.getElementById('nb-' + id); if (e) { e.textContent = t; e.style.display = n ? '' : 'none' } };
      nb('bursa', BURSA.length, BURSA.length + ' Baru'); nb('tugas', AKTIF.length, AKTIF.length + ' Aktif'); nb('revisi', REVISI.length, REVISI.length + ' Butuh Respon'); tkInfo();
      renderBursa();
      // ringkasan
      tulis('rk-av', nama.split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase()); tulis('rk-nama', nama);
      tulis('rk-kuota', used + '/' + MAXK + ' Tugas'); tulis('rk-n-aktif', AKTIF.length); tulis('rk-n-revisi', REVISI.length); tulis('rk-n-selesai', SELESAI.length);
      tulis('rk-sisa', AKTIF.length ? '⏱ Terdekat: ' + sisa(AKTIF[0].deadline) : '⏱ Tidak ada tugas');
      $('#rk-aktif').innerHTML = AKTIF.length ? AKTIF.slice(0, 2).map(o => `<div class="xin"><div class="xr xsb xw"><span class="xb xbb">#${idOrd(o)}</span><button data-act="detail" data-id="${o.id}">📋 Detail</button></div><h3 style="margin-top:8px">${esc(o.judul)}</h3><small>${esc(o.layanan)} • <b class="xgr">${rp(honorOf(o))}</b> • Deadline ${tgl(o.deadline)}</small><div class="xrowb">${unduhBtn(o)}<button data-act="chat" data-id="${o.id}">💬 Chat ke Klien</button><button class="xbp" data-act="serah" data-id="${o.id}">Kirim Hasil</button></div></div>`).join('') + (AKTIF.length > 2 ? `<div class="xin"><button data-act="go" data-p="tugas" style="width:100%">Lihat ${AKTIF.length - 2} tugas lainnya ›</button></div>` : '') : '<div class="xin"><small>Belum ada tugas aktif. Ambil tugas dari Bursa Tugas Masuk.</small><div class="xrowb"><button class="xbp" data-act="go" data-p="bursa">Buka Bursa Tugas</button></div></div>';
      tulis('rk-rev-b', REVISI.length + ' Tiket');
      $('#rk-revisi').innerHTML = REVISI.length ? REVISI.map(o => `<div class="xin"><small class="xrd"><b>#${idOrd(o)}</b></small><p style="margin:6px 0"><b>${esc(o.judul)}</b></p><small>${esc(o.catatan || 'Tanpa catatan')}</small><div class="xrowb"><button data-act="unduh" data-id="${o.id}" ${o.file_url ? '' : 'disabled title="Belum ada berkas dilampirkan"'}>📄 Unduh Berkas</button><button data-act="chat" data-id="${o.id}">💬 Chat ke Klien</button><button class="xbg" data-act="serah" data-id="${o.id}">Tinjau &amp; Kirim Revisi</button></div></div>`).join('') : '<div class="xin"><small>Tidak ada permintaan revisi saat ini.</small></div>';
      tulis('rk-lihat', 'Lihat Semua (' + SELESAI.length + ') ›');
      $('#rk-riwayat').innerHTML = SELESAI.length ? SELESAI.slice(0, 3).map(o => `<hr><div class="xr xsb"><div><b>#${idOrd(o)} • ${esc(o.judul)}</b><br><small>${esc(o.layanan)} • ${tgl(o.deadline)}</small></div><div style="text-align:right"><small class="xgr"><b>✓ Selesai</b></small><br><b>${rp(honorOf(o))}</b></div></div>`).join('') : '<hr><small>Belum ada tugas yang selesai.</small>';
      // bursa
      renderStatBursa();
      $('#tugasku').innerHTML = MINE.length ? MINE.map(o => kartu(o, true)).join('') : kosong('Belum ada tugas yang Anda ambil.');
      tulis('bs-kuota-h', 'Status Kuota Beban Kerja Anda: ' + used + ' dari ' + MAXK + ' Kuota Terisi');
      tulis('bs-kuota-s', used < MAXK ? 'Anda masih bisa mengambil maksimal ' + (MAXK - used) + ' tugas baru.' : 'Kuota penuh. Selesaikan tugas aktif dulu.'); tulis('bs-slot', 'Tersedia ' + Math.max(0, MAXK - used) + ' Slot');
      $('#sw-notif').classList.toggle('off', !notifOn());
      // tugas aktif
      tulis('tg-badge', '' + AKTIF.length + ' Tugas Aktif' + (used < MAXK ? ' (Kapasitas Longgar)' : ' (Kuota Penuh)')); tulis('tg-honor', rp(sumHonor(AKTIF))); tulis('tg-selesai', SELESAI.length);
      renderLain();
      $('#tg-list').innerHTML = AKTIF.length ? AKTIF.map(tugasCard).join('') : kosong('Belum ada tugas aktif. Klaim tugas dari Bursa Tugas Masuk.');
    }
    const muatBursa = muatSemua, muatTugasku = muatSemua;
    async function klaim(id, btn) {
      if (AKTIF.length + REVISI.length >= MAXK) return alert('Kuota penuh (' + MAXK + ' tugas). Selesaikan tugas aktif dulu.');
      btn.disabled = true;
      const { data, error } = await db.from('pesanan').update({ spesialis_id: ME.user.id, status: 'dikerjakan' }).eq('id', id).is('spesialis_id', null).select('id');
      if (error || !data || !data.length) alert('Tugas sudah diambil orang lain atau gagal diklaim.' + (error ? ' ' + error.message : '')); else toast('✓ Tugas berhasil diklaim');
      muatSemua();
    }
    function detail(o) {
      if (!o) return;
      const row = (k, v) => `<div class="xr xsb" style="padding:6px 0"><small>${k}</small><b style="text-align:right">${v}</b></div>`;
      tulis('dt-title', 'Detail Tugas'); $('#dt-body').innerHTML = row('ID Tugas', '#' + idOrd(o)) + row('Layanan', esc(o.layanan)) + row('Judul', esc(o.judul)) + row('Status', esc(o.status)) + row('Tenggat', tgl(o.deadline)) + row('Sisa Waktu', sisa(o.deadline)) + row('Tagihan Klien', rp(o.harga != null ? Number(o.harga) : null)) + row('Honor Anda (' + persenOf(o) + '%)', rp(honorOf(o))) + '<div class="xin"><small>Catatan klien:</small><br>' + esc(o.catatan || 'Tanpa catatan') + '</div><div class="xrowb">' + unduhBtn(o, 'bp') + '</div>';
      md('detail');
    }
    let CH = null, CH_CH = null;
    const chJam = d => new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    function chTambah(m) {
      const box = $('#ch-list'); if (!box || box.querySelector('[data-mid="' + m.id + '"]')) return;
      const me = m.pengirim_id === ME.user.id;
      const el = document.createElement('div'); el.dataset.mid = m.id;
      el.style.cssText = 'max-width:85%;padding:8px 12px;border-radius:12px;white-space:pre-wrap;word-break:break-word;' + (me ? 'align-self:flex-end;background:#dbeafe' : 'align-self:flex-start;background:#f1f5f9');
      el.innerHTML = '<small style="font-weight:600">' + (me ? 'Anda' : 'Klien / Admin') + '</small><br>' + chIsi(String(m.isi)) + '<br><small style="opacity:.6">' + chJam(m.dibuat) + '</small>';
      box.appendChild(el); box.scrollTop = box.scrollHeight; chGambar(box);
    }
    // Penanda berkas: [[berkas:path|nama]] = bucket hasil-kerja (tim), [[klien:path|nama]] = bucket berkas (klien)
    const chGb = n => /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(n || '');
    function chIsi(t) {
      let h = '', i = 0, m; const re = /\[\[(berkas|klien):([^|\]]+)\|([^\]]*)\]\]/g;
      while ((m = re.exec(t))) {
        const bk = m[1] === 'klien' ? 'berkas' : 'hasil-kerja', nm = m[3] || 'Berkas';
        h += esc(t.slice(i, m.index)) + (chGb(nm) ? '<img data-bk="' + bk + '" data-path="' + esc(m[2]) + '" alt="' + esc(nm) + '" style="display:block;max-width:100%;max-height:220px;border-radius:10px;margin:6px 0;cursor:pointer;background:#e2e8f0;min-height:48px">' : '<button type="button" data-bk="' + bk + '" data-path="' + esc(m[2]) + '" style="display:inline-block;margin:4px 0;padding:6px 10px;border:1px solid #93c5fd;border-radius:8px;background:#eff6ff;color:#1d4ed8;font:inherit;font-size:13px;cursor:pointer">&#11015; ' + esc(nm) + '</button>');
        i = m.index + m[0].length;
      }
      return h + esc(t.slice(i));
    }
    async function chUrl(bk, path) { const r = await db.storage.from(bk).createSignedUrl(path, 3600); if (r.error) throw r.error; return r.data.signedUrl }
    async function chGambar(box) {
      for (const im of box.querySelectorAll('img[data-path]:not([src])')) {
        try { const u = await chUrl(im.dataset.bk, im.dataset.path); im.addEventListener('load', () => { box.scrollTop = box.scrollHeight }, { once: true }); im.src = u } catch (e) { im.replaceWith(document.createTextNode('🖼 ' + (im.alt || 'gambar') + ' (gagal dimuat)')) }
      }
    }
    document.addEventListener('click', async e => {
      const t = e.target.closest('#ch-list [data-path]'); if (!t) return;
      const w = window.open('', '_blank');
      try { const u = await chUrl(t.dataset.bk, t.dataset.path); if (w) w.location = u; else location.href = u } catch (x) { if (w) w.close(); toast('Gagal membuka berkas: ' + x.message) }
    });
    async function chatLampir(f) {
      if (!f || !CH) return;
      if (!(/^image\//.test(f.type) || f.type === 'application/pdf' || chGb(f.name) || /\.pdf$/i.test(f.name))) return toast('Hanya foto/gambar atau PDF yang bisa dikirim.');
      if (f.size > 25 * 1024 * 1024) return toast('Ukuran berkas maksimal 25 MB.');
      const b = $('#ch-at'); b.disabled = true; toast('Mengunggah ' + f.name + '...');
      try {
        const path = CH.id + '/chat-' + Date.now() + '-' + f.name.replace(/[^\w.\-]+/g, '_');
        const up = await db.storage.from('hasil-kerja').upload(path, f);
        if (up.error) return toast('Gagal mengunggah: ' + up.error.message);
        const { data, error } = await db.from('pesan').insert({ pesanan_id: CH.id, pengirim_id: ME.user.id, isi: '[[berkas:' + path + '|' + f.name.replace(/[\]|]/g, '_') + ']]' }).select('id,pengirim_id,isi,dibuat').single();
        if (error) { db.storage.from('hasil-kerja').remove([path]).catch(() => { }); return toast('Gagal mengirim: ' + error.message) }
        const e0 = $('#ch-list small'); if (e0 && e0.textContent === 'Belum ada pesan.') e0.remove(); chTambah(data);
      } finally { b.disabled = !!(CH && diterimaKlien(CH)) }
    }
    async function chatBuka(o) {
      if (!o) return; CH = o; tulis('ch-title', 'Chat ke Klien #' + idOrd(o) + ' • ' + o.judul);
      const kosongkan = diterimaKlien(o); $('#ch-in').disabled = $('#ch-go').disabled = $('#ch-at').disabled = kosongkan;
      if (kosongkan) { $('#ch-list').innerHTML = ''; md('chat'); return } // sudah diselesaikan klien: chat tampil kosong
      $('#ch-list').innerHTML = '<small>Memuat percakapan...</small>'; md('chat');
      const { data, error } = await db.from('pesan').select('id,pengirim_id,isi,dibuat').eq('pesanan_id', o.id).order('dibuat', { ascending: true });
      $('#ch-list').innerHTML = '';
      if (error) { $('#ch-list').innerHTML = '<small>Gagal memuat: ' + esc(error.message) + '</small>'; return }
      if (!data.length) $('#ch-list').innerHTML = '<small>Belum ada pesan.</small>';
      else data.forEach(chTambah);
      if (CH_CH) { try { db.removeChannel(CH_CH) } catch (e) { } }
      CH_CH = db.channel('pesan-' + o.id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pesan', filter: 'pesanan_id=eq.' + o.id }, p => { const e0 = $('#ch-list small'); if (e0 && e0.textContent === 'Belum ada pesan.') e0.remove(); chTambah(p.new) }).subscribe();
    }
    function chatTutup() { if (CH_CH) { try { db.removeChannel(CH_CH) } catch (e) { } CH_CH = null } CH = null; md() }
    async function chatKirim() {
      const inp = $('#ch-in'), t = inp.value.trim(); if (!t || !CH) return;
      const b = $('#ch-go'); b.disabled = true;
      const { data, error } = await db.from('pesan').insert({ pesanan_id: CH.id, pengirim_id: ME.user.id, isi: t }).select('id,pengirim_id,isi,dibuat').single();
      b.disabled = false;
      if (error) return toast('Gagal mengirim: ' + error.message);
      inp.value = ''; const e0 = $('#ch-list small'); if (e0 && e0.textContent === 'Belum ada pesan.') e0.remove(); chTambah(data);
    }
    function bukaSerah(o) {
      if (!o) return; SERAH = o;
      $('#sr-info').innerHTML = '<b style="color:var(--pri)">#' + idOrd(o) + '</b> • ' + esc(o.judul);
      document.querySelectorAll('.sr-c').forEach(c => c.checked = false); $('#sr-ring').value = ''; $('#sr-file').value = ''; $('#sr-err').style.display = 'none';
      md('serah');
    }
    // ubah status jadi selesai; pakai fungsi SQL, cadangan update langsung bila SQL belum dijalankan
    async function tandaiSelesai(id) {
      const r = await db.rpc('selesaikan_tugas', { p_id: String(id) });
      if (!r.error) return '';
      if (!/PGRST202|42883/.test(r.error.code || '') && !/could not find the function/i.test(r.error.message || '')) return r.error.message;
      const u = await db.from('pesanan').update({ status: 'selesai' }).eq('id', id).eq('spesialis_id', ME.user.id).select('id');
      return u.error ? u.error.message : u.data && u.data.length ? '' : 'jalankan eduservice-karyawan.sql di Supabase';
    }
    async function kirimHasil(dir) {
      const err = $('#sr-err'), say = m => { if (dir) toast(m); else { err.textContent = m; err.style.display = 'block' } };
      if (!SERAH) return;
      if (!dir && [...document.querySelectorAll('.sr-c')].some(c => !c.checked)) return say('Centang semua verifikasi kepatuhan mutu dulu.');
      const f = dir ? dir.file : $('#sr-file').files[0], btn = dir ? dir.btn : $('#sr-ok'), ringTxt = dir ? (dir.ring || '').trim() : $('#sr-ring').value.trim(); if (btn) btn.disabled = true;
      if (!dir && !f) { if (btn) btn.disabled = false; return say('Pilih berkas hasil tugas dulu.') }
      const terkirim = []; // berkas yang diunggah, ikut ditempel ke chat klien
      try {
        if (f) {
          if (f.size > 25 * 1024 * 1024) return say('Ukuran berkas maksimal 25 MB.');
          const path = SERAH.id + '/' + Date.now() + '-' + f.name.replace(/[^\w.\-]+/g, '_');
          const up = await db.storage.from('hasil-kerja').upload(path, f);
          if (up.error) return say('Gagal mengunggah berkas: ' + up.error.message);
          const rec = await db.from('hasil_kerja').insert({ pesanan_id: SERAH.id, nama_file: f.name, path: path });
          if (rec.error) return say('Berkas terunggah tapi gagal dicatat: ' + rec.error.message);
          terkirim.push({ path: path, nama: f.name });
        }
        {
          const lm = (RV_D[SERAH.id] || {}).lamp;
          if (lm) {
            const lp = SERAH.id + '/' + Date.now() + '-lampiran-' + lm.name.replace(/[^\w.\-]+/g, '_');
            const lu = await db.storage.from('hasil-kerja').upload(lp, lm);
            if (lu.error) return say('Gagal mengunggah lampiran: ' + lu.error.message);
            const lr = await db.from('hasil_kerja').insert({ pesanan_id: SERAH.id, nama_file: lm.name, path: lp });
            if (lr.error) return say('Lampiran terunggah tapi gagal dicatat: ' + lr.error.message);
            terkirim.push({ path: lp, nama: lm.name });
          }
        }
        const gagal = await tandaiSelesai(SERAH.id);
        if (gagal) return say('Berkas terkirim, tapi status belum berubah: ' + gagal);
        if (SERAH.status === 'revisi') { const L = ls(K('revlog'), []); L.unshift({ id: SERAH.id, ord: idOrd(SERAH), judul: SERAH.judul, layanan: SERAH.layanan, ring: ringTxt, tgl: new Date().toISOString(), mhs: rvNama(SERAH), sub: rvSub(SERAH), mulai: SERAH.updated_at || null, tepat: SERAH.deadline ? Date.now() <= new Date(SERAH.deadline).getTime() : null }); lsSet(K('revlog'), L.slice(0, 100)) }
        try {
          const ring = ringTxt;
          // Format [[berkas:path|nama]] dibaca website klien dan diubah jadi tombol unduh di dalam chat
          const ke = jmlRevisi(SERAH), isi = (SERAH.status === 'revisi' ? '✅ Hasil revisi' + (ke ? ' ke-' + ke : '') + ' sudah dikirim tutor.' + (ke >= MAKS_REVISI ? '\nJatah ' + MAKS_REVISI + ' kali revisi sudah terpakai, pesanan otomatis selesai.' : '') : '✅ Pesanan selesai dikerjakan.') + (ring ? '\nRingkasan perbaikan: ' + ring : '') + (terkirim.length ? '\nBerkas hasil (klik untuk mengunduh):' + terkirim.map(x => '\n[[berkas:' + x.path + '|' + x.nama.replace(/[\[\]|]/g, '_') + ']]').join('') : '');
          const pr = await db.from('pesan').insert({ pesanan_id: SERAH.id, pengirim_id: ME.user.id, isi: isi });
          if (pr.error) { console.warn('Pesan otomatis gagal:', pr.error.message); terkirim.gagal = pr.error.message; }
        } catch (e) { console.warn(e) }
        const tamat = SERAH.status === 'revisi' && jmlRevisi(SERAH) >= MAKS_REVISI; delete RV_D[SERAH.id]; md(); toast(terkirim.gagal ? 'Hasil terkirim, tapi pesan ke chat klien gagal: ' + terkirim.gagal : tamat ? '✓ Revisi ke-' + MAKS_REVISI + ' terkirim, pesanan otomatis selesai' : '✓ Hasil terkirim ke chat klien, tugas ditandai selesai'); muatSemua();
      } finally { if (btn) btn.disabled = false }
    }
    function togNotif() { const on = !notifOn(); lsSet(K('notif'), on); if (on && window.Notification && Notification.permission === 'default') Notification.requestPermission(); $('#sw-notif').classList.toggle('off', !on); toast(on ? '⚡ Notifikasi instan aktif' : 'Notifikasi instan dimatikan') }
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const o = [...BURSA, ...MINE].find(x => String(x.id) === String(b.dataset.id));
      const A = {
        detail: () => detail(o), chat: () => chatBuka(o), serah: () => bukaSerah(o), unduh: () => o && o.file_url && unduh(o.file_url), klaim: () => klaim(b.dataset.id, b), go: () => go(b.dataset.p), aturan: () => md('klaim'), notif: togNotif,
        rvcatatan: () => o && dl('catatan-revisi-' + idOrd(o) + '.txt', 'Tiket #REV-' + idOrd(o).replace('EDU-ORD-', '') + '\nPesanan : #' + idOrd(o) + '\nJudul   : ' + o.judul + '\nLayanan : ' + (o.layanan || '-') + '\nTenggat : ' + tgl(o.deadline) + '\n\nCatatan Revisi dari Klien / Instruksi Dosen:\n' + (o.catatan || '-') + '\n'),
        rvfile: () => { const i = document.getElementById('rvf-' + b.dataset.id); if (i) i.click() }, rvlamp: () => { const i = document.getElementById('rvl-' + b.dataset.id); if (i) i.click() },
        rvhapus: () => { const d = RV_D[b.dataset.id]; if (d) delete d.file; renderRevisi(true) }, rvkirim: () => rvKirim(o, b)
      };
      if (A[b.dataset.act]) A[b.dataset.act]();
    });
    setInterval(() => { if (ME) muatSemua(true) }, 15000); // cadangan bila realtime tidak aktif
    // Wajib login ulang setiap file dibuka: hapus token sesi lama yang mungkin tersimpan di browser
    try { Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k)); Object.keys(sessionStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => sessionStorage.removeItem(k)) } catch (e) { console.warn(e) }
    try { const n = document.getElementById('nik'), w = document.getElementById('pw'); if (n) n.value = ''; if (w) w.value = '' } catch (e) { }
    // Cegah autofill browser mengisi NIK/sandi: kosongkan bila bukan diketik pengguna
    (function () {
      const n = document.getElementById('nik'), w = document.getElementById('pw'); let typed = false;
      [n, w].forEach(el => el && ['keydown', 'paste'].forEach(ev => el.addEventListener(ev, () => { typed = true })));
      const clr = () => { if (!typed) { [n, w].forEach(el => { if (el && document.activeElement !== el) el.value = '' }) } };
      [150, 500, 1200, 2500].forEach(t => setTimeout(clr, t));
      window.addEventListener('pageshow', () => { typed = false; clr() });
    })();

    // ===== helper penyimpanan lokal per akun =====
    let DS = {}, _dsErr = false; const kk = k => k.replace(/^eduk:[^:]*:/, '');
    const ls = (k, d) => { const n = kk(k); if (n in DS) return DS[n]; try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch (e) { return d } };
    const lsSet = (k, v) => {
      const n = kk(k); DS[n] = v; try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { console.warn(e) } if (!ME) return;
      db.from('karyawan_data').upsert({ user_id: ME.user.id, kunci: n, nilai: v, updated_at: new Date().toISOString() }, { onConflict: 'user_id,kunci' })
        .then(r => { if (r && r.error && !_dsErr) { _dsErr = true; toast('Gagal simpan ke server: ' + r.error.message) } }, () => { })
    };
    async function muatDS() {
      DS = {}; if (!ME) return;
      const { data, error } = await db.from('karyawan_data').select('kunci,nilai').eq('user_id', ME.user.id);
      if (error) { toast('Data tersimpan belum bisa dimuat. Jalankan SQL Supabase dulu.'); return }
      (data || []).forEach(r => { DS[r.kunci] = r.nilai });
      const pre = K('');
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(pre) && !(kk(k) in DS)) { try { lsSet(k, JSON.parse(localStorage.getItem(k))) } catch (e) { console.warn(e) } } }
    }
    const K = k => 'eduk:' + (ME ? ME.user.id : '') + ':' + k;
    const lsB = k => ls(K(k), true);
    const hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const tglPendek = d => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    const tglPanjang = d => d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    function dl(nama, isi, mime) { const u = isi instanceof Blob ? URL.createObjectURL(isi) : URL.createObjectURL(new Blob([isi], { type: mime || 'text/plain;charset=utf-8' })); const a = document.createElement('a'); a.href = u; a.download = nama; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000) }
    function info(judul, html) { tulis('dt-title', judul); $('#dt-body').innerHTML = html; md('detail') }
    const csvCell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';

    // ===== REVISI =====
    setInterval(() => {
      const e = $('#cd'); if (!e) return;
      const ds = (typeof REVISI !== 'undefined' ? REVISI : []).filter(o => o.deadline).map(o => new Date(o.deadline) - Date.now());
      if (!ds.length) { e.textContent = '3 Jam'; return }
      const t = Math.max(0, Math.floor(Math.min(...ds) / 1000));
      e.textContent = [Math.floor(t / 3600), Math.floor(t % 3600 / 60), t % 60].map(x => String(x).padStart(2, '0')).join(':');
    }, 1000);
    const RV_D = {}; let RV_SIG = '';
    const rvNama = o => o.nama_pemesan || o.nama_klien || o.nama_pelanggan || o.nama_mahasiswa || o.pemesan || o.klien || '';
    const rvSub = o => [o.jurusan || o.prodi || '', o.kampus || o.universitas || ''].filter(Boolean).join(' \u2022 ');
    const rvIni = n => (n || 'P').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
    const rvUkuran = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
    const rvHari = d => { if (!d) return '-'; const x = new Date(d), t = new Date(), dd = Math.round((new Date(x.getFullYear(), x.getMonth(), x.getDate()) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); return (dd === 0 ? 'Hari ini' : dd === 1 ? 'Besok' : dd === -1 ? 'Kemarin' : x.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })) + ', ' + x.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).replace('.', ':') };
    const rvRel = d => { const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 6e4)); return m < 60 ? m + ' menit yang lalu' : m < 1440 ? Math.floor(m / 60) + ' jam yang lalu' : Math.floor(m / 1440) + ' hari yang lalu' };
    const rvDur = ms => { const m = Math.max(1, Math.round(ms / 6e4)), h = Math.floor(m / 60); return h >= 24 ? Math.floor(h / 24) + ' Hari ' + (h % 24) + ' Jam' : h ? h + ' Jam ' + (m % 60) + ' Menit' : m + ' Menit' };
    const rvPri = o => { if (!o.deadline) return ['Prioritas Normal', 'n']; const h = (new Date(o.deadline) - Date.now()) / 36e5; return h <= 24 ? ['Prioritas Tinggi', ''] : h <= 72 ? ['Prioritas Sedang', 'm'] : ['Prioritas Normal', 'n'] };
    const RVI = { chat: '<path d="M4 4h16v12H8l-4 4zM8 9h8"/>', dl: '<path d="M12 3v12M7 11l5 5 5-5M5 21h14"/>', play: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m10 8 6 4-6 4z"/>', send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>', shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4"/>', up: '<path d="M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1 0 9M12 12v7M9 14l3-3 3 3"/>', ref: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>', clk: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>', chk: '<path d="M4 4h16v14H8l-4 4z"/><path d="m9 10 2 2 4-4"/>' };
    const rvSvg = (k, w) => '<svg width="' + (w || 16) + '" height="' + (w || 16) + '" viewBox="0 0 24 24">' + RVI[k] + '</svg>';
    function rvTiket(o) {
      const d = RV_D[o.id] || {}, nm = rvNama(o), sub = rvSub(o) || o.layanan || '', ppt = /ppt|slide|presentasi/i.test(o.layanan || '');
      const ex = String(o.file_url || '').split('?')[0].split('.').pop().toLowerCase(), ext = /^[a-z0-9]{2,5}$/.test(ex) ? ex : 'file';
      const pr = rvPri(o), diaj = o.updated_at ? 'Diajukan ' + rvHari(o.updated_at) + ' (' + rvRel(o.updated_at) + ')' : 'Pesanan dibuat ' + rvHari(o.dibuat || o.deadline);
      const rev = o.jumlah_revisi == null ? '' : '<span class="urg k">Revisi ke-' + ((o.jumlah_revisi || 0) + 1) + ' dari ' + (o.maks_revisi || 3) + '</span>';
      const fileRow = d.file ? `<div class="fc"><div class="ic">${rvSvg('play')}</div><div class="nm"><b>${esc(d.file.name)}</b>${rvUkuran(d.file.size)} \u2022 Siap Dikirim</div><button type="button" title="Ganti berkas" data-act="rvfile" data-id="${o.id}">${rvSvg('ref', 14)}</button><button type="button" class="x" title="Hapus berkas" data-act="rvhapus" data-id="${o.id}">${rvSvg('x', 14)}</button></div>` : `<button type="button" class="pil" data-act="rvfile" data-id="${o.id}">${rvSvg('up')}Pilih Berkas Hasil Revisi (Wajib)</button>`;
      return `<div class="card tkt"><div class="tkh"><div><h3>Tiket #REV-${idOrd(o).replace('EDU-ORD-', '')} <span class="mono">Pesanan #${idOrd(o)}</span></h3><div class="pills"><span class="urg ${pr[1]}">${rvSvg('bolt', 12)}${pr[0]} \u2022 Tenggat${ppt ? ' Presentasi' : ''}: ${rvHari(o.deadline)}</span>${rev}</div></div><div class="when">${rvSvg('clk')}<span>${diaj}</span></div></div>
<div class="tkb"><div><div class="pem"><div class="av">${esc(rvIni(nm))}</div><div><small>PEMESAN</small><b>${esc(nm || 'Pemesan')}</b><span>${esc(sub)}</span></div></div>
<div class="fk">FOKUS PERMINTAAN REVISI</div><h3 class="t">${esc(o.judul)}</h3>
<div class="nh">${rvSvg('chat', 17)}<span>Catatan Revisi dari Klien / Instruksi Dosen Matkul</span><em>${esc(o.layanan || '')}</em></div>
<div class="qt">${esc(o.catatan || 'Tanpa catatan')}</div>
<div style="display:flex;justify-content:flex-end;margin:6px 0 10px"><button type="button" data-act="chat" data-id="${o.id}" style="background:#2563eb;color:#fff;border:0;border-radius:8px;padding:5px 12px;font:inherit;font-size:12px;font-weight:700;cursor:pointer">↩ Balas</button></div>
<button type="button" class="dlb" data-act="rvcatatan" data-id="${o.id}">${rvSvg('dl')}Unduh Catatan Revisi &amp; Feedback (.txt)</button>
${o.file_url ? `<button type="button" class="dl2" data-act="unduh" data-id="${o.id}">${rvSvg('play', 14)}Buka File Draf ${ppt ? 'PPT ' : ''}Asli (.${esc(ext)})</button>` : `<div class="dl2 off">${rvSvg('play', 14)}Belum ada file draf asli dilampirkan</div>`}
<div class="vf"><div class="ic">${rvSvg('chk', 17)}</div><div class="tx2"><b>Verifikasi Kualitas ${ppt ? 'Desain Slide &amp; ' : 'Hasil &amp; '}Konten Materi</b><small>Sesuai panduan matkul &amp; instruksi dosen. 3 butir kepatuhan mutu dicentang saat kirim.</small></div><span class="ok">Wajib Diverifikasi</span></div></div>
<div class="fm"><div class="ft"><div class="ic">${rvSvg('up', 18)}</div><h5>Unggah Hasil Revisi Cepat</h5><small>FORM LANGSUNG</small></div>
<div class="lb">Ringkasan Tindakan Perbaikan Konsultan</div><textarea class="tx" data-rv="ring" data-id="${o.id}" placeholder="Tuliskan perbaikan yang sudah dilakukan...">${esc(d.ring || '')}</textarea>
<div class="lb">Berkas Dokumen Hasil Revisi</div>${fileRow}
<div class="up2" data-act="rvlamp" data-id="${o.id}">${rvSvg('up', 18)}<b>${d.lamp ? esc(d.lamp.name) : 'Unggah Berkas Lampiran Tambahan (Opsional)'}</b>${d.lamp ? rvUkuran(d.lamp.size) + ' \u2022 ketuk untuk ganti' : 'File PDF Handout Slide &amp; Asset Icon (.zip) (Maks 25MB)'}</div>
<button type="button" class="go" data-act="rvkirim" data-id="${o.id}">${rvSvg('send', 15)}Kirim Berkas Hasil Revisi ke Klien</button>
<div class="nt">${rvSvg('shield', 14)}<span>Otomatis mencatat log kepatuhan garansi pada rekam audit</span></div>
<input type="file" hidden id="rvf-${o.id}" data-rvf="${o.id}"><input type="file" hidden id="rvl-${o.id}" data-rvl="${o.id}"></div></div></div>`;
    }
    function rvKirim(o, btn) {
      if (!o) return; const d = RV_D[o.id] || {};
      if (!(d.ring || '').trim()) return toast('Isi ringkasan tindakan perbaikan dulu.');
      if (!d.file) return toast('Pilih berkas dokumen hasil revisi dulu.');
      SERAH = o; kirimHasil({ ring: d.ring.trim(), file: d.file, btn });
    }
    document.addEventListener('change', e => {
      const t = e.target; if (!t || !t.dataset) return; const id = t.dataset.rvf || t.dataset.rvl; if (!id) return;
      const f = t.files && t.files[0]; t.value = ''; if (!f) return;
      if (f.size > 25 * 1024 * 1024) return toast('Ukuran berkas maksimal 25 MB.');
      const d = RV_D[id] || (RV_D[id] = {}); if (t.dataset.rvf) d.file = f; else d.lamp = f; renderRevisi(true);
    });
    document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.rv === 'ring') (RV_D[t.dataset.id] || (RV_D[t.dataset.id] = {})).ring = t.value });
    function renderRevisi(force) {
      tulis('rv-badge', REVISI.length ? REVISI.length + ' Tiket Memerlukan Tindakan Segera' : 'Tidak Ada Tiket Revisi');
      const sig = REVISI.map(o => [o.id, o.deadline, o.jumlah_revisi, (o.catatan || '').length, rvNama(o), rvSub(o)].join('|')).join(',');
      if (force === true || sig !== RV_SIG) {
        RV_SIG = sig;
        $('#rv-list').innerHTML = REVISI.length ? REVISI.map(rvTiket).join('') : kosong('Tidak ada permintaan revisi saat ini. Tiket muncul di sini ketika status pesanan diubah menjadi "revisi".');
      }
      const L = ls(K('revlog'), []), on = L.filter(x => x.tepat != null), pct = on.length ? Math.round(on.filter(x => x.tepat).length / on.length * 100) : null;
      tulis('rv-hist-b', !L.length ? '0 Tiket' : pct == null ? L.length + ' Tiket' : pct + '% On-Time Delivery');
      $('#rv-hist').innerHTML = L.length ? L.map(x => `<div class="tr"><div><b>#REV-${esc(x.ord.replace('EDU-ORD-', ''))}</b><span class="mo">${esc(x.ord)}</span></div><div><b>${esc(rvNama(MINE.find(o => o.id === x.id) || {}) || x.mhs || '-')}</b><small>${esc(rvSub(MINE.find(o => o.id === x.id) || {}) || x.sub || x.layanan || '')}</small></div><div><b>${esc(x.judul)}</b><small>${esc(x.layanan)}${x.ring ? ' \u2022 ' + esc(String(x.ring).slice(0, 70)) : ''}</small></div><div><span class="wk">${rvSvg('ok', 13)}${x.mulai ? rvDur(new Date(x.tgl) - new Date(x.mulai)) : tgl(x.tgl)}</span><small>${x.tepat == null ? tgl(x.tgl) : x.tepat ? 'SLA Tercapai' : 'SLA Terlewat'}</small></div><div><span class="ac">Terkirim ke Klien</span></div><div><span class="rt3">\u2014</span></div></div>`).join('') : '<div class="tr"><small>Belum ada revisi yang dikirim.</small></div>';
    }

    // ===== RIWAYAT =====
    let RWP = 1; const RWN = 5;
    function rwData() {
      const q = ($('#rw-q').value || '').toLowerCase(), kat = $('#rw-kat').value, per = Number($('#rw-per').value);
      return SELESAI.filter(o => (!kat || o.layanan === kat) && (!per || (Date.now() - new Date(o.dibuat || o.deadline)) / 86400000 <= per) && (!q || (idOrd(o) + ' ' + o.judul + ' ' + (o.catatan || '') + ' ' + o.layanan).toLowerCase().includes(q)));
    }
    function rwRender(p) {
      if (p) RWP = p;
      const sel = $('#rw-kat'), cur = sel.value, kats = [...new Set(SELESAI.map(o => o.layanan))];
      sel.innerHTML = '<option value="">Semua Kategori</option>' + kats.map(k => `<option${k === cur ? ' selected' : ''}>${esc(k)}</option>`).join('');
      const d = rwData(), pages = Math.max(1, Math.ceil(d.length / RWN)); if (RWP > pages) RWP = pages;
      const rows = d.slice((RWP - 1) * RWN, RWP * RWN);
      $('#rw').innerHTML = rows.length ? rows.map(o => `<div class="rr"><div><span class="id">#${idOrd(o)}</span><small>${tgl(o.dibuat || o.deadline)}</small><div class="au">Selesai</div></div><div><h4>${esc(o.judul)}</h4><small>${esc(o.catatan || '')}</small></div><div><span class="cat2">${esc(o.layanan)}</span></div><div><span class="tn">${rp(honorOf(o))}</span></div><div class="rv2"><div class="t"><b style="font-weight:500">&#10003; Selesai</b><a href="#" data-act="detail" data-id="${o.id}" style="color:#1d4ed8">Detail</a></div></div></div>`).join('') : '<div class="rr"><small>Belum ada riwayat yang cocok.</small></div>';
      tulis('rw-info', d.length ? 'Menampilkan ' + ((RWP - 1) * RWN + 1) + ' - ' + Math.min(RWP * RWN, d.length) + ' dari ' + d.length + ' rekam' : 'Tidak ada data');
      let pg = `<a href="#" onclick="rwRender(${Math.max(1, RWP - 1)})">‹</a>`;
      for (let i = 1; i <= pages; i++) pg += `<a href="#" ${i === RWP ? 'class="on"' : ''} onclick="rwRender(${i})">${i}</a>`;
      $('#rw-pg').innerHTML = pg + `<a href="#" onclick="rwRender(${Math.min(pages, RWP + 1)})">›</a>`;
    }
    function renderRiwayat() {
      tulis('rw-badge', '' + SELESAI.length + ' Tugas Selesai');
      const per = {}; SELESAI.forEach(o => per[o.layanan] = (per[o.layanan] || 0) + 1);
      const top = Object.entries(per).sort((a, b) => b[1] - a[1])[0];
      const bulan = SELESAI.filter(o => (Date.now() - new Date(o.dibuat || o.deadline)) / 86400000 <= 30).length;
      $('#rw-stats').innerHTML = [['TOTAL TUGAS TUNTAS', SELESAI.length, 'Dari tabel pesanan'], ['30 HARI TERAKHIR', bulan, 'Tugas selesai'], ['TOTAL HONOR SELESAI', rp(sumHonor(SELESAI)), sumHonor(SELESAI) == null ? 'Honor belum diisi admin' : 'Akumulasi'], ['KATEGORI TERBANYAK', top ? top[1] : 0, top ? top[0] : 'Belum ada data']].map(x => `<div class="card kp"><div><small>${x[0]}</small><div class="n">${esc(x[1])}</div><p>${esc(x[2])}</p></div></div>`).join('');
      rwRender();
    }
    function csvRiwayat() {
      const d = rwData(); if (!d.length) return toast('Tidak ada data untuk diekspor');
      dl('riwayat-pekerjaan.csv', '\ufeff' + [['ID', 'Judul', 'Kategori', 'Tanggal', 'Deadline', 'Honor', 'Status']].concat(d.map(o => [idOrd(o), o.judul, o.layanan, o.dibuat || '', o.deadline || '', honorOf(o) == null ? '' : honorOf(o), o.status])).map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
      toast('✓ Rekap diunduh');
    }

    // ===== KOLEKSI =====
    const SPS_REG = ['* Regresi Linear Berganda + uji asumsi klasik (ganti Y, X1-X3 dengan nama variabel).', 'REGRESSION', '  /MISSING LISTWISE', '  /STATISTICS COEFF OUTS R ANOVA COLLIN TOL', '  /CRITERIA=PIN(.05) POUT(.10)', '  /NOORIGIN', '  /DEPENDENT Y', '  /METHOD=ENTER X1 X2 X3', '  /SCATTERPLOT=(*ZRESID ,*ZPRED)', '  /RESIDUALS HISTOGRAM(ZRESID) NORMPROB(ZRESID)', '  /SAVE RESID(RES_1).', '', '* Uji normalitas Kolmogorov-Smirnov.', 'NPAR TESTS', '  /K-S(NORMAL)=RES_1', '  /MISSING ANALYSIS.', '', '* Uji heteroskedastisitas (Glejser).', 'COMPUTE ABS_RES=ABS(RES_1).', 'EXECUTE.', 'REGRESSION', '  /DEPENDENT ABS_RES', '  /METHOD=ENTER X1 X2 X3.', '', '* Multikolinieritas: lihat kolom Tolerance dan VIF pada tabel Coefficients (VIF < 10, Tolerance > 0.10).'].join('\n');
    const SPS_VAL = ['* Uji reliabilitas Cronbach Alpha (ulangi untuk tiap variabel).', 'RELIABILITY', '  /VARIABLES=X1_1 X1_2 X1_3 X1_4 X1_5', "  /SCALE('X1') ALL", '  /MODEL=ALPHA', '  /STATISTICS=DESCRIPTIVE SCALE', '  /SUMMARY=TOTAL.', '', '* Uji validitas: korelasi tiap butir dengan skor total.', 'COMPUTE TOTAL_X1=SUM(X1_1 TO X1_5).', 'EXECUTE.', 'CORRELATIONS', '  /VARIABLES=X1_1 X1_2 X1_3 X1_4 X1_5 TOTAL_X1', '  /PRINT=TWOTAIL NOSIG', '  /MISSING=PAIRWISE.', '', '* Butir valid jika r hitung > r tabel (df = n-2) atau Sig. < 0.05.'].join('\n');
    const SEM_MD = ['# Checklist Evaluasi SEM-PLS (SmartPLS 4)', '', '## Outer Model (Model Pengukuran)', '- Convergent validity: outer loading >= 0.70 (0.50-0.70 dipertimbangkan jika AVE terpenuhi)', '- AVE >= 0.50', '- Composite reliability (rho_a / rho_c) >= 0.70; Cronbach Alpha >= 0.70', '- Discriminant validity: HTMT < 0.90 (konservatif < 0.85), Fornell-Larcker', '', '## Inner Model (Model Struktural)', '- Cek kolinearitas: inner VIF < 5', '- R-square: 0.75 kuat, 0.50 moderat, 0.25 lemah', '- f-square: 0.02 kecil, 0.15 sedang, 0.35 besar', '- Q-square (blindfolding) > 0', '- Uji hipotesis: bootstrapping 5000 sampel, t-statistic > 1.96 dan p-value < 0.05 (two-tailed, alpha 5%)', '', '## Pelaporan', '- Tabel outer loading, AVE, CR, HTMT, path coefficient, R2, f2, Q2', '- Narasi Bab 4: sebutkan nilai dan ambang batas tiap uji'].join('\n');
    const APA_MD = ['# Panduan Sitasi APA 7th Edition (ringkas)', '', '## In-text citation', '- Satu penulis: (Santoso, 2021) atau Santoso (2021)', '- Dua penulis: (Santoso & Dewi, 2021)', '- Tiga penulis atau lebih: (Santoso et al., 2021)', '- Kutipan langsung: sertakan halaman, (Santoso, 2021, p. 45)', '', '## Daftar pustaka (urut abjad, hanging indent 1,27 cm)', '- Buku: Penulis, A. A. (Tahun). *Judul buku* (Edisi). Penerbit.', '- Jurnal: Penulis, A. A., & Penulis, B. B. (Tahun). Judul artikel. *Nama Jurnal, vol*(no), hal-hal. https://doi.org/xxxx', '- Web: Penulis/Lembaga. (Tahun, Bulan Tanggal). *Judul halaman*. Nama situs. URL', '- Skripsi: Penulis, A. A. (Tahun). *Judul skripsi* [Skripsi, Nama Universitas]. Repositori. URL', '', '## Tips Turnitin', '- Parafrase penuh, bukan mengganti sinonim', '- Kutipan panjang > 40 kata ditulis blok tanpa tanda kutip', '- Cantumkan sumber di setiap kalimat hasil parafrase'].join('\n');
    const PUEBI_MD = ['# Checklist Kaidah Format & Ejaan (PUEBI/EYD)', '', '- Margin kertas A4: kiri 4 cm, atas 4 cm, kanan 3 cm, bawah 3 cm', '- Font Times New Roman 12 pt, spasi 1,5 (isi) dan 1 (kutipan, tabel, daftar pustaka)', '- Halaman awal angka Romawi kecil; mulai Bab 1 angka Arab di kanan atas', '- Judul bab kapital, tebal, rata tengah; subjudul huruf awal kapital', '- Kata asing dicetak miring; singkatan ditulis lengkap pada pemakaian pertama', '- Awalan di- ditulis serangkai dengan kata kerja (dibaca), terpisah dengan tempat (di rumah)', '- Tanda baca: koma sebelum kata penghubung "tetapi", tanpa spasi sebelum tanda baca', '- Penomoran tabel dan gambar berurutan per bab, judul tabel di atas, judul gambar di bawah'].join('\n');
    const JURNAL_CSV = '\ufeff' + [['Sumber', 'Jenis', 'Indeks / Cakupan', 'URL'], ['Google Scholar', 'Mesin pencari literatur', 'Lintas bidang', 'https://scholar.google.com'], ['DOAJ', 'Direktori jurnal open access', 'Lintas bidang', 'https://doaj.org'], ['SINTA', 'Indeks jurnal nasional', 'Jurnal terakreditasi S1-S6', 'https://sinta.kemdiktisaintek.go.id'], ['Garuda', 'Portal jurnal Indonesia', 'Artikel jurnal Indonesia', 'https://garuda.kemdikbud.go.id'], ['Scopus Preview', 'Pengecekan jurnal terindeks', 'Scopus', 'https://www.scopus.com/sources'], ['ScienceDirect', 'Platform jurnal', 'Elsevier', 'https://www.sciencedirect.com'], ['ResearchGate', 'Jejaring peneliti', 'Lintas bidang', 'https://www.researchgate.net']].map(r => r.map(csvCell).join(',')).join('\r\n');
    const DOC_HTML = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Template Makalah</title><style>@page Section1{size:21cm 29.7cm;margin:4cm 3cm 3cm 4cm}div.Section1{page:Section1}body{font-family:"Times New Roman";font-size:12pt;line-height:1.5}h1{font-size:14pt;text-align:center;text-transform:uppercase}h2{font-size:12pt}p{text-align:justify;text-indent:1.25cm}</style></head><body><div class="Section1"><h1>Judul Makalah</h1><p style="text-align:center;text-indent:0">Nama Penulis<br>NIM / Program Studi<br>Universitas</p><h1>Bab 1 Pendahuluan</h1><h2>1.1 Latar Belakang</h2><p>Tuliskan latar belakang masalah di sini. Margin sudah diatur 4-3-3-4 (kiri 4 cm, atas 4 cm, kanan 3 cm, bawah 3 cm), font Times New Roman 12 pt, spasi 1,5.</p><h2>1.2 Rumusan Masalah</h2><p>Tuliskan rumusan masalah.</p><h2>1.3 Tujuan</h2><p>Tuliskan tujuan penulisan.</p><h1>Bab 2 Pembahasan</h1><p>Isi pembahasan.</p><h1>Bab 3 Penutup</h1><p>Kesimpulan dan saran.</p><h1>Daftar Pustaka</h1><p style="text-indent:-1.27cm;margin-left:1.27cm">Penulis, A. A. (Tahun). <i>Judul</i>. Penerbit.</p></div></body></html>';
    const ASET = [
      { id: 'ppt-web', kat: 'ppt', ext: 'pptx', judul: 'Template PPT Pemrograman Web & Arsitektur REST API', ket: 'Widescreen 16:9, 6 slide: arsitektur web, REST API, React vs Vue, penutup.', tags: ['Arsitektur Web', 'REST API', 'Frontend'], tgl: '2026-10-28', pptx: { file: 'Template_PPT_Pemrograman_Web.pptx', bg: '16213E', fg: 'FFFFFF', slides: [['Judul Presentasi Pemrograman Web', ['Nama • NIM • Mata Kuliah • Dosen']], ['Arsitektur Web Modern', ['Client – Server – Database', 'Frontend: HTML, CSS, JavaScript', 'Backend: Node.js / Express', 'Database: SQL atau NoSQL']], ['Cara Kerja REST API', ['Client mengirim request (GET, POST, PUT, DELETE)', 'Server memproses dan mengakses database', 'Server mengirim response JSON + status code', 'Tambahkan diagram alur di slide ini']], ['React vs Vue', ['Pendekatan: library vs framework progresif', 'Kurva belajar dan ekosistem', 'Performa dan ukuran bundle', 'Kesimpulan pemilihan']], ['Demo & Hasil', ['Tampilkan screenshot atau demo singkat', 'Jelaskan fitur utama']], ['Terima Kasih', ['Pertanyaan & diskusi']]] } },
      { id: 'ppt-bisnis', kat: 'ppt', ext: 'pptx', judul: 'Template PPT Bisnis, Manajemen & SWOT', ket: 'Clean minimalist, 6 slide: latar belakang, SWOT, strategi, timeline.', tags: ['SWOT', 'Porter', 'Timeline'], tgl: '2026-10-22', pptx: { file: 'Template_PPT_Bisnis_Manajemen.pptx', bg: 'F4F6FF', fg: '141A33', slides: [['Judul Presentasi Bisnis', ['Nama • Kelompok • Mata Kuliah']], ['Latar Belakang & Tujuan', ['Masalah bisnis yang dibahas', 'Tujuan analisis']], ['Analisis SWOT', ['Strengths: ...', 'Weaknesses: ...', 'Opportunities: ...', 'Threats: ...']], ['Porter Five Forces', ['Ancaman pendatang baru', 'Kekuatan tawar pemasok & pembeli', 'Ancaman produk pengganti', 'Persaingan industri']], ['Strategi & Timeline Implementasi', ['Fase 1: Persiapan', 'Fase 2: Eksekusi', 'Fase 3: Evaluasi']], ['Kesimpulan', ['Poin utama dan rekomendasi']]] } },
      { id: 'ppt-sidang', kat: 'ppt', ext: 'pptx', judul: 'Template PPT Sidang Proposal / Skripsi', ket: 'Alur sidang standar: latar belakang sampai kesimpulan, 8 slide.', tags: ['Sidang', 'Skripsi', 'Proposal'], tgl: '2026-10-15', pptx: { file: 'Template_PPT_Sidang_Skripsi.pptx', bg: 'FFFFFF', fg: '0B4FCF', slides: [['Judul Skripsi', ['Nama • NIM • Pembimbing • Prodi']], ['Latar Belakang', ['Fenomena dan masalah']], ['Rumusan Masalah & Tujuan', ['Rumusan masalah', 'Tujuan penelitian']], ['Tinjauan Pustaka', ['Teori utama', 'Penelitian terdahulu']], ['Metode Penelitian', ['Jenis penelitian', 'Populasi & sampel', 'Teknik analisis']], ['Hasil & Pembahasan', ['Temuan utama', 'Interpretasi']], ['Kesimpulan & Saran', ['Kesimpulan', 'Saran']], ['Terima Kasih', ['Mohon masukan dan pertanyaan']]] } },
      { id: 'sps-reg', kat: 'syntax', ext: 'sps', judul: 'Sintaks SPSS: Regresi Berganda & Asumsi Klasik', ket: 'Regresi, normalitas K-S, multikolinieritas (VIF), heteroskedastisitas Glejser.', tags: ['Regresi', 'Normalitas', 'Heteroskedastisitas'], tgl: '2026-10-26', teks: SPS_REG, mime: 'text/plain' },
      { id: 'sps-val', kat: 'syntax', ext: 'sps', judul: 'Sintaks SPSS: Uji Validitas & Reliabilitas', ket: 'Cronbach Alpha dan korelasi butir-total untuk kuesioner skala Likert.', tags: ['Validitas', 'Reliabilitas', 'Kuesioner'], tgl: '2026-10-20', teks: SPS_VAL, mime: 'text/plain' },
      { id: 'sem-pls', kat: 'syntax', ext: 'md', judul: 'Checklist Evaluasi SEM-PLS SmartPLS 4', ket: 'Ambang batas outer model, inner model, dan pelaporan bab 4.', tags: ['Outer Model', 'Inner Model', 'Bootstrapping'], tgl: '2026-10-18', teks: SEM_MD, mime: 'text/markdown' },
      { id: 'fmt-doc', kat: 'format', ext: 'doc', judul: 'Template Makalah Standar Kampus (Margin 4-4-3-3)', ket: 'File Word siap pakai: margin, font, spasi, struktur bab dan daftar pustaka.', tags: ['Margin 4-4-3-3', 'Heading', 'Daftar Pustaka'], tgl: '2026-10-24', teks: DOC_HTML, mime: 'application/msword' },
      { id: 'fmt-puebi', kat: 'format', ext: 'md', judul: 'Checklist Kaidah Format & Ejaan (PUEBI)', ket: 'Margin, font, penomoran halaman, ejaan, dan penulisan tabel/gambar.', tags: ['Ejaan', 'Format', 'Penomoran'], tgl: '2026-10-12', teks: PUEBI_MD, mime: 'text/markdown' },
      { id: 'jr-apa', kat: 'jurnal', ext: 'md', judul: 'Panduan Sitasi APA 7th & Tips Turnitin', ket: 'Rumus in-text, daftar pustaka buku/jurnal/web/skripsi, tips parafrase.', tags: ['APA 7', 'Sitasi', 'Turnitin'], tgl: '2026-10-27', teks: APA_MD, mime: 'text/markdown' },
      { id: 'jr-bank', kat: 'jurnal', ext: 'csv', judul: 'Bank Sumber Jurnal & Literatur Terpercaya', ket: 'Daftar portal jurnal: Scholar, DOAJ, SINTA, Garuda, Scopus, ScienceDirect.', tags: ['Scopus', 'SINTA', 'DOAJ'], tgl: '2026-10-05', teks: JURNAL_CSV, mime: 'text/csv;charset=utf-8' }
    ];
    const KATL = { ppt: 'Template PPT', syntax: 'Syntax & Olah Data', format: 'Kaidah Format & Ejaan', jurnal: 'Bank Jurnal & Literatur' };
    let UP = [], KAT = 'semua';
    const semuaAset = () => ASET.concat(UP);
    const pakai = id => ls(K('pakai'), {})[id] || 0;
    function tambahPakai(id) { const p = ls(K('pakai'), {}); p[id] = (p[id] || 0) + 1; lsSet(K('pakai'), p) }
    function klRender() {
      const all = semuaAset(), cnt = k => all.filter(a => a.kat === k).length;
      $('#kl-stats').innerHTML = [['TOTAL ASET DISIMPAN', all.length, 'Template, syntax, & panduan'], ['TEMPLATE PPT SIAP PAKAI', cnt('ppt'), 'Widescreen 16:9'], ['SCRIPT & SYNTAX DATA', cnt('syntax'), 'SPSS & SEM-PLS'], ['FORMAT & LITERATUR', cnt('format') + cnt('jurnal'), 'Format, sitasi, jurnal']].map(x => `<div class="card"><div class="top"><div><small>${x[0]}</small><div class="num">${x[1]}</div></div></div><p class="g">${x[2]}</p></div>`).join('');
      $('#kl-cats').innerHTML = [['semua', 'Semua Koleksi (' + all.length + ')']].concat(Object.keys(KATL).map(k => [k, KATL[k] + ' (' + cnt(k) + ')'])).map(c => `<span ${KAT === c[0] ? 'class="on"' : ''} data-act="klcat" data-k="${c[0]}">${c[1]}</span>`).join('');
      const q = ($('#kl-q').value || '').toLowerCase(), so = $('#kl-sort').value;
      let d = all.filter(a => (KAT === 'semua' || a.kat === KAT) && (!q || (a.judul + ' ' + a.ket + ' ' + a.tags.join(' ')).toLowerCase().includes(q)));
      d.sort((x, y) => so === 'az' ? x.judul.localeCompare(y.judul) : so === 'pakai' ? pakai(y.id) - pakai(x.id) : String(y.tgl).localeCompare(String(x.tgl)));
      const warna = { ppt: '#dfe9f7', syntax: '#f1ecdf', format: '#eaf0fa', jurnal: '#fbf1e4' };
      $('#kol').innerHTML = d.length ? d.map(a => `<div class="card kc"><div class="th2"><span class="bt1">${KATL[a.kat]}</span><span class="bt2">.${a.ext.toUpperCase()}</span>${klIsi(a)}</div><div class="mt">${a.pptx ? a.pptx.slides.length + ' slide' : 'Berkas siap unduh'}<i></i><b>${a.tgl}</b></div><h4>${esc(a.judul)}</h4><p class="ds">${esc(a.ket)}</p><div class="tgs">${a.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div><div class="inf">Digunakan ${pakai(a.id)}x${a.milik ? ' • <u data-act="kledit" data-id="' + a.id + '" style="cursor:pointer;color:#1d4ed8">Edit</u>' : ''}</div><div class="kb"><a href="#" data-act="klprev" data-id="${a.id}">Pratinjau</a>${a.teks && a.kat === 'syntax' ? `<a href="#" data-act="klsalin" data-id="${a.id}">Salin Sintaks</a>` : ''}<a href="#" class="p" data-act="klunduh" data-id="${a.id}">Unduh .${a.ext.toUpperCase()}</a></div></div>`).join('') : kosong('Tidak ada berkas yang cocok.');
    }
    // Pratinjau isi berkas di kotak putih kartu
    function klIsi(a) {
      const E = esc, pot = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t };
      try {
        if (a.pptx) {
          const sl = a.pptx.slides, fg = '#' + a.pptx.fg, bg = '#' + a.pptx.bg;
          return `<div class="ph"><div class="sl" style="background:${bg};color:${fg};border:1px solid rgba(100,116,139,.25)"><b>${E(pot(sl[0][0], 40))}</b>${sl.slice(1, 5).map((x, i) => `<span>${i + 2}. ${E(pot(x[0], 34))}</span>`).join('')}</div></div>`;
        }
        if (a.file_path) return `<div class="ph"><b>📄 ${E(pot(a.file_nama || 'Berkas', 36))}</b>${a.file_ukuran ? Math.ceil(a.file_ukuran / 1024) + ' KB • ' : ''}berkas tersimpan di database<br>${E(pot(a.ket, 90))}</div>`;
        if (a.file) return `<div class="ph"><b>📄 ${E(pot(a.file.name, 36))}</b>${Math.ceil(a.file.size / 1024)} KB • unggahan sesi ini</div>`;
        if (a.tautan) return `<div class="ph link"><b>🔗 Tautan</b>${E(pot(a.tautan, 110))}</div>`;
        const t = String(a.teks || '').replace('\ufeff', '');
        if (a.ext === 'csv') {
          const rows = t.split(/\r?\n/).filter(Boolean).slice(0, 5).map(r => (r.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || []).map(c => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')).slice(0, 3));
          if (rows.length) return `<div class="ph"><table><tr>${rows[0].map(c => `<th>${E(c)}</th>`).join('')}</tr>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${E(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
        }
        if (a.ext === 'doc' && /<h1/i.test(t)) {
          const h = (t.match(/<h[12][^>]*>(.*?)<\/h[12]>/gi) || []).map(x => x.replace(/<[^>]+>/g, '')).slice(0, 7);
          return `<div class="ph"><b>Kerangka dokumen</b><ol>${h.map(x => `<li>${E(pot(x, 40))}</li>`).join('')}</ol></div>`;
        }
        if (a.ext === 'md') {
          const L = t.split('\n').filter(x => x.trim()).slice(0, 8).map(x => /^#/.test(x) ? `<b>${E(x.replace(/^#+\s*/, ''))}</b>` : E(pot(x.replace(/^[-*]\s*/, '• ').replace(/\*/g, ''), 60)) + '<br>');
          return `<div class="ph">${L.join('')}</div>`;
        }
        if (t) {
          const L = t.split('\n').slice(0, 8).map(x => { const e = E(pot(x, 52)); return /^\s*\*/.test(x) ? `<span class="cm">${e}</span>` : e.replace(/^(\s*\/?[A-Z][A-Z-]+)/, '<span class="kw">$1</span>') });
          return `<div class="ph code">${L.join('\n')}</div>`;
        }
      } catch (e) { console.warn(e) }
      return `<div class="ph"><b>${E(pot(a.judul, 40))}</b>${E(pot(a.ket, 110))}</div>`;
    }
    async function klUnduh(a) {
      if (a.file_path) {
        try { window.open(await chUrl('berkas', a.file_path), '_blank', 'noopener') } catch (e) { return toast('Gagal membuka berkas: ' + e.message, 5000) }
        tambahPakai(a.id); klRender(); return
      }
      if (a.tautan) { window.open(a.tautan, '_blank', 'noopener'); tambahPakai(a.id); klRender(); return }
      if (a.file) dl(a.file.name, a.file);
      else if (a.pptx) {
        try {
          if (!window.PptxGenJS) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s) });
          const p = new PptxGenJS(); p.layout = 'LAYOUT_WIDE';
          a.pptx.slides.forEach((sl, i) => { const s = p.addSlide(); s.background = { color: a.pptx.bg }; s.addText(sl[0], { x: .6, y: .5, w: 12, h: 1, fontSize: i ? 30 : 38, bold: true, color: a.pptx.fg }); s.addText(sl[1].map(t => ({ text: t, options: i ? { bullet: true, breakLine: true } : { breakLine: true } })), { x: .8, y: 1.8, w: 11.5, h: 4.6, fontSize: 20, color: a.pptx.fg, valign: 'top' }) });
          await p.writeFile({ fileName: a.pptx.file });
        } catch (e) { return toast('Gagal membuat PPTX (butuh koneksi internet untuk pustaka PPT)') }
      } else dl(a.id + '.' + a.ext, a.teks, a.mime);
      tambahPakai(a.id); klRender(); toast('✓ Berkas diunduh');
    }
    function klPrev(a) {
      const isi = a.pptx ? '<ol style="padding-left:20px">' + a.pptx.slides.map(s => `<li><b>${esc(s[0])}</b><br><small>${esc(s[1].join(' • '))}</small></li>`).join('') + '</ol>' : a.tautan ? '<p>Tautan: <b>' + esc(a.tautan) + '</b></p>' : a.file_path ? `<p>Berkas: <b>${esc(a.file_nama || 'berkas')}</b>${a.file_ukuran ? ' (' + Math.ceil(a.file_ukuran / 1024) + ' KB)' : ''}</p>` : a.file ? `<p>Berkas unggahan: <b>${esc(a.file.name)}</b> (${Math.ceil(a.file.size / 1024)} KB)</p>` : a.ext === 'doc' ? '<p>Dokumen Word dengan margin 4-4-3-3, Times New Roman 12 pt, spasi 1,5, dan kerangka bab 1-3 + daftar pustaka.</p>' : `<pre style="white-space:pre-wrap;font-size:12px;background:var(--tint);padding:12px;border-radius:10px;max-height:55.56vh;overflow:auto">${esc(String(a.teks).replace('\ufeff', ''))}</pre>`;
      info(a.judul, `<small>${esc(a.ket)}</small><div style="margin-top:10px">${isi}</div><div class="xrowb"><button class="xbp" data-act="klunduh" data-id="${a.id}">${a.tautan ? '🔗 Buka Tautan' : '⬇ Unduh .' + a.ext.toUpperCase()}</button></div>`);
    }
    // ===== Koleksi karyawan (database: koleksi_karyawan, jalankan sql-koleksi-berkas.sql) =====
    let KL_FILE = null, KL_EDIT = null;
    async function muatKoleksiKar() {
      if (!ME) return;
      try {
        const r = await db.from('koleksi_karyawan').select('*').eq('aktif', true).order('dibuat', { ascending: false });
        if (r.error) { console.warn('koleksi_karyawan belum aktif, jalankan sql-koleksi-berkas.sql:', r.error.message); if (!window._klw) { window._klw = 1; toast('Database koleksi belum aktif. Jalankan sql-koleksi-berkas.sql di Supabase.', 6000) } return }
        for (let i = ASET.length - 1; i >= 0; i--) if (String(ASET[i].id).indexOf('kk-') === 0) ASET.splice(i, 1);
        (r.data || []).forEach(x => ASET.push({ id: 'kk-' + x.id, dbId: x.id, milik: x.user_id === ME.user.id, kat: x.kat || 'format', ext: x.ext || (x.tautan ? 'link' : 'txt'), judul: x.judul, ket: x.ket || '', tags: x.tags || [], tgl: String(x.dibuat || '').slice(0, 10), tautan: x.tautan || '', file_path: x.file_path || '', file_nama: x.file_nama || '', file_ukuran: x.file_ukuran || 0, teks: x.teks || '', mime: 'text/plain' }));
        klRender();
      } catch (e) { console.warn(e) }
    }
    function klForm(a) {
      KL_EDIT = a || null; KL_FILE = null;
      $('#klf-judul').value = a ? a.judul : ''; $('#klf-kat').value = a ? a.kat : (KAT === 'semua' ? 'format' : KAT);
      $('#klf-ket').value = a ? a.ket : ''; $('#klf-tags').value = a ? a.tags.join(', ') : '';
      $('#klf-tautan').value = a ? (a.tautan || '') : ''; $('#klf-teks').value = a ? (a.teks || '') : '';
      tulis('klf-file-n', a && a.file_nama ? '📄 ' + a.file_nama + ' (berkas tersimpan; pilih lagi untuk mengganti)' : 'Belum ada berkas');
      tulis('klf-title', a ? 'Edit Referensi' : 'Tambah Referensi'); $('#klf-hapus').style.display = a ? '' : 'none';
      md('kl');
    }
    async function klSimpan() {
      const judul = $('#klf-judul').value.trim(), tautan = $('#klf-tautan').value.trim(), teks = $('#klf-teks').value.trim();
      if (!judul) return toast('Judul wajib diisi');
      if (!KL_FILE && !tautan && !teks && !(KL_EDIT && KL_EDIT.file_path)) return toast('Pilih berkas, isi tautan, atau isi teks');
      const btn = $('#klf-simpan'); btn.disabled = true;
      const row = { kat: $('#klf-kat').value, judul: judul, ket: $('#klf-ket').value.trim() || null, tags: $('#klf-tags').value.split(',').map(x => x.trim()).filter(Boolean), tautan: tautan || null, teks: teks || null };
      let path = null;
      try {
        if (KL_FILE) {
          path = 'koleksi/' + ME.user.id + '/' + Date.now() + '_' + KL_FILE.name.replace(/[^\w.\-]/g, '_');
          const up = await db.storage.from('berkas').upload(path, KL_FILE); if (up.error) throw up.error;
          row.file_path = path; row.file_nama = KL_FILE.name; row.file_ukuran = KL_FILE.size; row.ext = (KL_FILE.name.split('.').pop() || 'file').toLowerCase().slice(0, 6);
        } else if (!(KL_EDIT && KL_EDIT.file_path)) row.ext = tautan ? 'link' : (teks ? 'txt' : 'file');
        let r;
        if (KL_EDIT) { r = await db.from('koleksi_karyawan').update(row).eq('id', KL_EDIT.dbId).select('id'); if (!r.error && !(r.data && r.data.length)) r = { error: { message: 'tidak ada izin mengubah (hanya pemilik yang bisa mengedit)' } } }
        else r = await db.from('koleksi_karyawan').insert(row).select('id').single();
        if (r.error) throw r.error;
        if (KL_EDIT && KL_FILE && KL_EDIT.file_path) db.storage.from('berkas').remove([KL_EDIT.file_path]).catch(() => { });
      } catch (e) {
        if (path) db.storage.from('berkas').remove([path]).catch(() => { });
        btn.disabled = false; return toast('Gagal menyimpan: ' + e.message + (/relation|does not exist|schema cache/i.test(e.message) ? ' (jalankan sql-koleksi-berkas.sql)' : ''), 7000);
      }
      btn.disabled = false; const baru = !KL_EDIT; md(); await muatKoleksiKar(); toast(baru ? '✓ Referensi ditambahkan ke koleksi' : '✓ Referensi diperbarui', 1800);
    }
    async function klHapus() {
      if (!KL_EDIT || !confirm('Hapus referensi "' + KL_EDIT.judul + '"?')) return;
      const r = await db.from('koleksi_karyawan').delete().eq('id', KL_EDIT.dbId).select('id');
      if (r.error || !(r.data && r.data.length)) return toast('Gagal menghapus: ' + (r.error ? r.error.message : 'tidak ada izin'), 5000);
      if (KL_EDIT.file_path) db.storage.from('berkas').remove([KL_EDIT.file_path]).catch(() => { });
      md(); await muatKoleksiKar(); toast('✓ Referensi dihapus', 1500);
    }
    async function klUpload(f) {
      if (!f) return;
      const kat = KAT === 'semua' ? 'jurnal' : KAT;
      UP.unshift({ id: 'up-' + Date.now(), kat, ext: (f.name.split('.').pop() || 'file').toLowerCase().slice(0, 6), judul: f.name, ket: 'Berkas unggahan Anda (' + Math.ceil(f.size / 1024) + ' KB). Tersimpan di sesi ini.', tags: ['Unggahan'], tgl: new Date().toISOString().slice(0, 10), file: f });
      klRender(); toast('✓ Berkas ditambahkan ke koleksi ' + KATL[kat]);
      try { await db.storage.from('berkas').upload('koleksi/' + ME.user.id + '/' + Date.now() + '_' + f.name.replace(/[^\w.\-]/g, '_'), f) } catch (e) { console.warn(e) }
    }

    // ===== JADWAL =====
    const POLA = [['Libur', '', ''], ['Shift Pagi – Reguler', '08:00', '16:00'], ['Shift Pagi – Reguler', '08:00', '16:00'], ['Shift Pagi – Reguler', '08:00', '16:00'], ['Shift Siang', '13:00', '21:00'], ['Shift Pagi – Reguler', '08:00', '16:00'], ['Siaga Weekend', '09:00', '13:00']];
    const jenisShift = n => n.startsWith('Shift Pagi') ? 'pagi' : n === 'Shift Siang' ? 'siang' : n === 'Shift Malam' ? 'malam' : n === 'Siaga Weekend' ? 'weekend' : 'libur';
    const jamD = (d, hm) => { const [h, m] = hm.split(':').map(Number); const x = new Date(d); x.setHours(h, m, 0, 0); return x };
    const akhirD = (d, q) => { const e = jamD(d, q[2] || q[1]); if (q[2] && q[2] <= q[1]) e.setDate(e.getDate() + 1); return e };
    const isoTgl = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const tukarPada = (d, id) => d.getDay() >= 1 && d.getDay() <= 5 ? TUKAR.find(t => t.status === 'disetujui' && t.jenis === 'Tukar Shift' && String(t.tanggal).slice(0, 10) === isoTgl(d) && (t.dari === id || t.ke === id)) : null;
    const shiftDasar = (dow, id) => { if (ME && id === ME.user.id) return POLA[dow]; const i = TIM.findIndex(k => k.id === id); return i >= 0 && dow >= 1 && dow <= 5 ? shiftKe(i) : POLA[dow] };
    const shiftTgl = (d, id) => { const t = tukarPada(d, id); return shiftDasar(d.getDay(), t ? (t.dari === id ? t.ke : t.dari) : id) };
    const polaSaya = d => ME ? shiftTgl(d, ME.user.id) : POLA[d.getDay()];
    // shift malam kemarin yang masih berjalan lewat tengah malam
    const hariShift = now => { const k = new Date(now); k.setDate(k.getDate() - 1); const q = polaSaya(k); return q[1] && q[2] <= q[1] && now < akhirD(k, q) ? k : now };
    let TIM = [], TUKAR = [], TIM_ERR = false, TUKAR_ERR = false;
    const SHIFT = [['Shift Pagi – Reguler', '08:00', '16:00'], ['Shift Siang', '13:00', '21:00'], ['Shift Malam', '19:00', '02:00']];
    // urutan daftar: ke-1 pagi, ke-2 siang, ke-3 malam, ke-4 kembali pagi, dst.
    const shiftKe = i => SHIFT[i % SHIFT.length];
    const jumlahShift = () => Math.min(SHIFT.length, Math.max(1, TIM.length));
    let WKOFF = 0, JF = 'semua', ARSIP = false;
    function shiftStatus(d, now) { const p = polaSaya(d); if (!p[1]) return 'libur'; const s = jamD(d, p[1]), e = akhirD(d, p); return now < s ? 'belum' : now > e ? 'selesai' : 'jalan' }
    function renderJadwal() {
      const now = new Date(), hs = hariShift(now), p = polaSaya(hs), st = shiftStatus(hs, now);
      tulis('jd-today', 'Hari ini: ' + tglPanjang(now));
      tulis('jd-nama', p[0]); tulis('jd-jam', p[1] ? p[1] + ' - ' + p[2] + ' WIB' : 'Tidak ada shift');
      tulis('jd-st', st === 'jalan' ? 'Sedang Berlangsung' : st === 'belum' ? 'Belum Mulai' : st === 'selesai' ? 'Sudah Selesai' : 'Libur');
      tulis('jd-ket', st === 'jalan' ? 'Berakhir pukul ' + p[2] + ' WIB' : st === 'belum' ? 'Mulai pukul ' + p[1] + ' WIB' : st === 'selesai' ? 'Shift hari ini telah berakhir' : 'Hari libur, nikmati istirahatmu');
      tulis('top-status', st === 'jalan' ? 'Shift Aktif / Siaga Pengerjaan' : 'Di Luar Jam Shift'); tulis('rk-shift', st === 'jalan' ? '● Shift Aktif' : '○ Di Luar Shift');
      tulis('lo-shift', st === 'jalan' ? 'Shift Aktif (' + p[1] + ' - ' + p[2] + ' WIB)' : 'Di Luar Jam Shift');
      // target jam minggu ini (Senin-Jumat, 40 jam)
      const mon = new Date(now); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((now.getDay() + 6) % 7));
      let done = 0, tot = 0;
      for (let i = 0; i < 5; i++) { const d = new Date(mon); d.setDate(mon.getDate() + i); const q = polaSaya(d); if (!q[1]) continue; const s = jamD(d, q[1]), e = akhirD(d, q); const dur = (e - s) / 36e5; tot += dur; done += Math.max(0, Math.min(1, (now - s) / (e - s))) * dur }
      tulis('jd-jam-n', done.toFixed(1)); tulis('jd-jam-t', '/ ' + tot + ' Jam (' + Math.round(done / (tot || 1) * 100) + '%)'); $('#jd-bar').style.width = Math.round(done / (tot || 1) * 100) + '%'; tulis('jd-jam-s', 'Tersisa ' + (tot - done).toFixed(1) + ' jam minggu ini');
      const used = AKTIF.length + REVISI.length; tulis('jd-kuota', used + ' / ' + MAXK); $('#jd-kbar').style.width = Math.min(100, used / MAXK * 100) + '%'; tulis('jd-kslot', Math.max(0, MAXK - used) + ' Slot Tersedia'); tulis('jd-beban', used / MAXK >= 1 ? 'Penuh' : used / MAXK >= .6 ? 'Padat' : used ? 'Moderat' : 'Longgar');
      const telat = AKTIF.some(o => o.deadline && new Date(o.deadline) < now);
      { const tk = $('#jd-track'); if (tk) { tk.textContent = telat ? '⚠ Ada tugas lewat tenggat' : '✓ On Track'; tk.classList.toggle('bad', telat) } }
      { const kl = lsB('kilat'); tulis('jd-kilat', kl ? 'Aktif Siaga' : 'Nonaktif'); tulis('jd-kilat-s', kl ? 'Alokasi order express otomatis' : 'Tidak menerima order express'); const kf = $('#jd-kilat-f'); if (kf) { kf.innerHTML = kl ? '&#9889; Insentif Kilat' : 'Insentif kilat nonaktif'; kf.style.color = kl ? '' : '#6b7280' } }
      // minggu tampil
      const awal = new Date(mon); awal.setDate(awal.getDate() + WKOFF * 7); const akhir = new Date(awal); akhir.setDate(akhir.getDate() + 6);
      tulis('jd-rentang', tglPendek(awal) + ' – ' + akhir.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }));
      $('#jd-filter').innerHTML = [['semua', 'Semua Shift'], ['pagi', 'Shift Pagi'], ...(!TIM.length || jumlahShift() > 1 ? [['siang', 'Shift Siang']] : []), ...(jumlahShift() > 2 ? [['malam', 'Shift Malam']] : []), ['weekend', 'Siaga Weekend']].map(f => `<span class="fp ${JF === f[0] ? 'on' : ''}" data-act="jdf" data-f="${f[0]}" style="cursor:pointer">${f[1]}</span>`).join('');
      const IC = {
        ok: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/></svg>',
        clk: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
        moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>',
        sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>',
        lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
        bolt: '<svg viewBox="0 0 24 24"><path d="M13 3 5 13h6l-1 8 8-10h-6z"/></svg>'
      };
      const free = Math.max(0, MAXK - used);
      let h = '';
      for (let i = 0; i < 7; i++) {
        const d = new Date(awal); d.setDate(awal.getDate() + i); const q = polaSaya(d), jn = jenisShift(q[0]);
        const rekan = d.getDay() >= 1 && d.getDay() <= 5 ? timHari(d).filter(x => !x.saya && x.q[1]) : [];
        if (JF !== 'semua' && jn !== JF) {
          const cocok = rekan.filter(x => jenisShift(x.q[0]) === JF); if (!cocok.length) continue;
          const c = cocok[0].q;
          h += `<div class="dc ${sameDay(d, now) ? 'ac' : ''}"><div class="dtop"><div><div class="dh">${hari[d.getDay()].toUpperCase()}${sameDay(d, now) ? '<b class="hi">HARI INI</b>' : ''}</div><div class="dd">${tglPendek(d)}</div></div></div><div class="sn ${JF === 'siang' ? 'am' : ''}">${esc(namaShift(c))}</div><div class="tm2">${c[1]} - ${c[2]}</div><div class="tm-rekan">${cocok.map(x => '<span>' + esc(x.nama) + '</span>').join('')}</div><span class="st2">Shift Rekan</span></div>`;
          continue
        }
        const today = sameDay(d, now), ss = shiftStatus(d, now), jalan = ss === 'jalan';
        const dt = MINE.filter(o => o.deadline && sameDay(new Date(o.deadline), d));
        const due = dt.length, dn = dt.filter(o => o.status === 'selesai').length, rv = dt.filter(o => o.status === 'revisi').length;
        const nm = q[0].replace(/\s*[–-]\s*Reguler$/, '');
        const tone = jn === 'siang' ? 'am' : jn === 'libur' ? 'mu' : '';
        const ic = jalan ? '<i class="dot"></i>' : ss === 'libur' ? IC.moon : ss === 'selesai' ? IC.ok : jn === 'weekend' ? IC.sun : IC.clk;
        const el = now - (q[1] ? jamD(d, q[1]) : now);
        let body;
        if (ss === 'libur') body = '<div class="sn mu">Libur</div><div class="tm2">—</div><div class="ds2 gr">Tidak ada shift</div>';
        else if (jalan) body = `<div class="sn">${nm} Aktif</div><div class="tm2">${q[1]} - ${q[2]}</div><div class="ds2 gr" style="margin-bottom:0">Berjalan ${Math.floor(el / 36e5)}j ${Math.floor(el % 36e5 / 6e4)}m</div><div class="pk" style="margin-top:8px">${IC.bolt}${lsB('kilat') ? 'Piket Kilat' : 'Tugas aktif'} (${AKTIF.length} aktif)</div><a href="#" class="wb" data-act="go" data-p="tugas">Buka Workspace</a>`;
        else {
          const info = ss === 'selesai' ? (dn || rv ? `<div class="ds2">${IC.ok}${dn} tugas${rv ? ' + ' + rv + ' revisi' : ' tuntas'}</div>` : '<div class="ds2 gr">Tidak ada tugas</div>')
            : today ? `<div class="ds2 gr">Mulai pukul ${q[1]} WIB</div>`
              : due ? `<div class="ds2 am">${IC.clk}${due} tugas jatuh tempo</div>`
                : `<div class="ds2 bl2">${IC.lock}Siap buka ${free} kuota</div>`;
          body = `<div class="sn ${tone}">${nm}</div><div class="tm2">${q[1]} - ${q[2]}</div>${info}<span class="st2">${ss === 'selesai' ? 'Selesai Normal' : today ? 'Belum Mulai' : 'Mendatang'}</span>`;
        }
        if (ss === 'libur') body += '<span class="st2">Libur</span>';
        const tk = ME && tukarPada(d, ME.user.id);
        if (tk) body += '<div class="tk-tanda">&#8644; Ditukar dengan ' + esc((tk.dari === ME.user.id ? tk.ke_nama : tk.dari_nama) || 'rekan') + '</div>';
        if (rekan.length) { const L = JF === 'semua' ? rekan : rekan.filter(x => jenisShift(x.q[0]) === JF); if (L.length) body += '<div class="tm-rekan">' + L.map(x => '<span>' + esc(x.nama) + ' &middot; ' + esc(namaShift(x.q).replace('Shift ', '')) + '</span>').join('') + '</div>' }
        h += `<div class="dc ${today ? 'ac' : ''}"><div class="dtop"><div><div class="dh">${hari[d.getDay()].toUpperCase()}${today ? '<b class="hi">HARI INI</b>' : ''}</div><div class="dd">${tglPendek(d)}</div></div><span class="di ${ss === 'selesai' || jalan ? 'ok' : 'wt'}">${ic}</span></div>${body}</div>`;
      }
      renderRoster();
      $('#wk').innerHTML = h || kosong('Tidak ada shift untuk filter ini di minggu tersebut.');
      const nama = ME.prof.nama || ME.prof.kode || 'Karyawan';
      const inisial = n => String(n).trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
      const tim = TIM.length ? timHari(hs) : [{ nama: nama, q: p }];
      const piket = tim.filter(x => x.q[1]);
      tulis('jd-piket-b', piket.length + ' Aktif');
      $('#jd-piket').innerHTML = piket.length ? piket.map(x => { const t = shiftStatusQ(hs, x.q, now); return `<div class="xr xsb" style="padding:6px 0"><div class="xr"><span class="xlg" style="border-radius:50%">${esc(inisial(x.nama))}</span><div><b>${esc(x.nama)}</b><br><small>${esc(x.q[0])} • ${x.q[1]} - ${x.q[2]}</small></div></div><span class="xb xbm">${t === 'jalan' ? 'Bertugas' : t === 'belum' ? 'Belum Mulai' : 'Selesai'}</span></div>` }).join('') : '<small>Hari ini libur, tidak ada piket.</small>';
      renderPengajuan();
      tulis('jd-arsip', ARSIP ? 'Ringkas' : 'Lihat Arsip');
    }
    const shiftStatusQ = (d, q, now) => !q[1] ? 'libur' : now < jamD(d, q[1]) ? 'belum' : now > akhirD(d, q) ? 'selesai' : 'jalan';
    // shift seluruh karyawan pada satu hari (Senin-Jumat otomatis sesuai urutan daftar)
    const timHari = d => TIM.map(k => ({ id: k.id, nama: k.nama || k.kode || 'Karyawan', saya: !!ME && k.id === ME.user.id, q: shiftTgl(d, k.id) }));
    const namaShift = q => q[0].replace(/\s*[–-]\s*Reguler$/, '');
    function renderRoster() {
      const wk = $('#wk'); if (!wk) return; let el = $('#jd-tim');
      if (!el) { wk.insertAdjacentHTML('beforebegin', '<div id="jd-tim"></div>'); el = $('#jd-tim') }
      if (TIM_ERR || !TIM.length) { el.innerHTML = '<div class="tm-info">' + (TIM_ERR ? 'Data shift rekan belum bisa dimuat. Jalankan eduservice-karyawan.sql di Supabase, lalu muat ulang halaman.' : 'Data karyawan belum tersedia.') + '</div>'; return }
      const grup = SHIFT.slice(0, jumlahShift()).filter(q => JF === 'semua' || JF === 'weekend' || jenisShift(q[0]) === JF);
      el.innerHTML = '<div class="tm-judul">Tim Karyawan per Shift (Senin–Jumat)</div><div class="tm-grid">' + grup.map(q => { const org = TIM.map((k, i) => ({ k: k, q: shiftKe(i) })).filter(x => x.q[0] === q[0]); return `<div class="tm-box"><b>${esc(namaShift(q))}</b><small>${q[1]} - ${q[2]}</small>${org.map(x => `<span class="${ME && x.k.id === ME.user.id ? 'tm-me' : ''}">${esc(x.k.nama || x.k.kode || 'Karyawan')}${ME && x.k.id === ME.user.id ? ' (Anda)' : ''}</span>`).join('')}</div>` }).join('') + '</div>';
    }
    function renderPengajuan() {
      const el = $('#jd-riw'); if (!el || !ME) return;
      if (TUKAR_ERR) { el.innerHTML = '<div class="tm-info">Pengajuan belum bisa dimuat. Jalankan eduservice-karyawan.sql terbaru di Supabase.</div>'; return }
      const saya = TUKAR.filter(t => t.dari === ME.user.id || t.ke === ME.user.id), hariIni = isoTgl(new Date());
      const perlu = t => t.ke === ME.user.id && t.status === 'menunggu' && String(t.tanggal).slice(0, 10) >= hariIni;
      const urut = saya.filter(perlu).concat(saya.filter(t => !perlu(t)));
      const tampil = ARSIP ? urut.slice(0, 50) : urut.slice(0, Math.max(3, saya.filter(perlu).length));
      el.innerHTML = tampil.map(t => {
        const masuk = t.ke === ME.user.id, tg = new Date(String(t.tanggal).slice(0, 10) + 'T00:00'), basi = t.status === 'menunggu' && String(t.tanggal).slice(0, 10) < hariIni;
        const st = t.status === 'disetujui' ? ['#0b6b57', '\u2713 Disetujui' + (t.jenis === 'Tukar Shift' ? ', shift ditukar' : '')] : t.status === 'ditolak' ? ['#b91c1c', '\u2715 Ditolak'] : basi ? ['#6b7280', 'Kedaluwarsa'] : ['#92400e', '\u23f3 Menunggu jawaban'];
        return `<div class="xday tk-item"><small>${esc(t.jenis.toUpperCase())}</small> <b>${esc(tg.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</b><br><small><b>${masuk ? 'Dari: ' + esc(t.dari_nama || 'Rekan') : 'Kepada: ' + esc(t.ke_nama || 'Rekan')}</b></small><br><small>${esc(t.catatan || '-')}</small><br><small style="font-weight:700;color:${st[0]}">${st[1]}</small>${perlu(t) ? `<div class="tk-aksi"><button type="button" class="ya" data-tk="${Number(t.id)}" data-v="1">Terima</button><button type="button" data-tk="${Number(t.id)}" data-v="0">Tolak</button></div>` : ''}</div>`
      }).join('') || '<small>Belum ada pengajuan.</small>';
    }
    let TK_LIHAT = null;
    async function muatTukar() {
      if (!ME) return; const uid = ME.user.id;
      try {
        const r = await db.rpc('daftar_tukar'); if (!ME || ME.user.id !== uid) return;
        TUKAR_ERR = !!r.error; if (r.error) { console.warn('daftar_tukar', r.error.message); TUKAR = []; return }
        TUKAR = r.data || [];
        const baru = TUKAR.filter(t => t.ke === uid && t.status === 'menunggu' && !(TK_LIHAT && TK_LIHAT.has(uid + t.id)));
        if (baru.length) pushNotif('Pengajuan ' + baru[0].jenis + ' dari ' + (baru[0].dari_nama || 'rekan') + ' (' + String(baru[0].tanggal).slice(0, 10) + '), buka Jadwal Shift');
        TK_LIHAT = TK_LIHAT || new Set(); baru.forEach(t => TK_LIHAT.add(uid + t.id));
      } catch (e) { TUKAR_ERR = true; console.warn(e) }
    }
    async function jawabTukar(id, terima, btn) {
      const t = TUKAR.find(x => Number(x.id) === id); if (!t) return;
      if (!confirm((terima ? 'Terima ' : 'Tolak ') + t.jenis + ' dari ' + (t.dari_nama || 'rekan') + ' untuk tanggal ' + String(t.tanggal).slice(0, 10) + '?')) return;
      btn.disabled = true;
      try {
        const r = await db.rpc('jawab_pengajuan', { p_id: id, p_terima: terima });
        if (r.error) toast('Gagal: ' + r.error.message); else toast(terima ? (t.jenis === 'Tukar Shift' ? '\u2713 Diterima, jam shift sudah ditukar' : '\u2713 Pengajuan diterima') : 'Pengajuan ditolak');
      } catch (e) { toast('Gagal, periksa koneksi'); console.warn(e) }
      await muatTukar(); renderJadwal(); btn.disabled = false;
    }
    document.addEventListener('click', e => { const b = e.target.closest('[data-tk]'); if (b) jawabTukar(Number(b.dataset.tk), b.dataset.v === '1', b) });
    let PG_TUJUAN = '';
    function pgRender() {
      const j = $('#pg-jenis').value;
      document.querySelectorAll('[data-pgj]').forEach(b => b.classList.toggle('on', b.dataset.pgj === j));
      tulis('pg-lbl', j === 'Tukar Shift' ? 'TUKAR SHIFT DENGAN' : 'DITUJUKAN KEPADA');
      const L = TIM.map((k, i) => ({ k: k, q: shiftKe(i) })).filter(x => !ME || x.k.id !== ME.user.id);
      $('#pg-list').innerHTML = L.length ? L.map(x => { const n = x.k.nama || x.k.kode || 'Karyawan'; return `<button type="button" class="pg-org ${PG_TUJUAN === x.k.id ? 'on' : ''}" data-pgk="${esc(x.k.id)}"><span class="pg-av">${esc(n.trim().split(/\s+/).slice(0, 2).map(c => c[0]).join('').toUpperCase())}</span><span class="nm"><b>${esc(n)}</b><small>${esc(x.k.kode || '-')}</small></span><span class="pg-sf">${esc(x.q[0].replace(/\s*[–-]\s*Reguler$/, ''))}<small>${x.q[1]} - ${x.q[2]}</small></span></button>` }).join('') : `<div class="pg-kosong">${TIM_ERR ? 'Daftar karyawan belum bisa dimuat. Pastikan eduservice-karyawan.sql sudah dijalankan di Supabase.' : 'Belum ada karyawan lain yang terdaftar.'}</div>`;
    }
    async function muatTim() {
      if (!ME) return;
      try {
        const r = await db.rpc('daftar_karyawan'); TIM_ERR = !!r.error;
        if (r.error) { console.warn('daftar_karyawan', r.error.message); TIM = [] }
        else {
          TIM = r.data || [];
          const i = TIM.findIndex(k => k.id === ME.user.id);
          if (i >= 0) for (let h = 1; h <= 5; h++) POLA[h] = shiftKe(i).slice();
        }
      } catch (e) { TIM_ERR = true; console.warn(e) }
    }
    async function bukaPengajuan(j) {
      $('#pg-jenis').value = j === 'Standby / Ketersediaan' ? j : 'Tukar Shift'; PG_TUJUAN = '';
      const n = new Date(); while (n.getDay() === 0 || n.getDay() === 6) n.setDate(n.getDate() + 1); $('#pg-tgl').value = isoTgl(n); $('#pg-tgl').min = isoTgl(new Date()); $('#pg-cat').value = ''; pgRender(); md('pengajuan');
      if (!TIM.length) { await muatTim(); pgRender(); renderJadwal() }
    }
    document.addEventListener('click', e => {
      const j = e.target.closest('[data-pgj]'), k = e.target.closest('[data-pgk]');
      if (j) { $('#pg-jenis').value = j.dataset.pgj; pgRender() } else if (k) { PG_TUJUAN = k.dataset.pgk; pgRender() }
    });
    async function simpanPengajuan() {
      if (!ME) return;
      const k = TIM.find(x => x.id === PG_TUJUAN), tg = $('#pg-tgl').value, cat = $('#pg-cat').value.trim(), jenis = $('#pg-jenis').value;
      if (!k) return toast('Pilih karyawan tujuan dulu');
      if (!tg) return toast('Pilih tanggal dulu');
      if (tg < isoTgl(new Date())) return toast('Tanggal sudah lewat');
      const d = new Date(tg + 'T00:00');
      if (jenis === 'Tukar Shift') {
        if (d.getDay() === 0 || d.getDay() === 6) return toast('Tukar shift hanya untuk Senin sampai Jumat');
        if (shiftTgl(d, ME.user.id)[1] === shiftTgl(d, k.id)[1]) return toast('Jam shift kalian sama pada tanggal itu');
      }
      if (!cat) return toast('Isi catatan / alasan dulu');
      const btn = $('#pg-kirim'); btn.disabled = true;
      try {
        const r = await db.rpc('kirim_pengajuan', { p_ke: k.id, p_jenis: jenis, p_tanggal: tg, p_catatan: cat });
        if (r.error) return toast('Gagal mengirim: ' + r.error.message);
        md(); toast('\u2713 Pengajuan terkirim ke ' + (k.nama || k.kode));
        try { await mintaBantuan('pengajuan_shift', ME.prof.kode, cat, { jenis: jenis, tgl: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }), tujuan_id: k.id, tujuan: k.nama || k.kode, tukar_id: r.data }) } catch (e) { console.warn(e) }
        await muatTukar(); renderJadwal();
      } catch (e) { toast('Gagal mengirim, periksa koneksi'); console.warn(e) } finally { btn.disabled = false }
    }

    // ===== PROFIL =====
    let PF_OK = false, PFTAB = 'profil';
    // Draft profil: perubahan ditahan sampai "Simpan Pembaruan"; tombol hanya tampil bila ada perubahan
    let PF_D = null, PF_BASE = '', PF_FILES = [];
    const pfDraft = () => PF_D || (PF_D = JSON.parse(JSON.stringify(pfData())));
    function pfSnap() {
      const v = id => { const e = document.getElementById(id); return e ? String(e.value).trim() : '' }, d = PF_D || pfData();
      return JSON.stringify([v('pf-nama'), v('pf-wa'), v('pf-email'), v('pf-alma'), v('pf-ring'), v('pf-kuota'), d.spes, d.sert, PF_FILES.length]);
    }
    function pfCek() { const a = document.getElementById('pf-aksi'); if (a) a.style.display = (PF_BASE && pfSnap() !== PF_BASE) ? 'flex' : 'none' }
    const pfData = () => Object.assign({ wa: '', email: '', alma: '', ring: '', kuota: 5, spes: [], sert: [], bank: null }, ls(K('profil'), {}));
    function renderProfilHead() {
      const nama = ME.prof.nama || ME.prof.kode || 'Karyawan';
      tulis('pf-av', nama.split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase()); tulis('pf-h-nama', nama); tulis('pf-h-nik', '#' + (ME.prof.kode || '-'));
      tulis('pf-h-sub', 'Karyawan EduService • ' + (AKTIF.length ? AKTIF.length + ' tugas sedang dikerjakan' : 'siap menerima tugas'));
      tulis('pf-s1', '✓ ' + SELESAI.length + ' Tugas Selesai'); tulis('pf-s2', '⚙ ' + AKTIF.length + ' Tugas Aktif');
      tulis('pf-kap', 'Kapasitas Aktif: ' + (AKTIF.length + REVISI.length) + '/' + MAXK);
    }
    function renderProfil() {
      fotoTampil();
      const d = pfData(); MAXK = Number(d.kuota) || 5;
      $('#pf-nama').value = ME.prof.nama || ''; $('#pf-id').value = ME.user.email || ''; $('#pf-wa').value = d.wa || ME.prof.no_hp || ''; $('#pf-email').value = d.email || ME.prof.email_koresp || ''; $('#pf-alma').value = d.alma || ME.prof.almamater || ''; $('#pf-ring').value = d.ring || ME.prof.keahlian || ''; $('#pf-kuota').value = String(d.kuota);
      renderProfilList(d);
      tulis('pf-upd', ME.user.updated_at ? tgl(ME.user.updated_at) : '-');
      tulis('pf-sandi-upd', ME.user.updated_at ? ((n => n <= 0 ? 'hari ini' : n + ' hari lalu')(Math.floor((Date.now() - new Date(ME.user.updated_at)) / 864e5))) : '-');
      PF_D = null; PF_FILES = []; PF_BASE = pfSnap(); pfCek();
    }
    function renderProfilList(d) {
      $('#pf-spes').innerHTML = d.spes.length ? d.spes.map((s, i) => `<span class="xtg">${esc(s)} <b style="cursor:pointer" data-act="spesdel" data-i="${i}">✕</b></span>`).join('') : '<small>Belum ada bidang spesialisasi.</small>';
      $('#pf-sert').innerHTML = d.sert.length ? d.sert.map((s, i) => `<span class="xin" style="margin:0">📄 <u data-act="sertren" data-i="${i}" title="Klik untuk ubah nama">${esc(s)}</u> <b style="cursor:pointer" data-act="sertdel" data-i="${i}">✕</b></span>`).join('') : '<small>Belum ada berkas.</small>';
      tulis('pf-sert-n', d.sert.length ? '✓ ' + d.sert.length + ' Berkas Aktif' : '');
      $('#pf-bankbox').innerHTML = d.bank ? `<b>${esc(d.bank.bank)}</b><br><small>${esc(d.bank.no.replace(/.(?=.{4})/g, '•'))} • ${esc(d.bank.an)}</small>` : '<small>Belum ada rekening pencairan.</small>';
    }
    function pfTab(t) { PFTAB = t; document.querySelectorAll('.pf-g').forEach(e => e.style.display = e.dataset.tab === t ? '' : 'none'); document.querySelectorAll('#pf-tabs button').forEach(b => b.classList.toggle('bp', b.dataset.t === t)) }
    async function pfSimpan() {
      const d = pfDraft(); d.wa = $('#pf-wa').value.trim(); d.email = $('#pf-email').value.trim(); d.alma = $('#pf-alma').value.trim(); d.ring = $('#pf-ring').value.trim(); d.kuota = Number($('#pf-kuota').value) || 5; lsSet(K('profil'), d); MAXK = d.kuota;
      const nama = $('#pf-nama').value.trim(); let msg = '✓ Profil disimpan';
      const full = { nama: nama || ME.prof.nama, no_hp: d.wa || null, email_koresp: d.email || null, almamater: d.alma || null, keahlian: d.ring || null };
      let r = await db.from('profiles').update(full).eq('id', ME.user.id).select('id');
      if (r.error || !(r.data && r.data.length)) {
        const r2 = await db.from('profiles').update({ nama: full.nama, no_hp: full.no_hp }).eq('id', ME.user.id).select('id');
        r = r2.error ? r2 : (r2.data && r2.data.length ? { error: null } : { error: { message: 'tidak ada izin mengubah profil (RLS). Jalankan sql-data-identitas.sql' } });
        msg = r.error ? 'Tersimpan di perangkat, belum masuk database: ' + r.error.message : '✓ Tersimpan (kolom tambahan belum ada, jalankan sql-data-identitas.sql)'
      }
      if (!r.error) { ME.prof.nama = full.nama; ME.prof.no_hp = full.no_hp; $('#me-nama').textContent = full.nama }
      // unggah berkas yang tadi ditahan (hanya yang masih ada di daftar)
      const gagal = [];
      for (const it of PF_FILES.filter(x => d.sert.includes(x.name))) {
        try { const up = await db.storage.from('berkas').upload('sertifikat/' + ME.user.id + '/' + Date.now() + '_' + it.file.name.replace(/[^\w.\-]/g, '_'), it.file); if (up && up.error) gagal.push(it.name + ' (' + up.error.message + ')') } catch (e) { gagal.push(it.name) }
      }
      if (gagal.length) msg = 'Profil tersimpan, tapi berkas gagal diunggah: ' + gagal.join(', ');
      renderAll(); renderProfil(); toast(msg, msg === '✓ Profil disimpan' ? 1200 : 6000);
    }
    function pfData2(fn, langsung) {
      if (langsung) { const d = pfData(); fn(d); lsSet(K('profil'), d); if (PF_D) fn(PF_D); renderProfilList(PF_D || d); return }
      const d = pfDraft(); fn(d); renderProfilList(d); pfCek()
    }

    // ===== VERIFIKASI 2 LANGKAH (TOTP: Google/Microsoft Authenticator via Supabase MFA) =====
    let MFA_F = null, MFA_ENR = null, MFA_LOGIN = null;
    async function mfaStatus() {
      try { const r = await db.auth.mfa.listFactors(); MFA_F = ((r.data && r.data.totp) || []).find(f => f.status === 'verified') || null } catch (e) { console.warn(e) }
      tulis('mfa-txt', MFA_F ? '\u2713 Verifikasi 2 langkah aktif (Authenticator)' : 'Verifikasi 2 langkah belum aktif');
      tulis('mfa-btn', MFA_F ? 'Matikan' : 'Aktifkan');
    }
    async function mfaMulai() {
      if (MFA_F) return mfaMatikan();
      $('#mfa-err').style.display = 'none';
      try {
        const l = await db.auth.mfa.listFactors();
        for (const f of ((l.data && l.data.all) || [])) if (f.factor_type === 'totp' && f.status === 'unverified') await db.auth.mfa.unenroll({ factorId: f.id });
        const r = await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'EduService ' + Date.now() });
        if (r.error) return toast('Gagal memulai 2FA: ' + r.error.message);
        MFA_ENR = r.data; $('#mfa-qr').src = r.data.totp.qr_code; tulis('mfa-secret', r.data.totp.secret); $('#mfa-kode').value = ''; md('mfa');
      } catch (e) { toast('Gagal memulai 2FA: ' + e.message) }
    }
    async function mfaVerifikasi() {
      const e = $('#mfa-err'), say = m => { e.textContent = m; e.style.display = 'block' }, kode = $('#mfa-kode').value.replace(/\s/g, '');
      if (!MFA_ENR) return say('Mulai ulang dari tombol Aktifkan.');
      if (!/^\d{6}$/.test(kode)) return say('Masukkan 6 digit kode dari aplikasi.');
      const c = await db.auth.mfa.challengeAndVerify({ factorId: MFA_ENR.id, code: kode });
      if (c.error) return say('Kode salah atau kedaluwarsa.');
      md(); MFA_ENR = null; await mfaStatus(); toast('\u2713 Verifikasi 2 langkah aktif');
    }
    async function mfaMatikan() {
      if (!confirm('Matikan verifikasi 2 langkah?')) return;
      const r = await db.auth.mfa.unenroll({ factorId: MFA_F.id });
      if (r.error) return toast('Gagal mematikan 2FA: ' + r.error.message);
      await mfaStatus(); toast('Verifikasi 2 langkah dimatikan');
    }
    // true = boleh lanjut ke portal; false = butuh kode 2FA (modal dibuka) atau pengecekan gagal
    async function mfaGerbang() {
      try {
        const a = await db.auth.mfa.getAuthenticatorAssuranceLevel();
        if (a.error) throw a.error;
        if (a.data.nextLevel === 'aal2' && a.data.currentLevel !== 'aal2') {
          const l = await db.auth.mfa.listFactors(); MFA_LOGIN = ((l.data && l.data.totp) || [])[0];
          if (!MFA_LOGIN) throw new Error('faktor 2FA tidak ditemukan');
          $('#ml-kode').value = ''; $('#ml-err').style.display = 'none'; md('mfalogin'); return false
        }
        return true
      } catch (e) { console.warn(e); toast('Gagal memeriksa verifikasi 2 langkah: ' + e.message); db.auth.signOut().catch(() => { }); return false }
    }
    async function mfaMasuk() {
      const e = $('#ml-err'), say = m => { e.textContent = m; e.style.display = 'block' }, kode = $('#ml-kode').value.replace(/\s/g, '');
      if (!/^\d{6}$/.test(kode)) return say('Masukkan 6 digit kode dari aplikasi.');
      const r = await db.auth.mfa.challengeAndVerify({ factorId: MFA_LOGIN.id, code: kode });
      if (r.error) return say('Kode salah atau kedaluwarsa.');
      md(); const u = (await db.auth.getUser()).data.user;
      if (!(u && await bukaPortal(u))) { await db.auth.signOut(); toast('Akun ini bukan akun karyawan.') }
    }
    function mfaBatal() { md(); db.auth.signOut().catch(() => { }) }
    async function gantiSandi() {
      const e = $('#sd-err'), say = m => { e.textContent = m; e.style.display = 'block' }, a = $('#sd-baru').value, b = $('#sd-ulang').value;
      if (a.length < 6) return say('Sandi minimal 6 karakter.'); if (a !== b) return say('Kedua sandi tidak sama.');
      const r = await db.auth.updateUser({ password: a }); if (r.error) return say('Gagal: ' + r.error.message);
      md(); $('#sd-baru').value = $('#sd-ulang').value = ''; e.style.display = 'none'; ME.user.updated_at = new Date().toISOString(); tulis('pf-sandi-upd', 'hari ini'); toast('✓ Sandi berhasil diganti');
    }


    // ===== Rekening pencairan honor: Bank atau E-Wallet =====
    const BANK_L = { 'Bank': ['BCA', 'BRI', 'BNI', 'Mandiri', 'BSI', 'CIMB Niaga', 'Permata', 'BTN', 'SeaBank', 'Bank Jago', 'Lainnya'], 'E-Wallet': ['GoPay', 'OVO', 'DANA', 'ShopeePay', 'LinkAja', 'Lainnya'] };
    let BK_J = 'Bank';
    function bankRender(pilih) {
      document.querySelectorAll('[data-bkj]').forEach(b => b.classList.toggle('on', b.dataset.bkj === BK_J));
      const ew = BK_J === 'E-Wallet';
      tulis('bk-lbl1', ew ? 'NAMA E-WALLET' : 'NAMA BANK'); tulis('bk-lbl2', ew ? 'NOMOR HP / AKUN E-WALLET' : 'NOMOR REKENING');
      $('#bk-no').placeholder = ew ? 'Contoh: 081234567890' : 'Contoh: 1234567890';
      $('#bk-prov').innerHTML = BANK_L[BK_J].map(x => `<option>${esc(x)}</option>`).join('');
      if (pilih) { if (BANK_L[BK_J].includes(pilih)) $('#bk-prov').value = pilih; else { $('#bk-prov').value = 'Lainnya'; $('#bk-lain').value = pilih } }
      $('#bk-lain').hidden = $('#bk-prov').value !== 'Lainnya';
    }
    function bankBuka() {
      const b = pfData().bank || {}; BK_J = b.jenis === 'E-Wallet' ? 'E-Wallet' : 'Bank';
      $('#bk-lain').value = ''; bankRender(b.bank || ''); $('#bk-no').value = b.no || ''; $('#bk-an').value = b.an && b.an !== '-' ? b.an : ''; $('#bk-err').style.display = 'none'; md('bank');
    }
    document.addEventListener('click', e => { const t = e.target.closest('[data-bkj]'); if (t) { BK_J = t.dataset.bkj; $('#bk-lain').value = ''; bankRender() } });
    document.addEventListener('change', e => { if (e.target.id === 'bk-prov') $('#bk-lain').hidden = e.target.value !== 'Lainnya' });
    /* ===== Tarik honor: kirim permintaan ke admin (tabel penarikan_honor) ===== */
    async function honorTersedia() {
      const total = sumHonor(SELESAI) || 0;
      const q = await db.from('penarikan_honor').select('jumlah,status').eq('karyawan_id', ME.user.id);
      if (q.error) return { err: q.error.message, total, sisa: total };
      const sudah = (q.data || []).filter(x => x.status !== 'ditolak').reduce((t, x) => t + Number(x.jumlah || 0), 0);
      return { total, sudah, sisa: Math.max(0, total - sudah) };
    }
    /* Aturan: tombol aktif hanya tgl 10 & 25 (WIB) dan bila tidak ada revisi yang masih harus dikerjakan. Server (SQL) ikut memeriksa. */
    async function cekTarik() {
      try { const r = await db.rpc('cek_tarik_honor'); if (!r.error && r.data) { const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data; return { tglOk: !!d.tanggal_ok, rev: Number(d.revisi) || 0, boleh: !!d.boleh } } } catch (e) { }
      const wib = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })), hr = wib.getDate(), rev = REVISI.length, tglOk = hr === 10 || hr === 25;
      return { tglOk, rev, boleh: tglOk && rev === 0 };
    }
    function tglBerikut() {
      const w = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })), y = w.getFullYear(), m = w.getMonth(), d = w.getDate();
      const c = d < 10 ? new Date(y, m, 10) : d < 25 ? new Date(y, m, 25) : new Date(y, m + 1, 10);
      return c.toLocaleDateString('id-ID', { day: 'numeric', month: 'long' });
    }
    async function tkInfo() {
      try {
        if (!ME) return; const a = document.querySelector('[data-act="tarikhonor"]'); if (!a) return;
        const h = await honorTersedia(), c = await cekTarik(), tersedia = h.err ? '' : 'Tersedia ' + rp(h.sisa);
        a.classList.toggle('off', !c.boleh); a.setAttribute('aria-disabled', c.boleh ? 'false' : 'true');
        const alasan = c.boleh ? 'Bisa ditarik hari ini' : !c.tglOk ? 'Bisa ditarik tgl 10 & 25 · berikutnya ' + tglBerikut() : 'Selesaikan ' + c.rev + ' revisi dulu';
        tulis('tk-info', [alasan, tersedia].filter(Boolean).join(' · '));
      } catch (e) { }
    }
    async function tarikHonor() {
      const bk = pfData().bank;
      if (!bk) { toast('Isi rekening pencairan dulu (klik Ubah).'); return }
      const c = await cekTarik();
      if (!c.tglOk) { toast('Tarik honor hanya bisa tgl 10 & 25. Berikutnya ' + tglBerikut() + '.', 4500); return }
      if (c.rev > 0) { toast('Masih ada ' + c.rev + ' revisi yang harus dikerjakan. Selesaikan dulu.', 4500); return }
      const h = await honorTersedia();
      if (h.err) { toast('Fitur tarik honor belum aktif: jalankan SQL penarikan_honor di Supabase.', 5000); console.warn(h.err); return }
      if (h.sisa <= 0) { toast('Belum ada honor yang bisa ditarik. Honor dihitung dari tugas yang sudah selesai.', 4500); return }
      if (!confirm('Ajukan penarikan honor sebesar ' + rp(h.sisa) + '\nke ' + bk.bank + ' ' + bk.no + ' a.n. ' + bk.an + '?')) return;
      const r = await db.from('penarikan_honor').insert({ karyawan_id: ME.user.id, jumlah: h.sisa, bank_jenis: bk.jenis, bank_nama: bk.bank, bank_no: bk.no, bank_an: bk.an });
      if (r.error) { toast(/row-level security/i.test(r.error.message) ? 'Ditolak: hanya tgl 10 & 25 dan tanpa revisi tertunda.' : 'Gagal mengajukan: ' + r.error.message, 5000); return }
      toast('✓ Permintaan tarik honor ' + rp(h.sisa) + ' terkirim ke admin', 4000); tkInfo();
    }
    async function bankSimpan() {
      const err = $('#bk-err'), say = m => { err.textContent = m; err.style.display = 'block' };
      const ew = BK_J === 'E-Wallet', prov = $('#bk-prov').value, nama = prov === 'Lainnya' ? $('#bk-lain').value.trim() : prov;
      const no = $('#bk-no').value.replace(/[\s.\-]/g, ''), an = $('#bk-an').value.trim();
      if (!nama) return say('Isi nama ' + (ew ? 'e-wallet' : 'bank') + ' dulu.');
      if (!/^\d+$/.test(no)) return say('Nomor hanya boleh angka.');
      if (ew ? (no.length < 9 || no.length > 15) : (no.length < 6 || no.length > 20)) return say(ew ? 'Nomor e-wallet harus 9-15 digit (nomor HP).' : 'Nomor rekening harus 6-20 digit.');
      if (!an) return say('Isi nama pemilik rekening / akun.');
      pfData2(d => d.bank = { jenis: BK_J, bank: nama, no: no, an: an }, true);
      md(); toast('✓ Rekening disimpan', 1500);
      try { const r = await db.from('profiles').update({ bank_jenis: BK_J, bank_nama: nama, bank_no: no, bank_an: an }).eq('id', ME.user.id); if (r.error) console.warn('Kolom rekening di profiles belum ada, jalankan sql-profil-rekening.sql:', r.error.message) } catch (x) { console.warn(x) }
    }

    function renderLain() {
      renderRevisi(); renderRiwayat(); klRender(); renderJadwal(); renderProfilHead();
      if (!PF_OK) { renderProfil(); PF_OK = true }
      document.querySelectorAll('[data-tog]').forEach(e => e.classList.toggle('off', !lsB(e.dataset.tog)));
      tulis('lo-tugas', AKTIF.length ? AKTIF.length + ' Tugas Aktif' + (AKTIF[0] ? ' (#' + idOrd(AKTIF[0]) + ' ' + AKTIF[0].judul + ')' : '') : 'Tidak ada tugas aktif'); tulis('lo-rev', REVISI.length ? REVISI.length + ' Menunggu Tinjauan' : 'Tidak Ada Tiket');
    }
    const _leave = leave; leave = function () { PF_OK = false; UP = []; DS = {}; _leave() };
    document.addEventListener('click', e => {
      const t = e.target.closest('[data-tog]'); if (t && ME) { lsSet(K(t.dataset.tog), !lsB(t.dataset.tog)); t.classList.toggle('off', !lsB(t.dataset.tog)); if (t.dataset.tog === 'kilat') renderJadwal(); return }
      const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, id = b.dataset.id, A = semuaAset().find(x => x.id === id);
      const X = {
        pedoman: () => info('Pedoman Garansi Revisi', '<p><b>Respons revisi:</b> kirim hasil sebelum tenggat tiket.</p><br><p><b>Cakupan:</b> sesuai catatan klien/dosen pengampu; di luar itu dianggap permintaan baru.</p><br><p><b>Mutu:</b> Turnitin &lt; 15%, format sesuai panduan, tanpa melanggar kerahasiaan klien.</p>'),
        csv: csvRiwayat, cetak: () => { go('riwayat'); window.print() }, rwreset: () => { $('#rw-q').value = ''; $('#rw-kat').value = ''; $('#rw-per').value = '0'; rwRender(1) },
        klcat: () => { KAT = b.dataset.k; klRender() }, klprev: () => A && klPrev(A), klunduh: () => A && klUnduh(A), klsalin: () => A && navigator.clipboard.writeText(A.teks).then(() => { tambahPakai(A.id); klRender(); toast('✓ Sintaks disalin') }).catch(() => toast('Gagal menyalin, gunakan Unduh')),
        unggahref: () => klForm(null), kledit: () => A && klForm(A), kldel: () => klHapus(), kelola: () => { const all = semuaAset(); info('Kelola Kategori / Folder', Object.keys(KATL).map(k => `<div class="xin xr xsb"><b>${KATL[k]}</b><span class="xb xbm">${all.filter(x => x.kat === k).length} berkas</span></div>`).join('') + '<small style="display:block;margin-top:10px">Unggahan baru otomatis masuk ke kategori yang sedang dipilih.</small>') },
        wk: () => { WKOFF = b.dataset.d === '0' ? 0 : WKOFF + Number(b.dataset.d); renderJadwal() }, jdf: () => { JF = b.dataset.f; renderJadwal() }, ajukan: () => bukaPengajuan(b.dataset.j), arsip: () => { ARSIP = !ARSIP; renderJadwal() },
        pftab: () => pfTab(b.dataset.t), pfsimpan: pfSimpan, pfbatal: () => { renderProfil(); toast('Perubahan dibatalkan', 1200) },
        spesadd: () => { const v = (prompt('Nama bidang spesialisasi:') || '').trim(); if (v) pfData2(d => d.spes.push(v)) }, spesdel: () => pfData2(d => d.spes.splice(Number(b.dataset.i), 1)),
        sertadd: () => $('#pf-sert-f').click(), fotoadd: () => $('#pf-foto-f').click(), notifdel: () => { const i = Number(b.dataset.i), n = NOTIF[i]; if (n) { notifTutup([n.t]); NOTIF.splice(i, 1) } bell() }, notifclear: () => { notifTutup(NOTIF.map(n => n.t)); NOTIF.length = 0; bell() }, sertren: () => { const i = Number(b.dataset.i), lama = pfDraft().sert[i], n = prompt('Ubah nama berkas:', lama); if (n && n.trim()) { PF_FILES.forEach(x => { if (x.name === lama) x.name = n.trim() }); pfData2(d => { d.sert[i] = n.trim() }) } }, sertdel: () => { const i = Number(b.dataset.i), lama = pfDraft().sert[i]; PF_FILES = PF_FILES.filter(x => x.name !== lama); pfData2(d => d.sert.splice(i, 1)) },
        bankubah: bankBuka, tarikhonor: tarikHonor,
        sandi: () => { $('#sd-err').style.display = 'none'; md('sandi') }, mfa: mfaMulai
      };
      if (X[a]) X[a]();
    });
    document.addEventListener('change', e => {
      if (e.target.id === 'kl-file') { const f = e.target.files[0]; if (f) { KL_FILE = f; tulis('klf-file-n', '📄 ' + f.name + ' (' + Math.ceil(f.size / 1024) + ' KB)'); if (!$('#klf-judul').value.trim()) $('#klf-judul').value = f.name.replace(/\.[^.]+$/, '') } e.target.value = '' }
      if (e.target.id === 'pf-sert-f') { const f = e.target.files[0]; if (f) { PF_FILES.push({ name: f.name, file: f }); pfData2(d => d.sert.push(f.name)); toast('Berkas ditambahkan, klik Simpan Pembaruan', 2500) } e.target.value = '' }
    });

    // ===== navigasi & modal (selaras desain) =====
    function showView(v) { document.getElementById('v-login').hidden = v !== 'login'; document.getElementById('v-dash').hidden = v !== 'dash'; if (v === 'dash') showPage('ringkasan'); window.scrollTo(0, 0); return false }
    function showPage(p) { if ((p === 'bursa' || p === 'revisi' || p === 'aktif') && typeof ME !== 'undefined' && ME) muatSemua(true); if (p === 'profil' && typeof ME !== 'undefined' && ME && typeof mfaStatus === 'function') mfaStatus();['ringkasan', 'bursa', 'aktif', 'revisi', 'riwayat', 'koleksi', 'jadwal', 'profil'].forEach(n => document.getElementById('p-' + n).hidden = n !== p); document.getElementById('sopbtn').hidden = p !== 'ringkasan'; document.getElementById('jedabtn').hidden = p !== 'ringkasan'; document.getElementById('sopjam').hidden = p !== 'jadwal'; document.querySelectorAll('#v-dash .nav a[data-page]').forEach(a => a.classList.toggle('on', a.dataset.page === p)); window.scrollTo(0, 0); return false }
    function go(p) { return showPage(p === 'tugas' ? 'aktif' : p) }
    function md(n) { document.querySelectorAll('.mdl').forEach(e => e.hidden = true); if (n) { const e = document.getElementById('m-' + n); if (e) e.hidden = false } return false }
    function openSop(o) { return md(o ? 'sop' : '') }
    function openLogout(o) { return md(o ? 'out' : '') }
    function pfTab(a, id) { document.querySelectorAll('#v-dash .pf-tabs a').forEach(x => x.classList.toggle('on', x === a)); const e = document.getElementById(id); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' }); return false }
    function bell() { toast(typeof BURSA !== 'undefined' && BURSA.length ? '\u{1F514} ' + BURSA.length + ' tugas tersedia di bursa' : 'Tidak ada notifikasi baru'); return false }
    document.addEventListener('keydown', e => { if (e.key === 'Escape') md(); if (e.key === 'Enter' && (e.target.id === 'nik' || e.target.id === 'pw')) masuk() });
    document.addEventListener('click', e => { const a = e.target.closest('a[href="#"]'); if (a) e.preventDefault() }, true);
    function renderProfilList(d) {
      $('#pf-spes').innerHTML = d.spes.length ? d.spes.map((s, i) => `<span>${esc(s)} <b style="cursor:pointer" data-act="spesdel" data-i="${i}">\u2715</b></span>`).join('') : '<small>Belum ada bidang spesialisasi.</small>';
      $('#pf-sert').innerHTML = d.sert.length ? d.sert.map((s, i) => `<span><u data-act="sertren" data-i="${i}" title="Klik untuk ubah nama">${esc(s)}</u> <b style="cursor:pointer" data-act="sertdel" data-i="${i}">\u2715</b></span>`).join('') : '<small>Belum ada berkas.</small>';
      tulis('pf-sert-n', d.sert.length ? d.sert.length + ' Berkas Aktif' : '');
      $('#pf-bankbox').innerHTML = d.bank ? `<b>${esc(d.bank.bank)}${d.bank.jenis === 'E-Wallet' ? ' <small style="font-weight:500">(E-Wallet)</small>' : ''}</b><code>${esc(d.bank.no.replace(/.(?=.{4})/g, '\u2022'))} \u2022 ${esc(d.bank.an)}</code>` : '<small>Belum ada rekening pencairan.</small>';
      tulis('pf-bkjenis', d.bank && d.bank.jenis === 'E-Wallet' ? 'E-Wallet' : 'Bank'); tkInfo();
    }
    const _rl = renderLain; renderLain = function () { _rl(); document.querySelectorAll('[data-ck]').forEach(e => e.checked = ls(K('ck:' + e.dataset.ck), e.dataset.ck !== 'c1')) };
    document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.ck; if (k && ME) { lsSet(K('ck:' + k), e.target.checked); toast('\u2713 Preferensi disimpan') } });


    // ===== FITUR TAMBAHAN: jeda istirahat, notifikasi, pengingat deadline, bantuan HR =====
    const NOTIF = [];
    let UNREAD = 0, seenRev = null;
    function bellRender() { const b = document.querySelector('#v-dash .bell'); if (b) b.classList.toggle('on', UNREAD > 0) }
    function pushNotif(t, silent) { { const nx = notifX(); if (nx.list.includes(t + '@' + nx.h)) return } NOTIF.unshift({ t: t, w: new Date() }); NOTIF.length = Math.min(NOTIF.length, 30); UNREAD++; bellRender(); if (!silent) toast('\u{1F514} ' + t); try { if (!silent && window.Notification && Notification.permission === 'granted') new Notification('EduService', { body: t }) } catch (e) { console.warn(e) } }
    function bell() { UNREAD = 0; bellRender(); info('Notifikasi', NOTIF.length ? '<div style="text-align:right;margin-bottom:6px"><a href="#" data-act="notifclear" style="color:#b91c1c;font-weight:600;font-size:12px">Hapus semua</a></div>' + NOTIF.map((n, i) => `<div class="xin" style="display:flex;justify-content:space-between;gap:10px"><span><b>${esc(n.t)}</b><br><small>${tgl(n.w)}</small></span><b style="cursor:pointer;color:#b91c1c" title="Hapus" data-act="notifdel" data-i="${i}">✕</b></div>`).join('') : '<small>Belum ada notifikasi.</small>'); return false }
    const notifX = () => { const h = new Date().toISOString().slice(0, 10); return { h, list: (ls(K('notifx'), []) || []) } };
    function notifTutup(ts) { const { h, list } = notifX(); ts.forEach(t => { if (!list.includes(t + '@' + h)) list.push(t + '@' + h) }); lsSet(K('notifx'), list.slice(-100)) }
    const jedaSisa = () => { const t = Number(ls(K('jeda'), 0)) - Date.now(); return t > 0 ? t : 0 };
    function jedaRender() { const b = $('#jedabtn'); if (!b) return; const t = jedaSisa(); b.innerHTML = t ? 'Istirahat ' + Math.ceil(t / 60000) + ' mnt &middot; Akhiri' : 'Jeda Istirahat'; if (t) tulis('top-status', 'Sedang Istirahat') }
    function jeda() { if (!ME) return false; if (jedaSisa()) { lsSet(K('jeda'), 0); toast('Jeda diakhiri. Selamat bekerja!') } else { lsSet(K('jeda'), Date.now() + 3600000); toast('Jeda istirahat 60 menit dimulai') } renderJadwal(); return false }
    const _rj = renderJadwal; renderJadwal = function () { _rj(); jedaRender() };
    const _kl = klaim; klaim = function (id, btn) { if (jedaSisa()) return alert('Kamu sedang jeda istirahat. Akhiri jeda dulu untuk mengambil tugas.'); return _kl(id, btn) };
    setInterval(() => { if (ME) jedaRender() }, 30000);
    setInterval(() => {
      if (!ME || ls(K('ck:c3'), true) === false) return;
      const D = ls(K('diingat'), {}); let ch = 0;
      AKTIF.forEach(o => { if (!o.deadline) return; const m = (new Date(o.deadline) - Date.now()) / 60000; if (m > 0 && m <= 120 && !D[o.id]) { D[o.id] = 1; ch = 1; pushNotif('Deadline kurang dari 2 jam: ' + o.judul) } });
      if (ch) lsSet(K('diingat'), D)
    }, 60000);
    async function mintaBantuan(jenis, nik, catatan, detail) { const r = await db.from('permintaan_bantuan').insert({ user_id: ME ? ME.user.id : null, nik: nik || null, jenis: jenis, catatan: catatan || null, detail: detail || null }); return r.error }
    // Nomor WhatsApp Admin EduService (format internasional tanpa +)
    const ADMIN_WA = '6285792304673';
    function kirimHR(jenis) {
      const nik = String((ME && ME.prof && ME.prof.kode) || (($('#nik') || {}).value) || '').trim();
      const reset = jenis === 'reset_sandi';
      const teks = (reset
        ? 'Halo Admin EduService, saya lupa PIN / kata sandi Portal Karyawan dan mohon dibantu reset.'
        : 'Halo Admin EduService, saya mengalami kendala akses Portal Karyawan dan mohon bantuannya.')
        + (nik ? '\nNIK: ' + nik : '\nNIK: (isi NIK kamu)');
      const w = window.open('https://wa.me/' + ADMIN_WA + '?text=' + encodeURIComponent(teks), '_blank', 'noopener');
      if (!w) location.href = 'https://wa.me/' + ADMIN_WA + '?text=' + encodeURIComponent(teks);
      // catat juga permintaannya di database (jika tabel tersedia), tanpa mengganggu pengguna
      try { mintaBantuan(jenis, nik, reset ? 'Minta reset kata sandi (via WhatsApp)' : 'Kendala akses (via WhatsApp)').catch(() => { }) } catch (e) { }
    }

    // ===== FITUR TAHAP 3: jadwal per karyawan, honor, template admin, status pengajuan, auto-assign =====
    async function muatTambahan() {
      if (!ME) return; const uid = ME.user.id;
      await muatTim();
      try { const r = await db.from('jadwal_karyawan').select('hari,nama,mulai,selesai').eq('user_id', uid); if (r.error) console.warn('jadwal_karyawan', r.error.message); (r.data || []).forEach(x => { if (x.hari >= 0 && x.hari <= 6) POLA[x.hari] = x.mulai ? [x.nama || 'Shift', x.mulai, x.selesai || ''] : ['Libur', '', ''] }) } catch (e) { console.warn(e) }
      try { const r = await db.from('koleksi_template').select('id,kat,ext,judul,ket,tags,teks,dibuat').eq('aktif', true); (r.data || []).forEach(x => { const id = 'db-' + x.id; if (!ASET.some(a => a.id === id)) ASET.push({ id: id, kat: x.kat || 'format', ext: x.ext || 'txt', judul: x.judul, ket: x.ket || '', tags: x.tags || [], tgl: String(x.dibuat || '').slice(0, 10), teks: x.teks || '', mime: 'text/plain' }) }) } catch (e) { console.warn(e) }
      try {
        const r = await db.from('koleksi').select('id,judul,kategori,keterangan,tautan,dibuat'); if (r.error) console.warn('koleksi', r.error.message);
        const km = c => { c = String(c || '').toLowerCase(); return /ppt|slide/.test(c) ? 'ppt' : /syntax|data|spss|olah/.test(c) ? 'syntax' : /jurnal|literatur|pustaka/.test(c) ? 'jurnal' : 'format' };
        (r.data || []).forEach(x => { const id = 'adm-' + x.id; if (!ASET.some(a => a.id === id)) ASET.push({ id: id, kat: km(x.kategori), ext: 'link', judul: x.judul, ket: x.keterangan || x.kategori || '', tags: x.kategori ? [x.kategori] : [], tgl: String(x.dibuat || '').slice(0, 10), teks: x.tautan || '', tautan: x.tautan || '', mime: 'text/plain' }) })
      } catch (e) { console.warn(e) }
      await muatKoleksiKar();
      await muatTukar();
    }
    setInterval(() => { if (ME) muatTukar().then(() => { if (ME) renderJadwal() }) }, 15000);
    let _aa = false;
    async function autoAssign() {
      if (_aa || !ME || ls(K('ck:c1'), false) !== true || jedaSisa() || AKTIF.length + REVISI.length >= MAXK) return;
      const sp = (pfData().spes || []).map(x => String(x && x.nama || x).toLowerCase()), now = Date.now();
      const o = BURSA.find(o => { const t = o.deadline ? new Date(o.deadline) - now : -1; return t > 0 && t <= 6 * 36e5 && (!sp.length || sp.some(x => (o.layanan + ' ' + o.judul).toLowerCase().includes(x))) });
      if (!o) return; _aa = true;
      try { const { data } = await db.from('pesanan').update({ spesialis_id: ME.user.id, status: 'dikerjakan' }).eq('id', o.id).is('spesialis_id', null).select('id'); if (data && data.length) { pushNotif('Auto-assign: tugas "' + o.judul + '" otomatis diambil'); muatSemua(true) } } catch (e) { console.warn(e) }
      _aa = false
    }
    setInterval(autoAssign, 60000);

    // cegah zoom cubit di iOS Safari dan zoom Ctrl+scroll / Ctrl +/-
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(e => document.addEventListener(e, ev => ev.preventDefault()));
    document.addEventListener('wheel', ev => { if (ev.ctrlKey) ev.preventDefault() }, { passive: false });
    document.addEventListener('keydown', ev => { if ((ev.ctrlKey || ev.metaKey) && ['+', '-', '=', '0'].includes(ev.key)) ev.preventDefault() });
    ['pf-nama', 'pf-wa', 'pf-email', 'pf-alma', 'pf-ring', 'pf-kuota'].forEach(id => { const e = document.getElementById(id); if (e) ['input', 'change'].forEach(ev => e.addEventListener(ev, pfCek)) });

    /* ===== Foto profil (tersimpan di storage 'berkas' + profiles.foto_path, terbaca admin) ===== */
    let FOTO_C = { path: null, url: null, exp: 0 };
    function fotoPasang(url) {
      document.querySelectorAll('#pf-avbox,#rk-av').forEach(el => { el.style.backgroundImage = url ? 'url("' + url + '")' : ''; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; const sp = el.querySelector('span'); if (sp) sp.style.visibility = url ? 'hidden' : ''; if (el.id === 'rk-av') el.style.color = url ? 'transparent' : '' });
    }
    async function fotoTampil() {
      if (!ME || !ME.prof || !ME.prof.foto_path) return fotoPasang('');
      const p = ME.prof.foto_path;
      if (FOTO_C.path === p && FOTO_C.exp > Date.now()) return fotoPasang(FOTO_C.url);
      try { const r = await db.storage.from('berkas').createSignedUrl(p, 3600); if (r.data && r.data.signedUrl) { FOTO_C = { path: p, url: r.data.signedUrl, exp: Date.now() + 3300000 }; fotoPasang(FOTO_C.url) } else if (r.error) console.warn('foto', r.error.message) } catch (e) { console.warn(e) }
    }
    function fotoKecil(f) { return new Promise((ok, no) => { const img = new Image(), u = URL.createObjectURL(f); img.onload = () => { const r = Math.min(1, 512 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? ok(b) : no(new Error('gagal memproses gambar')), 'image/jpeg', 0.85) }; img.onerror = () => no(new Error('berkas bukan gambar')); img.src = u }) }
    document.addEventListener('change', async e => {
      if (!e.target || e.target.id !== 'pf-foto-f') return;
      const f = e.target.files[0]; e.target.value = ''; if (!f || !ME) return;
      if (!/^image\//.test(f.type)) return toast('Pilih berkas gambar (JPG/PNG).');
      if (f.size > 10 * 1024 * 1024) return toast('Ukuran foto maksimal 10 MB.');
      toast('Mengunggah foto…');
      try {
        const blob = await fotoKecil(f), path = 'foto/' + ME.user.id + '/foto-' + Date.now() + '.jpg', lama = ME.prof.foto_path;
        const up = await db.storage.from('berkas').upload(path, blob, { contentType: 'image/jpeg' });
        if (up.error) return toast('Gagal mengunggah foto: ' + up.error.message);
        const pr = await db.from('profiles').update({ foto_path: path }).eq('id', ME.user.id).select('id');
        if (pr.error || !(pr.data && pr.data.length)) return toast('Foto terunggah, tapi gagal dicatat di database: ' + (pr.error ? pr.error.message : 'tidak ada izin (jalankan sql-data-identitas.sql)'));
        if (lama && lama !== path && lama.indexOf('foto/' + ME.user.id + '/') === 0) db.storage.from('berkas').remove([lama]).catch(() => { }); ME.prof.foto_path = path; FOTO_C = { path: null, url: null, exp: 0 }; await fotoTampil(); toast('✓ Foto profil diperbarui');
      } catch (x) { toast('Gagal memproses foto: ' + x.message) }
    });
  
