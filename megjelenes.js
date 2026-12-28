// Beállítások: téma (fehér vagy fekete), saját háttérkép és a kapcsolók.
// Ez a fájl a <head>-ben töltődik be, hogy induláskor ne villanjon fel a rossz téma.

const TEMA_KULCS = "szokaskoveto-tema"; // "auto", "feher" vagy "fekete"
const KEP_KULCS = "szokaskoveto-hatterkep";
const GIF_MAX_MERET = 40 * 1024 * 1024; // 40 MB
const KEP_MAX_HOSSZ = 1500000; // ennyi karakter lehet a tárolt kép, hogy a szokásoknak is maradjon hely

const telefonSotet = window.matchMedia("(prefers-color-scheme: dark)");

// ---------- TÉMA ----------

function valasztottTema() {
  return localStorage.getItem(TEMA_KULCS) ?? "auto";
}

function temaAlkalmazasa() {
  let tema = valasztottTema();
  if (tema === "auto") tema = telefonSotet.matches ? "fekete" : "feher";

  document.documentElement.dataset.tema = tema;
  szinekAlkalmazasa();
  // A telefon felső sávjának színe
  document.querySelector('meta[name="theme-color"]').content =
    { ...ALAP_SZINEK[tema], ...sajatSzinek() }.fejlec;
}

function temaValasztas(tema) {
  try {
    localStorage.setItem(TEMA_KULCS, tema);
  } catch {
    uzenet("Nem sikerült elmenteni a témát. Lehet, hogy megtelt a tárhely.");
  }
  temaAlkalmazasa();
  beallitasokFrissitese();
}

// ---------- KAPCSOLÓK ----------

const BEALLITAS_KULCS = "szokaskoveto-beallitasok";

// Ezek érvényesek, amíg nem állítasz át semmit. Új kapcsolóhoz ide és az index.html-be kell egy sor.
const ALAP_BEALLITASOK = {
  animacio: true,
  naptar: true,
  levelek: true,
  hirek: true,
  idojaras: true,
  hangulat: true,
  pipaNullazas: false,
  pohar: 250,
  szinek: {}, // lásd szinek.js
};

function beallitasok() {
  try {
    return { ...ALAP_BEALLITASOK, ...JSON.parse(localStorage.getItem(BEALLITAS_KULCS)) };
  } catch {
    return ALAP_BEALLITASOK;
  }
}

function beallitasTarolasa(nev, ertek) {
  try {
    localStorage.setItem(BEALLITAS_KULCS, JSON.stringify({ ...beallitasok(), [nev]: ertek }));
  } catch {
    uzenet("Nem sikerült menteni. Lehet, hogy megtelt a tárhely.");
  }
}

function beallitasMentese(nev, ertek) {
  beallitasTarolasa(nev, ertek);
  kapcsolokAlkalmazasa();
  beallitasokFrissitese();
  if (!pipakNullazasa()) megjelenites();
}

// A kikapcsolt részeket a style.css rejti el ezekkel az osztályokkal.
function kapcsolokAlkalmazasa() {
  for (const nev of ["animacio", "naptar", "levelek", "hirek", "idojaras", "hangulat"]) {
    document.documentElement.classList.toggle(`nincs-${nev}`, !beallitasok()[nev]);
  }
}

// ---------- HÁTTÉRKÉP ----------

// A képet szövegként a localStorage tárolja. Egy GIF ehhez túl nagy, és kicsinyítve megállna,
// ezért azt eredetiben az IndexedDB-be tesszük, a localStorage-ba pedig csak annyi kerül: "gif".
function gifTar(mod, muvelet) {
  return new Promise((kesz, hiba) => {
    const nyitas = indexedDB.open("szokaskoveto", 1);
    nyitas.onupgradeneeded = () => nyitas.result.createObjectStore("hatter");
    nyitas.onerror = () => hiba(nyitas.error);
    nyitas.onsuccess = () => {
      const adatbazis = nyitas.result;
      const tranzakcio = adatbazis.transaction("hatter", mod);
      const keres = muvelet(tranzakcio.objectStore("hatter"));
      tranzakcio.oncomplete = () => {
        adatbazis.close();
        kesz(keres.result);
      };
      tranzakcio.onabort = () => {
        adatbazis.close();
        hiba(tranzakcio.error);
      };
    };
  });
}

let gifCim = null; // a megjelenített GIF ideiglenes címe

