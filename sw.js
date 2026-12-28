// Service worker: elmenti az oldal fájljait, hogy internet nélkül is működjön.
//
// FONTOS: ha bármelyik fájlt módosítod, növeld itt a számot (v1 → v2),
// különben a telefon a régi változatot mutatja tovább.
const ELOTAG = "szokaskoveto-";
const GYORSITOTAR = ELOTAG + "v19";

const FAJLOK = [
  "./",
  "index.html",
  "style.css",
  "datum.js",
  "mero.js",
  "programok.js",
  "hangulat.js",
  "idozito.js",
  "hirek.js",
  "levelek.js",
  "idojaras.js",
  "app.js",
  "szinek.js",
  "megjelenes.js",
  "manifest.json",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
];

// Telepítéskor minden fájlt frissen letölt és elment.
self.addEventListener("install", (esemeny) => {
  const kerelmek = FAJLOK.map((fajl) => new Request(fajl, { cache: "reload" }));
  esemeny.waitUntil(
    caches
      .open(GYORSITOTAR)
      .then((tar) => tar.addAll(kerelmek))
      .then(() => self.skipWaiting())
  );
});

// Új verziónál törli a régi mentett fájlokat. (A szokásaidhoz nem nyúl.)
self.addEventListener("activate", (esemeny) => {
  esemeny.waitUntil(
    caches
      .keys()
      .then((nevek) =>
        Promise.all(
          nevek
            .filter((nev) => nev.startsWith(ELOTAG) && nev !== GYORSITOTAR)
            .map((nev) => caches.delete(nev))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Először a mentett fájlt adja vissza, és csak ha nincs ilyen, akkor kéri az internetről.
self.addEventListener("fetch", (esemeny) => {
  if (esemeny.request.method !== "GET") return;
  esemeny.respondWith(
    caches
      .open(GYORSITOTAR)
      .then((tar) => tar.match(esemeny.request, { ignoreSearch: true }))
      .then((mentett) => mentett || fetch(esemeny.request))
  );
});
