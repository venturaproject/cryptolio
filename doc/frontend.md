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
├── main.tsx
├── app/                         router, providers, shell, cross-feature composition
│   └── hooks/                   app-only session, navigation, coordination
├── features/
│   ├── operations/
│   │   ├── api/                 feature API clients and query keys
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── model/               feature types and pure rules
│   │   └── pages/
│   ├── assets/
│   ├── auth/
│   ├── assistant/
│   ├── mcp/
│   ├── dashboard/
│   ├── prices/
│   ├── portfolio/
│   ├── settings/
│   └── admin/
├── shared/
│   ├── ui/                      reusable shadcn/Radix primitives
│   ├── layout/                  application chrome shared by features
│   ├── hooks/                   genuinely generic hooks
│   ├── assets/                  stable catalog contracts shared by features
│   ├── components/              reusable presentation without feature ownership
│   └── lib/                     utilities without feature ownership
├── domain/                      framework-independent shared domain concepts
└── i18n/                        translations and language context
```

This is the target organization; migrate incrementally rather than moving every
file in one change. Keep UI primitives reusable in `shared/ui/`, application
chrome in `shared/layout/`, and feature-specific presentation and behavior with
the owning feature. Do not copy Tenders domain features that have no Cryptolio
equivalent.

## Architecture and responsibilities

- `app/` owns the router, providers, authenticated shell, and composition between
  features. Keep feature workflows, data fetching, table definitions, and
  domain rules out of `App.tsx`. App-level state belongs here only when it
  coordinates multiple features and cannot be owned by one feature.
  App-only hooks (session, navigation, or cross-feature orchestration) belong in
  `app/hooks/`; they may compose feature hooks but should not duplicate their
  business logic.
- `features/<feature>/pages/` owns route-level screens for that feature.
  `components/` owns its reusable UI, `hooks/` its focused stateful workflows,
  `model/` its types and pure rules, and `api/` its endpoint/query integration.
  Add only the subdirectories a feature actually needs.
- A hook must depend on model contracts, not on page or component modules.
  Types shared by a page, hook, and component belong in that feature's `model/`.
  For example, an operation hook must not import a form type from
  `OperationEditorPage`.
- `shared/` must not depend on `app/` or any feature. A feature may depend on
  `shared/` and `domain/`; it must not import another feature's implementation
  or `app/`. If features need to communicate, prefer composition in `app/` or a
  genuinely shared domain contract rather than a dependency cycle.
- `domain/` contains framework-independent concepts used by multiple features.
  Stable business records such as an operation may live here when multiple
  features consume them. Do not put page DTOs or UI option types there just
  because they are reused; use `shared/` for stable cross-feature UI contracts.
- Keep types close to the feature that owns them. Promote a type to `shared/` or
  `domain/` only when multiple unrelated features genuinely depend on the same
  concept and its meaning is stable.
- Keep hooks focused on one concern with a clear typed API. Do not create a
  single “workspace” hook that owns unrelated operations, prices, portfolio,
  catalog, and preferences merely to hide complexity from `App.tsx`.
- Prefer cohesive extractions over moving a large block unchanged into another
  oversized component or hook. Split by responsibility and make dependencies
  explicit through props or hook arguments.
- `App.tsx` is a composition root, not a target for an arbitrary line-count
  limit. If it starts owning feature data, table setup, API mutations, or large
  conditional page trees, extract those responsibilities. Keep page-level
  components responsible for their own presentation and feature hooks
  responsible for their own workflows.
- Treat refactors as behavior-preserving unless a behavior change is requested.
  Preserve route behavior, loading/error states, validation, accessibility,
  localization, and API semantics; avoid unrelated visual or data-flow changes.
- Keep server state in TanStack Query where practical. Do not introduce a
  manually synchronized duplicate of query-backed data; invalidate or update
  the relevant query after mutations.

## Refactor workflow

Apply the target structure incrementally. For each feature migration:

1. Move its route screens, feature components, hooks, and owned types together.
2. Move shared contracts out of page/component modules into the feature's
   `model/`; do not keep page-named aliases as the canonical model API.
3. Keep API/query behavior and UI behavior unchanged during structural moves.
4. Update all imports and remove empty legacy feature folders once no imports
   remain.
5. Run frontend lint, format check, tests, build, and the dependency architecture
   check. Fix warnings rather than adding suppressions for new code.

Current migration order:

1. **Done:** move operation pages, components, hooks, and model contracts to
   `features/operations/`.
2. **Done:** extract portfolio summary and asset precision queries from the
   broad workspace hook into their owning features.
3. **Done:** separate market/catalog/watchlist loading from operation
   record/type loading.
4. **Done:** migrate asset screens, components, and contracts to
   `features/assets/`, promoting operation records to a shared domain contract.
5. **Done:** migrate settings and dashboard pages and their owned presentation
   components to `features/settings/` and `features/dashboard/`.
6. **Done:** add frontend dependency rules for app, feature, domain, shared,
   and remaining legacy boundaries; expand them as areas migrate.
7. **Done:** migrate login and session ownership to `features/auth/`, with the
   stable user identity contract in `domain/`.
8. **Done:** migrate admin screens and their owned API-client tab to
   `features/admin/`.
9. **Done:** migrate assistant and MCP consent screens to their features, and
   move reusable UI, layout, data-table primitives, and generic hooks to
   `shared/`; keep operations bulk actions in `features/operations/`.
10. Add additional feature-to-feature rules as real contracts require them;
   do not make a rule that fails solely because an area has not migrated.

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
