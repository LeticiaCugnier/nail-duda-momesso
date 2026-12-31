import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from "@shared/const";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";

const t = initTRPC.context<TrpcContext>().create({ transformer: superjson });
export const router = t.router;
export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  return next({ ctx: { ...ctx, user: ctx.user } });
}));

export const clientProcedure = t.procedure.use(t.middleware(async ({ ctx, next }) => {
  if (!ctx.client) throw new TRPCError({ code: "UNAUTHORIZED", message: "Entre na sua conta para continuar." });
  return next({ ctx: { ...ctx, client: ctx.client } });
}));

export const adminProcedure = t.procedure.use(t.middleware(async ({ ctx, next }) => {
  const configuredAdmin = (process.env.NAIL_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const authenticatedEmail = (ctx.user?.email ?? "").trim().toLowerCase();
  const isConfiguredAdmin = Boolean(configuredAdmin) && authenticatedEmail === configuredAdmin;
  const isPlatformOwner = Boolean(ctx.user && ctx.user.role === "admin");
  if (!ctx.user || (!isConfiguredAdmin && !isPlatformOwner)) {
    throw new TRPCError({ code: ctx.user ? "FORBIDDEN" : "UNAUTHORIZED", message: ctx.user ? NOT_ADMIN_ERR_MSG : UNAUTHED_ERR_MSG });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
}));
