import { fileURLToPath } from "node:url";

export default {
  resolve: {
    alias: {
      "@": fileURLToPath(
        new URL("../../mind-cms/packages/ui/src", import.meta.url),
      ),
    },
  },
  build: {
    outDir: process.env.TEAR_OUT,
    emptyOutDir: false,
    rollupOptions: { input: process.env.TEAR_ENTRY_HTML },
  },
};
