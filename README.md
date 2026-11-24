RoloMail

A bilingual client relationship and order management system for L'Équipeur, a workwear and corporate uniform retailer on the South Shore of Montréal.

RoloMail was developed as the External Client Project (ECP) for the Fall 2026 term at Champlain College Saint-Lambert, under the supervision of Prof. Bahman Zamani.

Table of Contents
Background
Objectives
System Users
Core Features
Architecture and Technology Stack
Domain Model
Design Decisions and Scope
Getting Started
Project Documentation
Team
Use of AI Tools
Acknowledgements
Background

L'Équipeur (South Shore franchise) supplies workwear and uniforms to businesses such as construction companies and police stations, whose needs differ considerably. Until now, the franchise has had no dedicated contact management application. Client information lives in employees' personal email accounts, where it is mixed with unrelated messages, is difficult to filter by client needs, and has occasionally been lost when a computer failed.

RoloMail replaces this scattered arrangement with a single, centralized platform that employees across the franchise's locations can share.

Objectives
Organize client information outside of general-purpose email, with reliable storage and easy retrieval.
Improve communication by reducing repetitive emailing while keeping messages personalized.
Simplify needs and billing so that representatives can identify what a client requires, prepare estimates, and calculate order totals.
Streamline internal workflow between sales representatives and the embroidery department.
Strengthen client relationships by recording needs, preferences, previous interactions, and feedback.
System Users

RoloMail uses role-based access, with one role per user.

Role	Responsibilities
Guest	Not signed in. May request an account, log in, and switch language.
Business Client	Maintains company information, submits needs, places and follows orders, and leaves reviews.
Sales Representative	Manages clients, the product catalog, estimates and billing totals, and client communication.
Embroidery Employee	Views incoming embroidery jobs and updates their status.
Administrator	Manages employee accounts, roles, permissions, and client reviews.
Core Features
Client management: create, search, and update client records; organize clients with flairs (custom labels) and filters.
Client needs: clients describe the products and customizations they require through a needs sheet.
Product catalog: sales representatives add, edit, and remove products and track stock.
Estimates and billing: estimates are built from the client's needs and the catalog prices. Payment itself happens outside the application.
Embroidery tracking: jobs move forward through the statuses PENDING, IN_PROGRESS, and COMPLETED, so sales staff can follow progress.
Reviews: clients submit feedback, which administrators moderate.
Account management: administrators create accounts and assign roles.
Bilingual interface: English and French, with a language switch available on every page.
Architecture and Technology Stack
Layer	Technology
Frontend	Angular
Backend	Spring Boot
Database	PostgreSQL
Authentication	Auth0 (single shared login page that redirects by role)
Location lookup	Browser geolocation with OpenStreetMap Nominatim (Geoapify as a fallback)
CI/CD	GitHub Actions
Hosting	DigitalOcean

The system follows a three-tier architecture, documented with C4 diagrams at levels 1 to 3 in the project report.

Domain Model

The domain was designed using Domain-Driven Design. Eight bounded contexts group the model by responsibility:

Identity & Access
Client Management
Communication
Billing
Reviews
Embroidery
Needs & Contract
Product Management

Separating these contexts keeps unrelated business rules apart and makes the model easier to maintain and extend. For example, Billing builds on estimates produced in Needs & Contract, and relies on Client Management for client details.

Design Decisions and Scope
RoloMail has no public homepage. Clients receive a link directly from their sales representative.
Payment is not processed by the system. Invoices are tracked by status, and payment is handled manually.
The development team does not have access to L'Équipeur's product database, so the catalog is populated from items listed on the client's public website.
Use cases are numbered only at the main level; included and extending sub-use cases are left unnumbered.
Getting Started

Note: this section describes the intended setup for the stack above. Adjust the paths and commands to match the repository's actual structure before publishing.

Prerequisites
Node.js and the Angular CLI
JDK (a recent LTS release) and Maven or Gradle
PostgreSQL
An Auth0 tenant with an application configured for the project
Running locally
bash
# 1. Clone the repository
git clone https://github.com/Jeffsonrey/Rolomail.git
cd Rolomail

# 2. Backend (Spring Boot)
#    Configure the database and Auth0 settings, then start the API.

# 3. Frontend (Angular)
#    Install dependencies and start the development server.
npm install
ng serve

Database credentials and Auth0 keys should be supplied through environment variables or a local, untracked configuration file. They must never be committed to the repository.

Project Documentation

The full analysis and design work is maintained in the team's project reports. These include:

Statement of scope, problem, business goals, personas, and product vision
Use case diagram and fully developed use cases (FDUC)
C4 diagrams (levels 1 to 3)
DDD domain model with bounded contexts
System sequence diagrams and Figma user interface flows for each owned use case
Team

Team 4, Champlain College Saint-Lambert.

Member	Owned use case
Etienne Khalil	Manage Clients
Maxime Bergeron	Manage Billing
Elias Larhdaf	Manage Embroidery
Dennis Kanatselis	Manage Products

Client: Mathieu Atallah, Manager, L'Équipeur (South Shore franchise)
Instructor: Bahman Zamani

Use of AI Tools

In line with course requirements, the team used Claude and ChatGPT for research, brainstorming, and help with drafting diagrams in PlantUML. All AI-assisted material was reviewed by team members.

Acknowledgements

We thank Mathieu Atallah and the L'Équipeur team for their time and feedback throughout the project, and Prof. Bahman Zamani for his guidance.

This project was produced for academic purposes as part of a college course.
