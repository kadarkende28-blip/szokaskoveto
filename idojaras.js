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
    return { hely: mentett?.hely ?? ALAP_HELY, adat: mentett?.adat ?? null };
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
    current: "temperature_2m,weather_code,is_day",
    daily: "temperature_2m_max,temperature_2m_min",
    timezone: "auto",
    forecast_days: 1,
  });
  return {
    mikor: Date.now(),
    fok: valasz.current.temperature_2m,
    kod: valasz.current.weather_code,
    nappal: valasz.current.is_day === 1,
    max: valasz.daily.temperature_2m_max[0],
    min: valasz.daily.temperature_2m_min[0],
  };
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
  elem("idojaras").setAttribute("aria-label", `Időjárás, ${hely.nev}: ${fok} ${leiras}`);
  elem("idojaras").classList.toggle("regi", !adat || Date.now() - adat.mikor > IDOJARAS_REGI);

  elem("idojaras-cim").textContent = [hely.nev, hely.orszag].filter(Boolean).join(", ");
  elem("idojaras-nagy-ikon").setAttribute("href", `#ikon-ido-${ikon}`);
  elem("idojaras-nagy-fok").textContent = fok;
  elem("idojaras-leiras").textContent = leiras;
  elem("idojaras-reszletek").textContent = adat
    ? `Legmelegebb: ${fokSzoveg(adat.max)} · Leghidegebb: ${fokSzoveg(adat.min)} · Frissítve: ${mennyiIdeje(adat.mikor, Date.now())}`
    : "Most nem sikerült letölteni.";
}

function idojarasMegnyitasa() {
  idojarasMegjelenitese();
  elem("varos-mezo").value = mentettIdojaras().hely.nev;
  elem("varos-hiba").textContent = "";
  elem("idojaras-ablak").showModal();
}
