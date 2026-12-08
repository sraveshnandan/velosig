import "server-only";
import { APPWRITE_DATABASE_ID, getAppwriteAdminHeaders, getAppwriteConfig } from "@/lib/appwrite/client";

export type AppwriteRow<T = Record<string, unknown>> = T & {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
};

async function tablesRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { endpoint } = getAppwriteConfig();
  const res = await fetch(`${endpoint}${path}`, {
    method,
    headers: getAppwriteAdminHeaders(),
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) {
    throw new Error(data?.message || `Appwrite TablesDB error (${res.status})`);
  }
  return data;
}

export async function listTableRows<T = Record<string, unknown>>(
  tableId: string,
  queries: string[] = []
): Promise<{ total: number; rows: AppwriteRow<T>[] }> {
  const params = new URLSearchParams();
  for (const q of queries) params.append("queries[]", q);
  const qs = params.toString();
  return tablesRequest(
    "GET",
    `/tablesdb/${APPWRITE_DATABASE_ID}/tables/${tableId}/rows${qs ? `?${qs}` : ""}`
  );
}

export async function getTableRow<T = Record<string, unknown>>(
  tableId: string,
  rowId: string
): Promise<AppwriteRow<T>> {
  return tablesRequest("GET", `/tablesdb/${APPWRITE_DATABASE_ID}/tables/${tableId}/rows/${rowId}`);
}

export async function createTableRow<T = Record<string, unknown>>(
  tableId: string,
  rowId: string,
  data: Record<string, unknown>
): Promise<AppwriteRow<T>> {
  return tablesRequest("POST", `/tablesdb/${APPWRITE_DATABASE_ID}/tables/${tableId}/rows`, {
    rowId,
    data,
  });
}

export async function updateTableRow<T = Record<string, unknown>>(
  tableId: string,
  rowId: string,
  data: Record<string, unknown>
): Promise<AppwriteRow<T>> {
  return tablesRequest("PATCH", `/tablesdb/${APPWRITE_DATABASE_ID}/tables/${tableId}/rows/${rowId}`, {
    data,
  });
}

export async function deleteTableRow(tableId: string, rowId: string): Promise<void> {
  await tablesRequest("DELETE", `/tablesdb/${APPWRITE_DATABASE_ID}/tables/${tableId}/rows/${rowId}`);
}
