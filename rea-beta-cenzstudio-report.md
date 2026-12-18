# Laporan REA Menyeluruh: `beta.cenzstudio.com` (CENZ STUDIO)

> [!NOTE]
> **Ruang Lingkup & Batasan:** Investigasi ini dilakukan secara **pasif dan unauthenticated** menggunakan **REA CLI `7.1.0`** (mode `capture-browser-scenario` & CDP pasif `inspect-web-page`, `analyze-web-bundle`, `export-web-scripts`, `analyze-javascript-application`, `discover-webmcp-tools`) pada **18 Desember 2026 (~09:03–09:09 WIB / 02:03–02:09 UTC)**. Tidak ada percobaan login, bypass autentikasi, eksploitasi, atau interaksi aktif terhadap endpoint backend/Server Action. Semua klaim dipisahkan menjadi **Observed**, **Derived**, **Inferred**, dan **Unknown**.

![Tangkapan layar beranda beta.cenzstudio.com (1440×900, dark mode)](./cenzstudio-home.png)

---

## 1. Ringkasan Eksekutif

**CENZ STUDIO** (`https://beta.cenzstudio.com/`, produksi: `https://cenzstudio.com`) adalah aplikasi web SaaS yang menargetkan kreator Roblox dengan dua produk utama:
1. **Roblox Audio Pipeline**: mengonversi audio dari YouTube, SoundCloud, atau unggahan file lokal (MP3 hingga 200 MB), memproses kecepatan & amplifikasi (ditujukan untuk melewati moderasi audio Roblox), memecah lagu panjang menjadi bagian-bagian 400 detik, mengunggah via **Roblox Open Cloud Assets API**, memantau status moderasi, serta mendorong lagu ke library musik in-game via **Open Cloud DataStore** & **Messaging Service** (memerlukan produk terpisah **CENZ Music System**).
2. **DataStore Backup & Restore**: membuat snapshot standard & ordered DataStore (leaderboard) via **Roblox Open Cloud API** tanpa skrip in-game, baik manual/unduh (`.cenzbak`/`.zip`) maupun terjadwal online (harian/mingguan, 1 GB+).

### Ringkasan Temuan Utama

| Aspek | Temuan | Bukti |
| :--- | :--- | :--- |
| **Stack Frontend** | **Next.js `16.1.6`** (App Router, Turbopack), **React `19.3.0-canary-f93b9fd4-20251217`**, **Tailwind CSS v4**, **shadcn/ui** (`cva` + Radix `Slot`), `next-intl`, `lucide-react`, `clsx`/`tailwind-merge`. Tanpa `framer-motion`. | `ev_2b067beb...`, `ev_0722a9ad...` |
| **Hosting & Edge** | **Self-hosted Next.js** di belakang **Cloudflare** (PoP `SIN`, HTTP/3, `zstd`, Rocket Loader, JS Detection `cf_clearance`). Tidak ada header `x-vercel-id`/`x-vercel-cache`; ETag bergaya weak Node/Express. | `ev_ecef6c04...` |
| **Build & Deploy** | `buildId`: `tWALVVu6MBbs9V-HmrLmu`. ETag `mtime` `0x1a26336ea28` ≈ **`2026-12-11T03:47:53.000Z`** (Derived). | `ev_ecef6c04...` |
| **Autentikasi** | Discord OAuth 2.0 dipicu oleh Next.js **Server Action** `signInWithDiscord` (`0006df2b24edcc869bceefd36b14bc9b0f7f8bf1e8`). Juga mensyaratkan keanggotaan server Discord CENZ (`discord.gg/wmEXsuMtDM`). | `ev_0722a9ad...`, `messages-en.json` |
| **Backend & Layanan Pihak Ketiga** | MongoDB Atlas, RedisLabs/Redis Cloud, Cloudflare R2, Midtrans (QRIS, one-time payment), Discord API, Roblox Open Cloud API. | CSP header + `/en/privacy` |
| **Source Maps & WebMCP** | **0** source map direferensikan (`fetch_source_maps: true`). **0** WebMCP tools dideklarasikan. | `ev_2b067beb...`, `ev_1bb7ca99...` |
| **Kebocoran/Anomali Konfigurasi** | (1) CSP `script-src` **memblokir** Cloudflare Web Analytics (`beacon.min.js`). (2) `script-src` masih memuat `'unsafe-eval'`, `'unsafe-inline'`, dan `https://vercel.live`. (3) Seluruh kamus `next-intl` (**67.4 KB**, 14 namespace termasuk fitur dashboard/backup/library) terserialisasi di HTML landing page publik. (4) `/sitemap.xml` mengembalikan **200 `text/html`** (landing page `/id`). (5) `connect-src` mengekspos daftar infrastruktur (`*.mongodb.net`, `*.redislabs.com`, `*.r2.cloudflarestorage.com`). | `ev_ecef6c04...`, `ev_5023c1ab...` |

---

## 2. Arsitektur & Peta Layanan

