// Időjárás a fejléc jobb sarkában. Az Open-Meteo ingyenes adatait használja, kulcs nélkül.
// A telefon helyzetét nem kéri el: a beírt város időjárását mutatja.

const IDOJARAS_KULCS = "szokaskoveto-idojaras"; // { hely, adat }, hogy net nélkül is látsszon az utolsó
const IDOJARAS_FRISSITES = 30 * 60 * 1000; // 30 percenként kér újat
const IDOJARAS_REGI = 3 * 60 * 60 * 1000; // 3 óra után halványan jelenik meg
const ALAP_HELY = { nev: "Budapest", orszag: "Magyarország", szelesseg: 47.498, hosszusag: 19.04 };

let idojarasToltes = false;

// ---------- FELDOLGOZÁS ----------

// Az időjárás nemzetközi kódjából rajzot és magyar nevet csinál.
function idojarasLeiras(kod, nappal) {
  const eg = nappal ? "nap" : "hold";
  if (kod === 0) return [eg, "Derült"];
  if (kod === 1) return [eg, "Többnyire derült"];
  if (kod === 2) return ["reszben", "Részben felhős"];
  if (kod === 3) return ["felho", "Borult"];
  if (kod === 45 || kod === 48) return ["kod", "Köd"];
  if (kod >= 51 && kod <= 55) return ["eso", "Szitálás"];
  if ([56, 57, 66, 67].includes(kod)) return ["eso", "Ónos eső"];
  if (kod >= 61 && kod <= 65) return ["eso", "Eső"];
  if (kod >= 80 && kod <= 82) return ["eso", "Zápor"];
  if ((kod >= 71 && kod <= 77) || kod === 85 || kod === 86) return ["ho", "Havazás"];
  if (kod >= 95) return ["zivatar", "Zivatar"];
  return ["felho", "Ismeretlen"];
}

function fokSzoveg(fok) {
  const kerek = Math.round(fok) || 0; // a "|| 0" a -0 miatt kell
  return `${kerek < 0 ? "−" : ""}${Math.abs(kerek)}°`;
}

// Az Open-Meteo válaszából kiveszi, amit megmutatunk.
function idojarasFeldolgozasa({ current, hourly, daily }) {
  const orak = hourly.time.map((ido, i) => ({
    ora: ido.slice(11, 16),
    fok: hourly.temperature_2m[i],
    eso: hourly.precipitation_probability[i],
    kod: hourly.weather_code[i],
    nappal: hourly.is_day[i] === 1,
  }));
  const napok = daily.time.map((nap, i) => ({
    nap,
    max: daily.temperature_2m_max[i],
    min: daily.temperature_2m_min[i],
    eso: daily.precipitation_probability_max[i],
    kod: daily.weather_code[i],
  }));
  return {
    fok: current.temperature_2m,
    hoerzet: current.apparent_temperature,
    para: current.relative_humidity_2m,
    szel: current.wind_speed_10m,
    kod: current.weather_code,
    nappal: current.is_day === 1,
    csapadek: daily.precipitation_sum[0],
    uv: daily.uv_index_max[0],
    napkelte: daily.sunrise[0].slice(11, 16),
    napnyugta: daily.sunset[0].slice(11, 16),
    orak: orak.filter((_, i) => i % 2 === 0), // két óránként elég
    napok,
  };
}

// Kerekített szám mértékegységgel. Ha az adat hiányzik, egy vonal.
function ertekSzoveg(szam, egyseg) {
  return Number.isFinite(szam) ? `${Math.round(szam)}${egyseg}` : "–";
}

// Ha van pontosan ilyen nevű magyar település, azt választja, különben az első találatot.
function helyValasztas(talalatok, keresett) {
  const magyar = talalatok.find(
    (t) => t.country_code === "HU" && t.name.toLowerCase() === keresett.toLowerCase()
  );
  const talalat = magyar ?? talalatok[0];
  if (!talalat) return null;
  return {
    nev: talalat.name,
    orszag: talalat.country ?? "",
    szelesseg: talalat.latitude,
    hosszusag: talalat.longitude,
  };
}

