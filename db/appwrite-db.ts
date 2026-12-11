import "server-only";
import { asc, desc, getTableColumns, getTableName, isTable, type SQL, type Table } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import * as schema from "@/db/schema";

const dialect = new PgDialect();
const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "6b182c670010844b71e9";

function appwriteCfg() {
  const endpoint = (process.env.APPWRITE_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || "").replace(/\/+$/, "");
  const projectId = process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID || "";
  const apiKey = process.env.APPWRITE_API_KEY?.trim() || "";
  if (!endpoint || !projectId || !apiKey) {
    throw new Error("APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, and APPWRITE_API_KEY must be set");
  }
  return { endpoint, projectId, apiKey };
}

async function awFetch<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { endpoint, projectId, apiKey } = appwriteCfg();
  const res = await fetch(`${endpoint}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      "x-appwrite-project": projectId,
      "x-appwrite-key": apiKey,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) {
    throw new Error(data?.message || `Appwrite TablesDB error (${res.status}) on ${method} ${path}`);
  }
  return data;
}

type ColMeta = {
  jsKey: string;
  sqlName: string;
  isDate: boolean;
  isJson: boolean;
  isArray: boolean;
  isUuid: boolean;
  isSerial: boolean;
  hasDefault: boolean;
  defaultVal: unknown;
};

type TableMeta = {
  tableName: string;
  cols: ColMeta[];
  bySqlName: Map<string, ColMeta>;
  byJsKey: Map<string, ColMeta>;
};

const tableMetaCache = new WeakMap<object, TableMeta>();
const tableByName = new Map<string, Table>();

for (const val of Object.values(schema)) {
  if (val && typeof val === "object" && Symbol.for("drizzle:Name") in val) {
    tableByName.set(getTableName(val as Table), val as Table);
  }
}

function getMeta(table: Table): TableMeta {
  const cached = tableMetaCache.get(table);
  if (cached) return cached;
  const tableName = getTableName(table);
  const columns = getTableColumns(table);
  const cols: ColMeta[] = [];
  const bySqlName = new Map<string, ColMeta>();
  const byJsKey = new Map<string, ColMeta>();

  for (const [jsKey, col] of Object.entries(columns)) {
    const c = col as unknown as {
      name: string;
      columnType?: string;
      dataType?: string;
      hasDefault?: boolean;
      default?: unknown;
    };
    const ct = c.columnType ?? "";
    const meta: ColMeta = {
      jsKey,
      sqlName: c.name,
      isDate: ct === "PgTimestamp" || c.dataType === "date",
      isJson: ct === "PgJsonb" || c.dataType === "json",
      isArray: ct === "PgArray" || c.dataType === "array",
      isUuid: ct === "PgUUID",
      isSerial: ct === "PgSerial",
      hasDefault: Boolean(c.hasDefault),
      defaultVal: c.default,
    };
    cols.push(meta);
    bySqlName.set(c.name, meta);
    byJsKey.set(jsKey, meta);
  }

  const out: TableMeta = { tableName, cols, bySqlName, byJsKey };
  tableMetaCache.set(table, out);
  return out;
}

function hydrateRow(table: Table, raw: Record<string, unknown>): Record<string, unknown> {
  const meta = getMeta(table);
  const out: Record<string, unknown> = {};
  for (const col of meta.cols) {
    let val = raw[col.sqlName];
    if (val === undefined) val = null;
    if (val !== null) {
      if (col.isDate && typeof val === "string") {
        val = new Date(val);
      } else if ((col.isJson || col.isArray) && typeof val === "string") {
        try {
          val = JSON.parse(val);
        } catch {
          // keep string if invalid JSON
        }
      }
    }
    out[col.jsKey] = val;
  }
  if (raw.$id !== undefined) out.$id = raw.$id;
  return out;
}

function dehydrateValue(col: ColMeta, val: unknown): unknown {
  if (val === undefined || val === null) return null;
  if (col.isDate) {
    return val instanceof Date ? val.toISOString() : new Date(String(val)).toISOString();
  }
  if (col.isJson || col.isArray || typeof val === "object") {
    return JSON.stringify(val);
  }
  return val;
}

function qStr(method: string, attribute: string, values?: unknown[]): string {
  return JSON.stringify(values !== undefined ? { method, attribute, values } : { method, attribute });
}

function serializeParam(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  return v;
}

/**
 * Extracts simple top-level AND clauses for Appwrite's indexed Query API.
 */
function toAppwriteQueries(tableName: string, whereSql?: SQL, orders?: Array<{ col: string; dir: "asc" | "desc" }>, limitVal?: number): string[] {
  const queries: string[] = [];
  if (whereSql) {
    const { sql, params } = dialect.sqlToQuery(whereSql);
    // Strip outer parens for top-level AND splitting
    const stripped = sql.trim().replace(/^\((.*)\)$/, "$1");
    // Only push top-level AND clauses when there's no top-level OR
    if (!/\bor\b/i.test(stripped)) {
      const parts = stripped.split(/\s+and\s+/i);
      for (const part of parts) {
        const eqM = part.match(/^"([^"]+)"\."([^"]+)"\s*=\s*\$(\d+)$/);
        if (eqM && eqM[1] === tableName) {
          queries.push(qStr("equal", eqM[2], [serializeParam(params[Number(eqM[3]) - 1])]));
          continue;
        }
        const inM = part.match(/^"([^"]+)"\."([^"]+)"\s+in\s+\(([^)]+)\)$/i);
        if (inM && inM[1] === tableName) {
          const vals = [...inM[3].matchAll(/\$(\d+)/g)].map((m) => serializeParam(params[Number(m[1]) - 1]));
          if (vals.length) queries.push(qStr("equal", inM[2], vals));
          continue;
        }
        const gteM = part.match(/^"([^"]+)"\."([^"]+)"\s*>=\s*\$(\d+)/);
        if (gteM && gteM[1] === tableName) {
          queries.push(qStr("greaterThanEqual", gteM[2], [serializeParam(params[Number(gteM[3]) - 1])]));
          continue;
        }
        const ltM = part.match(/^"([^"]+)"\."([^"]+)"\s*<\s*\$(\d+)/);
        if (ltM && ltM[1] === tableName) {
          queries.push(qStr("lessThan", ltM[2], [serializeParam(params[Number(ltM[3]) - 1])]));
          continue;
        }
        const nullM = part.match(/^"([^"]+)"\."([^"]+)"\s+is\s+null$/i);
        if (nullM && nullM[1] === tableName) {
          queries.push(qStr("isNull", nullM[2]));
          continue;
        }
        const notNullM = part.match(/^"([^"]+)"\."([^"]+)"\s+is\s+not\s+null$/i);
        if (notNullM && notNullM[1] === tableName) {
          queries.push(qStr("isNotNull", notNullM[2]));
        }
      }
    }
  }
  if (orders) {
    for (const o of orders) {
      queries.push(qStr(o.dir === "desc" ? "orderDesc" : "orderAsc", o.col));
    }
  }
  queries.push(qStr("limit", "", [limitVal ?? 500]));
  return queries;
}

/**
 * Evaluates a Drizzle SQL expression against a row map { [tableName]: hydratedRow }.
 */
function evalPredicate(whereSql: SQL, rowMap: Record<string, Record<string, unknown>>): boolean {
  const { sql, params } = dialect.sqlToQuery(whereSql);
  return evalSqlText(sql, params, rowMap);
}

function getColVal(tableName: string, sqlCol: string, rowMap: Record<string, Record<string, unknown>>): unknown {
  const table = tableByName.get(tableName);
  const row = rowMap[tableName];
  if (!table || !row) return undefined;
  const meta = getMeta(table).bySqlName.get(sqlCol);
  return meta ? row[meta.jsKey] : row[sqlCol];
}

function cmpVal(v: unknown): number | string | boolean | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.getTime();
  return v as number | string | boolean;
}

function evalSqlText(expr: string, params: unknown[], rowMap: Record<string, Record<string, unknown>>): boolean {
  const s = expr.trim();
  // Strip balanced outer parentheses
  if (s.startsWith("(") && s.endsWith(")")) {
    let depth = 0;
    let balanced = true;
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i] === "(") depth++;
      else if (s[i] === ")") depth--;
      if (depth === 0) {
        balanced = false;
        break;
      }
    }
    if (balanced) return evalSqlText(s.slice(1, -1), params, rowMap);
  }

  // Split top-level OR
  const orParts = splitTopLevel(s, "or");
  if (orParts.length > 1) return orParts.some((p) => evalSqlText(p, params, rowMap));

  // Split top-level AND
  const andParts = splitTopLevel(s, "and");
  if (andParts.length > 1) return andParts.every((p) => evalSqlText(p, params, rowMap));

  // coalesce("t"."a", "t"."b") < $N::timestamp
  const coalM = s.match(/^coalesce\("([^"]+)"\."([^"]+)",\s*"([^"]+)"\."([^"]+)"\)\s*<\s*\$(\d+)/i);
  if (coalM) {
    const v1 = getColVal(coalM[1], coalM[2], rowMap);
    const v2 = getColVal(coalM[3], coalM[4], rowMap);
    const lhs = cmpVal(v1 ?? v2);
    const rhs = cmpVal(params[Number(coalM[5]) - 1] instanceof Date ? params[Number(coalM[5]) - 1] : new Date(String(params[Number(coalM[5]) - 1])));
    return lhs !== null && rhs !== null && lhs < rhs;
  }

  // "t"."c" @> $N::jsonb
  const jsonContainsM = s.match(/^"([^"]+)"\."([^"]+)"\s*@>\s*\$(\d+)/);
  if (jsonContainsM) {
    const val = getColVal(jsonContainsM[1], jsonContainsM[2], rowMap);
    let needle = params[Number(jsonContainsM[3]) - 1];
    if (typeof needle === "string") {
      try {
        needle = JSON.parse(needle);
      } catch {}
    }
    if (Array.isArray(val) && Array.isArray(needle)) {
      return needle.every((n) => val.includes(n));
    }
    return false;
  }

  // "t"."c" is (not) null
  const nullM = s.match(/^"([^"]+)"\."([^"]+)"\s+is\s+(not\s+)?null$/i);
  if (nullM) {
    const val = getColVal(nullM[1], nullM[2], rowMap);
    return nullM[3] ? val !== null && val !== undefined : val === null || val === undefined;
  }

  // "t"."c" in ($1, $2)
  const inM = s.match(/^"([^"]+)"\."([^"]+)"\s+in\s+\(([^)]+)\)$/i);
  if (inM) {
    const val = cmpVal(getColVal(inM[1], inM[2], rowMap));
    const list = [...inM[3].matchAll(/\$(\d+)/g)].map((m) => cmpVal(params[Number(m[1]) - 1]));
    return list.includes(val);
  }

  // "t"."c" ilike $N
  const ilikeM = s.match(/^"([^"]+)"\."([^"]+)"\s+ilike\s+\$(\d+)$/i);
  if (ilikeM) {
    const val = String(getColVal(ilikeM[1], ilikeM[2], rowMap) ?? "").toLowerCase();
    const pat = String(params[Number(ilikeM[3]) - 1] ?? "").toLowerCase().replace(/^%|%$/g, "");
    return val.includes(pat);
  }

  // "t"."c" <op> $N
  const cmpM = s.match(/^"([^"]+)"\."([^"]+)"\s*(=|!=|<>|>=|<=|>|<)\s*\$(\d+)(?:::\w+)?$/);
  if (cmpM) {
    const rawL = getColVal(cmpM[1], cmpM[2], rowMap);
    const rawR = params[Number(cmpM[4]) - 1];
    const lhs = cmpVal(rawL);
    const rhs = cmpVal(rawL instanceof Date && typeof rawR === "string" ? new Date(rawR) : rawR);
    switch (cmpM[3]) {
      case "=": return lhs === rhs;
      case "!=":
      case "<>": return lhs !== rhs;
      case ">=": return lhs !== null && rhs !== null && lhs >= rhs;
      case "<=": return lhs !== null && rhs !== null && lhs <= rhs;
      case ">": return lhs !== null && rhs !== null && lhs > rhs;
      case "<": return lhs !== null && rhs !== null && lhs < rhs;
    }
  }

  // "t1"."c1" = "t2"."c2" (join condition)
  const joinM = s.match(/^"([^"]+)"\."([^"]+)"\s*=\s*"([^"]+)"\."([^"]+)"$/);
  if (joinM) {
    return cmpVal(getColVal(joinM[1], joinM[2], rowMap)) === cmpVal(getColVal(joinM[3], joinM[4], rowMap));
  }

  return true;
}

function splitTopLevel(s: string, kw: "and" | "or"): string[] {
  const parts: string[] = [];
  let depth = 0;
  let last = 0;
  const re = new RegExp(`\\s+${kw}\\s+`, "gi");
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")") depth--;
    else if (depth === 0) {
      re.lastIndex = i;
      const m = re.exec(s);
      if (m && m.index === i) {
        parts.push(s.slice(last, i));
        i += m[0].length - 1;
        last = i + 1;
      }
    }
  }
  parts.push(s.slice(last));
  return parts;
}

async function fetchRawRows(table: Table, queries: string[]): Promise<Record<string, unknown>[]> {
  const meta = getMeta(table);
  const res = await awFetch<{ rows: Record<string, unknown>[] }>(
    "GET",
    `/tablesdb/${DATABASE_ID}/tables/${meta.tableName}/rows?${queries.map((q) => `queries[]=${encodeURIComponent(q)}`).join("&")}`
  );
  return (res.rows ?? []).map((r) => hydrateRow(table, r));
}

function parseOrders(orderExprs: unknown[]): Array<{ tableName: string; col: string; jsKey: string; dir: "asc" | "desc" }> {
  const out: Array<{ tableName: string; col: string; jsKey: string; dir: "asc" | "desc" }> = [];
  for (const expr of orderExprs) {
    if (!expr) continue;
    if (typeof expr === "object" && "table" in expr && "name" in expr) {
      const f = expr as { table: Table; name: string };
      const tName = getTableName(f.table);
      const colMeta = getMeta(f.table).bySqlName.get(f.name);
      out.push({ tableName: tName, col: f.name, jsKey: colMeta?.jsKey ?? f.name, dir: "asc" });
      continue;
    }
    const { sql } = dialect.sqlToQuery(expr as SQL);
    const m = sql.match(/"([^"]+)"\."([^"]+)"(?:\s+(asc|desc))?/i);
    if (m) {
      const table = tableByName.get(m[1]);
      const colMeta = table ? getMeta(table).bySqlName.get(m[2]) : undefined;
      out.push({ tableName: m[1], col: m[2], jsKey: colMeta?.jsKey ?? m[2], dir: (m[3]?.toLowerCase() as "asc" | "desc") || "asc" });
    }
  }
  return out;
}

function resolveField(field: unknown, rowMap: Record<string, Record<string, unknown>>, groupRows?: Record<string, Record<string, unknown>>[]): unknown {
  if (field && typeof field === "object" && isTable(field)) {
    return rowMap[getTableName(field)] ?? null;
  }
  if (field && typeof field === "object" && "table" in field && "name" in field) {
    const f = field as { table: Table; name: string };
    const tName = getTableName(f.table);
    return getColVal(tName, f.name, rowMap);
  }
  if (field && typeof field === "object" && !("queryChunks" in field) && !("toQuery" in field)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(field)) {
      out[k] = resolveField(v, rowMap, groupRows);
    }
    return out;
  }
  // SQL aggregate (count(), count(*) filter (...))
  const { sql } = dialect.sqlToQuery(field as SQL);
  const rowsToCount = groupRows ?? [rowMap];
  if (/^count\(\*\)$/i.test(sql.trim()) || /^count\("[^"]+"\."[^"]+"\)$/i.test(sql.trim())) {
    const m = sql.match(/^count\("([^"]+)"\."([^"]+)"\)/i);
    if (m) return rowsToCount.filter((rm) => getColVal(m[1], m[2], rm) !== null && getColVal(m[1], m[2], rm) !== undefined).length;
    return rowsToCount.length;
  }
  const filterM = sql.match(/count\(\*\)\s+filter\s*\(where\s+(.+)\)/i);
  if (filterM) {
    return rowsToCount.filter((rm) => evalSqlText(filterM[1], dialect.sqlToQuery(field as SQL).params, rm)).length;
  }
  return null;
}

class SelectBuilder {
  private fields?: Record<string, unknown>;
  private baseTable!: Table;
  private joins: Array<{ type: "inner" | "left"; table: Table; on: SQL }> = [];
  private whereSql?: SQL;
  private orderExprs: unknown[] = [];
  private groupExprs: unknown[] = [];
  private limitNum?: number;

  constructor(fields?: Record<string, unknown>) {
    this.fields = fields;
  }

  from(table: Table) {
    this.baseTable = table;
    return this;
  }
  innerJoin(table: Table, on: SQL) {
    this.joins.push({ type: "inner", table, on });
    return this;
  }
  leftJoin(table: Table, on: SQL) {
    this.joins.push({ type: "left", table, on });
    return this;
  }
  where(cond?: SQL) {
    this.whereSql = cond;
    return this;
  }
  orderBy(...exprs: unknown[]) {
    this.orderExprs = exprs;
    return this;
  }
  groupBy(...exprs: unknown[]) {
    this.groupExprs = exprs;
    return this;
  }
  limit(n: number) {
    this.limitNum = n;
    return this;
  }

  async execute(): Promise<unknown[]> {
    const baseName = getTableName(this.baseTable);
    const parsedOrders = parseOrders(this.orderExprs);
    const baseOrders = parsedOrders.filter((o) => o.tableName === baseName).map((o) => ({ col: o.col, dir: o.dir }));
    const baseRows = await fetchRawRows(
      this.baseTable,
      toAppwriteQueries(baseName, this.whereSql, baseOrders, this.joins.length || this.groupExprs.length ? 500 : this.limitNum)
    );

    let rowMaps: Record<string, Record<string, unknown>>[] = baseRows.map((r) => ({ [baseName]: r }));

    for (const j of this.joins) {
      const jName = getTableName(j.table);
      const jRows = await fetchRawRows(j.table, [qStr("limit", "", [500])]);
      const next: Record<string, Record<string, unknown>>[] = [];
      for (const rm of rowMaps) {
        const matches = jRows.filter((jr) => evalPredicate(j.on, { ...rm, [jName]: jr }));
        if (matches.length) {
          for (const m of matches) next.push({ ...rm, [jName]: m });
        } else if (j.type === "left") {
          next.push({ ...rm, [jName]: {} });
        }
      }
      rowMaps = next;
    }

    if (this.whereSql) {
      rowMaps = rowMaps.filter((rm) => evalPredicate(this.whereSql!, rm));
    }

    // Check if fields contain aggregate count(). A nested table selection (e.g. `{ run: leadRuns }`)
    // is a plain field, not an aggregate — treating it as one made empty results return `[{ run: null }]`.
    const isAggExpr = (f: unknown) =>
      Boolean(
        f &&
          typeof f === "object" &&
          !isTable(f) &&
          !("table" in f && "name" in f) &&
          ("queryChunks" in f || "toQuery" in f)
      );
    const hasAgg = this.groupExprs.length > 0 || Boolean(this.fields && Object.values(this.fields).some(isAggExpr));

    if (hasAgg && this.fields) {
      if (this.groupExprs.length === 0) {
        const out: Record<string, unknown> = {};
        for (const [k, f] of Object.entries(this.fields)) {
          out[k] = resolveField(f, rowMaps[0] ?? {}, rowMaps);
        }
        return [out];
      }
      const groups = new Map<string, Record<string, Record<string, unknown>>[]>();
      for (const rm of rowMaps) {
        const keyParts = this.groupExprs.map((g) => {
          const col = g as { table: Table; name: string };
          return String(getColVal(getTableName(col.table), col.name, rm) ?? "");
        });
        const gk = keyParts.join("::");
        if (!groups.has(gk)) groups.set(gk, []);
        groups.get(gk)!.push(rm);
      }
      let outRows = [...groups.values()].map((grp) => {
        const out: Record<string, unknown> = {};
        for (const [k, f] of Object.entries(this.fields!)) {
          out[k] = resolveField(f, grp[0], grp);
        }
        return out;
      });
      if (this.limitNum !== undefined) outRows = outRows.slice(0, this.limitNum);
      return outRows;
    }

    // Sort in memory for multi-table or complex orders
    if (parsedOrders.length) {
      rowMaps.sort((a, b) => {
        for (const o of parsedOrders) {
          const av = cmpVal(getColVal(o.tableName, o.col, a));
          const bv = cmpVal(getColVal(o.tableName, o.col, b));
          if (av === bv) continue;
          if (av === null) return 1;
          if (bv === null) return -1;
          const res = av < bv ? -1 : 1;
          return o.dir === "desc" ? -res : res;
        }
        return 0;
      });
    }

    if (this.limitNum !== undefined) rowMaps = rowMaps.slice(0, this.limitNum);

    if (!this.fields) {
      if (!this.joins.length) return rowMaps.map((rm) => rm[baseName]);
      return rowMaps;
    }

    return rowMaps.map((rm) => {
      const out: Record<string, unknown> = {};
      for (const [k, f] of Object.entries(this.fields!)) {
        out[k] = resolveField(f, rm);
      }
      return out;
    });
  }

  then<TResult1 = unknown[], TResult2 = never>(
    onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }
  catch<TResult = never>(onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null): Promise<unknown[] | TResult> {
    return this.execute().catch(onrejected);
  }
  finally(onfinally?: (() => void) | null): Promise<unknown[]> {
    return this.execute().finally(onfinally);
  }
}

class InsertBuilder {
  private table: Table;
  private rows: Record<string, unknown>[] = [];
  private conflictTarget?: { cols: string[]; set?: Record<string, unknown>; doNothing?: boolean };
  private retFields?: Record<string, unknown>;

  constructor(table: Table) {
    this.table = table;
  }

  values(vals: Record<string, unknown> | Record<string, unknown>[]) {
    this.rows = Array.isArray(vals) ? vals : [vals];
    return this;
  }

  onConflictDoUpdate(opts: { target: unknown; set: Record<string, unknown> }) {
    const targets = Array.isArray(opts.target) ? opts.target : [opts.target];
    this.conflictTarget = {
      cols: targets.map((t) => (t as { name: string }).name),
      set: opts.set,
    };
    return this;
  }

  onConflictDoNothing() {
    this.conflictTarget = { cols: [], doNothing: true };
    return this;
  }

  returning(fields?: Record<string, unknown>) {
    this.retFields = fields ?? {};
    return this;
  }

  async execute(): Promise<unknown[]> {
    const meta = getMeta(this.table);
    const out: Record<string, unknown>[] = [];

    for (const input of this.rows) {
      const rowData: Record<string, unknown> = {};
      for (const col of meta.cols) {
        if (input[col.jsKey] !== undefined) {
          rowData[col.sqlName] = dehydrateValue(col, input[col.jsKey]);
        } else if (col.isUuid && col.jsKey === "id") {
          rowData[col.sqlName] = crypto.randomUUID();
        } else if (col.isDate && col.hasDefault) {
          rowData[col.sqlName] = new Date().toISOString();
        } else if (col.hasDefault && col.defaultVal !== undefined && typeof col.defaultVal !== "object") {
          rowData[col.sqlName] = col.defaultVal;
        } else if ((col.isArray || col.isJson) && col.hasDefault) {
          rowData[col.sqlName] = JSON.stringify(col.defaultVal ?? []);
        }
      }

      // Handle serial ID (users.id)
      const idCol = meta.byJsKey.get("id");
      if (idCol?.isSerial && rowData.id === undefined) {
        const existing = await fetchRawRows(this.table, [qStr("orderDesc", "id"), qStr("limit", "", [1])]);
        const maxId = Number(existing[0]?.id ?? 0);
        rowData.id = maxId + 1;
      }

      if (this.conflictTarget && !this.conflictTarget.doNothing && this.conflictTarget.cols.length) {
        const colName = this.conflictTarget.cols[0];
        const matchVal = rowData[colName];
        if (matchVal !== undefined && matchVal !== null) {
          const existing = await fetchRawRows(this.table, [qStr("equal", colName, [matchVal]), qStr("limit", "", [1])]);
          if (existing.length) {
            const patch: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(this.conflictTarget.set ?? {})) {
              const cm = meta.byJsKey.get(k);
              if (cm) patch[cm.sqlName] = dehydrateValue(cm, v);
            }
            const updated = await awFetch<Record<string, unknown>>(
              "PATCH",
              `/tablesdb/${DATABASE_ID}/tables/${meta.tableName}/rows/${String(existing[0].$id)}`,
              { data: patch }
            );
            out.push(hydrateRow(this.table, updated));
            continue;
          }
        }
      }

      const rawId = rowData.id != null ? String(rowData.id).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 36) : "unique()";
      const createRow = () =>
        awFetch<Record<string, unknown>>(
          "POST",
          `/tablesdb/${DATABASE_ID}/tables/${meta.tableName}/rows`,
          { rowId: rawId, data: rowData }
        );
      try {
        const created = await createRow();
        out.push(hydrateRow(this.table, created));
      } catch (err) {
        if (this.conflictTarget?.doNothing && /already exists|409/i.test((err as Error).message)) {
          continue;
        }
        // Lead media columns may not exist as Appwrite attributes yet (they're
        // created in the Console); drop them and retry so lead saves never break.
        if (
          /author_image_url|post_image_url/.test((err as Error).message) &&
          ("author_image_url" in rowData || "post_image_url" in rowData)
        ) {
          delete rowData.author_image_url;
          delete rowData.post_image_url;
          const created = await createRow();
          out.push(hydrateRow(this.table, created));
          continue;
        }
        throw err;
      }
    }

    if (!this.retFields) return out;
    if (Object.keys(this.retFields).length === 0) return out;
    return out.map((r) => {
      const projected: Record<string, unknown> = {};
      for (const [k, f] of Object.entries(this.retFields!)) {
        const col = f as { name: string };
        const cm = meta.bySqlName.get(col.name);
        projected[k] = cm ? r[cm.jsKey] : r[col.name];
      }
      return projected;
    });
  }

  then<TResult1 = unknown[], TResult2 = never>(
    onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }
  catch<TResult = never>(onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null): Promise<unknown[] | TResult> {
    return this.execute().catch(onrejected);
  }
  finally(onfinally?: (() => void) | null): Promise<unknown[]> {
    return this.execute().finally(onfinally);
  }
}

class UpdateBuilder {
  private table: Table;
  private patch: Record<string, unknown> = {};
  private whereSql?: SQL;
  private retFields?: Record<string, unknown>;

  constructor(table: Table) {
    this.table = table;
  }

  set(vals: Record<string, unknown>) {
    this.patch = vals;
    return this;
  }

  where(cond?: SQL) {
    this.whereSql = cond;
    return this;
  }

  returning(fields?: Record<string, unknown>) {
    this.retFields = fields ?? {};
    return this;
  }

  async execute(): Promise<unknown[]> {
    const meta = getMeta(this.table);
    const matching = (await new SelectBuilder().from(this.table).where(this.whereSql).execute()) as Record<string, unknown>[];
    const patchData: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(this.patch)) {
      if (v === undefined) continue;
      const cm = meta.byJsKey.get(k);
      if (cm) patchData[cm.sqlName] = dehydrateValue(cm, v);
    }

    const updatedRows: Record<string, unknown>[] = [];
    for (const row of matching) {
      const patchRow = (data: Record<string, unknown>) =>
        awFetch<Record<string, unknown>>(
          "PATCH",
          `/tablesdb/${DATABASE_ID}/tables/${meta.tableName}/rows/${String(row.$id)}`,
          { data }
        );
      let updated: Record<string, unknown>;
      try {
        updated = await patchRow(patchData);
      } catch (err) {
        // Same media-column guard as inserts: never fail an update over
        // optional image attributes that may not exist in Appwrite yet.
        if (
          /author_image_url|post_image_url/.test((err as Error).message) &&
          ("author_image_url" in patchData || "post_image_url" in patchData)
        ) {
          const retry = { ...patchData };
          delete retry.author_image_url;
          delete retry.post_image_url;
          updated = await patchRow(retry);
        } else {
          throw err;
        }
      }
      updatedRows.push(hydrateRow(this.table, updated));
    }

    if (!this.retFields || Object.keys(this.retFields).length === 0) return updatedRows;
    return updatedRows.map((r) => {
      const projected: Record<string, unknown> = {};
      for (const [k, f] of Object.entries(this.retFields!)) {
        const col = f as { name: string };
        const cm = meta.bySqlName.get(col.name);
        projected[k] = cm ? r[cm.jsKey] : r[col.name];
      }
      return projected;
    });
  }

  then<TResult1 = unknown[], TResult2 = never>(
    onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }
  catch<TResult = never>(onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null): Promise<unknown[] | TResult> {
    return this.execute().catch(onrejected);
  }
  finally(onfinally?: (() => void) | null): Promise<unknown[]> {
    return this.execute().finally(onfinally);
  }
}

class DeleteBuilder {
  private table: Table;
  private whereSql?: SQL;
  private retFields?: Record<string, unknown>;

  constructor(table: Table) {
    this.table = table;
  }

  where(cond?: SQL) {
    this.whereSql = cond;
    return this;
  }

  returning(fields?: Record<string, unknown>) {
    this.retFields = fields ?? {};
    return this;
  }

  async execute(): Promise<unknown[]> {
    const meta = getMeta(this.table);
    const matching = (await new SelectBuilder().from(this.table).where(this.whereSql).execute()) as Record<string, unknown>[];
    for (const row of matching) {
      await awFetch("DELETE", `/tablesdb/${DATABASE_ID}/tables/${meta.tableName}/rows/${String(row.$id)}`);
    }
    if (!this.retFields || Object.keys(this.retFields).length === 0) return matching;
    return matching;
  }

  then<TResult1 = unknown[], TResult2 = never>(
    onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }
  catch<TResult = never>(onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null): Promise<unknown[] | TResult> {
    return this.execute().catch(onrejected);
  }
  finally(onfinally?: (() => void) | null): Promise<unknown[]> {
    return this.execute().finally(onfinally);
  }
}

function makeQueryApi() {
  // Drizzle's relational API accepts orderBy as a callback `(table, { asc, desc }) => [...]`.
  const resolveOrderBy = (table: Table, orderBy: unknown): unknown[] => {
    if (!orderBy) return [];
    const exprs =
      typeof orderBy === "function"
        ? (orderBy as (t: Table, ops: { asc: typeof asc; desc: typeof desc }) => unknown)(table, { asc, desc })
        : orderBy;
    return Array.isArray(exprs) ? exprs : [exprs];
  };
  const api: Record<string, { findFirst: (opts?: { where?: SQL; orderBy?: unknown }) => Promise<unknown>; findMany: (opts?: { where?: SQL; orderBy?: unknown; limit?: number }) => Promise<unknown[]> }> = {};
  for (const [exportName, val] of Object.entries(schema)) {
    if (val && typeof val === "object" && Symbol.for("drizzle:Name") in val) {
      const table = val as Table;
      api[exportName] = {
        async findFirst(opts) {
          const rows = await new SelectBuilder()
            .from(table)
            .where(opts?.where)
            .orderBy(...resolveOrderBy(table, opts?.orderBy))
            .limit(1)
            .execute();
          return rows[0] ?? undefined;
        },
        async findMany(opts) {
          return new SelectBuilder()
            .from(table)
            .where(opts?.where)
            .orderBy(...resolveOrderBy(table, opts?.orderBy))
            .limit(opts?.limit ?? 100)
            .execute();
        },
      };
    }
  }
  return api;
}

type AppwriteDb = {
  select: (fields?: Record<string, unknown>) => SelectBuilder;
  insert: (table: Table) => InsertBuilder;
  update: (table: Table) => UpdateBuilder;
  delete: (table: Table) => DeleteBuilder;
  execute: (_sql?: SQL) => Promise<never[]>;
  transaction: <T>(fn: (tx: AppwriteDb) => Promise<T>) => Promise<T>;
  query: ReturnType<typeof makeQueryApi>;
};

export function createAppwriteDb(): AppwriteDb {
  const dbInstance: AppwriteDb = {
    select: (fields?: Record<string, unknown>) => new SelectBuilder(fields),
    insert: (table: Table) => new InsertBuilder(table),
    update: (table: Table) => new UpdateBuilder(table),
    delete: (table: Table) => new DeleteBuilder(table),
    execute: async (_sql?: SQL) => {
      void _sql;
      return [];
    },
    transaction: async <T>(fn: (tx: AppwriteDb) => Promise<T>) => fn(dbInstance),
    query: makeQueryApi(),
  };
  return dbInstance;
}
