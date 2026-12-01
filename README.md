<div align="center">

<!-- HEADER BANNER -->
<img width="100%" src="https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=12,20,35&height=220&section=header&text=GoPay%20API&fontSize=70&fontColor=ffffff&animation=twinkling&fontAlignY=38&desc=QRIS%20Dinamis%20%7C%20Verifikasi%20Pembayaran%20%7C%20Self-Hosted&descAlignY=58&descSize=19"/>

<!-- TYPING ANIMATION -->
<a href="https://github.com/kazamaofficial-git/gopay-api">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=22&pause=1000&color=61DAFB&center=true&vCenter=true&random=false&width=650&height=50&lines=GoPay+Merchant+API+Gateway+%F0%9F%92%B3;Cetak+QRIS+Dinamis+dalam+Hitungan+Milidetik+%E2%9A%A1;Cek+Pembayaran+Otomatis+%26+Anti+Klaim+Ganda+%F0%9F%9B%A1%EF%B8%8F;Dokumentasi+Publik+Langsung+di+Web+%F0%9F%93%96" alt="Typing SVG" />
</a>

<br/><br/>

<!-- PROJECT BADGES -->
<p align="center">
  <img src="https://img.shields.io/badge/node-%3E%3D18-6DA55F?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js"/>
  <img src="https://img.shields.io/badge/express-4.x-404d59?style=for-the-badge&logo=express&logoColor=61DAFB" alt="Express"/>
  <img src="https://img.shields.io/badge/QRIS-EMVCo-E4405F?style=for-the-badge" alt="QRIS"/>
  <img src="https://img.shields.io/badge/docker-ready-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker"/>
  <img src="https://img.shields.io/badge/license-MIT-yellow?style=for-the-badge" alt="MIT"/>
</p>

<!-- SOCIAL BADGES -->
<p align="center">
  <a href="https://www.kazamasite.biz.id" target="_blank">
    <img src="https://img.shields.io/badge/🌐_Website-4285F4?style=for-the-badge&logoColor=white" alt="Website"/>
  </a>
  <a href="https://www.instagram.com/kazamaofficial.ig" target="_blank">
    <img src="https://img.shields.io/badge/Instagram-E4405F?style=for-the-badge&logo=instagram&logoColor=white" alt="Instagram"/>
  </a>
  <a href="https://t.me/DhilzzKZ" target="_blank">
    <img src="https://img.shields.io/badge/Telegram-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white" alt="Telegram"/>
  </a>
  <a href="https://t.me/kazamachannel" target="_blank">
    <img src="https://img.shields.io/badge/Channel-Updates-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white" alt="Channel"/>
  </a>
</p>

</div>

---

# 💫 Tentang Proyek

