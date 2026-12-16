# RoloMail

**A bilingual client relationship and order management platform for a workwear and uniform retailer.**

RoloMail helps a retail team keep business clients, products, estimates, and embroidery jobs in one place instead of scattered across personal inboxes. It was designed for L'Équipeur, a workwear and corporate uniform supplier on the South Shore of Montréal, and built as a college software engineering project.

---

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Who uses it](#who-uses-it)
- [Technology](#technology)
- [Design approach](#design-approach)
- [Getting started](#getting-started)
- [Contributing](#contributing)
- [Roadmap](#roadmap)
- [Team](#team)
- [Project status](#project-status)
- [License](#license)

## Overview

Businesses such as construction companies and police stations buy workwear with very different requirements. When client details, requests, and conversations live in individual email accounts, they are hard to search, easy to lose, and impossible to share across a team.

RoloMail gives staff and clients a common platform where:

- client information is stored, organized, and searchable;
- clients describe what they need and follow their orders;
- sales staff prepare estimates from the product catalog;
- the embroidery team sees incoming jobs and reports their progress;
- feedback from clients is collected and moderated.

## Features

- **Client management.** Create and update client records, then group and find them using custom labels ("flairs") and filters.
- **Needs and orders.** Clients submit the products and customizations they need and track the order through its stages.
- **Product catalog.** Add, edit, activate, and deactivate products, with sizes, colours, and discounts.
- **Estimates and billing.** Totals are calculated from requested items and catalog prices. Payment is handled outside the application; invoices are tracked by status.
- **Embroidery tracking.** A `PENDING` job can move to `IN_PROGRESS` or directly to `COMPLETED`. An `IN_PROGRESS` job can only move to `COMPLETED`. Completed jobs cannot be reopened.
- **Reviews.** Clients leave feedback, and administrators moderate it.
- **Account and role management.** Administrators create accounts, assign roles, and deactivate accounts.
- **English and French.** The interface can be switched between both languages on every page.

## Who uses it

Access is role-based, with one role per user.

| Role | What they do |
| --- | --- |
| Guest | Requests an account, logs in, and switches language |
| Business Client | Maintains company details, submits needs, places and follows orders, leaves reviews |
| Sales Representative | Manages clients, catalog, estimates, and communication |
| Embroidery Employee | Views embroidery jobs and updates their status |
| Administrator | Manages accounts, roles, and client reviews |

Everyone signs in through a single login page, which redirects each user to the part of the application that matches their role.

## Technology

| Layer | Technology |
| --- | --- |
| Frontend | Angular |
| Backend | Spring Boot |
| Database | PostgreSQL |
| Authentication | Auth0 |
| Location lookup | Browser geolocation with OpenStreetMap Nominatim (Geoapify as fallback) |
| CI/CD | GitHub Actions |
| Hosting | DigitalOcean |

The system uses a three-tier architecture. Nearby pickup stores are listed from closest to furthest using the user's location or the address on file.

## Design approach

The domain was modelled with Domain-Driven Design and divided into eight bounded contexts, each owning one area of the business:

| Context | Responsibility |
| --- | --- |
| Identity & Access | Users, roles, authentication |
| Client Management | Client records, contact details, flairs |
| Communication | Messages with clients |
| Needs & Contract | Client needs, orders, estimates |
| Product Management | Catalog, prices, stock |
| Billing | Invoices and their status |
| Embroidery | Embroidery jobs and their status |
| Reviews | Client feedback and moderation |

Keeping these areas separate means unrelated business rules do not mix, which makes the system easier to understand, change, and extend.

## Getting started

### Prerequisites

- Docker Desktop (runs everything below)
- For running tests outside Docker: JDK 21 and Node.js 24 (no global Maven needed, the project has `./mvnw`)

### Run locally (one command)

```bash
git clone https://github.com/Jeffsonrey/Rolomail.git
cd Rolomail
cp .env.example .env
docker compose up
```

The first start downloads libraries and takes a few minutes. Then:

| What | Address |
| --- | --- |
| Web app (Angular) | http://localhost:4200 |
| API (Spring Boot) | http://localhost:8080 (health: `/actuator/health`) |
| Caught emails (Mailpit) | http://localhost:8025 |
| PostgreSQL | `localhost:5432`, user and password from `.env` |

Flyway creates the tables and the six stores when the server starts. `docker compose down -v` deletes the local database.

### Project layout

| Folder | Content |
| --- | --- |
| `backend/` | Spring Boot (Java 21, Maven). One package per area: `account`, `client`, `product`, `store`, `order`, `billing`, `embroidery`, `transfer`, `review`, `communication`, `statistics` |
| `backend/src/main/resources/db/migration/` | Flyway migrations (`V1__create_tables.sql`, ...). Never edit a merged migration, add a new one |
| `frontend/` | Angular 22. English source texts with translation keys (`i18n="@@home.title"`), French in `public/i18n/fr.json` |
| `e2e/` | Playwright end-to-end tests (desktop Chrome and mobile Safari) |
| `.github/workflows/ci.yml` | CI: builds, tests and coverage on every pull request and every push to `main` |

### Tests and coverage

```bash
cd backend && ./mvnw verify          # JUnit 5 + Mockito, report in target/site/jacoco/index.html
cd frontend && npm run test:ci       # Vitest, report in coverage/frontend/index.html
cd e2e && npm install && npx playwright install && npx playwright test
```

Backend and frontend builds fail under 80% line coverage. The backend tests need Docker running (Testcontainers starts a PostgreSQL).

For the company-information and client order-history browser tests against the real API and database, run `npx playwright test --config=playwright.company.config.ts` from `e2e/` with JDK 21 and Docker running. It starts an isolated backend on 8181, Angular on 4300, and a disposable PostgreSQL database. External Auth0 and geocoding services are replaced; client details, order history and contact GET/PUT requests reach the real backend. The order-history scenario covers English and French, empty history, unknown clients and table accessibility on desktop and mobile.

### Quality reports

Every CI run (pull request and push to `main`) puts the numbers in its **Summary** tab, gathered in the "Quality numbers" table, and the full reports in its **Artifacts**. They report only: a low score does not fail the run.
On a pull request the mutation tests only cover what changed; the full mutation scores come from the run on `main`, or from **Actions → CI → Run workflow** for a full run at any time.

| Report | In the CI | Run it locally |
| --- | --- | --- |
| Code quality (quality gate) | SonarQube Cloud dashboard, linked from the summary and shown on the pull request | - |
| Accessibility | axe table in the e2e job (all pages in `e2e/tests/accessibility/audited-pages.ts`), artifact `accessibility-axe`; Lighthouse for the public pages, artifact `accessibility-lighthouse` | `cd e2e && npx playwright test tests/accessibility --project="Desktop Chrome" && node scripts/a11y-summary.mjs` |
| Backend mutation score (PIT) | artifact `backend-mutation` | `cd backend && ./mvnw test-compile pitest:mutationCoverage`, then `target/pit-reports/index.html` |
| Frontend mutation score (Stryker) | artifact `frontend-mutation` | `cd frontend && npm run test:mutation`, then `reports/mutation/mutation.html` |

### Translations

Add `i18n="@@area.key"` to any text, run `npm run extract-i18n` in `frontend/` to update `src/locale/messages.json`, then add the French text with the same key to `public/i18n/fr.json`. A unit test fails if a French key is missing.

## Contributing

We work in two-week and one-week sprints, and every change is tracked by a Jira ticket in the `ROL` project.

**Branches.** One branch per ticket, named `<type>/<SERVICE>/<ROL-key>_Title`:

```
feat/ACC/ROL-12_Log_in
chore/OPS/ROL-23_Project_setup
```

**Commits.** Start with the type and the Jira key, then add the pull request number:

```
Feat(ROL-12): Added login page #55
```

**Pull requests.** One pull request per ticket. The title uses the story code:

```
Feat(RM-ACC-01): Log in
```

**Review.** At least one other team member reviews every pull request before it is merged, and the CI checks must pass. Nobody merges their own pull request without a review.

Service prefixes: `ACC` accounts, `CLI` clients, `PRD` products, `STO` stores, `ORD` orders, `BIL` billing, `EMB` embroidery, `TRF` transfers, `REV` reviews, `COM` communication, `STA` statistics, `OPS` operations.

## Roadmap

| Sprint | Dates | Focus |
| --- | --- | --- |
| 1 | Nov 27 to Dec 10, 2026 | Login, accounts, product catalog, clients, and the project foundation |
| 2 | Dec 11 to Dec 17, 2026 | Price levels, catalog browsing, needs sheets, and placing orders |
| 3 | Jan 13 to Jan 19, 2027 | MVP: estimates, invoices, embroidery jobs, and deployment with CI/CD |
| 4 | Jan 19 to Feb 1, 2027 | Order tracking, store transfers, reviews, and English and French |
| 5 | Feb 1 to Feb 15, 2027 | Dashboard, emails, polish, and the final release |

## Team

| Name | Role |
| --- | --- |
| Elias Larhdaf | Product Owner |
| Etienne Khalil | Scrum Master |
| Maxime Bergeron | Developer |
| Dennis Kanatselis | Developer |

Team 4, Champlain College Saint-Lambert, course 420-N52-LA (Final Project 1, Fall 2026).

## Project status

RoloMail is an academic project and is under active development. Features and structure may change as the project evolves.

## License

No license has been specified for this repository yet. Until one is added, all rights are reserved by the authors.
