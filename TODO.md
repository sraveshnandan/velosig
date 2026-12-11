# Implementation Plan: Feature Access Table & Settings Overhaul

## Database Schema Updates
- [ ] Add `planTrialUntil`, `trialGrantedBy`, `preferences`, `apiKeys`, `connectedAccounts` to `users` table
- [ ] Add `faviconUrl`, `settings` to `businesses` table
- [ ] Create `businessMembers` table with roles (owner/admin/member)

## Core Libraries
- [ ] Create `lib/feature-flags.ts` with:
  - Feature access table (Free/Pro/Trial)
  - `canCreateBusiness(plan, currentCount)` function
  - `getEffectivePlan(user)` - handles trial logic
  - `isTrialActive(user)` - checks trial status

## API Endpoints
- [ ] `/api/user/profile` - GET/PATCH (name, avatar)
- [ ] `/api/user/usage` - GET current plan usage
- [ ] `/api/user/avatar` - POST avatar upload
- [ ] `/api/user/connected-accounts` - GET/DELETE connected accounts
- [ ] `/api/user/api-keys` - GET/POST/DELETE BYOK keys
- [ ] `/api/user/businesses` - GET list of user's businesses
- [ ] `/api/user/active-business` - POST switch active business
- [ ] `/api/businesses` - POST create business (with limit enforcement)
- [ ] `/api/businesses/[id]` - GET/PATCH business
- [ ] `/api/businesses/[id]/branding` - PATCH logo/favicon
- [ ] `/api/businesses/[id]/social-links` - PATCH social links
- [ ] `/api/businesses/[id]/team` - GET/POST team members
- [ ] `/api/businesses/[id]/team/[memberId]` - PATCH/DELETE member
- [ ] `/api/admin/cron/revoke-trials` - POST daily cron
- [ ] Admin endpoint: `grantProTrial` (approve pro trial)

## Settings Pages
- [ ] `/settings` - Tabbed interface:
  - Businesses tab (list, add, switch, delete)
  - Profile tab
  - Security tab
  - Appearance tab (theme toggle)
  - Connected Accounts tab
  - API Keys tab (BYOK)
  - Usage tab
  - Danger Zone
- [ ] `/settings/org?businessId=` - Org/Workspace settings:
  - General info
  - Branding (logo/favicon)
  - Social Links
  - Team management
  - Billing

## Sidebar & Feature Gating
- [ ] Update sidebar to use feature-flags.ts
- [ ] Add trial support (show "Pro (trial: Xd left)")
- [ ] Properly gate all features per table:
  - Deep search (Cloud Computer) → Pro/Trial only
  - Competitor tracking → Pro/Trial only
  - Scheduled runs → Pro/Trial only
  - Pipeline sync → Pro/Trial only
  - Slack/Discord/Telegram alerts → Pro/Trial only

## UI Fixes
- [ ] Add favicon metadata to `app/layout.tsx`
- [ ] Fix white screen issue (check CSS/theme loading)
- [ ] Ensure theme persistence works correctly

## Trial Logic
- [ ] `grantProTrial(userId, adminId)` - sets planTrialUntil = now + 7 days
- [ ] `revokeExpiredTrials()` - cron job
- [ ] Settings badge showing "Pro (trial: Xd left)"

## Verification
- [ ] Run `pnpm run verify` - all checks pass
- [ ] Test all new endpoints
- [ ] Test feature gating for Free/Pro/Trial users
- [ ] Test business limit enforcement