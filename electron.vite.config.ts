import { defineConfig } from "electron-vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        input: {
          index: "src/main/index.ts",
          monitorWorker: "src/main/monitorWorker.ts",
          pictureWorker: "src/main/pictureWorker.ts",
          inputWorker: "src/main/inputWorker.ts",
          clipboardWorker: "src/main/clipboardWorker.ts",
          usbWorker: "src/main/usbWorker.ts",
        },
        external: ["koffi", "electron-updater"],
      },
    },
  },
  preload: {},
  renderer: {
    server: { host: "127.0.0.1" },
    plugins: [
      react(),
      {
        name: "deskswitch-local-hmr",
        apply: "serve",
        transformIndexHtml: (html) =>
          html
            .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
            .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
            .replace("connect-src 'none'", "connect-src 'self' ws://127.0.0.1:*"),
      },
    ],
  },
});