```mermaid
flowchart LR
    User["Browser Pengguna"] -->|"HTTPS / H3 / zstd"| CF["Cloudflare Edge (SIN)\nRocket Loader · JSD · cf_clearance"]
    CF -->|"Origin (~21ms 307 / ~220ms SSR)"| Next["Self-Hosted Next.js 16.1.6\nApp Router + Turbopack + next-intl"]
    Next -.->|"Server Action\nsignInWithDiscord"| Discord["Discord OAuth 2.0 &\nGuild Verification"]
    Next -.->|"MongoDB Atlas\n(CSP + Privacy Policy)"| Mongo["MongoDB Atlas\n(User, Jobs, AES-256-GCM Keys)"]
    Next -.->|"Redis Cloud\n(CSP connect-src)"| Redis["RedisLabs\n(Queue / Rate Limit / Cache - Inferred)"]
    Next -.->|"Cloudflare R2\n(CSP + Privacy Policy)"| R2["Cloudflare R2\n(Upload / OGG 2h / Backup)"]
    Next -.->|"Midtrans QRIS\n(CSP + Privacy Policy)"| Midtrans["Midtrans\n(api/app.midtrans.com)"]
    Next -.->|"Open Cloud API\n(User-supplied Keys)"| Roblox["Roblox Open Cloud\nAssets · Asset Permissions\nDataStore · MessagingService"]
    User -.->|"Direct Upload / Preview\n(CSP connect-src)"| R2
```

---

## 3. Infrastruktur, Jaringan, & Header HTTP

### 3.1 Profil Edge & Origin (**Observed**)
Dari capture beranda (`ev_ecef6c04073c874b0f2829eaa345cd71813be36e45a4976c10fd08b28b435b5b`):
- Total transaksi jaringan: **28** (27 ke `https://beta.cenzstudio.com`, 1 ke `https://static.cloudflareinsights.com` yang diblokir CSP).
- Status: **25** `2xx`, **2** `3xx` (`307 / -> /en`, `302 /cdn-cgi/challenge-platform/...`), **1** `failed` (CSP).
- Tipe resource: 16 `script`, 3 `font`, 2 `document`, 2 `stylesheet`, 2 `fetch` (`?_rsc=`), 2 `xhr` (Cloudflare JSD), 1 `image` (`/_next/image?url=%2Flogo.png&w=32&q=75`).
- Cloudflare Edge: `server: cloudflare`, `cf-ray: a6ba97387e4290dd-SIN`, `alt-svc: h3=":443"; ma=86400`, `content-encoding: zstd`.
- Timing origin: `GET /` (307) `cfEdge=7ms, cfOrigin=21ms`; `GET /en` (200 SSR) `cfEdge=4ms, cfOrigin=220ms`.
- Bukti **self-hosted Next.js** (**Inferred** dari header **Observed**):
  - `x-powered-by: Next.js`
  - `etag: W/"28ed-1a26336ea28"` (format weak ETag Node.js `<size-hex>-<mtime-hex>`, `0x1a26336ea28` = `2026-12-11T03:47:53.000Z`)
  - `x-nextjs-cache: STALE` pada `/_next/image`
  - Tidak ada header `x-vercel-id`, `x-vercel-cache`, atau `x-matched-path`.
  - Di `messages-en.json` (`roblox.game_tutorial_step_6`): *"our servers have no fixed IP address"*.

### 3.2 Header Keamanan & CSP (**Observed**)
Header pada respons `GET /en` (`200`):
- `cache-control`: `private, no-cache, no-store, max-age=0, must-revalidate`
- `strict-transport-security`: `max-age=31536000; includeSubDomains` (tanpa `preload`)
- `x-content-type-options`: `nosniff`
- `x-frame-options`: `DENY`
- `referrer-policy`: `strict-origin-when-cross-origin`
- `permissions-policy`: `camera=(), microphone=(), geolocation=()`
- `vary`: `rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding`
- `content-security-policy`:
  ```text
  default-src 'self';
  script-src 'self' 'unsafe-eval' 'unsafe-inline' https://vercel.live;
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: https://cdn.discordapp.com https://tr.rbxcdn.com https://www.roblox.com https://create.roblox.com https://i.ytimg.com https://img.youtube.com https://i1.sndcdn.com https://a-v2.sndcdn.com https://api.midtrans.com https://api.sandbox.midtrans.com;
  font-src 'self' data:;
  connect-src 'self' https://*.mongodb.net https://*.redislabs.com https://api.midtrans.com https://app.midtrans.com https://discord.com https://discord.gg https://*.r2.cloudflarestorage.com;
  frame-src 'self' https://app.midtrans.com https://discord.com;
  media-src 'self' blob:;
  worker-src 'self' blob:
  ```

### 3.3 Storage & Cookies (**Observed**)
- `localStorage`: kosong (0 byte).
- `sessionStorage`: kosong.
- `cookies`: hanya 1 cookie — `cf_clearance` (`.cenzstudio.com`, `HttpOnly`, `Secure`, `SameSite=None`).

---

## 4. Analisis Bundle JavaScript, Komponen, & Design System

### 4.1 Inventaris Skrip (`ev_0722a9ad...`, `ev_8d358b0e...`)
REA mengekspor **15** file skrip (total **602,473 byte** teks, **179,720** AST nodes, **0** parse failure) dari `/en`:

