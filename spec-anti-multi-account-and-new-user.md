# Spesifikasi Implementasi: Proteksi Anti-Multi-Account (Discord) & Akun Baru

> **Untuk Agent Web:** Dokumen ini berisi spesifikasi teknis siap implementasi untuk mencegah 1 orang menyalahgunakan lebih dari 1 akun Discord (terutama untuk kuota gratis) serta menerapkan proteksi dan *onboarding* akun baru.
> - Stack target: **Next.js 16 (App Router), Auth.js v5, TypeScript, MongoDB (Mongoose), Redis (`ioredis`), Zod, `@fingerprintjs/fingerprintjs` `5.2.0`**.
> - Desain ini mempertahankan kontrak client yang teramati dari `beta.cenzstudio.com` (`/api/user/fingerprint`, `/api/user/check-new-user`, `/api/audio/check-speed-change`, `UNIVERSE_CLAIMED`, guild gate), **sekaligus memperbaiki kelemahan utamanya** (enforcement client-only & fail-open pada `catch {}`).

---

## 1. Perbandingan Singkat: `beta.cenzstudio.com` vs Target Baru

| Aspek | Kondisi `beta.` (Observed / Gap) | Target Implementasi Baru |
| :--- | :--- | :--- |
| **Deteksi perangkat ganda** | FingerprintJS `5.2.0` → `POST /api/user/fingerprint` → jika `duplicate: true`, `alert()` + `signOut()` di client. | Tetap kirim `visitorId`, tetapi **server juga langsung mencabut/memblokir sesi** (`sessionVersion++` / `blockedReason`). |
| **Jika request fingerprint gagal / diblokir** | `catch {}` kosong (**fail-open**). | **Fail-closed untuk fitur kuota gratis** (`free` tier wajib punya fingerprint terverifikasi di server sebelum convert). |
| **Cek umur akun Discord** | Tidak ada di client (server *unknown*). | Cek **Discord Snowflake timestamp** di callback OAuth `signIn` (tier restriction, bukan ban permanen). |
| **Rate limit kuota gratis** | Terlihat `429` (dimensi server *unknown*). | Multi-dimensi di Redis: `userId` + `visitorId` + `robloxUserId` + `ipSubnet` (toleran CGNAT). |
| **Proteksi akun baru** | Modal 3 tahap + countdown 10s (`check-new-user` & `check-speed-change`) + limit Free tier. | Pertahankan modal 3 tahap + **enforce keras semua limit di server** (termasuk cek `HeadObject` ukuran file R2 aktual). |
| **Telemetry & Privasi** | `FingerprintJS.load()` default (`monitoring: true`), tidak disebut di Privacy Policy. | `FingerprintJS.load({ monitoring: false })`, **simpan hash HMAC dari `visitorId`**, dan wajib cantumkan di Privacy Policy. |

---

## 2. Perubahan Skema MongoDB

Tambahkan field berikut pada model `User` dan buat koleksi `AuditEvent`:

