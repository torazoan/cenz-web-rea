# Blueprint Build Ulang Lengkap: `beta.cenzstudio.com`

> [!NOTE]
> **Target & Metodologi:** Dokumen ini adalah **spesifikasi rekonstruksi *clean-room* lengkap** berdasarkan hasil REA terhadap **`https://beta.cenzstudio.com/`** (`buildId: tWALVVu6MBbs9V-HmrLmu`, static ETag `mtime` `2026-12-11T03:47:53Z`) — **bukan** produksi `cenzstudio.com`.
> - Kontrak client-side (rute, chunk, payload API, error code, preset, regex, CSS tokens, alur UI) berstatus **Observed** dari artefak REA (lihat [rea-beta-cenzstudio-report.md](./rea-beta-cenzstudio-report.md)).
> - Implementasi server-side (skema Mongoose, worker, enkripsi, kueri DB, webhook) tidak pernah diakses dan disajikan sebagai **Inferred / Clean-Room Design** yang 100% kompatibel dengan kontrak client.
> - **Sinyal khusus `beta.`:** fitur **DataStore Backup** aktif (`Header` prop `backup: true`, `/en/dashboard/backup`, `BS-*` storage add-on), canonical/HTML `hreflang` masih menunjuk ke `https://cenzstudio.com`, dan `robots.txt` memuat aturan Cloudflare Managed Content.

---

## 1. Tech Stack & `package.json`

### 1.1 Runtime & Framework (**Observed**)
- **Framework**: Next.js **`16.1.6`** (App Router, **Turbopack**, `next start` / standalone self-hosted)
- **UI Runtime**: React **`19.3.0-canary-f93b9fd4-20251217`** (or stable React 19.x matching Next 16)
- **Styling**: **Tailwind CSS v4** (`@layer properties`, `lab()` colors), `clsx`, `tailwind-merge`, `class-variance-authority` (`cva`)
- **UI Components**: **shadcn/ui** di atas **Radix UI** (`Avatar`, `Dialog`, `AlertDialog`, `DropdownMenu`, `Select`, `Slider`, `Tooltip`, `Slot`) + `@floating-ui/react-dom` + `lucide-react`
- **i18n**: **`next-intl`** (locale `id` [default fallback] & `en`, 14 namespace)
- **Auth**: **Auth.js v5 (`next-auth@5`)** — Discord OAuth 2.0, `HttpOnly` session cookie, Server Actions
- **Fingerprinting**: **`@fingerprintjs/fingerprintjs` `5.2.0`** (OSS, dynamic import)
- **Fonts** (`next/font/google`, self-hosted): `Inter` (`--font-inter`), `Space_Grotesk` (`--font-grotesk`), `JetBrains_Mono` (`--font-jbmono`)

