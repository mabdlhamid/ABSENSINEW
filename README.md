# API Magang CI

Backend Express, Prisma, dan MySQL untuk laporan serta kehadiran peserta magang.

## Struktur kode

| File | Fungsi |
| --- | --- |
| `src/app.js` | Konfigurasi Express dan penanganan error |
| `src/routes.js` | Daftar endpoint dan aturan akses |
| `src/controllers/` | Login, akun dan pengaturan magang, kegiatan, serta kehadiran |
| `src/middlewares/` | Autentikasi, pemeriksaan role, dan respons error |
| `src/utils/` | Validasi, token, password, tanggal, dan hubungan kegiatan dengan kehadiran |
| `prisma/` | Skema dan migrasi database |

## Menjalankan lokal

Isi `DATABASE_URL` dan `JWT_SECRET` di `.env`, lalu jalankan

```bash
npm install
npm run db:generate
npm run db:deploy
npm run dev
```

Gunakan `npm run user:create-admin` untuk membuat akun admin pertama.

## Pengaturan magang oleh admin

Semua endpoint berikut memerlukan token akun `ADMIN` pada header `Authorization: Bearer <token>`.
Daftar `GET /api/users` menyertakan `pengaturanMagang` untuk akun peserta.

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| GET | `/api/users/:id/pengaturan-magang` | Membaca mentor dan periode peserta |
| PATCH | `/api/users/:id/pengaturan-magang` | Mengatur mentor atau tanggal magang peserta |

`:id` adalah ID akun peserta. Contoh body PATCH

```json
{
  "ciUserId": "UUID_AKUN_MENTOR",
  "tanggalMulai": "2026-12-17",
  "tanggalSelesai": "2027-03-16"
}
```

Field dapat dikirim sebagian. `ciUserId: null` melepas mentor. Tanggal mulai dan selesai
harus lengkap setelah perubahan. Periode dihitung dari tanggal mulai setiap bulan, misalnya
17 Desember sampai 16 Januari, lalu 17 Januari sampai 16 Februari. Tanggal akhir mengikuti
tanggal selesai magang. Bulan yang lebih pendek memakai hari terakhir bulan tersebut.
Maksimal 60 periode didukung. Perubahan ditolak jika laporan aktif berada di luar rentang baru.
Peserta perlu memiliki tanggal mulai dan selesai sebelum mengirim laporan.

Admin dapat menonaktifkan akun melalui `PATCH /api/users/:id` dengan `{"aktif": false}`.
Mentor hanya dapat melihat dan meninjau laporan peserta yang ditugaskan kepadanya.
Edit profil mandiri belum disediakan.

## Hubungan kegiatan dan kehadiran

Kegiatan yang disimpan mencatat `HADIR` untuk peserta dan tanggal yang sama dalam satu transaksi.
Beberapa kegiatan pada satu hari memakai satu catatan kehadiran. Jika kegiatan terakhir dipindah
ketika revisi, catatan hadir otomatis dihapus selama belum memiliki waktu check-in atau check-out.
Laporan lama tanpa catatan kehadiran ditampilkan sebagai hadir berdasarkan tanggal kegiatan.

Peserta dapat mengajukan `IZIN` atau `SAKIT` dengan alasan melalui `POST /api/kehadiran`.
Pengajuan menunggu persetujuan Admin atau Mentor CI yang ditugaskan. Pada tanggal dengan
izin atau sakit, kegiatan tidak dapat dibuat. Peserta tidak dapat menghapus kiriman.
Admin dapat meminta revisi dengan catatan. Peserta hanya dapat mengedit saat status `PERLU_REVISI`,
lalu kiriman kembali ke `MENUNGGU`.

`GET /api/kehadiran?dari=YYYY-MM-DD&sampai=YYYY-MM-DD` mengembalikan kehadiran beserta
daftar kegiatan per peserta dan tanggal sesuai akses role. `PATCH /api/kehadiran/:id/persetujuan`
menerima `DISETUJUI`, `PERLU_REVISI`, atau `DITOLAK` pada field `status`. Hanya admin dapat
meminta revisi. `catatan` wajib untuk revisi dan penolakan.
Tidak ada status alpa otomatis untuk tanggal yang belum memiliki catatan.
