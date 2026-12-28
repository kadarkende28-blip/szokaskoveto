// Napi hangulat és energia, 1-től 5-ig.
// Így tároljuk: { "2026-12-28": { hangulat: 4, energia: 3 } }

const HANGULAT_KULCS = "szokaskoveto-hangulat";

const SKALAK = {
  hangulat: {
    kerdes: "Milyen ma a hangulatod?",
    nevek: ["nagyon rossz", "rossz", "közepes", "jó", "nagyon jó"],
  },
  energia: {
    kerdes: "Mennyi ma az energiád?",
    nevek: ["nagyon kevés", "kevés", "közepes", "sok", "nagyon sok"],
  },
};

function hangulatok() {
  try {
    return JSON.parse(localStorage.getItem(HANGULAT_KULCS)) ?? {};
  } catch {
    return {};
  }
}

function hangulatokTarolasa(adatok) {
  try {
    localStorage.setItem(HANGULAT_KULCS, JSON.stringify(adatok));
  } catch {
    uzenet("Nem sikerült menteni. Lehet, hogy megtelt a tárhely.");
  }
  hangulatFrissitese();
}

// Először a hangulatot kérdezi, utána az energiát, végül ikonnal is mutatja a választ.
function hangulatFrissitese() {
  const mai = hangulatok()[megjelenitettNap] ?? {};
  const mezo = mai.hangulat === undefined ? "hangulat" : "energia";
  const megvan = mai.hangulat !== undefined && mai.energia !== undefined;

  elem("hangulat").hidden = megvan;
  elem("hangulat-valasz").hidden = !megvan;

  if (megvan) {
    for (const mezo of ["hangulat", "energia"]) {
      elem(`${mezo}-ikon`).setAttribute("href", `#ikon-${mezo}-${mai[mezo]}`);
    }
    elem("hangulat-szoveg").textContent = `${SKALAK.hangulat.nevek[mai.hangulat - 1]} hangulat`;
    elem("energia-szoveg").textContent = `${SKALAK.energia.nevek[mai.energia - 1]} energia`;
    return;
  }

  elem("hangulat-kerdes").textContent = SKALAK[mezo].kerdes;
  const gombok = SKALAK[mezo].nevek.map((nev, i) => {
    const gomb = document.createElement("button");
    gomb.type = "button";
    gomb.setAttribute("aria-label", nev);
    gomb.innerHTML = `<svg class="ikon"><use href="#ikon-${mezo}-${i + 1}"/></svg>`;
    gomb.addEventListener("click", () => hangulatRogzitese(mezo, i + 1));
    return gomb;
  });
  elem("hangulat-gombok").replaceChildren(...gombok);
}

function hangulatRogzitese(mezo, ertek) {
  if (ujNapEllenorzes()) return; // közben elmúlt éjfél
  const adatok = hangulatok();
  adatok[megjelenitettNap] = { ...adatok[megjelenitettNap], [mezo]: ertek };
  hangulatokTarolasa(adatok);
}

// A mai választ törli, így újra megkérdezi.
function hangulatModositasa() {
  const adatok = hangulatok();
  delete adatok[megjelenitettNap];
  hangulatokTarolasa(adatok);
  window.scrollTo(0, 0);
}