### 1.2 Backend & Infrastruktur (**Observed** dari CSP/Privacy + **Inferred**)
- **Database**: **MongoDB Atlas** (`mongoose` / `mongodb`)
- **Queue / Cache / PubSub / Rate Limit**: **Redis Cloud** (`ioredis` + `bullmq` — *Inferred*)
- **Object Storage**: **Cloudflare R2** (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`)
- **Payment Gateway**: **Midtrans Snap / Core QRIS** (`api.midtrans.com` / `app.midtrans.com`)
- **Media Processing Worker** (*Inferred*): `yt-dlp` (download metadata/stream YouTube & SoundCloud) + `ffmpeg` / `ffprobe` (transcode OGG, speed/volume DSP, split 400s pada packet boundary)
- **Edge / Proxy**: **Cloudflare** (HTTPS, HTTP/3, `zstd`, WAF/JSD, Rocket Loader opsional — disarankan matikan untuk Next.js App Router)

### 1.3 Contoh `package.json` (Web + Worker)
```json
{
  "name": "cenz-studio-rebuild",
  "private": true,
  "scripts": {
    "dev": "next dev --turbopack",
    "build": "next build --turbopack",
    "start": "next start -p 3000",
    "worker:audio": "tsx src/workers/audio.worker.ts",
    "worker:moderation": "tsx src/workers/moderation.worker.ts",
    "worker:backup": "tsx src/workers/backup.worker.ts",
    "worker:restore": "tsx src/workers/restore.worker.ts",
    "worker:scheduler": "tsx src/workers/scheduler.worker.ts"
  },
  "dependencies": {
    "next": "^16.1.6",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "next-auth": "beta",
    "next-intl": "^4.0.0",
    "@fingerprintjs/fingerprintjs": "^5.2.0",
    "@radix-ui/react-alert-dialog": "^1.1.0",
    "@radix-ui/react-avatar": "^1.1.0",
    "@radix-ui/react-dialog": "^1.1.0",
    "@radix-ui/react-dropdown-menu": "^1.1.0",
    "@radix-ui/react-label": "^2.1.0",
    "@radix-ui/react-select": "^2.1.0",
    "@radix-ui/react-slider": "^1.2.0",
    "@radix-ui/react-slot": "^1.1.0",
    "@radix-ui/react-tooltip": "^1.1.0",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "tailwind-merge": "^3.0.0",
    "lucide-react": "^0.475.0",
    "mongoose": "^8.10.0",
    "ioredis": "^5.5.0",
    "bullmq": "^5.40.0",
    "@aws-sdk/client-s3": "^3.750.0",
    "@aws-sdk/s3-request-presigner": "^3.750.0",
    "zod": "^3.24.0",
    "adm-zip": "^0.5.16",
    "archiver": "^7.0.1"
  }
}
```

### 1.4 Environment Variables (`.env.example`)
```env
# App
NEXT_PUBLIC_APP_URL=https://beta.yourdomain.com
NODE_ENV=production
FEATURE_BACKUP_ENABLED=true
MAINTENANCE_MODE=false

# Auth.js v5 + Discord
AUTH_SECRET=<32-byte-hex>
AUTH_TRUST_HOST=true
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
DISCORD_BOT_TOKEN=
DISCORD_GUILD_ID=
DISCORD_TICKET_CHANNEL_ID=
DISCORD_INVITE_URL=

# Crypto (AES-256-GCM + HMAC)
ENCRYPTION_MASTER_KEY=<32-byte-hex>
LIBRARY_SIGNING_SECRET=<32-byte-hex>
CENZBAK_MASTER_KEY=<32-byte-hex>

# Database & Redis
MONGODB_URI=mongodb+srv://...
REDIS_URL=rediss://...

# Cloudflare R2
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_AUDIO=cenz-audio-temp
R2_BUCKET_BACKUP=cenz-backups

# Midtrans
MIDTRANS_IS_PRODUCTION=true
MIDTRANS_SERVER_KEY=
MIDTRANS_CLIENT_KEY=
```

---

## 2. Struktur Direktori Lengkap (Next.js 16 App Router)

```text
src/
├── proxy.ts                              # (Next.js 16 middleware) next-intl + auth guard + exclude /sitemap.xml, /robots.txt, /api
├── auth.ts                               # Auth.js v5 config (Discord provider, JWT/DB session, callbacks)
├── i18n/
│   ├── routing.ts                        # locales: ['id', 'en'], defaultLocale: 'id'
│   └── request.ts                        # load messages/en.json & messages/id.json
├── messages/
│   ├── en.json                           # 14 namespace (nav, home, pricing, dashboard, convert, history, roblox, payment, status, join_discord, common, library, album, backup)
│   └── id.json
├── app/
│   ├── layout.tsx                        # Inter, Space_Grotesk, JetBrains_Mono + globals.css
│   ├── globals.css                       # Tailwind v4 @theme + custom surface/motion utilities
│   ├── robots.ts                         # MetadataRoute.Robots
│   ├── sitemap.ts                        # MetadataRoute.Sitemap (JANGAN tertangkap [locale])
│   ├── [locale]/
│   │   ├── layout.tsx                    # NextIntlClientProvider (pick per route!) + AnimationPauser
│   │   ├── page.tsx                      # Landing page (Header, Hero, Pipeline, Features, Backup, Pricing, Security, CTA, Footer, SignInError)
│   │   ├── privacy/page.tsx
│   │   ├── terms/page.tsx
│   │   ├── join-discord/page.tsx         # Guild membership gate (jika user belum join Discord)
│   │   ├── dashboard/
│   │   │   ├── layout.tsx                # Auth guard -> redirect(`/${locale}`), DashboardHeader, DashboardSidebar, DashboardMobileNav, FingerprintCollector
│   │   │   ├── page.tsx                  # // 01 ConvertWorkspace + PaymentReturnNotice + JobHistoryTable (recent)
│   │   │   ├── history/page.tsx          # // 02 JobHistoryTable (full paginated)
│   │   │   ├── library/page.tsx          # // 03 LibraryManager (CenzMusic_v1_Global)
│   │   │   ├── album/page.tsx            # // 04 AcceptedAlbum (locked unless 3-months)
│   │   │   ├── backup/
│   │   │   │   ├── page.tsx              # // 05 BackupDashboard (connections, upload .cenzbak/.zip, restores, storage add-on)
│   │   │   │   └── [connectionId]/page.tsx # Tabs: ?tab=snapshots|data|key|settings
│   │   │   └── account/page.tsx          # // 05 ACCOUNT (?tab=personal|group|games#roblox-section)
│   │   └── admin/page.tsx                # Role-gated admin panel (redirect jika bukan admin)
│   └── api/
│       ├── auth/[...nextauth]/route.ts
│       ├── user/
│       │   ├── check-new-user/route.ts
│       │   └── fingerprint/route.ts
│       ├── dashboard/stats/route.ts
│       ├── audio/
│       │   ├── usage/route.ts
│       │   ├── preview/route.ts
│       │   ├── check-speed-change/route.ts
│       │   ├── upload-url/route.ts
│       │   ├── convert/route.ts
│       │   ├── upload/route.ts
│       │   ├── history/route.ts
│       │   ├── events/route.ts           # SSE stream (ReadableStream + Redis pub/sub)
│       │   └── [jobId]/
│       │       ├── route.ts              # DELETE job
│       │       └── push-to-game/route.ts # POST push to CenzMusic_v1_Global
│       ├── album/
│       │   ├── route.ts                  # GET ?page&q&source
│       │   ├── stats/route.ts            # GET { songs }
│       │   └── [id]/route.ts             # GET single accepted song
│       ├── payment/
│       │   ├── create/route.ts           # POST { planSlug } -> { redirectUrl }
│       │   └── webhook/route.ts          # POST Midtrans notification (SHA-512 signature verify)
│       ├── roblox/
│       │   ├── account/route.ts          # GET list, PATCH set default
│       │   ├── link/route.ts             # POST personal/group
│       │   ├── unlink/route.ts           # POST hard-delete key
│       │   ├── access-check/route.ts     # POST { robloxAccountId, gameId } -> { verdict }
│       │   ├── thumbnails/route.ts       # GET ?assetIds= (proxy batch ≤100)
│       │   └── games/
│       │       ├── route.ts              # GET list, POST link universeId+apiKey
│       │       ├── validate/route.ts     # POST { gameId }
│       │       ├── unlink/route.ts       # POST { gameId }
│       │       └── [gameId]/library/route.ts # GET albums, POST 7 mutation actions
│       └── backup/
│           ├── connections/
│           │   ├── route.ts              # GET list, POST connect
│           │   └── [id]/...              # PATCH/DELETE/snapshot/datastores/ordered/schedule (untuk detail page)
│           ├── uploads/route.ts          # POST raw application/zip (.zip/.cenzbak ≤100MB)
│           ├── runs/[id]/route.ts        # DELETE snapshot run (+ GET download)
│           ├── restores/
│           │   ├── route.ts              # POST create restore
│           │   └── [id]/route.ts         # DELETE cancel restore
│           └── storage/
│               ├── checkout/route.ts     # POST { tier, locale } -> { redirectUrl } (BS-*)
│               └── status/route.ts       # GET ?orderId=BS-...
├── actions/
│   └── auth.ts                           # 'use server': signInWithDiscord, signOutAction
├── components/
│   ├── ui/                               # shadcn/ui (button, card, badge, dialog, alert-dialog, dropdown-menu, select, slider, tooltip, avatar, input, label)
│   ├── motion/                           # AnimationPauser, Spotlight, TiltCard, usePointerVars
│   ├── landing/                          # Header, SignInError, Hero, Pipeline, Features, BackupSection, PricingTable, SecuritySection, CTA, Footer
│   ├── shared/                           # LocaleSwitcher, MusicSystemNotice, PlanModal, PaymentModal
│   └── dashboard/                        # DashboardHeader, DashboardSidebar, DashboardMobileNav, FingerprintCollector, ConvertWorkspace, PaymentReturnNotice, JobHistoryTable, LibraryManager, AcceptedAlbum, BackupDashboard, KeyForm, RobloxAccountManager
├── lib/
│   ├── db.ts                             # Mongoose connection singleton
│   ├── redis.ts                          # ioredis singleton (general + pub/sub)
│   ├── r2.ts                             # S3Client Cloudflare R2 helpers
│   ├── crypto.ts                         # AES-256-GCM (encrypt/decrypt), HMAC-SHA256 library signing, .cenzbak envelope
│   ├── constants.ts                      # SPEED_PRESETS, calcAmplifyDb, PLAN_CONFIG, ALBUM_NAME_PATTERN, STORAGE_TIERS
│   ├── profanity.ts                      # Title/album word filter
│   ├── roblox.ts                         # Open Cloud client (Assets, Asset Permissions, DataStores, OrderedDataStores, MessagingService, Thumbnails)
│   ├── midtrans.ts                       # Snap API + signature verification
│   ├── discord.ts                        # Guild membership check via Bot API
│   └── sse.ts                            # Publish { jobId, status, progress } & refresh via Redis
├── models/                               # 11 Mongoose schemas (lihat Bagian 4)
└── workers/                              # BullMQ background workers
```

---

## 3. Design System & Motion Engine (**Observed**)

### 3.1 Token CSS & Utility (`src/app/globals.css`)
```css
@import "tailwindcss";

@theme inline {
  --font-sans: var(--font-inter), ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-heading: var(--font-grotesk), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-jbmono), ui-monospace, "SF Mono", Menlo, monospace;

  --color-background: #080808;
  --color-card: #0e0e0e;
  --color-foreground: #fbfbfb;
  --color-border: #1f1f1f;
  --color-primary: #fafafa;
  --color-primary-foreground: #080808;
  --color-secondary: #161616;
  --color-secondary-foreground: #fbfbfb;
  --color-muted: #161616;
  --color-muted-foreground: #a1a1aa;
  --color-accent: #1f1f1f;
  --color-accent-foreground: #fbfbfb;
  --color-ring: #fafafa;
  --color-success: #00c758;
  --color-warning: #f99c00;
  --color-destructive: #ef4444;
}

