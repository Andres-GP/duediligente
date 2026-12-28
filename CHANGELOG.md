# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.5.0] - 2026-12-27

### Added

- Insolvency risk: how many companies with similar figures entered insolvency in the next two years, with what raises and lowers it. Tested on three years the model had not seen, with 1,328 real cases (AUC 0.84, against 0.75 for Altman's Z″). The method and its limits are at `/metodo`.
- Open insolvency proceedings from Supersociedades' monthly list, shown first on the company page and refreshed every month.
- `/cartera`: check up to 50 clients or suppliers at once, see what changed since the last time and download the result. The list stays in the browser.
- `/sectores`: insolvencies, debt and margins by sector.
- Each company against its sector: liquidity, debt, margins, receivables and payables.
- The analyst knows about insolvency proceedings and risk.

### Security

- The model's weights are not in the repository. They come from `RISK_MODEL`; without it the app works and hides the score.

## [0.4.5] - 2026-12-25

### Fixed

- Adverse auditor opinions ("04. NEGATIVO") now raise an alert. They were ignored.
- When a company files the same year twice, the newest filing is used and the two are never mixed.
- Growth and "two years in a row" signals only compare consecutive years.
- Leverage is not shown over negative equity, and negative interest coverage is explained in words.
- The number check accepts figures from the question ("90 días") and negative figures.
- Follow-up questions work after a very long answer.
- A slow search no longer replaces the results of a newer one.
- Section links and the command palette work again when the URL already has that section.
- Company names keep legal forms in capitals ("S.C.A", "SAS").
- A clear message with a retry button when datos.gov.co does not answer.
- Headings in the analyst's answers are rendered instead of showing the marks.

## [0.4.4] - 2026-12-24

### Fixed

- Inputs inside a ringed box no longer show a second focus outline.

## [0.4.3] - 2026-12-24

### Fixed

- Footer credit no longer starts with a stray dot on mobile.

## [0.4.2] - 2026-12-24

### Added

- Footer credits the author, with a link to the portfolio.

## [0.4.1] - 2026-12-24

### Fixed

- The AI features showed as off on statically rendered pages: Turborepo's strict env mode hid `GEMINI_API_KEY` from the build. The build task now declares the env vars it reads.
- The Gemini API key is trimmed before use, so a stray newline from pasting it no longer breaks the request header.

## [0.4.0] - 2026-12-24

### Added

- Traces to a self-hosted Langfuse ([faro](https://github.com/Andres-GP/faro)) as OpenTelemetry spans, sent after the response, fail-open with a 3 second timeout.
- Tracer records wall-clock start times and, optionally, each prompt and reply.
- Guardrail result sent as a `grounded` score. Off unless `LANGFUSE_*` is set.

## [0.3.1] - 2026-12-24

### Fixed

- The analyst renders bold text and bullets instead of raw markdown.

## [0.3.0] - 2026-12-24

### Changed

- Dark command center redesign: graphite and lime, global cmd+k palette with recents and keyboard control, centered hero over the company galaxy.
