# AMAN Invoice

AMAN Invoice adalah aplikasi PWA + Android APK untuk penawaran, invoice, pembayaran, kwitansi, pelanggan, item, laporan ringkas, export dokumen, share WhatsApp, backup/restore JSON, dan penyimpanan lokal IndexedDB.

## Status MVP

- Data usaha awal kosong dan bisa diubah dari Pengaturan.
- Dokumen mendukung penawaran, invoice, kwitansi, pembayaran sebagian/lunas, arsip, restore, dan hapus permanen.
- Penawaran mendukung jenis pengadaan, approval pelanggan, follow-up owner, panel outstanding quote, dan metadata ini ikut masuk export CSV/JSON serta pesan WhatsApp.
- Preview dokumen mendukung logo, pilihan template, export PDF/JPG, export JSON, salin pesan, dan share WhatsApp.
- Pelanggan memiliki detail ringkas, riwayat dokumen, piutang, shortcut WhatsApp, statement siap salin/kirim, export CSV, dan export JSON.
- Laporan memiliki reminder invoice overdue/jatuh tempo sesuai pengaturan profil, pesan siap salin/kirim WhatsApp, notifikasi lokal saat app terbuka, log follow-up, dan export CSV.
- Data Safety tersedia di Pengaturan dengan checksum backup, audit relasi lokal, export audit JSON, dan snapshot otomatis sebelum restore.
- Launch readiness, verifier release, dan fondasi Pro & Cloud tersedia di Pengaturan. Cloud sync belum mengirim data di MVP ini, tetapi metadata target cloud bisa disimpan dan paket cloud manual bisa diexport.

## Scripts

```bash
npm run dev
npm run lint
npm test
npm run build
npm run verify
npm run verify:release
npx cap sync android
npm run android:debug
npm run android:release
npm run android:verify-release
```

## Output Android

APK debug dibuat oleh Gradle wrapper di:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

APK release signed dibuat di:

```text
android/app/build/outputs/apk/release/app-release.apk
release/aman-invoice-release-signed.apk
```

Gunakan `npm run android:release` untuk membuat APK release, lalu `npm run android:verify-release`
untuk cek signature/alignment dan menyalin APK final ke folder `release/`.

Keystore release lokal ada di `android/keystores/` dan kredensial signing ada di
`android/release-signing.properties`. Simpan backup keduanya dengan aman karena update APK berikutnya
harus memakai keystore yang sama.

## Hosting Subfolder

Build web memakai asset relatif agar bisa dipasang di subfolder seperti:

```text
https://amandigital.web.id/aman-invoice1/
```

Paket upload cPanel tersedia di:

```text
release/aman-invoice1-web-dist-relative-assets.zip
```

Upload dan extract isi ZIP langsung ke folder `public_html/aman-invoice1`, bukan ke folder `dist`
baru di dalamnya.

File `.htaccess` ikut disalin ke hasil build untuk cache rule cPanel. Kalau folder hosting diganti dari
`/aman-invoice1/`, sesuaikan `RewriteBase` dan target fallback di `public/.htaccess` sebelum build.

## Firebase

Panduan awal Firebase tersedia di:

```text
docs/firebase-setup.md
```

## Catatan Data

Data utama tetap lokal di IndexedDB perangkat. Backup/restore memakai JSON versi `aman-invoice-v1` dengan checksum untuk backup baru. Saat restore, aplikasi memeriksa file backup dan mengunduh snapshot data lama sebelum menimpa IndexedDB.
