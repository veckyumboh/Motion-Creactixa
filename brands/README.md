# Client Brand Context & Brand DNA (`brands/`)

Folder ini menyimpan identitas, palet warna, aset logo, Brand DNA, dan konteks bisnis tiap klien secara terpusat.
Semua project di `projects/` cukup merujuk ke nama brand lewat `"brandRef": "<slug>"` di `project.json` — otomatis warna, tipografi, dan logo dari Brand DNA langsung aktif di engine.

## Daftar Brand Aktif (6 Klien)

| Slug (`--brand`) | Nama Brand | Industri | Status Palet |
| :--- | :--- | :--- | :--- |
| `seika` | **SEIKA** | Arsitektur, Interior & Konstruksi | Referensi (`#1a56ff` / `#f97316`) — tunggu aset hex resmi |
| `lpk-kanpeki` | **LPK Kanpeki Yume Lampung** | Pelatihan Kerja ke Jepang | **Resmi** (`#0757F9`, `#002454`, `#EAF2FF`, `#F4B942`) |
| `global-komputer` | **Global Komputer** | Toko Laptop, PC, Printer & Servis | Sementara (`#1D4ED8` / `#F97316`) — tunggu aset hex resmi |
| `apotek-sumber-agung` | **Apotek Sumber Agung** | Apotek Komunitas | Sementara (`#0F9D58` / `#0284C7`) — tunggu aset hex resmi |
| `wateral` | **WATERAL** | Air Mineral Lokal Lampung | **Resmi** (`#103B5C`, Red, Cyan/Toska, Fresh Mist) |
| `ainet-imas` | **AINET & IMAS** | Provider Internet & WiFi Rumah | Referensi DNA (Biru `#1D4ED8` & Merah `#DC2626`) — tunggu aset hex resmi |

## Struktur per Brand
```text
brands/<nama-brand>/
├── brand.json     # Brand DNA terstruktur (dibaca otomatis oleh engine & MotionKit)
├── dna.md         # Dokumen Brand DNA lengkap klien
├── context.md     # Dokumen Brand Context Lock klien
└── assets/        # Logo asli (logo.svg / logo.png), ikon, atau custom font brand
```

## Cara Tambah Brand Baru
```bash
npm run new-brand -- nama-brand --name "NAMA BRAND"
```

## Cara Pakai Brand di Video Baru
```bash
npm run new -- nama-video --brand lpk-kanpeki
```
Project baru otomatis terhubung ke `brands/<slug>/brand.json`.
