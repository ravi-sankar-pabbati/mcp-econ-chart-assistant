import express from "express";
import { fileURLToPath } from "node:url";

const PAGE = fileURLToPath(new URL("../../dist/sandbox/sandbox.html", import.meta.url));

// Sent as a header so the app cannot change it. The app HTML is written into the
// inner iframe and inherits this policy: inline code only, no network access.
const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors http://localhost:5173 http://127.0.0.1:5173",
].join("; ");

/** Serves only the sandbox page, on its own port so that it has its own origin. */
export function createSandboxApp() {
  const app = express();
  app.get("/sandbox.html", (_req, res) => {
    res.set({ "Content-Security-Policy": CSP, "Cache-Control": "no-store" });
    res.sendFile(PAGE);
  });
  return app;
}
