// Az oldal működése: megjelenítés, gombok, tárolás.
// A dátumszámítás a datum.js-ben, a mérhető teendők számolása a mero.js-ben van.

const TAROLO_KULCS = "szokaskoveto-adatok";
const NEV_HOSSZ = 120;

// Egy napi teendő (a kódban: feladat) így néz ki:
//   { id: "abc", nev: "Bevásárlás", kesz: false, mero: null, nap: "", mennyi: 0 }
// Ha mérhető, a mero nem null (lásd mero.js), és a "kesz" helyett a mennyiség számít.
let feladatok = [];
let megjelenitettNap = maiNap(); // ezt a napot mutatja most a képernyő

// A korábbi Szokások fül adatai. Már nem látszanak, de nem töröljük őket a telefonról.
let regiSzokasok = [];

// Ezeket ajánlja fel az új teendő ablaka. Nyugodtan írd át vagy bővítsd a listát.
// Amelyiknek van mérője, az százalékot mutat, a többit csak ki kell pipálni.
const ALAP_TEENDOK = [
  { nev: "2 liter víz", mero: { egyseg: "ml", cel: 2000 } },
  { nev: "Séta", mero: { egyseg: "lépés", cel: 8000 } },
  { nev: "Edzés", mero: { egyseg: "perc", cel: 45 } },
  { nev: "Olvasás", mero: { egyseg: "perc", cel: 30 } },
  { nev: "Tanulás", mero: { egyseg: "perc", cel: 60 } },
  { nev: "Ágyazás", mero: null },
  { nev: "Bevásárlás", mero: null },
  { nev: "Főzés", mero: null },
  { nev: "Mosogatás", mero: null },
  { nev: "Mosás", mero: null },
  { nev: "Takarítás", mero: null },
  { nev: "Korai lefekvés", mero: null },
];

// Rövidítés: elem("lista") ugyanaz, mint document.getElementById("lista")
function elem(id) {
  return document.getElementById(id);
}

// ---------- TÁROLÁS ----------

function ujAzonosito() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function ujFeladat(nev, mero) {
  return { id: ujAzonosito(), nev, kesz: false, mero, nap: "", mennyi: 0 };
}

// Ellenőrzi egy tárolt teendő adatait. Hibás adatnál hibát dob.
function ellenorzottFeladat(adat) {
  if (typeof adat?.nev !== "string" || adat.nev.trim() === "") throw new Error("Hibás név.");
  if (typeof adat.kesz !== "boolean") throw new Error("Hibás teendő.");

  const feladat = {
    id: typeof adat.id === "string" ? adat.id : ujAzonosito(),
    nev: adat.nev.trim().slice(0, NEV_HOSSZ),
    kesz: adat.kesz,
    mero: ervenyesMero(adat.mero) ? adat.mero : null,
    nap: ervenyesNap(adat.nap) ? adat.nap : "",
    mennyi: adat.mennyi >= 0 ? adat.mennyi : 0,
  };

  // A pipa napját régebben nem tároltuk, az ilyen a mai naphoz kerül.
  if (feladat.kesz && feladat.nap === "") feladat.nap = maiNap();

  // A régi teendőknek még nem volt mérőjük: ami mérhető (például a "2 liter víz"), az most kap.
  if (adat.mero === undefined) {
    feladat.mero = meroJavaslat(feladat.nev);
    if (feladat.mero && feladat.kesz) {
      feladat.nap = maiNap();
      feladat.mennyi = feladat.mero.cel;
    }
  }
  return feladat;
}

function betoltes() {
  const szoveg = localStorage.getItem(TAROLO_KULCS);
  feladatok = [];
  regiSzokasok = [];
  if (szoveg === null) return;

  try {
    const adatok = JSON.parse(szoveg);
    // A legelső változat csak a szokások listáját tárolta.
    regiSzokasok = (Array.isArray(adatok) ? adatok : adatok.szokasok) ?? [];
    feladatok = (adatok.feladatok ?? []).map(ellenorzottFeladat);
  } catch {
    // Ha a tárolt adat megsérült, félreteszünk róla egy másolatot, hogy ne vesszen el.
    localStorage.setItem(TAROLO_KULCS + "-serult", szoveg);
    uzenet("A tárolt adatok megsérültek, ezért üres listával indulunk.");
  }
}

