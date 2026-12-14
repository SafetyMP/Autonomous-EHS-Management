# Fictional EHS pilot Alpha: Can shift teams verify a repair without rebuilding the record?

> **Fictional planning example.** The site, dates, activities and figures are invented. This is not an anonymized customer case or evidence of measured results. Do not quote the figures as customer outcomes.

**Site / scope:** Single plant, Midwest US — incident → CAPA → closure evidence

**Illustrative observation window:** 2025-11-01 – 2026-02-28 (16 weeks)

## Assumed baseline

| Metric | Before |
|--------|--------|
| Median incident closeout (days) | 34 |
| CAPA cycle (days) | 52 |
| Audit prep hours (est.) | 120 / quarter |

## Proposed intervention

- **Assumed start:** 2025-11-15 on self-hosted Autonomous EHS (Apache 2.0, tenant Postgres)
- **Modules in the scenario:** Incidents, CAPA, approvals, audit trail export, contractor credentials
- **Assumed training:** 2 desk sessions (EHS + supervisors); field observation intake via **mobile web** (no native app). **Offline outbox** used only when tenant enabled `NEXT_PUBLIC_FIELD_OUTBOX=1`—see [offline-field-outbox.md](../workflows/offline-field-outbox.md).

## Illustrative targets (not results)

| Metric | Target | Illustrative change |
|--------|-------|-------|
| Median incident closeout | 19 days | −44% |
| CAPA cycle | 31 days | −40% |
| Audit prep hours | 68 / quarter | −43% |

## What the pilot would test

Compare matched corrective actions with the email/shared-tracker workflow. Time review and count packets sent back for missing field observations. Faster closeout is not a win if unsupported closures increase.

## Evidence to collect before making a claim

- Redacted command center and CAPA detail screenshots: `docs/case-studies/assets/` (placeholder — add on marketing approval)
- **Not legal advice:** metrics are illustrative pilot targets for GTM materials; validate with customer data before publication.
