import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// @ts-ignore  (нет @types/node — для конфига это не важно)
import process from "node:process";
// @ts-ignore
import { readFileSync, writeFileSync, existsSync } from "node:fs";
// @ts-ignore
import { join } from "node:path";

// Для GitHub Pages задайте BASE_PATH=/имя-репозитория/ (в workflow это уже сделано).
const base = process.env.BASE_PATH || "/";

// Подставляет id сборки в sw.js: файл меняется с каждым деплоем → PWA обновляется само.
const swBuildId = () => ({
  name: "sw-build-id",
  apply: "build" as const,
  closeBundle() {
    const file = join("dist", "sw.js");
    if (!existsSync(file)) return;
    writeFileSync(file, readFileSync(file, "utf8").replace("__BUILD_ID__", String(Date.now())));
  },
});

export default defineConfig({
  base,
  plugins: [react(), swBuildId()],
  server: { port: 5173 },
});
