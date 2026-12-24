# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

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
