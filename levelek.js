// Levelek: a Gmailből mutatja a fontos és a gyanús leveleket.
// A böngésző közvetlenül a Google-lel beszél, a levelek nem kerülnek más szerverre és a tárhelyre sem.
// Csak a fejléceket kéri (feladó, tárgy, dátum). A levelek szövegét nem láthatja, módosítani sem tud.

const GMAIL_KULCS = "szokaskoveto-gmail"; // a saját Google-kliensazonosító (nem jelszó, nem titkos)
const GMAIL_ENGEDELY = "https://www.googleapis.com/auth/gmail.metadata";
const GMAIL_CIM = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
const LEVEL_SZAM = 6; // ennyi levél látszik egy csoportban

const BELEPES_KULCS = "szokaskoveto-belepes";

let belepes = mentettBelepes(); // { token, lejar }
let levelek = null; // { fontos: [], gyanus: [] }
let levelLap = "fontos";

// ---------- GYANÚS LEVELEK FELISMERÉSE ----------

// Akiknek a nevében gyakran küldenek csaló levelet, és a címek, ahonnan tényleg írnak
const ISMERT_KULDOK = [
  [/\botp\b/i, ["otpbank.hu", "otp.hu", "otpmobil.com", "otpmobil.hu"]],
  [/\bpaypal\b/i, ["paypal.com", "paypal.hu"]],
  [/\bgoogle\b/i, ["google.com", "youtube.com"]],
  [/\bapple\b|\bicloud\b/i, ["apple.com", "icloud.com"]],
  [/\bmicrosoft\b/i, ["microsoft.com", "office.com", "live.com"]],
  [/\bnetflix\b/i, ["netflix.com"]],
  [/\bfacebook\b|\binstagram\b/i, ["facebookmail.com", "facebook.com", "instagram.com", "meta.com"]],
  [/magyar posta/i, ["posta.hu"]],
  [/\bfoxpost\b/i, ["foxpost.hu"]],
  [/\bNAV\b|adóhivatal/, ["gov.hu"]],
];
const IJESZTO_SZAVAK =
  /felfüggeszt|zárol|letilt|azonnali|sürgős|lejár|nyeremény|nyertél|suspend|verify your|urgent|locked|winner/i;
const INGYENES_CIMEK = ["gmail.com", "freemail.hu", "citromail.hu", "outlook.com", "hotmail.com", "yahoo.com"];

// "OTP Bank <info@otpbank.hu>" → { nev: "OTP Bank", cim: "info@otpbank.hu", tartomany: "otpbank.hu" }
function kuldoReszei(kuldo) {
  const talalat = kuldo.match(/^(.*)<([^<>]*)>\s*$/);
  const cim = (talalat ? talalat[2] : kuldo).trim().toLowerCase();
  const nev = (talalat ? talalat[1] : "").trim().replace(/^"|"$/g, "");
  return { nev: nev || cim, cim, tartomany: cim.split("@").pop() };
}

function tartomanyaE(tartomany, tulajdonos) {
  return tartomany === tulajdonos || tartomany.endsWith(`.${tulajdonos}`);
}

// Miért gyanús a levél? Üres szöveg: nem találtunk rajta gyanúsat.
function gyanuOka(level) {
  const { nev, tartomany } = kuldoReszei(level.kuldo);
  if (level.cimkek.includes("SPAM")) return "A Gmail a levélszemét közé tette";
  if (/\bdmarc=fail\b/i.test(level.hitelesites)) return "Nem igazolható, hogy tényleg ő küldte";
  if (/(^|\.)xn--/.test(tartomany)) return "Megtévesztő betűk vannak a címében";

  const utanzott = ISMERT_KULDOK.find(([minta]) => minta.test(nev));
  if (utanzott && !utanzott[1].some((igazi) => tartomanyaE(tartomany, igazi))) {
    return `Ismert cég nevét írja, de a címe: ${tartomany}`;
  }
  if (IJESZTO_SZAVAK.test(level.targy)) {
    const valasz = level.valaszcim && kuldoReszei(level.valaszcim).tartomany;
    if (valasz && !tartomanyaE(valasz, tartomany) && !tartomanyaE(tartomany, valasz)) {
      return "Sürget, és a válasz más címre menne";
    }
    if (INGYENES_CIMEK.includes(tartomany)) return "Sürget, és ingyenes címről jött";
  }
  return "";
}