async function hatterkepAlkalmazasa() {
  let kep = localStorage.getItem(KEP_KULCS);
  if (gifCim) URL.revokeObjectURL(gifCim);
  gifCim = null;

  if (kep === "gif") {
    const gif = await gifTar("readonly", (tar) => tar.get("gif")).catch(() => null);
    gifCim = gif ? URL.createObjectURL(gif) : null;
    kep = gifCim;
  }
  elem("hatter").style.backgroundImage = kep ? `url("${kep}")` : "";
  document.documentElement.classList.toggle("van-kep", Boolean(kep));
}

// Lekicsinyíti a képet, mert egy eredeti telefonos fotó nem férne el a tárolóban.
async function kepKicsinyites(fajl) {
  const cim = URL.createObjectURL(fajl);
  try {
    const kep = new Image();
    kep.src = cim;
    await kep.decode(); // hibát dob, ha a fájl nem kép

    let eredmeny;
    for (const meret of [1600, 1200, 800]) {
      const arany = Math.min(1, meret / Math.max(kep.naturalWidth, kep.naturalHeight));
      const vaszon = document.createElement("canvas");
      vaszon.width = Math.max(1, Math.round(kep.naturalWidth * arany));
      vaszon.height = Math.max(1, Math.round(kep.naturalHeight * arany));

      const rajz = vaszon.getContext("2d");
      rajz.fillStyle = "white"; // az átlátszó képek mögé
      rajz.fillRect(0, 0, vaszon.width, vaszon.height);
      rajz.drawImage(kep, 0, 0, vaszon.width, vaszon.height);

      eredmeny = vaszon.toDataURL("image/jpeg", 0.8);
      if (eredmeny.length <= KEP_MAX_HOSSZ) break;
    }
    return eredmeny;
  } finally {
    URL.revokeObjectURL(cim);
  }
}

async function hatterkepFeltoltese() {
  const fajl = elem("kep-fajl").files[0];
  elem("kep-fajl").value = ""; // hogy ugyanazt a képet újra ki lehessen választani
  if (!fajl) return;

  const hibaKiirasa = (szoveg) => (elem("beallitas-hiba").textContent = szoveg);
  const gif = fajl.type === "image/gif";
  if (gif && fajl.size > GIF_MAX_MERET) {
    hibaKiirasa("Ez a GIF túl nagy. Legfeljebb 40 MB-os lehet.");
    return;
  }

  let kep;
  try {
    kep = await kepKicsinyites(fajl); // a GIF-nél csak azt nézi meg, hogy tényleg kép-e
  } catch {
    hibaKiirasa("Ezt a fájlt nem tudom képként megnyitni.");
    return;
  }

  try {
    if (gif) await gifTar("readwrite", (tar) => tar.put(fajl, "gif"));
    localStorage.setItem(KEP_KULCS, gif ? "gif" : kep);
  } catch {
    hibaKiirasa("A kép nem fér el a böngésző tárhelyén.");
    return;
  }
  if (!gif) gifTorlese();
  await hatterkepAlkalmazasa();
  beallitasokFrissitese();
}

function gifTorlese() {
  gifTar("readwrite", (tar) => tar.delete("gif")).catch(() => {}); // ha nem sikerül, csak helyet foglal
}

async function hatterkepTorlese() {
  localStorage.removeItem(KEP_KULCS);
  gifTorlese();
  await hatterkepAlkalmazasa();
  beallitasokFrissitese();
}

// ---------- BEÁLLÍTÁSOK ABLAK ----------

function beallitasokFrissitese() {
  for (const tema of ["auto", "feher", "fekete"]) {
    elem(`tema-${tema}`).setAttribute("aria-pressed", valasztottTema() === tema);
  }
  for (const kapcsolo of document.querySelectorAll("[data-beallitas]")) {
    kapcsolo.checked = beallitasok()[kapcsolo.dataset.beallitas];
  }
  szinekFrissitese();
  elem("pohar").value = beallitasok().pohar;
  elem("kep-torles").hidden = localStorage.getItem(KEP_KULCS) === null;
  elem("beallitas-hiba").textContent = "";
}

function beallitasokMegnyitasa() {
  beallitasokFrissitese();
  elem("beallitas-ablak").showModal();
}

telefonSotet.addEventListener("change", () => {
  temaAlkalmazasa();
  beallitasokFrissitese();
});
temaAlkalmazasa();
kapcsolokAlkalmazasa();
