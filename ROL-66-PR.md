# Feat(RM-CLI-05): Update company information

## Ticket

[ROL-66 — RM-CLI-05](https://champlainsaintlambert.atlassian.net/browse/ROL-66)

Branch: `feat/CLI/ROL-66_Update_company_info`. This file is the prepared PR description.

## What changed and why

Business Clients can open Company information from the navigation and update their company's contact name, email, phone and Canadian address. Saving displays the normalized details immediately and refreshes coordinates through the existing unit-aware geocoder. An unsuccessful lookup still saves contact details, clears stale coordinates and displays a warning.

`GET /api/clients/me/contact` and `PUT /api/clients/me/contact` resolve the company from the authenticated account. Clients cannot choose a company identifier, list other companies or use the staff update endpoints. The self-service request excludes company name, description, price level and approved credit; existing commercial terms are preserved under the database lock.

## System document alignment

- Milestone 1, UC-05: clients maintain their company contact details and address.
- Milestone 2, sections 3.2.12 and 4.3.1: own-company access, `PUT /clients/me/contact`, and coordinate lookup on save.
- Milestone 2, section 4.4.5: Client Management owns the contact information; client email remains unique (BR-14).
- English and French texts are provided. The existing company/contact columns support this feature, so no migration is needed.
- The branch starts from main with ROL-21 and ROL-87 merged.

## Type of change

- [x] Feature (new behaviour for a user)
- [ ] Bug fix
- [ ] Chore (setup, CI, config, dependencies)
- [ ] Documentation or tests only

## Parts touched

- [x] Frontend (Angular)
- [x] Backend (Spring Boot)
- [ ] Database (migration or schema change)
- [ ] CI / config

## How to test

1. Sign in as a Business Client linked to an existing company and open Company information.
2. Change the contact details and use a valid Canadian address containing a unit number. Save and reload. Confirm the saved details and the coordinate result or lookup warning.
3. Switch to French and confirm the form remains usable. A Business Client without a linked company receives instructions to contact an administrator.
4. Check that a Business Client cannot access `/clients`, another company's client record, people or pricing endpoints, or edit pricing and credit through the contact request.

## Validation

- Backend: JDK 21, `./mvnw.cmd -o verify` passed all 270 tests and the coverage gate.
- Frontend: `npm run test:ci` passed all 251 tests; line coverage 97.99%, branch coverage 90.20%.
- Frontend: `npm run build` passed. Existing product CSS size warnings remain.
- End-to-end: `updateCompanyInformation.spec.ts` passed on Desktop Chrome and Mobile Safari, including the language switch and reloaded saved values.
- Accessibility: the new page passed its axe audit with 26 checks and zero violations.
- Screenshots were captured and inspected in English and French. Running the browser scenario generates them under `e2e/test-results/` (ignored output, replaced by later runs).

## Author checklist

- [x] The acceptance criteria have automated coverage
- [x] API, persistence and security integration tests pass against PostgreSQL
- [x] Frontend unit tests and the browser scenario pass
- [x] No new secrets, configuration or migrations
- [ ] Pull request created and CI green
- [ ] Reviewed, demonstrated at the sprint review and merged

## Notes for the reviewer

Business-client contact edits do not change the person's login account email. Company name, description and commercial terms remain managed by staff. External Auth0 and geocoding services are replaced in automated tests. Jira remains In Progress until the normal review workflow is completed.