// Eltárolja az új listát. Csak akkor cseréli le a régit, ha a tárolás sikerült.
function tarolas(ujLista) {
  try {
    const adatok = { szokasok: regiSzokasok, feladatok: ujLista };
    localStorage.setItem(TAROLO_KULCS, JSON.stringify(adatok));
  } catch {
    uzenet("Nem sikerült menteni. Lehet, hogy megtelt a tárhely.");
    return false;
  }
  feladatok = ujLista;
  megjelenites();
  return true;
}

// ---------- MEGJELENÍTÉS ----------

// Ha a beállításokban be van kapcsolva, a korábbi napok pipáit leveszi.
// Igaz, ha volt mit levenni (ilyenkor a tarolas már újra is rajzolta az oldalt).
function pipakNullazasa() {
  const regi = (feladat) => !feladat.mero && feladat.kesz && feladat.nap !== maiNap();
  if (!beallitasok().pipaNullazas || !feladatok.some(regi)) return false;
  return tarolas(
    feladatok.map((feladat) => (regi(feladat) ? { ...feladat, kesz: false, nap: "" } : feladat))
  );
}

function keszVan(feladat) {
  return keszArany(feladat, megjelenitettNap) === 1;
}

function koszones() {
  const ora = new Date().getHours();
  if (ora >= 4 && ora < 10) return "Jó reggelt!";
  if (ora >= 10 && ora < 18) return "Szép napot!";
  return "Jó estét!";
}

// A panel címe a haladástól függ.
function panelCim(arany, hatra) {
  if (feladatok.length === 0 || arany === 0) return koszones();
  if (hatra === 0) return "Mindennel kész!";
  return hatra === 1 ? "Már csak egy!" : `Még ${hatra} van hátra`;
}

// A cím alatti sor: mi a következő?
function panelUzenet(kovetkezo) {
  if (feladatok.length === 0) return "";
  if (!kovetkezo) return "Mára mindent elintéztél.";
  if (!kovetkezo.mero) return `Következő: ${kovetkezo.nev}`;
  const maradt = kerekites(kovetkezo.mero.cel - napiMennyiseg(kovetkezo, megjelenitettNap));
  return `Következő: ${kovetkezo.nev}, még ${szamSzoveg(maradt)} ${kovetkezo.mero.egyseg}`;
}

function panelFrissitese() {
  const arany = napiArany(feladatok, megjelenitettNap);
  const hatralevok = feladatok.filter((feladat) => !keszVan(feladat));

  elem("datum").textContent = napFelirat(megjelenitettNap);
  elem("haladas").textContent = panelCim(arany, hatralevok.length);
  elem("panel-uzenet").textContent = panelUzenet(hatralevok[0]);

  elem("gyuru").hidden = feladatok.length === 0;
  elem("gyuru").setAttribute("aria-label", `A mai nap ${szazalek(arany)}%-a kész`);
  elem("gyuru-szam").textContent = `${szazalek(arany)}%`;
  elem("gyuru-iv").style.strokeDashoffset = 100 - arany * 100;
  elem("gyuru-iv").style.opacity = arany === 0 ? 0 : 1;
  elem("osszesito").classList.toggle("minden-kesz", feladatok.length > 0 && hatralevok.length === 0);
}

// A dátum alatti óra, például 09:05
function oraFrissitese() {
  const most = new Date();
  elem("ora").textContent = [most.getHours(), most.getMinutes()]
    .map((szam) => String(szam).padStart(2, "0"))
    .join(":");
}

function megjelenites() {
  // Az újrarajzolás előtt megjegyezzük, melyik gombon állt a billentyűzet-fókusz.
  const fokuszId = document.activeElement?.id;

  // Pipáláskor ne ússzon be újra minden kártya.
  document.body.classList.remove("belep");

  megjelenitettNap = maiNap();
  panelFrissitese();
  oraFrissitese();
  hangulatFrissitese();
  naptarRajzolasa();

  elem("ures").hidden = feladatok.length > 0;
  elem("keszek-torlese").hidden = torolhetoKeszek().length === 0;

  // Elöl a hátralévő teendők, alattuk a készek
  const sorrend = [
    ...feladatok.filter((feladat) => !keszVan(feladat)),
    ...feladatok.filter(keszVan),
  ];
  const regiSavok = savSzelessegek();
  elem("lista").replaceChildren(
    ...sorrend.map((feladat) => (feladat.mero ? meroKeszites(feladat) : pipaKeszites(feladat)))
  );
  savokMozgatasa(regiSavok);

  if (fokuszId) elem(fokuszId)?.focus({ preventScroll: true });
}

