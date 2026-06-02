# Panduan Firebase AMAN Invoice

Panduan ini untuk tahap berikutnya. MVP AMAN Invoice saat ini tetap berjalan lokal dengan IndexedDB, jadi Firebase belum wajib dipasang kecuali Anda ingin memakai Hosting, Analytics, Auth, Firestore, atau Cloud Backup.

## 1. Buat Project Firebase

1. Buka Firebase Console.
2. Buat project baru, misalnya `aman-invoice`.
3. Google Analytics boleh dinyalakan nanti. Untuk MVP lokal, aplikasi tetap bisa berjalan tanpa Analytics.

## 2. Android App

1. Di Firebase Console, tambah aplikasi Android.
2. Isi package name:

```text
id.web.amandigital.amaninvoice
```

3. Isi app nickname, misalnya `AMAN Invoice Android`.
4. Download file `google-services.json`.
5. Simpan file itu di:

```text
android/app/google-services.json
```

Project Android sudah punya Google Services Gradle plugin. Plugin hanya aktif jika file `google-services.json` ada.

## 3. Web App

1. Di Firebase Console, tambah aplikasi Web.
2. Simpan konfigurasi Firebase Web untuk tahap integrasi fitur cloud.
3. Jangan commit API config bersama secret lain. Firebase Web config bukan password, tetapi tetap perlu dirapikan melalui `.env` saat fitur cloud dibuat.

Contoh nama env Vite untuk nanti:

```text
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
```

## 4. Firebase Hosting Opsional

Untuk hosting static PWA:

1. Install Firebase CLI.
2. Login:

```bash
firebase login
```

3. Inisialisasi hosting:

```bash
firebase init hosting
```

4. Pilih folder public:

```text
dist
```

5. Karena AMAN Invoice adalah React SPA, jawab rewrite ke `index.html`: `Yes`.
6. Build lalu deploy:

```bash
npm run build
firebase deploy --only hosting
```

## 5. Fitur Cloud Yang Belum Aktif

Tahap cloud berikutnya sebaiknya dibuat bertahap:

1. Auth: login owner.
2. Firestore: mirror data profil, pelanggan, item, dokumen, pembayaran.
3. Storage: logo usaha dan backup JSON.
4. Rules: batasi akses data per user.
5. Sync: tetap offline-first, lalu sinkron saat online.

Jangan aktifkan Firestore/Storage tanpa security rules yang jelas.
