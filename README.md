# Arus

Download manager untuk Windows. Dibangun dengan Rust dan Tauri, memakai WebView2 yang sudah ada di sistem.

![Tampilan Arus](site/assets/app-main.png)

## Unduh

Installer terbaru ada di halaman [Releases](https://github.com/arielbudinex-oss/Arus-Download-Manager/releases/latest). Untuk Windows 10 dan 11, 64-bit. Tidak perlu akun.

Sejak 1.1.3, Arus memeriksa rilis, mengunduh paket pembaruan bertanda tangan di latar belakang, dan menerapkannya langsung lewat **Restart & update**. Tidak ada installer yang dijalankan. Pembaruan menunggu sampai tidak ada unduhan aktif atau berbagi LAN. Versi 1.1.2 dan lebih lama tetap perlu installer terbaru sekali untuk mendapatkan updater. Mulai 1.1.4, paket yang sudah diverifikasi disimpan lokal dan dipakai ulang setelah Arus dibuka lagi, dan dialog menampilkan fingerprint SHA-256 paket. Di 1.1.5, jendela konsol saat pembukaan dihilangkan, semua ikon memakai sudut membulat dari satu master transparan, dan paket membawa ekstensi browser 1.4.1. Di 1.1.6, Arus menyiapkan pemasangan ekstensi browser sekali klik lewat Chrome Web Store dan Edge Add-ons; setelah ekstensi terbit, satu persetujuan di Settings > Capture cukup untuk memasangnya otomatis. Ekstensi 1.4.1 tidak berubah. Di 1.1.7, kepekatan kaca bisa diatur lewat slider, sisa tampilan di tepi jendela pada sebagian PC dihilangkan, istilah seperti Liquid glass tidak lagi dipaksa diterjemahkan, dan dialog pembaruan dibuat lebih ringkas tanpa bilah progres.

Situs: https://arus.xinet.id/

## Fitur

- Beberapa koneksi per file. Default 16, bisa diatur antara 1 sampai 32.
- HLS dan DASH: segmen diunduh terpisah lalu digabung dengan ffmpeg.
- Antrean, jadwal unduhan, dan prioritas.
- Batas kecepatan global atau per unduhan.
- Verifikasi SHA-256 setelah file selesai.
- Clipboard watch: salin satu tautan, Arus menawarkan untuk mengunduhnya.
- Ekstensi Chromium untuk menangkap media dan menggantikan unduhan browser, dengan panduan sekali jalan saat Arus pertama dibuka.
- Tray, notifikasi, dan popup progres yang singkat.
- Berbagi folder pilihan lewat Wi-Fi lokal. Pilih folder di panel Share to a device, lalu buka tautan atau QR dari HP atau laptop untuk menjelajahi subfolder, melihat foto, memutar video, dan menyimpan file ke perangkat itu. Masa akses 1 jam sampai tanpa batas, kata sandi opsional, dan bisa dihentikan dari PC.
- Pemeriksaan rilis dan updater bertanda tangan. Paket baru diunduh otomatis, diverifikasi, disimpan untuk dipakai ulang, lalu diterapkan langsung dari dalam aplikasi tanpa installer dan tanpa unduhan manual.
- Dukungan QRIS opsional di dalam aplikasi.
- Laporan bug manual dari Settings, About. Log terakhir ikut dikirim setelah link, path folder, dan token URL dibersihkan. Tidak ada laporan otomatis.
- Tanpa telemetri otomatis, tanpa iklan, tanpa langganan.

## Kenapa kecil

Arus tidak membawa browser sendiri. Antarmuka memakai WebView2 bawaan Windows, sedangkan engine unduhan berjalan di Rust. Data ditulis ke disk per bagian, jadi mengunduh file besar tidak ikut membesarkan pemakaian RAM.

Angka dari rilis 1.1.0 di Windows 11:

| Aspek | Arus |
| --- | --- |
| Installer | 5,2 MB |
| RAM saat idle | sekitar 19 MB |
| Runtime | Rust + WebView2 |
| Telemetri otomatis | tidak ada |

## Ekstensi browser

Saat Arus pertama dibuka, panduan pemasangan muncul sekali. Tombol di sana membuka halaman ekstensi di browser default dan menyalin path folder ekstensi. Browser tidak mengizinkan pemasangan senyap, jadi langkah Load unpacked tetap dilakukan sekali oleh pengguna.

Kalau ingin memasang manual:

1. Buka `chrome://extensions` (atau halaman ekstensi di Edge/Brave).
2. Aktifkan Developer mode.
3. Pilih Load unpacked, arahkan ke folder `extension/` di repo ini.

Ekstensi menghubungi Arus di `127.0.0.1:4477`. Kalau Arus belum berjalan, ekstensi akan mencoba membukanya. Setelah ekstensi terpasang, Arus mendeteksinya sendiri dan menampilkan status Connected di Settings, lalu Capture.

## Berbagi folder lewat Wi-Fi lokal

Buka Share to a device dari sidebar, pilih folder yang ingin dibagikan, lalu pilih masa akses 1 jam, 8 jam, 24 jam, atau tanpa batas. Pindai QR dari perangkat lain. Perangkat itu membuka folder terpilih di browser dan bisa menelusuri subfolder, melihat foto, memutar video, dan menyimpan file ke dirinya sendiri. Berbagi bersifat baca saja dan berhenti saat kamu menekan Stop atau menutup Arus.

Server hanya mendengarkan di alamat IPv4 privat, memakai token acak 256-bit, dan memeriksa Host serta Origin pada setiap permintaan. Path file dikunci ke folder yang dibagikan, symlink ditolak, dan file tersembunyi tidak ditampilkan. Koneksi memakai HTTP tanpa enkripsi, jadi pakai hanya di jaringan yang kamu percaya. Jangan bagikan tautannya ke orang lain.

## Build dari source

Prasyarat:

- Windows 10/11 64-bit dengan WebView2 (Windows 11 sudah terpasang).
- Rust stable dengan toolchain MSVC.
- Microsoft C++ Build Tools.
- Node.js 20 atau lebih baru untuk Tauri CLI.

Jalankan dari folder `rust-native`:

```powershell
npx @tauri-apps/cli build --bundles nsis
```

Build rilis memerlukan `TAURI_SIGNING_PRIVATE_KEY` dan `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` untuk menandatangani paket pembaruan ZIP. Simpan private key di luar repositori; public key yang cocok tersimpan di `rust-native/tauri.conf.json`. Paket ZIP berisi `arus-native.exe`, `public/`, `assets/`, dan `extension/`, ditandatangani dengan Tauri signer, lalu dipasang langsung oleh Arus tanpa installer.

Installer muncul di `rust-native/target/release/bundle/nsis/`. Folder `public/`, `assets/`, dan `extension/` ikut dibundel sebagai resource karena aplikasi menyajikannya lewat server lokal. Installer hanya dipakai untuk pemasangan pertama; pembaruan berikutnya memakai paket ZIP bertanda tangan.

Untuk menjalankan versi development:

```powershell
cd rust-native
cargo run
```

## Situs dan laporan bug

Situs promosi ada di https://arus.xinet.id. Folder `site/` di repo ini berisi sumber situs sekaligus endpoint laporan.

Endpoint yang dipakai:

- `POST /api/report` menerima laporan dari aplikasi. Isinya deskripsi, kontak opsional, versi aplikasi, ringkasan diagnostik, dan log terakhir. Laporan disimpan sebagai blob privat.
- `GET /api/reports` hanya untuk pemilik, memakai header `x-reports-key`.
- Halaman `/admin` adalah dasbor laporan. Kunci dimasukkan saat membuka halaman dan tidak ikut disimpan ke server.

Tidak ada laporan yang dikirim tanpa tindakan pengguna.

## Batasan

- Khusus Windows 10/11 64-bit.
- YouTube dan stream yang dilindungi tidak didukung. Arus tidak mengekstrak signature atau memotong proteksi situs.
- Penggabungan HLS/DASH membutuhkan ffmpeg di PATH. Kalau tidak ada, Arus memberi tahu saat dibutuhkan.
- Installer belum ditandatangani dengan sertifikat code signing, jadi Windows SmartScreen bisa menampilkan peringatan saat pertama kali dibuka. Tanda tangan pembaruan pada paket ZIP berbeda dari Authenticode; tanda tangan itu memverifikasi paket pembaruan, bukan penerbit installer.

## Dukung pengembangan

Arus gratis dan tidak punya fitur berbayar. Kalau berguna, kamu bisa memberi dukungan lewat QRIS dengan nominal bebas di halaman [Dukungan](https://arus.xinet.id/#dukungan) atau dari tombol Support Arus di aplikasi. Pembayaran diproses aplikasi bank atau e-wallet kamu.

## Komunitas

- Discord: https://discord.gg/K84ebNFJV
- Bug dan usulan: [Issues](https://github.com/arielbudinex-oss/Arus-Download-Manager/issues)

## Lisensi

MIT. Lihat [LICENSE](LICENSE). Komponen pihak ketiga tercatat di [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
