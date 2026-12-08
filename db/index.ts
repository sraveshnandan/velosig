import type { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";
import { createAppwriteDb } from "@/db/appwrite-db";

export const db = createAppwriteDb() as unknown as ReturnType<typeof drizzle<typeof schema>>;
export * from "@/db/schema";