function levelekSzetvalogatasa(osszes) {
  const sorban = [...osszes].sort((a, b) => b.mikor - a.mikor);
  const ok = sorban.map((level) => ({ ...level, ok: gyanuOka(level) }));
  return {
    fontos: ok.filter((level) => !level.ok && level.cimkek.includes("IMPORTANT")).slice(0, LEVEL_SZAM),
    // A beérkezettek közt talált gyanús a veszélyesebb, ezért az kerül előre
    gyanus: ok
      .filter((level) => level.ok)
      .sort((a, b) => a.cimkek.includes("SPAM") - b.cimkek.includes("SPAM"))
      .slice(0, LEVEL_SZAM),
  };
}

// ---------- KAPCSOLAT A GOOGLE-LEL ----------

// A belépést a sessionStorage őrzi: az oldal újratöltését túléli, a lap bezárásakor viszont törlődik.
// A Google egy óra után mindenképp lejáratja. A levelek sehova nem mentődnek el.
function mentettBelepes() {
  try {
    const mentett = JSON.parse(sessionStorage.getItem(BELEPES_KULCS));
    return mentett?.token && mentett.lejar > Date.now() ? mentett : null;
  } catch {
    return null;
  }
}

function belepesTarolasa(uj) {
  belepes = uj;
  try {
    if (uj) sessionStorage.setItem(BELEPES_KULCS, JSON.stringify(uj));
    else sessionStorage.removeItem(BELEPES_KULCS);
  } catch {
    // Ha nem menthető, újratöltés után újra be kell lépni.
  }
}

function gmailAzonosito() {
  return localStorage.getItem(GMAIL_KULCS) ?? "";
}

function ervenyesAzonosito(szoveg) {
  return /^[\w-]+\.apps\.googleusercontent\.com$/.test(szoveg);
}

// A Google belépő kódja. Csak akkor töltődik be, ha már be van állítva az összekötés.
function googleBetoltese() {
  if (elem("google-kod")) return;
  const kod = document.createElement("script");
  kod.id = "google-kod";
  kod.src = "https://accounts.google.com/gsi/client";
  kod.addEventListener("error", () => {
    kod.remove(); // így a következő koppintás újra megpróbálja
    levelekMegjelenitese("A Google most nem érhető el. Van interneted?");
  });
  document.head.append(kod);
}

function gmailBelepes() {
  if (!gmailAzonosito()) {
    elem("gmail-hiba").textContent = "";
    elem("gmail-mezo").value = "";
    elem("gmail-ablak").showModal();
    return;
  }
  if (!window.google?.accounts?.oauth2) {
    googleBetoltese();
    levelekMegjelenitese("A Google belépő még töltődik. Koppints újra pár másodperc múlva.");
    return;
  }
  google.accounts.oauth2
    .initTokenClient({
      client_id: gmailAzonosito(),
      scope: GMAIL_ENGEDELY,
      callback: (valasz) => {
        if (!valasz.access_token) return levelekMegjelenitese("Nem kaptam engedélyt a Google-től.");
        belepesTarolasa({ token: valasz.access_token, lejar: Date.now() + (valasz.expires_in - 60) * 1000 });
        levelekFrissitese();
      },
      error_callback: () => levelekMegjelenitese("A belépés megszakadt. Próbáld újra."),
    })
    .requestAccessToken({ prompt: "" });
}

function gmailMentese(esemeny) {
  esemeny.preventDefault();
  const azonosito = elem("gmail-mezo").value.trim();
  if (!ervenyesAzonosito(azonosito)) {
    elem("gmail-hiba").textContent = "Ez nem jó azonosító. A végén ennek kell állnia: .apps.googleusercontent.com";
    return;
  }
  try {
    localStorage.setItem(GMAIL_KULCS, azonosito);
  } catch {
    elem("gmail-hiba").textContent = "Nem sikerült menteni. Lehet, hogy megtelt a tárhely.";
    return;
  }
  elem("gmail-ablak").close();
  googleBetoltese();
  levelekMegjelenitese();
}

function gmailLevalasztasa() {
  if (belepes) window.google?.accounts?.oauth2?.revoke(belepes.token);
  localStorage.removeItem(GMAIL_KULCS);
  belepesTarolasa(null);
  levelek = null;
  levelekMegjelenitese();
}

async function gmailKeres(cim) {
  const valasz = await fetch(GMAIL_CIM + cim, {
    headers: { Authorization: `Bearer ${belepes.token}` },
    signal: AbortSignal.timeout(20000),
  });
  if (!valasz.ok) throw new Error(String(valasz.status));
  return valasz.json();
}

