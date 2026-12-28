// Mérhető teendők: amit nem egyszerre végzel el, hanem a nap folyamán gyűlik (víz, percek, lépések).
// Itt csak számolunk, a képernyőhöz nem nyúlunk, ezért a teszt.html is tudja ellenőrizni.
//
// Egy mérhető teendőben ezek vannak a szokásos adatokon túl:
//   mero: { egyseg: "ml", cel: 2000 }   (ha csak kipipálni kell: null)
//   nap: "2026-12-28", mennyi: 750      (melyik napon mennyi gyűlt össze)
// Másnap a "nap" már nem a mai, ezért a mérő magától nulláról indul.

// cel: ezt ajánlja fel célnak; gyors: a kártya gyorsgombja; ajanlat: a beíró ablak gombjai
const EGYSEGEK = {
  ml: { cel: 2000, gyors: 250, ajanlat: [100, 200, 300, 500, 1000] },
  perc: { cel: 30, gyors: 10, ajanlat: [5, 10, 15, 20, 30, 45] },
  lépés: { cel: 8000, gyors: 1000, ajanlat: [500, 1000, 2000, 3000, 5000] },
  km: { cel: 5, gyors: 1, ajanlat: [0.5, 1, 2, 3, 5] },
  oldal: { cel: 20, gyors: 5, ajanlat: [1, 5, 10, 15, 20] },
  óra: { cel: 8, gyors: 1, ajanlat: [0.5, 1, 2, 4, 8] },
  darab: { cel: 50, gyors: 10, ajanlat: [1, 5, 10, 20, 25] },
};

const MERO_MAX = 1000000;

// Ezekből a szavakból ismeri fel, hogy a beírt teendő mérhető. (Ékezet nélkül, kisbetűvel.)
const MERO_SZAVAK = [
  [/\b(viz|vizet|vizivas|folyadek)\b/, "ml", 2000],
  [/\b(lepes|lepest|seta|setalas|setalok)\b/, "lépés", 8000],
  [/\b(futas|futok|bicikli|biciklizes|kerekparozas)\b/, "km", 5],
  [/\b(olvasas|olvasok|olvasni)\b/, "perc", 30],
  [/\b(tanulas|tanulok|tanulni|gyakorlas|gyakorlok|nyelvtanulas)\b/, "perc", 60],
  [/\b(edzes|edzek|edzeni)\b/, "perc", 45],
  [/\b(torna|nyujtas|joga|meditacio|meditalas)\b/, "perc", 15],
  [/\b(fekvotamasz|guggolas|felules)\b/, "darab", 50],
  [/\b(alvas|alszok|alszom)\b/, "óra", 8],
];

// A névbe írt mennyiségek. A liternél ezerrel szorzunk, mert ml-ben mérünk.
const MERO_MENNYISEGEK = [
  [/(\d+(?:[.,]\d+)?) ?(?:l|liter|litert)\b/, "ml", 1000],
  [/(\d+(?:[.,]\d+)?) ?dl\b/, "ml", 100],
  [/(\d+) ?ml\b/, "ml", 1],
  [/(\d+) ?(?:perc|percet|p)\b/, "perc", 1],
  [/(\d+) ?(?:lepes|lepest)\b/, "lépés", 1],
  [/(\d+(?:[.,]\d+)?) ?(?:km|kilometer|kilometert)\b/, "km", 1],
  [/(\d+) ?(?:oldal|oldalt)\b/, "oldal", 1],
  [/(\d+(?:[.,]\d+)?) ?(?:ora|orat) (?:alvas|tanulas)\b/, "óra", 1],
];

// Kitalálja a névből, hogyan érdemes mérni. Ha elég kipipálni: null.
// Például: "2 liter víz" → { egyseg: "ml", cel: 2000 }, "Bevásárlás" → null
function meroJavaslat(nev) {
  const sima = nev
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // ékezetek le
    .replace(/(\d) (?=\d{3}\b)/g, "$1"); // "10 000" → "10000"

  for (const [minta, egyseg, szorzo] of MERO_MENNYISEGEK) {
    const talalat = sima.match(minta);
    if (!talalat) continue;
    const cel = kerekites(Number(talalat[1].replace(",", ".")) * szorzo);
    if (cel > 0 && cel <= MERO_MAX) return { egyseg, cel };
  }
  for (const [minta, egyseg, cel] of MERO_SZAVAK) {
    if (minta.test(sima)) return { egyseg, cel };
  }
  return null;
}

function ervenyesMero(mero) {
  return Object.hasOwn(EGYSEGEK, mero?.egyseg) && mero.cel > 0 && mero.cel <= MERO_MAX;
}

// Két tizedesre kerekít, hogy a 0,1 + 0,2 is pontosan 0,3 legyen.
function kerekites(szam) {
  return Math.round(szam * 100) / 100;
}

// Mennyi gyűlt össze az adott napon?
function napiMennyiseg(feladat, nap) {
  return feladat.nap === nap ? feladat.mennyi : 0;
}

// A teendő mekkora része van kész? 0 és 1 közötti szám.
function keszArany(feladat, nap) {
  if (!feladat.mero) return feladat.kesz ? 1 : 0;
  return Math.min(1, napiMennyiseg(feladat, nap) / feladat.mero.cel);
}

// Lefelé kerekítünk, hogy 100% csak akkor legyen, ha tényleg minden megvan.
function szazalek(arany) {
  return Math.floor(kerekites(arany * 100));
}

// Az összes teendő együttes haladása 0 és 1 között
function napiArany(lista, nap) {
  if (lista.length === 0) return 0;
  return lista.reduce((osszeg, feladat) => osszeg + keszArany(feladat, nap), 0) / lista.length;
}

// Visszaadja a teendőt a megváltozott mennyiséggel. Levonásnál a valtozas negatív.
function mennyisegHozzaadva(feladat, valtozas, nap) {
  const ossz = kerekites(napiMennyiseg(feladat, nap) + valtozas);
  return { ...feladat, nap, mennyi: Math.min(MERO_MAX, Math.max(0, ossz)) };
}

function szamSzoveg(szam) {
  return szam.toLocaleString("hu-HU", { maximumFractionDigits: 2 });
}
