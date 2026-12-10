# Fictional EHS pilot Gamma: Can the gate clear eligible contractors faster without weakening credential checks?

> **Fictional planning example.** The site, dates, activities and figures are invented. This is not an anonymized customer case or evidence of measured results. Do not quote the figures as customer outcomes.

**Site / scope:** One chemical processing site — contractor & visitor credential programme only

**Illustrative observation window:** 2025-09-01 – 2025-12-15 (15 weeks)

## Assumed baseline

| Metric | Before |
|--------|--------|
| Contractor onboarding days | 14 |
| Expired COI on site (spot checks) | ~8% of active vendors |
| Audit prep hours (contractor evidence) | 40 / quarter |

## Proposed intervention

- **Assumed start:** 2025-09-22 — `/dashboard/contractors` renewal queue + operational webhooks to Teams
- **Modules in the scenario:** External parties, credentials, reminders cron, operational webhooks
- **Assumed training:** Site admin + gate security; no full IMS cutover

## Illustrative targets (not results)

| Metric | Target | Illustrative change |
|--------|-------|-------|
| Contractor onboarding days | 6 | −57% |
| Expired COI on site | &lt;2% | −75% rel. |
| Audit prep hours | 18 / quarter | −55% |

## What the pilot would test

Compare the manual renewal list with a queue on comparable entry requests. Time onboarding and audit preparation, and count expired or unverifiable credentials at the gate. Faster entry is not a win if exception admission increases. The site retains gate authority.

## Evidence to collect before making a claim

- Contractor portfolio summary tiles on `/dashboard/contractors`
- **Not legal advice:** gate access policy remains customer-owned; product tracks evidence pointers only.
