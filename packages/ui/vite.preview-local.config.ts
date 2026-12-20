import { mergeConfig } from "vite";
import base from "./vite.config";
export default mergeConfig(base, {
  preview: { allowedHosts: [".taila62461.ts.net"] },
});