// A mérők töltése a régi szintről folyik át az újra.
function savSzelessegek() {
  const savok = elem("lista").querySelectorAll(".toltes");
  return new Map([...savok].map((sav) => [sav.id, sav.style.getPropertyValue("--kesz")]));
}

function savokMozgatasa(regiSavok) {
  for (const sav of elem("lista").querySelectorAll(".toltes")) {
    const uj = sav.style.getPropertyValue("--kesz");
    if (!regiSavok.has(sav.id) || regiSavok.get(sav.id) === uj) continue;
    sav.style.setProperty("--kesz", regiSavok.get(sav.id));
    void sav.offsetWidth; // enélkül a böngésző nem venné észre a két külön értéket
    sav.style.setProperty("--kesz", uj);
    // A doboznál ettől nyílik ki a doboz füle és indul el a vízsugár.
    sav.closest("li").classList.toggle("toltodik", Number(uj) > Number(regiSavok.get(sav.id)));
  }
}

// Elindít egy CSS animációt: leveszi, majd újra felteszi az osztályt.
function animacio(cel, osztaly) {
  cel.classList.remove("belep", "lap-elore", "lap-hatra");
  void cel.offsetWidth; // enélkül a böngésző nem kezdené elölről
  cel.classList.add(osztaly);
}

function menuGombBeallitasa(kartya, feladat) {
  kartya.querySelector(".nev").textContent = feladat.nev;
  const gomb = kartya.querySelector(".menu-gomb");
  gomb.id = `menu-${feladat.id}`;
  gomb.setAttribute("aria-label", `${feladat.nev}: szerkesztés vagy törlés`);
  gomb.addEventListener("click", () => menuMegnyitasa(feladat, gomb));
}

// Kipipálható teendő
function pipaKeszites(feladat) {
  const sor = elem("feladat-minta").content.cloneNode(true);
  menuGombBeallitasa(sor, feladat);
  sor.querySelector(".feladat").classList.toggle("kesz", feladat.kesz);

  const pipaGomb = sor.querySelector(".feladat-pipa");
  pipaGomb.id = `feladat-${feladat.id}`;
  pipaGomb.setAttribute("aria-label", `${feladat.nev}: kész`);
  pipaGomb.setAttribute("aria-pressed", feladat.kesz);
  pipaGomb.addEventListener("click", () => feladatValtas(feladat.id));
  return sor;
}

// Mérhető teendő százalékmérővel
function meroKeszites(feladat) {
  const kartya = elem("mero-minta").content.cloneNode(true);
  const { egyseg, cel } = feladat.mero;
  const mennyi = napiMennyiseg(feladat, megjelenitettNap);
  const kesz = szazalek(keszArany(feladat, megjelenitettNap));
  const allas = `${szamSzoveg(mennyi)} / ${szamSzoveg(cel)} ${egyseg}`;
  menuGombBeallitasa(kartya, feladat);

  // A víz csík helyett dobozt kap.
  if (egyseg === "ml") {
    kartya.querySelector("li").classList.add("dobozos");
    kartya.querySelector(".mero-sav").replaceWith(elem("doboz-minta").content.cloneNode(true));
  }

  kartya.querySelector(".mero-szazalek").textContent = `${kesz}%`;
  kartya.querySelector(".mero-allas").textContent = allas;
  const sav = kartya.querySelector("[role=progressbar]");
  sav.setAttribute("aria-label", feladat.nev);
  sav.setAttribute("aria-valuenow", kesz);
  sav.setAttribute("aria-valuetext", `${kesz}%, ${allas}`);
  const toltes = kartya.querySelector(".toltes");
  toltes.id = `toltes-${feladat.id}`;
  toltes.style.setProperty("--kesz", kesz);

  const gyors = egyseg === "ml" ? beallitasok().pohar : EGYSEGEK[egyseg].gyors;
  const gyorsGomb = kartya.querySelector(".gyors-gomb");
  gyorsGomb.id = `gyors-${feladat.id}`;
  gyorsGomb.textContent = `+${szamSzoveg(gyors)} ${egyseg}`;
  gyorsGomb.addEventListener("click", () => mennyisegValtoztatasa(feladat.id, gyors));

  const beiroGomb = kartya.querySelector(".beiro-gomb");
  beiroGomb.id = `beiro-${feladat.id}`;
  beiroGomb.setAttribute("aria-label", `${feladat.nev}: mennyiség beírása`);
  beiroGomb.addEventListener("click", () => mennyisegAblakMegnyitasa(feladat.id));

  const idozitoGomb = kartya.querySelector(".idozito-gomb");
  idozitoGomb.id = `idozito-${feladat.id}`;
  idozitoGomb.hidden = egyseg !== "perc";
  idozitoGomb.classList.toggle("fut", idozito?.id === feladat.id);
  idozitoGomb.querySelector("span").textContent = idozitoFelirat(feladat);
  idozitoGomb.addEventListener("click", () => idozitoGombra(feladat));
  return kartya;
}

