// Emit the column names and serialized value types used by db/appwrite-db.ts.
import { isTable } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "../db/schema.ts";

function describe(table) {
  const { name, columns, indexes } = getTableConfig(table);
  const keys = indexes.map(({ config }) => ({
    key: config.name.slice(0, 36),
    type: config.unique ? "unique" : "key",
    attributes: config.columns.map((column) => column.name),
  }));
  for (const column of columns) {
    if (column.isUnique || column.primary) {
      keys.push({ key: "unique_" + column.name, type: "unique", attributes: [column.name] });
    }
  }
  const fields = columns.map((column) => {
    const field = { key: column.name, required: column.notNull };
    switch (column.columnType) {
      case "PgUUID": return { ...field, type: "varchar", size: 36 };
      case "PgSerial":
      case "PgInteger": return { ...field, type: "integer" };
      case "PgTimestamp": return { ...field, type: "datetime" };
      case "PgBoolean": return { ...field, type: "boolean" };
      case "PgArray":
      case "PgJsonb": return { ...field, type: "mediumtext" };
      case "PgEnumColumn": return { ...field, type: "varchar", size: 64 };
      case "PgText": {
        const indexed = keys.some((index) => index.attributes.includes(column.name));
        if (!indexed) return { ...field, type: "mediumtext" };
        const size = ["website", "post_url"].includes(column.name) ? 700 : 320;
        return { ...field, type: "varchar", size };
      }
      default: throw new Error("Unsupported column type: " + column.columnType);
    }
  });
  return { tableId: name, name, columns: fields, indexes: keys, permissions: [] };
}

console.log(JSON.stringify(Object.values(schema).filter(isTable).map(describe)));
