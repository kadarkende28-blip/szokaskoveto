// Saját színek. A két témának külön színei vannak, így a fehér és a fekete is átszabható.
// Így tároljuk a beállítások között: szinek: { feher: { hatter: "#ffeedd" }, fekete: {} }
// Amelyik szín nincs megadva, ott a style.css eredeti színe marad.

// Ezt mutatják a színválasztók, amíg nem állítasz át semmit
const ALAP_SZINEK = {
  feher: {
    kiemelo: "#08854a",
    gomb: "#eceeef",
    panel: "#ffffff",
    hatter: "#f3f5f6",
    fejlec: "#e8f2ed",
    feny: "#2fb57c",
    viz: "#5cb8f0",
  },
  fekete: {
    kiemelo: "#ffffff",
    gomb: "#d5dde1",
    panel: "#1b2226",
    hatter: "#12171a",
    fejlec: "#1f2a30",
    feny: "#84bcde",
    viz: "#409ce2",
  },
};

// Egy koppintással választható színek: [név, kiemelő fehér témában, kiemelő fekete témában]
const SZIN_AJANLATOK = [
  ["Kék", "#0066cc", "#4da3ff"],
  ["Lila", "#8a3ab9", "#c77dff"],
  ["Rózsaszín", "#c2185b", "#ff6b9d"],
  ["Narancs", "#a85100", "#ffa040"],
  ["Zöld", "#08854a", "#4cd98a"],
  ["Grafit", "#4a5560", "#b8c4cc"],
];

// ---------- SZÁMOLÁS ----------

// "#ff8000" → [255, 128, 0]
function szinReszei(szin) {
  return [1, 3, 5].map((hely) => parseInt(szin.slice(hely, hely + 2), 16));
}

function ervenyesSzin(szin) {
  return /^#[0-9a-f]{6}$/i.test(szin);
}