| Chunk / URL | Ukuran | Klasifikasi |
| :--- | ---: | :--- |
| `/_next/static/chunks/8baa84cd62919ac9.js` | 224,413 B | Vendor: React DOM `19.3.0-canary-f93b9fd4-20251217` + Next.js `16.1.6` |
| `/_next/static/chunks/813fa343b1ef2048.js` | 111,078 B | Vendor: Next.js App Router runtime & bot regex (`Discordbot`, dll.) |
| `/cdn-cgi/challenge-platform/scripts/jsd/main.js` | 42,597 B | Cloudflare JS Detection (anti-bot) |
| `/_next/static/chunks/51ddee8f1e24f7fa.js` | 41,031 B | Vendor: `next-intl` / `use-intl` |
| `/_next/static/chunks/b76962e407284b81.js` | 36,672 B | **First-party** landing page components + `lucide-react` + `cva` + Radix `Slot` |
| `/_next/static/chunks/12daa96885968840.js` | 33,299 B | Vendor: Next.js runtime |
| `/_next/static/chunks/694836347d1e5ef3.js` | 30,681 B | Vendor: Next.js runtime (`ViewportBoundary`, `MetadataBoundary`) |
| `/_next/static/chunks/11674607f875d5bd.js` | 29,697 B | Vendor: React `19.3.0-canary-f93b9fd4-20251217` + scheduler |
| `/_next/static/chunks/1e9f768250e0891c.js` | 26,559 B | Vendor: `clsx` + `tailwind-merge` (`cn`) |
| `/cdn-cgi/scripts/.../rocket-loader.min.js` | 12,332 B | Cloudflare Rocket Loader |
| `/_next/static/chunks/turbopack-995a69fadeee4cf8.js` | 10,268 B | Turbopack runtime |
| `/_next/static/chunks/05071ebaf3b40953.js` | 1,570 B | Next.js global error boundary (`__next_error__`) |
| `/en` (inline) | 1,097 B | Bootstrap inline |
| `/_next/static/chunks/7ee478da8ce9b1f5.js` | 897 B | **First-party** `IntlProvider` wrapper + `AnimationPauser` |
| `/_next/static/chunks/ff1a16fafef87110.js` | 282 B | Next.js `warnOnce` stub |

*(Selain itu, halaman `/en/privacy` & `/en/terms` memuat 2 chunk split baru: `452603845c794920.js` [28.6 KB] dan `26121b61f5baee3b.js` [3.2 KB], yang berisi subset modul `Button`/`Header`/`LocaleSwitcher`/`signInWithDiscord`.)*

### 4.2 Komponen First-Party yang Didekompilasi/Dibaca (**Observed**)
1. **`signInWithDiscord` (modul `14188`)**: Server Action reference ID `0006df2b24edcc869bceefd36b14bc9b0f7f8bf1e8`, dipanggil lewat `<form action={signInWithDiscord}>`.
2. **`Header` (modul `45872`)**: Floating glass pill navbar (`sticky top-0 z-50`), menerima prop boolean `backup` (mengontrol tampilnya link `#backup`).
3. **`LocaleSwitcher` (modul `33107`)**: Toggle `ID` / `EN` yang mengganti `pathname.split("/")[1]` lalu memanggil `router.push(...)`.
4. **`SignInError` (modul `19163`)**: Membaca query `?error` via `useSearchParams()` di dalam `<Suspense>`, menampilkan alert error dengan tombol retry ke `signInWithDiscord`.
5. **`usePointerVars` (`43229`), `Spotlight` (`18906`), `TiltCard` (`37219`)**:
   - Hanya merespons `pointerType === "mouse"`.
   - Meng-cache `getBoundingClientRect()` dan meng-invalidate pada passive `resize`/`scroll`, lalu mem-batch update CSS custom properties lewat `requestAnimationFrame`.
   - `Spotlight`: radial gradient `600px` pada `--sx`/`--sy`.
   - `TiltCard`: rotasi 3D ±7° (`perspective(900px)`).
6. **`AnimationPauser` (`85423`)**: `IntersectionObserver` (`rootMargin: "200px"`) yang menambahkan `.anim-paused` (`animation-play-state: paused !important`) pada `.text-platinum, .beam, .type-anim, .marquee, [data-anim]` saat keluar viewport.
7. **CSS Scroll-Driven Animation**: `.reveal` menggunakan `animation-timeline: view()` dengan stagger `var(--reveal-order, 0) * 8%`.

### 4.3 Design System & Token CSS (**Observed**)
- **Font** (self-hosted via `next/font/google`, `10.4 KB` CSS): **Inter** (body), **Space Grotesk** (heading), **JetBrains Mono** (mono/console).
- **Palette utama** (`101.7 KB` Tailwind CSS v4):
  - `--color-background: #080808`, `--color-card: #0e0e0e`, `--color-border: #1f1f1f`, `--color-foreground: #fbfbfb`, `--color-primary: #fafafa`
  - Aksen status (sRGB + `lab()`): orange `#fe6e00`, amber `#f99c00`, green `#00c758` / `#00a544`, emerald `#00bb7f`.
- **Keyframes kustom**: `sheen`, `fade-up`, `drift-a`, `drift-b`, `eq`, `marquee`, `beam-spin`, `flow`, `typing`, `blink`, `row-open`.

---

## 5. Peta Rute & Perilaku Unauthenticated (`ev_5023c1ab...`)

