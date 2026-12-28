<div align="center">

# DueDiligente

**Is this Colombian company healthy? Ask in plain language, get numbers cited to the filing.**

[![CI](https://github.com/Andres-GP/duediligente/actions/workflows/ci.yml/badge.svg)](https://github.com/Andres-GP/duediligente/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-black)](LICENSE)

**[Try it → duediligente.vercel.app](https://duediligente.vercel.app)** · [Bavaria's report](https://duediligente.vercel.app/empresa/860005224)

[En español](#en-español) · [How it works](#how-it-works) · [Evaluation](#evaluation)

</div>

## The problem

Before giving 90 days of credit to a client or signing with a supplier, small businesses in Colombia want to know whether the other company is solvent. The data is public: Supersociedades publishes the financial statements of about 44,000 companies every year. But it ships as raw, long-format tables with broken accents, so in practice people pay per company report.

## What it does

- **Search** 44,499 companies by name, NIT, sector in plain words ("logística en Antioquia") or city. Typos are fine.
- **Company report**: revenue, profit, assets and equity, 14 ratios with their formulas, a six-year trend and plain risk signals, each figure linked to its filing (_radicado_).
- **Insolvency risk**, tested on real cases: how many companies with similar figures entered insolvency in the next two years, and why. Open proceedings come first.
- **Check your whole client list**: paste up to 50 NITs at [`/cartera`](https://duediligente.vercel.app/cartera) and see who is insolvent or at risk, and what changed since last time.
- **Sectors**: which ones have the most insolvencies, and how a company compares with its own.
- **Ask the analyst**: _"¿Le darías crédito a 90 días a esta empresa?"_, _"Compara la liquidez de 3 empresas de logística en Antioquia"_. The answer cites the filing behind every number.

## How it works

```
apps/web          Next.js app: search, company reports, the analyst chat
packages/core     Data client, year-end filings, ratios, risk signals, hybrid search. No AI.
packages/ai       Provider layer, embeddings, the agent, guardrails, LLM-as-judge
packages/evals    Retrieval gate on the real index, answer evaluation on live filings
```

| Piece                     | What it does                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hybrid retrieval**      | BM25 over name, sector and business description, typo-tolerant, fused by Reciprocal Rank Fusion with a semantic ranking from **CIIU sector embeddings** (`gemini-embedding-001`, 256 dims). "Mensajería" finds "transporte de carga" though they share no word. Places in the query become filters; exact and prefix name matches go first; a NIT wins outright. |
| **Deterministic numbers** | Ratios, growth and signals are plain TypeScript with fixed, documented thresholds. The model never computes.                                                                                                                                                                                                                                                     |
| **Tool-using agent**      | Three tools: `search_companies`, `company_report`, `compare_companies`. Tools run in parallel; follow-up questions keep context.                                                                                                                                                                                                                                 |
| **Number guardrail**      | Every figure in the answer must appear in a tool result. Colombian formats like `13.553.691.762` and `13,55` are parsed.                                                                                                                                                                                                                                         |
| **Citation guardrail**    | Every _radicado_ the answer cites must exist in what the tools returned. Violations go back to the model once; if they persist, the UI flags the answer.                                                                                                                                                                                                         |
| **Data quality**          | The source stores accented letters as U+FFFD. Suffix rules plus a word list restore them ("Fabricaci�n" → "Fabricación"). Amounts are reported in thousands of pesos and shown in pesos.                                                                                                                                                                         |
| **Free to run**           | Gemini free tier, datos.gov.co open data, Vercel hobby. Filings are cached; API routes are validated and rate-limited.                                                                                                                                                                                                                                           |
| **Observability**         | Each answer shows the tools used, model calls, tokens, latency and cost.                                                                                                                                                                                                                                                                                         |

## Evaluation

| Suite           | What it measures                                                                                                                                                                                   | When                                                |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Retrieval gate  | Recall@1/@5 and MRR on 1,000 queries generated from the real index (exact, casual, typo, NIT, partial), plus sector precision@5                                                                    | Every push; fails CI on regression                  |
| Hybrid ablation | Sector precision@5, lexical only vs. hybrid                                                                                                                                                        | On demand ([AI evals](.github/workflows/evals.yml)) |
| Answers         | Correct figure, correct citation, guardrail pass rate, and an **LLM judge** for faithfulness to the evidence, answering the question and clarity. Ground truth is computed from the filing itself. | On demand                                           |

Latest retrieval run on 44,499 companies ([report](packages/evals/reports/retrieval.md)):

| Query style                    | Recall@1 | Recall@5 |
| ------------------------------ | -------- | -------- |
| Exact name                     | 100%     | 100%     |
| Casual name ("mundo organico") | 100%     | 100%     |
| One typo                       | 92.5%    | 95.5%    |
| NIT with check digit           | 100%     | 100%     |
| First two words only           | 84.5%    | 89.5%    |

The first run scored 84.5% on exact names. The eval exposed three bugs: city names split on hyphens ("LA-JAGUA" became a filter for "LA"), names made of stopwords, and no exact-name boost. All three are fixed and covered by tests.

```bash
pnpm --filter @duediligente/evals eval:retrieval
GEMINI_API_KEY=... pnpm --filter @duediligente/evals eval:answers
```

## Insolvency model

Supersociedades publishes the balance sheets and, every month, the list of companies in insolvency.
Joining 47 of those lists with every year-end filing gives a labelled history: which companies went
insolvent, and what their figures looked like before.

| Filings of | Companies | Insolvent in 2 years | AUC, this model | AUC, Altman Z″ |
| ---------- | --------- | -------------------- | --------------- | -------------- |
| 2021       | 27,073    | 343                  | 0.828           | 0.749          |
| 2022       | 29,066    | 459                  | 0.836           | 0.742          |
| 2023       | 29,316    | 526                  | 0.851           | 0.751          |

Each year is scored by a model trained only on outcomes known before it. Filings submitted late are
left out, so the figures were public before the outcome. The riskiest 10% holds 51% of the cases.

It is a scorecard: 15 indicators, each split in ranges that add or remove points, so every score can
be explained. Boosted trees scored about 0.02 higher and could not say why.

The code that scores is in [`risk.ts`](packages/core/src/risk.ts). The trained weights and the
labelled dataset are not part of this repository; set `RISK_MODEL` to use your own.

## Observability

Each question to the analyst becomes one trace in a self-hosted
[Langfuse](https://langfuse.com) on Oracle Cloud's free tier
([faro](https://github.com/Andres-GP/faro)): the agent span, every model call
with tokens and latency, each tool call with its arguments, and a `grounded`
score from the guardrail. It goes out as OpenTelemetry spans after the response
is sent, with a 3 second timeout, so a slow or missing Langfuse never touches a
request.

Set `LANGFUSE_BASE_URL`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` and
`LANGFUSE_PROJECT_ID` to turn it on. Without them nothing is sent.

## Data

- Financial statements: Supersociedades on datos.gov.co, datasets `pfdp-zks5` (balance sheet), `prwj-nzxa` (income) and `ctcp-462n` (cash flow), read live.
- Company index: built from cover pages (`6hqw-m3dm`) and refreshed monthly by a [workflow](.github/workflows/data.yml) that opens a pull request, so new data goes through the retrieval gate like code.
- Individual and separate statements are preferred over consolidated ones. Only year-end filings are used.

The Python side of this data lives in [sancocho](https://github.com/Andres-GP/sancocho), including an MCP server for AI assistants.

## Development

Requires Node 22 and pnpm.

```bash
pnpm install
pnpm dev          # http://localhost:3000 (GEMINI_API_KEY optional, see apps/web/.env.example)
pnpm test
pnpm lint && pnpm typecheck && pnpm build
pnpm --filter @duediligente/core index                       # rebuild the company index
GEMINI_API_KEY=... pnpm --filter @duediligente/core embed    # sector embeddings
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch model and commit conventions.

## En español

**DueDiligente** te dice si una empresa colombiana está sana antes de darle crédito o firmar con ella. Busca entre las 44.499 sociedades que reportan a Supersociedades, mira su liquidez, deuda, márgenes y señales de riesgo, y pregúntale a un analista con IA que cita el radicado de cada cifra. Gratis y de código abierto.

> Información de estados financieros públicos. No es una calificación de crédito ni asesoría financiera.

## License

[MIT](LICENSE)
