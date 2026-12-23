<div align="center">

# DueDiligente

**Is this Colombian company healthy? Ask in plain language, get numbers cited to the filing.**

[![License: MIT](https://img.shields.io/badge/license-MIT-black)](LICENSE)

</div>

> 🗺️ **Planned.** Built on [sancocho](https://github.com/Andres-GP/sancocho), which already serves the financial statements this tool analyses.

## The problem

Before giving credit to a client or signing with a supplier, small businesses in Colombia want to know whether the other company is solvent. The data is public: Supersociedades publishes the audited statements of thousands of companies every year. But it ships as raw, long-format tables, so in practice people pay for each company report.

## What it will do

- **Ask in Spanish or English:** _"¿Está sana la empresa con NIT 900…?"_, _"Which logistics companies in Antioquia are most leveraged?"_
- **Answer with numbers you can check:** liquidity, leverage, margins and their trend, each one cited to the filing and line it came from.
- **Explain, don't just score:** a plain-language read of the risk signals, with the formulas shown.

## How it will work

- Retrieval over Supersociedades filings through `sancocho`, with hybrid search so exact names and NITs match.
- Deterministic ratio calculations in Python; the language model writes the explanation and never invents a number.
- An evaluation suite of questions with known answers, run on every pull request.

## Roadmap

- [ ] Ratio engine and company profile on top of `sancocho`
- [ ] Retrieval and cited answers
- [ ] Evaluation suite in CI
- [ ] Web app and MCP server

## License

[MIT](LICENSE)
