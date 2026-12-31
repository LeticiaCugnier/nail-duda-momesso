import type { Express, Request, Response } from "express";
import { parse as parseCookieHeader } from "cookie";
import { jwtVerify } from "jose";
import { and, asc, eq, gte, lt, ne } from "drizzle-orm";
import { appointments, clients, dailySummaryRuns, scheduledTaskLinks } from "../drizzle/schema";
import { STUDIO_TIME_ZONE } from "@shared/catalog";
import { getDb } from "./db";
import { sendDailySummary } from "./whatsapp";

function todayInStudio() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const value = Object.fromEntries(parts.filter(item => item.type !== "literal").map(item => [item.type, item.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

function localDayToUtc(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  // Brazil is UTC-03:00 for the currently configured studio timezone.
  return new Date(Date.UTC(year, month - 1, date, 3, 0, 0));
}

async function verifySchedulerRequest(req: Request): Promise<string | null> {
  const token = parseCookieHeader(req.headers.cookie ?? "").app_session_id;
  const secret = process.env.MANUS_JWT_SECRET;
  const projectId = process.env.MANUS_PROJECT_ID;
  const apiUrl = process.env.MANUS_OAUTH_API_URL;
  if (!token || !secret || !projectId || !apiUrl) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
    if (payload.appId !== projectId || typeof payload.openId !== "string" || !payload.openId.startsWith("cron_")) return null;
    const endpoint = new URL("webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt", apiUrl.endsWith("/") ? apiUrl : `${apiUrl}/`);
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", "connect-protocol-version": "1" },
      body: JSON.stringify({ jwt_token: token, project_id: projectId }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) return null;
    const identity = await response.json() as { projectId?: string; taskUid?: string };
    return identity.projectId === projectId && typeof identity.taskUid === "string" && identity.taskUid.length > 0 ? identity.taskUid : null;
  } catch {
    return null;
  }
}

export function registerScheduledRoutes(app: Express) {
  app.post("/api/scheduled/daily-summary", async (req: Request, res: Response) => {
    const taskUid = await verifySchedulerRequest(req);
    if (!taskUid) { res.status(401).json({ error: "unauthorized" }); return; }
    const db = await getDb();
    if (!db) { res.status(503).json({ error: "database_unavailable" }); return; }
    const taskLink = await db.select({ taskUid: scheduledTaskLinks.taskUid }).from(scheduledTaskLinks).where(eq(scheduledTaskLinks.taskKey, "daily-summary")).limit(1);
    if (!taskLink[0] || taskLink[0].taskUid !== taskUid) { res.status(403).json({ error: "unlinked_task" }); return; }
    const day = todayInStudio();
    try { await db.insert(dailySummaryRuns).values({ day }); }
    catch {
      const previous = await db.select({ day: dailySummaryRuns.day }).from(dailySummaryRuns).where(eq(dailySummaryRuns.day, day)).limit(1);
      if (previous.length) { res.status(200).json({ status: "already_sent", day }); return; }
      res.status(503).json({ error: "summary_lock_failed" }); return;
    }
    const from = localDayToUtc(day);
    const to = new Date(from.getTime() + 24 * 60 * 60_000);
    const rows = await db.select().from(appointments).where(and(gte(appointments.startsAt, from), lt(appointments.startsAt, to), ne(appointments.status, "cancelled"))).orderBy(asc(appointments.startsAt)).limit(100);
    const customerIds = [...new Set(rows.map(row => row.clientId))];
    const customers = customerIds.length ? await db.select({ id: clients.id, name: clients.name }).from(clients).where((await import("drizzle-orm")).inArray(clients.id, customerIds)) : [];
    const names = new Map(customers.map(customer => [customer.id, customer.name || "Cliente"]));
    const dateLabel = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full", timeZone: STUDIO_TIME_ZONE }).format(from);
    const summary = rows.length
      ? rows.map(row => {
        const time = new Intl.DateTimeFormat("pt-BR", { timeZone: STUDIO_TIME_ZONE, hour: "2-digit", minute: "2-digit" }).format(row.startsAt);
        return `${time} · ${names.get(row.clientId) ?? "Cliente"} · ${row.serviceNames} (${row.status === "confirmed" ? "confirmado" : "aguardando confirmação"})`;
      }).join("\n")
      : "Nenhum atendimento marcado.";
    const result = await sendDailySummary(`${dateLabel}\n${summary}`.slice(0, 900));
    if (!result.accepted) { await db.delete(dailySummaryRuns).where(eq(dailySummaryRuns.day, day)); res.status(503).json({ error: result.reason ?? "whatsapp_not_accepted" }); return; }
    res.status(200).json({ status: "accepted", day, appointments: rows.length });
  });
}
