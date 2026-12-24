# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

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