```ts
// models/User.ts (tambahan field)
export interface UserSecurityFields {
  discordCreatedAt: Date;          // dihitung dari Discord snowflake saat login pertama
  discordEmailVerified: boolean;
  inDiscordGuild: boolean;
  guildCheckedAt?: Date;

  // Multi-account / Fingerprint
  fingerprintHashes: string[];     // HMAC-SHA256(FINGERPRINT_PEPPER, visitorId) — indexed (non-unique agar bisa audit)
  primaryFingerprintHash?: string; // sparse unique index opsional HANYA untuk akun non-blocked
  lastFingerprintAt?: Date;
  lastIpHash?: string;             // HMAC-SHA256(IP_PEPPER, ip)
  lastSubnetHash?: string;         // HMAC-SHA256(IP_PEPPER, ipSubnet /24 atau /64)
  multiAccountExempt: boolean;     // admin override untuk false positive (warnet/keluarga/kampus)

  // Session revocation & status
  status: 'active' | 'restricted_new' | 'blocked_duplicate' | 'banned';
  blockedReason?: string;
  blockedByUserId?: ObjectId;      // referensi akun pemilik awal (internal/admin only)
  sessionVersion: number;          // default 1; increment untuk mencabut semua JWT/sesi aktif
  lastActiveAt: Date;
}

// models/AuditEvent.ts
export interface AuditEventDoc {
  _id: ObjectId;
  userId?: ObjectId;
  event:
    | 'LOGIN_BLOCKED_UNVERIFIED_EMAIL'
    | 'LOGIN_NEW_DISCORD_RESTRICTED'
    | 'FINGERPRINT_DUPLICATE_DETECTED'
    | 'FINGERPRINT_MISSING_FREE_ACTION'
    | 'RATE_LIMIT_HIT'
    | 'ROBLOX_ACCOUNT_SHARED'
    | 'UNIVERSE_CLAIMED_CONFLICT';
  meta: Record<string, unknown>;   // JANGAN simpan raw IP, raw fingerprint, atau API key
  createdAt: Date;                 // TTL index 90 hari
}
```

**Environment variables tambahan:**
```env
FINGERPRINT_PEPPER=<32-byte-hex>
IP_PEPPER=<32-byte-hex>
MIN_DISCORD_AGE_DAYS_FREE=7        # minimal umur akun Discord untuk mendapat kuota gratis
MAX_FREE_ACCOUNTS_PER_SUBNET_24H=3 # toleransi Wi-Fi bersama / CGNAT
MAX_DISCORD_PER_ROBLOX_USER=1      # 1 Roblox User ID hanya boleh ditautkan ke 1 akun Discord aktif
```

---

## 3. Lapisan 1 — Validasi Saat Login (Auth.js v5 `src/auth.ts`)

### 3.1 Helper Umur Akun Discord (Snowflake)
```ts
const DISCORD_EPOCH = 1420070400000n;

export function getDiscordCreatedAt(discordId: string): Date {
  const ms = Number((BigInt(discordId) >> 22n) + DISCORD_EPOCH);
  return new Date(ms);
}

export function isDiscordAccountTooNew(discordId: string, minDays: number): boolean {
  const ageMs = Date.now() - getDiscordCreatedAt(discordId).getTime();
  return ageMs < minDays * 24 * 60 * 60 * 1000;
}
```

### 3.2 Callback `signIn`, `jwt`, dan `session`
1. **`signIn({ profile })`**:
   - Jika `profile.verified !== true`: catat `LOGIN_BLOCKED_UNVERIFIED_EMAIL` dan return `false` (redirect `/?error=unverified_email`).
   - Cek `User` berdasarkan `discordId`:
     - Jika `status === 'banned'` atau `status === 'blocked_duplicate'` (dan `!multiAccountExempt`): return `false` (redirect `/?error=account_blocked`).
   - Saat membuat user baru:
     - Simpan `discordCreatedAt = getDiscordCreatedAt(discordId)` dan `discordEmailVerified = true`.
     - Jika `isDiscordAccountTooNew(discordId, MIN_DISCORD_AGE_DAYS_FREE)`: set `status = 'restricted_new'` (user tetap bisa login, melihat UI, atau upgrade berbayar, **tetapi kuota gratis 2/24h ditahan** sampai umur akun Discord melewati batas — mencegah false-positive ban permanen).
2. **`jwt({ token, user })`**:
   - Simpan `token.userId`, `token.sessionVersion`.
   - Pada setiap refresh periodik (mis. tiap 60 detik atau via helper `requireActiveSession()` di API route sensitif), verifikasi di DB/Redis bahwa `user.status !== 'banned' && user.status !== 'blocked_duplicate'` dan `user.sessionVersion === token.sessionVersion`. Jika tidak cocok, kembalikan `null` / paksa logout.