let uzenetIdozito;
function uzenet(szoveg) {
  elem("uzenet").textContent = szoveg;
  clearTimeout(uzenetIdozito);
  uzenetIdozito = setTimeout(() => (elem("uzenet").textContent = ""), 5000);
}

// ---------- PIPÁLÁS ÉS MÉRÉS ----------

// Ha minden kész, a megnyomott gombból apró konfetti pattan szét.
function unneples(gomb) {
  if (!beallitasok().animacio) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const hely = gomb.getBoundingClientRect();
  const konfetti = document.createElement("div");
  konfetti.className = "konfetti";
  konfetti.style.left = `${hely.left + hely.width / 2}px`;
  konfetti.style.top = `${hely.top + hely.height / 2}px`;

  for (let i = 0; i < 18; i++) {
    const irany = (i / 18) * 2 * Math.PI;
    const tavolsag = 50 + Math.random() * 60;
    const darab = document.createElement("span");
    darab.style.setProperty("--x", `${Math.cos(irany) * tavolsag}px`);
    darab.style.setProperty("--y", `${Math.sin(irany) * tavolsag}px`);
    konfetti.append(darab);
  }
  document.body.append(konfetti);
  setTimeout(() => konfetti.remove(), 900);
}

// Késznek jelöl egy teendőt, vagy visszavonja.
function feladatValtas(id) {
  const ujLista = feladatok.map((feladat) =>
    feladat.id === id ? { ...feladat, kesz: !feladat.kesz, nap: feladat.kesz ? "" : maiNap() } : feladat
  );
  if (!tarolas(ujLista)) return;

  if (feladatok.find((feladat) => feladat.id === id)?.kesz && feladatok.every(keszVan)) {
    unneples(elem(`feladat-${id}`));
  }
}

// Hozzáad a mai mennyiséghez, vagy negatív számnál levon belőle.
function mennyisegValtoztatasa(id, valtozas) {
  const mindKeszVolt = feladatok.every(keszVan);
  const nap = maiNap(); // éjfél után már az új naphoz ír
  const ujLista = feladatok.map((feladat) =>
    feladat.id === id ? mennyisegHozzaadva(feladat, valtozas, nap) : feladat
  );
  if (!tarolas(ujLista)) return false;
  if (!mindKeszVolt && feladatok.every(keszVan)) unneples(elem(`gyors-${id}`));
  return true;
}

// Választható számok egy számmező fölé (a mennyiségnél és az időzítőnél is ezt használjuk)
function ajanlatokKirakasa(gombokId, mezoId, ajanlatok, egyseg) {
  const kiemeles = () => {
    for (const gomb of elem(gombokId).children) {
      gomb.setAttribute("aria-pressed", gomb.dataset.szam === elem(mezoId).value);
    }
  };
  const gombok = ajanlatok.map((szam) => {
    const gomb = document.createElement("button");
    gomb.type = "button";
    gomb.className = "valaszto-gomb";
    gomb.dataset.szam = szam;
    gomb.textContent = `${szamSzoveg(szam)} ${egyseg}`;
    gomb.addEventListener("click", () => {
      elem(mezoId).value = szam;
      kiemeles();
    });
    return gomb;
  });
  elem(gombokId).replaceChildren(...gombok);
  elem(mezoId).oninput = kiemeles;
  kiemeles();
}

