# Portfolio threshold notifications

Portfolio alerts are evaluated after refreshed asset quotes are stored. The
`AssetQuotesRefreshedEvent` starts the evaluation; when a user's return crosses
their configured percentage for the first time, the application publishes
`PortfolioGainThresholdCrossedEvent`. Separate CQRS event handlers persist the
in-app notification and, when explicitly enabled by that user, send an email.

The return is calculated as `(market value - invested cost) / invested cost`.
The default threshold is 5%; accepted values are 0.1–1000%. Alerts are emitted
on an upward crossing, not on every refresh while the portfolio remains above
the threshold. A later drop below and recross can generate another alert.

## SMTP configuration

Set these variables in `backend/.env` for native NestJS development, or provide
them through the deployment environment:

```dotenv
SMTP_HOST=
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM=
SMTP_FROM_NAME=Cryptolio
```

`backend/.env` is ignored by Git. Never commit SMTP credentials. Email alerts
are opt-in per user and unavailable in Settings until the SMTP host and sender
address and SMTP authentication are configured. Local Mailpit on port 1025 is
the only supported unauthenticated SMTP target. Port 587 uses STARTTLS; port
465 uses implicit TLS.

The development Compose override starts Mailpit. Application emails are
captured locally and can be inspected at `http://localhost:8025`; its SMTP
service is available to the backend at `mailpit:1025`. For a backend running
directly on the host, use `localhost:1025`.

Operation summaries can be sent from the Operations menu to the signed-in
user's email or to another address entered in the dialog. The server verifies
operation access before sending. A blank recipient falls back to the operation
owner's account address. The API response confirms that delivery was queued;
the shared Outbox worker sends it asynchronously. Failed attempts use the
configured bounded retry policy, and delivery is at-least-once if SMTP accepts a
message immediately before a worker crash. The worker uses a stable Message-ID
and records successful processing in the Inbox.
Authentication is enforced at the HTTP boundary; operation permissions are
enforced by the Operations application policy per action. The owner may download
their operation PDF or send its summary. An administrator may send an operation
email (including its optional PDF attachment), but may not use the PDF download
endpoint for another user's operation. Unrelated users are denied both actions;
missing and inaccessible operations return the same not-found result.
When the PDF option is selected, the backend generates the attachment from the
authorized, persisted operation. The download endpoint dispatches the same
read-only CQRS query and uses the same PDF generator, so the downloadable file
and email attachment are produced from the same server-side source. The client
sends only the recipient, attachment choice, and language; it cannot supply
operation values or document bytes.

Email delivery failures do not prevent the in-app notification from being
stored. They are logged without recipient addresses or SMTP credentials.

## Database rollout

Development uses TypeORM synchronization. Before deploying with production
schema synchronization disabled, apply
`backend/migrations/202612120001-notifications.sql` to the application database.
