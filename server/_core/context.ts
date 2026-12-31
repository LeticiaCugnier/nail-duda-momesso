import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { parse as parseCookieHeader } from "cookie";
import { eq } from "drizzle-orm";
import type { User } from "../../drizzle/schema";
import { clients } from "../../drizzle/schema";
import { getDb } from "../db";
import { readClientSession } from "../security";
import { sdk } from "./sdk";

export type ClientSession = {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
  loginProvider: "google" | "phone";
  sessionVersion: number;
  profileComplete: boolean;
};

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  client: ClientSession | null;
};

export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  let user: User | null = null;
  try { user = await sdk.authenticateRequest(opts.req); } catch { user = null; }

  let client: ClientSession | null = null;
  try {
    const cookies = parseCookieHeader(opts.req.headers.cookie ?? "");
    const session = await readClientSession(cookies.nail_client_session);
    if (session) {
      const db = await getDb();
      const rows = db ? await db.select({ id: clients.id, name: clients.name, email: clients.email, phone: clients.phone, loginProvider: clients.loginProvider, sessionVersion: clients.sessionVersion, profileCompletedAt: clients.profileCompletedAt }).from(clients).where(eq(clients.id, session.clientId)).limit(1) : [];
      const record = rows[0];
      if (record && record.sessionVersion === session.sessionVersion) client = {
        id: record.id,
        name: record.name,
        email: record.email,
        phone: record.phone,
        loginProvider: record.loginProvider,
        sessionVersion: record.sessionVersion,
        profileComplete: Boolean(record.profileCompletedAt),
      };
    }
  } catch { client = null; }

  return { req: opts.req, res: opts.res, user, client };
}
