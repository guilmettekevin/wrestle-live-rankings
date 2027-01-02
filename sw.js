/* Keeps what a phone has already downloaded (Dec 21, 2026), so the site opens again on weak signal or none.
   - Files with a version in the address (?v=...) never change under that address: kept, and not asked for again. The last
     two versions of each stay, so a page opened from memory still finds the files it was built with.
   - Pages and everything else: the network first; if it fails or takes over 5 seconds, the kept copy.
   Nothing here is sent anywhere. To switch it off for everyone, publish a sw.js that deletes the caches and calls
   self.registration.unregister(). */
const NAME = 'wl-1', KEEP = 2;
self.addEventListener('install', e => { e.waitUntil(caches.open(NAME).then(c => c.add('/')).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const keep = async (req, res) => { try { const c = await caches.open(NAME); await c.put(req, res);
  const u = new URL(req.url || req, self.location.origin); if (!u.searchParams.has('v')) return;
  const same = (await c.keys()).filter(k => new URL(k.url).pathname === u.pathname);
  await Promise.all(same.slice(0, Math.max(0, same.length - KEEP)).map(k => c.delete(k))); } catch (e) { /* storage full: the site works without it */ } };
const fresh = (req, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('slow')), ms); fetch(req).then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); no(e); }); });
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== self.location.origin || u.pathname === '/sw.js') return;
  if (u.searchParams.has('v') || u.pathname.startsWith('/fonts/')){
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => { if (r.ok && r.status === 200){ const copy = r.clone(); e.waitUntil(keep(req, copy)); } return r; })));
    return; }
  if (req.mode === 'navigate'){
    // any page of the site starts the same app, which reads the address: one kept page ('/') opens them all
    e.respondWith((async () => { const c = await caches.open(NAME), shell = await c.match('/');
      try { const r = shell ? await fresh(req, 5000) : await fetch(req);
        if (r.ok && u.pathname === '/') e.waitUntil(keep('/', r.clone()));
        else if (r.ok) e.waitUntil(fetch('/').then(x => x.ok ? keep('/', x) : null).catch(() => {}));
        if (r.status >= 500 && shell) return shell;
        return r; }
      catch (err) { if (shell) return shell; throw err; } })());
    return; }
  e.respondWith((async () => { const hit = await caches.match(req);
    try { const r = hit ? await fresh(req, 5000) : await fetch(req); if (r.ok && r.status === 200) e.waitUntil(keep(req, r.clone())); return r.status >= 500 && hit ? hit : r; }
    catch (err) { if (hit) return hit; throw err; } })());
});
