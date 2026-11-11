import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// In dev the Node server runs separately; proxy API + WebSocket to it.
const server = `http://localhost:${process.env.SERVER_PORT ?? 3004}`;

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      "/api": server,
      "/ws": { target: server, ws: true },
    },
  },
});