.font-heading { font-family: var(--font-heading); }

.surface-glass {
  background: color-mix(in srgb, var(--color-background) 72%, transparent);
  -webkit-backdrop-filter: blur(16px);
  backdrop-filter: blur(16px);
}

.shadow-raised {
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
}

.tile {
  border: 1px solid var(--color-border);
  background: var(--color-card);
  border-radius: 1.25rem;
  transition: border-color 0.2s, transform 0.2s;
}
.tile:hover {
  border-color: color-mix(in srgb, var(--color-primary) 40%, transparent);
  transform: translateY(-2px);
}

.beam { border-radius: 1rem; padding: 1px; position: relative; overflow: hidden; }
.beam::before {
  content: "";
  aspect-ratio: 1;
  width: 200%;
  position: absolute; top: 50%; left: 50%;
  transform: translate(-50%, -50%);
  background: conic-gradient(#0000 0deg 300deg, #ffffffe6 330deg, #0000 360deg);
  animation: 6s linear infinite beam-spin;
}
.beam > * { border-radius: calc(1rem - 1px); position: relative; }

.spotlight { position: relative; }
.spotlight::after {
  content: ""; pointer-events: none; z-index: 1;
  position: absolute; inset: 0;
  opacity: var(--spot-opacity, 0);
  background: radial-gradient(600px circle at var(--sx, 50%) var(--sy, 50%), #ffffff12, transparent 65%);
  transition: opacity 0.4s;
}

.tilt {
  transform: perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg));
  will-change: transform;
  transition: transform 0.15s ease-out;
}

