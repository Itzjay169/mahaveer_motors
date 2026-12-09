# M/S Mahaveer Motors — Certified Pre-Owned Cars & Admin Platform

Cars24-inspired pre-owned automobile marketplace and 16-module enterprise admin system built for **M/S Mahaveer Motors** (Proprietor: **Jilu Prusty**, New Cuttack Puri Bypass, Pandara, Bhubaneswar - 751010, Odisha).

## Tech Stack & Design Architecture
- **Framework**: Next.js 16 (App Router, React 19, TypeScript, Tailwind CSS v4)
- **Database**: Node.js built-in `node:sqlite` (`DatabaseSync`, stored outside public web root in `./data/`)
- **Design System**: Stitch MCP tokens (`#0B2559` Navy, `#E63918` Crimson-Orange, `#FACC15` Yellow, `#F8FAFC` Slate), Meta Astryx (`@astryxdesign/core`), and React-Bits animations (`BlurText`, `SpotlightCard`, `TiltedCard`, `CountUp`, `ShinyText`).
- **Security**: `bcryptjs` password hashing, `jose` HS256 JWT `HttpOnly` cookies, DB-backed session revocation, server-side RBAC, brute-force lockout + IP rate limiting, parameterized SQL, magic-byte file upload validation stored outside web root, strict CSP/HSTS/X-Frame-Options/nosniff headers.

## Server-Side Environment Setup (Keep Sensitive Data Private)
> **Important:** `.env`, `.env.local`, `.env.*`, and `/data/` are excluded via `.gitignore` and must **never** be committed to GitHub.

1. Copy the template file on your server or local machine:
   ```bash
   cp .env.example .env.local
   ```
2. Set strong server-side values inside `.env.local`:
   - `JWT_SECRET` — minimum 32-character random cryptographic secret
   - `ADMIN_BOOTSTRAP_EMAIL` — super-admin login email
   - `ADMIN_BOOTSTRAP_PASSWORD` — strong initial super-admin password
   - `DATABASE_PATH` — `./data/mahaveer-motors.db`
   - `UPLOAD_STORAGE_PATH` — `./data/uploads`
   - `ALLOWED_ORIGINS` — your production domain(s)
   - Optional AI endpoint: `LLM_API_URL`, `LLM_API_KEY`, `LLM_MODEL`

## Run Locally or in Production
```bash
npm install
npm run build
npm run start
```

Open `http://localhost:3000` for the public storefront and `http://localhost:3000/admin` for the dealer & enterprise admin console.
