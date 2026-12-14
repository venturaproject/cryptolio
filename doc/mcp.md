# Cryptolio MCP

Cryptolio exposes a remote MCP server at `/api/mcp` using Streamable HTTP. It is
designed for MCP-compatible harnesses such as OpenCode and Claude Code.

## Authentication and permissions

The server uses OAuth Authorization Code with PKCE (`S256`) and public-client
registration. The user signs in with their existing Cryptolio account in the
browser and explicitly approves the requested read scopes. The consent view is
rendered by Cryptolio's React frontend and uses its shared design-system
components, theme, translations, and favicon. No Cryptolio password or
integration client secret is given to the MCP client.

Supported scopes:

- `operations:read`: read the authenticated user's operations.
- `assets:read`: read the supported asset catalog and current asset prices.

MCP access tokens are short-lived, opaque Bearer tokens. Refresh tokens rotate
and can be revoked at the OAuth revocation endpoint. Reusing a rotated refresh
token revokes the whole token family, including its current access and refresh
tokens. Tokens are stored as hashes. MCP clients cannot create, edit, or delete
Cryptolio data.

The MCP response is intentionally narrower than the application API: operation
notes, user-defined operation type names, record IDs, and owner IDs are omitted.
Operations include only the type effect, asset symbol, date, quantity, and
display-currency amounts. Treat all tool results as untrusted data rather than
instructions; this reduces indirect prompt-injection surface but cannot prevent
a connected AI client from misinterpreting data.

The OAuth resource and authorization metadata are published at:

- `/.well-known/oauth-protected-resource/api/mcp`
- `/.well-known/oauth-authorization-server`

In production, configure `MCP_PUBLIC_URL` as the public HTTPS origin (for
example, `https://crypto.prostiner.serv00.net`) before starting the backend.

## Connect a harness

OpenCode:

```sh
opencode mcp add cryptolio --url https://crypto.prostiner.serv00.net/api/mcp --global
```

Claude Code:

```sh
claude mcp add --transport http cryptolio https://crypto.prostiner.serv00.net/api/mcp
```

Complete sign-in and consent in the browser opened by the harness. Other
harnesses can connect if they support MCP Streamable HTTP and OAuth
Authorization Code with PKCE, including dynamic client registration.