let mennyisegId = null; // melyik teendőhöz írunk be mennyiséget

function mennyisegAblakMegnyitasa(id) {
  ujNapEllenorzes();
  const feladat = feladatok.find((adat) => adat.id === id);
  const { egyseg, cel } = feladat.mero;
  const mennyi = napiMennyiseg(feladat, megjelenitettNap);

  mennyisegId = id;
  elem("mennyiseg-cim").textContent = feladat.nev;
  elem("mennyiseg-allas").textContent =
    `Ma eddig: ${szamSzoveg(mennyi)} / ${szamSzoveg(cel)} ${egyseg}`;
  elem("mennyiseg-felirat").textContent = `Mennyi volt most? (${egyseg})`;
  elem("mennyiseg-mezo").value = "";
  elem("mennyiseg-levonas").hidden = mennyi === 0;
  ajanlatokKirakasa("mennyiseg-gombok", "mennyiseg-mezo", EGYSEGEK[egyseg].ajanlat, egyseg);
  elem("mennyiseg-ablak").showModal();
}

// A Hozzáadás és a Levonás gomb is ide fut be, a gomb értéke 1 vagy -1.
function mennyisegMentese(esemeny) {
  esemeny.preventDefault();
  const irany = esemeny.submitter?.value === "-1" ? -1 : 1;
  elem("mennyiseg-ablak").close();
  mennyisegValtoztatasa(mennyisegId, irany * Number(elem("mennyiseg-mezo").value));
}

// A mérhetőket nem töröljük a készekkel együtt, mert azok holnap újraindulnak.
function torolhetoKeszek() {
  return feladatok.filter((feladat) => !feladat.mero && feladat.kesz);
}

function keszekTorlese() {
  const torlendok = torolhetoKeszek();
  kerdes(`Biztosan törlöd a kipipált teendőket (${torlendok.length} db)?`, "Törlés", () => {
    tarolas(feladatok.filter((feladat) => !torlendok.includes(feladat)));
  });
}

// ---------- HOZZÁADÁS, SZERKESZTÉS, TÖRLÉS ----------

let szerkesztettId = null; // mit szerkesztünk (null: újat veszünk fel)
let meroKezzel = false; // igaz, ha a mérést már kézzel állították, így nem írjuk felül

// Kirakja a választható alap teendőket. Ami már a listán van, azt nem ajánlja fel újra.
function alapTeendokKirakasa() {
  const vannak = feladatok.filter((adat) => adat.mero || !adat.kesz).map((adat) => adat.nev);
  const gombok = ALAP_TEENDOK.filter((alap) => !vannak.includes(alap.nev)).map((alap) => {
    const gomb = document.createElement("button");
    gomb.type = "button";
    gomb.className = "valaszto-gomb";
    gomb.dataset.nev = alap.nev;
    gomb.textContent = alap.nev;
    gomb.setAttribute("aria-pressed", false);
    gomb.addEventListener("click", () => {
      gomb.setAttribute("aria-pressed", gomb.getAttribute("aria-pressed") !== "true");
      // Ha van kiválasztott alap teendő, nem kötelező sajátot is írni.
      elem("nev-mezo").required = valasztottAlapok().length === 0;
    });
    return gomb;
  });
  elem("alap-teendok").replaceChildren(...gombok);
  return gombok.length;
}

function valasztottAlapok() {
  const gombok = [...elem("alap-teendok").querySelectorAll('[aria-pressed="true"]')];
  return gombok.map((gomb) => ALAP_TEENDOK.find((alap) => alap.nev === gomb.dataset.nev));
}

function meroMezokBeallitasa(mero) {
  elem("mero-egyseg").value = mero?.egyseg ?? "";
  elem("mero-cel").value = mero?.cel ?? "";
  meroMezokFrissitese();
}

// A mérés csak akkor látszik, ha már van név; a cél pedig csak akkor, ha mérhető.
function meroMezokFrissitese() {
  const vanNev = elem("nev-mezo").value.trim() !== "";
  const merheto = elem("mero-egyseg").value !== "";
  elem("mero-sor").hidden = !vanNev;
  elem("mero-cel-sor").hidden = !merheto;
  elem("mero-cel").disabled = !vanNev || !merheto;
}

