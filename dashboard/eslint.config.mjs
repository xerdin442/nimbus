import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Next's own would lead people out of the demo.
    files: ['src/components/**', 'src/hooks/**'],
    ignores: ['src/components/shared/link.tsx', 'src/hooks/use-navigation.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'next/link', message: 'Use @/components/shared/link.' },
            {
              name: 'next/navigation',
              importNames: ['useRouter', 'usePathname'],
              message: 'Use @/hooks/use-navigation.',
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
  ]),
]);

export default eslintConfig;
