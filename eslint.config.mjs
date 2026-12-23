import next from 'eslint-config-next/core-web-vitals';
import typescript from 'eslint-config-next/typescript';

const config = [
  ...next,
  ...typescript,
  { ignores: ['.next/**', 'out/**', 'src-tauri/**', 'next-env.d.ts', 'test-results/**', 'playwright-report/**'] },
  // Local files and YouTube thumbnails: there is no image server to optimise them.
  { rules: { '@next/next/no-img-element': 'off' } },
  // On Windows a click on a link that fetched ahead did nothing. Ours does not.
  { files: ['app/**', 'components/**', 'lib/**'], ignores: ['components/Link.tsx'], rules: { 'no-restricted-imports': ['error', { name: 'next/link', message: 'Use @/components/Link.' }] } },
];
export default config;