| Rute Diuji | Status / Redirect | Hasil Akhir | Catatan |
| :--- | :--- | :--- | :--- |
| `/` | `307` → `/en` | `https://beta.cenzstudio.com/en` | Redirect locale otomatis |
| `/en` | `200` (`text/html`) | Landing page EN | 376 KB HTML |
| `/id` | `200` (`text/html`) | Landing page ID | Bahasa Indonesia |
| `/en/privacy` | `200` (`text/html`) | Privacy Policy | Last updated: March 1, 2026 |
| `/en/terms` | `200` (`text/html`) | Terms of Service | Last updated: March 1, 2026 |
| `/robots.txt` | `200` (`text/plain`) | Cloudflare Managed `robots.txt` | Memblokir AI training crawler (`Content-Signal: search=yes,ai-train=no,use=reference`), menyebut `Sitemap: https://cenzstudio.com/sitemap.xml` |
| `/sitemap.xml` | `200` (`text/html`) | **Landing page `/id`** | **Anomali**: bukan XML, kemungkinan tertangkap middleware/rewrite `next-intl` dan fallback ke locale default `id` (**Inferred**) |
| `/en/dashboard` | `307` → `/en` | Landing page EN | Terproteksi autentikasi (redirect server-side) |
| `/en/admin` | Redirect → `/en` | Landing page EN | Terproteksi autentikasi (redirect server-side) |
| `/en/convert` | `404` (Next.js) | `This page could not be found.` | Kemungkinan berada di `/en/dashboard/convert` (**Inferred**) |
| `/en/backup` | `404` (Next.js) | `This page could not be found.` | Kemungkinan berada di `/en/dashboard/backup` (**Inferred**) |
| `/en/login` | `404` (Next.js) | `This page could not be found.` | Login langsung via Server Action di beranda |

---

## 6. Kontrak Produk & Fitur Internal (dari Payload `next-intl`)

> [!IMPORTANT]
> **Sumber & Batasan:** Halaman `/en` menyerialisasi **seluruh** objek `messages` (`NextIntlClientProvider`, **67,441 byte**, **14 namespace**, **1,113 baris JSON**). Fakta di bawah adalah **Observed** sebagai *client-serialized UI copy/contract*; perilaku server aktual dan penegakan validasi di backend tetap **Unknown**.

### 6.1 Namespace yang Terekspos
`nav` (16 key), `home` (111), `pricing` (72), `dashboard` (32), `convert` (83), `history` (136), `roblox` (92), `payment` (5), `status` (12), `join_discord` (9), `common` (13), `library` (102), `album` (27), `backup` (**365 key / 21.9 KB**).

### 6.2 Paket Harga & Kuota (`pricing` + `home`)
Pembayaran **one-time, tanpa auto-renew**, via **Midtrans QRIS** (QR berlaku 15 menit):

| Paket | Harga | Konversi | File / Durasi | Bulk | Backup DataStore | Album Accepted |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Free** | Rp 0 | 2 / 24 jam | ≤15 MB / ≤10 menit | Tidak | Download `.cenzbak`, ≤2.000 rec/store, 1×/7 hari, hapus 24 jam | Tidak |
| **7 Days** | Rp 85.000 | Unlimited | ≤200 MB / any length | Tidak | Download, ≤10.000 rec/store, 1×/hari | Tidak |
| **30 Days** | Rp 180.000 | Unlimited | ≤200 MB / any length | 5 lagu | Online **1 GB**, ≤50.000 rec/store, jadwal harian (keep 7d) / mingguan (keep 30d) | Tidak |
| **3 Months** | Rp 450.000 | Unlimited | ≤200 MB / any length | 5 lagu | Online **1 GB**, sama seperti 30 Days | **Ya** |

*(Juga terdapat add-on kapasitas storage backup terpisah, masa aktif `{days}` hari, tanpa auto-renew.)*

### 6.3 Pipeline Audio & State Machine (`convert` + `history` + `status`)
- **Input**: Link YouTube/SoundCloud (single track, playlist ditolak) atau upload file MP3 langsung ke storage (`upload_unreachable`: *"never left your browser"* → **Inferred** presigned URL ke Cloudflare R2).
- **Preset kecepatan**: `Slow`, `Default`, `Fast`, `Faster`, `Ultra`, `Custom`.
- **Formula kecepatan & amplifikasi**:
  - `convert.speed_change_message`: playback speed in-game default **0.43** (`1 / 0.43 ≈ 2.325×`, sesuai demo hero `CONVERT 2.3x` — **Derived**).
  - `convert.amplify_hint`: *"Volume is set automatically from the speed — 1 dB quieter for every 0.1x faster."*
- **Auto-split**: **400 detik/part**, ekspor sebagai Lua table, maksimal **20 part** per lagu saat push ke map.
- **Output & retensi**: format **OGG** (`download_ogg`), dihapus otomatis setelah **2 jam** jika tanpa akun Roblox.
- **Job states**: `QUEUED` → `minting` (*Resolving stream*) → `DOWNLOADING` → `PROCESSING` → `UPLOADING` → `UPLOADED` / `UPLOAD_FAILED` → `COMPLETED` / `FAILED` / `CANCELLED`.
- **Moderation states**: `PENDING`, `ACCEPTED`, `REJECTED`.

