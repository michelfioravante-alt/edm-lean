const CACHE_NAME = 'edm-lean-shell-v1';
const APP_SHELL = [
    '/',
    '/index.html',
    '/manifest.json',
    '/logo.svg',
    '/icon-512.png',
    '/calculadora.html',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(APP_SHELL).catch(() => {}))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

function isApiOrDynamic(url) {
    if (url.origin !== self.location.origin) return true;
    const p = url.pathname;
    return (
        p.startsWith('/rest/') ||
        p.startsWith('/auth/') ||
        p.startsWith('/realtime/') ||
        p.startsWith('/storage/') ||
        p.startsWith('/api/')
    );
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (isApiOrDynamic(url)) return;

    // Navegação (abrir app ou dar F5): tenta rede primeiro; se offline, devolve o shell cacheado
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((res) => {
                    if (res && res.ok) {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((c) => c.put('/index.html', copy)).catch(() => {});
                    }
                    return res;
                })
                .catch(async () => {
                    const cached = await caches.match(request);
                    if (cached) return cached;
                    return caches.match('/index.html');
                })
        );
        return;
    }

    // Assets estáticos (/assets/*, JS, CSS, imagens, fontes locais): Cache-First com gravação lazy
    if (
        url.pathname.startsWith('/assets/') ||
        /\.(js|css|svg|png|jpg|jpeg|webp|woff2?|ico|json)$/i.test(url.pathname)
    ) {
        event.respondWith(
            caches.match(request).then((cached) => {
                if (cached) return cached;
                return fetch(request).then((res) => {
                    if (res && res.ok && res.type === 'basic') {
                        const copy = res.clone();
                        caches.open(CACHE_NAME).then((c) => c.put(request, copy)).catch(() => {});
                    }
                    return res;
                });
            })
        );
    }
});
