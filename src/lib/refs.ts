import { dbGet } from "./db";

// Existence checks for ids that arrive from the client so missing foreign keys
// return clean 400/404 responses instead of constraint violation 500s.
async function rowExists(table: "cars" | "categories" | "vendors", id: number): Promise<boolean> {
  return Boolean(await dbGet(`SELECT 1 FROM ${table} WHERE id = ?`, [id]));
}

export const carExists = (id: number) => rowExists("cars", id);
export const categoryExists = (id: number) => rowExists("categories", id);
export const vendorExists = (id: number) => rowExists("vendors", id);
