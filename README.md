# Retorna: Recurring Service Management Platform

[![Python 3.13](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI 0.165.0](https://img.shields.io/badge/FastAPI-0.165.0-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js 16.4.6](https://img.shields.io/badge/Next.js-16.4.6-black?logo=next.js)](https://nextjs.org/)
[![TypeScript 5.9.3](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![Cloudflare R2](https://img.shields.io/badge/Cloudflare%20R2-Private%20Storage-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/r2/)
[![Docker CI](https://github.com/cauafsantosdev/retorna/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/cauafsantosdev/retorna/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Live Application:** [retorna.cauafsantos.dev](https://retorna.cauafsantos.dev)

---

## Product Overview

Retorna is a functional academic prototype and a proof of concept for a B2B SaaS platform for repair shops, technical service providers, and maintenance teams. It grew out of a university project on business planning and the economic and financial feasibility of a software proposal. The interface is in Brazilian Portuguese.

Retorna connects today's service to the next maintenance opportunity. Staff register the customer and equipment, prepare a quotation, and turn it into a work order. The customer can approve the quotation and follow progress in a separate portal. When the team completes the service, it can schedule the next maintenance visit and turn that reminder into a new work order with links to the previous service.

The prototype runs this cycle with persistent data, server-enforced business rules, authenticated sessions, role-based authorization, and private object storage. The public deployment runs the demonstration with synthetic data. For hands-on access, use the [local demo](#how-to-run).

---

## Demo

Real Chromium captures from the local demonstration environment, using synthetic records.

[![Operations dashboard viewed by an administrator](docs/screenshots/operations-dashboard.webp)](docs/screenshots/operations-dashboard.webp)

| Work order details | Configurable workflow editor |
| --- | --- |
| [![Work order overview and quotation status](docs/screenshots/work-order-details.webp)](docs/screenshots/work-order-details.webp) | [![Workflow editor with ordered stages and customer visibility controls](docs/screenshots/workflow-editor.webp)](docs/screenshots/workflow-editor.webp) |
| **Technical checklist** | **Photographic evidence** |
| [![Technical checklist with required and optional verification items](docs/screenshots/technical-checklist.webp)](docs/screenshots/technical-checklist.webp) | [![Evidence gallery showing private and customer-shared attachments](docs/screenshots/photographic-evidence.webp)](docs/screenshots/photographic-evidence.webp) |

<table>
  <thead>
    <tr><th>Recurring maintenance schedule</th><th>Mobile customer portal</th></tr>
  </thead>
  <tbody>
    <tr>
      <td valign="top"><a href="docs/screenshots/maintenance-schedule.webp"><img src="docs/screenshots/maintenance-schedule.webp" alt="Maintenance schedule with due dates and filters" width="620"></a></td>
      <td valign="top"><a href="docs/screenshots/mobile-customer-portal.webp"><img src="docs/screenshots/mobile-customer-portal.webp" alt="Mobile customer portal showing status and quotation approval" width="230"></a></td>
    </tr>
  </tbody>
</table>

---

## Key Features

- **Customers, equipment, and service catalog.** Manage linked records, look up previous visits, and build quotations from services, parts, and materials. Catalog changes leave issued descriptions and prices intact.
- **Work orders and configurable workflows.** Reorder stages by drag and drop or with keyboard-accessible controls. Each order stores its own workflow snapshot and transition history. Starting, completing, and canceling a service are explicit actions.
- **Technical checklists and evidence.** Apply reusable service-specific checklist templates and capture verification details, photos, or PDF attachments. Required checks gate completion. Attachments begin private and can be shared individually through the order's portal.
- **Role-based access and customer tracking.** The server enforces administrator, attendant, and technician permissions. Customers use expiring, revocable links scoped to one order to view selected updates and evidence and approve or reject a specific quotation version.
- **Recurring maintenance and reactivation.** Schedule a follow-up at handover, identify overdue returns and inactive customers, and convert a planned visit into a new work order while retaining its history.
- **Operational dashboard.** Review order status, completed service revenue, average ticket, and estimated maintenance opportunities from persisted records. The forecast represents potential return visits.
- **Responsive interfaces and simulated integrations.** The workspace and customer portal adapt to desktop and mobile. WhatsApp, email, and fiscal actions create explicitly labeled local simulation records.

---

## System Architecture

![Retorna runtime architecture showing browsers, Caddy, Next.js, FastAPI, PostgreSQL, local file storage, and Cloudflare R2](docs/architecture.svg)

Caddy terminates HTTPS on a Docker-based VPS and serves both interfaces and the API under one origin. It forwards pages to standalone Next.js and preserves the `/api/v1` prefix for FastAPI. Next.js also calls FastAPI over the private Docker edge network for server-side rendering. The application containers have no published host ports.

FastAPI owns authorization, domain rules, and transactions. It is the only Retorna service on the VPS data network, where it connects to a dedicated database in the shared PostgreSQL service. PostgreSQL stores the business records and attachment metadata. FastAPI authorizes each file request before streaming bytes from a private Cloudflare R2 bucket over its S3-compatible API.

Local Docker Compose replaces Caddy with a Next.js rewrite, publishes the frontend on loopback, and runs PostgreSQL with a persistent volume. Evidence uses a separate local filesystem volume through the same storage interface. [Infrastructure notes](docs/INFRASTRUCTURE.md)

---

## Agentic Software Engineering Workflow

Retorna was built with substantial assistance from OpenAI Codex through a specification-driven engineering process. The project owner defined the product requirements and prototype scope, and versioned repository instructions guided the agent across sessions. The application itself uses conventional application code and runs without LLMs.

1. **Define the work.** The functional specification and roadmap set the scope, acceptance criteria, and checkpoints for ten incremental stages, from the Docker foundation to release preparation. [Specification](docs/SPECIFICATION.md) · [Implementation roadmap](docs/IMPLEMENTATION.md) · [Stage prompts](prompts/)
2. **Implement in stages.** Codex used `AGENTS.md` for persistent architectural, security, and testing instructions. The staged prompts guided changes across the API, data model, and interface. Atomic Git commits recorded the delivered stages and their validation checkpoints. [Repository instructions](AGENTS.md)
3. **Validate the implementation.** The automated suite exercised the API and browser flows. Codex also carried out a dedicated functional, visual, and security audit, with findings, corrections, and verification limits recorded in P09. [Audit record](docs/IMPLEMENTATION.md#p09--29-de-novembro-de-2026)
4. **Operate the public demo.** The human operator managed infrastructure provisioning, credentials, and deployment authorization. Codex prepared the release automation and runbook, and GitHub Actions ran CI, published the images, and executed the approved deployment. [Deployment guide](docs/DEPLOYMENT.md) · [Recorded release](https://github.com/cauafsantosdev/retorna/actions/runs/46344666665)

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Web | Next.js 16.4.6 App Router, React 19, TypeScript 5.9.3, Tailwind CSS, shadcn/ui components, dnd-kit, Recharts |
| API | Python 3.13, FastAPI 0.165.0, Pydantic, SQLAlchemy, Alembic, uv |
| Data and storage | PostgreSQL 17, local filesystem volumes, Cloudflare R2 through boto3 |
| Testing | pytest with PostgreSQL, Playwright with Chromium, Ruff, mypy, ESLint, Prettier |
| Delivery | Docker Compose, Caddy, GitHub Actions, GitHub Container Registry |

Runtime versions and exact dependency resolutions are recorded in the Dockerfiles, manifests, and lockfiles.

---

## Testing and Validation

The [P09 audit](docs/IMPLEMENTATION.md#p09--29-de-novembro-de-2026) and [P10 validation](docs/IMPLEMENTATION.md#p10--29-de-novembro-de-2026) record the following results:

| Area | Recorded evidence |
| --- | --- |
| Backend | 49 passing pytest tests, a clean migration to the current revision, and no schema differences reported by `alembic check`. |
| Browser | 26 passing Playwright test cases across six Chromium viewport sizes from 360 to 1920 px. Four viewport combinations were intentionally skipped for a registration scenario assigned to desktop and 390 px. |
| Visual | 75 screenshots inspected in P09, with page width, keyboard focus, and responsive reflow checked. The complete service cycle ran at desktop and 390 px. |
| Build and demo | Lint, formatting, type checks, Docker builds, an idempotent demonstration seed, and offline startup after building the images. |
| Release and recovery | An isolated TLS smoke test, PostgreSQL backup and restore, and rollback between image revisions. The rehearsal also confirmed that rollback rejects an incompatible database revision. |

The counts describe recorded runs. Security verification had defined limits, including Chromium touch emulation, per-process rate limits, and a stubbed S3 adapter in local tests. [Audit limits](docs/IMPLEMENTATION.md#p09--29-de-novembro-de-2026) · [Docker CI run](https://github.com/cauafsantosdev/retorna/actions/runs/46338246448)

---

## Deployment

Docker CI runs on pull requests and pushes to `main`. A separate, manually triggered release requires successful CI for the same commit SHA. It builds and publishes the frontend and backend runtime images to GitHub Container Registry (GHCR) under that SHA. The operator can opt into an SSH deployment from Actions or apply the published release from an authorized workstation.

```mermaid
flowchart LR
    CI["GitHub Actions<br/>Docker CI on main"] -->|"CI passed for the SHA"| Release["Manual release workflow"]
    Release -->|"Publish images by SHA"| GHCR["GHCR"]
    Release -.->|"Optional SSH deploy"| VPS["Docker Compose on VPS"]
    GHCR -->|"Pull runtime images"| VPS
```

The deploy procedure includes a database backup, a one-off Alembic migration, and health checks. The rollback procedure checks database compatibility before switching images. The public demo runs on a VPS with R2. The AWS design in the academic proposal describes the planned commercial architecture. [Deployment runbook](docs/DEPLOYMENT.md) · [Successful release run](https://github.com/cauafsantosdev/retorna/actions/runs/46344666665)

---

## Project Structure

```text
backend/             FastAPI domains, database migrations, and pytest tests
frontend/            Next.js workspace and portal, components, and Playwright tests
docs/                Specification, validation record, guides, and visual assets
prompts/             Ten versioned implementation and audit prompts
deploy/              Caddy configuration example
scripts/             Local test and demo tools, release scripts, and health checks
.github/workflows/   Docker CI and manually triggered release
```

---

## How to Run

Use Git, Make, Docker Engine, and Docker Compose 2.24.4 or newer. The first build downloads images and dependencies. Run the following from the repository root.

```sh
make up
make seed
make health
```

Choose a local password when prompted by the seed, then open [localhost:3000](http://localhost:3000/) and select **Acessar demonstração**. The development guide lists the fictional login names, configuration options, and test commands. An offline demo and a short walkthrough are also available. [Development guide](docs/DEVELOPMENT.md) · [Demo guide](docs/DEMO.md)

---

## Documentation

| Document | Contents |
| --- | --- |
| [Development](docs/DEVELOPMENT.md) | Docker, configuration, seed, commands, and tests |
| [API](docs/API.md) | Endpoints, permissions, sessions, CSRF, and domain contracts |
| [Demo](docs/DEMO.md) | Offline setup, presentation walkthrough, and manual checks |
| [Specification](docs/SPECIFICATION.md) | Functional scope and acceptance criteria |
| [Implementation](docs/IMPLEMENTATION.md) | Stage history, decisions, audit matrix, and release rehearsal |
| [Infrastructure](docs/INFRASTRUCTURE.md) | Network boundaries, storage, and hosting design |
| [Deployment](docs/DEPLOYMENT.md) | Operator runbook for releases, verification, backups, and rollback |

---

## Project Scope and Limitations

The prototype is scoped to one fictional company. Commercial multi-tenant onboarding, subscription billing, live messaging, and live fiscal issuance are outside the demonstration scope. Dashboard figures describe the fictional service business. The public deployment demonstrates that the software can serve the intended workflow over HTTPS. Commercial readiness requires customer validation, production load testing, and recovery procedures verified against the live environment.

---

## License

This project is licensed under the MIT License. See the `LICENSE` file for details.

---

## Contact

Cauã Santos – [LinkedIn Profile](https://www.linkedin.com/in/cauafsantosdev/) – cauafsantosdev@gmail.com

Project Link: [https://github.com/cauafsantosdev/retorna](https://github.com/cauafsantosdev/retorna)
