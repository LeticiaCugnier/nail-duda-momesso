import { createRemoteJWKSet, jwtVerify } from "jose";
import { and, asc, desc, eq, gt, inArray, lt, like, ne, or } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { appointments, calendarBlocks, calendarDayLocks, clients, otpChallenges, scheduledTaskLinks, services, studioSettings } from "../drizzle/schema";
import { DEFAULT_SERVICES, DEFAULT_SETTINGS, STUDIO_TIME_ZONE, WEEK_DAYS, type ServiceItem, type StudioSettingsShape } from "@shared/catalog";
import { getDb } from "./db";
import { adminProcedure, clientProcedure, publicProcedure, router } from "./_core/trpc";
import { assertAppSecurityConfigured, clientCookieName, clientCookieOptions, cpfLookupHash, decryptCpf, encryptCpf, hashOtp, normalizeCpf, readClientSession, safeEqualHex, createClientSession } from "./security";
import { sendAdminAlert, sendClientOtp } from "./whatsapp";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const phonePattern = /^\+[1-9]\d{7,14}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^\d{2}:\d{2}$/;

async function requireDb() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "O banco do estúdio não está disponível no momento." });
  return db;
}

function requireClientSecurity() {
  try { assertAppSecurityConfigured(); }
  catch { throw new TRPCError({ code: "PRECONDITION_FAILED", message: "O acesso de clientes ainda não está habilitado com segurança pelo estúdio." }); }
}

function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

async function getSettings() {
  const db = await requireDb();
  const rows = await db.select().from(studioSettings).where(eq(studioSettings.id, 1)).limit(1);
  const row = rows[0];
  if (!row) return { ...DEFAULT_SETTINGS, demoValues: true };
  const policy = parseJson<{ signalRule?: string; refundRule?: string; lateRule?: string }>(row.policiesJson, {});
  return {
    businessName: row.businessName,
    designerName: row.designerName,
    about: row.about,
    address: row.address,
    hours: parseJson<StudioSettingsShape["hours"]>(row.hoursJson, DEFAULT_SETTINGS.hours),
    signalRule: policy.signalRule ?? DEFAULT_SETTINGS.signalRule,
    refundRule: policy.refundRule ?? DEFAULT_SETTINGS.refundRule,
    lateRule: policy.lateRule ?? DEFAULT_SETTINGS.lateRule,
    pixKey: row.pixKey,
    videos: parseJson<string[]>(row.videosJson, []),
    demoValues: false,
  };
}

async function getServices(includeInactive = false): Promise<ServiceItem[]> {
  const db = await requireDb();
  const rows = await db.select().from(services).orderBy(asc(services.sortOrder));
  const result = rows.length ? rows : DEFAULT_SERVICES;
  return includeInactive ? result : result.filter(item => item.active);
}

function localParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: STUDIO_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.filter(part => part.type !== "literal").map(part => [part.type, Number(part.value)]));
}

function wallClockToUtc(day: string, time: string) {
  if (!datePattern.test(day) || !timePattern.test(time)) throw new TRPCError({ code: "BAD_REQUEST", message: "Data ou horário inválido." });
  const [year, month, date] = day.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  if (month < 1 || month > 12 || date < 1 || date > 31 || hour > 23 || minute > 59) throw new TRPCError({ code: "BAD_REQUEST", message: "Data ou horário inválido." });
  const calendarDate = new Date(Date.UTC(year, month - 1, date));
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== date) throw new TRPCError({ code: "BAD_REQUEST", message: "Data ou horário inválido." });
  const target = Date.UTC(year, month - 1, date, hour, minute);
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const local = localParts(new Date(guess));
    const represented = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
    guess += target - represented;
  }
  const resolved = localParts(new Date(guess));
  if (resolved.year !== year || resolved.month !== month || resolved.day !== date || resolved.hour !== hour || resolved.minute !== minute) throw new TRPCError({ code: "BAD_REQUEST", message: "Esse horário não existe no fuso local. Escolha outro." });
  return new Date(guess);
}

