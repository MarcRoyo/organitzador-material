import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "frontend",
  base: "/assets/portal/",
  plugins: [react()],
  build: {
    outDir: "../static/portal",
    emptyOutDir: true,
  },
});