.text-platinum {
  color: transparent;
  background: linear-gradient(100deg, #6b6b6b 0%, #fff 28%, #d4d4d4 48%, #fff 68%, #7a7a7a 100%) 0 0 / 200%;
  -webkit-background-clip: text; background-clip: text;
  animation: 8s linear infinite sheen;
}

.reveal {
  animation: linear both fade-up;
  animation-timeline: view();
  animation-range: entry calc(var(--reveal-order, 0) * 8%) entry calc(50% + var(--reveal-order, 0) * 8%);
}

.marquee {
  overflow: hidden;
  -webkit-mask-image: linear-gradient(90deg, #0000, #000 10% 90%, #0000);
  mask-image: linear-gradient(90deg, #0000, #000 10% 90%, #0000);
}
.marquee-track { display: flex; gap: 3rem; width: max-content; animation: 32s linear infinite marquee; }
.marquee-slow { animation-duration: 55s; }
.type-anim { display: inline-block; overflow: hidden; white-space: nowrap; max-width: 100%; width: 0; animation: 3.2s steps(28, end) infinite typing; }
.anim-paused, .anim-paused * { animation-play-state: paused !important; }

@keyframes sheen { to { background-position: -200%; } }
@keyframes fade-up { 0% { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
@keyframes marquee { to { transform: translate(calc(-50% - 1.5rem)); } }
@keyframes beam-spin { to { transform: translate(-50%, -50%) rotate(360deg); } }
@keyframes typing { 0% { width: 0; } to { width: 100%; } }
```

### 3.2 Motion Hooks (**Observed**)
- **`usePointerVars`**: hanya aktif saat `e.pointerType === "mouse"`; cache `getBoundingClientRect()` dan invalidate pada passive `resize`/`scroll`; batch penulisan CSS variable via `requestAnimationFrame`.
  - `Spotlight`: `{ "--sx": "${x}px", "--sy": "${y}px", "--spot-opacity": "1" }`.
  - `TiltCard`: `nx = x / w - 0.5`, `ny = y / h - 0.5`, `{ "--ry": "${7 * nx * 2}deg", "--rx": "${-(7 * ny * 2)}deg" }`.
- **`AnimationPauser`**: `IntersectionObserver` (`rootMargin: "200px"`) yang meng-toggle class `.anim-paused` pada `.text-platinum, .beam, .type-anim, .marquee, [data-anim]` di setiap perubahan `usePathname()`.

---

## 4. Data Models & Skema MongoDB (Clean-Room + Observed Fields)

```ts
// 1. EncryptedSecret (AES-256-GCM subdocument — Observed dari klaim security & key hint)
export interface EncryptedSecret {
  ciphertext: string; // base64
  iv: string;         // base64 (12 bytes)
  authTag: string;    // base64 (16 bytes)
  hint: string;       // 4 karakter terakhir key
}

// 2. User
export interface UserDoc {
  _id: ObjectId;
  discordId: string;           // unique
  username: string;
  email?: string;
  avatar?: string;
  role: 'user' | 'admin';
  inDiscordGuild: boolean;
  fingerprints: string[];      // FingerprintJS visitorId (unique index sparse/partial untuk anti-multi-account)
  planSlug: 'free' | '7-days' | '30-days' | '3-months';
  planExpiresAt?: Date;        // null untuk free
  totalConversions: number;
  createdAt: Date;
  updatedAt: Date;
}

// 3. RobloxAccount
export interface RobloxAccountDoc {
  _id: ObjectId;
  userId: ObjectId;
  accountType: 'personal' | 'group';
  robloxUserId: number;
  robloxUsername?: string;
  groupId?: number;
  groupName?: string;
  apiKey: EncryptedSecret;     // TIDAK PERNAH dikembalikan ke client!
  isDefault: boolean;
  isValid: boolean;
  lastValidatedAt?: Date;
  createdAt: Date;
}

// 4. RobloxGame (untuk Music System Push & Library)
export interface RobloxGameDoc {
  _id: ObjectId;
  userId: ObjectId;
  universeId: number;
  displayName: string;
  apiKey: EncryptedSecret;     // DataStore + MessagingService key
  isValid: boolean;
  missingScopes: string[];
  lastPushAt?: Date;
  createdAt: Date;
}

// 5. AudioJob
export type JobStatus =
  | 'QUEUED' | 'DOWNLOADING' | 'PROCESSING'
  | 'UPLOADING' | 'UPLOADED' | 'UPLOAD_FAILED'
  | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export type ModerationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface AudioJobDoc {
  _id: ObjectId;
  userId: ObjectId;
  sourceType: 'link' | 'file';
  sourceUrl?: string;
  sourceTitle: string;
  sourceDuration?: number;     // detik
  uploadKey?: string;          // R2 temp key (hapus 2 jam)
  speedMultiplier: number;     // 1.0 - 4.0 (default 2.3)
  amplifyDb: number;           // clamp(15 - round(10 * speed), -20, 20)
  maxDuration: number;         // default 400
  status: JobStatus;
  progress?: { phase?: 'queued' | 'minting' | 'downloading' | 'processing' | 'uploading' | 'uploading_roblox'; percent?: number };
  outputKeys: string[];        // R2 OGG keys (TTL 2 jam)
  autoUpload: boolean;
  robloxAccountId?: ObjectId;
  robloxAssetId?: string;      // legacy single-part
  robloxAssets: Array<{ partNumber: number; assetId: string; moderationStatus: ModerationStatus }>;
  moderationStatus: ModerationStatus;
  autoPush?: {
    gameId: ObjectId;
    state: 'AWAITING_MODERATION' | 'QUEUED' | 'SENT' | 'FAILED';
    errorMessage?: string;
  };
  timings?: { downloadMs?: number; transferBytes?: number; transferMs?: number; processMs?: number; totalMs?: number };
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

// 6. AcceptedAlbumEntry (3-Months perk)
export interface AlbumEntryDoc {
  _id: ObjectId;
  source: 'youtube' | 'soundcloud';
  sourceUrl: string;
  title: string;
  artist?: string;
  thumbnail?: string;
  duration?: number;
  speedMultiplier: number;
  acceptedAt: Date;
}

// 7. PaymentOrder (Plan & Backup Storage Add-on)
export interface PaymentOrderDoc {
  _id: ObjectId;
  orderId: string;             // unique; 'PL-...' untuk plan, 'BS-...' (/^BS-[A-Z0-9]{4,20}$/) untuk storage add-on
  userId: ObjectId;
  kind: 'plan' | 'backup_storage';
  planSlug?: '7-days' | '30-days' | '3-months';
  storageTier?: string;
  storageBytes?: number;
  amountIdr: number;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED';
  midtransRedirectUrl?: string;
  midtransTransactionStatus?: string;
  paidAt?: Date;
  createdAt: Date;
}

// 8. BackupConnection
export interface BackupConnectionDoc {
  _id: ObjectId;
  userId: ObjectId;
  universeId: number;          // unique per game (UNIVERSE_CLAIMED jika dimiliki akun lain)
  customName?: string;
  robloxName?: string;
  apiKey?: EncryptedSecret;
  keyProblem?: string;         // null jika sehat
  keyCanWrite: boolean;
  keyCanOrdered: boolean;
  keyMissingOptional: string[];
  lastCheckedAt?: Date;
  lastProblem?: 'UNIVERSE_CLAIMED' | string;
  excludedStores: string[];
  orderedStores: Array<{ name: string; scope?: string; isPreset?: boolean; kind?: 'normal' | 'daily' | 'queue' }>;
  schedule: { frequency: 'off' | 'daily' | 'weekly'; dayOfWeek?: number; hourWib?: number; nextRunAt?: Date };
  createdAt: Date;
}

// 9. BackupRun (Snapshot atau File Upload)
export interface BackupRunDoc {
  _id: ObjectId;
  userId: ObjectId;
  connectionId?: ObjectId;     // null jika uploaded file
  trigger: 'manual' | 'schedule' | 'upload';
  status: 'RUNNING' | 'COMPLETE' | 'INCOMPLETE' | 'SUSPECT' | 'FAILED' | 'DELETED';
  format: 'cenzbak' | 'zip';
  verified: boolean;
  r2Key?: string;
  sizeBytes: number;
  totalRecords: number;
  stores: Array<{ key: string; name: string; type: 'standard' | 'ordered'; scope?: string; records: number; sizeBytes: number }>;
  skippedStores: string[];
  reason?: 'DEADLINE' | 'COUNT_MISMATCH' | 'KEY_ERRORS' | 'SHRANK' | 'SNAPSHOT_TOO_LARGE' | 'TOO_MANY_STORES' | 'KEY_REFUSED' | 'KEY_PROBLEM' | 'DISCONNECTED';
  progress?: { done: number; total: number; expectedKeys?: number };
  expiresAt?: Date;            // +24h untuk export/upload, +7d daily, +30d weekly
  startedAt: Date;
  finishedAt?: Date;
}

// 10. BackupRestore
export interface BackupRestoreDoc {
  _id: ObjectId;
  userId: ObjectId;
  runId: ObjectId;
  targetConnectionId: ObjectId;
  stores: string[];
  policy: 'skip' | 'overwrite';
  status: 'READY' | 'RUNNING' | 'DONE' | 'CANCELLED' | 'EXPIRED' | 'LOCKED' | 'FAILED';
  total: number | null;
  counts: { written: number; skipped: number; failed: number; deferred: number; denied: number };
  failedKeys: string[];
  notSigned?: boolean;
  startedAt?: Date;
  finishedAt?: Date;
  createdAt: Date;
}

// 11. BackupStorageGrant
export interface BackupStorageGrantDoc {
  _id: ObjectId;
  userId: ObjectId;
  orderId: string;
  tier: string;
  bytes: number;
  startsAt: Date;
  endsAt: Date;                // +30 hari (2592e6 ms)
}
```

### Skema DataStore In-Game: `CenzMusic_v1_Global` (**Inferred** dari `LibraryManager`)
```json
{
  "version": 1,
  "signature": "<hmac-sha256-of-canonical-payload>",
  "albumCovers": { "Custom": "123456789" },
  "tracks": [
    {
      "id": "trk_...",
      "name": "Ghost Town",
      "collection": "Custom",
      "soundIds": ["rbxassetid://9021837465"],
      "playbackSpeed": 0.43,
      "imageId": ""
    }
  ]
}
```

---

## 5. Spesifikasi Lengkap 34 Endpoint API (**Observed**)

### 5.1 Auth, User & Dashboard
| Method | Path | Request | Response / Catatan |
| :--- | :--- | :--- | :--- |
| `*` | `/api/auth/[...nextauth]` | Auth.js v5 | Discord OAuth callback, session, signout |
| `GET` | `/api/user/check-new-user` | — | `{ isNewUser: boolean }` (memicu modal tutorial 3 tahap + countdown 10s saat link Roblox) |
| `POST` | `/api/user/fingerprint` | `{ fingerprint: string }` | `{ duplicate: boolean }` (jika `true`, client alert + `signOut({ callbackUrl: "/" })`) |
| `GET` | `/api/dashboard/stats` | — | `{ subscription: { planSlug, expiresAt }, robloxAccount, totalConversions, thisMonth, ... }` |

### 5.2 Audio Pipeline
| Method | Path | Request | Response / Status / Catatan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/audio/usage` | — | `{ used, remaining, limit, resetAt }` |
| `GET` | `/api/audio/preview?url=` | query `url` | `{ title, duration, thumbnail }` (debounce 800ms; free plan >600s ditolak) |
| `GET` | `/api/audio/check-speed-change` | `?url=` atau `?sourceTitle=` | `{ shouldWarn: boolean }` (hanya dipanggil jika `totalConversions < 10`) |
| `POST` | `/api/audio/upload-url` | `{ fileName, fileSize, contentType }` | `{ uploadUrl, uploadKey }` (client lalu `PUT` via XHR ke `uploadUrl`) |
| `POST` | `/api/audio/convert` | Single: `{ sourceUrl \| uploadKey, sourceTitle?, sourceDuration?, speedMultiplier, autoUpload?, robloxAccountId?, gameId? }`<br>Bulk: `{ items: [...], autoUpload?, robloxAccountId?, gameId? }` | `200` OK, `207` Multi-Status `{ results: [{ index, error?, jobId? }] }`, `429` `{ message }`, `503` maintenance |
| `POST` | `/api/audio/upload` | `{ jobId, robloxAccountId, gameId? }` | Manual upload/retry ke Roblox |
| `GET` | `/api/audio/history` | `?page=1&limit=10&count=0` | `{ jobs: AudioJobDoc[], totalPages: number }` (`count=0` opsional skip `countDocuments`) |
| `GET` | `/api/audio/events` | `Accept: text/event-stream` | SSE events: `event: progress` (`{ jobId, status, progress }`), `event: refresh` (`{}`) |
| `POST` | `/api/audio/[jobId]/push-to-game` | `{ gameId, name?, collection?, imageId?, acknowledgePending? }` | OK: `{ synced: boolean, warnings?: string[] }`<br>Error codes: `DUPLICATE_TRACK` (+ `regranted?`), `MODERATION_REJECTED`, `MODERATION_PENDING`, `CAS_CONFLICT`, `NO_GAME`, `GRANT_NO_SCOPE`, `GRANT_NOT_EXPERIENCE_OWNER` (+ `uploaderUsername`), `GRANT_PARTIAL`, `GRANT_UPSTREAM`, `GRANT_RATE_LIMITED`, `NO_UPLOAD_ACCOUNT`, `UPLOAD_ACCOUNT_MISSING`, `UPLOAD_ACCOUNT_CHANGED` (+ `detail.currentUsername`), `NEEDS_MIGRATION` |
| `DELETE` | `/api/audio/[jobId]` | — | `{ ok: true }` |

### 5.3 Accepted Album & Payment
| Method | Path | Request | Response / Catatan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/album/stats` | — | `{ songs: number }` |
| `GET` | `/api/album` | `?page=1&q=&source=youtube\|soundcloud` | `{ items, total, pages }` (maks 10 halaman; `429` rate limit) |
| `GET` | `/api/album/[id]` | 24-hex MongoDB ObjectId | `{ sourceUrl, speedMultiplier, ... }` (untuk prefill `ConvertWorkspace` via `?album=`) |
| `POST` | `/api/payment/create` | `{ planSlug: '7-days'\|'30-days'\|'3-months' }` | `{ redirectUrl: string }` (Midtrans Snap) |

### 5.4 Roblox Accounts, Games & Library
| Method | Path | Request | Response / Catatan |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/roblox/account` | — | `{ accounts: [{ id, accountType, robloxUserId, robloxUsername, groupId, groupName, isDefault, isValid }] }` |
| `PATCH` | `/api/roblox/account` | `{ accountId }` | Set default upload account |
| `POST` | `/api/roblox/link` | Personal: `{ accountType: "personal", apiKey?, robloxUserId }`<br>Group: `{ accountType: "group", apiKey?, robloxUserId, groupId }` | `{ robloxUsername }` / `{ groupName, groupId }` (client strip zero-width chars `/[\u200B-\u200D\uFEFF]/g`) |
| `POST` | `/api/roblox/unlink` | `{ accountId }` | Hard-delete key dari DB |
| `POST` | `/api/roblox/access-check` | `{ robloxAccountId, gameId }` | `{ verdict: { ok: boolean, code?: 'KEY_DEAD'\|'KEY_NO_PERMISSION'\|'KEY_NOT_SCOPED_TO_MAP'\|'NOT_IN_GROUP' } }` |
| `GET` | `/api/roblox/thumbnails` | `?assetIds=1,2,...` (batch ≤100) | `{ thumbnails: Record<string, string \| null> }` (client retry yang kosong setelah 6s) |
| `GET` | `/api/roblox/games` | — | `{ games: [{ id, universeId, displayName, isValid, missingScopes, lastPushAt }] }` |
| `POST` | `/api/roblox/games` | `{ universeId, apiKey? }` | `{ game }` atau `{ error, details: { missingScopes } }` |
| `POST` | `/api/roblox/games/validate` | `{ gameId }` | `{ isValid, trackCount?, missingScopes?, error? }` |
| `POST` | `/api/roblox/games/unlink` | `{ gameId }` | Hard-delete map key |
| `GET` | `/api/roblox/games/[gameId]/library` | — | `{ albums: [{ name, coverImageId?, tracks: [...] }], albumCoversEnabled: boolean, needsMigration: boolean }` |
| `POST` | `/api/roblox/games/[gameId]/library` | Discriminated union `action`:<br>• `{ action: "update_track", trackId, name?, playbackSpeed?, imageId? }`<br>• `{ action: "move_tracks", trackIds, collection }`<br>• `{ action: "set_tracks_image", trackIds, imageId }`<br>• `{ action: "set_tracks_speed", trackIds, playbackSpeed }`<br>• `{ action: "set_album_cover", album, imageId }`<br>• `{ action: "rename_album", from, to }`<br>• `{ action: "remove_tracks", trackIds }` | OK: `{ synced: boolean, repairedTrackIds?: string[] }`<br>Error codes: `TRACK_NOT_FOUND`, `ALBUM_NOT_FOUND`, `ALBUM_UNCHANGED`, `CAS_CONFLICT`, `UNIVERSE_BUSY`, `IN_PROGRESS`, `UPSTREAM`, `NEEDS_MIGRATION` |

### 5.5 DataStore Backup
| Method | Path | Request | Response / Catatan |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` | `/api/backup/connections` | `POST`: `{ universeId, apiKey, name? }` | `{ created, connection, missing? }` |
| `POST` | `/api/backup/uploads` | Raw body `Content-Type: application/zip` (`.zip`/`.cenzbak`, ≤ `0x6400000` / 100 MB) | `{ records: number, verified: boolean }` |
| `DELETE` | `/api/backup/runs/[id]` | — | Hapus snapshot dari R2 + DB |
| `POST` | `/api/backup/restores` | `{ runId, targetConnectionId, stores: string[], policy: 'skip'\|'overwrite' }` | `{ restoreId: string }` |
| `DELETE` | `/api/backup/restores/[id]` | — | Batalkan restore (`READY`/`RUNNING`) |
| `POST` | `/api/backup/storage/checkout` | `{ tier, locale }` | `{ redirectUrl: string }` |
| `GET` | `/api/backup/storage/status` | `?orderId=BS-...` (`/^BS-[A-Z0-9]{4,20}$/`) | `{ grant?: { endsAt }, status?: 'PENDING'\|'FAILED'\|'EXPIRED' }` (polled tiap 4s selama maks 120s) |

---

## 6. Diagram Alur & Logika Inti

```mermaid
sequenceDiagram
    participant U as Browser
    participant API as Next.js API
    participant R2 as Cloudflare R2
    participant Q as Redis / BullMQ
    participant W as Audio Worker
    participant RBX as Roblox Open Cloud

    U->>API: POST /api/audio/upload-url {fileName, fileSize, contentType}
    API-->>U: {uploadUrl, uploadKey}
    U->>R2: PUT uploadUrl (XHR + EMA speed/ETA)
    U->>API: POST /api/audio/convert {uploadKey, speedMultiplier, ...}
    API->>Q: Enqueue AudioJob (QUEUED)
    API-->>U: 200 OK (atau 207 untuk bulk)
    U->>API: GET /api/audio/events (SSE)
    Q->>W: Consume job
    W->>Q: Publish progress (DOWNLOADING -> PROCESSING)
    W->>R2: Upload OGG parts (≤400s/part, TTL 2h)
    W->>RBX: Assets API upload (dengan decrypted user key)
    W->>Q: Publish progress (COMPLETED) + refresh
    API-->>U: SSE event: progress / refresh
    W->>RBX: Asset Permissions write (grant universeId)
    W->>RBX: DataStore CAS update CenzMusic_v1_Global
    W->>RBX: MessagingService Publish (live sync)
```

### Konstanta & Micro-Logic Penting (**Observed**)
- **Plan hierarchy**: `{ free: 0, "7-days": 1, "30-days": 2, "3-months": 3 }`.
- **Ekstensi & MIME file diterima**: `.mp3`, `.wav`, `.m4a`, `.aac`, `.ogg`, `.opus`, `.flac` (`audio/mpeg`, `audio/mp3`, `audio/wav`, `audio/x-wav`, `audio/mp4`, `audio/aac`, `audio/ogg`, `audio/flac`, `audio/x-flac`, `audio/x-m4a`).
- **Playlist blocklist**: YouTube `/playlist`, SoundCloud `/sets/`.
- **Preset & amplifikasi**: `Math.max(-20, Math.min(20, 15 - Math.round(10 * speed)))` → `slow` (2.1 / -6 dB), `default` (2.3 / -8 dB), `fast` (2.5 / -10 dB), `faster` (2.7 / -12 dB), `ultra` (2.9 / -14 dB), semua `maxDuration: 400`.
- **SSE adaptive fallback polling**:
  - SSE aktif: `45s`
  - SSE putus + `DOWNLOADING`/`PROCESSING`: `1.5s`
  - SSE putus + job aktif lain: `5s`
  - SSE putus + hanya pending moderasi: `30s`
  - Pause saat `document.hidden`, refresh saat `visibilitychange`.
- **Midtrans return query (`PaymentReturnNotice`)**: `?transaction_status=` → `settlement`/`capture` = `paid`, `pending` = `pending`, `deny`/`cancel`/`expire`/`failure` = `failed`.
- **Regex nama album**: `ALBUM_NAME_PATTERN = /^[A-Za-z0-9 _\-'&.]*$/` + profanity word filter client-side.
- **Format `Copy in CENZ Format`**:
  ```lua
  {
      SongName = "escapedTitle",
      SoundIds = {
          "rbxassetid://123456789", -- Part 1
      },
      ImageId = "",
      PlaybackSpeed = 0.43,
  },
  ```
- **Format `.cenzbak`** (*Clean-Room Design*): ZIP terenkripsi AES-256-GCM dengan header magic `CZBK\x01`, key diturunkan per akun via `HKDF(CENZBAK_MASTER_KEY, userId)` + `iv` (12B) + `authTag` (16B), sehingga 7-Zip/WinRAR tidak dapat membukanya dan hanya akun pemilik yang bisa restore/verifikasi.
- **`localStorage` keys**: hanya untuk state dismiss UI (contoh: `"library:note-dismissed" = "1"`).

---

## 7. Checklist Hardening (Perbaikan dari Bug `beta.cenzstudio.com`)

Saat membangun ulang, perbaiki seluruh celah/bug yang ditemukan pada `beta.cenzstudio.com`:
1. **CSP ketat dengan nonce**: hapus `'unsafe-eval'`, `'unsafe-inline'`, `https://vercel.live`, `https://*.mongodb.net`, `https://*.redislabs.com`, dan `https://api.sandbox.midtrans.com` (di produksi). Tambahkan `https://static.cloudflareinsights.com` jika memakai Cloudflare Web Analytics.
2. **Jangan serialisasi seluruh `messages/*.json`**: gunakan `pick(messages, ['nav', 'home', ...])` per route di `NextIntlClientProvider` agar HTML tidak membengkak 67 KB dan nama DataStore/reason code internal tidak bocor ke publik.
3. **Perbaiki `/sitemap.xml` & SEO**: kecualikan `sitemap.xml` dan `robots.txt` di `matcher` `src/proxy.ts`. Pada subdomain `beta.`, set `robots: { index: false, follow: false }` dan samakan header `Link` dengan HTML `hreflang`.
4. **Sembunyikan header framework**: set `poweredByHeader: false` di `next.config.ts`.
5. **Matikan telemetry FingerprintJS**: `FingerprintJS.load({ monitoring: false })`, dan **wajib** ungkapkan penggunaan fingerprinting di Privacy Policy.
6. **Enforce anti-multi-account di server**: jika `/api/user/fingerprint` mendeteksi duplikat, cabut sesi/tandai user di server juga — jangan hanya mengandalkan `signOut()` di client-side.
7. **Sinkronkan dokumen legal**: cantumkan paket 3 Months, skema *one-time payment* (bukan auto-renew), fitur DataStore Backup, dan FingerprintJS di Terms & Privacy Policy.
8. **Matikan Cloudflare Rocket Loader** untuk domain Next.js App Router (menghindari potensi hydration race condition).

---

## 8. Topologi Deployment & Unknowns Tersisa

### 8.1 Deployment (Self-Hosted)
- **Web container**: `next build --turbopack` (`output: 'standalone'`) → `node server.js` (port 3000) di belakang Cloudflare Tunnel atau reverse proxy (Caddy/Nginx).
- **Worker containers** (dapat diskalakan terpisah): `worker:audio` (butuh `ffmpeg`, `ffprobe`, `yt-dlp`), `worker:moderation` (poll Roblox Assets API), `worker:backup`, `worker:restore`, `worker:scheduler` (cron WIB untuk snapshot harian/mingguan + cleanup R2 expired).
- **Managed**: MongoDB Atlas, Redis Cloud, Cloudflare R2.

### 8.2 Unknowns yang Harus Ditentukan Saat Build
- **Daftar tepat tier add-on storage backup** (mis. 5 GB / 20 GB / 50 GB & harga IDR-nya — di-render dari server props di `/en/dashboard/backup`).
- **Daftar preset Ordered DataStore** bawaan aset CENZ (berada di server/DB).
- **Sub-halaman `/en/dashboard/backup/[connectionId]`** (endpoint PATCH/DELETE connection, trigger snapshot manual, toggle excluded stores, CRUD ordered stores, save schedule) dan **`/en/admin`** tidak termuat karena belum ada game backup terhubung dan akun bukan admin; kontraknya mengikuti skema `BackupConnectionDoc` & `BackupRunDoc` di Bagian 4.
- **Konfigurasi rate-limit & cooldown exact** (menit cooldown & batas request per endpoint).
