// Dátumszámítás.
// A napokat mindenhol "2026-12-28" alakú szövegként kezeljük.

// Date objektumból "éééé-hh-nn" szöveget készít, a készülék HELYI ideje szerint.
// (A toISOString() UTC-t adna, ezért azt nem használjuk.)
function datumSzoveg(datum) {
  const ev = String(datum.getFullYear()).padStart(4, "0");
  const honap = String(datum.getMonth() + 1).padStart(2, "0");
  const nap = String(datum.getDate()).padStart(2, "0");
  return `${ev}-${honap}-${nap}`;
}

// "éééé-hh-nn" szövegből Date objektumot készít.
// Déli 12 órát állítunk be, mert azt az óraátállítás sosem érinti.
function szovegbolDatum(szoveg) {
  const [ev, honap, nap] = szoveg.split("-").map(Number);
  return new Date(ev, honap - 1, nap, 12);
}

function maiNap() {
  return datumSzoveg(new Date());
}

// Naptári napokkal lép előre vagy hátra. Például: napEltolas("2026-03-01", -1) → "2026-02-28"
function napEltolas(szoveg, napok) {
  const datum = szovegbolDatum(szoveg);
  datum.setDate(datum.getDate() + napok);
  return datumSzoveg(datum);
}

// Igaz, ha a szöveg létező nap. Például a "2026-02-30" nem az.
function ervenyesNap(szoveg) {
  return (
    typeof szoveg === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(szoveg) &&
    datumSzoveg(szovegbolDatum(szoveg)) === szoveg
  );
}

// Például: honapElseje("2026-12-28") → "2026-12-01"
function honapElseje(nap) {
  return nap.slice(0, 8) + "01";
}

// irany: -1 az előző, 1 a következő hónap
function honapEltolas(honap, irany) {
  const datum = szovegbolDatum(honap);
  datum.setMonth(datum.getMonth() + irany);
  return datumSzoveg(datum);
}

// A hónap összes napja. A honap a hónap első napja, például "2026-02-01".
function honapNapjai(honap) {
  const napok = [];
  let nap = honap;
  while (nap.slice(0, 7) === honap.slice(0, 7)) {
    napok.push(nap);
    nap = napEltolas(nap, 1);
  }
  return napok;
}

// Hány üres hely kell a hónap első napja elé? (A hét hétfővel kezdődik.)
function uresHelyek(honap) {
  return (szovegbolDatum(honap).getDay() + 6) % 7;
}
