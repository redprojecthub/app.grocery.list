import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as kv from "./kv_store.tsx";
const app = new Hono();

const PREFIX = "/make-server-4d3f1602";
const BUCKET = "make-4d3f1602-grocery-photos";
const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

// Create the private photo bucket once on startup.
(async () => {
  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.some((b) => b.name === BUCKET)) {
    const { error } = await supabase.storage.createBucket(BUCKET, { public: false });
    if (error) console.log(`Bucket creation error: ${error.message}`);
  }
})();

type Item = {
  id: string;
  name: string;
  price: number;
  photos: string[]; // storage paths
  createdAt: string;
};

async function signPhotos(paths: string[]) {
  if (!paths.length) return [];
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(paths, 60 * 60 * 24);
  if (error) {
    console.log(`Signed URL error: ${error.message}`);
    return [];
  }
  return data.map((d, i) => ({ path: paths[i], url: d.signedUrl ?? "" }));
}

async function withPhotoUrls(item: Item) {
  return { ...item, photoUrls: await signPhotos(item.photos ?? []) };
}

function parseItemBody(body: any) {
  const name = String(body?.name ?? "").trim();
  const price = Number(body?.price);
  const photos = Array.isArray(body?.photos) ? body.photos.map(String) : [];
  if (!name) return { error: "Item name is required" };
  if (!Number.isFinite(price) || price < 0) return { error: "Price must be a valid non-negative number" };
  return { name, price: Math.round(price * 100) / 100, photos };
}

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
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

// Health check endpoint
app.get("/make-server-4d3f1602/health", (c) => {
  return c.json({ status: "ok" });
});

// ---------- Items ----------
app.get(`${PREFIX}/items`, async (c) => {
  try {
    const items = ((await kv.getByPrefix("item:")) as Item[]).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    return c.json({ items: await Promise.all(items.map(withPhotoUrls)) });
  } catch (e) {
    console.log(`List items error: ${e}`);
    return c.json({ error: `Failed to load items: ${e}` }, 500);
  }
});

app.post(`${PREFIX}/items`, async (c) => {
  try {
    const parsed = parseItemBody(await c.req.json());
    if ("error" in parsed) return c.json({ error: parsed.error }, 400);
    const item: Item = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...parsed };
    await kv.set(`item:${item.id}`, item);
    return c.json({ item: await withPhotoUrls(item) });
  } catch (e) {
    console.log(`Create item error: ${e}`);
    return c.json({ error: `Failed to create item: ${e}` }, 500);
  }
});

app.put(`${PREFIX}/items/:id`, async (c) => {
  try {
    const id = c.req.param("id");
    const existing = (await kv.get(`item:${id}`)) as Item | null;
    if (!existing) return c.json({ error: "Item not found" }, 404);
    const parsed = parseItemBody(await c.req.json());
    if ("error" in parsed) return c.json({ error: parsed.error }, 400);
    const removed = existing.photos.filter((p) => !parsed.photos.includes(p));
    if (removed.length) await supabase.storage.from(BUCKET).remove(removed);
    const item: Item = { ...existing, ...parsed };
    await kv.set(`item:${id}`, item);
    return c.json({ item: await withPhotoUrls(item) });
  } catch (e) {
    console.log(`Update item error: ${e}`);
    return c.json({ error: `Failed to update item: ${e}` }, 500);
  }
});

app.delete(`${PREFIX}/items/:id`, async (c) => {
  try {
    const id = c.req.param("id");
    const existing = (await kv.get(`item:${id}`)) as Item | null;
    if (!existing) return c.json({ error: "Item not found" }, 404);
    if (existing.photos?.length) await supabase.storage.from(BUCKET).remove(existing.photos);
    await kv.del(`item:${id}`);
    return c.json({ ok: true });
  } catch (e) {
    console.log(`Delete item error: ${e}`);
    return c.json({ error: `Failed to delete item: ${e}` }, 500);
  }
});

// ---------- Photo upload ----------
app.post(`${PREFIX}/upload`, async (c) => {
  try {
    const form = await c.req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return c.json({ error: "No file provided" }, 400);
    if (!file.type.startsWith("image/")) return c.json({ error: "Only image files are allowed" }, 400);
    if (file.size > 5 * 1024 * 1024) return c.json({ error: "Image must be 5 MB or smaller" }, 400);
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type });
    if (error) {
      console.log(`Upload error: ${error.message}`);
      return c.json({ error: `Upload failed: ${error.message}` }, 500);
    }
    const [signed] = await signPhotos([path]);
    return c.json({ path, url: signed?.url ?? "" });
  } catch (e) {
    console.log(`Upload error: ${e}`);
    return c.json({ error: `Upload failed: ${e}` }, 500);
  }
});

// ---------- Saved grocery lists ----------
type ListEntry = { itemId: string; name: string; price: number; quantity: number };
type GroceryList = { id: string; name: string; entries: ListEntry[]; total: number; createdAt: string };

app.get(`${PREFIX}/lists`, async (c) => {
  try {
    const lists = ((await kv.getByPrefix("list:")) as GroceryList[]).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    return c.json({ lists });
  } catch (e) {
    console.log(`List lists error: ${e}`);
    return c.json({ error: `Failed to load saved lists: ${e}` }, 500);
  }
});

app.post(`${PREFIX}/lists`, async (c) => {
  try {
    const body = await c.req.json();
    const name = String(body?.name ?? "").trim();
    if (!name) return c.json({ error: "List name is required" }, 400);
    const entries: ListEntry[] = (Array.isArray(body?.entries) ? body.entries : [])
      .map((e: any) => ({
        itemId: String(e.itemId),
        name: String(e.name),
        price: Number(e.price),
        quantity: Number(e.quantity),
      }))
      .filter((e: ListEntry) => e.quantity > 0 && Number.isFinite(e.price));
    if (!entries.length) return c.json({ error: "Select at least one item with a quantity" }, 400);
    // Total is computed server-side from the snapshot of prices.
    const total = Math.round(entries.reduce((s, e) => s + e.price * e.quantity, 0) * 100) / 100;
    const list: GroceryList = { id: crypto.randomUUID(), name, entries, total, createdAt: new Date().toISOString() };
    await kv.set(`list:${list.id}`, list);
    return c.json({ list });
  } catch (e) {
    console.log(`Save list error: ${e}`);
    return c.json({ error: `Failed to save list: ${e}` }, 500);
  }
});

app.delete(`${PREFIX}/lists/:id`, async (c) => {
  try {
    await kv.del(`list:${c.req.param("id")}`);
    return c.json({ ok: true });
  } catch (e) {
    console.log(`Delete list error: ${e}`);
    return c.json({ error: `Failed to delete list: ${e}` }, 500);
  }
});

Deno.serve(app.fetch);
