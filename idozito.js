// Fókusz időzítő a percben mért teendőkhöz: visszaszámol, és az eltelt perceket hozzáadja.
//
// Nem másodperceket számolunk, hanem a befejezés időpontját jegyezzük meg. Így akkor is
// pontos marad, ha közben a telefon képernyője kikapcsol, vagy bezárod az appot.

const IDOZITO_KULCS = "szokaskoveto-idozito";
const PERC_AJANLATOK = [5, 10, 15, 25, 45, 60];

// { id: a teendő, nap: melyik napra számít, hossz: másodperc,
//   vege: a befejezés időpontja (szünetnél null), maradek: másodperc (csak szünetnél) }
let idozito = null;
let hang = null;
let kepernyoZar = null;
let percFeladatId = null; // melyik teendőhöz állítjuk be az időzítőt

function idozitoTarolasa() {
  try {
    if (idozito) localStorage.setItem(IDOZITO_KULCS, JSON.stringify(idozito));
    else localStorage.removeItem(IDOZITO_KULCS);
  } catch {
    // Ha nem fér el, az időzítő attól még fut, csak bezárás után nem folytatódik.
  }
}

function idozitoBetoltese() {
  try {
    const adat = JSON.parse(localStorage.getItem(IDOZITO_KULCS));
    const ervenyes =
      adat && ervenyesNap(adat.nap) && adat.hossz > 0 && (adat.vege > 0 || adat.maradek > 0);
    idozito = ervenyes ? adat : null;
  } catch {
    idozito = null;
  }
}

function hatralevoMasodperc() {
  if (idozito.vege === null) return idozito.maradek;
  return Math.max(0, Math.ceil((idozito.vege - Date.now()) / 1000));
}

function idoSzoveg(masodperc) {
  return `${Math.floor(masodperc / 60)}:${String(masodperc % 60).padStart(2, "0")}`;
}

// A kártya időzítő gombjának felirata
function idozitoFelirat(feladat) {
  return idozito?.id === feladat.id ? idoSzoveg(hatralevoMasodperc()) : "Időzítő";
}

function idozitoGombra(feladat) {
  if (ujNapEllenorzes()) return;
  if (idozito?.id === feladat.id) {
    idozitoAblakMegnyitasa();
  } else if (idozito) {
    kerdes("Már fut egy időzítő egy másik teendőhöz. Leállítod, és újat indítasz?", "Új indítása", () => {
      idozitoLeallitasa();
      percAblakMegnyitasa(feladat);
    });
  } else {
    percAblakMegnyitasa(feladat);
  }
}

// ---------- AZ IDŐZÍTŐ HOSSZA ----------

function percAblakMegnyitasa(feladat) {
  percFeladatId = feladat.id;
  elem("perc-cim").textContent = feladat.nev;
  // Annyi percet ajánl fel, amennyi a mai célból még hátravan.
  const hatra = Math.ceil(feladat.mero.cel - napiMennyiseg(feladat, maiNap()));
  elem("perc-mezo").value = hatra > 0 ? Math.min(180, hatra) : 10;
  ajanlatokKirakasa("perc-gombok", "perc-mezo", PERC_AJANLATOK, "perc");
  elem("perc-ablak").showModal();
}

function percMentese(esemeny) {
  esemeny.preventDefault();
  elem("perc-ablak").close();
  idozitoInditasa(percFeladatId, Number(elem("perc-mezo").value));
}

// ---------- INDÍTÁS, SZÜNET, LEÁLLÍTÁS ----------

function idozitoInditasa(id, perc) {
  const hossz = perc * 60;
  idozito = { id, nap: maiNap(), hossz, vege: Date.now() + hossz * 1000, maradek: 0 };
  idozitoTarolasa();

  // A böngésző csak koppintás után enged hangot, ezért már most előkészítjük.
  if (window.AudioContext) {
    hang ??= new AudioContext();
    hang.resume();
  }
  megjelenites();
  idozitoAblakMegnyitasa();
}

function idozitoAblakMegnyitasa() {
  elem("idozito-ablak").showModal();
  kepernyoEbren();
  idozitoFrissitese();
}

function idozitoSzunet() {
  if (!idozito) return;
  if (idozito.vege === null) {
    idozito.vege = Date.now() + idozito.maradek * 1000;
  } else {
    idozito.maradek = hatralevoMasodperc();
    idozito.vege = null;
  }
  idozitoTarolasa();
  idozitoFrissitese();
}

// Leállítja az időzítőt, és a teendőhöz adja az eddig eltelt egész perceket.
// Visszaadja, hány percet írt be.
function idozitoLeallitasa() {
  if (!idozito) return 0;
  const { id, nap, hossz } = idozito;
  const perc = Math.floor((hossz - hatralevoMasodperc()) / 60);

  idozito = null;
  idozitoTarolasa();
  if (elem("idozito-ablak").open) elem("idozito-ablak").close();
  kepernyoZar?.release();
  kepernyoZar = null;

  // Ha közben új nap kezdődött, a tegnapi percek már nem számítanak bele a maiba.
  const beirhato = perc > 0 && nap === maiNap() && feladatok.some((feladat) => feladat.id === id);
  if (beirhato && mennyisegValtoztatasa(id, perc)) {
    uzenet(`${perc} perc hozzáadva.`);
    return perc;
  }
  megjelenites();
  return 0;
}

// Fél másodpercenként lefut: frissíti a kijelzést, és észreveszi, ha letelt az idő.
function idozitoFrissitese() {
  if (!idozito) return;

  const feladat = feladatok.find((adat) => adat.id === idozito.id);
  if (feladat?.mero?.egyseg !== "perc") {
    // Közben törölték a teendőt, vagy már nem percben méri.
    idozito = null;
    idozitoTarolasa();
    if (elem("idozito-ablak").open) elem("idozito-ablak").close();
    return;
  }

  const maradek = hatralevoMasodperc();
  if (maradek <= 0) {
    const perc = idozitoLeallitasa();
    if (perc > 0) uzenet(`${feladat.nev}: letelt az idő, ${perc} perc hozzáadva!`);
    csengetes();
    navigator.vibrate?.([200, 100, 200]);
    return;
  }

  const kartyaGomb = elem(`idozito-${feladat.id}`);
  if (kartyaGomb) kartyaGomb.querySelector("span").textContent = idoSzoveg(maradek);

  elem("idozito-cim").textContent = feladat.nev;
  elem("idozito-ido").textContent = idoSzoveg(maradek);
  elem("idozito-iv").style.strokeDashoffset = 100 - (maradek / idozito.hossz) * 100;
  elem("idozito-szunet").textContent = idozito.vege === null ? "Folytatás" : "Szünet";
}

// Két rövid, halk hang
function csengetes() {
  if (hang?.state !== "running") return;
  for (const kesleltetes of [0, 0.35]) {
    const kezdet = hang.currentTime + kesleltetes;
    const sip = hang.createOscillator();
    const hangero = hang.createGain();
    sip.frequency.value = 880;
    hangero.gain.setValueAtTime(0.2, kezdet);
    hangero.gain.exponentialRampToValueAtTime(0.001, kezdet + 0.3);
    sip.connect(hangero).connect(hang.destination);
    sip.start(kezdet);
    sip.stop(kezdet + 0.3);
  }
}

// Amíg az időzítő ablaka nyitva van, a kijelző ne kapcsoljon ki (ha a telefon támogatja).
async function kepernyoEbren() {
  try {
    kepernyoZar = (await navigator.wakeLock?.request("screen")) ?? null;
  } catch {
    kepernyoZar = null;
  }
}
