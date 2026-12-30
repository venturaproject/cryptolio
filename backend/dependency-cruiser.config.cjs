/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: { path: '.+', pathNot: '^src/modules/[^/]+\\.entity\\.ts$' },
      to: { circular: true },
    },
    {
      name: 'frontend-must-not-import-backend',
      severity: 'error',
      from: { path: '^\\.\\./frontend/src/' },
      to: { path: '^src/' },
    },
    {
      name: 'backend-must-not-import-frontend',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^\\.\\./frontend/src/' },
    },
    {
      name: 'frontend-features-must-not-import-app',
      severity: 'error',
      from: { path: '^\\.\\./frontend/src/features/' },
      to: { path: '^\\.\\./frontend/src/app/' },
    },
    {
      name: 'frontend-features-must-not-import-legacy-pages',
      severity: 'error',
      from: { path: '^\\.\\./frontend/src/features/' },
      to: { path: '^\\.\\./frontend/src/pages/' },
    },
    {
      name: 'frontend-must-not-import-legacy-folders',
      severity: 'error',
      from: { path: '^\\.\\./frontend/src/' },
      to: { path: '^\\.\\./frontend/src/(pages|components|hooks)/' },
    },
    {
      name: 'frontend-legacy-pages-must-not-import-feature-implementations',
      severity: 'error',
      from: { path: '^\\.\\./frontend/src/pages/' },
      to: { path: '^\\.\\./frontend/src/features/' },
    },
    {
      name: 'frontend-legacy-components-must-not-import-feature-implementations',
      severity: 'error',
      from: { path: '^\\.\\./frontend/src/components/' },
      to: { path: '^\\.\\./frontend/src/features/' },
    },
    {
      name: 'frontend-domain-must-not-import-ui-or-features',
      severity: 'error',
      from: { path: '^\\.\\./frontend/src/domain/' },
      to: { path: '^\\.\\./frontend/src/(app|features|components|pages)/' },
    },
    {
      name: 'frontend-shared-must-not-import-app-or-features',
      severity: 'error',
      from: { path: '^\\.\\./frontend/src/shared/' },
      to: { path: '^\\.\\./frontend/src/(app|features)/' },
    },
    {
      name: 'frontend-assets-must-not-import-operations-implementation',
      severity: 'error',
      from: { path: '^\\.\\./frontend/src/features/assets/' },
      to: { path: '^\\.\\./frontend/src/features/operations/' },
    },
    {
      name: 'prices-domain-is-framework-independent',
      severity: 'error',
      from: { path: '^src/modules/prices/domain/' },
      to: {
        path: '(^src/modules/prices/(application|infrastructure|http)/|node_modules/(@nestjs|typeorm))',
      },
    },
    {
      name: 'prices-application-does-not-import-adapters',
      severity: 'error',
      from: { path: '^src/modules/prices/application/' },
      to: {
        path: '(^src/modules/prices/(infrastructure|http)/|node_modules/(@nestjs|typeorm))',
      },
    },
    {
      name: 'prices-infrastructure-does-not-import-http',
      severity: 'error',
      from: { path: '^src/modules/prices/infrastructure/' },
      to: { path: '^src/modules/prices/http/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(dist|coverage|node_modules)/' },
    tsConfig: { fileName: 'tsconfig.arch.json' },
    enhancedResolveOptions: {
      extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
    },
  },
};
