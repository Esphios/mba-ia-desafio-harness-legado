export const extensions = /\.(?:[cm]?[jt]sx?)$/

// Entries are real execution roots, not every source file. Include entry exports
// so private application entry files cannot conceal dead values or types.
export function knipConfig(project, toolConfigs) {
  return {
    includeEntryExports: true,
    entry: project === 'api'
      ? ['src/main.ts', 'src/jobs/triage-worker.ts', 'src/**/*.test.ts', 'test/**/*.test.ts', 'prisma/seed.ts', ...toolConfigs]
      : ['src/main.tsx', ...toolConfigs],
    project: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
  }
}

export function lintConfig(parser, plugin) {
  return [{
    files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
    languageOptions: { parser, parserOptions: { ecmaVersion: 'latest', sourceType: 'module' } },
    plugins: { '@typescript-eslint': plugin },
    rules: { '@typescript-eslint/no-unused-vars': 'error', '@typescript-eslint/no-explicit-any': 'error' },
  }]
}
