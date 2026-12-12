import { defineConfig, type Options } from "tsup";

/**
 * One build per boundary. The client entries carry "use client"; the server
 * ones must not, and must never inline a client module (document.tsx imports
 * the client providers through the package name, kept external here).
 */
const shared: Options = {
  format: ["esm"],
  dts: true,
  sourcemap: true,
  target: "es2022",
  outDir: "dist",
  external: [/^@codelittinc\/carbonos-kit/, /^@codelittinc\/carbon-design-system/, /^@clerk\//, /^next/, "react", "react-dom", "express"],
};

export default defineConfig([
  { ...shared, entry: { index: "src/core/index.ts", express: "src/express/index.ts", "next-proxy": "src/next/proxy.ts", next: "src/next/server.ts" } },
  { ...shared, entry: { react: "src/react/index.tsx", "next-client": "src/next/client.tsx" }, banner: { js: '"use client";' } },
]);
