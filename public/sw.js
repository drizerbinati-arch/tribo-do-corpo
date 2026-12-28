/* Cache somente dos arquivos públicos. Nunca armazene respostas da API, fotos ou HTML autenticado. */
const CACHE="tribo-public-v1";
const PUBLIC=["/pwa/offline.html","/pwa/icon-192.png","/pwa/icon-512.png","/pwa/icon-180.png","/manifest.webmanifest"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(PUBLIC)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("tribo-public-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=="GET"||url.origin!==self.location.origin||url.pathname.startsWith("/api/"))return;
 if(req.mode==="navigate"&&(url.pathname==="/aluno"||url.pathname==="/login")){
  event.respondWith(fetch(req).catch(()=>caches.match("/pwa/offline.html")));return;
 }
 if(PUBLIC.includes(url.pathname)&&!url.search){
  event.respondWith(caches.match(req).then(hit=>hit||fetch(req)));return;
 }
 // Hashed Next.js static assets are public and immutable. Do not cache app-router data.
 if(url.pathname.startsWith("/_next/static/")&&!url.search){
  event.respondWith(caches.match(req).then(async hit=>{
    if(hit)return hit;
    const response=await fetch(req);
    if(response.ok&&response.type==="basic")try{
      const cache=await caches.open(CACHE);await cache.put(req,response.clone());
      const keys=await cache.keys();const statics=keys.filter(k=>new URL(k.url).pathname.startsWith("/_next/static/"));
      if(statics.length>120)await Promise.all(statics.slice(0,statics.length-120).map(k=>cache.delete(k)));
    }catch{/* Storage quota must not interrupt the original request. */}
    return response;
  }));
 }
});
self.addEventListener("push",event=>{
 // Generic notification by design: no student names, health information or billing details.
 event.waitUntil(self.registration.showNotification("Tribo do Corpo",{body:"Você tem novos lembretes. Abra seu aplicativo para conferir.",icon:"/pwa/icon-192.png",badge:"/pwa/icon-192.png",tag:"tribo-lembretes",data:{url:"/aluno?tab=avisos"}}));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const target=new URL("/aluno?tab=avisos",self.location.origin).href;
 event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(async clients=>{
   const existing=clients.find(c=>new URL(c.url).pathname==="/aluno");
   if(existing){await existing.navigate(target);return existing.focus()}
   return self.clients.openWindow(target);
 }));
});
