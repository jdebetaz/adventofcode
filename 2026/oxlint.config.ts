import { defineConfig } from 'oxlint';

export default defineConfig({
	ignorePatterns: ['**/node_modules/**'],
	plugins: ['typescript', 'import', 'unicorn', 'oxc'],
});