3. **Discord Guild Gate (`/join-discord`)**:
   - Wajibkan `user.inDiscordGuild === true` untuk mengakses API `/api/audio/*`, `/api/roblox/*`, `/api/backup/*`. Cache status di DB/Redis (mis. 6 jam) agar tidak terkena rate limit Discord Bot API.

---

## 4. Lapisan 2 — Device Fingerprinting Server-Enforced

### 4.1 Client (`src/components/dashboard/FingerprintCollector.tsx`)
```tsx
"use client";
import { useEffect } from "react";
import { signOut } from "next-auth/react";

export function FingerprintCollector() {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const FingerprintJS = await import("@fingerprintjs/fingerprintjs");
        const fp = await FingerprintJS.load({ monitoring: false });
        const { visitorId } = await fp.get();
        if (cancelled) return;

        const res = await fetch("/api/user/fingerprint", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fingerprint: visitorId }),
        });

        if (!res.ok) return;
        const data = await res.json();
        if (data.duplicate) {
          alert(
            "This device already has an active account. You have been signed out.\n\n" +
            "Perangkat ini sudah memiliki akun aktif. Anda telah dikeluarkan."
          );
          await signOut({ callbackUrl: "/?error=duplicate_device" });
        }
      } catch {
        // Jangan biarkan fail-open: server akan memblokir aksi kuota gratis
        // jika lastFingerprintAt belum terverifikasi (lihat Bagian 4.2).
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return null;
}
```

### 4.2 Server (`POST /api/user/fingerprint`)
1. Validasi sesi aktif (`requireActiveSession()`).
2. Rate limit per `userId` & per IP di Redis (mis. 20 req / 10 menit).
3. Validasi body dengan Zod: `fingerprint: z.string().regex(/^[a-zA-Z0-9_-]{16,64}$/)`.
4. Hitung `fpHash = hmacSha256(FINGERPRINT_PEPPER, fingerprint)` (dan `ipHash`, `subnetHash` dari header terpercaya `CF-Connecting-IP` saat di belakang Cloudflare).
5. Jika `user.multiAccountExempt === true`: langsung update `lastFingerprintAt` dan return `{ duplicate: false }`.
6. **Cari akun lain yang memiliki `fpHash` yang sama:**
   ```ts
   const activeCutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
   const existing = await User.findOne({
     _id: { $ne: user._id },
     fingerprintHashes: fpHash,
     status: { $in: ["active", "restricted_new"] },
     $or: [
       { lastActiveAt: { $gte: activeCutoff } },
       { planSlug: { $ne: "free" }, planExpiresAt: { $gt: new Date() } },
     ],
   }).select("_id planSlug").lean();
   ```
7. **Jika `existing` ditemukan (DUPLIKAT):**
   - **Catat audit log** `FINGERPRINT_DUPLICATE_DETECTED`.
   - **Kebijakan blokir (pilih yang paling aman):**
     - Jika user saat ini `planSlug === 'free'`: update `user` → `status: 'blocked_duplicate'`, `blockedReason: 'DUPLICATE_DEVICE'`, `blockedByUserId: existing._id`, `$inc: { sessionVersion: 1 }`.
     - Jika user saat ini punya paket berbayar aktif: pertimbangkan hanya `flag` untuk review admin agar tidak salah blokir pelanggan berbayar (kecuali akun lain juga berbayar).
   - Return `200` `{ duplicate: true }`. *(Walau attacker memodifikasi response client atau menghapus `signOut()`, `sessionVersion` sudah naik sehingga semua request API berikutnya ditolak `401`.)*
8. **Jika tidak ada duplikat:**
   - Update `user`: `$addToSet: { fingerprintHashes: fpHash }`, `lastFingerprintAt: new Date()`, `lastIpHash`, `lastSubnetHash`, `lastActiveAt: new Date()`.
   - Return `200` `{ duplicate: false }`.