### 6.4 Integrasi Roblox Open Cloud & Music System (`roblox` + `library` + `common`)
- **Dua jenis API key**:
  1. *Upload account key* (Personal atau Group): `Assets: Read & Write` + `asset-permissions: write` (wajib agar map bisa memutar audio private).
  2. *Map key* (nama disarankan: `CENZ_MUSIC_PUSH`): `Data Store` (`Read Entry`, `Create Entry`, `Update Entry`), `Messaging Service` (`Publish` — opsional untuk live server sync).
- **Nama DataStore**: `CenzMusic_v1_Global`.
- **Modul built-in in-game**: `CenzDJLibrary` (prioritas lebih tinggi jika sound ID pertama sama).
- **Penandatanganan kriptografis library**: `common.needs_migration` dan `backup.restore_not_signed` menyebut CENZ menandatangani isi library DataStore; jika dimodifikasi pihak lain atau direstore tanpa signature, migrasi/re-sign perlu tiket Discord.
- **Concurrency & retry**: `library.error_cas_conflict` (optimistic concurrency / CAS), `error_universe_busy`, `error_in_progress`.

### 6.5 DataStore Backup & Restore (`backup`)
- **Format**: `.cenzbak` (dikunci/signed khusus akun CENZ untuk paket gratis; tidak dapat dibuka 7-Zip/WinRAR) atau `.zip`, batas upload **100 MB**, disimpan **24 jam**.
- **Scope tambahan**: `control: create` & `objects: create, update` untuk restore; dukungan **Ordered DataStores** (termasuk preset CENZ asset, scope harian `today`/`yesterday`, batas nama/scope 50 karakter).
- **Batasan & reason codes**: `TOO_MANY_STORES` (maks 20 DataStore per snapshot), `DEADLINE`, `COUNT_MISMATCH`, `KEY_ERRORS`, `SHRANK`, `SNAPSHOT_TOO_LARGE`, `KEY_REFUSED`, `KEY_PROBLEM`, `DISCONNECTED`.
- **Mode restore**: `skip` (*"Leave it as it is"*, aman untuk game live) atau `overwrite` (ganti key yang ada). Status restore: `ready`, `running`, `done`, `cancelled`, `expired`, `locked`, `failed`.
- **Migrasi arsitektur**: `explain_no_key` menyebut *"This game was connected with the old in-game module"* — menunjukkan transisi dari modul in-game lama ke arsitektur Open Cloud API murni.

---

## 7. Audit Keamanan, Privasi, & Konfigurasi

| Prioritas | Temuan | Detail & Dampak |
| :---: | :--- | :--- |
| **Tinggi** | **CSP `script-src` memblokir Cloudflare Web Analytics** | `script-src` tidak mencantumkan `https://static.cloudflareinsights.com`, sehingga `beacon.min.js` diblokir oleh browser (`console error` pada setiap load). |
| **Sedang** | **CSP `script-src` longgar** | Memuat `'unsafe-eval'` dan `'unsafe-inline'`, yang melemahkan proteksi XSS berbasis CSP (ideal: nonce/hash). |
| **Sedang** | **CSP `connect-src` mengekspos daftar infra** | Mencantumkan `https://*.mongodb.net`, `https://*.redislabs.com`, `https://*.r2.cloudflarestorage.com`, serta `https://api.sandbox.midtrans.com` di `img-src`. MongoDB/Redis umumnya diakses server-side sehingga tidak perlu ada di CSP browser. |
| **Sedang** | **Serialisasi penuh `messages-en.json` (67 KB) ke publik** | Memperbesar payload HTML dan mengekspos detail internal fitur authenticated (nama DataStore `CenzMusic_v1_Global`, modul `CenzDJLibrary`, format `.cenzbak`, nama preset, reason code backup, dll.). Sebaiknya gunakan `pick()` per route di `next-intl`. |
| **Rendah** | **Residual `https://vercel.live` di CSP** | Tetap ada meskipun hosting aktual teridentifikasi sebagai self-hosted Next.js di belakang Cloudflare. |
| **Rendah** | **`x-powered-by: Next.js` & weak ETag timestamp** | Mengekspos framework dan perkiraan waktu build/deploy (`2026-12-11T03:47:53Z`). |
| **Rendah** | **Anomali SEO `/sitemap.xml` & `beta.` indexing** | `/sitemap.xml` merender HTML `/id` (`200 text/html`), bukan XML. Subdomain `beta.cenzstudio.com` memasang `robots: index, follow` (meski canonical/HTML hreflang ke `cenzstudio.com`, HTTP header `Link` masih mengarah ke `beta.cenzstudio.com`). |
| **Info** | **Ketidaksesuaian dokumen legal (1 Mar 2026)** | `/en/terms` masih menyebut langganan *"billed weekly or monthly"* dan *"cancel anytime"*, berbeda dengan UI (`one-time payment, no auto-renew`, paket 3 Months, dan fitur DataStore Backup). |

---

## 8. Performa & Payload

- **HTML `/en`**: **376,094 byte** (uncompressed; dikompresi `zstd` saat transfer):
  - **249,527 byte (66.3%)** adalah 55 blok inline `self.__next_f.push(...)` (termasuk 67.4 KB kamus `next-intl`).
  - **42,285 byte (11.2%)** adalah **105** inline `<svg>`.
  - **1,828** DOM nodes, **901** accessibility nodes.
