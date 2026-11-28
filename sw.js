const C='game-v10',A=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
// Network-first, and same-origin requests always revalidate with the server (bypass the HTTP cache),
// so the home-screen app picks up new builds as soon as it's online. Offline falls back to the cache.
// Module URLs carry ?v=<hash> (tools/stamp.mjs); caching a new version drops the old ones.
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET')return;
 const same=new URL(q.url).origin===self.location.origin;
 const net=same?(q.mode==='navigate'?fetch(q.url,{cache:'no-cache',credentials:'same-origin'}):fetch(q,{cache:'no-cache'})):fetch(q);
 e.respondWith(net.then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>same?c.delete(q,{ignoreSearch:true}).then(()=>c.put(q,cp)):c.put(q,cp)).catch(()=>{})}return r}).catch(()=>caches.match(q,{ignoreSearch:q.mode==='navigate'})))});