### 4.3 Fail-Closed Gate untuk Fitur Kuota Gratis
Di endpoint sensitif (terutama `POST /api/audio/convert` dan `POST /api/audio/upload-url`), khusus untuk user dengan `planSlug === 'free'`:
- Jika `!user.lastFingerprintAt` atau `Date.now() - user.lastFingerprintAt.getTime() > 24 * 60 * 60 * 1000`:
  - Catat `FINGERPRINT_MISSING_FREE_ACTION`.
  - Return `403` `{ code: "FINGERPRINT_REQUIRED", error: "Please disable script blockers and refresh the page to use the free tier." }`.

---

## 5. Lapisan 3 — Rate Limit Multi-Dimensi & Ikatan Aset (Redis + DB)

### 5.1 Kuota Konversi Gratis (`POST /api/audio/convert`)
Untuk `planSlug === 'free'`, cek **semua** counter berikut secara atomik (Redis `INCR` + `EXPIRE 86400` / Lua script):
1. `rl:free:user:{userId}` → maks **2 / 24 jam**
2. `rl:free:fp:{fpHash}` → maks **2 / 24 jam**
3. `rl:free:roblox:{robloxUserId}` (jika auto-upload) → maks **2 / 24 jam**
4. `rl:free:subnet:{subnetHash}` (`/24` IPv4, `/64` IPv6) → maks **`2 * MAX_FREE_ACCOUNTS_PER_SUBNET_24H` / 24 jam** (default 6, agar tidak mematikan pengguna Wi-Fi bersama/CGNAT tetapi tetap membatasi *farm* akun).

*(Untuk paket berbayar, tetap pasang cooldown/burst limit wajar per `userId`, mis. 10 submit / menit, agar tidak kena abuse.)*

### 5.2 Ikatan Eksklusif Akun & Game Roblox
- **`RobloxAccount` (`POST /api/roblox/link`)**:
  - Tolak jika `robloxUserId` yang sama (tipe `personal`) sudah terhubung aktif ke lebih dari `MAX_DISCORD_PER_ROBLOX_USER` (default `1`) akun Discord lain yang `status === 'active'`. Catat `ROBLOX_ACCOUNT_SHARED`.
- **`BackupConnection` (`POST /api/backup/connections`)**:
  - Pertahankan aturan eksklusif 1 `universeId` = 1 akun (`unique` index). Jika sudah dimiliki akun lain, tandai/kembalikan `UNIVERSE_CLAIMED` dan catat `UNIVERSE_CLAIMED_CONFLICT`.

---

## 6. Lapisan 4 — Proteksi & Onboarding Akun Baru

### 6.1 Endpoint `GET /api/user/check-new-user`
Kembalikan `{ isNewUser: boolean }` dengan kriteria server-side:
- User belum pernah menautkan akun Roblox (`robloxAccountCount === 0`) **DAN** `user.totalConversions < 3` (atau `createdAt` < 7 hari).
- Di UI (`RobloxAccountManager`), jika `true`, tampilkan modal peringatan 3 tahap dengan **countdown 10 detik** per tahap sebelum submit `/api/roblox/link`.

### 6.2 Endpoint `GET /api/audio/check-speed-change`
- Dipanggil client saat `(totalConversions ?? 0) < 10` sebelum submit konversi jika speed ≠ default atau user pernah mengonversi lagu yang sama.
- Kembalikan `{ shouldWarn: boolean }`. Jika `true`, tampilkan modal 3 tahap peringatan *playback speed 0.43 in-game*.

### 6.3 Enforcement Keras Limit Free Tier (Server-Side!)
Jangan pernah percaya validasi client:
- **Ukuran file (`POST /api/audio/upload-url` & `POST /api/audio/convert`):**
  - Free: maks `15 * 1024 * 1024` (15 MB). Paid: maks `200 * 1024 * 1024` (200 MB).
  - Saat `upload-url`, set `ContentLength` pada presigned `PutObjectCommand`.
  - Saat `convert` menerima `uploadKey`, **panggil `HeadObjectCommand` ke R2** untuk memverifikasi ukuran aktual file sebelum enqueue ke worker.
