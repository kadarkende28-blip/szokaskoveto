// A naptár az oldal tetején, és az előre felvett programok (például fogorvos).
// Így tároljuk: [{ id: "abc", nap: "2026-12-30", ido: "15:00", nev: "Fogorvos" }]
// (az ido üres szöveg, ha nincs megadva időpont)

const PROGRAM_KULCS = "szokaskoveto-programok";

let naptarHonap = honapElseje(maiNap()); // a megjelenített hónap első napja
let programNap = maiNap(); // a megnyitott nap

function programok() {
  try {
    const adatok = JSON.parse(localStorage.getItem(PROGRAM_KULCS));
    return Array.isArray(adatok) ? adatok : [];
  } catch {
    return [];
  }
}

function programokTarolasa(adatok) {
  try {
    localStorage.setItem(PROGRAM_KULCS, JSON.stringify(adatok));
  } catch {
    uzenet("Nem sikerült menteni. Lehet, hogy megtelt a tárhely.");
    return false;
  }
  naptarRajzolasa();
  programListaRajzolasa();
  return true;
}

// Egy nap programjai időpont szerint sorban
function napiProgramok(nap) {
  return programok()
    .filter((program) => program.nap === nap)
    .sort((a, b) => a.ido.localeCompare(b.ido));
}

// ---------- NAPTÁR ----------

function naptarLapozas(irany) {
  naptarHonap = honapEltolas(naptarHonap, irany);
  naptarRajzolasa();
  animacio(elem("naptar-racs"), irany > 0 ? "lap-elore" : "lap-hatra");
}

// A hónap nevére koppintva visszaugrik a mai naphoz.
function naptarMara() {
  naptarHonap = honapElseje(maiNap());
  naptarRajzolasa();
}

function naptarRajzolasa() {
  bubiElrejtese();
  elem("naptar-honap").textContent = szovegbolDatum(naptarHonap).toLocaleDateString("hu-HU", {
    year: "numeric",
    month: "long",
  });

  const cellak = honapNapjai(naptarHonap).map((nap) => {
    const szovegek = napiProgramok(nap).map(programSzoveg);
    const cella = document.createElement("button");
    cella.type = "button";
    cella.id = `naptar-${nap}`;
    cella.className = "naptar-nap";
    cella.classList.toggle("mai", nap === maiNap());
    cella.classList.toggle("elmult", nap < maiNap());
    cella.setAttribute("aria-label", [napFelirat(nap), ...szovegek].join(", "));
    cella.textContent = Number(nap.slice(8));
    if (szovegek.length > 0) {
      cella.insertAdjacentHTML("beforeend", '<svg class="ikon"><use href="#ikon-program"/></svg>');
      // Csak egérrel: érintésnél a koppintás úgyis megnyitja a napot.
      cella.addEventListener("pointerenter", (esemeny) => {
        if (esemeny.pointerType === "mouse") bubiMutatasa(cella, szovegek);
      });
      cella.addEventListener("pointerleave", bubiElrejtese);
    }
    cella.addEventListener("click", () => napMegnyitasa(nap));
    return cella;
  });
  const uresek = Array.from({ length: uresHelyek(naptarHonap) }, () => document.createElement("span"));
  elem("naptar-racs").replaceChildren(...uresek, ...cellak);

  // A mai programok a naptár alatt is olvashatók.
  const mai = napiProgramok(maiNap()).map(programSzoveg);
  elem("naptar-ma").hidden = mai.length === 0;
  elem("naptar-ma-szoveg").textContent = `Ma: ${mai.join(", ")}`;
}

// Például: "15:00 Fogorvos", vagy időpont nélkül csak "Fogorvos"
function programSzoveg(program) {
  return `${program.ido} ${program.nev}`.trim();
}

// Kis buborék a nap fölött a programokkal. Mindig a képernyőn belül marad.
function bubiMutatasa(cella, szovegek) {
  const bubi = elem("program-bubi");
  bubi.replaceChildren(
    ...szovegek.map((szoveg) => {
      const sor = document.createElement("p");
      sor.textContent = szoveg;
      return sor;
    })
  );
  bubi.hidden = false;

  const hely = cella.getBoundingClientRect();
  const kozep = hely.left + hely.width / 2 - bubi.offsetWidth / 2;
  const legszelso = document.documentElement.clientWidth - bubi.offsetWidth - 8;
  bubi.style.left = `${Math.max(8, Math.min(kozep, legszelso))}px`;
  bubi.style.top = `${hely.top - bubi.offsetHeight - 6}px`;
}

function bubiElrejtese() {
  elem("program-bubi").hidden = true;
}

// ---------- EGY NAP PROGRAMJAI ----------

function napFelirat(nap) {
  return szovegbolDatum(nap).toLocaleDateString("hu-HU", {
    month: "long",
    day: "numeric",
    weekday: "long",
  });
}

function napMegnyitasa(nap) {
  bubiElrejtese();
  programNap = nap;
  elem("program-urlap").reset();
  programListaRajzolasa();
  elem("program-ablak").showModal();
}

function programListaRajzolasa() {
  const lista = napiProgramok(programNap);
  const elmult = programNap < maiNap();

  elem("program-datum").textContent = napFelirat(programNap);
  elem("program-ures").hidden = lista.length > 0;
  elem("program-ures").textContent = elmult ? "Nem volt program." : "Erre a napra még nincs program.";
  elem("program-urlap").hidden = elmult; // elmúlt napra már nem lehet tervezni

  const sorok = lista.map((program) => {
    const sor = elem("program-minta").content.cloneNode(true);
    sor.querySelector(".program-ido").textContent = program.ido;
    sor.querySelector(".program-nev").textContent = program.nev;
    const torlo = sor.querySelector("button");
    torlo.setAttribute("aria-label", `${program.nev}: törlés`);
    torlo.addEventListener("click", () => programTorlese(program));
    return sor;
  });
  elem("program-lista").replaceChildren(...sorok);
}

function programMentese(esemeny) {
  esemeny.preventDefault();
  const nev = elem("program-mezo").value.trim();
  if (nev === "") {
    elem("program-mezo").value = "";
    elem("program-mezo").reportValidity();
    return;
  }
  const uj = { id: ujAzonosito(), nap: programNap, ido: elem("program-ido").value, nev };
  if (programokTarolasa([...programok(), uj])) elem("program-urlap").reset();
}

function programTorlese(program) {
  kerdes(`Biztosan törlöd ezt: „${program.nev}”?`, "Törlés", () => {
    programokTarolasa(programok().filter((masik) => masik.id !== program.id));
  });
}
