// Relais "Souvenirs de Sandrine" — Cloudflare Worker (gratuit).
// Reçoit une photo/un mot depuis le site et l'enregistre dans le dépôt GitHub.
// Variables à définir dans Cloudflare (voir INSTALLATION.md) :
//   GITHUB_TOKEN  (secret)  jeton GitHub limité à ce dépôt, droit "Contents: Read and write"
//   REPO          "lovelysins/meli-evasion"
//   BRANCH        branche où enregistrer (la même que dans docs/config.js)
//   PARTY_CODE    code de la soirée, contenu dans le lien du QR (?k=...)
//   ALLOWED_ORIGIN "https://lovelysins.github.io"

const J = (o, s = 200, h = {}) =>
  new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...h } });
const hits = new Map();

const gh = (env, path, opts = {}) =>
  fetch('https://api.github.com' + path, {
    ...opts,
    headers: {
      Authorization: 'Bearer ' + env.GITHUB_TOKEN,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'souvenirs-sandrine-relais',
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });

const IDX = 'docs/souvenirs/index.json';

async function readIndex(env) {
  const r = await gh(env, `/repos/${env.REPO}/contents/${IDX}?ref=${encodeURIComponent(env.BRANCH)}`);
  if (r.status === 404) return { list: [], sha: null };
  if (!r.ok) throw new Error('read ' + r.status);
  const j = await r.json();
  const bin = Uint8Array.from(atob(j.content.replace(/\n/g, '')), (c) => c.charCodeAt(0));
  let list = [];
  try { list = JSON.parse(new TextDecoder().decode(bin)); } catch (e) {}
  return { list: Array.isArray(list) ? list : [], sha: j.sha };
}

async function putFile(env, path, b64, message, sha) {
  const body = { message, content: b64, branch: env.BRANCH };
  if (sha) body.sha = sha;
  return gh(env, `/repos/${env.REPO}/contents/${path}`, { method: 'PUT', body: JSON.stringify(body) });
}

const clean = (s, n) => String(s || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, n);

export default {
  async fetch(req, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Headers': 'content-type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      Vary: 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    try {
      if (req.method === 'GET' && url.pathname === '/list') {
        const { list } = await readIndex(env);
        return J(list, 200, { ...cors, 'Cache-Control': 'public, max-age=10' });
      }
      if (req.method === 'POST' && url.pathname === '/post') {
        const ip = req.headers.get('CF-Connecting-IP') || 'x';
        const now = Date.now();
        const recent = (hits.get(ip) || []).filter((t) => now - t < 5 * 60 * 1000);
        if (recent.length >= 12) return J({ error: 'rate' }, 429, cors);
        recent.push(now); hits.set(ip, recent);

        const b = await req.json();
        if (!env.PARTY_CODE || b.k !== env.PARTY_CODE) return J({ error: 'bad_code' }, 403, cors);
        const name = clean(b.name, 60), text = clean(b.text, 1500);
        if (!name) return J({ error: 'name' }, 400, cors);
        let b64 = null;
        if (b.image) {
          const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image));
          if (!m || m[1].length > 4200000) return J({ error: 'image' }, 400, cors);
          const head = atob(m[1].slice(0, 8));
          if (head.charCodeAt(0) !== 0xff || head.charCodeAt(1) !== 0xd8) return J({ error: 'image' }, 400, cors);
          b64 = m[1];
        }
        if (!text && !b64) return J({ error: 'empty' }, 400, cors);

        const id = now.toString(36) + Math.random().toString(36).slice(2, 6);
        if (b64) {
          const r = await putFile(env, `docs/souvenirs/${id}.jpg`, b64, 'Souvenir : photo de ' + name.slice(0, 30));
          if (!r.ok) return J({ error: 'github' }, 502, cors);
        }
        const entry = { id, name, text, img: b64 ? id + '.jpg' : null, t: now };
        for (let i = 0; i < 6; i++) {
          const { list, sha } = await readIndex(env);
          list.push(entry);
          const content = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(list.slice(-1000), null, 1))));
          const r = await putFile(env, IDX, content, 'Souvenir : ' + name.slice(0, 30), sha);
          if (r.ok) return J({ ok: true, entry }, 200, cors);
          if (r.status !== 409 && r.status !== 422) return J({ error: 'github' }, 502, cors);
          await new Promise((res) => setTimeout(res, 150 + Math.random() * 350));
        }
        return J({ error: 'busy' }, 503, cors);
      }
    } catch (e) {
      return J({ error: 'server' }, 500, cors);
    }
    return J({ error: 'not_found' }, 404, cors);
  },
};
