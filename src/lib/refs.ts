import { getDb } from "./db";

// Existence checks for ids that arrive from the client. Foreign keys are enforced by SQLite,
// so inserting a row that points at a missing car/category/vendor used to surface as an
// unhandled "FOREIGN KEY constraint failed" (HTTP 500). Callers use these to answer 400/404.
function rowExists(table: "cars" | "categories" | "vendors", id: number): boolean {
  return Boolean(getDb().prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(id));
}

export const carExists = (id: number) => rowExists("cars", id);
export const categoryExists = (id: number) => rowExists("categories", id);
export const vendorExists = (id: number) => rowExists("vendors", id);
