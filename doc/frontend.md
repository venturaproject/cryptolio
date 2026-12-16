# Frontend

> These rules are based on the reusable frontend patterns in
> `../../tenders/doc/frontend.md` and the Tenders UI. Reuse those patterns where
> they apply; do not invent a new layout or visual language.

## Stack and entrypoints

Cryptolio is a TypeScript React single-page application built with Vite. Use
pnpm, Tailwind CSS, Radix UI primitives, the shadcn/ui component pattern,
TanStack Query for server state, and TanStack Table for data tables.

```text
frontend/src/
├── main.tsx                     React entrypoint and shared providers
├── app/                         application shell, routing, and page composition
├── pages/                       route-level screens, grouped by feature
│   ├── admin/
│   ├── assets/
│   ├── auth/
│   ├── dashboard/
│   ├── operations/
│   ├── settings/
│   └── mcp/
├── components/
│   ├── ui/                      reusable shadcn-style primitives
│   ├── layout/                  shared application chrome
│   └── <feature>/               cohesive feature-level UI
├── hooks/                       reusable state and behavior, grouped by concern
├── i18n/                        translations and language context
└── lib/                         shared utilities
```

Keep UI primitives reusable and in `components/ui`; keep feature-specific
presentation and behavior with the relevant feature. Do not copy Tenders domain
features that have no Cryptolio equivalent.

## Architecture and responsibilities

- `app/` owns the application shell, top-level routing/navigation, and
  coordination between pages. Keep it focused on composition; do not let it
  become the home for large page trees, feature workflows, or domain logic.
- `pages/<feature>/` owns route-level screens and page composition. Pages may
  connect feature components and receive data/actions through typed props, but
  should not duplicate shared workflows.
- `components/<feature>/` owns cohesive, reusable UI within a feature. Put
  generic design primitives in `components/ui/`, not feature-specific controls.
- `hooks/` owns reusable stateful behavior and feature workflows. Keep hooks
  focused on one concern, expose a clear typed API, and keep presentation markup
  in pages/components. For example, operation editor state, quote queries, and
  create/edit actions belong together in an operation-editor hook rather than
  expanding the application shell.
- Keep types close to the feature that owns them. Promote a type to a shared
  location only when multiple unrelated features genuinely depend on it.
- Prefer cohesive extractions over moving a large block unchanged into another
  oversized component or hook. Split by responsibility and make dependencies
  explicit through props or hook arguments.
- Treat refactors as behavior-preserving unless a behavior change is requested.
  Preserve route behavior, loading/error states, validation, accessibility,
  localization, and API semantics; avoid unrelated visual or data-flow changes.
- Keep server state in TanStack Query where practical. Do not introduce a
  manually synchronized duplicate of query-backed data; invalidate or update
  the relevant query after mutations.

## Reference and visual fidelity

Tenders is the source of truth for shared UI patterns. When adapting a
transferable component, preserve its structure, spacing, responsive behavior,
interaction model, and accessibility. Change only the domain data, labels,
icons, and routes required by Cryptolio.

- Use Tailwind utility classes and the shared shadcn/Radix components. Do not
  add page- or component-specific CSS when an existing component or utility
  class can express the design.
- Do not approximate the sidebar, user menu, settings layout, dropdowns, forms,
  or data tables. Compare the implementation with the corresponding Tenders
  component before changing it.
- The authenticated sidebar follows Tenders' `AppSidebar`, `NavGroup`, and
  `SidebarUserMenu` patterns. Keep users, roles, and permissions as tabs on the
  Users page, not separate sidebar links.
- Settings follow Tenders' layout: page title and description with a separator,
  secondary navigation on the left on wide screens, and the selected section's
  title, description, separator, and form on the right. Use the responsive
  section selector on small screens.
- Profile, appearance, notifications, display, account, and admin settings
  should follow the corresponding Tenders settings components where they are
  transferable. Adapt values and persistence to Cryptolio; do not add invented
  settings or transplant Tenders-only business fields.
- The user dropdown opens above the sidebar footer and follows Tenders'
  identity header, separators, Profile/Account actions, and Notifications item.
- Use the same interaction and visual patterns for theme and language menus as
  Tenders' `ThemeSwitch` and `LanguageSwitcher`.

## Data tables

Use TanStack Query for API-backed lists and mutations. Invalidate the relevant
query after create, update, and delete operations; do not maintain a second,
manually synchronized copy of server data in component state.

Use TanStack Table for Users, Roles, and Permissions lists, with sortable
columns, pagination, a page-size selector, loading/empty states, and the
Tenders table styling and controls. Keep the three lists as tabs within Users.
For client-side lists, use TanStack's sorted and paginated row models. If an API
becomes paginated, use controlled/server pagination and include the page and
filters in the query key.

## Localization and accessibility

All interface copy, including form labels, descriptions, buttons, empty states,
errors, menus, and table controls, must use translation keys in both Spanish
and English. Do not hardcode visible copy in feature components.

Use semantic buttons, labels, headings, and navigation; provide accessible
names for icon-only actions; preserve keyboard operation and focus behavior
from the shared Radix/shadcn components.

## API, authentication, and configuration

The browser must use same-origin API routes through the Docker Nginx proxy.
Never put provider credentials or server secrets in frontend variables or
client assets. Backend authorization is authoritative; hiding a UI control is
not access control.

## Development

Run dependency-management and build commands inside the frontend container so
the image, mounted source, and lockfile stay in sync:

```bash
docker compose -f compose.yml -f infrastructure/compose.dev.yml \
  run --rm --no-deps frontend pnpm install --frozen-lockfile
docker compose -f compose.yml -f infrastructure/compose.dev.yml \
  exec frontend pnpm build
```

Use `make up` for the development stack and hot reload. Do not require a
production build for each frontend change.
