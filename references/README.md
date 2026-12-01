# Motion Graphic References (`references/`)

Folder terpusat untuk semua referensi gaya visual, pacing, transisi, tipografi, dan catatan benchmark motion graphic.

## Struktur Folder
```text
references/
├── README.md        # Katalog & analisis tiap referensi (acuan upgrade engine & gaya visual)
├── videos/          # Video referensi (.mp4 / .mov)
├── images/          # Moodboard, screenshot layout, color swatch (.png / .jpg)
└── notes/           # Catatan produksi, breakdown storyboard, prompt referensi (.txt / .md)
```

---

## Katalog & Bedah Motion DNA (4 Referensi)

### 1. `videos/referensi-01-seika-ded.mp4` — Clean Explainer & Technical Blueprint
- **Asal**: Referensi awal SEIKA ("Kenapa Butuh DED?") — lihat catatan di `notes/chat-from-claude.txt`.
- **Spec**: `1080×1920` (9:16), `30 fps`, `67 detik`.
- **Ciri Khas**:
  - Background putih bersih, flat-vector + isometric SVG, top progress bar, mini brand header kiri atas.
  - Elemen: viewfinder intro, kartu perbandingan `A ≠ B`, draw-in denah + garis dimensi, ring progres setengah, stepper langkah, checklist, dan outro brand.
- **Peran di Studio**: Basis **struktur informasi & edukasi teknis** (jelas dibaca untuk konten arsitektur/kesehatan/edukasi).

---

### 2. `videos/referensi-02-jiwaplus-kinetic-ui.mp4` — Kinetic Typography, Color Flip & Camera Pan
- **Asal**: Upload `Referensi_1.mp4` (Janji Jiwa / Jiwa+ by `@basscreative.id`).
- **Spec**: `1024×576` (16:9), `29.97 fps`, `29.9 detik`.
- **Teknik Motion Kunci**:
  - **Kinetic Typography rapat & punchy**: huruf sans tebal tight-tracking (`-0.04em`), cut cepat per ketukan (`craving coffee` → `but no time` → `to go out?` → `tap` / `order` / `done`).
  - **Full-Screen Color Flip & Wipe**: transisi drastis Putih ↔ Warna Brand (Coral/Primary) memakai **circle expand** dan **organic liquid wave wipe**.
  - **Camera Pan + Depth-of-Field Focus**: kamera geser horizontal dari kartu 1 (`TAKE AWAY`) ke kartu 2 (`DELIVERY`) sambil menge-blur kartu yang tidak aktif (`filter: blur`) + ribbon/garis kurva tebal melintas di background.
  - **UI & Product Showcase**: mockup layar HP naik dengan soft shadow + elemen pendukung mengambang di sampingnya.

---

### 3. `videos/referensi-03-gojek-morph-ui.mp4` — Ambient Aura, UI Focus Zoom & Seamless Morph
- **Asal**: Upload `Referensi_2.mp4` (Gojek by `@raihanvisuals`).
- **Spec**: `1024×576` (16:9), `30 fps`, `14.4 detik`.
- **Teknik Motion Kunci**:
  - **Soft Radial Aura Glow**: cahaya gradien lembut warna brand di belakang subjek agar background putih terasa modern dan berdimensi.
  - **Inline Logo Reveal**: teks kinetik membuka ruang di tengah untuk logo (`Meet [LOGO] gojek`).
  - **Interactive UI Focus + Cursor Click**: daftar item UI tampil, lalu item terpilih membesar tajam + **kursor tangan mengklik**, sementara baris lain di belakangnya menjadi **blur (depth of field)**.
  - **Shape-to-Screen Morph**: tombol pill (`Order Sekarang →`) mengembang menjadi layar penuh warna brand, lalu mengecil kembali menjadi bentuk logo di tengah.

---

### 4. `videos/referensi-04-yuna-editorial-2d.mp4` — High-Craft Editorial 2D, Dark/Light Contrast & Sticker Burst
- **Asal**: Upload `Referensi_3.mp4` (`@yuna2d` / gaya `Clim.studio`).
- **Spec**: `1024×576` (16:9), `30 fps`, `34.7 detik`.
- **Teknik Motion Kunci**:
  - **Dark ↔ Light Contrast Cuts**: kombinasi scene hitam pekat (`#09090b`) dengan neon/brand glow dan scene terang ber-grid tipis arsitektural.
  - **Inline Icon/Sticker Morph di Tengah Headline**: ikon/badge muncul dan berganti bentuk di sela-sela kata (`Motion [✳️] Graphics`).
  - **Concentric Geometric Tunnel / Ring Wipe**: lapisan kotak atau lingkaran gradien membesar cepat menelan layar sebagai transisi antar-scene.
  - **Floating Micro-Elements & Cursor**: kursor klik tombol pill menyala (`YES` / `NO`), counter angka berjalan, plus burst ikon-ikon kecil (sparkle, squiggle, badge) dengan spring bounce elastis.

---

## Ringkasan Upgrade Engine "Motion v2" dari 4 Referensi Ini
Untuk membawa kualitas produksi dari level **v1 (flat explainer)** ke level **v2 (agency-grade kinetic motion)**:
1. **Transition Kit**: `circleExpand`, `liquidWaveWipe`, `concentricRingWipe`, `colorFlipCut`, `buttonMorph` (tidak lagi sekadar fade-in/out).
2. **Camera & Depth-of-Field Rig**: kontrol `camX`, `camY`, `camScale`, `camRotate` + helper `focusDepth()` untuk efek blur otomatis pada elemen non-fokus.
3. **Kinetic Typography & Inline Morph**: animasi kata-per-kata dengan overshoot snappy (`expoOut`/`elastic`), tight tracking, dan slot ikon/logo dinamis di dalam baris teks.
4. **Interactive Cursor & UI Clicks**: komponen kursor SVG yang bergerak mengikuti kurva bezier + efek klik/ripple pada tombol/kartu.
5. **Backdrop Depth**: ambient radial aura glow, subtle architectural grid, dan variasi scene dark-mode ↔ light-mode sesuai Brand DNA.