function nevAblakMegnyitasa(feladat) {
  szerkesztettId = feladat?.id ?? null;
  meroKezzel = Boolean(feladat);
  elem("nev-cim").textContent = feladat ? "Teendő szerkesztése" : "Új teendő";
  elem("nev-mezo").value = feladat?.nev ?? "";
  elem("nev-mezo").required = true;
  meroMezokBeallitasa(feladat?.mero);

  // Alap teendőket csak újnál ajánlunk fel.
  elem("alap-teendok").replaceChildren();
  const vanAlap = !feladat && alapTeendokKirakasa() > 0;
  elem("alap-sor").hidden = !vanAlap;
  elem("nev-felirat").textContent = vanAlap ? "Vagy írj be sajátot" : "Mit kell megcsinálni?";

  elem("nev-ablak").showModal();
  // Ha lehet választani, ne ugorjon fel rögtön a billentyűzet.
  if (!vanAlap) elem("nev-mezo").focus();
}

// Gépelés közben felismeri, ha a teendő mérhető (például "vizet iszok").
function nevGepeles() {
  if (meroKezzel) meroMezokFrissitese();
  else meroMezokBeallitasa(meroJavaslat(elem("nev-mezo").value));
}

function egysegValasztas() {
  meroKezzel = true;
  elem("mero-cel").value = EGYSEGEK[elem("mero-egyseg").value]?.cel ?? "";
  meroMezokFrissitese();
}

function nevMentese(esemeny) {
  esemeny.preventDefault(); // ne töltse újra az oldalt
  const nev = elem("nev-mezo").value.trim();
  const alapok = valasztottAlapok();
  if (nev === "" && alapok.length === 0) {
    elem("nev-mezo").value = "";
    elem("nev-mezo").reportValidity();
    return;
  }

  const egyseg = elem("mero-egyseg").value;
  const mero = egyseg === "" ? null : { egyseg, cel: Number(elem("mero-cel").value) };
  elem("nev-ablak").close();

  if (szerkesztettId) {
    tarolas(feladatok.map((adat) => (adat.id === szerkesztettId ? atirva(adat, nev, mero) : adat)));
    return;
  }

  // Egyszerre több teendő is felvehető: a kiválasztottak és a beírt saját.
  const ujak = alapok.map((alap) => ujFeladat(alap.nev, alap.mero));
  if (nev !== "" && !alapok.some((alap) => alap.nev === nev)) ujak.push(ujFeladat(nev, mero));
  // Ha egy alap teendő korábbról kipipálva áll a listán, az új a helyére lép.
  const maradek = feladatok.filter(
    (feladat) => feladat.mero || !feladat.kesz || !alapok.some((alap) => alap.nev === feladat.nev)
  );
  tarolas([...maradek, ...ujak]);
}

// Más mértékegységnél a mai mennyiség nulláról indul, mert például a ml nem váltható percre.
function atirva(feladat, nev, mero) {
  const ujMeres = feladat.mero?.egyseg !== mero?.egyseg;
  return { ...feladat, nev, mero, ...(ujMeres && { kesz: false, nap: "", mennyi: 0 }) };
}

let menuGorgetes = 0; // hol állt az oldal, amikor a menü kinyílt

// Kis menü a kártya három pontja mellett
function menuMegnyitasa(feladat, gomb) {
  elem("menu-cim").textContent = feladat.nev;
  elem("menu-atnevezes").onclick = () => {
    elem("menu-ablak").close();
    nevAblakMegnyitasa(feladat);
  };
  elem("menu-torles").onclick = () => {
    elem("menu-ablak").close();
    kerdes(`Biztosan törlöd ezt: „${feladat.nev}”?`, "Törlés", () => {
      tarolas(feladatok.filter((masik) => masik.id !== feladat.id));
    });
  };
  menuGorgetes = window.scrollY;
  elem("menu-ablak").showModal();
  menuElhelyezese(gomb.getBoundingClientRect());
}

