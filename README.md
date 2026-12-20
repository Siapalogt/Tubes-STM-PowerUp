**URL Aplikasi:** [PowerUp: Filter Mode Aura Berbasis Suara](https://siapalogt.github.io/Tubes-STM-PowerUp/)

# PowerUp: Filter Mode Aura Berbasis Suara

## Deskripsi

Pengguna melihat tampilan webcam dirinya dengan efek aura yang bereaksi langsung terhadap suara dari mikrofon. Saat pengguna bersuara keras atau berteriak, muncul ilustrasi rambut kuning menyala di atas kepala beserta pendaran cahaya di sekitar wajah. Pada volume tertentu, layar ikut bergetar ringan dan suara pengguna berubah menjadi lebih berat serta bergema. Seluruh tampilan visual dan efek suara tersebut dapat direkam dan diunduh langsung menjadi file video.

![Demo PowerUp Filter Mode Aura](./assets/demo.gif)

---

## Anggota Tim & Pembagian Tugas

| Nama | NIM | ID GitHub | Pembagian Tugas |
| :--- | :--- | :--- | :--- |
| `[Jefri Wahyu Fernando Sembiring]` | `[123140206]` | [@Siapalogt](https://github.com/Siapalogt) | `[Full Stack]`|

---

## Cara Pakai & Cara Menjalankan Lokal

### Cara Pakai di Aplikasi
1. Buka URL aplikasi di browser modern (Chrome/Edge disarankan karena mendukung `MediaPipe`, `Web Audio API`, dan `MediaRecorder`).
2. Klik tombol **Mulai Kamera & Mic**, lalu berikan izin akses kamera dan mikrofon.
3. Atur slider **Ambang Teriak** (`15–120`, default `45`) agar sesuai dengan volume suara dan kondisi kebisingan ruangan.
4. *(Opsional)* Centang **Dengar Suara Efek (Gunakan Headset)** jika ingin memantau suara terproses secara langsung.
5. Bersuara keras atau berteriak untuk mengaktifkan mode **Super Saiyan** (atau buka mulut lebar untuk memicu efek audio).
6. Klik **Mulai Rekam** untuk merekam video beserta efek audio, lalu klik **Stop & Unduh Video** untuk mengunduh file `.webm`.

### Cara Menjalankan Lokal
1. Clone repositori ini:
   ```bash
   git clone https://github.com/Siapalogt/Tubes-STM-PowerUp.git
   cd Tubes-STM-PowerUp
   ```
2. Instal dependensi:
   ```bash
   npm install
   ```
3. Jalankan server lokal (`npx serve .`):
   ```bash
   npm start
   ```
4. Buka URL lokal yang muncul di terminal (umumnya `http://localhost:3000`) melalui browser.

---

## Tabel Efek & Pemicunya

| Efek | Pemicu | Detail Implementasi di Kode |
| :--- | :--- | :--- |
| **Rambut menyala (Level 1 & Level 2)** *(visual landmark wajah)* | **Volume suara melewati ambang batas** (`volume >= threshold`) & naik level saat energi penuh | Level 1 menampilkan `assets/goku_ssj.png` dan saat bar energi terisi penuh naik ke Level 2 menggunakan `assets/red_hair.png`, ditempel pada landmark dahi (`landmark[10]`) mengikuti skala jarak pelipis dan kemiringan kepala (`drawGokuHair` di `src/video_fx.js`). |
| **Aura, layar bergetar & sound effect** *(visual & audio reaktif)* | **Lonjakan volume suara melewati ambang batas** (`volume >= threshold`) & bertahan minimal 1 putaran SFX | Level 1 memakai `assets/supersaiyan_aura.png` + `assets/saiyan.mp3`; Level 2 (mode hybrid) memakai `assets/supersaiyan_red.png` + `assets/supersaiyangod.mp3` (~5 detik). SFX looping selama user terus berteriak, mengecil otomatis (*audio ducking*) saat pengguna berbicara, dan fade out perlahan setelah berhenti (`drawPowerAura` di `src/video_fx.js`, `setPowerUpSfx` & `setSfxDucking` di `src/audio_fx.js`). |
| **Suara berat & bergema** *(efek audio)* | **Ekspresi wajah: mulut terbuka lebar** (`isMouthOpen`, rasio bukaan bibir > `0.08`) | Input efek melewati gate `fxInputGain`, dipertebal dengan `BiquadFilterNode` (*lowshelf* `280 Hz`, `+18 dB` + *lowpass* `1400 Hz`), diberi gema lewat `DelayNode` (`0.22 s`, feedback `0.42` + *lowpass* `1200 Hz`) agar ekor gema tetap memudar alami, diseimbangkan oleh `DynamicsCompressorNode`, dan menampilkan badge `VOICE FX` pada HUD (`setPowerUpAudio` di `src/audio_fx.js`). |

---

## Rancangan Pipeline

```mermaid
flowchart LR
    A["Webcam & Mic<br/>(capture.js: getUserMedia 640x480)"] --> B["Deteksi Wajah<br/>(landmark.js: FaceLandmarker 478 titik)"]
    A --> C["Analisis & Efek Audio<br/>(audio_fx.js: Analyser, Lowshelf, Delay)"]
    B --> D{"Cek Pemicu<br/>(main.js)"}
    C --> D
    D -->|"volume >= threshold<br/>atau mouthWide"| E["setPowerUpAudio()<br/>(Bass Boost + Echo)"]
    D -->|"landmarks + volume<br/>+ isPowerUp"| F["Render Canvas 2D<br/>(video_fx.js: Mirror, Aura, Rambut, Shake, HUD)"]
    E --> G["MediaRecorder<br/>(recorder.js: canvasStream 30fps + processedStream)"]
    F --> G
    G --> H["Unduh Video .webm"]
```

### Alasan Pemilihan Rancangan Pipeline
*(Tulis ulang / sesuaikan bagian ini dengan kalimat Anda sendiri)*
- **Pemisahan jalur input (`capture.js`) dari pemrosesan (`landmark.js`, `audio_fx.js`, `video_fx.js`)**: Satu stream kamera dan mikrofon diambil sekali lalu dibagikan ke modul deteksi wajah dan pemrosesan audio agar perangkat tidak diakses ganda dan latensi antarframe tetap rendah.
- **Deteksi sisi klien (*client-side*) dengan MediaPipe & Web Audio API**: Seluruh inferensi landmark wajah (berbasis WASM/GPU) dan efek suara berjalan langsung di browser tanpa server backend, sehingga respons real-time terasa instan serta ramah privasi.
- **Komposisi pada satu `<canvas>` + `MediaStreamDestination`**: Menggambar video webcam *mirror*, aura, rambut, dan HUD ke satu canvas memudahkan sinkronisasi frame visual sekaligus memungkinkan perekaman langsung (`canvas.captureStream(30)`) yang digabung dengan jalur audio efek (`recordDest.stream`).

---

## Tabel FPS & Latensi

Pengukuran diambil langsung dari HUD performa pada resolusi canvas `640 × 480` menggunakan Google Chrome pada Windows 11.

| Kondisi Pengujian | Resolusi Canvas | FPS Terukur (Sampel HUD) | Latensi Pemrosesan (`ms`) | Keterangan Perangkat / Browser |
| :--- | :---: | :---: | :---: | :--- |
| Mode Base Form (diam) | `640 × 480` | `58–60 FPS` *(60 FPS)* | `14.5–16.0 ms` *(15.8 ms)* | Laptop Windows 11 / Google Chrome |
| Level 1 Super Saiyan (teriak + aura + shake + SFX) | `640 × 480` | `51–60 FPS` *(57 FPS)* | `13.9–21.3 ms` *(14.8 ms)* | Laptop Windows 11 / Google Chrome |
| Level 2 Super Saiyan God (rambut & aura merah + SFX) | `640 × 480` | `44–60 FPS` *(59 FPS)* | `14.3–25.0 ms` *(14.4 ms)* | Laptop Windows 11 / Google Chrome |
| Saat Perekaman Aktif (`MediaRecorder` `vp9,opus`) | `640 × 480` | `53–60 FPS` *(58 FPS)* | `14.4–21.3 ms` *(14.5 ms)* | Laptop Windows 11 / Google Chrome |

---

## Logbook Mingguan

| Minggu | Tanggal | Aktivitas / Progres | Hasil / Kendala |
| :---: | :--- | :--- | :--- |
| 1 | `26/11/2026` | Penentuan ide aplikasi (*PowerUp: Filter Mode Aura Berbasis Suara*), perancangan konsep efek & pemicu suara-visual, serta rancangan pipeline. | Konsep filter aura & daftar modul siap diimplementasikan. |
| 2 | `03/12/2026` | First commit struktur awal proyek (`src/`, `index.html`, `package.json`) untuk integrasi webcam/mic, MediaPipe `FaceLandmarker`, Web Audio API, dan `MediaRecorder`. | Pipeline dasar kamera, deteksi wajah, efek audio, dan perekaman berjalan untuk pengujian awal. |
| 3 | `10/12/2026` | Penambahan aset rambut Goku & aura Super Saiyan (`assets/`), pembersihan latar transparan aura & garis artefak rambut base, penyetelan posisi `HAIR_LAYOUT`, integrasi SFX `saiyan.mp3`, serta implementasi Level 2 *Super Saiyan God* (`red_hair.png`, `supersaiyan_red.png`, potongan 5 detik `supersaiyangod.mp3`). | Efek visual Level 1 & Level 2 tampil bersih (kendala interior putih pada aura merah dan *checkerboard* aura kuning berhasil diselesaikan). |
| 4 | `13–14/12/2026` | Perbaikan deteksi suara *sustain* (nonaktifkan `noiseSuppression`/`autoGainControl`, histeresis, buffer jeda napas), mode hybrid Level 2, *audio ducking* (`setSfxDucking`), badge `VOICE FX` untuk pemicu `isMouthOpen`, serta pembuatan & penambahan `assets/demo.gif`. | Kendala suara *sustain* terpotong oleh AEC browser teratasi; transisi Level 1 → Level 2 → *Power Down* berjalan mulus. |
| 5 | `17–20/12/2026` | Deployment GitHub Pages, evaluasi performa (FPS/latensi) dan ketahanan (cahaya, jarak, >1 orang), penyusunan & pengunggahan `report.pdf` (template IF ITERA), serta finalisasi dokumentasi `README.md`. | Aplikasi live dapat diakses via HTTPS, `report.pdf` masuk ke repositori, dan dokumentasi lengkap. |

---

## Keterbatasan

- **Sensitif terhadap kebisingan ruangan**: Deteksi volume memakai rata-rata amplitudo frekuensi (`AnalyserNode`), sehingga suara kipas atau keramaian di sekitar dapat memicu mode Super Saiyan jika slider *Ambang Teriak* terlalu rendah.
- **Ketergantungan pencahayaan & aksesori wajah**: Pada kondisi cahaya redup atau kemiringan kepala ekstrem, tracking `FaceLandmarker` (`numFaces: 1`) bisa meleset sesaat sehingga posisi rambut bergeser.
- **Hanya melacak 1 wajah**: Konfigurasi `numFaces: 1` pada `landmark.js` membuat efek hanya menempel pada wajah pertama yang terdeteksi.
- **Ketergantungan koneksi CDN untuk model**: `FaceLandmarker` memuat bundle WASM dan file model `face_landmarker.task` dari CDN eksternal saat inisialisasi pertama.
- **Format ekspor video & gema speaker**: `MediaRecorder` mengekspor ke format `.webm` (`vp9,opus`), dan fitur *Dengar Suara Efek* wajib memakai headset agar mikrofon tidak menangkap ulang suara speaker (*feedback*).

---

## Bagian yang Dibantu AI

- Membantu menyusun kerangka awal kode modular (`src/*.js`), komentar JSDoc, dan struktur dokumentasi `README.md`.
- Membantu menganalisis dan membersihkan artefak visual pada aset gambar (menghapus latar *checkerboard* dan watermark pada `assets/supersaiyan_aura.png` serta garis sisa pada `assets/goku_base.png`).
- Membantu menyetel parameter posisi dan skala rambut (`HAIR_LAYOUT` untuk mode Base dan Super Saiyan) serta kehalusan kontur `FACE_OVAL` di `src/video_fx.js`.


---

## Sumber Aset

| Aset | Kegunaan | Sumber |
| :--- | :--- | :--- |
| `assets/goku_base.png` | Ilustrasi rambut mode Base Form | [PNGWing](https://www.pngwing.com/en/free-png-ypslq)|
| `assets/goku_ssj.png` | Ilustrasi rambut mode Super Saiyan | [PNGWing](https://www.pngwing.com/en/free-png-ypslq)|
| `assets/supersaiyan_aura.png` | Ilustrasi aura Super Saiyan | [PNGWing](https://www.pngwing.com/en/free-png-zwmnt)|
| `assets/red_hair.png` | Ilustrasi rambut mode Super Saiyan God (Level 2) | [PNGWing](https://www.pngwing.com) |
| `assets/supersaiyan_red.png` | Ilustrasi aura mode Super Saiyan God (Level 2) | [PNGWing](https://www.pngwing.com) |
| `assets/saiyan.mp3` | Sound effect mode Super Saiyan (Level 1) | [MyInstants](https://www.myinstants.com/en/instant/super-saiyan-aura/) |
| `assets/supersaiyangod.mp3` | Sound effect mode Super Saiyan God (Level 2, potongan 5 detik) | [Youtube](https://www.youtube.com/watch?v=_mzX_rnsHX0) |
| `@mediapipe/tasks-vision` & `face_landmarker.task` | Model & WASM deteksi 478 landmark wajah | [MediaPipe Tasks Vision (jsDelivr / Google Storage)](https://developers.google.com/mediapipe/solutions/vision/face_landmarker) |
