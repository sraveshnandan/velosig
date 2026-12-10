# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| main    | ✅ Active development |

Only the latest `main` branch receives security updates. We do not maintain LTS branches.

---

## Reporting a Vulnerability

**Do not file public GitHub issues for security vulnerabilities.**

Instead, email **security@velosig.com** with:

1. Description of the vulnerability
2. Steps to reproduce (or a minimal PoC)
3. Affected components / files
4. Potential impact
5. Suggested fix (if any)

We acknowledge reports within **48 hours** and aim to ship a fix within **7 days** for critical issues.

---

## Security Architecture

### Authentication & Sessions

- **CloudHike (Appwrite)** manages user accounts, OAuth (Google), and session cookies.
- Sessions are `HttpOnly`, `Secure`, `SameSite=Lax` cookies (`scout_session`).
- Server-side validation on every request via `getDbUser()` → `fetchSession(token)`.
- No JWTs in localStorage; no client-side auth state.

### Authorization

- **Row-level ownership:** Every `leads`, `lead_runs`, `businesses`, `schedules`, `pipelines` query joins the owning `userId` (or `business.userId`).
- API routes and Server Actions call `getDbUser()` and verify ownership before any mutation.
- Advisory transaction locks (`lockLeadQuota`) prevent race conditions on quota checks.

### Data Protection

| Data | Protection |
|------|------------|
| User passwords | Never stored — delegated to Appwrite / Google OAuth |
| BYOK API keys | AES-256-GCM encrypted at rest (`lib/ai/user-providers.ts`) |
| Session tokens | HttpOnly cookies; never exposed to client JS |
| Lead emails | Verified via Hunter.io MX + disposable check; only stored after verification |
| Public posts | Read-only; never stored in full — only excerpts + URLs |

### Public-Data Safety (Product Invariants)

The following are **hard invariants** enforced in code and reviewed in every PR:

1. **No automated posting** — Velosig never calls `POST /tweet`, `POST /comment`, `POST /message`, etc.
2. **X DM queue is human-approved** — drafts are generated; a human must click "Approve & Send" from their own signed-in X account on the Cloud Computer desktop.
3. **Daily DM cap** — `X_DM_DAILY_CAP` enforced server-side.
4. **No CAPTCHA/2FA defeat** — Cloud Computer agent pauses and sets `needsHuman = true` on login walls.
5. **Email extraction only from verified sources** — visible bio text, `/contact`, `/about`, `/team` on verified domains, or Hunter.io API.
6. **Subreddit rule compliance** — fetches `/about/rules.json`; respects `bansLinks` and `bansPromotion` flags in drafts.

### AI / LLM Safety

- All LLM calls are **server-only** (`import "server-only"`).
- Structured output validated via Zod schemas (`geminiJson`).
- Fallback chain: User BYOK → Platform Gemini → Cerebras.
- Circuit breakers on per-provider quota/429/5xx.
- No user input directly interpolated into system prompts — always passed as structured JSON user messages.

### Network & Headers

`next.config.ts` sets:

```
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
X-Frame-Options: SAMEORIGIN
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

CSP is not yet enforced (blocks inline scripts needed by Three.js/GSAP on landing page). Planned for v1.1.

### Dependencies

- `pnpm run check:deps` ensures no undeclared imports and no `package-lock.json`.
- `pnpm audit --audit-level=moderate` runs in CI.
- Only critical vulnerability in transitive dev deps: `cross-spawn` (Windows-only, CLI tooling) — does not affect production runtime.

---

## Secure Development Practices

### Secrets Management

- **Never** commit `.env`, `.env.local`, or any file with real keys.
- Use `.env.example` for template.
- Production secrets injected via platform (Vercel/CloudHike) environment variables.
- Rotate keys quarterly; `GEMINI_API_KEY`, `HUNTER_API_KEY`, `APPWRITE_API_KEY` are high-value.

### Code Review

Every PR requires:
1. `pnpm run verify` green (deps, lint, typecheck, tests, build)
2. At least one approval from a maintainer
3. No unresolved security-related comments

### Incident Response

1. **Contain** — rotate affected keys, disable compromised endpoints.
2. **Assess** — determine scope (user data, BYOK keys, session tokens).
3. **Notify** — affected users within 72 hours per GDPR/CCPA.
4. **Remediate** — patch, deploy, verify.
5. **Postmortem** — published internally within 5 business days.

---

## Bug Bounty

We do not currently run a formal bug bounty program. However, we recognize and credit reporters in our [Hall of Fame](https://github.com/velosig/scout/security/advisories) and may offer swag/credit for valid findings.

---

## Contact

**Security team:** security@velosig.com  
**PGP key:** Available on request (reply to security@ with "PGP" in subject)

---

## Attribution

This policy is inspired by the security policies of [Vercel](https://vercel.com/security), [Supabase](https://supabase.com/security), and the [OpenSSF Best Practices](https://www.bestpractices.dev/).