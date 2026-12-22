import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier';
import pluginPrettier from 'eslint-plugin-prettier';

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    plugins: {
      prettier: pluginPrettier,
    },
    rules: {
      'prettier/prettier': 'error',
    },
  },
  // globalIgnores replaces eslint-config-next's own, so they're listed again
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
  // Last, so it turns off the rules that conflict with Prettier
  prettier,
]);

export default eslintConfig;
