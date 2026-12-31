import { sql } from "drizzle-orm";
import { boolean, datetime, index, int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const clients = mysqlTable("nail_clients", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }),
  email: varchar("email", { length: 320 }),
  phone: varchar("phone", { length: 32 }),
  loginProvider: mysqlEnum("loginProvider", ["google", "phone"]).notNull(),
  googleSubject: varchar("googleSubject", { length: 128 }),
  cpfCiphertext: text("cpfCiphertext"),
  cpfLookupHash: varchar("cpfLookupHash", { length: 64 }),
  phoneVerifiedAt: timestamp("phoneVerifiedAt"),
  profileCompletedAt: timestamp("profileCompletedAt"),
  sessionVersion: int("sessionVersion").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [
  uniqueIndex("nail_clients_google_subject_uq").on(table.googleSubject),
  uniqueIndex("nail_clients_phone_uq").on(table.phone),
  uniqueIndex("nail_clients_cpf_hash_uq").on(table.cpfLookupHash),
  index("nail_clients_name_idx").on(table.name),
  index("nail_clients_email_idx").on(table.email),
]);

export const otpChallenges = mysqlTable("nail_otp_challenges", {
  id: int("id").autoincrement().primaryKey(),
  phone: varchar("phone", { length: 32 }).notNull(),
  codeHash: varchar("codeHash", { length: 64 }).notNull(),
  expiresAt: datetime("expiresAt", { mode: "date" }).notNull(),
  attempts: int("attempts").default(0).notNull(),
  lastSentAt: datetime("lastSentAt", { mode: "date" }).notNull(),
  windowStartedAt: datetime("windowStartedAt", { mode: "date" }).default(sql`CURRENT_TIMESTAMP`).notNull(),
  sendCount: int("sendCount").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [uniqueIndex("nail_otp_phone_uq").on(table.phone)]);

export const services = mysqlTable("nail_services", {
  id: varchar("id", { length: 64 }).primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  category: mysqlEnum("category", ["hands", "feet"]).notNull(),
  description: varchar("description", { length: 500 }).notNull(),
  priceCents: int("priceCents").notNull(),
  durationMinutes: int("durationMinutes").notNull(),
  active: boolean("active").default(true).notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [index("nail_services_active_idx").on(table.active, table.sortOrder)]);

export const studioSettings = mysqlTable("nail_studio_settings", {
  id: int("id").primaryKey(),
  businessName: varchar("businessName", { length: 120 }).notNull(),
  designerName: varchar("designerName", { length: 120 }).notNull(),
  about: text("about").notNull(),
  address: varchar("address", { length: 300 }).notNull(),
  hoursJson: text("hoursJson").notNull(),
  policiesJson: text("policiesJson").notNull(),
  pixKey: varchar("pixKey", { length: 180 }).notNull(),
  videosJson: text("videosJson").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const appointments = mysqlTable("nail_appointments", {
  id: int("id").autoincrement().primaryKey(),
  clientId: int("clientId").notNull(),
  serviceIdsJson: text("serviceIdsJson").notNull(),
  serviceNames: varchar("serviceNames", { length: 500 }).notNull(),
  startsAt: datetime("startsAt", { mode: "date" }).notNull(),
  endsAt: datetime("endsAt", { mode: "date" }).notNull(),
  durationMinutes: int("durationMinutes").notNull(),
  priceCents: int("priceCents").notNull(),
  status: mysqlEnum("status", ["pending", "confirmed", "cancelled"]).default("pending").notNull(),
  note: varchar("note", { length: 500 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [index("nail_appointments_start_idx").on(table.startsAt), index("nail_appointments_client_idx").on(table.clientId, table.startsAt), index("nail_appointments_status_idx").on(table.status)]);

export const calendarBlocks = mysqlTable("nail_calendar_blocks", {
  id: int("id").autoincrement().primaryKey(),
  startsAt: datetime("startsAt", { mode: "date" }).notNull(),
  endsAt: datetime("endsAt", { mode: "date" }).notNull(),
  reason: varchar("reason", { length: 200 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("nail_calendar_blocks_range_idx").on(table.startsAt, table.endsAt)]);

export const calendarDayLocks = mysqlTable("nail_calendar_day_locks", {
  day: varchar("day", { length: 10 }).primaryKey(),
});

export const dailySummaryRuns = mysqlTable("nail_daily_summary_runs", {
  day: varchar("day", { length: 10 }).primaryKey(),
  acceptedAt: timestamp("acceptedAt").defaultNow().notNull(),
});

export const scheduledTaskLinks = mysqlTable("nail_scheduled_task_links", {
  taskKey: varchar("taskKey", { length: 64 }).primaryKey(),
  taskUid: varchar("taskUid", { length: 128 }).notNull().unique(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type NailClient = typeof clients.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type ServiceRecord = typeof services.$inferSelect;