- **Durasi video (`worker:audio` & `POST /api/audio/convert`):**
  - Free: maks `600` detik (10 menit). Jangan hanya percaya `sourceDuration` dari body JSON client — verifikasi ulang dari metadata `yt-dlp` / `ffprobe` di worker.
- **Umur akun Discord (`status === 'restricted_new'`):**
  - Jika user mencoba `POST /api/audio/convert` pada plan `free`, cek ulang `isDiscordAccountTooNew(user.discordId, MIN_DISCORD_AGE_DAYS_FREE)`.
    - Jika sudah melewati batas: auto-upgrade `status` ke `'active'` dan lanjutkan.
    - Jika masih terlalu baru: return `403` `{ code: "DISCORD_ACCOUNT_TOO_NEW", retryAfterDate, error: "Your Discord account must be at least 7 days old to use free conversions." }`.
- **Backup Free Tier:**
  - Maks 1 snapshot / game / 7 hari, maks 2.000 record/store, format `.cenzbak` terkunci ke akun (`HKDF(CENZBAK_MASTER_KEY, userId)`), TTL 24 jam.

---

## 7. Checklist Privasi, Keamanan & Admin

1. **Privacy Policy (`/privacy`)**: wajib cantumkan penggunaan browser fingerprinting (`FingerprintJS` OSS) untuk pencegahan penyalahgunaan multi-akun, serta bahwa identifier disimpan dalam bentuk hash satu arah (HMAC) bersama hash IP.
2. **Jangan pernah log/return raw `visitorId` atau raw IP** ke response API atau log teks biasa.
3. **Admin panel (`/admin`)**: sediakan tombol **Unblock / Toggle `multiAccountExempt`** dan **Reset `fingerprintHashes`** untuk menangani kasus *false positive* (mis. 2 saudara pakai 1 PC, warnet, atau CGNAT).
4. **Header IP terpercaya**: hanya baca `CF-Connecting-IP` jika origin benar-benar terkunci di belakang Cloudflare (Tunnel / firewall Cloudflare IP ranges); jangan percaya `X-Forwarded-For` mentah dari internet publik.

---

## 8. Checklist Verifikasi (Test Cases Wajib)

- [ ] **Duplicate device:** Login Akun A → kirim `fp_1` → sukses. Login Akun B (browser/incognito sama, `fp_1`) → `POST /api/user/fingerprint` mengembalikan `{ duplicate: true }`, Akun B `status = 'blocked_duplicate'`, `sessionVersion` naik, dan request API selanjutnya dari Akun B (dengan cookie lama) ditolak `401`.
- [ ] **Adblocker / fail-closed:** Login Akun Free baru, blokir request `/api/user/fingerprint` di DevTools → coba `POST /api/audio/convert` → ditolak `403` (`FINGERPRINT_REQUIRED`).
- [ ] **Discord terlalu baru:** Mock `discordId` berumur 2 hari → login masuk sebagai `restricted_new` → `POST /api/audio/convert` ditolak `403` (`DISCORD_ACCOUNT_TOO_NEW`). Setelah umur ≥ 7 hari, otomatis berubah ke `active`.
- [ ] **Unverified email:** Mock `profile.verified = false` → `signIn` ditolak (`/?error=unverified_email`).
- [ ] **Tampered file size:** Kirim `fileSize: 1000` ke `/api/audio/upload-url`, tapi unggah file 20 MB ke R2 → ditolak oleh presigned `ContentLength` dan/atau `HeadObject` di `/api/audio/convert`.
- [ ] **Roblox account sharing:** Tautkan `robloxUserId: 123` di Akun A → coba tautkan `robloxUserId: 123` di Akun B → ditolak.
- [ ] **Admin exempt:** Set `multiAccountExempt: true` pada Akun B → Akun B bisa memakai perangkat yang sama dengan Akun A tanpa terblokir.
