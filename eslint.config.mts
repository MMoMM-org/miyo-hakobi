import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
	{
		languageOptions: {
			globals: {
				...globals.browser,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ["eslint.config.mts", "manifest.json"],
				},
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: [".json"],
			},
		},
	},
	...tseslint.configs.recommendedTypeChecked,
	...obsidianmd.configs.recommended,
	globalIgnores([
		"node_modules",
		"coverage",
		"dist",
		"build",
		"esbuild.config.mjs",
		"esbuild.shared.mjs",
		"version-bump.mjs",
		"versions.json",
		"vitest.config.ts",
		"vitest.live.config.ts",
		"main.js",
		"test/__mocks__/**",
		"test/**/*.test.ts",
		"test/**/helpers.ts",
		"test/**/harness.ts",
		"test/live/_helpers/**",
		// Dev tooling (Node, not plugin code): type-checked via tsconfig.devtools.json in `npm run lint` instead
		// (also covers esbuild.shared.mjs and test/build/**, ignored above/below as test files).
		"test/devvault/**",
		"test/obsidian/**",
		"scripts/**",
		"test/fixtures/**",
		"test/*/.obsidian/**",
		"claude-docker-home/**",
	]),
);
