# Spill the Ompreng!

Website pengaduan dan pemantauan publik terkait Program Makan Bergizi Gratis (MBG). Frontend menggunakan HTML, CSS, dan JavaScript sehingga dapat dipasang langsung di GitHub Pages.

## Struktur folder

- `index.html` — halaman website.
- `styles.css` — desain responsif bernuansa oranye.
- `js/app.js` — form, grafik, timeline, klasifikasi kategori, dan integrasi real-time.
- `js/config.js` — konfigurasi URL dan anon/publishable key Supabase.
- `assets/logo-spill-the-ompreng.jpg` — logo yang dikirim.
- `supabase/schema.sql` — tabel database, RLS, trigger statistik, storage privat, dan publikasi Realtime.
- `supabase/functions/classify-report/index.ts` — Edge Function untuk klasifikasi kategori dengan OpenAI API.

## 1. Coba mode demo

Buka `index.html` di browser atau jalankan lewat ekstensi Live Server di VS Code. Grafik dan timeline berisi **data simulasi**, bukan laporan nyata. Formulir dalam mode demo hanya menguji alur tampilan dan tidak menyimpan atau mengirim data ke server.

## 2. Upload ke GitHub Pages

1. Buat repository GitHub baru.
2. Upload seluruh isi folder ini ke root repository. Pastikan `index.html` ada langsung di root.
3. Buka **Settings → Pages**.
4. Pada bagian Build and deployment, pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu simpan.
5. Buka URL GitHub Pages setelah deployment selesai.

Website dapat ditampilkan sebagai frontend statis. Agar pengaduan tersimpan lintas perangkat, dashboard real-time, upload bukti, dan AI aktif, lakukan konfigurasi Supabase berikut.

## 3. Database dan real-time dengan Supabase

1. Buat project di Supabase.
2. Buka **SQL Editor**, lalu jalankan seluruh file `supabase/schema.sql`.
3. Dari **Project Settings → API**, salin Project URL dan anon/publishable key.
4. Isi `js/config.js` seperti ini:

```js
window.APP_CONFIG = {
  SUPABASE_URL: "https://PROJECT-REF.supabase.co",
  SUPABASE_ANON_KEY: "ANON_ATAU_PUBLISHABLE_KEY",
  EVIDENCE_BUCKET: "evidence-private"
};
```

5. Commit perubahan `js/config.js` ke repository.
6. Pastikan Realtime aktif pada project Supabase. SQL sudah menambahkan tabel statistik agregat dan timeline ke publication `supabase_realtime`.

Setelah konfigurasi benar, badge berubah menjadi **REAL-TIME AKTIF**. Setiap laporan baru yang masuk akan menambah rekap statistik melalui trigger database. Dashboard yang sedang terbuka akan menerima pembaruan melalui Supabase Realtime.

### Pemisahan data privat dan data publik

- `report_submissions` menyimpan nama pelapor, kronologi, lokasi rinci, dan path bukti. Tidak ada akses SELECT publik.
- Bucket `evidence-private` bersifat privat; file bukti tidak memiliki URL publik.
- `report_stats_*` hanya berisi agregat jumlah laporan per kategori, wilayah, dan bulan.
- `public_timeline` hanya berisi ringkasan yang telah ditinjau dan dianonimkan oleh admin. Admin perlu memasukkan ringkasan ke tabel ini setelah moderasi.
- Jangan membuat policy publik untuk membaca `report_submissions` atau bucket bukti.

## 4. Aktifkan klasifikasi AI

AI dijalankan melalui Supabase Edge Function sehingga API key tidak ditaruh di file frontend atau repository GitHub.

Pasang Supabase CLI, lalu jalankan dari direktori project:

```bash
supabase login
supabase link --project-ref PROJECT_REF
supabase secrets set OPENAI_API_KEY=ISI_API_KEY_OPENAI
supabase secrets set OPENAI_MODEL=gpt-4o-mini
supabase functions deploy classify-report
```

Fungsi `classify-report` menerima teks kronologi, lalu meminta model mengembalikan kategori dengan format terstruktur. Bila AI tidak tersedia, frontend memakai pencocokan kata kunci sederhana sebagai fallback. Fallback tersebut **bukan AI** dan hasilnya perlu diperiksa pengelola.

Jangan pernah memasukkan OpenAI API key atau Supabase service-role key ke `js/config.js`, file HTML, maupun repository publik. Atur API key sebagai Supabase Function Secret. Saat opsi kategorisasi otomatis dipakai, teks kronologi dikirim ke penyedia AI untuk menghasilkan saran kategori. Jelaskan pemrosesan ini dalam kebijakan privasi dan ingatkan pelapor agar tidak menuliskan identitas anak, NIK, alamat rumah, atau data sensitif lainnya.

## 5. Prosedur pengelolaan laporan

1. Laporan masuk ke tabel privat `report_submissions`.
2. Trigger database memperbarui angka statistik agregat secara otomatis.
3. Admin memeriksa kelengkapan, indikasi spam, bukti, dan kemungkinan data pribadi.
4. Jika layak dipublikasikan, admin membuat ringkasan tanpa identitas pelapor dan memasukkannya ke `public_timeline`.
5. Jika akan diteruskan ke BGN, pengelola melakukannya melalui kanal resmi secara terpisah. Website ini tidak otomatis mengirim laporan ke BGN.

Angka di dashboard berarti **jumlah laporan yang diterima platform**, bukan jumlah pelanggaran atau kasus yang sudah terbukti. AI hanya membantu kategori administratif; AI tidak memverifikasi kebenaran laporan atau membuat diagnosis medis. Status platform juga bukan bukti BGN telah menerima atau menindaklanjuti pengaduan.

## 6. Hal yang perlu ditambah sebelum dipakai publik

Versi ini adalah starter prototype untuk proyek kuliah, bukan layanan pengaduan produksi. Sebelum menerima data publik secara luas, tambahkan login dan halaman admin, CAPTCHA/rate limiting, pemeriksaan keamanan file di sisi server, audit akses, kebijakan privasi dan retensi data, serta prosedur respons untuk laporan berisiko tinggi. Frontend publik menggunakan anon/publishable key dengan RLS; untuk produksi, pertimbangkan memindahkan proses penerimaan dan upload ke Edge Function dengan validasi dan pembatasan laju.

## Dokumentasi teknis

- Supabase Realtime: https://supabase.com/docs/guides/realtime
- Supabase Edge Functions: https://supabase.com/docs/guides/functions
- OpenAI Structured Outputs: https://developers.openai.com/api/docs/guides/structured-outputs
