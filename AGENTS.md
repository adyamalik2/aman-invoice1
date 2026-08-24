# AMAN Invoice — Panduan Proyek

Aplikasi pembuatan invoice, nota, dan surat penawaran untuk UMKM. Bagian dari
ekosistem **AMAN Digital** milik Malik (Adya Malik).

Bahasa kerja: **Bahasa Indonesia**, termasuk komentar kode dan pesan commit.

---

## Sebelum menyatakan sesuatu rusak

Repo ini punya test suite (`npm test`, Vitest). **Satu test sudah gagal sejak
sebelum Agustus 2026** dan itu bukan regresi:

```
tests/utils.test.ts > document calculations
  > "derives invoice payment status from payments"
  AssertionError: expected 'overdue' to be 'unpaid'
```

Sebabnya: fixture memakai `dueDate: '2026-06-08'` yang kini sudah lewat,
sehingga `deriveInvoiceStatus` mengembalikan `overdue`. **Test time-bomb yang
rusak karena kalender**, bukan karena kode aplikasi.

Jangan pakai kegagalan ini sebagai alasan menggagalkan pekerjaan lain, dan
jangan perbaiki tanpa diminta — kalau diperbaiki, pakai tanggal relatif
(`Date.now()`), bukan tanggal tetap yang akan basi lagi.

---

## Aksesibilitas — pola yang berlaku

Tombol berisi **ikon saja** wajib punya `aria-label`, bukan cuma `title`.
Ikon di dalamnya sudah `aria-hidden="true"`, jadi tanpa `aria-label` tombol
itu tidak punya nama yang bisa dibacakan pembaca layar.

Pola yang dipakai (jangan diubah, ikuti untuk tombol baru):

```jsx
<button type="button" className="icon-btn" title="Hapus item" aria-label="Hapus item" onClick={...}>
  <X className="h-4 w-4" aria-hidden="true" />
</button>
```

Field input/textarea wajib punya label terhubung. Di form pembuatan dokumen,
sebagian dibungkus `<label>`, dan field "Catatan" utama memakai
`id` + `aria-labelledby` ke heading-nya. Keduanya sah — ikuti yang paling
cocok dengan tata letaknya.

---

## APK

- Capacitor 8, `webDir: "dist"`, **tanpa `server.url`** → aset dibundel di
  dalam APK. Tidak ada live-update, tidak ada Remote Config.
- **Deploy web tidak memengaruhi APK terpasang sama sekali.** Perubahan
  source baru berlaku kalau APK dibangun ulang dan dipasang. Jangan klaim
  sebaliknya.
- **Jangan** jalankan `adb`, `npx cap sync`, Gradle build, membuat signed
  APK, atau menyentuh keystore tanpa diminta.
- Firebase project aplikasi ini **terpisah** dari aplikasi AMAN lain.

Repo ini punya beberapa script Android/rilis (`android:release`,
`android:verify-release`, `verify:release`). **Jangan dijalankan** kecuali
Malik meminta secara eksplisit.

---

## Perintah

```bash
npm run dev
npm run build      # tsc -b && vite build
npm run lint
npm test           # vitest run  (lihat catatan test gagal di atas)
npm run verify     # lint + test + build
```

---

## Merawat dokumen

Kalau Anda menemukan jebakan baru di repo ini, atau Malik memutuskan sesuatu
yang tidak terlihat dari kode, **perbarui berkas ini dalam commit yang sama**.
Dokumen basi lebih berbahaya daripada tidak ada dokumen.

Keputusan yang berdampak ke seluruh ekosistem dicatat di `KEPUTUSAN.md` repo
situs utama (`aman-digital`), bukan di sini. Yang di sini khusus repo ini saja.

---

Konteks ekosistem yang lebih luas ada di repo situs utama
(`aman-digital`): `AGENTS.md`, `KEPUTUSAN.md`, `STATUS.md`.
