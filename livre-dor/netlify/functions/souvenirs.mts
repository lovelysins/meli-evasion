// Livre d'or des 50 ans de Sandrine : dépôt et affichage des souvenirs (photos + mots).
// Stockage : Netlify Blobs. Variable d'environnement : PARTY_CODE (code contenu dans le lien du QR).
import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

const json = (o: unknown, status = 200, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", ...h } });

const hits = new Map<string, number[]>();
let cache: { t: number; list: unknown[] } | null = null;
const clean = (s: unknown, n: number) =>
  String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, n);

export default async (req: Request, context: Context) => {
  const store = getStore({ name: "souvenirs", consistency: "strong" });
  const path = new URL(req.url).pathname;

  try {
    if (req.method === "GET" && path === "/api/list") {
      if (cache && Date.now() - cache.t < 6000) return json(cache.list, 200, { "cache-control": "no-store" });
      const { blobs } = await store.list({ prefix: "entry/" });
      const keys = blobs.map((b) => b.key).sort().slice(-300);
      const list = (await Promise.all(keys.map((k) => store.get(k, { type: "json" })))).filter(Boolean);
      cache = { t: Date.now(), list };
      return json(list, 200, { "cache-control": "no-store" });
    }

    if (req.method === "GET" && path.startsWith("/api/img/")) {
      const name = context.params?.name ?? "";
      if (!/^[a-z0-9]+\.jpg$/.test(name)) return json({ error: "not_found" }, 404);
      const data = await store.get("img/" + name, { type: "arrayBuffer" });
      if (!data) return json({ error: "not_found" }, 404);
      return new Response(data, {
        headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
      });
    }

    if (req.method === "POST" && path === "/api/post") {
      const ip = context.ip || "x";
      const now = Date.now();
      const recent = (hits.get(ip) || []).filter((t) => now - t < 5 * 60 * 1000);
      if (recent.length >= 15) return json({ error: "rate" }, 429);
      recent.push(now);
      hits.set(ip, recent);

      const b = await req.json();
      const code = Netlify.env.get("PARTY_CODE") ?? "9990d4"; // code du QR : pas un secret
      if (!code || b.k !== code) return json({ error: "bad_code" }, 403);
      const name = clean(b.name, 60);
      const text = clean(b.text, 1500);
      if (!name) return json({ error: "name" }, 400);

      let bytes: Uint8Array | null = null;
      if (b.image) {
        const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image));
        if (!m || m[1].length > 4200000) return json({ error: "image" }, 400);
        bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
        if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return json({ error: "image" }, 400);
      }
      if (!text && !bytes) return json({ error: "empty" }, 400);

      const id = now.toString(36) + Math.random().toString(36).slice(2, 6);
      if (bytes) await store.set("img/" + id + ".jpg", bytes);
      const entry = { id, name, text, img: bytes ? id + ".jpg" : null, t: now };
      await store.setJSON("entry/" + id, entry);
      cache = null;
      return json({ ok: true, entry });
    }
  } catch (e) {
    console.error(e);
    return json({ error: "server" }, 500);
  }
  return json({ error: "not_found" }, 404);
};

export const config: Config = { path: ["/api/list", "/api/post", "/api/img/:name"] };
