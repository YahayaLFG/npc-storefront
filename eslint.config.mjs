import nextVitals from 'eslint-config-next/core-web-vitals';

const config = [
  {
    ignores: ['.netlify/**', '.next/**', 'node_modules/**'],
  },
  ...nextVitals,
];

export default config;