// A gomb bal oldalára teszi a menüt, de úgy, hogy ne lógjon ki a képernyőről.
function menuElhelyezese(gomb) {
  const menu = elem("menu-ablak");
  const hely = (kivant, meret, kepernyo) => Math.max(8, Math.min(kivant, kepernyo - meret - 8));
  menu.style.left = `${hely(gomb.left - menu.offsetWidth - 6, menu.offsetWidth, document.documentElement.clientWidth)}px`;
  menu.style.top = `${hely(gomb.top, menu.offsetHeight, window.innerHeight)}px`;
}

// Megerősítést kér, és csak igen válasz esetén futtatja le a megadott műveletet.
function kerdes(szoveg, igenFelirat, muvelet) {
  elem("kerdes-szoveg").textContent = szoveg;
  elem("kerdes-igen").textContent = igenFelirat;
  elem("kerdes-igen").onclick = () => {
    elem("kerdes-ablak").close();
    muvelet();
  };
  elem("kerdes-ablak").showModal();
}

// ---------- NAPVÁLTÁS ----------

// Ha a képernyő még a régi napot mutatja, átvált az újra.
function ujNapEllenorzes() {
  if (maiNap() === megjelenitettNap) return false;
  naptarMara();
  if (!pipakNullazasa()) megjelenites();
  return true;
}

// Amikor visszatérünk az oldalra, frissítünk mindent (a nap és az adatok is változhattak).
function visszateres() {
  if (document.hidden) return;
  betoltes();
  if (!ujNapEllenorzes() && !pipakNullazasa()) megjelenites();
  idozitoFrissitese();
  if (elem("idozito-ablak").open) kepernyoEbren();
}

// ---------- MAC-ES ABLAKOK ----------

// Minden felugró ablak tetejére kirakja a három lámpát. A piros bezárja az ablakot.
function ablakFejlecek() {
  for (const ablak of document.querySelectorAll("dialog")) {
    const fej = document.createElement("div");
    fej.className = "lampak";
    fej.innerHTML = '<button type="button" aria-label="Bezárás"></button><i></i><i></i>';
    fej.firstChild.addEventListener("click", () => ablak.close());
    ablak.prepend(fej);
    ablak.autofocus = true; // nyitáskor ne a piros lámpa legyen kijelölve
  }
}

// Az oldalon lévő ablakokat a fejlécük csukja össze és nyitja ki.
function ablakCsukas(fej) {
  fej.setAttribute("aria-expanded", fej.getAttribute("aria-expanded") !== "true");
}

// ---------- INDULÁS ----------

ablakFejlecek();
for (const fej of document.querySelectorAll(".ablak-fej")) {
  fej.addEventListener("click", () => ablakCsukas(fej));
}

elem("elso-elem").addEventListener("click", () => nevAblakMegnyitasa());
elem("uj-elem").addEventListener("click", () => nevAblakMegnyitasa());
elem("keszek-torlese").addEventListener("click", keszekTorlese);

elem("beallitas").addEventListener("click", beallitasokMegnyitasa);
elem("beallitas-kesz").addEventListener("click", () => elem("beallitas-ablak").close());
elem("tema-auto").addEventListener("click", () => temaValasztas("auto"));
elem("tema-feher").addEventListener("click", () => temaValasztas("feher"));
elem("tema-fekete").addEventListener("click", () => temaValasztas("fekete"));
for (const kapcsolo of document.querySelectorAll("[data-beallitas]")) {
  kapcsolo.addEventListener("change", () =>
    beallitasMentese(kapcsolo.dataset.beallitas, kapcsolo.checked)
  );
}
elem("pohar").addEventListener("change", () =>
  beallitasMentese("pohar", Number(elem("pohar").value))
);
for (const mezo of document.querySelectorAll("[data-szin]")) {
  mezo.addEventListener("input", () =>
    szinekMentese({ ...sajatSzinek(), [mezo.dataset.szin]: mezo.value })
  );
}
elem("szin-vissza").addEventListener("click", () => szinekMentese({}));
elem("kep-valasztas").addEventListener("click", () => elem("kep-fajl").click());
elem("kep-fajl").addEventListener("change", hatterkepFeltoltese);
elem("kep-torles").addEventListener("click", hatterkepTorlese);

elem("nev-urlap").addEventListener("submit", nevMentese);
elem("nev-mezo").addEventListener("input", nevGepeles);
elem("mero-egyseg").addEventListener("change", egysegValasztas);
elem("mero-cel").addEventListener("input", () => (meroKezzel = true));
elem("nev-megse").addEventListener("click", () => elem("nev-ablak").close());