- **Praktik baik yang ditemukan**: `AnimationPauser` (pause animasi offscreen), `usePointerVars` (mouse-only + rAF + rect cache), CSS scroll-driven animation (`animation-timeline: view()`), tanpa library animasi berat, font self-hosted `woff2` dengan `preload`, `zstd` + HTTP/3.

---

## 9. Catatan Lingkungan REA Lokal (`rea doctor`)

Investigasi berjalan penuh via CLI (`rea@7.1.0`), namun `rea doctor --client antigravity --json` melaporkan beberapa kondisi lokal (tidak diubah karena memerlukan persetujuan):
- Registrasi MCP Antigravity (`~/.gemini/config/mcp_config.json`): `config_drift` (missing).
- Salinan skill Antigravity (`~/.gemini/config/skills/reverse-engineer-anything`): `missing`.
- Ghidra `12.1.4` terdeteksi (REA `7.1.0` mengharapkan `12.x >= 12.2`); tidak dibutuhkan untuk target web/JS ini.

---

## 10. Ledger Evidence & Klasifikasi Epistemik

| Evidence ID | Operasi | Scope / Catatan |
| :--- | :--- | :--- |
| `ev_ecef6c04073c874b0f2829eaa345cd71813be36e45a4976c10fd08b28b435b5b` | `capture_browser_scenario` | `/`, `/en` (150 events, 28 transaksi, DOM, a11y, screenshot, storage, headers) |
| `ev_8719b1538188a0dc18921eb4d12972045bbf207d5bd70f81f93e39320bfe5452` | `list_browser_targets` | Loopback CDP Edge `159.0.4402.55` |
| `ev_3e1ac24053447528b6f3c26f4d27374590c648513b37f6e478194be05db6f69e` | `inspect_web_page` | Passive CDP `/en` (15 scripts, 1,828 DOM, 901 a11y) |
| `ev_2b067bebe2967f3dfb8778f62ce3f61957368e24b21ed116997e49f61c57ac5e` | `analyze_web_bundle` | 14 scripts analyzed, `fetch_source_maps: true` (0 maps) |
| `ev_1bb7ca993179e090ec46dd6bf20d2e38283aa3b4d4829bc7d459b567e35f06c0` | `discover_webmcp_tools` | 0 WebMCP tools |
| `ev_0722a9ad5fa64a858ce64f13f5e9511692b17b42dcf9116ebf1dcfcaa6446c81` | `export_web_scripts` | 15 verified scripts exported (`manifest.json`) |
| `ev_8d358b0eac94b1d78ecc3f69571337f25efc410ec95e22c35429c9d91a13cd07` | `analyze_javascript_application` | 15 files, 602,473 B, 179,720 AST nodes, 0 parse failures |
| `ev_5023c1abd08157059fdf08b14540f799921973e229230b19511e9a5ca1ed72d3` | `capture_browser_scenario` | Multi-route probe (`/robots.txt`, `/sitemap.xml`, `/en/privacy`, `/en/terms`, `/id`, `/en/dashboard`, `/en/convert`, `/en/backup`, `/en/admin`, `/en/login`) |

### Unknown / Gap Tersisa
- **Kode & rute terautentikasi**: seluruh halaman di balik Discord OAuth (`/en/dashboard/*`, panel konversi, backup, library, admin) serta endpoint `/api/*` server-side tidak dapat diamati tanpa sesi login.
- **Implementasi server-side**: kriptografi AES-256-GCM aktual, skema MongoDB/Redis, mekanisme pemrosesan audio/bypass moderasi, dan signature `.cenzbak`/`CenzMusic_v1_Global`.
- **Analisis statis mendalam**: batas default `semantic_precision.alias_selections=512` dan `max_semantic_nodes_per_file=20000` tercapai pada beberapa chunk vendor besar (React/Next.js).


---

## 11. Hasil Investigasi Terautentikasi (CDP Port 9222)

> [!NOTE]
> **Ruang Lingkup & Privasi:** Bagian ini diambil menggunakan sesi Microsoft Edge milik pengguna pada `http://127.0.0.1:9222` (target `0BBF1993866B1055A0AF46D6B32F26D4`) pada **18 Desember 2026 (~09:17–09:20 WIB / 02:17–02:20 UTC)**. Navigasi ke 5 sub-rute menggunakan `capture-browser-scenario` mode `connect` dengan `request_body: false`, `response_body: false`, `header_values: false`, diikuti `inspect-web-page` pasif (`--include-script-sources --include-storage-keys`). **Tidak ada data pribadi, cookie, header autentikasi, atau isi respons API akun pengguna yang direkam atau ditampilkan.** Tab dikembalikan ke `/en/dashboard` setelah selesai.