**GoPay API** adalah gateway self-hosted untuk akun **GoPay / GoBiz Merchant** buatan **[Kazama Tech](https://github.com/kazamaofficial-git)**. Satu server, satu API: toko online, bot, atau backend apa pun bisa menerima pembayaran QRIS tanpa membuka aplikasi merchant.

- 💳 **QRIS Dinamis**: ubah QRIS statis GoBiz jadi QRIS bernominal, lengkap dengan CRC16 EMVCo
- 🔍 **Verifikasi Otomatis**: cocokkan nominal dan waktu transaksi, satu transaksi hanya bisa diklaim satu `trx_id`
- 🧾 **Halaman Bayar**: link `/qr/:id` siap kirim ke pembeli, ada hitung mundur dan cek otomatis
- 📖 **Dokumentasi Publik**: panduan integrasi, contoh kode, dan deploy ada langsung di web (`/docs`)
- 🔐 **Aman**: API key timing-safe, rate limit endpoint publik, gambar QR dibuat lokal

> [!WARNING]
> Proyek tidak resmi dan tidak berafiliasi dengan PT GoTo Gojek Tokopedia Tbk / GoPay. Endpoint yang dipakai bisa berubah sewaktu-waktu, dan polling terlalu agresif bisa memicu pembatasan akun. Risiko ditanggung pengguna.

---

# ✨ Fitur

<div align="center">
  <table>
    <tr>
      <td width="50%" align="center">
        <h3>💳 QRIS Dinamis</h3>
        <p>Generate QRIS dengan nominal tepat langsung di server, tanpa API pihak ketiga.</p>
      </td>
      <td width="50%" align="center">
        <h3>🔍 Cek Pembayaran</h3>
        <p>Verifikasi transaksi lunas (SETTLEMENT/CAPTURE) dengan proteksi klaim ganda.</p>
      </td>
    </tr>
    <tr>
      <td width="50%" align="center">
        <h3>🧾 Halaman Bayar</h3>
        <p>UI neobrutalism responsif: QR, timer 5 menit, status real-time, dan struk singkat.</p>
      </td>
      <td width="50%" align="center">
        <h3>📊 Riwayat Mutasi</h3>
        <p>Ambil transaksi QRIS, GoPay, dan kartu dalam rentang waktu bebas.</p>
      </td>
    </tr>
  </table>
</div>

---

# 🚀 Mulai Cepat

```bash
git clone https://github.com/kazamaofficial-git/gopay-api.git
cd gopay-api
npm install
cp .env.example .env      # isi API_KEY dan QRIS_STATIC
npm run login             # login OTP GoBiz, cukup sekali
npm start
```

Setelah server berjalan, buka alamat berikut di browser:

| 🔗 Alamat | 📝 Isi |
|---|---|
| `/` | Halaman depan |
| `/docs` | Dokumentasi publik, contoh kode, dan panduan deploy |
| `/qr/:id` | Halaman bayar untuk pembeli |
| `/health` | Health check |

### ⚙️ Konfigurasi `.env`

| Variabel | Wajib | Keterangan |
|---|:---:|---|
| `API_KEY` | ✅ | Kunci rahasia endpoint backend, buat yang panjang dan acak |
| `QRIS_STATIC` | ✅ | Isi QRIS statis dari aplikasi GoBiz (diawali `000201`) |
| `GOPAY_MERCHANT_ID` | ➖ | ID merchant GoBiz (disarankan) |
| `PORT` | ➖ | Bawaan `3000` |
| `PUBLIC_BASE_URL` | ➖ | Alamat publik untuk membentuk `qris_url`, contoh `https://api.tokomu.id` |
| `TRUST_PROXY` | ➖ | Jumlah proxy di depan server, bawaan `1` (Nginx) |
| `RATE_LIMIT_TRANSACTIONS_MAX` | ➖ | Maksimal request `/transactions` & `/transactions/all` per IP per window, bawaan `30` |
| `RATE_LIMIT_TRANSACTIONS_WINDOW_MS` | ➖ | Panjang window rate limit dalam milidetik, bawaan `60000` |
| `SESSION_FILE` | ➖ | Lokasi file sesi (access + refresh token), bawaan `.GOPAY_SESI_JANGAN_DIHAPUS.json` |

> **Catatan keamanan — API key.** Cara yang disarankan adalah header `X-Api-Key`.
> Query `?api_key=` masih diterima demi kompatibilitas, tetapi kunci ikut tercatat di
> access log server/proxy, riwayat browser, dan header `Referer`. Jangan pakai query
> string di produksi; gunakan header.
>
> **Catatan keamanan — file sesi.** `SESSION_FILE` berisi `access_token` dan
> `refresh_token` dalam bentuk plaintext (file `0600`). Siapa pun yang
> bisa membaca file itu bisa membaca mutasi merchant. Jangan commit, jangan ikutkan ke
> backup yang keluar dari host, dan hapus lalu `npm run login` ulang bila host dicurigai
> bocor. Batasi juga izin direktori sesi (mis. `chmod 700 data`) saat deploy.

---

# 🔌 API Endpoint

| Method | Path | Akses | Fungsi |
|---|---|:---:|---|
| `GET` `POST` | `/create-qris` | 🔑 | Buat QRIS dinamis |
| `GET` `POST` | `/check-payment` | 🔑 | Cek pembayaran masuk |
| `GET` | `/qr/:id` | 🌐 | Halaman bayar pembeli |
| `GET` | `/api/qr-status/:id` | 🌐 | Status satu QRIS |
| `GET` | `/transactions` | 🔑 | Riwayat mutasi |
| `GET` | `/transactions/all` | 🔑 | Semua transaksi bulan ini |
| `GET` | `/token-status` | 🔑 | Status sesi GoPay |
| `GET` | `/api/logs` | 🔑 | Log aktivitas |
| `GET` | `/health` | 🌐 | Health check |

🔑 butuh header `X-Api-Key` · 🌐 publik

### 📄 Riwayat mutasi (`/transactions`)

`startTime`/`endTime` dalam unix detik (opsional; bawaan 3 hari terakhir). `pageSize`
adalah ukuran **per halaman** (1–100, bawaan `100`) — semua halaman diikuti, jadi
respon berisi seluruh mutasi dalam rentang, bukan hanya halaman pertama.

```json
{
  "success": true,
  "source": "analytics",
  "count": 137,
  "truncated": false,
  "total_amount": "4850000",
  "data": { "transactions": [ { "amount": 25000, "status": "settlement", "time": "..." } ] }
}
```

| Field | Arti |
|---|---|
| `source` | `analytics` atau `journal` — sumber yang benar-benar dipakai |
| `count` | jumlah baris yang dikembalikan |
| `truncated` | `true` = mentok di `HISTORY_MAX_ITEMS`, total belum tentu lengkap |

**Sumber ganda.** Analytics dicoba lebih dulu. Bila kosong atau gagal (selain 401),
endpoint journal (`/journals/search`) dipakai sebagai cadangan — journal adalah buku
besar, sehingga mutasi yang belum muncul di analytics tetap bisa terbaca. Bila sesi
mati (401), kedua sumber tidak dicoba karena butuh token yang sama.

Pantau `source` beberapa hari: kalau pada jam tutup toko nilainya selalu `journal`,
artinya analytics memang tertinggal dan laporan harian sebaiknya memakai journal.

### 🙏 Kredit

Basis proyek ini: **[kazamaofficial-git/gopay-api](https://github.com/kazamaofficial-git/gopay-api)** (MIT).

Pagination dan sumber kedua (journal) diadaptasi dari
**[kavionn/gobiz-payment](https://github.com/kavionn/gobiz-payment)** (MIT) — semuanya ada
di satu berkas, [`gobiz.js`](https://github.com/kavionn/gobiz-payment/blob/main/gobiz.js):

| Yang dipakai di sini | Berkas & fungsi asal |
|---|---|
| Bentuk request `POST /journals/search` (query DSL, header `application/vnd.journal.v1+json`) | `gobiz.js` → `getTransactionsJournal()` |
| Urutan sumber: analytics dulu, journal sebagai cadangan | `gobiz.js` → `getHistory()` |
| Parameter `from` / `size` / `start_time` / `end_time` | `gobiz.js` → `getTransactionsAnalytics()` |

Dua hal yang sengaja berbeda dari implementasi asal: di sana fallback hanya aktif bila
**bentuk** respons salah (respons kosong langsung dianggap selesai), dan login memakai
`curl` sehingga password muncul di argumen proses. Di sini fallback juga aktif saat
analytics mengembalikan nol baris, dan login memakai sesi berbasis token.

### 📥 Contoh Request

```bash
# 1. Buat QRIS Rp 25.000
curl "https://api.tokomu.id/create-qris?amount=25000" -H "X-Api-Key: API_KEY_KAMU"

# 2. Cek pembayaran (selalu kirim trx_id)
curl "https://api.tokomu.id/check-payment?amount=25000&trx_id=TRX-XXXXXXXX" -H "X-Api-Key: API_KEY_KAMU"
```

```json
{
  "success": true,
  "paid": true,
  "transaction": {
    "transaction_id": "gopay-internal-tx-id",
    "amount": 25000,
    "payer_issuer": "GoPay / BCA",
    "transaction_time": "2026-11-01T10:02:12.000Z"
  }
}
```

Parameter lengkap, kode error, dan contoh Node.js / PHP / Python ada di **`/docs`**.

---

# ☁️ Deploy

<p align="left">
  <img src="https://img.shields.io/badge/PM2-2B037A?style=for-the-badge&logo=pm2&logoColor=white" alt="PM2"/>
  <img src="https://img.shields.io/badge/docker-%232496ED.svg?style=for-the-badge&logo=docker&logoColor=white" alt="Docker"/>
  <img src="https://img.shields.io/badge/Nginx-%23009639.svg?style=for-the-badge&logo=nginx&logoColor=white" alt="Nginx"/>
  <img src="https://img.shields.io/badge/cPanel-FF6C2C?style=for-the-badge&logo=cpanel&logoColor=white" alt="cPanel"/>
</p>

```bash
# 🟢 VPS dengan PM2
pm2 start server.js --name gopay-api && pm2 save

# 🐳 Docker — image dari GHCR
docker compose pull
docker compose run --rm gopay-api node login.js   # login OTP sekali
docker compose up -d
```

### 🔑 Login tanpa OTP (sesi dari browser)

`/goid/token` punya rate limit: beberapa percobaan dalam waktu dekat menghasilkan
`goid:error:ratelimited` dan harus menunggu sekitar 30 menit. Bila OTP sedang tidak
bisa dipakai, ambil sesi dari browser dan simpan langsung:

1. Buka `https://portal.gofoodmerchant.co.id` dengan DevTools → **Network**, filter `goid/token`.
2. Login dengan nomor HP + OTP (4 digit, berlaku 12 menit).
3. Klik request `/goid/token`, buka **Response**, salin `access_token` dan `refresh_token`.
4. Simpan ke server:

```bash
docker compose run --rm gopay-api node save-session.js '<access_token>' '<refresh_token>'
```

Token adalah kredensial: jangan ditaruh di riwayat shell bersama, dan `./data` harus
tetap `0700` dengan file `0600`. Setelah tersimpan, refresh token memperpanjang sesi
otomatis — tidak perlu login ulang sampai token itu dicabut.

### 🐳 Catatan Docker

**Image.** `ghcr.io/gersur/gopay-api` — tag `main` (setiap push ke `main`), `latest`,
`sha-xxxxxxx`, dan `vX.Y.Z` untuk rilis bertag. Package GHCR baru bersifat **private**:
jadikan public di halaman Packages, atau `docker login ghcr.io` dengan token
ber-`read:packages` di host tujuan. Pilih tag lain dengan `IMAGE_TAG=sha-abc1234`.

**Jaringan.** Tidak ada `ports:` sama sekali — container tidak mendengarkan di LAN
maupun tailnet. Satu-satunya jalan masuk adalah jaringan docker yang sama, default
`hermes_default` (tempat Hermes berjalan):

```bash
curl http://gopay-api:3000/health          # dari container di jaringan itu
```

Ganti jaringan lewat `DOCKER_NETWORK=nama-jaringan` di `.env` (jaringan harus sudah
ada). Kalau memang perlu diakses dari host, tambahkan sendiri `ports:` — dan taruh
reverse proxy ber-TLS di depannya, karena API ini memakai API key polos di header.

**Memori.** Idle sekitar 60–80 MB RSS. Yang paling berpengaruh adalah heap V8: container
menjalankan `NODE_OPTIONS=--max-old-space-size=128 --max-semi-space-size=2`, jadi V8
tidak menumbuhkan heap melebihi 128 MB walau proses berjalan lama. `mem_limit: 192m`
memberi ruang untuk heap + overhead V8/native, dan `memswap_limit: 256m` mencegah
container memakai swap berlebihan di host kecil.

**Least privilege (sudah di-set di `docker-compose.yml`).**

| Setting | Efek |
|---|---|
| `user: 1000:1000` | jalan sebagai user `node`, bukan root |
| `read_only: true` | root filesystem tidak bisa ditulis |
| `tmpfs /tmp` | satu-satunya area tulis sementara, `noexec,nosuid` |
| `cap_drop: ALL` + `no-new-privileges` | tidak ada capability Linux sama sekali |
| `pids_limit: 128` | membatasi fork bomb |
| `mem_limit: 192m` / `cpus: 0.5` | batas sumber daya container |
| `NODE_OPTIONS=--max-old-space-size=128` | heap V8 dibatasi, tidak tumbuh tanpa batas |
| bind mount `./data` | hanya direktori sesi yang persisten |

**Sesi.** `SESSION_FILE=/app/data/session.json` ada di `./data` (bind mount), jadi
bertahan saat container dibuat ulang. Login OTP cukup sekali; setelah itu refresh token
dipakai otomatis.

Direktori itu **harus bisa ditulis uid 1000**, karena container jalan sebagai user
`node` — kalau tidak, container gagal membuat file sesi:

```bash
mkdir -p data && sudo chown 1000:1000 data
```

Isinya token plaintext — jangan commit (`data/` sudah di-.gitignore dan .dockerignore)
dan jangan ikutkan ke backup yang keluar dari host.

**CI.** `.github/workflows/docker-publish.yml`: setiap push ke `main` menjalankan tes,
lalu build **multi-arch (amd64 + arm64)** dan push ke GHCR; PR hanya build tanpa push;
tag `v*` menghasilkan tag semver.

> 💡 **cPanel**: pilih Node.js **18.x**, startup file `server.js`, lalu jalankan `bash scripts/setup.sh`.
> 💡 **Pterodactyl**: login di lokal, upload semua file termasuk file sesi, startup command `node server.js`.
> ⚠️ Hosting serverless gratis (Vercel, Netlify, Render Free) tidak cocok karena file sesi login hilang saat container tidur.

---

# 🗂️ Struktur Proyek

```
gopay-api/
├── server.js                 # titik masuk (VPS, cPanel, Pterodactyl, Docker)
├── login.js                  # titik masuk login OTP: npm run login
├── src/
│   ├── app.js                # rakit Express, middleware, static
│   ├── server.js             # listen, timer background, shutdown
│   ├── config/               # baca .env, semua konstanta
│   ├── routes/               # system, qris, payment
│   ├── services/             # qris (EMVCo), session, transaction, payment, checkout, history, gojek.client
│   ├── stores/               # penyimpanan in-memory: QRIS dan klaim transaksi
│   ├── middleware/           # api-key, rate-limit, async-handler, error-handler
│   ├── cli/login.js          # alur login OTP interaktif
│   └── utils/                # logger, ids, errors, phone
├── public/                   # situs neobrutalism: index, docs, pay, 404, assets/
├── scripts/setup.sh          # persiapan VPS / cPanel
├── test/                     # unit test (npm test)
├── Dockerfile
└── docker-compose.yml
```

### 🧪 Pengembangan

```bash
npm run dev    # nodemon
npm test       # unit test QRIS, CRC16, normalisasi nomor
```

---

# 💻 Tech Stack

<p align="left">
  <img src="https://img.shields.io/badge/node.js-6DA55F?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js"/>
  <img src="https://img.shields.io/badge/express.js-%23404d59.svg?style=for-the-badge&logo=express&logoColor=%2361DAFB" alt="Express.js"/>
  <img src="https://img.shields.io/badge/javascript-%23323330.svg?style=for-the-badge&logo=javascript&logoColor=%23F7DF1E" alt="JavaScript"/>
  <img src="https://img.shields.io/badge/html5-%23E34F26.svg?style=for-the-badge&logo=html5&logoColor=white" alt="HTML5"/>
  <img src="https://img.shields.io/badge/css3-%231572B6.svg?style=for-the-badge&logo=css3&logoColor=white" alt="CSS3"/>
  <img src="https://img.shields.io/badge/Nodemon-%23323330.svg?style=for-the-badge&logo=nodemon&logoColor=%BBDEAD" alt="Nodemon"/>
</p>

---

# 📬 Kontak & Dukungan

<p align="center">
  <a href="https://t.me/DhilzzKZ"><img src="https://img.shields.io/badge/Chat_Owner-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white" alt="Chat Owner"/></a>
  <a href="https://t.me/kazamachannel"><img src="https://img.shields.io/badge/Update_Channel-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white" alt="Channel"/></a>
  <a href="https://github.com/kazamaofficial-git/gopay-api/issues"><img src="https://img.shields.io/badge/Laporkan_Bug-black?style=for-the-badge&logo=github&logoColor=white" alt="Issues"/></a>
</p>

<p align="center">⭐ Kalau proyek ini membantu, kasih bintang di repo ya!</p>

<div align="center">

<!-- FOOTER -->
<img width="100%" src="https://capsule-render.vercel.app/api?type=waving&color=gradient&customColorList=12,20,35&height=120&section=footer"/>

**Dibuat dengan ☕ oleh [Kazama Tech](https://github.com/kazamaofficial-git)** · [MIT License](LICENSE)

</div>