function localDateKey(date: Date) {
  const p = localParts(date);
  return `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function addLocalDays(day: string, amount: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function localWeekday(day: string) { return new Date(`${day}T12:00:00Z`).getUTCDay(); }

async function overlaps(dbOrTx: any, startsAt: Date, endsAt: Date, exceptId?: number) {
  const appointmentFilters = [lt(appointments.startsAt, endsAt), gt(appointments.endsAt, startsAt), ne(appointments.status, "cancelled")];
  if (exceptId) appointmentFilters.push(ne(appointments.id, exceptId) as never);
  const existing = await dbOrTx.select({ id: appointments.id }).from(appointments).where(and(...appointmentFilters)).limit(1);
  if (existing.length) return true;
  const block = await dbOrTx.select({ id: calendarBlocks.id }).from(calendarBlocks).where(and(lt(calendarBlocks.startsAt, endsAt), gt(calendarBlocks.endsAt, startsAt))).limit(1);
  return block.length > 0;
}

async function lockDays(tx: any, days: string[]) {
  for (const day of [...new Set(days)].sort()) {
    await tx.insert(calendarDayLocks).values({ day }).onDuplicateKeyUpdate({ set: { day } });
    await tx.select().from(calendarDayLocks).where(eq(calendarDayLocks.day, day)).for("update");
  }
}

function validateServiceSelection(items: ServiceItem[], ids: string[]) {
  const selected = items.filter(item => ids.includes(item.id));
  if (!selected.length || selected.length !== new Set(ids).size || selected.length !== ids.length) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione serviços disponíveis no catálogo." });
  }
  return selected;
}

async function findSlot(date: string, time: string, durationMinutes: number, exceptId?: number) {
  const settings = await getSettings();
  const daySettings = settings.hours.find(item => item.day === localWeekday(date));
  if (!daySettings || daySettings.closed) return false;
  const startsAt = wallClockToUtc(date, time);
  const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
  const opening = wallClockToUtc(date, daySettings.open);
  const closing = wallClockToUtc(date, daySettings.close);
  if (startsAt < opening || endsAt > closing || startsAt.getTime() <= Date.now()) return false;
  const db = await requireDb();
  return !(await overlaps(db, startsAt, endsAt, exceptId));
}

function formatTime(date: Date) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: STUDIO_TIME_ZONE, hour: "2-digit", minute: "2-digit" }).format(date);
}
function money(value: number) { return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value / 100); }

const serviceInput = z.object({
  id: z.string().min(2).max(64), name: z.string().min(2).max(120), category: z.enum(["hands", "feet"]),
  description: z.string().max(500), priceCents: z.number().int().min(0).max(200000),
  durationMinutes: z.number().int().min(15).max(600), active: z.boolean(), sortOrder: z.number().int().min(0).max(500),
});

export const clientAuthRouter = router({
  me: publicProcedure.query(({ ctx }) => {
    if (!ctx.client) return null;
    const { sessionVersion: _sessionVersion, ...publicClient } = ctx.client;
    return publicClient;
  }),
  readiness: publicProcedure.query(() => {
    const security = Boolean(process.env.NAIL_APP_SESSION_SECRET && process.env.NAIL_APP_SESSION_SECRET.length >= 64);
    return { security, google: security && Boolean(process.env.GOOGLE_CLIENT_ID), phone: security && Boolean(process.env.META_WHATSAPP_ACCESS_TOKEN && process.env.META_WHATSAPP_PHONE_NUMBER_ID) };
  }),
  googleLogin: publicProcedure.input(z.object({ credential: z.string().min(50).max(8000) })).mutation(async ({ input, ctx }) => {
    requireClientSecurity();
    const audience = process.env.GOOGLE_CLIENT_ID;
    if (!audience) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "O login Google ainda precisa ser configurado pelo estúdio." });
    let payload;
    try {
      ({ payload } = await jwtVerify(input.credential, googleKeys, { audience, issuer: ["https://accounts.google.com", "accounts.google.com"] }));
    } catch {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Não foi possível validar a conta Google. Tente novamente." });
    }
    if (typeof payload.sub !== "string" || typeof payload.email !== "string" || payload.email_verified !== true) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "A conta Google precisa ter um e-mail verificado." });
    }
    const email = payload.email.trim().toLowerCase();
    const isGmail = email.endsWith("@gmail.com");
    const isHostedGoogleAccount = typeof payload.hd === "string" && payload.hd.length > 0;
    if (!isGmail && !isHostedGoogleAccount) throw new TRPCError({ code: "UNAUTHORIZED", message: "Use uma conta Google com e-mail verificado pelo Google." });
    const db = await requireDb();
    const existing = await db.select().from(clients).where(eq(clients.googleSubject, payload.sub)).limit(1);
    let row = existing[0];
    if (!row) {
      const sameEmail = await db.select({ id: clients.id }).from(clients).where(eq(clients.email, email)).limit(1);
      if (sameEmail[0]) throw new TRPCError({ code: "CONFLICT", message: "Este e-mail já está associado a um cadastro. Entre com o telefone cadastrado; não vinculamos contas automaticamente só pelo e-mail." });
      const created = await db.insert(clients).values({ name: typeof payload.name === "string" ? payload.name.slice(0, 160) : null, email, loginProvider: "google", googleSubject: payload.sub }).$returningId();
      row = { id: created[0].id, sessionVersion: 0 } as typeof row;
    }
    const token = await createClientSession(row.id, "google", row.sessionVersion);
    ctx.res.cookie(clientCookieName(), token, { ...clientCookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
    return { ok: true };
  }),
  requestPhoneOtp: publicProcedure.input(z.object({ phone: z.string().regex(phonePattern, "Use o formato internacional, por exemplo +5511999999999.") })).mutation(async ({ input }) => {
    requireClientSecurity();
    const db = await requireDb();
    const existing = await db.select().from(otpChallenges).where(eq(otpChallenges.phone, input.phone)).limit(1);
    const now = new Date();
    if (existing[0] && now.getTime() - existing[0].lastSentAt.getTime() < 60_000) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Aguarde um minuto antes de solicitar outro código." });
    }
    const withinDailyWindow = Boolean(existing[0] && now.getTime() - existing[0].windowStartedAt.getTime() < 24 * 60 * 60_000);
    if (withinDailyWindow && existing[0]!.sendCount >= 5) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Limite diário de códigos atingido para este número. Tente novamente mais tarde." });
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const codeHash = hashOtp(input.phone, code);
    const result = await sendClientOtp(input.phone, code);
    if (!result.accepted) {
      const reason = result.reason === "whatsapp_not_configured" ? "A autenticação por telefone depende da integração WhatsApp do estúdio." : "O WhatsApp não aceitou o envio. Verifique o template de autenticação aprovado e tente novamente.";
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: reason });
    }
    const challenge = { phone: input.phone, codeHash, expiresAt: new Date(now.getTime() + 5 * 60_000), attempts: 0, lastSentAt: now, windowStartedAt: withinDailyWindow ? existing[0]!.windowStartedAt : now, sendCount: withinDailyWindow ? existing[0]!.sendCount + 1 : 1 };
    await db.insert(otpChallenges).values(challenge).onDuplicateKeyUpdate({ set: challenge });
    return { ok: true, message: "Código enviado ao WhatsApp informado. Ele expira em 5 minutos." };
  }),
  verifyPhoneOtp: publicProcedure.input(z.object({ phone: z.string().regex(phonePattern), code: z.string().regex(/^\d{6}$/) })).mutation(async ({ input, ctx }) => {
    requireClientSecurity();
    const db = await requireDb();
    const challenge = (await db.select().from(otpChallenges).where(eq(otpChallenges.phone, input.phone)).limit(1))[0];
    if (!challenge || challenge.expiresAt.getTime() <= Date.now() || challenge.attempts >= 5) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Código expirado ou inexistente. Solicite um novo." });
    }
    const valid = safeEqualHex(challenge.codeHash, hashOtp(input.phone, input.code));
    if (!valid) {
      await db.update(otpChallenges).set({ attempts: challenge.attempts + 1 }).where(eq(otpChallenges.id, challenge.id));
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Código incorreto. Confira e tente novamente." });
    }
    await db.delete(otpChallenges).where(eq(otpChallenges.id, challenge.id));
    let client = (await db.select().from(clients).where(eq(clients.phone, input.phone)).limit(1))[0];
    if (!client) {
      const created = await db.insert(clients).values({ phone: input.phone, phoneVerifiedAt: new Date(), loginProvider: "phone" }).$returningId();
      client = { id: created[0].id, sessionVersion: 0 } as typeof client;
    } else {
      await db.update(clients).set({ phoneVerifiedAt: new Date(), updatedAt: new Date() }).where(eq(clients.id, client.id));
    }
    const token = await createClientSession(client.id, "phone", client.sessionVersion);
    ctx.res.cookie(clientCookieName(), token, { ...clientCookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
    return { ok: true };
  }),
  completeProfile: clientProcedure.input(z.object({ name: z.string().trim().min(3).max(160), cpf: z.string().min(11).max(14), phone: z.string().regex(phonePattern), email: z.string().email().max(320) })).mutation(async ({ ctx, input }) => {
    requireClientSecurity();
    const cpf = normalizeCpf(input.cpf);
    if (!cpf) throw new TRPCError({ code: "BAD_REQUEST", message: "Informe um CPF válido." });
    if (ctx.client.loginProvider === "phone" && ctx.client.phone !== input.phone) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "O telefone informado deve ser o mesmo que recebeu o código de acesso." });
    }
    if (ctx.client.loginProvider === "google" && ctx.client.email?.toLowerCase() !== input.email.trim().toLowerCase()) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Use o e-mail verificado da conta Google que iniciou a sessão." });
    }
    const db = await requireDb();
    try {
      await db.update(clients).set({ name: input.name, email: input.email.toLowerCase(), phone: input.phone, cpfCiphertext: encryptCpf(cpf), cpfLookupHash: cpfLookupHash(cpf), profileCompletedAt: new Date(), updatedAt: new Date() }).where(eq(clients.id, ctx.client.id));
    } catch (error) {
      const dbError = error as { code?: string; errno?: number; cause?: { code?: string; errno?: number } };
      if (dbError.code === "ER_DUP_ENTRY" || dbError.errno === 1062 || dbError.cause?.code === "ER_DUP_ENTRY" || dbError.cause?.errno === 1062) throw new TRPCError({ code: "CONFLICT", message: "Este CPF ou telefone já está associado a outro cadastro." });
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Não foi possível salvar o cadastro. Tente novamente." });
    }
    return { ok: true };
  }),
  logout: clientProcedure.mutation(async ({ ctx }) => {
    const db = await requireDb();
    await db.update(clients).set({ sessionVersion: ctx.client.sessionVersion + 1, updatedAt: new Date() }).where(eq(clients.id, ctx.client.id));
    ctx.res.clearCookie(clientCookieName(), { ...clientCookieOptions, maxAge: 0 });
    return { ok: true };
  }),
});

export const studioRouter = router({
  publicInfo: publicProcedure.query(async () => ({
    settings: await getSettings(),
    services: await getServices(),
    demoPrices: (await requireDb().then(async db => (await db.select({ id: services.id }).from(services).limit(1)).length === 0)),
  })),
  availableSlots: publicProcedure.input(z.object({ date: z.string().regex(datePattern), serviceIds: z.array(z.string().min(1).max(64)).min(1).max(8) })).query(async ({ input }) => {
    const settings = await getSettings();
    const chosen = validateServiceSelection(await getServices(), input.serviceIds);
    const durationMinutes = chosen.reduce((sum, item) => sum + item.durationMinutes, 0);
    const day = settings.hours.find(item => item.day === localWeekday(input.date));
    if (!day || day.closed) return { slots: [], durationMinutes };
    const openAt = wallClockToUtc(input.date, day.open);
    const closeAt = wallClockToUtc(input.date, day.close);
    const db = await requireDb();
    const existing = await db.select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt, status: appointments.status }).from(appointments).where(and(lt(appointments.startsAt, closeAt), gt(appointments.endsAt, openAt), ne(appointments.status, "cancelled")));
    const blocks = await db.select({ startsAt: calendarBlocks.startsAt, endsAt: calendarBlocks.endsAt }).from(calendarBlocks).where(and(lt(calendarBlocks.startsAt, closeAt), gt(calendarBlocks.endsAt, openAt)));
    const slots: string[] = [];
    for (let start = openAt.getTime(); start + durationMinutes * 60_000 <= closeAt.getTime(); start += 30 * 60_000) {
      if (start <= Date.now()) continue;
      const end = start + durationMinutes * 60_000;
      const busy = existing.some(item => item.startsAt.getTime() < end && item.endsAt.getTime() > start) || blocks.some(item => item.startsAt.getTime() < end && item.endsAt.getTime() > start);
      if (!busy) slots.push(formatTime(new Date(start)));
    }
    return { slots, durationMinutes };
  }),
  book: clientProcedure.input(z.object({ serviceIds: z.array(z.string().min(1).max(64)).min(1).max(8), date: z.string().regex(datePattern), time: z.string().regex(timePattern), note: z.string().max(500).optional() })).mutation(async ({ ctx, input }) => {
    if (!ctx.client.profileComplete) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Complete seu cadastro antes de agendar." });
    const db = await requireDb();
    const selected = validateServiceSelection(await getServices(), input.serviceIds);
    const duration = selected.reduce((sum, item) => sum + item.durationMinutes, 0);
    const start = wallClockToUtc(input.date, input.time);
    const end = new Date(start.getTime() + duration * 60_000);
    const settings = await getSettings();
    const hours = settings.hours.find(item => item.day === localWeekday(input.date));
    if (!hours || hours.closed || start < wallClockToUtc(input.date, hours.open) || end > wallClockToUtc(input.date, hours.close) || start.getTime() <= Date.now()) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Esse horário está fora do expediente. Escolha outro horário disponível." });
    }
    try {
      await db.transaction(async tx => {
        await lockDays(tx, [input.date]);
        if (await overlaps(tx, start, end)) throw new TRPCError({ code: "CONFLICT", message: "Esse horário acabou de ser ocupado. Atualize a disponibilidade." });
        await tx.insert(appointments).values({
          clientId: ctx.client.id, serviceIdsJson: JSON.stringify(selected.map(item => item.id)),
          serviceNames: selected.map(item => item.name).join(" + "), startsAt: start, endsAt: end,
          durationMinutes: duration, priceCents: selected.reduce((sum, item) => sum + item.priceCents, 0), status: "pending", note: input.note ?? null,
        });
      });
    } catch (error) { if (error instanceof TRPCError) throw error; throw new TRPCError({ code: "CONFLICT", message: "Não foi possível confirmar este horário. Atualize a agenda e tente novamente." }); }
    const clientName = ctx.client.name || "Cliente";
    const total = selected.reduce((sum, item) => sum + item.priceCents, 0);
    void sendAdminAlert(`Novo agendamento · ${input.date} às ${input.time} · ${clientName} · ${selected.map(item => item.name).join(", ")} · ${money(total)}.`);
    return { ok: true, message: "Pedido de agendamento registrado. O estúdio fará a confirmação do horário." };
  }),
  mine: clientProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    return db.select().from(appointments).where(eq(appointments.clientId, ctx.client.id)).orderBy(desc(appointments.startsAt)).limit(50);
  }),
  cancelMine: clientProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const appt = (await db.select().from(appointments).where(and(eq(appointments.id, input.id), eq(appointments.clientId, ctx.client.id))).limit(1))[0];
    if (!appt || appt.status === "cancelled" || appt.startsAt.getTime() <= Date.now()) throw new TRPCError({ code: "NOT_FOUND", message: "Este agendamento não pode ser cancelado." });
    await db.update(appointments).set({ status: "cancelled", updatedAt: new Date() }).where(eq(appointments.id, appt.id));
    void sendAdminAlert(`Cancelamento · ${localDateKey(appt.startsAt)} às ${formatTime(appt.startsAt)} · ${ctx.client.name || "Cliente"} · ${appt.serviceNames}.`);
    return { ok: true };
  }),
  rescheduleMine: clientProcedure.input(z.object({ id: z.number().int().positive(), date: z.string().regex(datePattern), time: z.string().regex(timePattern) })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const appt = (await db.select().from(appointments).where(and(eq(appointments.id, input.id), eq(appointments.clientId, ctx.client.id))).limit(1))[0];
    if (!appt || appt.status === "cancelled" || appt.startsAt.getTime() <= Date.now()) throw new TRPCError({ code: "NOT_FOUND", message: "Este agendamento não pode ser remarcado." });
    const newStart = wallClockToUtc(input.date, input.time);
    const newEnd = new Date(newStart.getTime() + appt.durationMinutes * 60_000);
    const settings = await getSettings();
    const hours = settings.hours.find(item => item.day === localWeekday(input.date));
    if (!hours || hours.closed || newStart < wallClockToUtc(input.date, hours.open) || newEnd > wallClockToUtc(input.date, hours.close) || newStart.getTime() <= Date.now()) throw new TRPCError({ code: "BAD_REQUEST", message: "Esse horário está fora do expediente." });
    try {
      await db.transaction(async tx => {
        await lockDays(tx, [localDateKey(appt.startsAt), input.date]);
        if (await overlaps(tx, newStart, newEnd, appt.id)) throw new TRPCError({ code: "CONFLICT", message: "Esse horário acabou de ser ocupado. Escolha outro." });
        await tx.update(appointments).set({ startsAt: newStart, endsAt: newEnd, status: "pending", updatedAt: new Date() }).where(and(eq(appointments.id, appt.id), eq(appointments.clientId, ctx.client.id)));
      });
    } catch (error) { if (error instanceof TRPCError) throw error; throw new TRPCError({ code: "CONFLICT", message: "Não foi possível remarcar agora." }); }
    void sendAdminAlert(`Remarcação · ${ctx.client.name || "Cliente"} · ${appt.serviceNames} · ${localDateKey(appt.startsAt)} ${formatTime(appt.startsAt)} → ${input.date} ${input.time}.`);
    return { ok: true };
  }),
  admin: router({
    clients: router({
      search: adminProcedure.input(z.object({ query: z.string().trim().max(160).default("") })).query(async ({ input }) => {
        const db = await requireDb();
        const q = input.query;
        const filters = q ? [like(clients.name, `%${q}%`), like(clients.email, `%${q}%`), like(clients.phone, `%${q}%`)] : [];
        const digits = q.replace(/\D/g, "");
        if (digits.length === 11) { const valid = normalizeCpf(digits); if (valid) filters.push(eq(clients.cpfLookupHash, cpfLookupHash(valid))); }
        const rows = await db.select().from(clients).where(filters.length ? or(...filters) : undefined).orderBy(desc(clients.createdAt)).limit(100);
        return rows.map(row => ({ id: row.id, name: row.name ?? "Cadastro incompleto", email: row.email ?? "—", phone: row.phone ?? "—", cpf: row.cpfCiphertext ? formatCpf(decryptCpf(row.cpfCiphertext)) : "Cadastro incompleto", profileComplete: Boolean(row.profileCompletedAt), createdAt: row.createdAt }));
      }),
      history: adminProcedure.input(z.object({ clientId: z.number().int().positive() })).query(async ({ input }) => {
        const db = await requireDb();
        return db.select().from(appointments).where(eq(appointments.clientId, input.clientId)).orderBy(desc(appointments.startsAt)).limit(100);
      }),
    }),
    appointments: router({
      list: adminProcedure.input(z.object({ start: z.string().datetime(), end: z.string().datetime() })).query(async ({ input }) => {
        const db = await requireDb();
        const rows = await db.select().from(appointments).where(and(lt(appointments.startsAt, new Date(input.end)), gt(appointments.endsAt, new Date(input.start)))).orderBy(asc(appointments.startsAt)).limit(500);
        const ids = [...new Set(rows.map(item => item.clientId))];
        const customerRows = ids.length ? await db.select({ id: clients.id, name: clients.name, email: clients.email, phone: clients.phone }).from(clients).where(inArray(clients.id, ids)) : [];
        const byId = new Map(customerRows.map(row => [row.id, row]));
        return rows.map(row => ({ ...row, client: byId.get(row.clientId) ?? null }));
      }),
      setStatus: adminProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["pending", "confirmed", "cancelled"]) })).mutation(async ({ input }) => {
        const db = await requireDb();
        await db.update(appointments).set({ status: input.status, updatedAt: new Date() }).where(eq(appointments.id, input.id));
        return { ok: true };
      }),
    }),
    blocks: router({
      list: adminProcedure.input(z.object({ start: z.string().datetime(), end: z.string().datetime() })).query(async ({ input }) => {
        const db = await requireDb();
        return db.select().from(calendarBlocks).where(and(lt(calendarBlocks.startsAt, new Date(input.end)), gt(calendarBlocks.endsAt, new Date(input.start)))).orderBy(asc(calendarBlocks.startsAt));
      }),
      create: adminProcedure.input(z.object({ start: z.string().datetime(), end: z.string().datetime(), reason: z.string().trim().min(2).max(200) })).mutation(async ({ input }) => {
        const start = new Date(input.start), end = new Date(input.end);
        if (end <= start || start <= new Date()) throw new TRPCError({ code: "BAD_REQUEST", message: "Informe um intervalo futuro válido." });
        const days: string[] = [];
        let day = localDateKey(start), last = localDateKey(end);
        for (let guard = 0; day <= last && guard < 32; guard += 1, day = addLocalDays(day, 1)) days.push(day);
        if (days.length >= 32) throw new TRPCError({ code: "BAD_REQUEST", message: "O bloqueio deve ter menos de 31 dias." });
        const db = await requireDb();
        await db.transaction(async tx => {
          await lockDays(tx, days);
          if (await overlaps(tx, start, end)) throw new TRPCError({ code: "CONFLICT", message: "Há um agendamento neste intervalo. Remaneje-o antes de bloquear." });
          await tx.insert(calendarBlocks).values({ startsAt: start, endsAt: end, reason: input.reason });
        });
        return { ok: true };
      }),
      remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input }) => {
        const db = await requireDb();
        await db.delete(calendarBlocks).where(eq(calendarBlocks.id, input.id));
        return { ok: true };
      }),
    }),
    services: router({
      list: adminProcedure.query(() => getServices(true)),
      save: adminProcedure.input(z.object({ items: z.array(serviceInput).min(1).max(50) })).mutation(async ({ input }) => {
        const db = await requireDb();
        await db.transaction(async tx => {
          for (const item of input.items) {
            await tx.insert(services).values(item).onDuplicateKeyUpdate({ set: { name: item.name, category: item.category, description: item.description, priceCents: item.priceCents, durationMinutes: item.durationMinutes, active: item.active, sortOrder: item.sortOrder, updatedAt: new Date() } });
          }
        });
        return { ok: true };
      }),
    }),
    settings: router({
      get: adminProcedure.query(() => getSettings()),
      integrationStatus: adminProcedure.query(async () => {
        const db = await requireDb();
        const link = await db.select({ taskUid: scheduledTaskLinks.taskUid }).from(scheduledTaskLinks).where(eq(scheduledTaskLinks.taskKey, "daily-summary")).limit(1);
        const appSecret = Boolean(process.env.NAIL_APP_SESSION_SECRET && process.env.NAIL_APP_SESSION_SECRET.length >= 64);
        return { google: appSecret && Boolean(process.env.GOOGLE_CLIENT_ID), whatsapp: appSecret && Boolean(process.env.META_WHATSAPP_ACCESS_TOKEN && process.env.META_WHATSAPP_PHONE_NUMBER_ID && process.env.NAIL_ADMIN_WHATSAPP), appSecret, dailyTaskUid: link[0]?.taskUid ?? "" };
      }),
      linkDailyTask: adminProcedure.input(z.object({ taskUid: z.string().trim().min(6).max(128) })).mutation(async ({ input }) => {
        const db = await requireDb();
        await db.insert(scheduledTaskLinks).values({ taskKey: "daily-summary", taskUid: input.taskUid }).onDuplicateKeyUpdate({ set: { taskUid: input.taskUid, updatedAt: new Date() } });
        return { ok: true };
      }),
      save: adminProcedure.input(z.object({
        businessName: z.string().trim().min(2).max(120), designerName: z.string().trim().min(2).max(120),
        about: z.string().trim().max(3000), address: z.string().trim().max(300),
        hours: z.array(z.object({ day: z.number().int().min(0).max(6), closed: z.boolean(), open: z.string().regex(timePattern), close: z.string().regex(timePattern) })).length(7),
        signalRule: z.string().trim().max(500), refundRule: z.string().trim().max(500), lateRule: z.string().trim().max(500),
        pixKey: z.string().trim().max(180), videos: z.array(z.string().url().max(1000)).max(8),
      })).mutation(async ({ input }) => {
        const days = new Set(input.hours.map(item => item.day));
        if (days.size !== 7 || input.hours.some(item => !/^\d{2}:\d{2}$/.test(item.open) || !/^\d{2}:\d{2}$/.test(item.close) || Number(item.open.slice(0, 2)) > 23 || Number(item.open.slice(3, 5)) > 59 || Number(item.close.slice(0, 2)) > 23 || Number(item.close.slice(3, 5)) > 59 || (!item.closed && item.open >= item.close))) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Informe os sete dias da semana e horários válidos, com abertura anterior ao fechamento." });
        }
        const db = await requireDb();
        const { signalRule, refundRule, lateRule, ...rest } = input;
        await db.insert(studioSettings).values({ id: 1, ...rest, hoursJson: JSON.stringify(input.hours), policiesJson: JSON.stringify({ signalRule, refundRule, lateRule }), videosJson: JSON.stringify(input.videos) }).onDuplicateKeyUpdate({ set: { businessName: input.businessName, designerName: input.designerName, about: input.about, address: input.address, hoursJson: JSON.stringify(input.hours), policiesJson: JSON.stringify({ signalRule, refundRule, lateRule }), pixKey: input.pixKey, videosJson: JSON.stringify(input.videos), updatedAt: new Date() } });
        return { ok: true };
      }),
    }),
  }),
});

function formatCpf(cpf: string) { return cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4"); }
