// Hírek: közvetlenül a hírportálok saját hírfolyamát (RSS) olvassa, kulcs és szerver nélkül.
// Csak olyan portál kerülhet ide, amelyik megengedi, hogy más oldalról is olvassák.

const HIRFORRASOK = [
  ["Telex", "https://telex.hu/rss"],
  ["HVG", "https://hvg.hu/rss"],
  ["24.hu", "https://24.hu/feed/"],
  ["Index", "https://index.hu/24ora/rss/"],
];
const HIREK_KULCS = "szokaskoveto-hirek"; // { mikor, hirek }, hogy net nélkül is legyen mit olvasni
const HIR_FRISSITES = 20 * 60 * 1000; // 20 percenként kér újat
const HIR_MAX_KOR = 24 * 60 * 60 * 1000; // egy napnál régebbi hír nem érdekes
const HIR_KEVES = 6;
const HIR_SOK = 18;

let hirekMind = false; // a "Több hír" gomb kapcsolja

// ---------- FELDOLGOZÁS ----------

// A leírásból sima szöveget csinál, és legfeljebb két mondatot hagy meg.
function hirLenyeg(leiras) {
  const lap = new DOMParser().parseFromString(leiras, "text/html");
  const szoveg = (lap.querySelector("p") ?? lap.body).textContent.replace(/\s+/g, " ").trim();
  const mondatok = szoveg.split(/(?<=[.!?…])\s+(?=\p{Lu})/u);
  const rovid = mondatok.slice(0, 2).join(" ");
  return rovid.length > 220 ? `${rovid.slice(0, 217).trimEnd()}…` : rovid;
}

function hirekOlvasasa(xml, forras) {
  const lap = new DOMParser().parseFromString(xml, "text/xml");
  return [...lap.querySelectorAll("item")]
    .map((elemek) => {
      const mezo = (nev) => elemek.querySelector(`:scope > ${nev}`)?.textContent.trim() ?? "";
      return {
        forras,
        cim: mezo("title"),
        link: mezo("link"),
        lenyeg: hirLenyeg(mezo("description")),
        mikor: Date.parse(mezo("pubDate")),
      };
    })
    .filter((hir) => hir.cim && /^https:\/\//.test(hir.link) && !Number.isNaN(hir.mikor));
}

// A hosszabb szavak eleje: így a ragozott alakok is egyeznek (kormány, kormánynak).
function hirSzavai(hir) {
  const szavak = `${hir.cim} ${hir.lenyeg}`.toLowerCase().match(/[\p{L}\d]{5,}/gu) ?? [];
  return new Set(szavak.map((szo) => szo.slice(0, 6)));
}

// Két cikk ugyanarról szól, ha sok a közös szavuk.
function ugyanazAHir(egyik, masik) {
  const kozos = [...egyik].filter((szo) => masik.has(szo)).length;
  return kozos >= 3 && kozos / Math.min(egyik.size, masik.size) >= 0.3;
}

// Az számít fontosnak, amiről több portál is ír. Azonos fontosságnál a frissebb kerül előre,
// és egy témából csak egy cikk marad.
function hirekValogatasa(hirek, most) {
  const temak = [];
  const frissek = hirek
    .filter((hir) => most - hir.mikor < HIR_MAX_KOR)
    .sort((a, b) => b.mikor - a.mikor);

  for (const hir of frissek) {
    const szavak = hirSzavai(hir);
    const tema = temak.find((t) => ugyanazAHir(t.szavak, szavak));
    if (tema) tema.forrasok.add(hir.forras);
    else temak.push({ hir, szavak, forrasok: new Set([hir.forras]) });
  }

  const pont = (tema) => tema.forrasok.size * 6 - (most - tema.hir.mikor) / 3600000;
  return temak
    .sort((a, b) => pont(b) - pont(a))
    .slice(0, HIR_SOK)
    .map(({ hir, forrasok }) => ({ ...hir, forrasok: [...forrasok] }));
}

function mennyiIdeje(mikor, most) {
  const perc = Math.max(0, Math.floor((most - mikor) / 60000));
  if (perc < 1) return "most";
  if (perc < 60) return `${perc} perce`;
  if (perc < 24 * 60) return `${Math.floor(perc / 60)} órája`;
  return `${Math.floor(perc / (24 * 60))} napja`;
}

// ---------- LETÖLTÉS ----------

function mentettHirek() {
  try {
    const mentett = JSON.parse(localStorage.getItem(HIREK_KULCS));
    return Array.isArray(mentett?.hirek) ? mentett : { mikor: 0, hirek: [] };
  } catch {
    return { mikor: 0, hirek: [] };
  }
}

async function hirekLetoltese() {
  const valaszok = await Promise.allSettled(
    HIRFORRASOK.map(async ([nev, cim]) => {
      const valasz = await fetch(cim, { signal: AbortSignal.timeout(15000) });
      if (!valasz.ok) throw new Error(`${nev}: ${valasz.status}`);
      return hirekOlvasasa(await valasz.text(), nev);
    })
  );
  // Ha egy portál éppen nem elérhető, a többi híre attól még megjelenik.
  return valaszok.filter((v) => v.status === "fulfilled").flatMap((v) => v.value);
}

async function hirekFrissitese(kerte = false) {
  if (!beallitasok().hirek) return;
  if (!kerte && Date.now() - mentettHirek().mikor < HIR_FRISSITES) return;

  const gomb = elem("hirek-frissites");
  if (gomb.disabled) return; // már folyamatban van
  gomb.disabled = true;
  elem("hirek-allapot").textContent = "Hírek letöltése…";

  const hirek = await hirekLetoltese();
  gomb.disabled = false;
  if (hirek.length > 0) {
    const mikor = Date.now();
    try {
      localStorage.setItem(HIREK_KULCS, JSON.stringify({ mikor, hirek: hirekValogatasa(hirek, mikor) }));
    } catch {
      uzenet("Nem sikerült elmenteni a híreket. Lehet, hogy megtelt a tárhely.");
    }
  }
  hirekMegjelenitese(hirek.length === 0);
}

// ---------- MEGJELENÍTÉS ----------

function hirekMegjelenitese(hiba = false) {
  const { mikor, hirek } = mentettHirek();
  const sorok = hirek.slice(0, hirekMind ? HIR_SOK : HIR_KEVES).map((hir) => {
    const sor = elem("hir-minta").content.cloneNode(true);
    sor.querySelector("a").href = hir.link;
    sor.querySelector(".hir-cim").textContent = hir.cim;
    sor.querySelector(".hir-lenyeg").textContent = hir.lenyeg;
    sor.querySelector(".hir-forras").textContent =
      `${hir.forrasok.join(", ")} · ${mennyiIdeje(hir.mikor, Date.now())}`;
    return sor;
  });
  elem("hirek-lista").replaceChildren(...sorok);
  elem("hirek-tobb").hidden = hirek.length <= HIR_KEVES;
  elem("hirek-tobb").textContent = hirekMind ? "Kevesebb" : "Több hír";

  if (hiba) elem("hirek-allapot").textContent = "Most nem sikerült letölteni a híreket.";
  else elem("hirek-allapot").textContent = mikor ? `Frissítve: ${mennyiIdeje(mikor, Date.now())}` : "";
}