// Mennyire világos a szín a szemnek? 0: fekete, 1: fehér
function vilagossag(szin) {
  const [piros, zold, kek] = szinReszei(szin).map((ertek) => {
    const arany = ertek / 255;
    return arany <= 0.04045 ? arany / 12.92 : ((arany + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * piros + 0.7152 * zold + 0.0722 * kek;
}

// Két szín kontrasztja 1 és 21 között. A jól olvasható szöveghez legalább 4,5 kell.
function kontraszt(egyik, masik) {
  const [vilagos, sotet] = [vilagossag(egyik), vilagossag(masik)].sort((a, b) => b - a);
  return (vilagos + 0.05) / (sotet + 0.05);
}

// Fekete vagy fehér szöveg olvasható jobban ezen a színen?
function szovegSzin(hatter) {
  return kontraszt(hatter, "#000000") >= kontraszt(hatter, "#ffffff") ? "#000000" : "#ffffff";
}

// Milyen CSS-változók tartoznak a választott színekhez? A sajat csak az átállítottakat tartalmazza.
function szinValtozok(sajat, tema) {
  const szinek = { ...ALAP_SZINEK[tema], ...sajat };
  const vilagosabb = (szin, mennyivel) => `color-mix(in srgb, ${szin}, white ${mennyivel}%)`;
  const sotetebb = (szin, mennyivel) => `color-mix(in srgb, ${szin}, black ${mennyivel}%)`;
  const atlatszo = (szin, mennyi) => `rgb(${szinReszei(szin).join(" ")} / ${mennyi})`;
  const valtozok = {};

  if (sajat.kiemelo) {
    const szin = szinek.kiemelo;
    valtozok["--kiemelo"] = szin;
    valtozok["--kitoltes"] = `linear-gradient(180deg, ${vilagosabb(szin, 14)}, ${sotetebb(szin, 8)})`;
    valtozok["--folyadek"] = `linear-gradient(180deg, ${vilagosabb(szin, 40)}, ${szin})`;
    valtozok["--kiemelon"] = szovegSzin(szin);
    valtozok["--uveg-kiemelt"] = tema === "fekete" ? szovegSzin(szin) : szin;
  }
  if (sajat.gomb) {
    const szin = szinek.gomb;
    valtozok["--gomb-halvany"] = `linear-gradient(180deg, ${vilagosabb(szin, 14)}, ${sotetebb(szin, 8)})`;
    valtozok["--gomb-szoveg"] = szovegSzin(szin);
  }
  if (sajat.panel) {
    const szin = szinek.panel;
    const szoveg = szovegSzin(szin);
    valtozok["--szoveg"] = szoveg;
    valtozok["--figyelem"] = szoveg === "#000000" ? "#8f1d1d" : "#ffc4bc";
    valtozok["--halvany"] = `color-mix(in srgb, ${szoveg} 78%, ${szin})`;
    valtozok["--vonal"] = `color-mix(in srgb, ${szoveg} 22%, transparent)`;
    valtozok["--kartya"] = szin;
    valtozok["--panel"] = `linear-gradient(165deg, ${vilagosabb(szin, 10)}, ${szin})`;
    valtozok["--folyekony"] =
      `radial-gradient(120% 90% at 12% -20%, rgb(255 255 255 / 0.35), transparent 55%), ${atlatszo(szin, 0.72)}`;
    valtozok["--belso"] = `color-mix(in srgb, ${szoveg} 7%, transparent)`;
    valtozok["--folyekony-szuro"] = "blur(16px) saturate(190%)";
  }
  if (sajat.hatter) {
    const szin = szinek.hatter;
    valtozok["--hatter"] = szin;
    valtozok["--hatter-atmenet"] =
      `linear-gradient(180deg, ${vilagosabb(szin, 12)}, ${szin} 55%, ${sotetebb(szin, 10)})`;
  }
  if (sajat.fejlec) {
    const szin = szinek.fejlec;
    valtozok["--fejlec-szoveg"] = szovegSzin(szin);
    valtozok["--fejlec"] =
      `linear-gradient(180deg, ${sotetebb(szin, 14)}, ${szin} 50%, ${vilagosabb(szin, 14)})`;
  }
  if (sajat.feny) {
    valtozok["--fejlec-feny"] = szinReszei(szinek.feny).join(" ");
    valtozok["--ragyogas"] = szinReszei(szinek.feny).join(" ");
  }

  if (sajat.viz) {
    const reszek = szinReszei(szinek.viz);
    valtozok["--viz"] = reszek.join(" ");
    valtozok["--viz-mely"] = reszek.map((ertek) => Math.round(ertek * 0.62)).join(" "); // lefelé sötétedik
  }

  // Ezek több színtől is függnek, hogy a felirat mindig olvasható maradjon.
  if (sajat.panel || sajat.hatter) valtozok["--hatter-szoveg"] = szovegSzin(szinek.hatter);
  if (sajat.fejlec || sajat.kiemelo) {
    const latszik = kontraszt(szinek.kiemelo, szinek.fejlec) >= 3;
    valtozok["--logo"] = latszik ? szinek.kiemelo : szovegSzin(szinek.fejlec);
  }
  return valtozok;
}

// ---------- ALKALMAZÁS ----------

let beallitottValtozok = []; // amiket legutóbb beállítottunk, hogy el is tudjuk venni

// Az éppen látható téma átállított színei
function sajatSzinek() {
  const mentett = beallitasok().szinek?.[document.documentElement.dataset.tema] ?? {};
  return Object.fromEntries(Object.entries(mentett).filter(([, szin]) => ervenyesSzin(szin)));
}

function szinekAlkalmazasa() {
  const stilus = document.documentElement.style;
  for (const nev of beallitottValtozok) stilus.removeProperty(nev);

  const valtozok = szinValtozok(sajatSzinek(), document.documentElement.dataset.tema);
  for (const [nev, ertek] of Object.entries(valtozok)) stilus.setProperty(nev, ertek);
  beallitottValtozok = Object.keys(valtozok);
}

function szinekMentese(ujak) {
  const tema = document.documentElement.dataset.tema;
  beallitasTarolasa("szinek", { ...beallitasok().szinek, [tema]: ujak });
  szinekAlkalmazasa();
  szinekFrissitese();
}

// ---------- A BEÁLLÍTÁSOK ABLAK SZÍNES RÉSZE ----------

function szinekFrissitese() {
  const tema = document.documentElement.dataset.tema;
  const sajat = sajatSzinek();
  const mostani = { ...ALAP_SZINEK[tema], ...sajat };

  elem("szin-tema").textContent = tema === "fekete" ? "A fekete téma színei" : "A fehér téma színei";
  for (const mezo of document.querySelectorAll("[data-szin]")) {
    mezo.value = mostani[mezo.dataset.szin];
  }
  elem("szin-vissza").disabled = Object.keys(sajat).length === 0;

  const gombok = SZIN_AJANLATOK.map(([nev, feher, fekete]) => {
    const szin = tema === "fekete" ? fekete : feher;
    const gomb = document.createElement("button");
    gomb.type = "button";
    gomb.className = "szin-potty";
    gomb.style.setProperty("--potty", szin);
    gomb.title = nev;
    gomb.setAttribute("aria-label", nev);
    gomb.setAttribute("aria-pressed", mostani.kiemelo === szin);
    gomb.addEventListener("click", () => {
      szinekMentese({ ...sajatSzinek(), kiemelo: szin, feny: szin });
      elem("szin-ajanlatok").querySelector(`[aria-label="${nev}"]`).focus();
    });
    return gomb;
  });
  elem("szin-ajanlatok").replaceChildren(...gombok);
}
