# Portfolio assistant

The authenticated portfolio assistant is a read-only application capability. Its
HTTP controller authenticates the session; application tools always derive the
owner from that server-side session and never accept an owner ID from the model
or browser. The model has no database access and cannot call write operations.

## Data tools

- `get_portfolio_summary`: aggregate portfolio values and up to 30 holdings,
  with the timestamp and availability of the cached quote snapshot.
- `list_operations`: up to 20 recent operations, optionally filtered by symbol.
  Returned data excludes free-text notes and internal identifiers. It exposes
  only the BUY/SELL effect; missing operation-type metadata is marked
  `TYPE_UNAVAILABLE`, never replaced by the private operation-type code.
- `get_asset_quotes`: currently cached quotes for up to 20 symbols, in EUR,
  including the quote update timestamp.
- `calculate_portfolio_scenario`: deterministic calculation from explicit
  per-asset percentage changes in the latest user message. It uses current
  cached holding values, leaves unspecified holdings unchanged, and returns the
  quote timestamp. It is a hypothetical sensitivity scenario, not a forecast.

Historical operation prices are described as recorded operation data, not as
current prices. The assistant must disclose missing/stale data, must not invent
quotes or future returns. It may discuss hypothetical scenarios if it labels
assumptions, horizon and uncertainty; it must not present them as facts,
probabilities, or expected returns and must not provide buy/sell
recommendations. The current tools provide cached quotes and recorded
operations, not a market-price history series, so unsupported quantitative
forecasts must be declined or kept qualitative.

Scenario arithmetic is performed by Cryptolio, not by the model. The backend
accepts only asset/percentage pairs found in the latest user message and returns
the quote timestamp and the unchanged-holdings assumption with the result. If
the inputs cannot be verified or current holding values are unavailable, the
tool returns an unavailable reason instead of estimating.

## Provider configuration

The backend uses an OpenAI-compatible chat-completions API. Configure all three
settings together in the backend environment:

```dotenv
AI_CHAT_BASE_URL=
AI_CHAT_API_KEY=
AI_CHAT_MODEL=
```

For example, the base URL may be Groq's
`https://api.groq.com/openai/v1` or NVIDIA NIM's
`https://integrate.api.nvidia.com/v1`; select a model enabled for the account
that supports tool/function calling. An empty configuration disables the
assistant. Partial configuration prevents the backend from starting, and
production requires an HTTPS base URL.

Keep the API key only in the backend's protected environment file. Do not copy
keys from another project's `.env.docker`, commit them, pass them to Vite, or
return them from an API. Review the selected provider's data-processing and
retention terms before enabling the feature: requested portfolio and quote data
is sent to that provider.

## Request and retention limits

The UI displays a provider-data notice without requiring a separate checkbox.
Before provider calls, Cryptolio pseudonymizes recognized asset
symbols with per-request aliases, rounds operation dates to month precision and
quote timestamps to the hour, and redacts common email, phone, URL, UUID, and
wallet-address patterns from conversation text. Tool context already excludes
notes and internal IDs. Amounts, quantities, operation type, and other text
still need to be shared for useful answers; these measures are minimization and
pseudonymization, not irreversible anonymization. Redaction is pattern-based
and cannot guarantee removal of names or every identifying detail. Requests
are limited to eight per minute per source IP, 12 recent turns, 2,000
characters per turn, 24 KiB total UTF-8 conversation content, and six tool
calls per answer. Each provider request times out after 25 seconds; one chat
request can make up to four sequential model requests. Generated answers are
bounded. Cryptolio does not persist conversations or provider responses.
The browser keeps only the current page's recent turns in memory.
The “new conversation” action clears those in-memory turns and the draft; it
does not delete provider-side records, which are governed by the provider's
retention terms.

The assistant rate limit is currently network-IP based, not per authenticated
account. For deployments where many users may share an IP or users may access
from multiple IPs, add an account-scoped shared limiter as a separate control.

All tools are read-only and use existing CQRS queries through a backend adapter.
The system prompt treats tool output as untrusted data. These controls limit the
assistant's authority but cannot guarantee that generated explanations are
correct.
