export default {
	$schema: './node_modules/oxfmt/configuration_schema.json',
	arrowParens: 'always',
	bracketSpacing: true,
	ignorePatterns: ['**/node_modules/**'],
	printWidth: 120,
	quoteProps: 'consistent',
	semi: true,
	singleQuote: true,
	sortImports: {
		groups: ['side_effect', 'builtin', 'external', 'internal', 'parent', 'sibling', 'index', 'type', 'unknown'],
		newlinesBetween: false,
		order: 'asc',
	},
	trailingComma: 'all',
	tabWidth: 2,
	useTabs: true,
};
