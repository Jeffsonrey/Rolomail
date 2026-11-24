# RoloMail

**A bilingual client relationship and order management platform for a workwear and uniform retailer.**

RoloMail helps a retail team keep business clients, products, estimates, and embroidery jobs in one place instead of scattered across personal inboxes. It was designed for L'Équipeur, a workwear and corporate uniform supplier on the South Shore of Montréal, and built as a college software engineering project.

---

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
- **Product catalog.** Add, edit, and remove products, and keep stock up to date.
- **Estimates and billing.** Totals are calculated from requested items and catalog prices. Payment is handled outside the application; invoices are tracked by status.
- **Embroidery tracking.** Jobs move forward through `PENDING`, `IN_PROGRESS`, and `COMPLETED`, so sales staff always know where a request stands.
- **Reviews.** Clients leave feedback, and administrators moderate it.
- **Account and role management.** Administrators create accounts and assign roles.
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

- Node.js and the Angular CLI
- A recent JDK (LTS) with Maven or Gradle
- PostgreSQL
- An Auth0 application for authentication

### Run locally

```bash
git clone https://github.com/Jeffsonrey/Rolomail.git
cd Rolomail
```

1. **Database.** Create a PostgreSQL database for the application.
2. **Configuration.** Provide the database connection and Auth0 settings through environment variables or an untracked local configuration file. Never commit credentials.
3. **Backend.** Start the Spring Boot application.
4. **Frontend.** Install dependencies and start the Angular development server:

   ```bash
   npm install
   ng serve
   ```

5. Open the address printed by the Angular server in your browser.

## Project status

RoloMail is an academic project and is under active development. Features and structure may change as the project evolves.

## License

No license has been specified for this repository yet. Until one is added, all rights are reserved by the authors.
