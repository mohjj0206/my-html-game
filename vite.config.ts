import { defineConfig } from "vite";
export default defineConfig({
  base: process.env.GITHUB_ACTIONS === "true" ? "/my-html-game/" : "/",
  build: { sourcemap: true, target: "es2022" }
});
