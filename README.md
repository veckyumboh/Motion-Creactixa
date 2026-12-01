# Motion Creactixa — HTML/CSS/SVG Motion Graphic Studio

Pipeline produksi video motion graphic deterministik berbasis **HTML/CSS/SVG + Playwright (`playwright-core`) + FFmpeg**, dengan **parser SRT & sinkronisasi waktu scene otomatis**, **font offline lokal (`@fontsource/poppins`)**, dan **QA contact sheet**.

Dirancang agar langsung siap pakai di **Windows (komputer kantor)**, **Linux**, maupun **macOS** cukup lewat `git clone` + `npm install`.

---

## Prasyarat

1. **Node.js v18+** (disarankan v20+ LTS)
2. **Google Chrome** atau **Microsoft Edge** (terdeteksi otomatis di Windows, Linux, & macOS)
3. **FFmpeg** — otomatis mencoba `ffmpeg-static` dari npm, atau fallback ke FFmpeg sistem di `PATH`.

---

## Setup Cepat (Komputer Kantor / Baru Clone)

### 1. Clone & install dependensi
```bash
git clone <url-repo-kamu>
cd Motion-Creactixa
npm install
```

### 2. Cek environment (`doctor`)
```bash
npm run doctor
```

#### Catatan khusus Windows:
- **Browser**: `src/env.mjs` otomatis mendeteksi `Google Chrome` atau `Microsoft Edge` di `C:\Program Files`, `C:\Program Files (x86)`, dan `%LOCALAPPDATA%`. Jika lokasi browser custom, salin `.env.example` menjadi `.env` lalu isi `CHROME_PATH`.
- **FFmpeg**: jika `npm run doctor` melaporkan FFmpeg belum ditemukan (misalnya karena npm memblokir install script `ffmpeg-static`), jalankan salah satu:
  ```powershell
  # Opsi A: unduh binary ffmpeg-static bawaan repo
  node node_modules/ffmpeg-static/install.js

  # Opsi B: install FFmpeg sistem di Windows
  winget install Gyan.FFmpeg
  ```
  *(Setelah `winget install`, buka ulang terminal PowerShell/CMD lalu cek lagi `npm run doctor`.)*

#### Catatan Linux / macOS:
- Linux: otomatis mendeteksi `/usr/bin/google-chrome`, `chromium`, dll. Jika FFmpeg belum ada: `sudo apt install ffmpeg` atau `node node_modules/ffmpeg-static/install.js`.
- macOS: otomatis mendeteksi Google Chrome / Edge di `/Applications/`. Jika FFmpeg belum ada: `brew install ffmpeg` atau `node node_modules/ffmpeg-static/install.js`.

---

## Perintah Produksi

| Perintah | Fungsi |
| :--- | :--- |
| `npm run doctor` | Cek Node.js, Chrome/Edge, FFmpeg, font lokal, Brand DNA, & project |
| `npm run new-brand -- <slug> [--name "NAMA"]` | Buat folder Brand Context & Brand DNA klien baru di `brands/<slug>/` |
| `npm run new -- <slug> [--brand seika]` | Buat folder project video baru (otomatis terhubung ke Brand DNA jika cocok) |
| `npm run inspect -- <slug>` | Parse `subtitles.srt` & tampilkan tabel timing scene + Brand DNA aktif |
| `npm run preview -- <slug>` | Jalankan server preview interaktif (play/pause, scrubber, frame step, overlay SRT) |
| `npm run qa -- <slug>` | Render keyframe tiap scene menjadi contact sheet `dist/qa/sheet_*.png` |
| `npm run render -- <slug>` | Render deterministik frame-by-frame ke MP4 H.264 (`dist/*.mp4`) + `verify_sheet.png` |

### Contoh alur kerja untuk video baru
```bash
# 1. Buat project baru
npm run new -- seika-promo --brand "SEIKA"

# 2. Tempel file SRT ke projects/seika-promo/subtitles.srt
#    Edit warna/logo di projects/seika-promo/brand.json
#    Edit mapping scene di projects/seika-promo/project.json
#    Edit visual HTML/SVG di projects/seika-promo/scene.html

# 3. Verifikasi hasil parsing SRT & sinkronisasi waktu scene
npm run inspect -- seika-promo

# 4. Preview interaktif di browser
npm run preview -- seika-promo

# 5. QA cepat lewat contact sheet (tanpa tunggu render penuh)
npm run qa -- seika-promo

# 6. Render MP4 final (tanpa audio & tanpa burn-in subtitle, siap masuk editor)
npm run render -- seika-promo
```

### Opsi tambahan CLI
- **QA custom timestamp**:
  ```bash
  npm run qa -- demo-starter --times 0.5,2.0,4.5,8.0,11.0
  npm run qa -- demo-starter --every 1.5 --cols 4 --rows 2
  ```
- **Render parsial / custom kualitas**:
  ```bash
  npm run render -- demo-starter --start 0 --end 6 --crf 18 --preset fast
  npm run render -- demo-starter --out ./output-custom.mp4 --no-verify
  ```

---

## Cara Kerja Sinkronisasi SRT → Scene

Engine mendukung **3 mode** (urut prioritas):

1. **Mapping cue di `project.json` (disarankan)** — cukup tulis nomor cue SRT (`cueStart` & `cueEnd`, mulai dari 1). Saat durasi/tempo SRT berubah, waktu masuk & keluar scene otomatis menyesuaikan:
   ```json
   "scenes": [
     { "id": "intro", "label": "Intro", "cueStart": 1, "cueEnd": 1 },
     { "id": "compare", "label": "Perbandingan", "cueStart": 2, "cueEnd": 3 }
   ]
   ```
2. **Tag inline di `.srt`** — tulis `[scene:nama_scene]` di awal baris cue SRT (otomatis dibersihkan dari teks subtitle).
3. **Fallback otomatis** — jika keduanya tidak diatur, tiap cue SRT menjadi 1 scene.

Secara default `"continuousScenes": true` menjaga transisi antar-scene tetap mulus tanpa jeda layar kosong di antara jeda napas narasi.

---

## Struktur Repo

```text
Motion-Creactixa/
├── brands/                   # Client Brand Context (context.md), Brand DNA (brand.json), & logo assets per brand
├── references/               # Kumpulan video, moodboard, & catatan referensi motion graphic
├── src/
│   ├── env.mjs               # Auto-detect Chrome/Edge (Win/Linux/Mac), FFmpeg, Brand DNA loader, static server
│   ├── srt.mjs               # Parser SRT & sinkronisasi boundary scene otomatis
│   ├── doctor.mjs            # Cek kesiapan environment & daftar Brand DNA
│   ├── inspect.mjs           # Audit cue SRT & durasi scene
│   ├── new-brand.mjs         # Generator folder brand klien baru dari brands/_template/
│   ├── new-project.mjs       # Generator project baru dari template
│   ├── preview.mjs           # Local server + HUD scrubber interaktif
│   ├── qa.mjs                # Generator contact sheet PNG via FFmpeg tile
│   ├── render.mjs            # Renderer Playwright -> pipe FFmpeg H.264 MP4
│   └── runtime/
│       ├── motion-kit.css    # Font Poppins offline, canvas stage, komponen & preview HUD
│       └── motion-kit.js     # Helper easing, stagger, sceneState, drawStroke, applyBrand, seek API
├── templates/
│   └── default/              # Template dasar untuk `npm run new`
├── projects/
│   └── demo-starter/         # Contoh project 12 detik (project produksi lain otomatis di-ignore Git)
├── .env.example              # Override opsional CHROME_PATH / FFMPEG_PATH
└── package.json
```