elem("mennyiseg-urlap").addEventListener("submit", mennyisegMentese);
elem("mennyiseg-megse").addEventListener("click", () => elem("mennyiseg-ablak").close());

elem("menu-megse").addEventListener("click", () => elem("menu-ablak").close());
// A menü mellé koppintva vagy görgetéskor is bezárul
elem("menu-ablak").addEventListener("click", (esemeny) => {
  if (esemeny.target === elem("menu-ablak")) elem("menu-ablak").close();
});
window.addEventListener("resize", () => elem("menu-ablak").close());
window.addEventListener("scroll", () => {
  // A böngésző nyitáskor mozgás nélkül is jelez görgetést, azt nem vesszük figyelembe.
  if (Math.abs(window.scrollY - menuGorgetes) > 10) elem("menu-ablak").close();
});

elem("kerdes-megse").addEventListener("click", () => elem("kerdes-ablak").close());

elem("naptar-elozo").addEventListener("click", () => naptarLapozas(-1));
elem("naptar-kovetkezo").addEventListener("click", () => naptarLapozas(1));
elem("naptar-honap").addEventListener("click", naptarMara);
elem("program-urlap").addEventListener("submit", programMentese);
elem("program-kesz").addEventListener("click", () => elem("program-ablak").close());

elem("hirek-frissites").addEventListener("click", () => hirekFrissitese(true));
elem("hirek-tobb").addEventListener("click", () => {
  hirekMind = !hirekMind;
  hirekMegjelenitese();
});

elem("idojaras").addEventListener("click", idojarasMegnyitasa);
elem("varos-urlap").addEventListener("submit", varosMentese);
elem("idojaras-megse").addEventListener("click", () => elem("idojaras-ablak").close());

elem("levelek-gomb").addEventListener("click", levelekFrissitese);
elem("levelek-levalasztas").addEventListener("click", gmailLevalasztasa);
elem("levelek-fontos").addEventListener("click", () => levelLapValasztas("fontos"));
elem("levelek-gyanus").addEventListener("click", () => levelLapValasztas("gyanus"));
elem("gmail-urlap").addEventListener("submit", gmailMentese);
elem("gmail-megse").addEventListener("click", () => elem("gmail-ablak").close());
elem("gmail-oldal").textContent = location.origin;

elem("hangulat-modositas").addEventListener("click", hangulatModositasa);

elem("perc-urlap").addEventListener("submit", percMentese);
elem("perc-megse").addEventListener("click", () => elem("perc-ablak").close());
elem("idozito-szunet").addEventListener("click", idozitoSzunet);
elem("idozito-leallitas").addEventListener("click", idozitoLeallitasa);
elem("idozito-elrejtes").addEventListener("click", () => elem("idozito-ablak").close());

document.addEventListener("visibilitychange", visszateres);
window.addEventListener("pageshow", (esemeny) => {
  if (esemeny.persisted) visszateres(); // az első betöltéskor nem kell
});
window.addEventListener("storage", visszateres); // ha egy másik lapon változott valami
setInterval(ujNapEllenorzes, 10000); // 10 másodpercenként megnézi, elmúlt-e éjfél

hatterkepAlkalmazasa();
betoltes();
if (feladatok.length > 0) tarolas(feladatok); // a régi teendők új mérője is elmentődik
pipakNullazasa();
idozitoBetoltese();
megjelenites();
animacio(document.body, "belep");
hirekMegjelenitese();
hirekFrissitese();
idojarasMegjelenitese();
idojarasFrissitese();
levelekMegjelenitese();
if (gmailAzonosito()) {
  googleBetoltese();
  if (belepes) levelekFrissitese(); // újratöltés után nem kell újra belépni
}
setInterval(idojarasFrissitese, 60000);
setInterval(hirekFrissitese, 60000); // csak akkor tölt le, ha már 20 percesek a hírek
setInterval(idozitoFrissitese, 500);
setInterval(oraFrissitese, 1000);

// Megkérjük a böngészőt, hogy helyhiány esetén se törölje az adatokat.
navigator.storage?.persist?.();

// Internet nélküli működés
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js");
}
