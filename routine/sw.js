const CACHE='routine-on-static-v13';
const SHELL=['./','./index.html','./styles.css?v=11','./plans.css?v=1','./app.js?v=10','./manifest.webmanifest','./icon.svg','./apple-touch-icon.png'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('routine-on-static-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin || !url.pathname.includes('/Study_Planner/routine/'))return;
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).then(res=>res.ok?res:Promise.reject(Error('network unavailable'))).catch(()=>caches.match('./index.html')));
    return;
  }
  if(['.js','.css','.svg','.webmanifest'].some(ext=>url.pathname.endsWith(ext))){
    event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(res=>{
      if(res.ok){const copy=res.clone();caches.open(CACHE).then(cache=>cache.put(request,copy))}
      return res;
    })));
  }
});