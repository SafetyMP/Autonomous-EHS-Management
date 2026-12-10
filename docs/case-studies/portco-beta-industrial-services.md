# Fictional EHS pilot Beta: Can site updates reach the right incident team?

> **Fictional planning example.** The site, dates, activities and figures are invented. This is not an anonymized customer case or evidence of measured results. Do not quote the figures as customer outcomes.

**Site / scope:** Multi-site industrial services PortCo (3 plants) — HRIS sync + incident programme

**Illustrative observation window:** 2026-01-01 – 2026-04-30 (16 weeks)

## Assumed baseline

| Metric | Before |
|--------|--------|
| Median incident closeout (days) | 28 |
| CAPA cycle (days) | 45 |
| Contractor onboarding days (manual COI chase) | 12 |

## Proposed intervention

- **Assumed start:** 2026-01-20 with Workday → iPaaS → HRIS v2 inbound webhook
- **Modules in the scenario:** Incidents, observations, integrations event log, SCIM provisioning (staging)
- **Assumed training:** Plant EHS leads; IT operated connector mapping presets on `/dashboard/integrations`

## Illustrative targets (not results)

| Metric | Target | Illustrative change |
|--------|-------|-------|
| Median incident closeout | 17 days | −39% |
| CAPA cycle | 29 days | −36% |
| Contractor onboarding days | 7 | −42% |

## What the pilot would test

Compare the current roster import and manual routing checklist with a shadow connector run. Measure wrong-site routing per eligible update and correction time. Stop for any cross-site data exposure; test contractor onboarding separately rather than attributing it to roster sync.

## Evidence to collect before making a claim

- Capture a sanitized integration event export for review, including incorrectly routed records.
- **Not legal advice:** confirm HRIS/PII wording with counsel before external use.
