import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

export default [
  { ignores: ["builds/", "extensions/", "reports/", "dist/", "node_modules/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ["public/*.js"], languageOptions: { globals: { ...globals.browser, showSaveFilePicker: "readonly" } } },
];
