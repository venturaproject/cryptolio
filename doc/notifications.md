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

Set these variables in the local `backend/.env` file for native NestJS
development, or provide them through the deployment environment:

```dotenv
SMTP_HOST=
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM=
SMTP_FROM_NAME=Cryptolio
```

`backend/.env` is ignored by Git. Never commit SMTP credentials. Email alerts
are opt-in per user and unavailable in Settings until the SMTP host, username,
password, and sender address are configured. Port 587 uses STARTTLS; port 465
uses implicit TLS.

Email delivery failures do not prevent the in-app notification from being
stored. They are logged without recipient addresses or SMTP credentials.

## Database rollout

Development uses TypeORM synchronization. Before deploying with production
schema synchronization disabled, apply
`backend/migrations/202612120001-notifications.sql` to the application database.
