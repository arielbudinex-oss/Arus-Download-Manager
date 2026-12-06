(function () {
  'use strict';

  const STORAGE_KEY = 'arus.site.lang';
  const DICT = {
  "1–32 koneksi": "1–32 connections",
  "300 MB ke atas": "300 MB and up",
  "Angka Arus diukur pada rilis 1.0.1 di Windows 11. Angka pembanding adalah kisaran umum aplikasi sejenis, bukan benchmark resmi.": "Arus figures were measured on release 1.0.1 on Windows 11. The comparison figures are typical ranges for similar apps, not an official benchmark.",
  "Angka pembanding.": "Comparison figures.",
  "Antarmuka web ringan": "Lightweight web interface",
  "Apakah Arus benar-benar gratis?": "Is Arus really free?",
  "Apakah Arus mengecek versi terbaru?": "Does Arus check for new versions?",
  "Apakah ekstensi browser otomatis terpasang?": "Does the browser extension install automatically?",
  "Apakah perlu memasang ffmpeg?": "Do I need to install ffmpeg?",
  "Apakah popup dukungan muncul terus?": "Does the support popup keep appearing?",
  "Apakah unduhan bisa dilanjutkan?": "Can downloads be resumed?",
  "Aplikasi Electron": "Electron apps",
  "Arus gratis. Kalau berguna, boleh traktir kopi.": "Arus is free. If it is useful to you, you can buy me a coffee.",
  "Arus membaca manifest HLS atau DASH, mengunduh segmennya, lalu menggabungkannya dengan ffmpeg yang sudah terpasang.": "Arus reads the HLS or DASH manifest, downloads the segments, then joins them with the ffmpeg already installed on your machine.",
  "Arus membagi file menjadi beberapa bagian dan mengunduhnya bersamaan, lalu menulis hasilnya langsung ke disk. UI memakai WebView2 yang sudah ada di Windows, jadi installer sekitar 5,2 MB dan RAM idle sekitar 19 MB.": "Arus splits a file into several parts and downloads them at the same time, then writes the result straight to disk. The UI uses WebView2, which is already part of Windows, so the installer is about 5.2 MB and idle RAM is around 19 MB.",
  "Arus tidak memiliki telemetri otomatis. Riwayat unduhan, pengaturan, dan statistik tersimpan lokal di folder data aplikasi di PC-mu. Koneksi keluar hanya terjadi saat mengunduh, memindai halaman, mengecek rilis ke GitHub, dan saat kamu sendiri mengirim laporan bug. Pengecekan rilis bisa dimatikan.": "Arus has no automatic telemetry. Download history, settings, and statistics are stored locally in the app data folder on your PC. Arus only connects out when downloading, scanning a page, checking GitHub for releases, and when you send a bug report yourself. Release checks can be turned off.",
  "Arus tidak mengambil stream dari situs yang memproteksi kontennya. Fitur seperti itu melanggar ketentuan platform, jadi tidak akan ditambahkan. Gunakan Arus untuk file yang memang boleh kamu unduh.": "Arus does not capture streams from sites that protect their content. That kind of feature violates platform terms, so it will not be added. Use Arus for files you are allowed to download.",
  "Tidak ada iklan atau fitur yang dikunci di balik langganan. Kalau Arus berguna dan kamu ingin mendukung pengembangan berikutnya, QRIS-nya terbuka dengan nominal bebas.": "No ads or features locked behind a subscription. If Arus is useful and you want to support the next round of development, QRIS is open with any amount you like.",
  "Arus · Download manager Rust untuk Windows": "Arus · Rust download manager for Windows",
  "Aspek": "Aspect",
  "Bagaimana cara melaporkan bug?": "How do I report a bug?",
  "Electron dan sejenisnya mengemas Chromium plus Node ke dalam aplikasi; Arus tidak. Antarmukanya memakai WebView2 yang sudah ada di Windows, sementara proses Rust mengurus koneksi dan penulisan file.": "Electron and its relatives pack Chromium and Node into the app; Arus does not. Its interface uses the WebView2 already present in Windows, while a Rust process handles connections and file writes.",
  "Batas kecepatan": "Speed limits",
  "Batasi kecepatan untuk semua unduhan atau satu per satu. Berguna saat sedang meeting atau ada orang lain yang memakai jaringan.": "Limit the speed of all downloads or a single one. Useful during a meeting or when someone else is using the network.",
  "Bervariasi": "Varies",
  "Bisa. Arus memeriksa rilis lebih baru saat dibuka, tiap 6 jam selama berjalan, dan saat kamu menekan Check now. Pengecekan otomatis bisa dimatikan di Behaviour. Jika ada versi baru, popup muncul saat aplikasi dibuka dan Arus mengunduh paket yang tanda tangannya valid di latar belakang. Tekan Restart & update untuk menerapkannya langsung tanpa installer; unduhan aktif dan berbagi LAN harus dihentikan lebih dulu. Versi 1.1.3 adalah versi pertama dengan updater ini, jadi versi lama perlu installer 1.1.3 sekali.": "Yes. Arus checks for newer releases at launch, every 6 hours while running, and when you press Check now. Automatic checks can be turned off in Behaviour. When a new version is available, a popup appears at launch and Arus downloads the validly signed package in the background. Press Restart & update to apply it directly without an installer; active downloads and LAN sharing must stop first. Version 1.1.3 is the first release with this updater, so older versions need the 1.1.3 installer once.",
  "Buka Settings, lalu About, dan pilih Report a bug. Tulis apa yang terjadi dan tekan Send. Arus melampirkan versi aplikasi, versi Windows, ringkasan pengaturan, dan log error terakhir. Link unduhan, path folder, dan token URL dibersihkan dulu. Laporan masuk ke server arus.xinet.id dan hanya bisa dibaca pemilik. Tidak ada laporan yang terkirim otomatis.": "Open Settings, then About, and choose Report a bug. Describe what happened and press Send. Arus attaches the app version, the Windows version, a summary of your settings, and the last error log. Download links, folder paths, and URL tokens are stripped first. Reports go to the arus.xinet.id server and can only be read by the owner. Nothing is ever sent automatically.",
  "Bukan produk IDM dan tidak berafiliasi dengan Internet Download Manager.": "Not an IDM product and not affiliated with Internet Download Manager.",
  "bintang": "stars",
  "Chrome dan Edge tidak mengizinkan pemasangan senyap. Karena itu Arus menampilkan panduan sekali saat pertama dibuka: buka halaman ekstensi, aktifkan Developer mode, pilih Load unpacked, lalu arahkan ke folder ekstensi. Setelah itu browser mengingatnya. Langkah ini opsional.": "Chrome and Edge do not allow silent installs. So Arus shows a guide once, the first time you open it: open the extensions page, turn on Developer mode, choose Load unpacked, then point it at the extension folder. The browser remembers it after that. This step is optional.",
  "Coba Arus di Windows.": "Try Arus on Windows.",
  "Contoh Rp 25.000": "Example Rp 25,000",
  "Data ditulis sambil diunduh, bukan ditampung di RAM. Mengunduh file ISO 5 GB tidak membuat pemakaian memori ikut naik.": "Data is written as it downloads instead of being buffered in RAM. Downloading a 5 GB ISO does not make memory use climb with it.",
  "Data saya dikirim ke mana?": "Where is my data sent?",
  "Ditulis bertahap, RAM tidak membengkak": "Written in stages, RAM stays flat",
  "Dirilis 12 November 2026": "Released November 12, 2026",
  "Download manager untuk Windows, ditulis dengan Rust dan Tauri.": "A download manager for Windows, written in Rust and Tauri.",
  "Dukungan": "Support",
  "Dukungan QRIS": "QRIS support",
  "Dukung lewat QRIS": "Support via QRIS",
  "Ekstensi browser": "Browser extension",
  "Ekstensi browser dan clipboard": "Browser extension and clipboard",
  "Ekstensi untuk Chrome dan Edge menangkap tautan unduhan. Saat Arus pertama dibuka, panduan pemasangan muncul sekali. Kalau dilewati, cukup salin URL dan Arus tetap menawarkannya.": "Extensions for Chrome and Edge capture download links. The first time you open Arus, the setup guide appears once. If you skip it, just copy the URL and Arus will still offer it.",
  "Aplikasi Electron mengemas Chromium dan Node sendiri. Arus menumpang WebView2 Windows, jadi installer dan memori yang dipakai jauh lebih kecil.": "Electron apps bundle Chromium and Node themselves. Arus borrows the WebView2 that already ships with Windows, so both the installer and memory use stay much smaller.",
  "Engine terpisah di Rust": "A separate engine in Rust",
  "Fitur": "Features",
  "Fitur yang paling sering dipakai saat mengunduh file besar, dari pemecahan koneksi sampai pemeriksaan file.": "The features used most often when downloading large files, from splitting connections to verifying the file.",
  "Gabung Discord": "Join Discord",
  "Gunakan untuk konten yang boleh kamu unduh.": "Use it for content you are allowed to download.",
  "HLS & DASH": "HLS & DASH",
  "HLS dan DASH": "HLS and DASH",
  "Hanya untuk HLS dan DASH. Arus mendeteksi ffmpeg yang sudah terpasang dan memakainya untuk menggabungkan segmen. Unduhan file biasa tidak memerlukan ffmpeg.": "Only for HLS and DASH. Arus detects an installed ffmpeg and uses it to join the segments. Regular file downloads do not need ffmpeg.",
  "Ikut mengembangkan Arus.": "Help build Arus.",
  "Installer 5,2 MB untuk Windows 10/11 64-bit. Tidak perlu akun.": "A 5.2 MB installer for Windows 10/11 64-bit. No account needed.",
  "Itu tawaran dukungan yang muncul setelah unduhan dimulai. Sifatnya opsional. Tutup dengan tombol Selesai atau Esc; unduhan tetap berjalan.": "That is the support offer that appears after a download starts. It is optional. Close it with Done or Esc; the download keeps running.",
  "Jadwal dan antrean": "Scheduling and queues",
  "Jadwal dan prioritas": "Scheduling and priority",
  "Jadwal unduhan": "Download scheduling",
  "Jadwalkan unduhan untuk jam tertentu, batasi jumlah yang berjalan bersamaan, dan atur urutannya.": "Schedule downloads for a specific time, limit how many run at once, and set their order.",
  "Jarang": "Rarely",
  "Kalau server mendukung range request, file dipecah menjadi beberapa bagian dan diunduh bersamaan. Satu koneksi yang lambat tidak menghentikan bagian lain.": "If the server supports range requests, the file is split into parts and downloaded at the same time. One slow connection does not hold up the other parts.",
  "Kenapa Arus bisa tetap kecil.": "Why Arus stays small.",
  "Kenapa YouTube dan situs berproteksi tidak didukung?": "Why are YouTube and protected sites not supported?",
  "Kenapa ada popup setelah saya menekan unduh?": "Why is there a popup after I press download?",
  "Kenapa ringan": "Why it's lightweight",
  "Klik untuk ubah nominal": "Click to change the amount",
  "Kode dan diskusi terbuka. Laporkan bug di GitHub, atau mampir ke Discord kalau ingin bertanya.": "Code and discussion in the open. Report bugs on GitHub, or drop by Discord if you have questions.",
  "Kode sumber": "Source code",
  "Kode sumber, rilis, dan issue tracker.": "Source code, releases, and issue tracker.",
  "Komunitas": "Community",
  "Komunitas terbuka": "Open community",
  "Antrean, koneksi paralel, dan penulisan file semuanya dikerjakan proses Rust. UI hanya mengirim perintah lalu menampilkan progres.": "Queues, parallel connections, and file writes all run in the Rust process. The UI only sends commands and shows progress.",
  "kali diunduh": "times downloaded",
  "unduhan installer": "installer downloads",
  "Langsung ke konten": "Skip to content",
  "Laporkan bug": "Report a bug",
  "Lisensi MIT": "MIT license",
  "Lisensi pihak ketiga": "Third-party licenses",
  "Memakai WebView2 milik Windows": "Uses the WebView2 that ships with Windows",
  "Menghitung unduhan…": "Counting downloads…",
  "Menulis langsung ke disk": "Writes straight to disk",
  "Multi-koneksi": "Multi-connection",
  "Multikoneksi": "Multi-connection",
  "Nominal bebas, minimal Rp 1.000.": "Any amount from Rp 1,000.",
  "Nominal dukungan": "Support amount",
  "Nominal yang kamu pilih dimasukkan ke kode QR. Arus tidak menyimpan data pembayaran. Pembayaran diproses oleh penyedia QRIS dan aplikasi bank atau e-wallet kamu.": "The amount you choose is encoded in the QR code. Arus does not store payment data. Payment is processed by the QRIS provider and your bank or e-wallet app.",
  "Pembayaran diproses oleh aplikasi bank atau e-wallet kamu. Arus tidak melihat data pembayaran.": "Payment is processed by your bank or e-wallet app. Arus does not see your payment data.",
  "Pertanyaan yang sering muncul.": "Frequently asked questions.",
  "Popup muncul di pojok saat unduhan berjalan atau selesai, lalu menutup sendiri. Tampilannya bisa diatur lewat pengaturan notifikasi.": "A popup appears in the corner while a download runs or finishes, then closes on its own. How it looks can be set in the notification settings.",
  "Popup progres yang singkat": "A short progress popup",
  "Produk": "Product",
  "RAM idle": "Idle RAM",
  "RAM saat idle": "RAM when idle",
  "Rilis 1.1.3": "Release 1.1.3",
  "Ringan": "Lightweight",
  "Saat tidak ada unduhan, Arus hanya menunggu di tray dengan CPU hampir nol; popup pun hanya muncul untuk unduhan yang sedang berjalan.": "When nothing is downloading, Arus waits in the tray with CPU use close to zero; popups appear only for downloads that are running.",
  "Satu file, banyak koneksi": "One file, many connections",
  "Pindai kode QR dengan aplikasi bank atau e-wallet yang mendukung QRIS.": "Scan the QR code with a bank or e-wallet app that supports QRIS.",
  "Sebagian": "Partly",
  "Segmen, antrean, HLS/DASH, hash": "Segments, queues, HLS/DASH, hashes",
  "Selesai": "Done",
  "Semua rilis": "All releases",
  "Setelah unduhan selesai, Arus menghitung SHA-256 file agar bisa kamu cocokkan dengan nilai dari situs sumber.": "When a download finishes, Arus computes the file's SHA-256 so you can compare it with the value from the source site.",
  "Simpan gambar QR": "Save QR image",
  "Situs ini mencatat statistik kunjungan sederhana: halaman yang dibuka, tombol yang diklik, alamat IP, dan perkiraan wilayah. Tidak ada cookie iklan.": "This site keeps simple visit statistics: pages opened, buttons clicked, IP address, and approximate region. No advertising cookies.",
  "Streaming ke disk": "Streaming to disk",
  "Tambah ke Arus": "Add to Arus",
  "Tampilan asli Arus. Data pada gambar adalah contoh.": "The real Arus interface. The data in the image is sample data.",
  "Tanpa syarat": "No strings attached",
  "Tanpa telemetri": "No telemetry",
  "Tanya di Discord": "Ask on Discord",
  "Telemetri": "Telemetry",
  "Tempat bertanya dan berdiskusi soal Arus. Terbuka untuk siapa saja.": "A place to ask questions and talk about Arus. Open to everyone.",
  "Tenang saat tidak dipakai": "Quiet when idle",
  "Tidak": "No",
  "Tidak ada": "None",
  "Tidak. Di aplikasi, tawaran dukungan hanya muncul sekali setelah setup selesai. Setelah itu bisa dibuka dari tombol Support Arus. Di website, popup hanya muncul setelah kamu menekan tombol unduh.": "No. In the app, the support offer appears only once after setup is complete. After that you can open it from the Support Arus button. On the website, the popup only appears after you press the download button.",
  "Umumnya ada": "Usually present",
  "Umumnya ya": "Usually yes",
  "Unduh": "Download",
  "Unduh Arus 1.1.3": "Download Arus 1.1.3",
  "Unduh ulang installer": "Download the installer again",
  "Unduh untuk Windows": "Download for Windows",
  "Unduhan dimulai": "Download started",
  "Unduhan installer sudah dimulai. Kalau Arus berguna, kamu bisa memberi dukungan lewat QRIS. Nominalnya bebas dan tidak memengaruhi fitur apa pun.": "The installer download has started. If Arus is useful to you, you can support it through QRIS. The amount is up to you and does not affect any feature.",
  "Verifikasi SHA-256": "SHA-256 verification",
  "WebView2 bawaan Windows": "WebView2 bundled with Windows",
  "Windows 10 dan 11 64-bit dengan WebView2. WebView2 umumnya sudah terpasang di Windows modern, dan installer dapat memasangnya jika belum ada.": "Windows 10 and 11 64-bit with WebView2. WebView2 is usually already installed on modern Windows, and the installer can add it if it is missing.",
  "Windows 10/11 · 64-bit · 5,2 MB": "Windows 10/11 · 64-bit · 5.2 MB",
  "Windows versi apa yang didukung?": "Which Windows versions are supported?",
  "Ya": "Yes",
  "Ya, 1–32": "Yes, 1–32",
  "Ya, selama server sumber mendukung range request. Arus melanjutkan dari bagian yang belum selesai, bukan mengulang dari awal.": "Yes, as long as the source server supports range requests. Arus picks up from the part that did not finish instead of starting over.",
  "Ya. Lisensinya MIT, jadi kamu bisa memakai, mengubah, dan membagikannya. Tidak ada iklan atau fitur berbayar. Dukungan QRIS sifatnya opsional.": "Yes. It is MIT licensed, so you can use, change, and share it. There are no ads or paid features. QRIS support is optional.",
  "Yang bisa dilakukan Arus.": "What Arus can do.",
  "bebas dipakai dan diubah": "free to use and change",
  "ffmpeg terdeteksi otomatis": "ffmpeg detected automatically",
  "koneksi paralel, bisa diatur sampai 32": "parallel connections, adjustable up to 32",
  "telemetri otomatis yang dikirim": "automatic telemetry sent",
  "unduhan": "downloads",
  "untuk Windows.": "for Windows.",
  "© 2026 Arus. Sumber terbuka di bawah lisensi MIT.": "© 2026 Arus. Open source under the MIT license.",
  "Angka Arus": "Arus in numbers",
  "Arsitektur Arus: UI WebView2, engine Rust, dan penulisan langsung ke disk": "Arus architecture: WebView2 UI, Rust engine, and direct writes to disk",
  "Arus di GitHub": "Arus on GitHub",
  "Arus, kembali ke atas": "Arus, back to top",
  "Buka dukungan QRIS dengan nominal bebas": "Open QRIS support with a custom amount",
  "Buka menu": "Open menu",
  "Komunitas Discord Arus": "Arus Discord community",
  "Navigasi seluler": "Mobile navigation",
  "Navigasi utama": "Main navigation",
  "Nominal dukungan dalam rupiah": "Support amount in rupiah",
  "Pilih nominal cepat": "Choose a quick amount",
  "Tutup dialog": "Close dialog",
  "Maksimal Rp 50.000.": "Maximum Rp 50,000.",
  "Minimal Rp 1.000.": "Minimum Rp 1,000.",
  "QR tidak tersedia": "QR code unavailable"
};

  Object.assign(DICT, {
    'Terima kasih sudah mengunduh Arus.': 'Thanks for downloading Arus.',
    'Installer Arus mulai diunduh. Jalankan installer setelah unduhan selesai.': 'The Arus installer is downloading now. Run the installer once it finishes.',
    'Kalau mau, kamu bisa memberi dukungan sekali untuk pengembangan berikutnya. Nominal bebas, dan semua fitur tetap gratis.': 'If you like, you can send a one-time contribution to support the next round of development. Any amount, and every feature stays free.',
    'Dukung Arus': 'Support Arus',
    'Nanti saja': 'Maybe later',
    'Kembali': 'Back',
    'Nominal bebas, mulai Rp 1.000. Kode QR mengikuti nominal yang kamu pilih.': 'Any amount from Rp 1,000. The QR code follows the amount you choose.',
    'Download manager untuk Windows': 'Download manager for Windows',
    'Tidak membawa bundel Chromium': 'No bundled Chromium',
    'Tampilan Arus: antrean unduhan dengan satu transfer aktif, kartu throughput, dan riwayat unduhan selesai.': 'Arus interface: download queue with one active transfer, a throughput card, and finished download history.',
    'Rp 10 rb': 'Rp 10k',
    'Rp 25 rb': 'Rp 25k',
    'Rp 50 rb': 'Rp 50k',
    'Rp 100 rb': 'Rp 100k',
    'Rp 25.000': 'Rp 25,000',
    'Maksimal Rp 50.000.000.': 'Maximum Rp 50,000,000.'
  });

  Object.assign(DICT, {
    /* interactive transfer study */
    'Tangkapan layar antarmuka Arus': 'Screenshot of the Arus interface',
    'Kenapa Arus tetap kecil.': 'Why Arus stays small.',
    'Di balik satu unduhan': 'Inside a download',
    'Satu bagian lambat.': 'One part slows down.',
    'Yang lain tetap jalan.': 'The others keep going.',
    'Empat koneksi mengambil bagian berbeda dari file yang sama. Setiap bagian langsung ditulis ke posisinya di disk, tanpa menunggu koneksi lain.': 'Four connections fetch different parts of the same file. Each part writes straight to its position on disk, without waiting for the other connections.',
    'Jalankan simulasi': 'Run simulation',
    'Jeda': 'Pause',
    'Lanjut': 'Resume',
    'Jeda simulasi': 'Pause simulation',
    'Lanjutkan simulasi': 'Resume simulation',
    'Ulangi simulasi': 'Replay simulation',
    'Tampilkan hasil': 'Show result',
    'Perlambat koneksi 02': 'Slow down connection 02',
    'Simulasi · bukan uji kecepatan': 'Simulation · not a speed test',
    'Ditulis ke disk': 'Written to disk',
    'Butuh dukungan range request. Kecepatan nyata bergantung pada server dan jaringan, bukan hanya jumlah koneksi.': 'Requires range request support. Actual speed depends on the server and network, not just the number of connections.',
    'Siap. Coba perlambat satu koneksi.': 'Ready. Try slowing down one connection.',
    'Selesai. Semua bagian sudah ditulis ke disk.': 'Complete. All parts have been written to disk.',
    '01, 03, 04 selesai. Hanya koneksi 02 yang masih berjalan.': '01, 03, 04 are done. Only connection 02 is still running.',
    'Cuplikan: 01, 03, 04 selesai; 02 masih setengah jalan.': 'Snapshot: 01, 03, 04 are done; 02 is still halfway through.',
    'Dijeda. Progres setiap bagian tetap tersimpan.': 'Paused. Each part keeps its progress.',
    'Empat bagian diunduh dan ditulis bersamaan.': 'Four parts are downloading and writing at the same time.',
    'Koneksi 02 diperlambat. Tiga bagian lain tidak terpengaruh.': 'Connection 02 is slower. The other three parts are unaffected.',
    'Keempat koneksi berjalan tanpa perlambatan tambahan.': 'All four connections run without an added slowdown.',
    'Suara': 'Sound',
    'Efek suara animasi': 'Animation sound',

    /* hero */
    'File besar,': 'Big files,',
    'tanpa bikin PC berat.': 'without slowing your PC.',
    'Arus membagi satu file jadi beberapa bagian, mengunduhnya bersamaan, dan menulis tiap bagian langsung ke disk. Installer 5,2 MB karena antarmukanya memakai WebView2 yang sudah terpasang di Windows, bukan browser bawaan sendiri.': 'Arus splits one file into parts, downloads them at once, and writes each part straight to disk. The installer is 5.2 MB because the interface uses the WebView2 already built into Windows instead of shipping a browser of its own.',
    'Versi 1.1.3': 'Version 1.1.3',
    'Tanpa akun': 'No account',
    'Antrean unduhan': 'Download queue',
    'Tangkapan layar asli. Data di dalamnya hanya contoh.': 'A real screenshot. The data in it is sample data.',
    'Unduhan installer': 'Installer downloads',
    'Installer': 'Installer',
    'Koneksi paralel': 'Parallel connections',
    'Lisensi': 'License',
    '5,2 MB': '5.2 MB',
    'Angka Arus diukur di Windows 11 64-bit. Kolom lain adalah kisaran umum aplikasi sejenis, bukan benchmark resmi.': 'Arus figures were measured on Windows 11 64-bit. The other columns are typical ranges for similar apps, not an official benchmark.',

    /* use cases */
    'Kapan berguna': 'When it helps',
    'Tiga alasan orang memasang Arus.': 'Three reasons people install Arus.',
    'Tiga situasi yang membuat download manager biasa terasa kurang.': 'Three situations where an ordinary download manager starts to feel short.',
    'File besar': 'Large files',
    'Jaringan terbatas': 'Limited network',
    'File yang harus utuh': 'Files that must stay intact',
    'ISO, installer game, arsip dataset.': 'ISOs, game installers, dataset archives.',
    'Unduhan besar yang putus di menit terakhir paling menyebalkan. Arus membagi file, mengunduh bagian-bagiannya bersamaan, lalu melanjutkan dari bagian yang belum selesai selama server mendukung range request.': 'A large download that dies at the last minute is the worst. Arus splits the file, downloads the parts at once, then resumes from the part that did not finish as long as the server supports range requests.',
    'Rapat tetap lancar.': 'Meetings stay smooth.',
    'Batasi kecepatan untuk semua unduhan atau satu file saja, lalu tentukan berapa yang boleh jalan bersamaan. Antrean panjang tidak lagi menghabiskan bandwidth saat kamu sedang di panggilan.': 'Limit the speed for every download or just one file, then decide how many may run at once. A long queue no longer eats the bandwidth you need for a call.',
    'Tahu persis isinya tidak berubah.': 'Know exactly that it did not change.',
    'Arus menghitung SHA-256 begitu unduhan selesai. Cocokkan hasilnya dengan nilai dari sumber sebelum file dipasang atau dikirim ke orang lain.': 'Arus computes SHA-256 as soon as the download finishes. Compare it with the value from the source before you install the file or send it to someone.',

    /* features */
    'Delapan hal yang menentukan apakah unduhan berhasil.': 'Eight things that decide whether a download succeeds.',
    'Mulai dari tautan yang ditangkap browser sampai hash yang bisa kamu cocokkan setelah file selesai.': 'From the link your browser captures to the hash you can check once the file is done.',
    'Selama server mendukung range request, file dipecah dan diunduh bersamaan, sehingga satu koneksi yang lambat tidak menahan bagian lain.': 'As long as the server supports range requests, the file is split and downloaded in parallel, so one slow connection does not hold up the other parts.',
    'Untuk stream HLS atau DASH, Arus membaca manifest, mengambil segmennya, lalu menyatukannya dengan ffmpeg yang sudah terpasang.': 'For HLS or DASH streams, Arus reads the manifest, fetches the segments, then joins them with the ffmpeg already on your PC.',
    'Atur jam mulai, berapa unduhan yang boleh jalan bersamaan, dan mana yang didahulukan.': 'Set a start time, how many downloads may run at once, and which one goes first.',
    'Batas bisa dipasang untuk semua unduhan atau satu per satu. Berguna saat rapat atau kalau jaringan dipakai bersama.': 'Set a limit for all downloads or one at a time. Useful during a meeting or when the network is shared.',
    'Begitu file selesai, Arus menghitung SHA-256 supaya bisa kamu cocokkan dengan nilai dari sumbernya.': 'Once the file finishes, Arus computes SHA-256 so you can compare it with the value from the source.',
    'Ekstensi Chrome dan Edge menangkap tautan unduhan. Panduannya muncul sekali saat Arus pertama dibuka; kalau kamu lewati, menyalin URL tetap membuat Arus menawarkan unduhan.': 'The Chrome and Edge extensions capture download links. The guide appears once when Arus first opens; if you skip it, copying the URL still makes Arus offer the download.',
    'Popup kecil di pojok muncul saat unduhan berjalan atau selesai, lalu menutup sendiri. Tampilannya bisa diatur di preferensi notifikasi.': 'A small popup in the corner appears while a download runs or finishes, then closes itself. Its appearance can be adjusted in notification preferences.',
    '1–32 koneksi · range request': '1–32 connections · range requests',
    'Butuh ffmpeg': 'Requires ffmpeg',
    'Jam mulai · batas antrean': 'Start time · queue limit',
    'Global atau per file': 'Global or per file',
    'Setelah unduhan selesai': 'After the download finishes',
    'Tutup otomatis': 'Closes itself',

    /* limits */
    'Batas': 'Limits',
    'Yang tidak Arus lakukan.': 'What Arus does not do.',
    'Batas ini disengaja. Kalau salah satunya justru yang kamu cari, lebih baik tahu sekarang.': 'These limits are intentional. If one of them is exactly what you are looking for, better to know now.',
    'Stream berproteksi': 'Protected streams',
    'Tidak ada unduhan dari YouTube atau situs yang memproteksi kontennya. Fitur seperti itu melanggar ketentuan platform dan tidak akan ditambahkan.': 'There are no downloads from YouTube or sites that protect their content. That kind of feature violates platform terms and will not be added.',
    'Telemetri otomatis': 'Automatic telemetry',
    'Tidak ada laporan pemakaian yang dikirim diam-diam. Arus hanya terhubung keluar saat mengunduh, mengecek rilis, atau saat kamu mengirim laporan bug sendiri.': 'No usage reports are sent quietly. Arus only connects out when downloading, checking for releases, or when you send a bug report yourself.',
    'Akun dan iklan': 'Accounts and ads',
    'Tidak perlu mendaftar, tidak ada iklan, dan tidak ada fitur yang dikunci di balik pembayaran. Dukungan QRIS sepenuhnya opsional.': 'No sign-up, no ads, and no features locked behind a payment. QRIS support is entirely optional.',

    /* community */
    'Dikembangkan terbuka.': 'Built in the open.',
    'Riwayat commit dan issue bisa dibaca siapa saja. Bug lebih mudah dilacak lewat GitHub; Discord untuk pertanyaan yang belum perlu jadi issue.': 'Commit history and issues are public. Bugs are easier to track on GitHub; Discord is for questions that do not need an issue yet.',
    'Discord · komunitas': 'Discord · community',
    'Kode sumber dan rilis': 'Source code and releases',
    'Tanya dan diskusi': 'Questions and discussion',
    'Kode, riwayat rilis, dan issue tracker, semuanya publik.': 'The code, release history, and issue tracker are all public.',
    'Tempat bertanya soal pemakaian, melapor sebelum yakin itu bug, atau ngobrol soal download manager.': 'Ask about how something works, report something before you are sure it is a bug, or just talk download managers.',
    'Buka GitHub': 'Open GitHub',
    'Terbuka untuk siapa saja': 'Open to everyone',


    /* what's new */
    'Baru': 'New',
    'Apa yang baru': "What's new",
    'Arus 1.1.3: update dari dalam aplikasi, tangkapan browser lebih rapat.': 'Arus 1.1.3: in-app updates and tighter browser capture.',
    'Rilis 30 November 2026. Arus sekarang mengunduh dan menerapkan pembaruan sendiri tanpa installer. Ekstensi juga mengenali YouTube lebih cepat dan mengurangi unduhan yang terlewat.': 'Released November 30, 2026. Arus now downloads and applies its own updates without an installer. The extension also recognizes YouTube sooner and misses fewer browser downloads.',
    '30 November 2026': 'November 30, 2026',
    'Update tanpa installer': 'Updates without an installer',
    'Arus memeriksa rilis saat dibuka dan tiap 6 jam. Paket bertanda tangan diunduh di latar belakang, lalu diterapkan langsung lewat tombol Restart & update. Tidak ada installer yang dibuka, dan pembaruan ditahan selama masih ada unduhan aktif atau berbagi LAN.': 'Arus checks for releases at launch and every 6 hours. A signed package downloads in the background, then applies directly through Restart & update. No installer opens, and updates wait while downloads or LAN sharing are active.',
    'YouTube dikenali lebih cepat': 'Faster YouTube recognition',
    'Pemberitahuan stream tidak didukung muncul segera setelah elemen video terlihat. Halaman YouTube tidak lagi dipindai untuk mencari media, dan Arus tetap tidak mengunduh stream yang dilindungi.': 'The unsupported-stream notice appears as soon as a video element is visible. YouTube pages are no longer scanned for media, and Arus still does not download protected streams.',
    'Unduhan browser tidak mudah terlewat': 'Fewer missed browser downloads',
    'Ekstensi mencoba lagi saat URL final dan status unduhan sudah siap. Transfer dijeda sebelum diserahkan ke Arus, dan alasan kegagalan tampil di popup agar unduhan browser bisa dilanjutkan dengan aman.': 'The extension retries when the final URL and download state are ready. Transfers pause before handing off to Arus, and failures appear in the popup so the browser download can resume safely.',
    'Baca catatan rilis': 'Read the release notes',
    'Pembaruan berikutnya diterapkan langsung dari dalam Arus. Versi 1.1.2 dan lebih lama masih memerlukan installer 1.1.3 sekali.': 'Later updates apply directly from inside Arus. Version 1.1.2 and older still need the 1.1.3 installer once.',
    'Dialog pembaruan Arus menampilkan paket yang sudah diunduh dan diverifikasi serta tombol Restart and update.': 'The Arus update dialog shows a downloaded, verified package and the Restart and update button.',
    'Folder foto di tampilan berbagi Arus pada layar HP: breadcrumb, pencarian, filter jenis file, dan tombol unduh.': 'A photo folder in the Arus sharing view on a phone: breadcrumbs, search, a file type filter, and download buttons.',
    'Folder pilihan di perangkat lain': 'Your chosen folder on another device',
    'Folder pilihan di PC bisa dibuka dari HP atau laptop lewat Wi-Fi yang sama. Tautannya menampilkan subfolder, foto, dan video; file disimpan langsung tanpa diunggah ke internet.': 'A chosen folder on your PC can be opened from a phone or laptop on the same Wi-Fi. The link shows subfolders, photos, and videos; files save directly without being uploaded to the internet.',
    'Masa akses · kata sandi opsional': 'Access periods · optional password',

    /* closing */
    'Pasang Arus, lalu biarkan ia bekerja.': 'Install Arus, then let it work.',
    'Installer 5,2 MB untuk Windows 10/11 64-bit. Setelah dipasang, Arus berjalan di tray dan hanya muncul saat dibutuhkan. Tanpa akun, tanpa iklan.': 'A 5.2 MB installer for Windows 10/11 64-bit. Once installed, Arus runs in the tray and only appears when needed. No account, no ads.',
    'Versi 1.1.3 · Rilis 30 November 2026': 'Version 1.1.3 · Released November 30, 2026',

    /* footer */
    'Batasan': 'Limits',

    /* guide */
    'Panduan': 'Guide',
    'Isi panduan': 'Guide contents',
    'Mulai dari installer, lanjut ke unduhan pertama.': 'Start with the installer, then your first download.',
    'Tiga tahap, sekitar tiga menit. Ekstensi hanya perlu dipasang sekali per browser; setelah itu Arus menerima tautan dari halaman yang kamu buka.': 'Three stages, about three minutes. The extension only has to be installed once per browser; after that, Arus accepts links from the pages you open.',
    'Pasang aplikasi': 'Install the app',
    'Sambungkan browser': 'Connect your browser',
    'Unduh pertama': 'First download',
    'Yang perlu disiapkan: Windows 10/11 64-bit. Chrome, Edge, Brave, atau Chromium hanya untuk menangkap media. ffmpeg hanya untuk HLS/DASH.': 'What you need: Windows 10/11 64-bit. Chrome, Edge, Brave, or Chromium only for capturing media. ffmpeg only for HLS/DASH.',
    '±1 menit': '±1 min',
    '±2 menit': '±2 min',
    '±30 detik': '±30 sec',
    'Tekan Unduh untuk Windows di halaman ini. Installer': 'Press Download for Windows on this page. The installer',
    'berukuran sekitar 5,2 MB.': 'is about 5.2 MB.',
    'Jalankan installer. Karena belum ditandatangani, Windows SmartScreen bisa meminta konfirmasi: pilih More info, lalu Run anyway.': 'Run the installer. Because it is not code-signed, Windows SmartScreen may ask for confirmation: choose More info, then Run anyway.',
    'Ikuti proses pemasangan. Setelah selesai, Arus terbuka dan tetap tersedia di tray meski jendelanya ditutup.': 'Follow the setup. When it finishes, Arus opens and stays available in the tray even after you close its window.',
    'Panduan ekstensi muncul sekali setelah setup. Kamu bisa mengikutinya langsung, atau menutupnya dan membuka Pengaturan → Tangkapan browser kapan saja.': 'The extension guide appears once after setup. You can follow it right away, or close it and open Settings → Browser capture whenever you like.',
    'Di Arus, buka Pengaturan → Tangkapan browser. Status di sana menunjukkan apakah ekstensi sudah terdeteksi.': 'In Arus, open Settings → Browser capture. The status there shows whether the extension has been detected.',
    'Klik Buka folder. Folder': 'Click Open folder. The',
    'sudah menyertai aplikasi, jadi tidak ada file terpisah yang perlu diunduh.': 'folder ships with the app, so there is no separate file to download.',
    'Klik Buka halaman ekstensi. Kalau Chrome atau Edge menampilkan pemilihan profil, pilih profil yang biasa dipakai lalu buka': 'Click Open extensions page. If Chrome or Edge shows a profile picker, choose the profile you normally use and open',
    '. Di Edge, alamatnya': '. In Edge, the address is',
    'Aktifkan Developer mode di pojok kanan atas, pilih Load unpacked, lalu arahkan ke folder': 'Turn on Developer mode in the top right corner, choose Load unpacked, then point it at the',
    'tadi.': 'folder.',
    'Kembali ke Arus. Status berubah menjadi Ekstensi tersambung. Kalau belum, tekan tombol periksa sekali lagi.': 'Go back to Arus. The status changes to Extension connected. If it does not, press the check button once more.',
    'Chrome dan Edge tidak mengizinkan pemasangan senyap, jadi langkah ini memang manual. Cukup sekali per browser. Saat Arus diperbarui, klik Reload di halaman ekstensi.': 'Chrome and Edge do not allow silent installs, so this step is manual. Once per browser is enough. When Arus is updated, click Reload on the extensions page.',
    'membuka unduhan baru. Tempel URL, lalu pilih folder simpan.': 'opens a new download. Paste the URL, then choose a save folder.',
    'Atur jumlah koneksi 1–32 dan batas kecepatan bila perlu. Untuk file biasa, pengaturan awal sudah cukup.': 'Set the number of connections (1–32) and a speed limit if you need one. For regular files, the defaults are enough.',
    'Untuk video atau audio, klik tombol ekstensi Unduh dengan Arus, atau arahkan kursor ke media dan tekan': 'For video or audio, click the Download with Arus extension button, or point at the media and press',
    'Menyalin URL juga cukup: Arus menawarkan tautan yang ada di clipboard. Ekstensi dan clipboard sama-sama membutuhkan Arus yang sedang berjalan.': 'Copying the URL also works: Arus offers links found in your clipboard. Both the extension and the clipboard need Arus to be running.',
    'Pantau antrean. Jeda dan Lanjutkan bekerja selama server mendukung range request, jadi unduhan tidak mengulang dari nol.': 'Watch the queue. Pause and Resume work as long as the server supports range requests, so the download does not start over.',
    'Setelah selesai, Arus menghitung SHA-256 dan menampilkan popup singkat. Buka folder dari baris unduhan, atau cocokkan hash dengan nilai dari sumber.': 'When it finishes, Arus computes SHA-256 and shows a brief popup. Open the folder from the download row, or compare the hash with the value from the source.',
    'HLS dan DASH memerlukan ffmpeg untuk menggabungkan segmen. Pintasan lain:': 'HLS and DASH require ffmpeg to join segments. Other shortcuts:',
    'mencari di antrean,': 'searches the queue,',
    'membuka pengaturan.': 'opens settings.'
  });

  Object.assign(DICT, {
    /* tutorial page */
    'Tutorial Arus · 8 bab video': 'Arus tutorials · 8 video chapters',
    '8 bab · 16 video': '8 chapters · 16 videos',
    'Tutorial video Arus:': 'Arus video tutorials:',
    'dari installer sampai berbagi ke ponsel.': 'from the installer to sharing with your phone.',
    'Delapan bab dari aplikasi Arus asli. Tiap video punya langkah singkat, subtitle, dan transkrip yang bisa diklik.': 'Eight chapters from the real Arus app. Each video has short steps, subtitles, and a clickable transcript.',
    'Cara pakai': 'How to use',
    'Pilih bab dari daftar.': 'Pick a chapter from the list.',
    'Putar video. Subtitle aktif otomatis.': 'Play the video. Subtitles start by default.',
    'Buka transkrip untuk melompat ke bagian tertentu.': 'Open the transcript to jump to a specific part.',
    'Bab': 'Chapters',
    'Video': 'Videos',
    'Bahasa': 'Languages',
    'Format': 'Format',
    'Video mengikuti bahasa situs: Indonesia atau Inggris. Rekaman aplikasi asli; detail sensitif seperti tautan berbagi dan alamat jaringan sudah disamarkan.': 'Videos follow the site language: Indonesian or English. Real app recordings; sensitive details such as share links and network addresses are masked.',
    'Daftar bab': 'Chapters',
    'Kembali ke atas': 'Back to top',
    'Tutorial video': 'Video tutorials',
    'Buka panduan lengkap': 'Open the full guide',
    'Mulai dari bab 01': 'Start with chapter 01',
    'Putar bab 01: Unduhan pertama': 'Play chapter 01: Your first download',
    'Bab 01 · Unduhan pertama': 'Chapter 01 · Your first download'
  });

  Object.assign(DICT, {
    'Arus 1.1.7: kepekatan kaca kini bisa kamu atur sendiri.': 'Arus 1.1.7: set your own glass strength.',
    'Rilis 3 Desember 2026. Kepekatan kaca mendapat slider, sisa tampilan di tepi jendela pada sebagian PC dihilangkan, dan istilah seperti Liquid glass tidak lagi dipaksa diterjemahkan. Ekstensi 1.4.1 tidak berubah.': 'Released December 3, 2026. Glass strength gets a slider, leftover rendering at window edges on some PCs is gone, and terms like Liquid glass are no longer force-translated. Extension 1.4.1 is unchanged.',
    '3 Desember 2026': 'December 3, 2026',
    'Kepekatan kaca diatur sendiri': 'Glass strength, set by you',
    'Di Settings > Appearance ada slider Kepekatan kaca dari 20 sampai 100 persen, dengan 62 sebagai nilai awal. Naikkan saat wallpaper terlalu ramai, turunkan saat ingin desktop lebih terlihat.': 'Settings > Appearance now has a Glass strength slider from 20 to 100 percent, starting at 62. Raise it when the wallpaper is busy, lower it when you want the desktop to show through.',
    'Tepi jendela bersih': 'Clean window edges',
    'Lapisan latar yang menempel saat halaman digulir dan blur pada permukaan daftar dilepas. Di PC yang sebelumnya menyisakan potongan daftar di sisi jendela, tepinya kini bersih.': 'The background layer that stuck while scrolling and the blur on list surfaces are removed. On PCs that used to leave slivers of the list at the window sides, the edges are now clean.',
    'Istilah yang dibiarkan apa adanya': 'Terms left as they are',
    'Liquid glass, Tinted, dan Clear tidak lagi dipaksa jadi bahasa Indonesia. Teks bantuan di Appearance juga ditulis ulang supaya lebih jelas.': 'Liquid glass, Tinted, and Clear are no longer forced into Indonesian. The helper text in Appearance is also rewritten to be clearer.',
    'Alur pembaruan Arus': 'Arus update flow',
    'Cek saat dibuka': 'Check at launch',
    'Arus menanyakan rilis terbaru ke GitHub saat aplikasi dibuka dan tiap 6 jam selama berjalan.': 'Arus asks GitHub for the latest release when the app opens and every 6 hours while it runs.',
    'Unduh dan verifikasi': 'Download and verify',
    'Paket ZIP diunduh di latar belakang, dicek tanda tangannya, lalu fingerprint SHA-256 ditampilkan.': 'The ZIP package downloads in the background, its signature is checked, then its SHA-256 fingerprint is shown.',
    'Restart dan pakai': 'Restart and use',
    'Arus menutup, menyalin versi baru, lalu membuka lagi dengan data dan antrean yang sama.': 'Arus closes, copies the new version, then reopens with the same data and queue.',
    'Pembaruan 1.1.7 diterapkan langsung dari dalam Arus. Instalasi 1.1.3 ke atas bisa memperbarui diri tanpa installer.': 'The 1.1.7 update applies directly inside Arus. Installs on 1.1.3 or newer can update themselves without an installer.',
    'Dialog pembaruan Arus menampilkan versi 1.1.7 siap dipasang dengan tombol Restart and update.': 'The Arus update dialog showing version 1.1.7 ready to install with a Restart and update button.',
    'Versi 1.1.7': 'Version 1.1.7',
    'Unduh Arus 1.1.7': 'Download Arus 1.1.7',
    'Versi 1.1.7 · Rilis 3 Desember 2026': 'Version 1.1.7 · Released December 3, 2026',
    'Bisa. Arus memeriksa rilis lebih baru saat dibuka, tiap 6 jam selama berjalan, dan saat kamu menekan Check now. Pengecekan otomatis bisa dimatikan di Behaviour. Jika ada versi baru, popup muncul saat aplikasi dibuka dan Arus mengunduh paket yang tanda tangannya valid di latar belakang. Tekan Restart & update untuk menerapkannya langsung tanpa installer; unduhan aktif dan berbagi LAN harus dihentikan lebih dulu. Versi 1.1.7 memakai updater yang sama, jadi instalasi 1.1.3 ke atas bisa langsung memperbarui diri.': 'Yes. Arus checks for newer releases at launch, every 6 hours while running, and when you press Check now. Automatic checks can be turned off in Behaviour. When a new version is available, a popup appears at launch and Arus downloads the validly signed package in the background. Press Restart & update to apply it directly without an installer; active downloads and LAN sharing must stop first. Version 1.1.7 uses the same updater, so installs on 1.1.3 or newer can update themselves directly.'
  });

  Object.assign(DICT, {
    /* home page */
    'Arus · Download manager Windows yang ringan': 'Arus · A lightweight download manager for Windows',
    'Unduh Arus': 'Download Arus',
    'Cara kerja': 'How it works',
    'Ekstensi': 'Extension',
    'Harga': 'Pricing',
    'Tutorial': 'Tutorials',
    'Download manager ringan untuk Windows.': 'A lightweight download manager for Windows.',
    'Arus membagi satu file ke hingga 32 koneksi paralel, melanjutkan unduhan lewat range request, dan menyimpan semua transfer dalam satu antrean. Tanpa akun, tanpa iklan.': 'Arus splits one file across up to 32 parallel connections, resumes downloads via range requests, and keeps every transfer in one queue. No account, no ads.',
    'Unduh Arus gratis': 'Download Arus for free',
    'Windows 10/11 · 5,2 MB · Versi 1.1.7': 'Windows 10/11 · 5.2 MB · Version 1.1.7',
    'Gulir': 'Scroll',
    'untuk membuka': 'to open',
    'Lihat tutorial': 'View tutorials',
    'Tampilan Arus: antrean unduhan dengan satu transfer aktif, empat kartu ringkasan, dan riwayat unduhan selesai.': 'The Arus interface: a download queue with one active transfer, four summary cards, and a finished download history.',
    'Terintegrasi dengan browser dan aplikasi yang sudah kamu pakai': 'Integrates with the browsers and apps you already use',
    'Satu antrean untuk semua unduhan.': 'One queue for every download.',
    'Tempel tautan, Arus baca detail file': 'Paste a link, Arus reads the file details',
    'Satu baris URL cukup. Arus membaca nama file, ukurannya, dan apakah server mendukung resume sebelum unduhan dimulai.': 'One URL line is enough. Arus reads the file name, its size, and whether the server supports resume before the download starts.',
    'Satu file, banyak koneksi': 'One file, many connections',
    'Sampai 32 koneksi mengambil bagian berbeda dari file yang sama. Satu jalur yang lambat tidak menahan bagian lain.': 'Up to 32 connections fetch different parts of the same file. One slow path does not hold up the rest.',
    'Koneksi putus, unduhan dilanjutkan': 'If the connection drops, the download resumes',
    'Progres tiap bagian disimpan. Selama server mendukung range request, Arus melanjutkan dari byte terakhir, bukan dari nol.': 'Progress for each part is saved. As long as the server supports range requests, Arus continues from the last byte instead of starting over.',
    'Empat pengaturan antrean': 'Four queue settings',
    'Kategori, prioritas, jadwal, dan batas kecepatan bisa diatur per unduhan, termasuk saat antrean berisi puluhan file.': 'Category, priority, schedule, and speed limit can be set per download, even with dozens of files in the queue.',
    'Tangkap tautan': 'Catch a link',
    '5,7 GB · resume didukung': '5.7 GB · resume supported',
    'Siap': 'Ready',
    'Dari clipboard': 'From clipboard',
    'Dari Chrome': 'From Chrome',
    'Unduhan': 'Downloads',
    '13,5 MB/s · sisa 2 menit': '13.5 MB/s · 2 minutes left',
    'dari 32 koneksi': 'of 32 connections',
    'Ditulis langsung ke disk': 'Written straight to disk',
    'Terputus': 'Interrupted',
    'Bagian 3 dari 4 tersimpan': 'Part 3 of 4 saved',
    'Koneksi hilang 21.14': 'Connection lost at 21:14',
    'Lanjutkan': 'Resume',
    'Jadwal': 'Schedule',
    'Mulai otomatis': 'Starts automatically',
    'Setiap hari, 01.00': 'Every day, 01:00',
    'Batas kecepatan': 'Speed limit',
    '8 MB/s saat malam': '8 MB/s at night',
    'Video ke folder Video': 'Video to the Video folder',
    'Kategori otomatis': 'Automatic category',
    'Dari tautan ke file dalam tiga tahap.': 'From link to file in three stages.',
    'Tautan masuk': 'The link arrives',
    'Dari toolbar browser, clipboard, atau Ctrl+N. Selama URL bisa diunduh, Arus menerimanya.': 'From the browser toolbar, clipboard, or Ctrl+N. If the URL can be downloaded, Arus accepts it.',
    'Mesin Rust memecah': 'The Rust engine splits it',
    'Segmen dijadwalkan, koneksi dibuka, dan tiap byte ditulis langsung ke posisi akhirnya di disk.': 'Segments are scheduled, connections open, and every byte is written straight to its final position on disk.',
    'File siap dipakai': 'The file is ready',
    'Saat selesai, Arus menghitung SHA-256 untuk memeriksa keutuhan file.': 'When it finishes, Arus computes SHA-256 to verify the file is intact.',
    'File jadi': 'Finished file',
    'Mesin Rust': 'Rust engine',
    'Tautan': 'Link',
    'Ekstensi browser untuk menangkap tautan.': 'A browser extension for capturing links.',
    'Tangkap tautan dari halaman yang kamu buka tanpa pindah aplikasi. Satu ekstensi untuk Chrome, Edge, Brave, dan Chromium; clipboard menangkap sisanya.': 'Catch links from the page you are on without switching apps. One extension for Chrome, Edge, Brave, and Chromium; the clipboard catches the rest.',
    'Panduan pasang ekstensi': 'Extension setup guide',
    'Sekali pasang per browser, sekitar dua menit.': 'One install per browser, about two minutes.',
    'Tidak ada file yang diunggah ke server.': 'No files are uploaded to a server.',
    'Arus tidak mengunggah file ke server, tidak meminta akun, dan tidak mengirim laporan pemakaian otomatis. Semua proses berjalan lokal di PC kamu.': 'Arus does not upload files to a server, does not ask for an account, and does not send automatic usage reports. Everything runs locally on your PC.',
    'Unduhan langsung ke disk': 'Downloads straight to disk',
    'Data ditulis sambil diunduh, bukan ditampung di RAM. File 5 GB tidak membuat pemakaian memori ikut naik.': 'Data is written while it downloads, not buffered in RAM. A 5 GB file does not push memory use up with it.',
    'Tanpa pendaftaran, profil, atau sinkronisasi cloud. Pasang, pakai, selesai.': 'No sign-up, profile, or cloud sync. Install it, use it, done.',
    'Tanpa telemetri': 'No telemetry',
    'Tidak ada laporan pemakaian otomatis. Arus terhubung keluar hanya untuk mengunduh, mengecek rilis, atau saat kamu melapor sendiri.': 'No automatic usage reports. Arus connects out only to download, check releases, or when you send a report yourself.',
    'Sumber terbuka': 'Open source',
    'Lisensi MIT. Kamu bisa membaca kodenya, mem-build sendiri, atau memeriksa apa saja yang dikirim keluar.': 'MIT licensed. You can read the code, build it yourself, or inspect exactly what it sends out.',
    'Untuk file besar: ISO, dataset, installer game.': 'For large files: ISOs, datasets, game installers.',
    'Kalau file seukuran ini terputus di menit terakhir, mengunduh ulang dari awal membuang waktu dan kuota.': 'If a file this size drops in the final minute, starting over wastes time and bandwidth.',
    '“Satu koneksi yang lambat tidak seharusnya menahan seluruh file.”': '“One slow connection should not hold up the whole file.”',
    'Prinsip Arus sejak versi pertama': 'An Arus principle since the first version',
    'Hanya dipecah kalau server mendukungnya.': 'Only split when the server supports it.',
    'Lanjut dari byte terakhir, bukan dari nol.': 'Continue from the last byte, not from zero.',
    'Cek keutuhan file setelah selesai.': 'Verify the file once it finishes.',
    'koneksi paralel per file': 'parallel connections per file',
    'RAM saat idle': 'RAM at idle',
    'ukuran installer': 'installer size',
    'akun, iklan, telemetri': 'accounts, ads, telemetry',
    'Gratis penuh, tanpa uji coba.': 'Fully free, no trial.',
    'Tidak ada kartu kredit atau fitur yang dikunci. Semua fitur bisa dipakai tanpa membayar.': 'No credit card and no locked features. Every feature works without paying.',
    'Gratis': 'Free',
    'Semua fitur terbuka, tanpa batas waktu.': 'Every feature unlocked, with no time limit.',
    'selamanya, tanpa syarat': 'forever, no strings attached',
    'Unduh gratis': 'Download for free',
    'Semua fitur terbuka': 'All features unlocked',
    '1–32 koneksi paralel': '1–32 parallel connections',
    'Pembaruan otomatis': 'Automatic updates',
    'Opsional': 'Optional',
    'Dukungan sukarela untuk pengembangan.': 'Optional support for development.',
    'Bebas': 'Any amount',
    'mulai Rp 1.000 lewat QRIS': 'starting at Rp 1,000 via QRIS',
    'Dukung lewat QRIS': 'Support via QRIS',
    'Nominal bebas': 'Any amount',
    'Sekali atau kapan pun': 'Once or whenever',
    'Untuk domain dan rilis': 'For the domain and releases',
    'Tidak membuka fitur khusus': 'Does not unlock special features',
    'Sumber': 'Source',
    'Untuk yang mau membaca atau memodifikasi.': 'For those who want to read or modify it.',
    'lisensi terbuka': 'open-source license',
    'Buka GitHub': 'Open GitHub',
    'Kode di GitHub': 'Code on GitHub',
    'Fork dan build sendiri': 'Fork and build it yourself',
    'Issue tracker publik': 'Public issue tracker',
    'Tanpa vendor lock-in': 'No vendor lock-in',
    'Harga dalam rupiah. Semua fitur gratis; dukungan tidak membeli akses apa pun.': 'Prices in rupiah. Every feature is free; support does not buy access to anything.',
    'Pertanyaan umum.': 'Common questions.',
    'Pilih pertanyaan untuk melihat jawabannya.': 'Pick a question to see the answer.',
    'Pusat bantuan Arus': 'Arus help center',
    'Masih ada pertanyaan lain?': 'Still have another question?',
    'Tetap berjalan saat jendela ditutup.': 'Keeps running when the window is closed.',
    'Arus berjalan di system tray. Antrean, jadwal, dan transfer aktif tetap berjalan sampai kamu membukanya lagi.': 'Arus runs in the system tray. Queues, schedules, and active transfers keep running until you open it again.',
    'Windows 10/11 64-bit · 5,2 MB · Versi 1.1.7': 'Windows 10/11 64-bit · 5.2 MB · Version 1.1.7',
    'Download manager untuk Windows, ditulis dengan Rust dan Tauri.': 'A download manager for Windows, written in Rust and Tauri.',
    'Bukan produk IDM dan tidak berafiliasi dengan Internet Download Manager.': 'Not an IDM product and not affiliated with Internet Download Manager.',
    'Situs ini mencatat statistik kunjungan sederhana: halaman yang dibuka, tombol yang diklik, alamat IP, dan perkiraan wilayah. Tidak ada cookie iklan.': 'This site keeps simple visit statistics: pages opened, buttons clicked, IP address, and approximate region. No advertising cookies.',
    'Proyek': 'Project',
    'Catatan rilis': 'Release notes',
    'Sumber daya': 'Resources',
    'Panduan ekstensi': 'Extension guide',
    'Privasi': 'Privacy',
    'GitHub Arus': 'Arus on GitHub',
    'Discord Arus': 'Arus on Discord',
    'Installer diunduh': 'Downloaded',
    'kali.': 'times.',
    'Installer Arus mulai diunduh. Jalankan installer setelah unduhan selesai.': 'The Arus installer is starting to download. Run the installer once it finishes.',
    'Kalau mau, kamu bisa memberi dukungan sekali untuk pengembangan berikutnya. Nominal bebas, dan semua fitur tetap gratis.': 'If you like, you can send a one-time contribution to support the next round of work. Any amount, and every feature stays free.',
    'Nominal bebas, mulai Rp 1.000. Kode QR mengikuti nominal yang kamu pilih.': 'Any amount, starting at Rp 1,000. The QR code follows the amount you choose.',
    'Rp 10 rb': 'Rp 10k',
    'Rp 25 rb': 'Rp 25k',
    'Rp 50 rb': 'Rp 50k',
    'Rp 100 rb': 'Rp 100k',
    'Pindai kode QR dengan aplikasi bank atau e-wallet yang mendukung QRIS.': 'Scan the QR code with a bank or e-wallet app that supports QRIS.',
    'Nominal yang kamu pilih dimasukkan ke kode QR. Arus tidak menyimpan data pembayaran. Pembayaran diproses oleh penyedia QRIS dan aplikasi bank atau e-wallet kamu.': 'The amount you choose goes into the QR code. Arus does not store payment data. Payment is processed by the QRIS provider and your bank or e-wallet app.',
    'Nominal bebas, minimal Rp 1.000.': 'Any amount, starting at Rp 1,000.',
    'Maksimal Rp 50.000.000.': 'Maximum Rp 50,000,000.'
  });

  const RULES = [
    [/^([\d.,]+) unduhan$/i, '$1 downloads'],
    [/^segmen (\d+)$/i, 'segment $1'],
    [/^Rilis (\d+\.\d+\.\d+)$/i, 'Release $1'],
    [/^Unduh Arus (\d+\.\d+\.\d+)$/i, 'Download Arus $1'],
    [/^(\d+) unduhan$/i, '$1 downloads'],
    [/^Menghitung unduhan…$/i, 'Counting downloads…'],
    [/^Minimal (Rp [\d.]+)\.$/i, 'Minimum $1.'],
    [/^Maksimal (Rp [\d.]+)\.$/i, 'Maximum $1.'],
    [/^Nominal bebas, minimal (Rp [\d.]+)\.$/i, 'Any amount, starting at $1.'],
    [/^QR tidak tersedia$/i, 'QR is not available']
  ];

  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  let current = 'id';
  let mo = null;
  const titleSource = typeof document !== 'undefined' ? document.title : '';
  const nodeSource = new WeakMap();
  const nodeApplied = new WeakMap();
  const attrSource = new WeakMap();
  const attrApplied = new WeakMap();

  function normalize(text) {
    return String(text).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function ruleTranslation(text) {
    for (const [pattern, replacement] of RULES) {
      if (pattern.test(text)) return text.replace(pattern, replacement);
    }
    return null;
  }

  function translateString(value) {
    const raw = String(value);
    if (!raw || !/[A-Za-z]/.test(raw)) return raw;
    const leading = raw.match(/^\s*/)[0];
    const trailing = raw.match(/\s*$/)[0];
    const core = normalize(raw);
    if (!core) return raw;
    if (Object.prototype.hasOwnProperty.call(DICT, core)) return leading + DICT[core] + trailing;
    const ruled = ruleTranslation(core);
    return ruled === null ? raw : leading + ruled + trailing;
  }

  function shouldSkip(node) {
    const parent = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!parent || !parent.closest) return false;
    return Boolean(parent.closest('script, style, textarea, pre, code, [data-no-i18n], [translate="no"], [contenteditable="true"]'));
  }

  function translateNode(node) {
    if (!node || node.nodeType !== Node.TEXT_NODE || shouldSkip(node)) return;
    let source = nodeSource.get(node);
    if (source === undefined) {
      source = node.nodeValue;
      nodeSource.set(node, source);
    } else if (node.nodeValue !== source && node.nodeValue !== nodeApplied.get(node)) {
      source = node.nodeValue;
      nodeSource.set(node, source);
    }
    if (current === 'id') {
      if (node.nodeValue !== source) node.nodeValue = source;
      return;
    }
    const translated = translateString(source);
    if (node.nodeValue !== translated) {
      node.nodeValue = translated;
      nodeApplied.set(node, translated);
    }
  }

  function translateElementAttrs(element) {
    if (!element || element.nodeType !== Node.ELEMENT_NODE || shouldSkip(element)) return;
    let sources = attrSource.get(element);
    for (const name of ATTRS) {
      if (!element.hasAttribute(name)) continue;
      if (!sources) {
        sources = {};
        attrSource.set(element, sources);
      }
      if (!Object.prototype.hasOwnProperty.call(sources, name)) sources[name] = element.getAttribute(name);
      const appliedMap = attrApplied.get(element) || {};
      const value = element.getAttribute(name);
      if (value !== sources[name] && value !== appliedMap[name]) sources[name] = value;
      if (current === 'id') {
        if (element.getAttribute(name) !== sources[name]) element.setAttribute(name, sources[name]);
        continue;
      }
      const translated = translateString(sources[name]);
      if (element.getAttribute(name) !== translated) {
        element.setAttribute(name, translated);
        appliedMap[name] = translated;
        attrApplied.set(element, appliedMap);
      }
    }
  }

  function translateTree(root) {
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) {
      translateNode(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
    if (root.nodeType === Node.ELEMENT_NODE) translateElementAttrs(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return shouldSkip(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
    });
    let node;
    while ((node = walker.nextNode())) translateNode(node);
    if (root.querySelectorAll) {
      for (const element of root.querySelectorAll(ATTRS.map((name) => `[${name}]`).join(','))) {
        translateElementAttrs(element);
      }
    }
  }

  function onMutations(records) {
    if (current !== 'en') return;
    for (const record of records) {
      if (record.type === 'characterData') {
        const node = record.target;
        if (nodeApplied.get(node) === node.nodeValue) continue;
        nodeSource.set(node, node.nodeValue);
        translateNode(node);
      } else if (record.type === 'childList') {
        for (const node of record.addedNodes) translateTree(node);
      } else if (record.type === 'attributes') {
        const element = record.target;
        const attr = record.attributeName;
        if (!ATTRS.includes(attr)) continue;
        const applied = attrApplied.get(element);
        if (applied && applied[attr] === element.getAttribute(attr)) continue;
        let sources = attrSource.get(element);
        if (!sources) {
          sources = {};
          attrSource.set(element, sources);
        }
        sources[attr] = element.getAttribute(attr) ?? '';
        translateElementAttrs(element);
      }
    }
  }

  function updatePickers() {
    for (const button of document.querySelectorAll('[data-lang-value]')) {
      const active = button.getAttribute('data-lang-value') === current;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    document.documentElement.lang = current === 'en' ? 'en' : 'id';
  }

  function apply(root) {
    translateTree(root || document.body);
    document.title = current === 'en' ? translateString(titleSource) : titleSource;
    updatePickers();
  }

  function setLanguage(next, options) {
    const value = next === 'en' ? 'en' : 'id';
    if (value === current) {
      updatePickers();
      return;
    }
    current = value;
    if (!options || options.persist !== false) {
      try { localStorage.setItem(STORAGE_KEY, value); } catch (error) { /* storage can be unavailable */ }
    }
    apply(document.body);
    document.documentElement.lang = value === 'en' ? 'en' : 'id';
    document.dispatchEvent(new CustomEvent('arus:languagechange', { detail: { lang: value } }));
  }

  function initialLanguage() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'id') return saved;
    } catch (error) { /* ignore */ }
    return 'id';
  }

  function bindPickers() {
    document.addEventListener('click', (event) => {
      const button = event.target.closest('[data-lang-value]');
      if (!button) return;
      event.preventDefault();
      setLanguage(button.getAttribute('data-lang-value'));
    });
  }

  current = initialLanguage();
  document.documentElement.lang = current === 'en' ? 'en' : 'id';
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      apply(document.body);
      bindPickers();
      mo = new MutationObserver(onMutations);
      mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    });
  } else {
    apply(document.body);
    bindPickers();
    mo = new MutationObserver(onMutations);
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  window.ArusSiteLang = {
    get current() { return current; },
    get locale() { return current === 'en' ? 'en-US' : 'id-ID'; },
    set: setLanguage,
    apply,
    t: (value) => (current === 'en' ? translateString(value) : value),
    translate: translateString
  };
})();
