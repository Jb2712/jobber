import next from 'eslint-config-next';

const config = [
  { ignores: ['.next/**', 'node_modules/**', '.data/**', '.cache/**', 'playwright-report/**', 'test-results/**', 'scripts/__pycache__/**', 'next-env.d.ts'] },
  ...next,
  {
    rules: {
      '@next/next/no-img-element': 'off',
    },
  },
];

export default config;