// ---------- LETÖLTÉS ----------

function mentettIdojaras() {
  try {
    const mentett = JSON.parse(localStorage.getItem(IDOJARAS_KULCS));
    return { hely: mentett?.hely ?? ALAP_HELY, adat: mentett?.adat?.napok ? mentett.adat : null };
  } catch {
    return { hely: ALAP_HELY, adat: null };
  }
}

function idojarasTarolasa(hely, adat) {
  try {
    localStorage.setItem(IDOJARAS_KULCS, JSON.stringify({ hely, adat }));
    return true;
  } catch {
    return false;
  }
}

async function jsonLetoltese(cim, keres) {
  const valasz = await fetch(`${cim}?${new URLSearchParams(keres)}`, { signal: AbortSignal.timeout(15000) });
  if (!valasz.ok) throw new Error(`Időjárás: ${valasz.status}`);
  return valasz.json();
}

async function idojarasLetoltese(hely) {
  const valasz = await jsonLetoltese("https://api.open-meteo.com/v1/forecast", {
    latitude: hely.szelesseg,
    longitude: hely.hosszusag,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m",
    hourly: "temperature_2m,precipitation_probability,weather_code,is_day",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,weather_code,uv_index_max,sunrise,sunset",
    timezone: "auto",
    forecast_hours: 12,
    forecast_days: 4,
  });
  return { mikor: Date.now(), ...idojarasFeldolgozasa(valasz) };
}

async function idojarasFrissitese() {
  const { hely, adat } = mentettIdojaras();
  if (!beallitasok().idojaras || idojarasToltes) return;
  if (adat && Date.now() - adat.mikor < IDOJARAS_FRISSITES) {
    idojarasMegjelenitese(); // csak a "Frissítve" szöveg változik
    return;
  }

  idojarasToltes = true;
  try {
    const uj = await idojarasLetoltese(hely);
    // Ha közben várost váltottál, a régi város adatát eldobjuk.
    if (mentettIdojaras().hely.nev === hely.nev) idojarasTarolasa(hely, uj);
  } catch {
    // Nincs net: marad az utolsó adat, és egy perc múlva újra próbálja.
  }
  idojarasToltes = false;
  idojarasMegjelenitese();
}

async function varosMentese(esemeny) {
  esemeny.preventDefault();
  const keresett = elem("varos-mezo").value.trim();
  const gomb = elem("varos-mentes");
  if (!keresett || gomb.disabled) return;

  gomb.disabled = true;
  elem("varos-hiba").textContent = "Keresés…";
  try {
    const valasz = await jsonLetoltese("https://geocoding-api.open-meteo.com/v1/search", {
      name: keresett,
      count: 10,
      language: "hu",
    });
    const hely = helyValasztas(valasz.results ?? [], keresett);
    if (!hely) {
      elem("varos-hiba").textContent = "Nem találok ilyen várost. Ellenőrizd, jól írtad-e.";
    } else {
      const mentve = idojarasTarolasa(hely, await idojarasLetoltese(hely));
      elem("varos-hiba").textContent = mentve ? "" : "Nem sikerült menteni. Lehet, hogy megtelt a tárhely.";
      elem("varos-mezo").value = mentettIdojaras().hely.nev;
    }
  } catch {
    elem("varos-hiba").textContent = "Most nem érem el az időjárást. Van internet?";
  }
  gomb.disabled = false;
  idojarasMegjelenitese();
}

// ---------- MEGJELENÍTÉS ----------

