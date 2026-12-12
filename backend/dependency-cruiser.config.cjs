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
