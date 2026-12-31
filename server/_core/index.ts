import "dotenv/config";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import { createServer } from "http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { parse as parseCookieHeader } from "cookie";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { registerScheduledRoutes } from "../scheduled";

const CSRF_COOKIE = "__Host-nail_csrf";
const csrfTokenMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const cookies = parseCookieHeader(req.headers.cookie ?? "");
  const existing = cookies[CSRF_COOKIE];
  const token = existing && /^[0-9a-f]{64}$/i.test(existing) ? existing : randomBytes(32).toString("hex");
  if (token !== existing) res.cookie(CSRF_COOKIE, token, { httpOnly: false, secure: true, sameSite: "none", path: "/", maxAge: 86_400_000 });
  if (req.method !== "POST") { next(); return; }
  const supplied = req.get("x-nail-csrf") ?? "";
  const valid = /^[0-9a-f]{64}$/i.test(supplied) && timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(supplied, "hex"));
  if (!valid) { res.status(403).json({ error: "csrf_validation_failed" }); return; }
  next();
};

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  registerOAuthRoutes(app);
  registerScheduledRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    csrfTokenMiddleware,
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
