import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";

// Tables and the photo bucket are created by supabase/schema.sql.
const app = new Hono();
const PREFIX = "/make-server-4d3f1602";
const BUCKET = "grocery-photos";
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

app.use("*", logger(console.log));
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

const ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
function randomName(length = 20) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

const publicUrl = (path: string) => db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
const MARKER = `/object/public/${BUCKET}/`;
const pathFromUrl = (url: string) => (url.includes(MARKER) ? url.split(MARKER)[1] : null);

type ItemRow = {
  id: string;
  name: string;
  price: string | number;
  image_urls: string[];
  image_url: string | null;
  created_at: string;
};

// Shape expected by the frontend.
function toItem(row: ItemRow) {
  const urls = row.image_urls ?? [];
  return {
    id: row.id,
    name: row.name,
    price: Number(row.price),
    imageUrl: row.image_url,
    photos: urls.map((u) => pathFromUrl(u) ?? u),
    photoUrls: urls.map((u) => ({ path: pathFromUrl(u) ?? u, url: u })),
    createdAt: row.created_at,
  };
}

function parseItemBody(body: any) {
  const name = String(body?.name ?? "").trim();
  const price = Number(body?.price);
  const photos: string[] = Array.isArray(body?.photos) ? body.photos.map(String) : [];
  if (!name) return { error: "Item name is required" } as const;
  if (!Number.isFinite(price) || price < 0) return { error: "Price must be a valid non-negative number" } as const;
  return {
    name,
    price: Math.round(price * 100) / 100,
    // Store full public URLs so every item row carries its image URL.
    image_urls: photos.map((p) => (p.startsWith("http") ? p : publicUrl(p))),
  };
}

const fail = (c: any, label: string, e: unknown, status = 500) => {
  const msg = e instanceof Error ? e.message : (e as any)?.message ?? String(e);
  console.log(`${label}: ${msg}`);
  return c.json({ error: `${label}: ${msg}` }, status);
};

app.get(`${PREFIX}/health`, (c) => c.json({ status: "ok" }));

// ---------- Items ----------
app.get(`${PREFIX}/items`, async (c) => {
  const { data, error } = await db.from("items").select("*").order("name");
  if (error) return fail(c, "Failed to load items", error);
  return c.json({ items: (data as ItemRow[]).map(toItem) });
});

app.post(`${PREFIX}/items`, async (c) => {
  const parsed = parseItemBody(await c.req.json().catch(() => null));
  if ("error" in parsed) return c.json({ error: parsed.error }, 400);
  const { data, error } = await db.from("items").insert(parsed).select().single();
  if (error) return fail(c, "Failed to create item", error);
  return c.json({ item: toItem(data) });
});

app.put(`${PREFIX}/items/:id`, async (c) => {
  const id = c.req.param("id");
  const parsed = parseItemBody(await c.req.json().catch(() => null));
  if ("error" in parsed) return c.json({ error: parsed.error }, 400);
  const { data: existing, error: getErr } = await db.from("items").select("image_urls").eq("id", id).maybeSingle();
  if (getErr) return fail(c, "Failed to update item", getErr);
  if (!existing) return c.json({ error: "Item not found" }, 404);
  const { data, error } = await db.from("items").update(parsed).eq("id", id).select().single();
  if (error) return fail(c, "Failed to update item", error);
  // Remove photos that were taken off the item.
  const removed = (existing.image_urls as string[])
    .filter((u) => !parsed.image_urls.includes(u))
    .map(pathFromUrl)
    .filter((p): p is string => !!p);
  if (removed.length) await db.storage.from(BUCKET).remove(removed);
  return c.json({ item: toItem(data) });
});

app.delete(`${PREFIX}/items/:id`, async (c) => {
  const id = c.req.param("id");
  const { data, error } = await db.from("items").delete().eq("id", id).select("image_urls").maybeSingle();
  if (error) return fail(c, "Failed to delete item", error);
  if (!data) return c.json({ error: "Item not found" }, 404);
  const paths = (data.image_urls as string[]).map(pathFromUrl).filter((p): p is string => !!p);
  if (paths.length) await db.storage.from(BUCKET).remove(paths);
  return c.json({ ok: true });
});

// ---------- Photo upload ----------
app.post(`${PREFIX}/upload`, async (c) => {
  try {
    const form = await c.req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return c.json({ error: "No file provided" }, 400);
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      return c.json({ error: "Only JPEG or PNG images are allowed" }, 400);
    }
    if (file.size > 5 * 1024 * 1024) return c.json({ error: "Image must be 5 MB or smaller" }, 400);
    // Always store under a unique random name, ignoring the uploaded filename.
    const path = `${randomName()}.${file.type === "image/png" ? "png" : "jpg"}`;
    const { error } = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type });
    if (error) return fail(c, "Upload failed", error);
    return c.json({ path, url: publicUrl(path) });
  } catch (e) {
    return fail(c, "Upload failed", e);
  }
});

// ---------- Saved grocery lists ----------
type ListRow = {
  id: string;
  name: string;
  total: string | number;
  created_at: string;
  grocery_list_items: { item_id: string | null; name: string; price: string | number; quantity: string | number; image_url: string | null }[];
};

const toList = (row: ListRow) => ({
  id: row.id,
  name: row.name,
  total: Number(row.total),
  createdAt: row.created_at,
  entries: (row.grocery_list_items ?? []).map((e) => ({
    itemId: e.item_id ?? "",
    name: e.name,
    price: Number(e.price),
    quantity: Number(e.quantity),
    imageUrl: e.image_url,
  })),
});

const LIST_SELECT = "id, name, total, created_at, grocery_list_items(item_id, name, price, quantity, image_url)";

app.get(`${PREFIX}/lists`, async (c) => {
  const { data, error } = await db.from("grocery_lists").select(LIST_SELECT).order("created_at", { ascending: false });
  if (error) return fail(c, "Failed to load saved lists", error);
  return c.json({ lists: (data as ListRow[]).map(toList) });
});

app.post(`${PREFIX}/lists`, async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  if (!name) return c.json({ error: "List name is required" }, 400);
  const entries = (Array.isArray(body?.entries) ? body.entries : [])
    .map((e: any) => ({ item_id: String(e.itemId), quantity: Number(e.quantity) }))
    .filter((e: { quantity: number }) => Number.isFinite(e.quantity) && e.quantity > 0);
  if (!entries.length) return c.json({ error: "Select at least one item with a quantity" }, 400);

  // Prices are read from the items table and the total is computed in SQL.
  const { data: saved, error } = await db.rpc("save_grocery_list", { p_name: name, p_entries: entries });
  if (error) return fail(c, "Failed to save list", error, 400);
  const { data, error: getErr } = await db.from("grocery_lists").select(LIST_SELECT).eq("id", saved.id).single();
  if (getErr) return fail(c, "Failed to load saved list", getErr);
  return c.json({ list: toList(data as ListRow) });
});

app.delete(`${PREFIX}/lists/:id`, async (c) => {
  const { error } = await db.from("grocery_lists").delete().eq("id", c.req.param("id"));
  if (error) return fail(c, "Failed to delete list", error);
  return c.json({ ok: true });
});

Deno.serve(app.fetch);