### 11.1 Tambahan Stack & Library (**Observed**)
- **Autentikasi**: **Auth.js v5 (`next-auth@5`)** — terkonfirmasi dari `https://errors.authjs.dev`, `signOut({ callbackUrl: "/" })`, dan Server Action `signOutAction` (`009d4d4eb2a763859b643d8c41b23465459dbb18fa`). Tidak ada token sesi di `localStorage`, `sessionStorage`, atau `IndexedDB` (`usage_bytes: 0`), mengonfirmasi sesi berbasis cookie `HttpOnly`.
- **Anti-Multi-Account / Fingerprinting**: **`@fingerprintjs/fingerprintjs` `5.2.0`** (OSS, chunk `0c487d9d1f45139e.js`, 34.3 KB) yang di-lazy-load oleh komponen `FingerprintCollector`.
- **UI Primitives**: **shadcn/ui** di atas **Radix UI** (`Avatar`, `Dialog`, `AlertDialog`, `DropdownMenu`, `Select`, `Slider`, `Tooltip`, `Slot`, `RemoveScroll`, `FocusScope`) + **`@floating-ui/react-dom`**.
- **Real-Time Transport**: **Server-Sent Events (SSE)** via `EventSource` (bukan WebSocket).
- **Direct Upload**: **`XMLHttpRequest`** `PUT` ke presigned URL dengan EMA speed smoothing.
- **Metadata Discord**: Guild ID `1453162220660723947`, Support/Ticket channel `1453175246906458236`, Invite `https://discord.gg/wmEXsuMtDM`.
- **Source Maps**: **0** source map direferensikan di seluruh 21 chunk terautentikasi baru.

### 11.2 Chunk JavaScript Baru per Rute (21 Chunk)
*(Dideduplikasi terhadap 15 skrip landing page; semua diparse 0 error.)*
- **`/en/dashboard`** (11 baru, total 23 skrip, 258,828 AST nodes): `62ffed9eaa506ff8.js` (Header/Sidebar/MobileNav/`FingerprintCollector`/`signOutAction`), `d3f11319af7c97fd.js` (`ConvertWorkspace`, `PaymentReturnNotice`, Radix Slider), `6486d1dda2e28576.js` (`JobHistoryTable`, SSE), `3e5ddc3f739ec513.js` (Dialog/Payment/Album stats), `0c487d9d1f45139e.js` (FingerprintJS `5.2.0`), `a6487cd389470b87.js`, `c233139b2bded0de.js`, `09a3c073771a5754.js`, `1068a9e08b2e71e5.js`, `c99d971522370276.js`, `74638d781bc60797.js` (`LocaleSwitcher`).
- **`/en/dashboard/library`** (4 baru): `fd4667a2a78f2d1b.js` (`LibraryManager`), `1bb654cc86f63820.js` (`MusicSystemNotice`, `AlertDialog`), `c892275c6f59d72f.js`, `f986e53062a09d4e.js`.
- **`/en/dashboard/album`** (1 baru): `44a7edeb27ecd66e.js`.
- **`/en/dashboard/backup`** (2 baru): `5faa5c8a7f5ab229.js` (`BackupDashboard`, upload `.zip,.cenzbak`), `33beacc7692fb22f.js` (restore controls/dialogs).
- **`/en/dashboard/account`** (2 baru): `28fe96475a356d66.js` (Roblox account/game linking), `cb9ec7fc288b800f.js` (plan/payment modal).
- **`/en/dashboard/history`** (1 baru): `bc451191045994fd.js` (shared UI helpers).

### 11.3 Peta Lengkap API Endpoint (34 Endpoint Kanonis — **Observed**)

| Domain | Method | Endpoint |
| :--- | :--- | :--- |
| **Auth** | — | `/api/auth` (Auth.js v5 base) |
| **User** | `GET` | `/api/user/check-new-user` |
| **User** | `POST` | `/api/user/fingerprint` (`{ fingerprint: visitorId }`) |
| **Dashboard** | `GET` | `/api/dashboard/stats` |
| **Audio** | `GET` | `/api/audio/usage` |
| **Audio** | `GET` | `/api/audio/preview?url={encodedUrl}` |
| **Audio** | `GET` | `/api/audio/check-speed-change?{params}` |
| **Audio** | `GET` | `/api/audio/history?page={p}&limit={l}{filters}` |
| **Audio** | `SSE` | `/api/audio/events` (`EventSource`: events `progress`, `refresh`) |
| **Audio** | `POST` | `/api/audio/upload-url` (`{ fileName, fileSize, contentType }` → `{ uploadUrl, uploadKey }`) |
| **Audio** | `POST` | `/api/audio/convert` |
| **Audio** | `POST` | `/api/audio/upload` |
| **Audio** | `POST` | `/api/audio/{jobId}/push-to-game` (`{ gameId, name, collection, imageId, acknowledgePending }`) |
| **Audio** | `DELETE` | `/api/audio/{jobId}` |
| **Album** | `GET` | `/api/album/stats` |
| **Album** | `GET` | `/api/album?{query}` |
| **Album** | `GET` | `/api/album/{id}` |
| **Payment** | `POST` | `/api/payment/create` |
| **Roblox** | `GET` / `PATCH` | `/api/roblox/account` |
| **Roblox** | `POST` | `/api/roblox/link` |
| **Roblox** | `POST` | `/api/roblox/unlink` |
| **Roblox** | `GET` / `POST` | `/api/roblox/games` |
| **Roblox** | `POST` | `/api/roblox/games/unlink` |
| **Roblox** | `POST` | `/api/roblox/games/validate` |
| **Roblox** | `GET` / `POST` | `/api/roblox/games/{gameId}/library` |
| **Roblox** | `POST` | `/api/roblox/access-check` |
| **Roblox** | `GET` | `/api/roblox/thumbnails?assetIds={csv}` |
| **Backup** | `GET` / `POST` | `/api/backup/connections` |
| **Backup** | `POST` | `/api/backup/uploads` |
| **Backup** | `POST` | `/api/backup/restores` |
| **Backup** | `DELETE` | `/api/backup/restores/{id}` |
| **Backup** | `DELETE` | `/api/backup/runs/{id}` |
| **Backup** | `POST` | `/api/backup/storage/checkout` |
| **Backup** | `GET` | `/api/backup/storage/status?orderId={id}` |

