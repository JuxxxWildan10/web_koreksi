# KoreksiUAS — Pemindai & Koreksi Jawaban 50 Soal (A–E)

Aplikasi web OMR (*Optical Mark Recognition*) berbasis React + Vite + HTML5 Canvas untuk mengoreksi lembar jawaban ujian (50 soal pilihan ganda A/B/C/D/E) secara otomatis langsung di browser.

## Fitur Utama

1. **Upload / Input Kunci Jawaban Guru (50 Soal A/B/C/D/E)**
   - Upload file `.csv`, `.txt`, atau `.json` (beserta tombol unduh contoh CSV).
   - Tempel teks cepat (`1.A 2.B ...`, hasil copy dari Excel, atau deret 50 huruf `ABCDE...`).
   - Scan langsung foto LJK kunci jawaban milik guru.
   - Grid interaktif 1–50 dan penyimpanan otomatis di `localStorage`.

2. **Template LJK A4 Siap Cetak & Simulasi**
   - Cetak A4 atau unduh PNG template LJK 50 soal dilengkapi 4 *fiducial markers* di sudut.
   - Generator sampel LJK siswa untuk uji coba pemindai instan.

3. **Scan Lembar Jawab Siswa (Foto / Batch / Kamera Live)**
   - Deteksi otomatis 4 sudut + koreksi perspektif (*homography warp*) dan kalibrasi 4 sudut manual.
   - Pengaturan sensitivitas arsiran (`Pensil Tipis`, `Normal`, `Tinta Tebal`) serta koreksi manual per nomor.
   - Menampilkan jumlah **Benar / 50**, Salah, Kosong, Ganda, Nilai (0–100), dan overlay visual hijau/merah/biru.

4. **Rekap Nilai Kelas & Analisis Butir Soal**
   - Statistik rata-rata, nilai tertinggi/terendah, analisis % benar per soal (1–50), dan ekspor `.csv` untuk Excel.

## Menjalankan Lokal

```bash
npm install
npm run dev
```

## Deploy ke Vercel

Proyek ini sudah dilengkapi `vercel.json` untuk Vite SPA. Hubungkan repositori GitHub ini di Vercel dan deploy langsung (Build Command: `npm run build`, Output Directory: `dist`).

