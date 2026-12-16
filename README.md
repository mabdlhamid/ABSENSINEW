# API Magang CI

Express 5 + Prisma 6 + MySQL.

## Menjalankan

```bash
npm install
cp .env.example .env        # isi DATABASE_URL dan JWT_SECRET
npm run db:deploy           # jalankan migration
npm run db:generate
npm run user:create-admin
npm run dev
```

`npm test` berjalan tanpa database. `npm run format` merapikan kode.

## Alur sebuah request

```
routes  ->  middlewares  ->  controllers  ->  services  ->  database
            (login, role)    (input/output)   (aturan bisnis)
                                  |
                             validators, responses
```

| Folder            | Isinya                                             |
| ----------------- | -------------------------------------------------- |
| `src/routes`      | Daftar endpoint dan siapa yang boleh mengaksesnya  |
| `src/controllers` | Ambil input, panggil service, kirim response       |
| `src/services`    | Aturan bisnis dan query database                   |
| `src/validators`  | Pemeriksaan input                                  |
| `src/responses`   | Bentuk JSON yang dikirim ke klien                  |
| `src/constants`   | Nama role dan status                               |

## Aturan tim

1. Controller tidak berisi aturan bisnis atau query.
2. Gagal? `throw badRequest("...")` dan kawan-kawan (`src/utils/httpError.js`). Tidak perlu try/catch.
3. Jangan menulis string status/role langsung. Pakai `src/constants/master.js`.
4. Query kegiatan wajib lewat `filterAkses()` agar data yang sudah dihapus tidak muncul.
5. Semua ID berupa UUID.

## Tabel master

`roles`, `status_peserta`, `status_kegiatan`, `status_kehadiran`, `status_persetujuan`,
`status_monitoring`. Kode mencari baris lewat kolom `nama`, jadi jangan mengganti isinya.
Menambah status baru: buat migration berisi `INSERT`, lalu daftarkan di `constants/master.js`.

## Endpoint

| Method | URL                        | Akses                        |
| ------ | -------------------------- | ---------------------------- |
| POST   | /api/auth/login            | publik                       |
| GET    | /api/auth/me               | semua role                   |
| GET    | /api/users                 | ADMIN                        |
| POST   | /api/users                 | ADMIN                        |
| PATCH  | /api/users/:id             | ADMIN                        |
| GET    | /api/kegiatan              | semua role (dibatasi)        |
| GET    | /api/kegiatan/:id          | semua role (dibatasi)        |
| POST   | /api/kegiatan              | PESERTA                      |
| PATCH  | /api/kegiatan/:id          | PESERTA                      |
| DELETE | /api/kegiatan/:id          | PESERTA (soft delete)        |
| PATCH  | /api/kegiatan/:id/status   | MENTOR_CI, ADMIN             |
| POST   | /api/kegiatan/:id/feedback | MENTOR_CI, ADMIN             |