### 11.4 Mekanisme Inti Client-Side (**Observed**)

1. **Formula Amplifikasi & Preset Kecepatan (`d3f11319af7c97fd.js`)**:
   ```js
   amplifyDb = Math.max(-20, Math.min(20, 15 - Math.round(10 * speed)))
   ```
   | Preset | `speed` | `maxDuration` | `amplifyDb` (Derived) |
   | :--- | :---: | :---: | :---: |
   | `slow` | `2.1` | `400` s | `-6 dB` |
   | `default` | `2.3` | `400` s | `-8 dB` |
   | `fast` | `2.5` | `400` s | `-10 dB` |
   | `faster` | `2.7` | `400` s | `-12 dB` |
   | `ultra` | `2.9` | `400` s | `-14 dB` |

2. **Alur Direct Upload R2 (`d3f11319af7c97fd.js`)**:
   - Meminta presigned URL ke `POST /api/audio/upload-url` → menerima `{ uploadUrl, uploadKey }`.
   - Mengunggah file langsung via `XMLHttpRequest` `PUT` dengan `Content-Type: file.type || "audio/mpeg"`, memantau progress (`0.3 * instant + 0.7 * prev` EMA speed + ETA).

3. **Protokol SSE (`6486d1dda2e28576.js`)**:
   - Membuka `new EventSource("/api/audio/events")`.
   - Event `progress`: payload JSON `{ jobId, status, progress }` untuk memperbarui baris job secara langsung.
   - Event `refresh`: memicu reload `GET /api/audio/history?...`.

4. **Anti-Multi-Account (`FingerprintCollector`, `62ffed9eaa506ff8.js`)**:
   - Pada mount, memanggil `FingerprintJS.load().then(fp => fp.get())` lalu mengirim `POST /api/user/fingerprint` dengan `{ fingerprint: e.visitorId }`.
   - Jika respons mengembalikan `{ duplicate: true }`, menampilkan `alert(...)` (EN/ID) lalu memanggil `signOut({ callbackUrl: "/" })`.

### 11.5 Tambahan Temuan Keamanan & Privasi (Authenticated)

| Prioritas | Temuan | Detail |
| :---: | :--- | :--- |
| **Sedang** | **Device fingerprinting tidak diungkap di Privacy Policy** | `/en/privacy` (update 1 Mar 2026) tidak mencantumkan penggunaan `@fingerprintjs/fingerprintjs` atau pengumpulan/penyimpanan `visitorId` untuk deteksi akun ganda. |
| **Rendah** | **Telemetry FingerprintJS diblokir CSP** | `FingerprintJS.load()` (default `monitoring: true`) memuat endpoint `https://m1.openfpcdn.io/fingerprintjs/v5.2.0/npm-monitoring`, yang tidak diizinkan oleh CSP `connect-src`. |
| **Info** | **Server-side enforcement** | Pengecekan duplikat perangkat memicu `signOut()` di client-side setelah `POST /api/user/fingerprint`; apakah server juga langsung mencabut/menonaktifkan sesi di sisi backend tetap **Unknown** (tidak diuji). |

### 11.6 Ledger Evidence Tambahan (Authenticated)

| Evidence ID | Operasi | Target |
| :--- | :--- | :--- |
| `ev_e5c551ba6847173f979ac433c2927f5ae1d5817e328db080b8f467f16ffee560` | `list_browser_targets` | `https://beta.cenzstudio.com` |
| `ev_64ad59153086aac8d3fee599c8f1ee21d57287d43a1efc5703597c4e18465e66` | `inspect_web_page` | `/en/dashboard` (23 skrip) |
| `ev_cb60f191ab0ee7a299c882cac449ef67c2414f042bd2f147ed89adf1f57d7a6e` | `analyze_web_bundle` | `/en/dashboard` (23 skrip, 11 static literal endpoints) |
| `ev_480e88a254a42c985a7cab3bb7126951e66864a6ef862d387ad9bd4415da661d` | `inspect_web_page` | `/en/dashboard/library` (22 skrip) |
| `ev_32adc831b4626baef9e0b2f938c87b2c2f70beca2948625b25f811685eb7591a` | `inspect_web_page` | `/en/dashboard/album` (19 skrip) |
| `ev_60c2b96a041498180ba2f072e721deef28c5b57aba5923284f1673eb8ec528fe` | `inspect_web_page` | `/en/dashboard/backup` (20 skrip) |
| `ev_10946392ab77288aa9e8a7ecf403460eb4aee6dd31dfaf711456be951afda516` | `inspect_web_page` | `/en/dashboard/account` (20 skrip) |
| `ev_be2259a4c20784ff49283e61b7f680f6e353cfe85f3705f10ff219ac076a9997` | `inspect_web_page` | `/en/dashboard/history` (22 skrip) |