async function levelLetoltese(id) {
  const mezok = ["From", "Subject", "Reply-To", "Authentication-Results"];
  const adat = await gmailKeres(`/${id}?format=metadata&${mezok.map((m) => `metadataHeaders=${m}`).join("&")}`);
  const fejlec = (nev) =>
    adat.payload?.headers?.find((f) => f.name.toLowerCase() === nev)?.value ?? "";
  return {
    id,
    cimkek: adat.labelIds ?? [],
    mikor: Number(adat.internalDate),
    kuldo: fejlec("from"),
    targy: fejlec("subject") || "(nincs tárgy)",
    valaszcim: fejlec("reply-to"),
    hitelesites: fejlec("authentication-results"),
  };
}

async function levelekFrissitese() {
  if (!belepes || Date.now() > belepes.lejar) {
    belepesTarolasa(null);
    return gmailBelepes();
  }
  const gomb = elem("levelek-gomb");
  if (gomb.disabled) return;
  gomb.disabled = true;
  elem("levelek-allapot").textContent = "Levelek olvasása…";

  let hiba = "";
  try {
    const listak = await Promise.all([
      gmailKeres("?labelIds=INBOX&labelIds=IMPORTANT&maxResults=12"),
      gmailKeres("?labelIds=INBOX&maxResults=20"),
      gmailKeres("?labelIds=SPAM&includeSpamTrash=true&maxResults=6"),
    ]);
    const idk = [...new Set(listak.flatMap((lista) => (lista.messages ?? []).map((level) => level.id)))];
    const osszes = [];
    // Tízesével kérjük, hogy a Google ne tiltson le a túl sok kérés miatt
    for (let i = 0; i < idk.length; i += 10) {
      osszes.push(...(await Promise.all(idk.slice(i, i + 10).map(levelLetoltese))));
    }
    levelek = levelekSzetvalogatasa(osszes);
  } catch (baj) {
    if (baj.message === "401") belepesTarolasa(null);
    hiba =
      baj.message === "401" ? "Lejárt a belépés. Lépj be újra."
      : baj.message === "403" ? "A Google elutasította. Be van kapcsolva a Gmail API?"
      : "Most nem sikerült elolvasni a leveleket.";
  }
  gomb.disabled = false;
  levelekMegjelenitese(hiba);
}

// ---------- MEGJELENÍTÉS ----------

function levelLapValasztas(lap) {
  levelLap = lap;
  levelekMegjelenitese();
}

function levelekMegjelenitese(szoveg = "") {
  const kotve = gmailAzonosito() !== "";
  elem("levelek-lapok").hidden = !levelek;
  elem("levelek-levalasztas").hidden = !kotve;
  elem("levelek-gomb").textContent = !kotve ? "Gmail összekötése" : belepes ? "Frissítés" : "Belépés";

  for (const lap of ["fontos", "gyanus"]) {
    elem(`levelek-${lap}`).setAttribute("aria-pressed", lap === levelLap);
    elem(`levelek-${lap}`).querySelector("span").textContent = levelek ? levelek[lap].length : "";
  }

  const sorok = (levelek?.[levelLap] ?? []).map((level) => {
    const sor = elem("level-minta").content.cloneNode(true);
    const hol = level.cimkek.includes("SPAM") ? "spam" : "all";
    sor.querySelector("a").href = `https://mail.google.com/mail/u/0/#${hol}/${encodeURIComponent(level.id)}`;
    sor.querySelector("a").classList.toggle("olvasatlan", level.cimkek.includes("UNREAD"));
    sor.querySelector(".level-kuldo").textContent = kuldoReszei(level.kuldo).nev;
    sor.querySelector(".level-mikor").textContent = mennyiIdeje(level.mikor, Date.now());
    sor.querySelector(".level-targy").textContent = level.targy;
    sor.querySelector(".level-ok").textContent = level.ok;
    return sor;
  });
  elem("levelek-lista").replaceChildren(...sorok);

  if (!szoveg && !kotve) szoveg = "Kösd össze a Gmailt, és itt látod a fontos és a gyanús leveleket.";
  else if (!szoveg && !levelek) szoveg = "Lépj be, hogy lásd a leveleidet.";
  else if (!szoveg && sorok.length === 0) szoveg = levelLap === "fontos" ? "Nincs fontos levél." : "Nem találtam gyanús levelet.";
  elem("levelek-allapot").textContent = szoveg;
}
