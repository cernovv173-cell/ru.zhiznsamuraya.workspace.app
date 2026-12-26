export default {
  plugins: ["@trivago/prettier-plugin-sort-imports"],
  printWidth: 100,
  importOrder: ["<THIRD_PARTY_MODULES>", "^@/(.*)$", "^[./]"],
  importOrderParserPlugins: ["typescript", "jsx"],
  importOrderSeparation: true,
  importOrderSortSpecifiers: true,
};