function idojarasMegjelenitese() {
  const { hely, adat } = mentettIdojaras();
  const [ikon, leiras] = adat ? idojarasLeiras(adat.kod, adat.nappal) : ["felho", "Még nincs adat"];
  const fok = adat ? fokSzoveg(adat.fok) : "–";

  elem("idojaras-ikon").setAttribute("href", `#ikon-ido-${ikon}`);
  elem("idojaras-fok").textContent = fok;
  elem("idojaras-varos").textContent = hely.nev;
  elem("idojaras-roviden").textContent = adat
    ? `Pára ${ertekSzoveg(adat.para, "%")} · Eső ${ertekSzoveg(adat.napok[0].eso, "%")}`
    : "";
  elem("idojaras").setAttribute("aria-label", `Időjárás, ${hely.nev}: ${fok} ${leiras}`);
  elem("idojaras").classList.toggle("regi", !adat || Date.now() - adat.mikor > IDOJARAS_REGI);

  elem("idojaras-cim").textContent = [hely.nev, hely.orszag].filter(Boolean).join(", ");
  elem("idojaras-nagy-ikon").setAttribute("href", `#ikon-ido-${ikon}`);
  elem("idojaras-nagy-fok").textContent = fok;
  elem("idojaras-leiras").textContent = leiras;
  elem("idojaras-reszletek").textContent = adat
    ? `Frissítve: ${mennyiIdeje(adat.mikor, Date.now())}`
    : "Most nem sikerült letölteni.";
  idojarasReszletek(adat);
}

// A felugró ablak csempéi, a következő órák és a következő napok
function idojarasReszletek(adat) {
  const csempek = !adat ? [] : [
    ["Hőérzet", fokSzoveg(adat.hoerzet)],
    ["Páratartalom", ertekSzoveg(adat.para, "%")],
    ["Eső esélye ma", ertekSzoveg(adat.napok[0].eso, "%")],
    ["Csapadék ma", `${szamSzoveg(adat.csapadek ?? 0)} mm`],
    ["Szél", ertekSzoveg(adat.szel, " km/h")],
    ["UV-index", ertekSzoveg(adat.uv, "")],
    ["Max / min", `${fokSzoveg(adat.napok[0].max)} / ${fokSzoveg(adat.napok[0].min)}`],
    ["Napkelte", adat.napkelte],
    ["Napnyugta", adat.napnyugta],
  ];
  elem("idojaras-csempek").replaceChildren(
    ...csempek.map(([nev, ertek]) => {
      const csempe = document.createElement("div");
      csempe.append(szovegElem("dt", nev), szovegElem("dd", ertek));
      return csempe;
    })
  );

  elem("idojaras-orak").replaceChildren(
    ...(adat?.orak ?? []).map((ora) =>
      idojarasSor(ora.ora, idojarasLeiras(ora.kod, ora.nappal), fokSzoveg(ora.fok), ora.eso)
    )
  );
  elem("idojaras-napok").replaceChildren(
    ...(adat?.napok ?? []).slice(1).map((nap) => {
      const [ev, honap, szam] = nap.nap.split("-").map(Number);
      const nev = new Date(ev, honap - 1, szam).toLocaleDateString("hu-HU", { weekday: "long" });
      return idojarasSor(nev, idojarasLeiras(nap.kod, true), `${fokSzoveg(nap.max)} / ${fokSzoveg(nap.min)}`, nap.eso);
    })
  );
}

function szovegElem(fajta, szoveg) {
  const uj = document.createElement(fajta);
  uj.textContent = szoveg;
  return uj;
}

function idojarasSor(mikor, [ikon, leiras], fok, eso) {
  const sor = elem("ido-minta").content.cloneNode(true);
  sor.querySelector("span").textContent = mikor;
  sor.querySelector("svg").setAttribute("aria-label", leiras);
  sor.querySelector("use").setAttribute("href", `#ikon-ido-${ikon}`);
  sor.querySelector("b").textContent = fok;
  sor.querySelector("small").textContent = `Eső ${ertekSzoveg(eso, "%")}`;
  return sor;
}

function idojarasMegnyitasa() {
  idojarasMegjelenitese();
  elem("varos-mezo").value = mentettIdojaras().hely.nev;
  elem("varos-hiba").textContent = "";
  elem("idojaras-ablak").showModal();
}
