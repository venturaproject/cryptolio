# External API

Cryptolio exposes a Bearer-token API for ERP systems and other integrations.
An API integration belongs to exactly one Cryptolio user. Its requests are
executed as that owner; callers cannot choose an `ownerId` or access another
user's records.

Administrators manage integrations in **Administration → Users API**. When
creating one, select its owner and grant only the needed scopes. The client
secret is displayed once. Store it in the external application's secret manager.
Revoking an integration immediately removes its access and refresh tokens.

## Get tokens

Exchange the client credentials for a 15-minute access token and a refresh
token:

```http
POST /api/ext/auth/token
Content-Type: application/json

{"clientId":"cli_…","clientSecret":"…"}
```

The response contains `accessToken`, `refreshToken`, `tokenType` (`Bearer`),
`expiresIn`, and the granted `scopes`. Persist tokens securely; only their
SHA-256 hashes are stored by Cryptolio.

Refresh tokens are single-use and rotate when exchanged:

```http
POST /api/ext/auth/refresh
Content-Type: application/json

{"refreshToken":"…"}
```

Rotation preserves the original 30-day refresh expiry instead of extending it.
To revoke the active token pair:

```http
POST /api/ext/auth/revoke
Authorization: Bearer <accessToken>
```

## Resources and scopes

Send `Authorization: Bearer <accessToken>` with each request.

| Scope | Endpoints |
| --- | --- |
| `assets:read` | `GET /api/ext/assets`, `GET /api/ext/assets/prices?symbols=BTC,ETH` |
| `portfolio:read` | `GET /api/ext/portfolio/summary` |
| `operations:read` | `GET /api/ext/operations` |
| `operations:write` | `POST /api/ext/operations`, `PATCH /api/ext/operations/:id`, `DELETE /api/ext/operations/:id` |

Asset catalog and quote reads use the existing cached catalog and quote query.
Operation writes reuse Cryptolio's validated commands; request DTOs do not accept
an owner ID. A request missing its scope receives `403`; missing, expired, or
revoked credentials receive `401`.

Monetary values in these responses follow the owner's saved reference currency.
Responses include `currency` (`EUR` or `USD`) and `exchangeRate`; quote responses
also include `sourceCurrency: "EUR"` and `eurPrices` for the canonical source
values. Portfolio summary monetary fields are returned in `currency`, with the
original EUR snapshot under `eur`. Operation responses retain `*Eur` source
fields and also include converted `unitPrice`, `fee`, and `total` fields.
Operation write fields ending in `Eur` remain EUR-denominated.

The API is rate-limited. Clients should cache asset catalog responses and handle
`429` and temporary `503` responses with bounded backoff.

OAuth-based MCP access is a separate, user-authorized read-only integration.
See [mcp.md](mcp.md); MCP clients do not use these API client credentials.
