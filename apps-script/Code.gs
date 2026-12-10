/**
 * Písomky, verzia 1.0: skript tabuľky učiteľa (Google Apps Script).
 *
 * Aplikácia beží na GitHub Pages (APP_URL). Tento skript je len most k tabuľke učiteľa:
 * číta banku otázok a zoznam žiakov, ukladá testy, opravuje odpovede a zapisuje výsledky.
 * Správne odpovede neodchádzajú do prehliadača žiaka počas písania, opravuje sa tu.
 *
 * Nasadenie: Nasadiť > Nové nasadenie > Webová aplikácia, spustiť ako „Ja", prístup „Ktokoľvek".
 * Po úprave kódu: Nasadiť > Spravovať nasadenia > ceruzka > Verzia: Nová verzia > Nasadiť (adresa ostane rovnaká).
 *
 * Hárky: Otázky (banka testov, píše učiteľ), Žiaci (píše učiteľ), Testy a Res_… (výsledky, píše skript), _balíky (skrytý).
 * Písomka: jeden celkový čas, žiak sa medzi otázkami voľne presúva a odpovede mení až do odovzdania.
 * Skupiny: otázky so Skupinou A píše skupina A, so Skupinou B skupina B, otázky bez skupiny píšu obe.
 * Odchod z testu žiaka zamkne a zastaví mu čas; vráti ho učiteľ (bez trestu, so strhnutím LEAVE_PENALTY, alebo test ukončí).
 *
 * Od 1.3: id testu „trieda_MM-dd_HH:mm“ (napr. 9A_10-25_19:49), hárok výsledkov „Res_<id>“ hneď za hárkom Testy, najnovší vľavo.
 * Písomky žiakov sa dajú uložiť ako PDF na Disk (priečinok „Písomky – žiaci“ vedľa tabuľky).
 *
 * Od 1.5: otázky s dopisovaním (prázdne stĺpce A–F, v stĺpci Správna jedna alebo viac odpovedí oddelených bodkočiarkou).
 * Porovnáva sa bez ohľadu na veľké písmená, diakritiku a interpunkciu. Odpoveď s preklepom ide učiteľovi na kontrolu
 * (záložka Otázky v aplikácii učiteľa): uznaná sa pridá do stĺpca Správna a výsledky sa prepočítajú.
 *
 * Od 1.6: číselné otázky (prázdne A–F, v stĺpci Správna číslo, voliteľne s odchýlkou: 1989~5, 750000000~20%, 750000000~5%~20%).
 * Body za otázku sú 0 až 1 na stotiny, pri odchýlke klesajú lineárne. Body v hárku výsledkov sú napr. „7,3/10“.
 *
 * Od 1.7: hárok Žiaci môže byť zasadací poriadok skopírovaný z Excelu (Trieda | Rad | A | B | A | B …), skupina je v hlavičke stĺpca.
 * Test so šachovnicou (stĺpec „šachovnica“ v hárku Testy) má v každom druhom rade skupiny prehodené.
 *
 * Od 1.9: hárok „Čas“ (Meno | Čas) = žiaci, ktorí majú na test viac času (predvolene +50 %, v stĺpci Čas aj iné, napr. „25 %“ alebo „5 min“).
 *
 * Od 1.10: odchod z testu sa netrestá automaticky. Žiak, ktorý je mimo testu dlhšie ako pár sekúnd, sa zamkne a čas sa mu zastaví.
 * Učiteľ (alebo dozor) ho v prehľade vráti: bez trestu, so strhnutím LEAVE_PENALTY, alebo mu test ukončí a odovzdá.
 * Stĺpec „odchody“ v hárku výsledkov = počet odchodov, za ktoré učiteľ strhol body.
 *
 * Od 1.11: učiteľ (alebo dozor) môže v prehľade pridať žiakovi čas (ADD_MIN minút, aj opakovane), alebo naraz všetkým, ktorí práve píšu.
 * Žiakovi, ktorý už odovzdal, sa tým test znova otvorí (kým je test otvorený): pokračuje so svojimi odpoveďami, so zvyšným časom z chvíle
 * odovzdania + pridaným časom. Čas mu začne bežať, až keď sa vráti do testu. Po novom odovzdaní sa jeho predošlý riadok výsledkov nahradí.
 *
 * Od 1.12: id písomky = jej názov, ktorý napíše učiteľ (len A–Z, a–z, 0–9, - a _, najviac NAME_MAX znakov, unikátny bez ohľadu na veľké písmená).
 * Podľa neho sa volá hárok výsledkov „Res_<názov>“ aj priečinok s PDF. Staršie písomky si nechávajú svoje id. Nový stĺpec „spustený“ v hárku Testy.
 *
 * Od 1.13: žiaci z hárka Čas majú aj úpravu pre dyslexiu: väčšie písmo a riadkovanie a tlačidlo na prečítanie otázky (pupilLogin vráti dys: 1).
 * Meno „Učiteľ“ v hárku Čas zapne úpravu aj pre prihlásenie učiteľa (na vyskúšanie), čas sa učiteľovi nepridáva.
 *
 * Od 1.14: archív. Uzavretá (alebo nespustená) písomka sa dá archivovať: jej hárok „Res_…“ sa presunie do spoločného hárka „Archív“
 * (jeden riadok = jeden riadok výsledkov, celý riadok v stĺpci „riadok (dáta)“) a zmaže sa. V hárku Testy ostane so stavom „archivovaný“.
 * Obnoviť ju vráti späť (hárok výsledkov aj poznámky), Vymazať (len archivovanú) ju zmaže natrvalo: riadky v Archíve, v hárku Testy
 * aj v _balíky. PDF na Disku ostávajú. Písomku jedného žiaka (tExportPupil) uloží do PDF aj samostatne, rovnomenný súbor sa nahradí.
 *
 * Od 1.15: akcie v ponuke písomky. Premenovať (tRename: id = názov, hárok výsledkov, _balíky, Archív, prihlásenia, priečinok s PDF;
 * staré id ostane prezývkou, takže staré odkazy a QR kódy fungujú). Duplikovať / náhradný termín (tDuplicate: nová písomka z balíka
 * pôvodnej, voliteľne len pre žiakov, ktorí ju nepísali = stĺpec „žiaci“ v hárku Testy, voliteľne s prehodenými skupinami).
 * Prepočítať body (tRecalc: kľúč a znenie otázok sa znova načíta z hárka Otázky a prepočítajú sa všetci). Anulovať otázku
 * (tVoid: v balíku void = 'full' plný bod pre všetkých, 'skip' nezapočíta sa). Poznámka k písomke (tNote, stĺpec „poznámka“).
 * Stupnica známok (tGrades). Výsledky v hárku Res_… sú vždy v abecednom poradí (učiteľ na konci) a nový hárok výsledkov má filter.
 *
 * Od 1.16: otázka s dopisovaním môže mať aj možnosti A–F (v stĺpci Správna je slovo, nie písmeno). Žiaci z hárka Čas ju dostanú
 * s možnosťami (odpoveď = poradie možnosti v q.mc, správna q.mok), ostatní dopisujú. Či má žiak možnosti, sa zafixuje pri štarte (st.mc).
 *
 * Od 1.17: úľava. Otázka označená v hárku Otázky stĺpcom „Ú“ (v balíku q.rel) sa žiakovi z hárka Čas (podľa stĺpca „Anul.“: celý prázdny = všetkým,
 * inak len označeným 1 / áno / x) nezapočíta, ak mu to pomôže (relDrop: vynechajú sa označené otázky s bodmi pod jeho priemerom). Píše ich ako ostatní.
 * Počíta sa vždy znova z dát (odovzdanie, uzavretie písomky, prepočítanie), zmena hárka Čas sa prejaví po uzavretí alebo Prepočítať body.
 *
 * Od 1.18: stĺpec „Extra“ v hárku Otázky (predtým „Ú“, premenuje sa sám, zaškrtnuté políčka sa zmenia na U): U = úľava, P = posledná otázka
 * (v balíku q.last; pri náhodnom poradí ide na koniec, viac takých za sebou v poradí z hárka), číslo = najmenší počet písmen a číslic
 * v odpovedi (q.min, len pri dopisovaní s prázdnym stĺpcom Správna). Dá sa kombinovať: „UP20“. Prázdny stĺpec Správna = správna je
 * každá odpoveď (q.any): pri možnostiach každá vybraná, pri dopisovaní každá napísaná (s q.min aspoň taká dlhá). Bez odpovede 0 bodov.
 *
 * Od 1.19: poradie v zozname písomiek (tMove): šípky ▲▼ presunú riadok písomky v hárku Testy o jednu písomku (zoznam je hárok odspodu,
 * najnovšia hore). Ak majú obe písomky hárok výsledkov, prehodí sa aj poradie hárkov (vľavo je tá, ktorá je v zozname vyššie).
 *
 * Od 1.20: rýchlosť. Menej volaní tabuľky v jednom spustení (tabuľka, časové pásmo a vlastnosti sa pamätajú, hárky sa hľadajú
 * jedným getSheets(), pri pridaní výsledku sa číta len hlavička). Časté požiadavky (žiaci, prehľad písomky, HOT_ROUTES) berú hárky
 * Žiaci a Čas z vyrovnávacej pamäte najviac HOT_SEC sekúnd starej; ostatné akcie ich čítajú vždy z tabuľky. Kontrola základných
 * hárkov (ensureBaseSheets_) beží raz po nasadení novej verzie, potom len keď niektorý hárok chýba.
 */
const VERSION = '1.20';
const APP_URL = 'https://samocief.github.io/test/';
const APP_NAME = 'Písomky';

const SH = { questions: ['Otázky', 'Otazky', 'Questions'], pupils: ['Žiaci', 'Ziaci', 'Pupils', 'Students'], extra: ['Čas', 'Cas', 'Time'], tests: 'Testy', packs: '_balíky', archive: 'Archív' };
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const Q_HEAD = ['Test', 'Skupina', 'Otázka', 'A', 'B', 'C', 'D', 'E', 'F', 'Správna', 'Obrázok', 'Aktívna', 'Extra'];
const EXTRA_HEAD = ['Meno', 'Čas', 'Anul.'];   // hárok má nenápadný názov, aby žiaci pri pohľade na tabuľku nič nepostrehli
// poznámka v hlavičke stĺpca Extra v hárku Otázky (od 1.18)
const EXTRA_NOTE = 'Extra: jedno alebo viac z týchto (veľké aj malé písmená, aj s dĺžňom, poradie nevadí, napr. UP20):\n' +
  'U = úľava: žiakom z hárka Čas sa otázka nezapočíta, ak ju nemajú správne (a ak im to pomôže).\n' +
  'P = posledná otázka: aj pri náhodnom poradí bude v teste posledná. Ak ich je viac, idú na koniec v poradí ako v hárku.\n' +
  'Číslo (napr. 20) = pri otázke na dopísanie s prázdnym stĺpcom Správna sa uzná len odpoveď, ktorá má aspoň toľko písmen a číslic (medzery a interpunkcia sa nerátajú).\n' +
  'Prázdny stĺpec Správna = správna je každá odpoveď (každá možnosť alebo čokoľvek napísané); bez odpovede 0 bodov.';
const REL_NOTE_X = 'Úľava: anulovať otázky označené v hárku Otázky v stĺpci Extra písmenom U. Ak je stĺpec celý prázdny, platí pre všetkých z hárka Čas. Ak má niekto 1 (alebo áno, x), len pre označených. 0 alebo nie = nie.';
const REL_MARK = ' ⊘';                                   // v bunke výsledkov: otázka sa žiakovi nezapočítala (úľava)
const REL_NOTE = '\nNezapočítava sa (úľava U, hárok Čas)';
const EXTRA_PCT = 0.5;               // žiak z hárka Čas bez vlastnej hodnoty: +50 % celkového času testu
const PUPIL_HEAD = ['Trieda', 'Rad', 'A', 'B', 'A', 'B', 'A', 'B', 'A', 'B'];   // nový hárok Žiaci: zasadací poriadok
const TEST_HEAD = ['id testu', 'vytvorený', 'trieda', 'test z banky', 'názov', 'stav', 'celkový čas (min)', 'počet otázok', 'skupiny',
  'miešať možnosti', 'žiak po uzavretí uvidí', 'otázky A', 'otázky B', 'uzavretý o', 'šachovnica', 'spustený', 'archivovaný', 'poznámka', 'žiaci', 'zdroj'];
const NOTE_MAX = 500;                             // najdlhšia poznámka k písomke
const GRADES_DEF = [90, 75, 50, 25];              // stupnica: od koľkých % je známka 1, 2, 3, 4 (menej = 5)
// Hárok Archív: písomka | č. (0 = hlavička hárka výsledkov) | čitateľné stĺpce | celý riadok ako JSON (na obnovenie)
const ARCH_HEAD = ['písomka', 'č.', 'odoslané', 'žiak', 'skupina', 'výsledok (%)', 'body', 'riadok (dáta)'];
const NAME_MAX = 40;                              // najdlhší názov písomky (= id testu)
const NAME_RE = /^[A-Za-z0-9_-]+$/;              // povolené znaky názvu: bez diakritiky, medzier a bodiek (kvôli URL, hárkom a priečinkom)
const RES_FIXED = ['odoslané', 'žiak', 'skupina', 'výsledok (%)', 'body'];
const RES_TAIL = ['odchody', 'odpovede', 'príznak'];
const LEAVE_PENALTY = 0.10;    // strhnutie z celkového výsledku, keď učiteľ vráti žiaka so strhnutím (10 percentuálnych bodov, najviac raz)
const REVIEW_MIN = 15;         // koľko minút po uzavretí testu žiak vidí svoje výsledky; potom sa už nezobrazia (ani po znovuotvorení odkazu)
const ADD_MIN = 2;              // koľko minút pridá jedno ťuknutie na „+2 min“ v prehľade učiteľa
const GRACE_MS = 120000;       // po uplynutí času sa odovzdanie ešte prijme bez príznaku (pomalá sieť)
const STATE = { ready: 'pripravený', open: 'otvorený', closed: 'uzavretý', archived: 'archivovaný' };
const REVEAL = { all: 'odpovede', pct: 'len výsledok' };
const TEACHER = 'Učiteľ';                        // jedno meno navyše v každej triede, nepočíta sa do priemeru
const ABSENT = 'neprítomný';
const TEXT_MAX = 100;                            // najdlhšia odpoveď na dopísanie (znaky)
const TEXT_LONG = 500;                           // najdlhšia odpoveď pri otázke s najmenšou dĺžkou (číslo v stĺpci Extra)
const DOZOR_OK = { tTest: 1, tSetTest: 1, tUnlock: 1, tAbsent: 1, tReturn: 1, tAddTime: 1 };   // čo smie odkaz pre dozor (len jeden test)
// archivovaná písomka nemá hárok výsledkov: tieto požiadavky sa odmietnu, kým ju učiteľ neobnoví
const ARCH_BLOCK = { tTest: 1, tSetTest: 1, tUnlock: 1, tAbsent: 1, tReturn: 1, tAddTime: 1, tFixKey: 1, tTextAns: 1, tExportPupil: 1, tRecalc: 1, tVoid: 1 };
const WHY = { none: 'bez odpovede', ended: 'ukončené' };
const CHUNK = 40000;

/* ---------- pomocné ---------- */
// Každé volanie služby Google (tabuľka, vlastnosti, pamäť) trvá desiatky ms, preto sa v rámci jedného spustenia
// pamätá, čo sa už raz načítalo (globálne premenné sa pri každom spustení skriptu vytvárajú znova).
let SS_ = null, TZ_ = '', SSID_ = '', HOT = false;
const MEMO_ = {}, OWN_ = {};
function ss_() { return SS_ || (SS_ = SpreadsheetApp.getActiveSpreadsheet()); }
// Časové pásmo a id tabuľky sa nemenia: ukladajú sa aj do vyrovnávacej pamäte skriptu (6 h), takže časté požiadavky žiakov
// tabuľku vôbec neotvárajú. Kópia tabuľky má vlastný skript, a teda aj vlastnú pamäť.
function sticky_(key, fn) {
  try { const c = cache_().get('X1_' + key); if (c) return c; } catch (e) { /* prečítame */ }
  const v = String(fn() || '');
  try { if (v) cache_().put('X1_' + key, v, 21600); } catch (e) { /* nevadí */ }
  return v;
}
function tz_() { return TZ_ || (TZ_ = sticky_('TZ', function () { return ss_().getSpreadsheetTimeZone(); }) || 'Europe/Bratislava'); }
function ssId_() { return SSID_ || (SSID_ = sticky_('SSID', function () { return ss_().getId(); })); }
function now_(fmt) { return Utilities.formatDate(new Date(), tz_(), fmt || 'yyyy-MM-dd HH:mm:ss'); }
function s_(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd HH:mm');
  return String(v).trim();
}
function num_(v) { const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; }
function normName(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[’'`´.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
/* ---------- otázky s dopisovaním: porovnanie odpovedí (rovnaký kód je v Code.gs aj v js/core.js) ---------- */
// Odpoveď aj správne odpovede sa porovnávajú upravené: malé písmená, bez diakritiky a interpunkcie, pomlčka a lomka ako medzera,
// desatinná čiarka ako bodka. Medzery sa pri porovnaní vynechajú („Česko-Slovensko“ = „ceskoslovensko“).
var ANS_MAP = { 'ł': 'l', 'ø': 'o', 'đ': 'd', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ı': 'i' };
function ansNorm(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[łøđßæœı]/g, function (c) { return ANS_MAP[c]; })
    .replace(/(\d)[,.](?=\d)/g, '$1\u0001')
    .replace(/[-‐-―−_\/\\]/g, ' ')
    .replace(/[^\p{L}\p{N}\s\u0001]/gu, '')
    .replace(/\u0001/g, '.').replace(/\s+/g, ' ').trim();
}
function ansKey(s) { return ansNorm(s).replace(/ /g, ''); }
// Počet preklepov medzi dvoma textami (vynechané, pridané, iné alebo prehodené susedné písmeno).
function ansDist(a, b) {
  var n = a.length, m = b.length, d = [], i, j;
  if (!n || !m) return n + m;
  for (i = 0; i <= n; i++) d[i] = [i];
  for (j = 0; j <= m; j++) d[0][j] = j;
  for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[n][m];
}
// Koľko preklepov ešte pošle odpoveď na kontrolu učiteľovi: krátke slová a čísla žiadny, do 6 písmen jeden, dlhšie dva.
function ansTol(key) { return key.length < 3 || /^[\d.]+$/.test(key) ? 0 : key.length <= 6 ? 1 : 2; }
// Správne odpovede: zo stĺpca Správna (acc) a uznané učiteľom (add). Zamietnuté učiteľom (rej) už na kontrolu nejdú.
function ansAccepted(q) { return (q.acc || []).concat(q.add || []); }
// Počet písmen a číslic v odpovedi (pri najmenšej dĺžke odpovede sa medzery a interpunkcia nerátajú).
function ansLen(s) { return String(s == null ? '' : s).replace(/[^\p{L}\p{N}]/gu, '').length; }
// Hodnotenie odpovede: 'none' bez odpovede, 'ok' správne, 'review' na kontrolu (líši sa o preklep), 'bad' nesprávne.
// Prázdny stĺpec Správna (q.any, od 1.18): správna je každá napísaná odpoveď, pri q.min len s aspoň toľkými písmenami a číslicami.
function gradeText(q, a) {
  var k = ansKey(a), acc = ansAccepted(q), near = false;
  if (!k) return 'none';
  if (q.any) return !q.min || ansLen(a) >= q.min ? 'ok' : 'bad';
  for (var i = 0; i < acc.length; i++) {
    var c = ansKey(acc[i]);
    if (!c) continue;
    if (c === k) return 'ok';
    if (ansDist(k, c) <= ansTol(c)) near = true;
  }
  return near && (q.rej || []).indexOf(k) < 0 ? 'review' : 'bad';
}
/* ---------- číselné otázky (rovnaký kód je v Code.gs aj v js/core.js) ---------- */
// Číslo napísané žiakom alebo v stĺpci Správna. Medzery sa vynechajú, desatinná čiarka aj bodka, viac rovnakých znakov
// (750.000.000, 750,000,000) alebo oba druhy naraz (1.234,5) = oddeľovače tisícov. Na konci smie byť tis., mil., mld.
// Vráti číslo alebo null.
var NUM_MUL = { tis: 1e3, tisic: 1e3, tisice: 1e3, tisicov: 1e3, mil: 1e6, milion: 1e6, miliony: 1e6, milionov: 1e6,
  mld: 1e9, miliarda: 1e9, miliardy: 1e9, miliard: 1e9 };
function numParse(s) {
  if (typeof s === 'number') return isFinite(s) ? s : null;
  var x = String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[    ']/g, ' ').replace(/[−–—]/g, '-').trim();
  var mul = 1, m = /^(.*?\d)\s*([a-z]+)\.?$/.exec(x);
  if (m) { if (!NUM_MUL[m[2]]) return null; mul = NUM_MUL[m[2]]; x = m[1]; }
  x = x.replace(/\s+/g, '').replace(/\.$/, '');
  if (!/^[-+]?(\d[\d.,]*|[.,]\d+)$/.test(x)) return null;
  var sign = x.charAt(0) === '-' ? -1 : 1;
  x = x.replace(/^[-+]/, '');
  var c = x.indexOf(',') >= 0, d = x.indexOf('.') >= 0;
  if (c && d) {
    var dec = x.lastIndexOf(',') > x.lastIndexOf('.') ? ',' : '.';
    x = x.split(dec === ',' ? '.' : ',').join('');
    if (x.split(dec).length > 2) return null;
    x = x.replace(dec, '.');
  } else if (c || d) {
    var parts = x.split(c ? ',' : '.');
    if (parts.length > 2) {
      for (var i = 1; i < parts.length; i++) if (parts[i].length !== 3) return null;
      x = parts.join('');
    } else x = parts.join('.');
  }
  var n = parseFloat(x);
  return isNaN(n) ? null : sign * n * mul;
}
// Stĺpec Správna pri číselnej otázke: „1989“ presne, „1989~5“ ±5, „750000000~20%“ ±20 %, „750000000~5%~20%“ do ±5 % plné body,
// potom lineárne menej až po 0 pri ±20 %. Namiesto ~ sa dá napísať aj ±. Text, ktorý nie je číslo, vráti null (otázka na dopísanie);
// chyba v zápise vráti {err}. Odchýlky sú v spec.full a spec.tol ako čísla, percentá aj v fullP a tolP.
function numSpec(v) {
  if (typeof v === 'number') return isFinite(v) ? { val: v, full: 0, tol: 0, fullP: null, tolP: null } : null;
  var s = String(v == null ? '' : v).trim();
  if (!s || s.indexOf(';') >= 0) return null;
  var parts = s.split(/[~±]/), val = numParse(parts[0]);
  if (parts.length === 1) return val === null ? null : { val: val, full: 0, tol: 0, fullP: null, tolP: null };
  if (val === null) return { err: 'pred ~ má byť číslo (' + parts[0].trim() + ')' };
  if (parts.length > 3) return { err: 'najviac dve odchýlky: plné body ~ nula bodov' };
  var dev = [], pct = [];
  for (var i = 1; i < parts.length; i++) {
    var p = parts[i].trim(), isP = /%$/.test(p), n = numParse(p.replace(/%$/, ''));
    if (n === null || n < 0) return { err: 'odchýlka „' + p + '“ nie je číslo' };
    if (isP && val === 0) return { err: 'percentá z nuly sa nedajú, napíš odchýlku číslom' };
    dev.push(isP ? Math.abs(val) * n / 100 : n); pct.push(isP ? n : null);
  }
  var two = dev.length === 2;
  if (two && dev[0] >= dev[1]) return { err: 'plné body (prvá odchýlka) musia byť menej ako odchýlka pre nula bodov' };
  return { val: val, full: two ? dev[0] : 0, tol: dev[dev.length - 1], fullP: two ? pct[0] : null, tolP: pct[pct.length - 1] };
}
// Body za číselnú odpoveď (0 až 1, na stotiny): v pásme plných bodov 1, potom lineárne menej, od odchýlky tol 0.
function numPts(q, a) {
  var x = numParse(a);
  if (x === null) return 0;
  var d = Math.abs(x - q.val), eps = 1e-9 * Math.max(1, Math.abs(q.val));
  if (d <= q.full + eps) return 1;
  if (d >= q.tol - eps) return 0;
  return Math.round((1 - (d - q.full) / (q.tol - q.full)) * 100) / 100;
}
// Číslo na zobrazenie: desatinná čiarka, tisíce oddelené medzerou (štvormiestne čísla ako roky bez medzery).
function numFmt(x) {
  if (x === null || x === undefined || !isFinite(x)) return '';
  var s = String(Math.round(x * 1e6) / 1e6), neg = s.charAt(0) === '-';
  if (neg) s = s.slice(1);
  if (/e/.test(s)) return (neg ? '-' : '') + s;
  var p = s.split('.'), i = p[0].length > 4 ? p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : p[0];
  return (neg ? '-' : '') + i + (p[1] ? ',' + p[1] : '');
}
// Body na zobrazenie: 7,35 alebo 8.
function ptsFmt(p) { return String(Math.round((p || 0) * 100) / 100).replace('.', ','); }
// Body za jednu odpoveď: správna 1, nesprávna, na kontrolu alebo bez odpovede 0, číselná podľa odchýlky.
// Anulovaná otázka s plným bodom (void = 'full') dá 1 každému; anulovaná bez započítania (void = 'skip') sa do bodov nepočíta (voidSkip).
function ansPts(q, a) {
  if (!q) return 0;
  if (q.void === 'full') return 1;
  if (q.num) return typeof a === 'string' ? numPts(q, a) : 0;
  return gradeAns(q, a) === 'ok' ? 1 : 0;
}
// Hodnotenie odpovede: 'none' bez odpovede, 'ok' správne, 'part' číselná s časťou bodu, 'review' na kontrolu (líši sa o preklep), 'bad' nesprávne.
function gradeAns(q, a) {
  if (!q) return 'none';
  if (q.num) {
    if (typeof a !== 'string' || !a.trim()) return 'none';
    var p = numPts(q, a);
    return p >= 1 ? 'ok' : p > 0 ? 'part' : 'bad';
  }
  if (q.text) {
    // žiak z hárka Čas vybral možnosť (od 1.16): číslo = poradie možnosti v q.mc
    if (typeof a === 'number') return q.mc && a >= 0 && a < q.mc.length ? (a === q.mok ? 'ok' : 'bad') : 'none';
    return typeof a === 'string' ? gradeText(q, a) : 'none';
  }
  if (typeof a !== 'number') return 'none';
  // prázdny stĺpec Správna (od 1.18): správna je každá možnosť
  return q.any || a === q.ok ? 'ok' : 'bad';
}
function voidSkip(q) { return !!(q && q.void === 'skip'); }
// Úľava (U, od 1.17; rovnaký kód je v js/core.js): žiakovi z hárka Čas sa otázky označené v stĺpci Extra písmenom U nezapočítajú, ak mu to pomôže.
// Vynechajú sa (od najhoršej) tie, ktorých body sú pod jeho priemerom, takže percentá sú čo najvyššie; správna sa nikdy nevynechá
// a aspoň jedna otázka sa počíta vždy. keys: započítavané otázky (bez anulovaných), pts: {kľúč: body}. Vráti vynechané kľúče.
function relDrop(pack, keys, pts) {
  var sum = 0, n = keys.length, out = [];
  keys.forEach(function (k) { sum += pts[k]; });
  keys.filter(function (k) { var q = pack.q[k]; return q && q.rel && !q.void && pts[k] < 1; })
    .sort(function (a, b) { return pts[a] - pts[b]; })
    .forEach(function (k) { if (n > 1 && pts[k] < sum / n - 1e-9) { sum -= pts[k]; n--; out.push(k); } });
  return out;
}
function yes_(v) { const n = normName(v); return !(n === 'nie' || n === 'no' || n === 'false' || n === '0' || n === 'n'); }
function fail_(code, msg) { throw new Error('E:' + code + (msg ? '|' + msg : '')); }
function props_() { return PropertiesService.getScriptProperties(); }
function cache_() { return CacheService.getScriptCache(); }
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) fail_('busy');
  try { return fn(); } finally { lock.releaseLock(); }
}
// map = {názov: hárok} zo sheetMap_ (bez ďalších volaní tabuľky)
function sheetByNames_(names, map) {
  for (let i = 0; i < names.length; i++) { const sh = map ? map[names[i]] : ss_().getSheetByName(names[i]); if (sh) return sh; }
  return null;
}
// Všetky hárky naraz: {názov: hárok}. Jedno getSheets() namiesto hľadania každého hárka zvlášť.
function sheetMap_() { const m = {}; ss_().getSheets().forEach(function (sh) { m[sh.getName()] = sh; }); return m; }
// Požiadavky, ktoré prichádzajú často (žiaci počas písania, prehľad učiteľa každých pár sekúnd): hárky Žiaci a Čas
// sa berú z vyrovnávacej pamäte, najviac HOT_SEC sekúnd starej. Ostatné akcie (zoznam písomiek, vytvorenie, uzavretie,
// prepočítanie…) ich čítajú vždy z tabuľky a pamäť tým obnovia. Zmena hárka Žiaci alebo Čas počas písomky sa tak prejaví do pol minúty.
const HOT_ROUTES = { pupilInit: 1, pupilLogin: 1, pupilBegin: 1, pupilSave: 1, pupilEvent: 1, pupilAway: 1, pupilSubmit: 1, pupilState: 1, pupilResult: 1,
  tTest: 1, tReturn: 1, tAddTime: 1, tUnlock: 1 };
const HOT_SEC = 30;
function hotRead_(key, fn) {
  if (Object.prototype.hasOwnProperty.call(MEMO_, key)) return MEMO_[key];
  let v;
  if (HOT) { try { const c = cache_().get('H1_' + key); if (c) v = JSON.parse(c); } catch (e) { v = undefined; } }
  if (v === undefined) { v = fn(); try { cache_().put('H1_' + key, JSON.stringify(v), HOT_SEC); } catch (e) { /* príliš veľké, nevadí */ } }
  return (MEMO_[key] = v);
}

// Hárok ako tabuľka: hlavička v prvom riadku, stĺpce sa hľadajú podľa začiatku názvu (bez diakritiky, aj viac možných názvov).
// headOnly: len hlavička (rows = []), napr. pred pridaním riadka do veľkého hárka výsledkov.
function tableOf_(sheet, label, headOnly) {
  const vals = headOnly ? sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues() : sheet.getDataRange().getValues();
  const head = (vals[0] || []).map(function (h) { return normName(h); });
  return {
    sheet: sheet, head: head, rows: vals.slice(1),
    get label() { return label || sheet.getName(); },
    col: function (prefixes) {
      prefixes = [].concat(prefixes);
      for (let p = 0; p < prefixes.length; p++) { const n = normName(prefixes[p]); for (let i = 0; i < head.length; i++) if (head[i] && head[i].indexOf(n) === 0) return i; }
      return -1;
    },
    // presná zhoda názvu stĺpca (stĺpce A–F by sa inak zhodovali so začiatkom iných názvov)
    exact: function (name) { return head.indexOf(normName(name)); },
    need: function (prefixes) { const i = this.col(prefixes); if (i < 0) fail_('no_col', this.label + ': ' + [].concat(prefixes)[0]); return i; }
  };
}
function ensureSheet_(name, head, hidden) {
  let sh = ss_().getSheetByName(name);
  if (!sh) {
    sh = ss_().insertSheet(name, ss_().getSheets().length);
    if (sh.getMaxColumns() < head.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#d9d9d9');
    sh.setFrozenRows(1);
    if (hidden) sh.hideSheet();
  }
  return sh;
}
// Doplní stĺpce, ktoré pribudli v novšej verzii, na koniec hlavičky existujúceho hárka.
function ensureCols_(sh, head) {
  const last = Math.max(1, sh.getLastColumn());
  const have = sh.getRange(1, 1, 1, last).getValues()[0].map(function (h) { return normName(h); });
  const miss = head.filter(function (h) { return have.indexOf(normName(h)) < 0; });
  if (!miss.length) return;
  const at = sh.getLastColumn() + 1;
  if (sh.getMaxColumns() < at + miss.length - 1) sh.insertColumnsAfter(sh.getMaxColumns(), at + miss.length - 1 - sh.getMaxColumns());
  sh.getRange(1, at, 1, miss.length).setValues([miss]).setFontWeight('bold').setBackground('#d9d9d9');
}
function ensureBaseSheets_() {
  if (!sheetByNames_(SH.questions)) { const q = ensureSheet_(SH.questions[0], Q_HEAD); q.getRange(1, Q_HEAD.length).setNote(EXTRA_NOTE); }
  else { try { extraCol_(); } catch (e) { /* nevadí, stĺpec Ú sa číta aj pod starým názvom */ } }
  if (!sheetByNames_(SH.pupils)) ensureSheet_(SH.pupils[0], PUPIL_HEAD);
  if (!sheetByNames_(SH.extra)) {
    const sh = ensureSheet_(SH.extra[0], EXTRA_HEAD);
    sh.getRange(1, 1).setNote('Mená ako v hárku Žiaci (poradie mena a priezviska nevadí).');
    sh.getRange(1, 2).setNote('Prázdne = +' + Math.round(EXTRA_PCT * 100) + ' %. Inak napr. „25 %“ alebo „5 min“.');
    sh.getRange(1, 3).setNote(REL_NOTE_X);
  } else {
    // od 1.17: stĺpec Anul. v hárku Čas s hlavičkou Meno | Čas
    try {
      const sh = sheetByNames_(SH.extra);
      if (sh.getMaxColumns() < 3) sh.insertColumnsAfter(sh.getMaxColumns(), 3 - sh.getMaxColumns());
      const h = sh.getRange(1, 1, 1, 3).getValues()[0];
      if (normName(h[0]) === 'meno' && s_(h[2]) === '') sh.getRange(1, 3).setValue(EXTRA_HEAD[2]).setFontWeight('bold').setBackground('#d9d9d9').setNote(REL_NOTE_X);
    } catch (e) { /* nevadí */ }
  }
}
// Od 1.18: stĺpec „Ú“ (úľava, zaškrtávacie políčka) v hárku Otázky sa premenuje na „Extra“ s vysvetlivkami v poznámke,
// zaškrtnuté políčko sa zmení na U, nezaškrtnuté na prázdnu bunku. Bez takého stĺpca sa „Extra“ pridá na koniec hlavičky.
function extraCol_() {
  const sh = sheetByNames_(SH.questions), w = Math.max(1, sh.getLastColumn());
  const head = sh.getRange(1, 1, 1, w).getValues()[0].map(function (h) { return normName(h); });
  if (head.indexOf('extra') >= 0) return;
  let c = head.indexOf('u');
  if (c < 0) head.forEach(function (h, i) { if (c < 0 && h.indexOf('ulava') === 0) c = i; });
  if (c < 0) {
    c = w;
    if (sh.getMaxColumns() < c + 1) sh.insertColumnsAfter(sh.getMaxColumns(), c + 1 - sh.getMaxColumns());
  } else if (sh.getLastRow() > 1) {
    const rng = sh.getRange(2, c + 1, sh.getLastRow() - 1, 1);
    const vals = rng.getValues().map(function (r) { const v = r[0]; return [v === true || (v !== false && s_(v) !== '' && yes_(v)) ? 'U' : '']; });
    rng.clearDataValidations().setNumberFormat('@').setValues(vals).setHorizontalAlignment('center');
  }
  sh.getRange(1, c + 1).setValue('Extra').setFontWeight('bold').setBackground('#d9d9d9').setNote(EXTRA_NOTE);
}
// Stĺpec Extra (od 1.18): U = úľava, P = posledná otázka, číslo = najmenší počet písmen a číslic v odpovedi (len pri dopisovaní
// s prázdnym stĺpcom Správna). Písmená a číslo v ľubovoľnom poradí, veľké aj malé, s dĺžňom aj bez („UP20“, „p 20“, „Ú“).
// Zaškrtnuté políčko a starší zápis „x“ / „áno“ = U. Vráti {rel, last, min} a pri neznámom zápise err (známe časti platia).
function extraSpec_(v) {
  const out = {};
  if (v === true) { out.rel = 1; return out; }
  if (v === false || v === null || v === undefined) return out;
  if (typeof v === 'number') { if (v >= 1 && v <= TEXT_LONG) out.min = Math.round(v); else if (v) out.err = 'číslo ' + v + ' v stĺpci Extra je mimo 1 až ' + TEXT_LONG; return out; }
  const s = normName(v).replace(/ /g, ''), bad = [];
  if (!s) return out;
  if (s === 'x' || s === 'ano') { out.rel = 1; return out; }
  (s.match(/\d+|[a-z]/g) || []).forEach(function (x) {
    if (x === 'u') out.rel = 1;
    else if (x === 'p') out.last = 1;
    else if (/^\d+$/.test(x) && !out.min && +x >= 1 && +x <= TEXT_LONG) out.min = +x;
    else if (!/^0+$/.test(x)) bad.push(x.toUpperCase());
  });
  if (bad.length) out.err = 'v stĺpci Extra nepoznám „' + bad.join(', ') + '“ (U = úľava, P = posledná, číslo 1 až ' + TEXT_LONG + ' = najmenšia dĺžka odpovede)';
  return out;
}
// Hárok Čas: v prvom stĺpci mená (ako v hárku Žiaci, poradie slov nevadí), v druhom voliteľne koľko navyše („25 %“, „5 min“, prázdne = EXTRA_PCT).
// Tretí stĺpec (Anul.): komu sa otázky s úľavou (Ú) nezapočítavajú. Celý prázdny = všetkým z hárka Čas; ak má niekto „1“ / áno / x,
// len označeným; „nie“ / 0 = nie. Hlavička nie je povinná.
// Výsledok: {kľúč mena: {pct} alebo {min}, rel: true/false}.
function extraKey_(label) { return normName(label).split(' ').filter(String).sort().join(' '); }
function readExtra_() { return hotRead_('extra', readExtraSheet_); }
function readExtraSheet_() {
  const sh = sheetByNames_(SH.extra), out = {};
  let anyRel = false;
  if (!sh || sh.getLastRow() < 1) return out;
  sh.getRange(1, 1, sh.getLastRow(), Math.min(3, Math.max(1, sh.getLastColumn()))).getValues().forEach(function (r) {
    const k = extraKey_(r[0]);
    if (!k || k === 'meno' || k === 'name' || k === 'ziak') return;
    // úľava: „nie“ / 0 = nie, „1“ / áno / x = áno, prázdne = áno, ak nikto v hárku nemá áno (inak len označení)
    const rv = r.length < 3 ? '' : r[2], blank = rv !== false && rv !== true && s_(rv) === '';
    const rel = blank ? null : rv === true || (rv !== false && yes_(rv));
    if (rel === true) anyRel = true;
    const v = s_(r[1]), n = num_(v.replace(/[^\d,.]/g, ''));
    if (n === null || n <= 0) out[k] = { pct: EXTRA_PCT };
    else if (/%/.test(v)) out[k] = { pct: n / 100 };
    else if (typeof r[1] === 'number' && n < 1) out[k] = { pct: n };   // bunka vo formáte percent (0,25)
    else out[k] = { min: n };
    out[k].rel = rel;
  });
  Object.keys(out).forEach(function (k) { if (out[k].rel === null) out[k].rel = !anyRel; });
  return out;
}
// Celkový čas žiaka v minútach: čas testu, žiakom z hárka Čas viac (zaokrúhlené nahor na celé minúty). Učiteľ nikdy.
function pupilTotal_(test, label) {
  const x = label && label !== TEACHER ? readExtra_()[extraKey_(label)] : null;
  return !x ? test.total : test.total + Math.ceil(x.pct ? test.total * x.pct : x.min);
}
// Úprava pre dyslexiu (väčšie písmo, predčítanie): každý z hárka Čas, aj „Učiteľ“ (aby si to učiteľ mohol vyskúšať).
function pupilDys_(label) { return !!(label && readExtra_()[extraKey_(label)]); }
// Úľava (Ú): žiak z hárka Čas podľa stĺpca Anul. (aj „Učiteľ“, na vyskúšanie). ex = už načítaný hárok Čas.
function relOf_(label, ex) { const x = label ? (ex || readExtra_())[extraKey_(label)] : null; return !!(x && x.rel); }
// Má písomka aspoň jednu otázku s úľavou?
function hasRel_(test, pack) { return test.keys.some(function (k) { return pack.q[k] && pack.q[k].rel; }); }
// Kľúč a adresa sa ukladajú spolu s id tabuľky: v kópii tabuľky (iný učiteľ) neplatia a vytvoria sa nové.
function ownProp_(name) {
  if (Object.prototype.hasOwnProperty.call(OWN_, name)) return OWN_[name];
  const v = props_().getProperty(name);
  let out = '';
  if (v) try { const o = JSON.parse(v); out = o && o.ss === ssId_() ? String(o.v || '') : ''; } catch (e) { out = ''; }
  return (OWN_[name] = out);
}
function setOwnProp_(name, v) { props_().setProperty(name, JSON.stringify({ ss: ssId_(), v: v })); OWN_[name] = String(v || ''); }
function teacherKey_() {
  let k = ownProp_('TKEY');
  if (!k) { k = Utilities.getUuid().replace(/-/g, ''); setOwnProp_('TKEY', k); }
  return k;
}
function auth_(req) { if (!req.k || req.k !== teacherKey_()) fail_('auth'); }
// Kľúč dozoru platí len pre jeden test a len na prehľad, spustenie, uzavretie, odomknutie, vrátenie do testu a neprítomných.
function dozorKey_(testId) {
  const sig = Utilities.computeHmacSha256Signature('dozor|' + testId, teacherKey_());
  return Utilities.base64EncodeWebSafe(sig).replace(/=+$/, '').slice(0, 16);
}
function dozorAuth_(req) {
  const ok = req.t && (String(req.dk) === dozorKey_(String(req.t)) || (req.tOld && String(req.dk) === dozorKey_(String(req.tOld))));
  if (!DOZOR_OK[req.a] || !ok) fail_('auth');
  req.dozor = true;
}

/* ---------- vstupné body ---------- */
function doPost(e) {
  let req;
  try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return out_({ error: 'bad_request' }); }
  return out_(handle_(req));
}
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.q) { let req; try { req = JSON.parse(p.q); } catch (x) { return out_({ error: 'bad_request' }); } return out_(handle_(req)); }
  return HtmlService.createHtmlOutput('<p style="font:16px sans-serif">Toto je skript tabuľky pre aplikáciu ' + APP_NAME + ' (verzia ' + VERSION + '). ' +
    'Aplikácia beží na <a href="' + APP_URL + '">' + APP_URL + '</a>.</p>').setTitle(APP_NAME);
}
function out_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
const ROUTES = {
  ping: function () { return { ok: true, v: VERSION }; },
  pupilInit: pupilInit_, pupilLogin: pupilLogin_, pupilBegin: pupilBegin_, pupilSave: pupilSave_, pupilEvent: pupilEvent_, pupilAway: pupilAway_, pupilSubmit: pupilSubmit_, pupilState: pupilState_, pupilResult: pupilResult_,
  tInit: tInit_, tCreateTest: tCreateTest_, tTest: tTest_, tSetTest: tSetTest_, tUnlock: tUnlock_, tReturn: tReturn_, tAddTime: tAddTime_, tAbsent: tAbsent_, tFixKey: tFixKey_, tTextAns: tTextAns_, tExportPupil: tExportPupil_,
  tArchive: tArchive_, tRestore: tRestore_, tDeleteTest: tDeleteTest_,
  tRename: tRename_, tDuplicate: tDuplicate_, tRecalc: tRecalc_, tVoid: tVoid_, tNote: tNote_, tGrades: tGrades_,
  tMove: tMove_
};
function handle_(req) {
  try {
    const fn = ROUTES[req && req.a];
    if (!fn) return { error: 'bad_request', msg: String(req && req.a) };
    HOT = !!HOT_ROUTES[req.a];
    if (req.t) { const al = aliases_()[String(req.t)]; if (al) { req.tOld = String(req.t); req.t = al; } }   // staré odkazy a QR kódy
    if (/^t[A-Z]/.test(req.a)) { if (req.dk && !req.k) dozorAuth_(req); else auth_(req); }
    if (ARCH_BLOCK[req.a] && req.t) { const x = testCached_(String(req.t)); if (x && x.arch) fail_('archived'); }
    return fn(req) || { ok: true };
  } catch (err) {
    const m = String(err && err.message || err);
    if (m.indexOf('E:') === 0) { const p = m.slice(2).split('|'); return { error: p[0], msg: p[1] || '' }; }
    if (/lock|timed out|too many|Service invoked|Rate Limit|Service unavailable/i.test(m)) return { error: 'busy', msg: m };
    return { error: 'server', msg: m };
  }
}

/* ---------- ponuka v tabuľke ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu(APP_NAME)
    .addItem('Otvoriť aplikáciu učiteľa', 'showTeacherLink')
    .addItem('Skontrolovať otázky', 'checkQuestions')
    .addItem('Doplniť poznámky s odpoveďami (otvorený hárok výsledkov)', 'addAnswerNotes')
    .addItem('Usporiadať hárky výsledkov (najnovšie vľavo)', 'organizeResults')
    .addItem('Zmeniť adresu webovej aplikácie', 'changeUrl')
    .addSeparator()
    .addItem('Nový kľúč učiteľa (odhlási všetky zariadenia)', 'newTeacherKey')
    .addToUi();
}
// Keď kľúč videl niekto iný (napr. QR kód na projektore): nový kľúč, starý odkaz a QR kód prestanú platiť všade.
function newTeacherKey() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.alert('Nový kľúč učiteľa',
    'Starý odkaz a QR kód aplikácie učiteľa prestanú fungovať na všetkých zariadeniach, kde boli otvorené (aj u žiakov, ak ho naskenovali). ' +
    'Prestanú platiť aj odkazy a papiere pre dozor k doterajším testom. Svoj telefón potom pripojíš znova. Pokračovať?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  setOwnProp_('TKEY', Utilities.getUuid().replace(/-/g, ''));
  showTeacherLink();
}
// Kontrola banky otázok priamo v tabuľke: zoznam testov s počtami a chyby v riadkoch.
function checkQuestions() {
  ensureBaseSheets_();
  const b = readBank_(), ui = SpreadsheetApp.getUi();
  const lines = b.tests.map(function (x) { return '• ' + x.name + ': ' + x.n + ' otázok' + (x.txt ? ', na dopísanie ' + x.txt + (x.mc ? ' (z toho ' + x.mc + ' s možnosťami pre hárok Čas)' : '') : '') + (x.num ? ', číselné ' + x.num : '') + (x.any ? ', bez správnej odpovede (uzná sa každá) ' + x.any : '') + (x.rel ? ', úľava (U) ' + x.rel : '') + (x.last ? ', posledná (P) ' + x.last : '') + (x.A || x.B ? ' (len A: ' + x.A + ', len B: ' + x.B + ', obe: ' + x.both + ')' : ''); });
  const errs = b.errors.slice(0, 25).map(function (e) { return '• riadok ' + e.row + ': ' + e.msg; });
  const warns = b.warns.slice(0, 15).map(function (e) { return '• riadok ' + e.row + ': ' + e.msg; });
  ui.alert('Kontrola otázok', (lines.length ? lines.join('\n') : 'V hárku Otázky zatiaľ nie je žiadna aktívna otázka.') +
    (errs.length ? '\n\nTieto riadky sa do testu nedostanú:\n' + errs.join('\n') + (b.errors.length > 25 ? '\n…' : '') : '\n\nBez chýb.') +
    (warns.length ? '\n\nUpozornenie (otázka sa do testu dostane):\n' + warns.join('\n') + (b.warns.length > 15 ? '\n…' : '') : ''), ui.ButtonSet.OK);
}
// Pre hárky výsledkov zo staršej verzie: doplní poznámky s celým znením odpovedí do otvoreného hárka „Res_…“.
function addAnswerNotes() {
  const ui = SpreadsheetApp.getUi(), sh = ss_().getActiveSheet(), m = /^(?:Res_|Výsledky )(.+)$/.exec(sh.getName());
  if (!m) { ui.alert('Najprv otvor hárok výsledkov (Res_…).'); return; }
  const f = findTest_(aliases_()[m[1]] || m[1]);
  if (!f) { ui.alert('Test ' + m[1] + ' sa v hárku Testy nenašiel.'); return; }
  const n = fillNotes_(sh, f.test, loadPack_(f.test.id));
  ui.alert('Poznámky doplnené pri ' + n + ' žiakoch. Ukážu sa po prejdení myšou na bunku.');
}
// Poznámky s celým znením otázok (hlavička) a odpovedí (bunky žiakov) v hárku výsledkov. Vráti počet žiakov.
function fillNotes_(sh, test, pack) {
  const tb = tableOf_(sh), first = tb.need('body') + 1, nq = Math.min(test.keys.length, Math.max(0, tb.head.length - first));
  if (!nq) return 0;
  const keys = test.keys.slice(0, nq);
  sh.getRange(1, first + 1, 1, nq).setNotes([keys.map(function (k) { return headNote_(pack.q[k]); })]);
  const res = readResults_(test);
  if (!res.length) return 0;
  const notes = sh.getRange(2, first + 1, sh.getLastRow() - 1, nq).getNotes();
  let n = 0;
  res.forEach(function (r) {
    if (r.absent) return;
    const sc = scoreOf_(pack, r.keys, r.ans, r.leaves, r.rel);
    notes[r.row - 2] = keys.map(function (k) { return r.keys.indexOf(k) < 0 ? '' : noteOf_(pack.q[k], r.ans[k], sc, k); });
    n++;
  });
  sh.getRange(2, first + 1, notes.length, nq).setNotes(notes);
  return n;
}
// Jednorazovo po výmene skriptu: v editore vybrať povolitDisk a Spustiť, potvrdiť povolenia (Disk, internet).
// Webová aplikácia sama o povolenie nepožiada, bez neho ukladanie písomiek na Disk zlyhá.
function povolitDisk() {
  const f = DriveApp.createFolder('test povolenia');
  f.setTrashed(true);
  UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true });
}
function deployId_(url) { const m = /\/s\/([-\w]+)\/(exec|dev)/.exec(url || ''); return m ? m[1] : ''; }
function execUrl_() {
  const saved = ownProp_('URL');
  if (saved) return saved;
  let live = '';
  try { live = ScriptApp.getService().getUrl() || ''; } catch (e) { live = ''; }
  if (/\/exec$/.test(live)) { setOwnProp_('URL', live); return live; }
  return '';
}
function askUrl_() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt(APP_NAME, 'Vlož adresu webovej aplikácie. Nájdeš ju v editore skriptu: Nasadiť > Spravovať nasadenia. Končí na /exec.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return '';
  const u = r.getResponseText().trim().split('?')[0];
  if (!/^https:\/\/script\.google\.com\/.*\/s\/[-\w]+\/exec$/.test(u)) { ui.alert('Toto nie je adresa webovej aplikácie. Má tvar https://script.google.com/macros/s/…/exec'); return ''; }
  setOwnProp_('URL', u);
  return u;
}
function changeUrl() { if (askUrl_()) showTeacherLink(); }
function showTeacherLink() {
  const url = execUrl_() || askUrl_();
  if (!url) return;
  ensureBaseSheets_();
  const link = APP_URL + 'ucitel.html#s=' + deployId_(url) + '&k=' + teacherKey_();
  // QR kód je skrytý pod tlačidlom: okno býva na projektore a žiaci ho inak hneď naskenujú.
  const icon = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-6px;margin-right:6px">' +
    '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>' +
    '<path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2"/></svg>';
  const html = HtmlService.createHtmlOutput(
    '<div style="font:14px/1.45 sans-serif;color:#18262a">' +
    '<p><a href="' + link + '" target="_blank" style="font-size:18px;font-weight:bold;color:#1c4f8a">Otvoriť aplikáciu učiteľa</a></p>' +
    '<p><button id="qb" type="button" style="font:inherit;font-weight:bold;padding:8px 14px;border:1px solid #c9d3cd;border-radius:8px;background:#fff;cursor:pointer;color:#18262a">' +
    icon + '<span>QR kód pre telefón</span></button></p>' +
    '<div id="qbox" style="display:none"><p>Naskenuj ho svojím telefónom. Aplikácia si tabuľku zapamätá.</p><div id="qr" style="width:220px"></div></div>' +
    '<p style="color:#a2420b"><b>Odkaz aj QR kód sú tvoj kľúč k tabuľke. Žiakom ich neukazuj, ani na projektore.</b></p>' +
    '<p style="color:#56666a;font-size:12px">Ak kľúč videl niekto iný: ' + APP_NAME + ' → Nový kľúč učiteľa.<br>Webová aplikácia: ' + url + '</p></div>' +
    '<script src="' + APP_URL + 'js/qrcode.js"></script>' +
    '<script>document.getElementById("qb").onclick=function(){var b=document.getElementById("qbox"),on=b.style.display==="none";b.style.display=on?"block":"none";' +
    'this.lastChild.textContent=on?"Skryť QR kód":"QR kód pre telefón";if(on&&!document.getElementById("qr").firstChild){try{var q=qrcode(0,"M");q.addData(' + JSON.stringify(link) + ');q.make();' +
    'document.getElementById("qr").innerHTML=q.createSvgTag({cellSize:4,margin:2,scalable:true});}catch(e){document.getElementById("qr").textContent="QR kód sa nepodarilo vytvoriť.";}}};</script>'
  ).setWidth(400).setHeight(500);
  SpreadsheetApp.getUi().showModalDialog(html, APP_NAME);
}

/* ---------- banka otázok ---------- */
// Obrázok: odkaz na súbor na Disku (zdieľaný „každý s odkazom“) sa zmení na priamy odkaz na obrázok, iné odkazy ostanú.
function imageUrl_(v) {
  const s = s_(v);
  if (!s) return '';
  const m = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=|thumbnail\?(?:[^#]*&)?id=)([-\w]{20,})/.exec(s) || /docs\.google\.com\/uc\?(?:[^#]*&)?id=([-\w]{20,})/.exec(s);
  if (m) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1200';
  return /^https:\/\//.test(s) ? s : '';
}
// Hárok Otázky: Test | Skupina (A, B alebo prázdne = obe) | Otázka | A … F (možnosti, aspoň dve) | Správna (písmeno) | Obrázok | Aktívna.
// Otázka s dopisovaním: A … F prázdne, v stĺpci Správna správne odpovede oddelené bodkočiarkou („Dunaj; Danube“).
// Číselná otázka: A … F prázdne, v stĺpci Správna číslo, voliteľne s odchýlkou (numSpec).
// Vráti testy (podľa stĺpca Test) s otázkami a zoznam chýb v riadkoch. Kľúč otázky je číslo riadku v hárku.
// t = už načítaný hárok Otázky (tableOf_), inak sa prečíta.
function readBank_(t) {
  if (!t) {
    const sh = sheetByNames_(SH.questions);
    if (!sh) fail_('no_sheet', SH.questions[0]);
    t = tableOf_(sh);
  }
  const cT = t.need(['test']), cG = t.col(['skupina', 'group']), cQ = t.need(['otazka', 'question']), cK = t.need(['spravna', 'correct']);
  const cI = t.col(['obrazok', 'image']), cA = t.col(['aktivna', 'aktivny', 'active']);
  // stĺpec Extra (od 1.18: U úľava, P posledná, číslo najmenšia dĺžka odpovede); predtým Ú (úľava, zaškrtávacie políčko)
  const cX = t.exact('extra') >= 0 ? t.exact('extra') : t.exact('Ú') >= 0 ? t.exact('Ú') : t.col(['ulava']);
  const cO = LETTERS.map(function (L) { return t.exact(L); });
  if (cO[0] < 0 || cO[1] < 0) fail_('no_col', t.label + ': A, B');
  const tests = {}, order = [], errors = [], warns = [];
  t.rows.forEach(function (row, i) {
    const r = i + 2, name = s_(row[cT]), text = s_(row[cQ]);
    if (!name && !text) return;
    if (cA >= 0 && s_(row[cA]) !== '' && !yes_(row[cA])) return;
    if (!name) { errors.push({ row: r, msg: 'chýba názov testu' }); return; }
    if (!text) { errors.push({ row: r, msg: 'chýba otázka (' + name + ')' }); return; }
    // možnosti idú za sebou: prázdne políčko uprostred sa preskočí, písmená sa posunú
    const opts = [], map = {};
    cO.forEach(function (c, j) { if (c >= 0 && s_(row[c]) !== '') { map[LETTERS[j]] = opts.length; opts.push(s_(row[c])); } });
    const gn = cG >= 0 ? normName(row[cG]).split(' ').pop() : '';
    const g = gn === 'a' ? 'A' : gn === 'b' ? 'B' : '';
    const img = cI >= 0 ? imageUrl_(row[cI]) : '';
    let item;
    const ex = extraSpec_(cX >= 0 ? row[cX] : '');
    if (ex.err) warns.push({ row: r, msg: ex.err + ' (' + name + ')' });
    const ns = !opts.length ? numSpec(row[cK]) : null;
    if (ns && ns.err) { errors.push({ row: r, msg: 'číselná odpoveď: ' + ns.err + ' (' + name + ')' }); return; }
    if (ns) {
      // číselná otázka: presná hodnota, voliteľne s odchýlkou
      item = { k: 'r' + r, row: r, g: g, q: text, opts: [], ok: null, num: 1, val: ns.val, full: ns.full, tol: ns.tol, fullP: ns.fullP, tolP: ns.tolP, img: img };
    } else if (!opts.length) {
      // otázka s dopisovaním
      const acc = splitAcc_(row[cK]);
      // od 1.18: prázdny stĺpec Správna = správna je každá napísaná odpoveď (s číslom v stĺpci Extra aspoň taká dlhá)
      if (!acc.length) item = { k: 'r' + r, row: r, g: g, q: text, opts: [], ok: null, text: 1, acc: [], any: 1, img: img };
      else if (acc.length === 1 && /^[A-F]$/i.test(acc[0])) { errors.push({ row: r, msg: 'správna odpoveď je písmeno „' + acc[0] + '“, ale chýbajú možnosti A–F (' + name + ')' }); return; }
      else item = { k: 'r' + r, row: r, g: g, q: text, opts: [], ok: null, text: 1, acc: acc, img: img };
    } else {
      if (opts.length < 2) { errors.push({ row: r, msg: 'menej ako dve možnosti (' + name + ')' }); return; }
      const kl = normName(row[cK]).toUpperCase().replace(/\s/g, '');
      // od 1.18: prázdny stĺpec Správna = správna je každá možnosť
      if (!kl) item = { k: 'r' + r, row: r, g: g, q: text, opts: opts, ok: null, any: 1, img: img };
      else if (map[kl] !== undefined) item = { k: 'r' + r, row: r, g: g, q: text, opts: opts, ok: map[kl], img: img };
      else {
        // od 1.16: možnosti A–F a v stĺpci Správna slovo = otázka s dopisovaním, žiaci z hárka Čas ju majú s možnosťami.
        // Správna možnosť je tá, ktorá sa zhoduje s niektorou správnou odpoveďou (bez ohľadu na veľké písmená, diakritiku…).
        const acc = splitAcc_(row[cK]), keys = acc.map(ansKey);
        const hit = []; opts.forEach(function (o, j) { if (keys.indexOf(ansKey(o)) >= 0) hit.push(j); });
        if (!hit.length) { errors.push({ row: r, msg: 'správna odpoveď „' + s_(row[cK]) + '“ nie je medzi možnosťami (' + name + ')' }); return; }
        if (hit.length > 1) { errors.push({ row: r, msg: 'správnej odpovedi „' + s_(row[cK]) + '“ zodpovedá viac možností: ' + hit.map(function (j) { return LETTERS[j]; }).join(', ') + ' (' + name + ')' }); return; }
        item = { k: 'r' + r, row: r, g: g, q: text, opts: [], ok: null, text: 1, acc: acc, mc: opts, mok: hit[0], img: img };
      }
    }
    if (ex.rel) item.rel = 1;
    if (ex.last) item.last = 1;
    if (ex.min && item.any && item.text) item.min = ex.min;
    else if (ex.min) warns.push({ row: r, msg: 'číslo ' + ex.min + ' v stĺpci Extra (najmenšia dĺžka odpovede) platí len pri otázke na dopísanie s prázdnym stĺpcom Správna, tu sa nepoužije (' + name + ')' });
    const key = normName(name);
    if (!tests[key]) { tests[key] = { name: name, qs: [] }; order.push(key); }
    tests[key].qs.push(item);
  });
  return {
    errors: errors, warns: warns,
    tests: order.map(function (k) {
      const x = tests[k], A = x.qs.filter(function (q) { return q.g === 'A'; }).length, B = x.qs.filter(function (q) { return q.g === 'B'; }).length;
      return { name: x.name, n: x.qs.length, A: A, B: B, both: x.qs.length - A - B, txt: x.qs.filter(function (q) { return q.text; }).length,
        mc: x.qs.filter(function (q) { return q.mc; }).length, rel: x.qs.filter(function (q) { return q.rel; }).length,
        last: x.qs.filter(function (q) { return q.last; }).length, any: x.qs.filter(function (q) { return q.any; }).length,
        num: x.qs.filter(function (q) { return q.num; }).length, qs: x.qs };
    })
  };
}
// Správne odpovede na dopísanie zo stĺpca Správna: oddelené bodkočiarkou, prázdne a rovnaké (po úprave) sa vynechajú.
function splitAcc_(v) {
  const out = [], seen = {};
  s_(v).split(';').forEach(function (x) { x = x.replace(/\s+/g, ' ').trim(); const k = ansKey(x); if (k && !seen[k]) { seen[k] = 1; out.push(x); } });
  return out;
}

/* ---------- žiaci ---------- */
function pupilKey_(cls, label) { return normName(cls) + '|' + normName(label); }
// Rovnaká trieda aj pri inom zápise: „9.A“ = „9A“ = „9 a“.
function sameCls_(a, b) { return normName(a).replace(/ /g, '') === normName(b).replace(/ /g, ''); }
// Hárok Žiaci v jednom z dvoch tvarov:
//  1. zasadací poriadok (celá tabuľka skopírovaná z Excelu): Trieda | Rad | A | B | A | B …
//     Skupina je v hlavičke stĺpca (jedno písmeno, aj C, D …), prázdna bunka = prázdne miesto. Riadok bez triedy patrí k triede nad ním,
//     zopakovaná hlavička sa preskočí. Stĺpec Rad je číslo radu (bez neho sa rady počítajú zhora).
//  2. zoznam: Trieda | Meno („Priezvisko Meno“) | Skupina (A/B, voliteľne) | Aktívny. Voliteľne samostatný stĺpec Priezvisko.
// Každý žiak má group (skupina zo stĺpca) a galt (šachovnica: v každom druhom rade sú skupiny posunuté o jednu, A↔B, pri A/B/C A→B→C→A).
// alt = true: test so šachovnicou, group = galt.
function readPupils_(alt) {
  return hotRead_('pupils', function () { return readPupilsSheet_(false); }).map(function (p) {
    const o = {}; Object.keys(p).forEach(function (k) { o[k] = k === 'group' && alt ? p.galt : p[k]; }); return o;
  });
}
function readPupilsSheet_(alt) {
  const sh = sheetByNames_(SH.pupils);
  if (!sh) fail_('no_sheet', SH.pupils[0]);
  const t = tableOf_(sh);
  const cC = t.need(['trieda', 'class']);
  const out = [], used = {};
  const add = function (cls, label, group, galt, active, seat) {
    let id = pupilKey_(cls, label);
    if (used[id]) id += '#' + (++used[id]); else used[id] = 1;
    out.push({ id: id, cls: cls, label: label, group: alt ? galt : group, galt: galt, active: active, seat: seat });
  };
  const gCols = [];
  t.head.forEach(function (h, i) { if (/^[a-z]$/.test(h)) gCols.push(i); });
  const cN = t.col(['meno', 'name', 'ziak']);
  if (cN < 0 && gCols.length) {
    const letters = [];
    gCols.forEach(function (i) { const g = t.head[i].toUpperCase(); if (letters.indexOf(g) < 0) letters.push(g); });
    const cR = t.col(['rad', 'row']), rowNo = {};
    let cls = '';
    t.rows.forEach(function (row) {
      const c = s_(row[cC]);
      if (normName(c) === 'trieda' || normName(c) === 'class') return;   // zopakovaná hlavička
      if (c) cls = c;
      if (!cls) return;
      const names = gCols.filter(function (i) { return s_(row[i]); });
      if (!names.length) return;
      const n = cR >= 0 ? num_(row[cR]) : null;
      const r = n !== null ? Math.max(0, Math.round(n) - 1) : (rowNo[cls] = (rowNo[cls] || 0) + 1) - 1;
      names.forEach(function (i) {
        const g = t.head[i].toUpperCase();
        add(cls, s_(row[i]).replace(/\s+/g, ' '), g, letters[(letters.indexOf(g) + r) % letters.length], true, true);
      });
    });
    return out;
  }
  if (cN < 0) fail_('no_col', t.label + ': meno');
  const cS = t.col(['priezvisko', 'surname', 'last name']), cA = t.col(['aktivny', 'active']), cG = t.col(['skupina', 'group']);
  t.rows.forEach(function (row) {
    const cls = s_(row[cC]), label = ((cS >= 0 && cS !== cN ? s_(row[cS]) + ' ' : '') + s_(row[cN])).trim();
    if (!cls || !label) return;
    const g = cG >= 0 ? normName(row[cG]).split(' ').pop() : '';   // „A“, „b“, „Skupina B“
    const grp = g === 'a' ? 'A' : g === 'b' ? 'B' : '';
    add(cls, label, grp, grp, cA >= 0 ? yes_(row[cA]) : true, false);
  });
  return out;
}
// Skupiny tried: {trieda: {A: počet, B: počet, none: [mená bez skupiny], alt: {A, B} pri šachovnici, seat: zasadací poriadok}}.
function classGroups_(pupils) {
  const out = {};
  pupils.forEach(function (p) {
    if (!p.active) return;
    const o = out[p.cls] = out[p.cls] || { A: 0, B: 0, none: [], alt: { A: 0, B: 0 }, seat: false };
    if (p.group) o[p.group] = (o[p.group] || 0) + 1; else o.none.push(p.label);
    if (p.galt) o.alt[p.galt] = (o.alt[p.galt] || 0) + 1;
    if (p.seat) o.seat = true;
  });
  return out;
}
/* ---------- testy ---------- */
function testsTable_() {
  const sh = ss_().getSheetByName(SH.tests) || ensureSheet_(SH.tests, TEST_HEAD);
  let t = tableOf_(sh, SH.tests);
  // stĺpce z novšej verzie sa doplnia (a hárok znova prečíta), len keď niektorý chýba
  if (TEST_HEAD.some(function (h) { return t.head.indexOf(normName(h)) < 0; })) { ensureCols_(sh, TEST_HEAD); t = tableOf_(sh, SH.tests); }
  return t;
}
function testObj_(t, row) {
  const g = function (p) { const i = t.col(p); return i < 0 ? '' : row[i]; };
  const st = normName(g('stav'));
  const list = function (v) { return s_(v).split(';').map(function (x) { return x.trim(); }).filter(String); };
  const keysA = list(g('otazky a')), keysB = list(g('otazky b'));
  return {
    id: s_(g('id testu')), created: s_(g('vytvoreny')), started: s_(g('spusteny')), cls: s_(g('trieda')), bank: s_(g('test z banky')), title: s_(g('nazov')),
    // archivovaná písomka sa pre žiakov správa ako uzavretá (arch = 1)
    state: st === normName(STATE.closed) || st === normName(STATE.archived) ? 'closed' : st === normName(STATE.ready) ? 'ready' : 'open', arch: st === normName(STATE.archived) ? 1 : 0,
    archived: s_(g('archivovany')), note: s_(g('poznamka')), src: s_(g('zdroj')),
    // náhradný termín: len títo žiaci (mená ako v hárku Žiaci); prázdne = celá trieda
    only: list(g('ziaci')),
    total: Math.max(1, num_(g('celkovy cas')) || 10), groups: keysB.length > 0, alt: keysB.length > 0 && normName(g('sachovnica')) === 'ano',
    shuffle: yes_(g('miesat')), reveal: normName(g('ziak po')) === normName(REVEAL.pct) ? 'pct' : 'all',
    keysA: keysA, keysB: keysB, keys: uniq_(keysA.concat(keysB)),
    closedMs: msOf_(g('uzavrety o')), review: REVIEW_MIN
  };
}
// Čas zo stĺpca „uzavretý o“ (dátum alebo text „yyyy-MM-dd HH:mm:ss“) v ms; prázdne = 0.
function msOf_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return v.getTime();
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/.exec(s_(v));
  if (!m) return 0;
  const d = Utilities.parseDate(m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5] + ':' + (m[6] || '00'), tz_(), 'yyyy-MM-dd HH:mm:ss');
  return d ? d.getTime() : 0;
}
// Zostávajúci čas na prezeranie výsledkov po uzavretí (ms); 0 = už sa nezobrazujú.
function reviewLeft_(test) { return test.closedMs ? Math.max(0, test.closedMs + REVIEW_MIN * 60000 - Date.now()) : 0; }
function uniq_(a) { const o = {}, r = []; a.forEach(function (x) { if (!o[x]) { o[x] = 1; r.push(x); } }); return r; }
// Otázky, ktoré píše žiak danej skupiny (test bez skupín: všetky).
function groupKeys_(test, g) { return test.groups ? (g === 'B' ? test.keysB : test.keysA) : test.keys; }
function findTest_(testId) {
  const t = testsTable_(), c = t.need('id testu');
  for (let i = 0; i < t.rows.length; i++) if (s_(t.rows[i][c]) === testId) return { t: t, rowIndex: i + 2, test: testObj_(t, t.rows[i]) };
  return null;
}
// Test z vyrovnávacej pamäte (žiaci sa pýtajú často); po zmene učiteľom sa pamäť maže.
function testCached_(testId) {
  const key = 'T1_' + testId;
  try { const c = cache_().get(key); if (c) return JSON.parse(c); } catch (e) { /* čítame z hárka */ }
  const f = findTest_(testId);
  if (!f) return null;
  try { cache_().put(key, JSON.stringify(f.test), 60); } catch (e) { /* nevadí */ }
  return f.test;
}
function forgetTest_(testId) { try { cache_().remove('T1_' + testId); } catch (e) { /* nevadí */ } }

/* ---------- balík testu: otázky so správnymi odpoveďami (snímka v čase vytvorenia testu) ---------- */
// Zmeny v hárku Otázky sa už spusteného testu nedotknú; opraviť správnu odpoveď sa dá v aplikácii učiteľa.
function savePack_(id, pack) {
  const json = JSON.stringify(pack);
  const sh = ensureSheet_(SH.packs, ['id testu', 'časť', 'obsah'], true);
  // starý obsah balíka toho istého testu (oprava kľúča) sa najprv zmaže
  const old = sh.getDataRange().getValues();
  for (let i = old.length - 1; i >= 1; i--) if (s_(old[i][0]) === id) sh.deleteRow(i + 1);
  const rows = [];
  for (let i = 0, n = 0; i < json.length; i += CHUNK, n++) rows.push([id, n, '#' + json.substr(i, CHUNK)]);
  const start = sh.getLastRow() + 1;
  sh.getRange(start, 3, rows.length, 1).setNumberFormat('@');
  sh.getRange(start, 1, rows.length, 3).setValues(rows);
  cachePack_(id, rows.map(function (r) { return r[2]; }));
}
function cachePack_(id, parts) {
  try {
    const m = {};
    parts.forEach(function (p, i) { m['Q1_' + id + '_' + i] = p; });
    m['Q1_' + id + '_n'] = String(parts.length);
    cache_().putAll(m, 21600);
  } catch (e) { /* vyrovnávacia pamäť je len zrýchlenie */ }
}
function loadPack_(id) {
  try {
    const n = +cache_().get('Q1_' + id + '_n');
    if (n) {
      const keys = []; for (let i = 0; i < n; i++) keys.push('Q1_' + id + '_' + i);
      const got = cache_().getAll(keys);
      if (keys.every(function (k) { return got[k]; })) return JSON.parse(keys.map(function (k) { return got[k].slice(1); }).join(''));
    }
  } catch (e) { /* čítame z hárka */ }
  const sh = ss_().getSheetByName(SH.packs);
  if (!sh) fail_('no_pack');
  const parts = sh.getDataRange().getValues().filter(function (r) { return s_(r[0]) === id; }).sort(function (a, b) { return a[1] - b[1]; }).map(function (r) { return String(r[2]); });
  if (!parts.length) fail_('no_pack');
  cachePack_(id, parts);
  return JSON.parse(parts.map(function (p) { return p.slice(1); }).join(''));
}
// Otázky pre žiaka: bez správnej odpovede. mc = žiak z hárka Čas: otázky s dopisovaním, ktoré majú aj možnosti, dostane s možnosťami.
function publicQs_(pack, keys, mc) {
  const out = {};
  keys.forEach(function (k) {
    const q = pack.q[k];
    if (!q) return;
    // číselná: žiak píše do políčka ako pri dopisovaní; neg = správna hodnota je záporná (telefón ukáže klávesnicu s mínusom)
    if (q.num) out[k] = { q: q.q, opts: [], text: 1, num: 1, neg: q.val < 0 ? 1 : 0, img: q.img || '' };
    else if (q.text && mc && q.mc) out[k] = { q: q.q, opts: q.mc, img: q.img || '' };
    else out[k] = q.text ? { q: q.q, opts: [], text: 1, img: q.img || '' } : { q: q.q, opts: q.opts, img: q.img || '' };
    // od 1.18: posledná otázka (P) a najmenšia dĺžka odpovede (väčšie políčko s počítadlom znakov)
    if (q.last) out[k].last = 1;
    if (q.min && out[k].text) out[k].min = q.min;
  });
  return out;
}
// Či žiak píše otázky s dopisovaním ako možnosti: zafixované pri štarte (st.mc), inak podľa hárka Čas.
function pupilMc_(st, label) { return st && st.mc !== undefined ? !!st.mc : pupilDys_(label); }

/* ---------- prihlásenia (zámok mena na jedno zariadenie) ---------- */
function logins_(id) { try { return JSON.parse(props_().getProperty('L1_' + id)) || { p: {}, f: [] }; } catch (e) { return { p: {}, f: [] }; } }
function saveLogins_(id, L) { if (L.f.length > 30) L.f = L.f.slice(-30); props_().setProperty('L1_' + id, JSON.stringify(L)); }
// Priebeh písania každého žiaka: {žiak: st}. Samostatne od prihlásení, aby po odomknutí (iné zariadenie) žiak pokračoval
// so zvyšným časom a stav sa nestratil. Nový pokus ho maže.
// st: s = začiatok (ms), tot = celkový čas žiaka (min), pen = strhnutia (0/1), pz = zastavený čas (ms),
//     lk = zamknutý od (ms, 0 = píše), lw = dôvod, le = výpadok, ktorý ho zamkol, aw/ae/aww = práve mimo testu (od, výpadok, dôvod),
//     re = posledný výpadok vrátený učiteľom, rt = kedy, sh = krátke výpadky (vrátil sa sám), nl = zamknutia, end = test ukončil učiteľ,
//     ad = čas pridaný učiteľom v prehľade (min), sub = kedy odovzdal (ms), rw = test znova otvorený po odovzdaní, čas stojí od (ms),
//     ro = koľkokrát mu učiteľ test po odovzdaní znova otvoril.
// Do verzie 1.9 to bolo pole [začiatok, odchody, celkový čas].
function starts_(id) {
  let S; try { S = JSON.parse(props_().getProperty('S1_' + id)) || {}; } catch (e) { S = {}; }
  Object.keys(S).forEach(function (k) { const v = S[k]; if (Array.isArray(v)) S[k] = { s: v[0], pen: v[1] || 0, tot: v[2] || 0 }; });
  return S;
}
function saveStarts_(id, S) { props_().setProperty('S1_' + id, JSON.stringify(S)); }
// Zostávajúci čas žiaka v ms: kým je zamknutý alebo ho učiteľ vrátil, čas stojí.
function leftOf_(st, test) {
  const now = Date.now();
  return st.s + ((st.tot || test.total) + (st.ad || 0)) * 60000 + (st.pz || 0) + (st.lk ? now - st.lk : 0) + (st.rw ? now - st.rw : 0) - now;
}
// Žiak sa vrátil do testu, ktorý mu učiteľ po odovzdaní znova otvoril: odteraz mu beží čas. Vráti true, ak sa st zmenilo.
function resume_(st) {
  if (!st || !st.rw) return false;
  st.pz = (st.pz || 0) + Math.max(0, Date.now() - st.rw); st.rw = 0;
  return true;
}
function hms_(ms) { return Utilities.formatDate(new Date(ms), tz_(), 'HH:mm:ss'); }
// Najvyššie číslo výpadku, ktoré server pozná (žiak po výmene zariadenia číslovanie nezačne odznova).
function epOf_(st) { return Math.max(st.ae || 0, st.le || 0, st.re || 0); }
// Vlastnosti skriptu majú obmedzené miesto: prihlásenia testov starších než 60 dní (podľa stĺpca vytvorený v hárku Testy) sa mažú.
// Výsledky v tabuľke ostávajú.
function pruneLogins_(t) {
  const cI = t.col('id testu'), cV = t.col('vytvoreny');
  if (cI < 0 || cV < 0) return;
  const limit = Utilities.formatDate(new Date(Date.now() - 60 * 864e5), tz_(), 'yyyy-MM-dd'), old = {};
  t.rows.forEach(function (r) { const id = s_(r[cI]), c = s_(r[cV]).slice(0, 10); if (id && /^\d{4}-\d\d-\d\d$/.test(c) && c < limit) old[id] = 1; });
  Object.keys(props_().getProperties()).forEach(function (k) {
    const m = /^[LS]1_(.+)$/.exec(k);
    if (m && old[m[1]]) props_().deleteProperty(k);
  });
}

/* ---------- výsledky ---------- */
// Hárok výsledkov sa volá „Res_<id testu>“ (do verzie 1.2 „Výsledky <id>“; starý názov sa pri prvom použití premenuje).
function resultsName_(id) { return 'Res_' + id; }
function oldResultsName_(id) { return 'Výsledky ' + id; }
function resultsGet_(id) {
  const sh = ss_().getSheetByName(resultsName_(id));
  if (sh) return sh;
  const old = ss_().getSheetByName(oldResultsName_(id));
  if (old) old.setName(resultsName_(id));
  return old;
}
// Nový hárok výsledkov ide hneď za hárok Testy, takže najnovší je vľavo.
function afterTests_() { const t = ss_().getSheetByName(SH.tests); return t ? t.getIndex() : ss_().getSheets().length; }
// Popis otázky v hlavičke výsledkov: „A3. Text otázky“ (bez skupín „3. …“), aby učiteľ v tabuľke vedel, o ktorú ide.
// Anulovaná otázka má pred textom „⊘“.
function qTag_(test, k) {
  const ga = test.keysA.indexOf(k), gb = test.keysB.indexOf(k);
  return !test.groups ? (test.keys.indexOf(k) + 1) + '.' : ga >= 0 && gb >= 0 ? 'A' + (ga + 1) + '/B' + (gb + 1) + '.' : ga >= 0 ? 'A' + (ga + 1) + '.' : 'B' + (gb + 1) + '.';
}
function qLabels_(test, pack) {
  return test.keys.map(function (k) {
    const q = pack.q[k] || {}, txt = String(q.q || k);
    return qTag_(test, k) + ' ' + (q.void ? '⊘ ' : '') + (txt.length > 60 ? txt.slice(0, 58) + '…' : txt);
  });
}
const VOID_TEXT = { full: 'ANULOVANÁ: plný bod pre všetkých', skip: 'ANULOVANÁ: nezapočítava sa' };
// Hárok výsledkov: odoslané | žiak | skupina | výsledok (%) | body | otázky (písmeno a ✓ / ✗) | odchody | odpovede | príznak.
// Stĺpce otázok idú hneď za stĺpcom body v poradí test.keys.
function createResultsSheet_(test, pack) {
  const names = qLabels_(test, pack), head = RES_FIXED.concat(names).concat(RES_TAIL);
  const sh = ss_().insertSheet(resultsName_(test.id), afterTests_());
  if (sh.getMaxColumns() < head.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length - sh.getMaxColumns());
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#d9d9d9').setWrap(true);
  sh.setFrozenRows(1); sh.setFrozenColumns(2);
  sh.getRange(2, 4, 500, 1).setNumberFormat('0%');
  sh.getRange(2, 5, 500, 1).setNumberFormat('@');   // body „7,3/10“ ako text (inak by z nich tabuľka urobila dátum)
  if (names.length) {
    sh.getRange(2, RES_FIXED.length + 1, 500, names.length).setHorizontalAlignment('center');
    // celé znenie otázky s možnosťami ako poznámka k hlavičke
    sh.getRange(1, RES_FIXED.length + 1, 1, names.length).setNotes([test.keys.map(function (k) { return headNote_(pack.q[k]); })]);
  }
  resFilter_(sh, head.length);
  return sh;
}
// Filter na celom hárku výsledkov (všetky riadky, aby sa doň dostali aj neskôr pridané výsledky).
function resFilter_(sh, width) {
  try { if (!sh.getFilter()) sh.getRange(1, 1, sh.getMaxRows(), Math.max(1, width)).createFilter(); } catch (e) { /* filter nie je dôležitý */ }
}
function resultsSheet_(test, pack) { return resultsGet_(test.id) || createResultsSheet_(test, pack || loadPack_(test.id)); }
// Text do bunky otázky: písmeno odpovede (podľa hárka Otázky) alebo napísaný text so značkou ✓ správne, ✗ nesprávne, ? na kontrolu.
// Číselná odpoveď: číslo tak, ako ho aplikácia prečítala, pri časti bodu aj body („780 000 000 (0,9 b)“).
const MARK = { ok: ' ✓', bad: ' ✗', review: ' ?' };
function cellFor_(q, a, ended) {
  const st = gradeAns(q, a);
  if (st === 'none') return ended ? WHY.ended : WHY.none;
  if (q.num) return numAns_(a) + (st === 'part' ? ' (' + ptsFmt(numPts(q, a)) + ' b)' : MARK[st]);
  if (q.text && typeof a === 'number') { const o = LETTERS[a] + ') ' + (q.mc ? q.mc[a] : ''); return (o.length > 30 ? o.slice(0, 29) + '…' : o) + MARK[st]; }
  return (q.text ? (a.length > 30 ? a.slice(0, 29) + '…' : a) : LETTERS[a]) + MARK[st];
}
// Odpoveď žiaka na číselnú otázku: prečítané číslo, inak napísaný text.
function numAns_(a) { const x = numParse(a); return x === null ? String(a).slice(0, 30) : numFmt(x); }
// Správna číselná odpoveď slovami: „750 000 000 ± 20 % (plné body do ± 5 %)“.
function numText_(q) {
  const d = function (abs, p) { return p !== null && p !== undefined ? numFmt(p) + ' %' : numFmt(abs); };
  return numFmt(q.val) + (q.tol > 0 ? ' ± ' + d(q.tol, q.tolP) : '') + (q.full > 0 ? ' (plné body do ± ' + d(q.full, q.fullP) + ')' : '');
}
// Poznámky k bunkám: celé znenie odpovede žiaka a správnej odpovede (písmená podľa hárka Otázky).
function optText_(q, i) { return LETTERS[i] + ') ' + q.opts[i]; }
function accText_(q) { return q.any ? anyText_(q) : ansAccepted(q).join('; '); }
// Prázdny stĺpec Správna (od 1.18): uzná sa každá odpoveď, pri najmenšej dĺžke len dosť dlhá.
function anyText_(q) { return q.opts && q.opts.length ? 'každá možnosť' : 'každá odpoveď' + (q.min ? ' s aspoň ' + q.min + ' znakmi (písmená a číslice)' : ''); }
function noteFor_(q, a) {
  if (!q) return '';
  const st = gradeAns(q, a);
  if (q.num) {
    const ok = 'Správne: ' + numText_(q);
    if (st === 'none') return 'Bez odpovede\n' + ok;
    return 'Napísal: ' + a + (numParse(a) === null ? ' (nie je číslo)' : '') + '\nBody: ' + ptsFmt(numPts(q, a)) + '\n' + ok;
  }
  if (q.text && typeof a === 'number' && q.mc) {
    const ok = 'Správne: ' + LETTERS[q.mok] + ') ' + q.mc[q.mok];
    return 'Zvolil (s možnosťami): ' + LETTERS[a] + ') ' + q.mc[a] + (st === 'ok' ? ' ✓' : '\n' + ok);
  }
  if (q.text) {
    const ok = 'Správne: ' + accText_(q);
    if (st === 'none') return 'Bez odpovede\n' + ok;
    return st === 'ok' ? 'Napísal: ' + a + ' ✓' : 'Napísal: ' + a + (st === 'review' ? ' (na kontrolu)' : q.min ? ' (' + ansLen(a) + ' znakov)' : '') + '\n' + ok;
  }
  const ok = 'Správne: ' + (q.any ? anyText_(q) : optText_(q, q.ok));
  if (st === 'none') return 'Bez odpovede\n' + ok;
  return st === 'ok' ? 'Zvolil: ' + optText_(q, a) + ' ✓' : 'Zvolil: ' + optText_(q, a) + '\n' + ok;
}
// Možnosti otázky s dopisovaním pre žiakov z hárka Čas (do poznámky k hlavičke).
function mcText_(q) {
  if (!q.mc) return '';
  return '\nŽiaci z hárka Čas s možnosťami:\n' + q.mc.map(function (o, i) { return LETTERS[i] + ') ' + o + (i === q.mok ? '  ✓' : ''); }).join('\n');
}
function headNote_(q) {
  if (!q) return '';
  const v = (q.void ? '\n\n' + VOID_TEXT[q.void] : '') + (q.rel ? '\n\nU: úľava pre žiakov z hárka Čas' : '') + (q.last ? '\nP: posledná otázka' : '');
  if (q.num) return q.q + '\n\nČíselná. Správne: ' + numText_(q) + v;
  if (q.text) return q.q + '\n\nNa dopísanie. Správne: ' + accText_(q) + mcText_(q) + v;
  return q.q + '\n\n' + q.opts.map(function (o, i) { return LETTERS[i] + ') ' + o + (i === q.ok ? '  ✓' : ''); }).join('\n') + (q.any ? '\nSprávna je každá možnosť.' : '') + v;
}
// Body a percentá: body / počet otázok žiaka, za prvý odchod mínus LEAVE_PENALTY (najmenej 0).
// Odpoveď na kontrolu je za 0 bodov, kým ju učiteľ neuzná. Číselná otázka môže dať časť bodu (na stotiny).
// Anulovaná otázka bez započítania sa vynechá aj z počtu otázok (body „x/n“ majú menšie n).
// rel = žiak má úľavu (relOf_): otázky s úľavou, ktoré mu znižujú výsledok, sa vynechajú tiež (drop = ich kľúče).
function scoreOf_(pack, keys, ans, leaves, rel) {
  let ok = 0;
  const pts = {};
  keys = keys.filter(function (k) { return !voidSkip(pack.q[k]); });
  keys.forEach(function (k) { pts[k] = ansPts(pack.q[k], ans[k]); });
  const drop = rel ? relDrop(pack, keys, pts) : [];
  if (drop.length) keys = keys.filter(function (k) { return drop.indexOf(k) < 0; });
  keys.forEach(function (k) { ok += pts[k]; });
  ok = Math.round(ok * 100) / 100;
  const p = keys.length ? ok / keys.length : 0;
  return { ok: ok, n: keys.length, pct: Math.max(0, p - (leaves > 0 ? LEAVE_PENALTY : 0)), drop: drop };
}
// Bunka a poznámka otázky v hárku výsledkov, pri otázke vynechanej pre úľavu so značkou.
function cellOf_(q, a, ended, sc, k) { return cellFor_(q, a, ended) + (sc.drop.indexOf(k) >= 0 ? REL_MARK : ''); }
function noteOf_(q, a, sc, k) { return noteFor_(q, a) + (sc.drop.indexOf(k) >= 0 ? REL_NOTE : ''); }
function appendResult_(sh, vals, cells, notes) {
  const t = tableOf_(sh, '', true), row = t.head.map(function () { return ''; }), nrow = row.slice();
  Object.keys(vals).forEach(function (k) { const i = t.col(k); if (i >= 0) row[i] = vals[k]; });
  const first = t.need('body') + 1;
  (cells || []).forEach(function (v, i) { if (first + i < row.length) row[first + i] = v; });
  (notes || []).forEach(function (v, i) { if (first + i < row.length) nrow[first + i] = v; });
  const r = sh.getLastRow() + 1;
  if (r > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 50);
  const rng = sh.getRange(r, 1, 1, row.length);
  sh.getRange(r, t.need('body') + 1).setNumberFormat('@');
  rng.setValues([row]);
  if (notes && notes.length) rng.setNotes([nrow]);
  placeSorted_(sh, r, t.need('ziak'), row[t.need('ziak')]);
}
// Poradie riadkov výsledkov: abecedne podľa mena (ako v zozname žiakov), učiteľ na konci. Ďalší pokus toho istého žiaka ide pod predošlý.
function resCmp_(a, b) {
  const ta = normName(a) === normName(TEACHER) ? 1 : 0, tb = normName(b) === normName(TEACHER) ? 1 : 0;
  if (ta !== tb) return ta - tb;
  return String(a).localeCompare(String(b), 'sk') || (normName(a) < normName(b) ? -1 : normName(a) > normName(b) ? 1 : 0);
}
// Práve pridaný riadok r sa presunie na svoje miesto v abecede (celý riadok aj s poznámkami a formátom).
function placeSorted_(sh, r, cN, name) {
  if (r <= 2) return;
  const me = s_(name), names = sh.getRange(2, cN + 1, r - 2, 1).getValues();
  for (let i = 0; i < names.length; i++) {
    const n = s_(names[i][0]);
    if (n && resCmp_(me, n) < 0) { sh.moveRows(sh.getRange(r + ':' + r), i + 2); return; }
  }
}
// Čas odovzdania ako text presne tak, ako ho ukazuje tabuľka. Hodnota z getValues() je Date a pri prevode na text
// sa môže posunúť o časové pásmo projektu skriptu (napr. pacifický čas), preto sa číta zobrazená hodnota bunky.
function sentCol_(sh, c, n) {
  if (c < 0 || !n) return [];
  return sh.getRange(2, c + 1, n, 1).getDisplayValues().map(function (r) { return r[0]; });
}
function sentText_(disp, raw) {
  const p2 = function (x) { return ('0' + x).slice(-2); }, d = String(disp || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/.exec(d);
  if (m) return m[1] + '-' + p2(m[2]) + '-' + p2(m[3]) + ' ' + p2(m[4]) + ':' + m[5];
  m = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})\s+(\d{1,2}):(\d{2})/.exec(d);
  if (m) return m[3] + '-' + p2(m[2]) + '-' + p2(m[1]) + ' ' + p2(m[4]) + ':' + m[5];
  return s_(raw);
}
// Riadky výsledkov. Neprítomný žiak má riadok s textom „neprítomný“ namiesto percent; učiteľ má riadok s menom Učiteľ.
function readResults_(test) {
  const sh = resultsGet_(test.id);
  if (!sh) return [];
  const t = tableOf_(sh), cN = t.need('ziak'), cS = t.col('odoslane'), cO = t.col('odpovede'), cF = t.col('priznak'), cR = t.need('vysledok'), cG = t.col('skupina'), cL = t.col('odchody'), cB = t.col('body');
  const sentD = sentCol_(sh, cS, t.rows.length), ex = readExtra_();
  const out = [];
  t.rows.forEach(function (row, ri) {
    if (!s_(row[cN])) return;
    const g = cG >= 0 ? s_(row[cG]).toUpperCase() : '';
    let ans = {}; try { ans = JSON.parse(String(row[cO]) || '{}') || {}; } catch (e) { ans = {}; }
    const rv = row[cR];
    out.push({ row: ri + 2, pupilId: pupilKey_(test.cls, row[cN]), name: s_(row[cN]), sent: sentText_(sentD[ri], row[cS]), group: g, keys: groupKeys_(test, g), leaves: cL >= 0 ? num_(row[cL]) || 0 : 0,
      ans: ans, pct: typeof rv === 'number' ? rv : null, points: cB >= 0 ? s_(row[cB]) : '', ended: cF >= 0 && /ukončený po druhom odchode|test ukončil učiteľ|test ukončený/.test(s_(row[cF])), flag: cF >= 0 ? s_(row[cF]) : '',
      absent: typeof rv !== 'number' && normName(rv) === normName(ABSENT), teacher: normName(row[cN]) === normName(TEACHER), rel: relOf_(row[cN], ex) });
  });
  return out;
}
// Zmaže výsledky (nie „neprítomný“) daného žiaka: pred novým odovzdaním testu, ktorý mu učiteľ po odovzdaní znova otvoril.
function deletePupilRows_(sh, label) {
  if (!sh || sh.getLastRow() < 2) return;
  const t = tableOf_(sh), cN = t.need('ziak'), cR = t.need('vysledok');
  for (let i = t.rows.length - 1; i >= 0; i--) {
    const v = t.rows[i][cR];
    if (normName(t.rows[i][cN]) === normName(label) && !(typeof v !== 'number' && normName(v) === normName(ABSENT))) sh.deleteRow(i + 2);
  }
}
// Zmaže riadky „neprítomný“ daného žiaka (prišiel neskôr alebo učiteľ označenie zrušil).
function clearAbsentRows_(test, label) {
  const sh = resultsGet_(test.id);
  if (!sh || sh.getLastRow() < 2) return;
  const t = tableOf_(sh), cN = t.need('ziak'), cR = t.need('vysledok');
  for (let i = t.rows.length - 1; i >= 0; i--) {
    const v = t.rows[i][cR];
    if (normName(t.rows[i][cN]) === normName(label) && typeof v !== 'number' && normName(v) === normName(ABSENT)) sh.deleteRow(i + 2);
  }
}
function teacherId_(test) { return pupilKey_(test.cls, TEACHER); }
// Žiaci, ktorí píšu túto písomku: aktívni žiaci triedy, pri náhradnom termíne len tí zo stĺpca „žiaci“.
function classPupils_(test) {
  const only = test.only && test.only.length ? test.only.map(normName) : null;
  return readPupils_(test.alt).filter(function (p) { return sameCls_(p.cls, test.cls) && p.active && (!only || only.indexOf(normName(p.label)) >= 0); });
}
// Kto sa prihlasuje: žiak zo zoznamu triedy alebo učiteľ (na vyskúšanie, nepočíta sa do priemeru).
function player_(test, pupilId) {
  if (pupilId === teacherId_(test)) return { id: pupilId, label: TEACHER, teacher: true, group: '' };
  const me = classPupils_(test).filter(function (p) { return p.id === pupilId; })[0];
  if (!me) fail_('not_in_class');
  return { id: me.id, label: me.label, group: me.group };
}
// Skupina v teste so skupinami: zo stĺpca Skupina; učiteľ a žiak bez skupiny píšu A.
function groupFor_(test, me) { return test.groups ? (me.group === 'B' ? 'B' : 'A') : ''; }

/* ---------- priebežne uložené odpovede (vyrovnávacia pamäť, 6 hodín) ---------- */
// Žiak ukladá odpovede počas testu; pri výmene zariadenia (odomknutí) pokračuje s nimi a učiteľ v prehľade vidí, koľko má hotovo.
function progKey_(testId, pupilId) { return 'G1_' + testId + '_' + Utilities.base64EncodeWebSafe(Utilities.newBlob(pupilId).getBytes()).replace(/=+$/, '').slice(0, 180); }
function progGet_(testId, pupilId) { try { return JSON.parse(cache_().get(progKey_(testId, pupilId)) || 'null'); } catch (e) { return null; } }
function progPut_(testId, pupilId, p) { try { cache_().put(progKey_(testId, pupilId), JSON.stringify(p), 21600); } catch (e) { /* len záloha */ } }
function progDel_(testId, pupilId) { try { cache_().remove(progKey_(testId, pupilId)); } catch (e) { /* nevadí */ } }
// Odpovede z aplikácie: {kľúč otázky: poradové číslo možnosti v hárku (0 = A) alebo napísaný text} len pre otázky žiakovej skupiny.
// Bez balíka (priebežné ukladanie) sa prijme číslo aj text.
function cleanAns_(ans, keys, pack) {
  const out = {};
  if (!ans || typeof ans !== 'object') return out;
  keys.forEach(function (k) {
    const a = ans[k], q = pack && pack.q[k];
    if (typeof a === 'string') {
      if (q && !q.text && !q.num) return;
      const s = a.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, !q || q.min ? TEXT_LONG : TEXT_MAX);
      if (s) out[k] = s;
      return;
    }
    if (q && (q.num || (q.text && !q.mc))) return;
    const n = q ? (q.text ? q.mc.length : q.opts.length) : LETTERS.length;
    if (typeof a === 'number' && a >= 0 && a < LETTERS.length && Math.floor(a) === a && a < n) out[k] = a;
  });
  return out;
}

/* ---------- žiak (verejné, bez kľúča) ---------- */
function pupilInit_(req) {
  const test = testCached_(String(req.t || ''));
  if (!test) fail_('no_test');
  const L = logins_(test.id);
  const names = classPupils_(test)
    .map(function (p) { const e = L.p[p.id]; return { id: p.id, label: p.label, done: !!(e && e.done) }; })
    .sort(function (a, b) { return a.label.localeCompare(b.label, 'sk'); });
  const tid = teacherId_(test), te = L.p[tid];
  names.push({ id: tid, label: TEACHER, done: !!(te && te.done), teacher: true });
  return { v: VERSION, id: test.id, cls: test.cls, state: test.state, total: test.total, n: test.keysA.length || test.keys.length, groups: test.groups, penalty: LEAVE_PENALTY,
    title: test.title, names: names };
}
function pupilLogin_(req) {
  const testId = String(req.t || ''), device = String(req.d || '').slice(0, 32);
  const test = testCached_(testId);
  if (!test) fail_('no_test');
  if (test.state === 'ready') fail_('not_started');
  if (test.state !== 'open') fail_('closed');
  const me = player_(test, String(req.p || ''));
  let wasAbsent = false;
  withLock_(function () {
    const L = logins_(testId), e = L.p[me.id];
    if (e && e.done) fail_('done');
    if (e && e.d !== device) {
      L.f.push({ p: me.id, t: now_('HH:mm:ss'), k: 'pokus o prihlásenie z iného zariadenia' });
      saveLogins_(testId, L);
      fail_('taken');
    }
    if (!e) {
      L.p[me.id] = { d: device, t: now_('HH:mm:ss'), n: me.label };
      if (L.a && L.a[me.id]) { delete L.a[me.id]; wasAbsent = true; }
      saveLogins_(testId, L);
    }
    if (wasAbsent) clearAbsentRows_(test, me.label);
    const S = starts_(testId);
    if (resume_(S[me.id])) saveStarts_(testId, S);
  });
  const group = groupFor_(test, me), keys = groupKeys_(test, group), pack = loadPack_(testId);
  // Ak už žiak začal (napr. na inom zariadení pred odomknutím), pokračuje so zvyšným časom a s uloženými odpoveďami.
  const st = starts_(testId)[me.id], prog = progGet_(testId, me.id);
  const total = st && st.tot ? st.tot : pupilTotal_(test, me.label);
  const out = { ok: true, pid: me.id, name: me.label, group: group, total: total, penalty: LEAVE_PENALTY, shuffle: test.shuffle, keys: keys, qs: publicQs_(pack, keys, pupilMc_(st, me.label)), begun: !!st,
    dys: pupilDys_(me.label) ? 1 : 0 };
  if (st) { out.left = leftOf_(st, test); out.ad = st.ad || 0; out.leaves = st.pen || 0; out.lock = st.lk ? 1 : 0; out.end = st.end ? 1 : 0; out.ep = epOf_(st); }
  if (prog) { out.ans = cleanAns_(prog.ans, keys, pack); out.marks = (prog.mk || []).filter(function (k) { return keys.indexOf(k) >= 0; }); }
  return out;
}
// Žiak ťukol na Začať: od tejto chvíle beží jeho celkový čas (na serveri, aby ho obnovenie stránky ani iné zariadenie nevrátilo).
function pupilBegin_(req) {
  const testId = String(req.t || ''), pupilId = String(req.p || ''), device = String(req.d || '').slice(0, 32);
  const test = testCached_(testId);
  if (!test) fail_('no_test');
  return withLock_(function () {
    const e = logins_(testId).p[pupilId];
    if (!e || e.d !== device) fail_('not_logged');
    if (e.done) fail_('done');
    const S = starts_(testId);
    // celkový čas žiaka sa zafixuje pri štarte, neskoršia zmena hárka Čas ho už nemení
    // aj či má otázky s dopisovaním ako možnosti (mc), aby po odomknutí na inom zariadení dostal tie isté
    if (!S[pupilId]) { S[pupilId] = { s: Date.now(), pen: 0, tot: pupilTotal_(test, e.n), mc: pupilDys_(e.n) ? 1 : 0 }; saveStarts_(testId, S); }
    else if (resume_(S[pupilId])) saveStarts_(testId, S);
    const st = S[pupilId], total = st.tot || test.total;
    return { ok: true, left: leftOf_(st, test), ad: st.ad || 0, total: total, leaves: st.pen || 0, lock: st.lk ? 1 : 0, ep: epOf_(st) };
  });
}
// Priebežné uloženie odpovedí počas písania (len vyrovnávacia pamäť, do tabuľky sa píše až pri odovzdaní).
function pupilSave_(req) {
  const testId = String(req.t || ''), pupilId = String(req.p || ''), device = String(req.d || '').slice(0, 32);
  const e = logins_(testId).p[pupilId];
  if (!e || e.d !== device) fail_('not_logged');
  if (e.done) return { ok: true };
  const ans = cleanAns_(req.ans, Object.keys(req.ans || {}).slice(0, 200), null);
  const mk = [].concat(req.mk || []).map(String).filter(function (k) { return k.length < 40; }).slice(0, 200);
  progPut_(testId, pupilId, { ans: ans, mk: mk, n: Object.keys(ans).length, at: now_('HH:mm:ss') });
  // zostávajúci čas: žiak sa tak dozvie o čase, ktorý mu učiteľ pridal
  const test = testCached_(testId), st = test ? starts_(testId)[pupilId] : null;
  return st ? { ok: true, left: leftOf_(st, test), ad: st.ad || 0, end: st.end ? 1 : 0 } : { ok: true };
}
// Starší tvar (aplikácia do verzie 1.9 v pamäti prehliadača): odchod so strhnutím. leave = poradie odchodu.
function pupilEvent_(req) {
  const testId = String(req.t || ''), pupilId = String(req.p || ''), device = String(req.d || '').slice(0, 32);
  withLock_(function () {
    const L = logins_(testId), e = L.p[pupilId];
    if (!e || e.d !== device) return;
    L.f.push({ p: pupilId, t: now_('HH:mm:ss'), k: String(req.what || '').slice(0, 80) });
    saveLogins_(testId, L);
    const n = Math.min(9, Math.max(0, parseInt(req.leave, 10) || 0));
    if (n) {
      const S = starts_(testId);
      if (S[pupilId] && (S[pupilId].pen || 0) < n) { S[pupilId].pen = n; saveStarts_(testId, S); }
    }
  });
  return { ok: true };
}
// Žiak je mimo testu. ph: start = práve odišiel (učiteľ ho v prehľade vidí ako „mimo testu“), back = vrátil sa sám do pár sekúnd,
// lock = bol preč dlhšie: zamkne sa a čas sa mu zastaví od chvíle odchodu (ms = ako dlho bol preč). ep = poradové číslo výpadku.
// Odpoveď: lock = či je zamknutý, end = test mu učiteľ ukončil, left = zostávajúci čas, leaves = strhnutia.
const AWAY_WHY = { tab: 'iná karta alebo aplikácia', win: 'iné okno', small: 'zmenšené okno', reload: 'zatvorená alebo obnovená stránka' };
function pupilAway_(req) {
  const testId = String(req.t || ''), pupilId = String(req.p || ''), device = String(req.d || '').slice(0, 32);
  const test = testCached_(testId);
  if (!test) fail_('no_test');
  const ph = String(req.ph || ''), ep = Math.max(0, parseInt(req.ep, 10) || 0), ms = Math.min(6 * 3600000, Math.max(0, parseInt(req.ms, 10) || 0));
  const why = AWAY_WHY[req.why] || AWAY_WHY.tab;
  if (ph === 'lock' && req.ans) { const ans = cleanAns_(req.ans, Object.keys(req.ans || {}).slice(0, 200), null), mk = [].concat(req.mk || []).map(String).filter(function (k) { return k.length < 40; }).slice(0, 200); progPut_(testId, pupilId, { ans: ans, mk: mk, n: Object.keys(ans).length, at: now_('HH:mm:ss') }); }
  return withLock_(function () {
    const L = logins_(testId), e = L.p[pupilId];
    if (!e || e.d !== device) fail_('not_logged');
    const S = starts_(testId), st = S[pupilId];
    if (!st || e.done) return { ok: true, lock: 0, done: e.done ? 1 : 0 };
    const now = Date.now(), res = function () { return { ok: true, lock: st.lk ? 1 : 0, end: st.end ? 1 : 0, left: leftOf_(st, test), ad: st.ad || 0, leaves: st.pen || 0 }; };
    if (st.end) return res();
    if (ph === 'start') {
      if (!st.lk && ep > (st.re || 0) && ep >= (st.ae || 0)) { st.aw = now; st.ae = ep; st.aww = why; saveStarts_(testId, S); }
      return res();
    }
    if (ph === 'back') {
      if (st.ae === ep && st.aw) st.aw = 0;
      if (ms >= 1000 && ep > (st.re || 0)) st.sh = (st.sh || 0) + 1;
      saveStarts_(testId, S);
      return res();
    }
    if (ph === 'lock') {
      // učiteľ ho medzitým už vrátil (videl ho mimo testu) alebo je už zamknutý (obnovená stránka)
      if (ep && ep <= (st.re || 0)) { if (st.ae === ep) { st.aw = 0; saveStarts_(testId, S); } return res(); }
      if (st.lk) return res();
      st.lk = Math.max(now - ms, st.rt || 0, st.s);   // čas stojí od odchodu, nie skôr než od posledného vrátenia
      st.lw = why; st.le = Math.max(ep, st.le || 0); st.nl = (st.nl || 0) + 1; st.aw = 0;
      saveStarts_(testId, S);
      L.f.push({ p: pupilId, t: hms_(st.lk), k: 'vypadol z testu – ' + why });
      saveLogins_(testId, L);
      return res();
    }
    fail_('bad_request');
  });
}
// Učiteľ alebo dozor vráti zamknutého (alebo práve neprítomného) žiaka do testu: m = ok (bez trestu), pen (so strhnutím), end (ukončí a odovzdá).
function tReturn_(req) {
  const testId = String(req.t || ''), pid = String(req.p || ''), m = String(req.m || 'ok');
  const test = testCached_(testId);
  if (!test) fail_('no_test');
  let device = '';
  withLock_(function () {
    const L = logins_(testId), e = L.p[pid], S = starts_(testId), st = S[pid];
    if (!e || e.done || !st) return;
    const now = Date.now(), from = st.lk || st.aw || 0;
    if (m === 'end') {
      if (st.lk) { st.pz = (st.pz || 0) + now - st.lk; st.lk = 0; }
      st.end = 1; st.aw = 0; device = e.d;
      L.f.push({ p: pid, t: hms_(now), k: 'test ukončil učiteľ' });
    } else {
      if (!from) return;
      st.pz = (st.pz || 0) + Math.max(0, now - from); st.lk = 0;
      st.re = Math.max(st.re || 0, st.le || 0, st.aw ? st.ae || 0 : 0); st.aw = 0; st.rt = now;
      if (m === 'pen') st.pen = Math.max(1, st.pen || 0);
      L.f.push({ p: pid, t: hms_(now), k: m === 'pen' ? 'vrátený so strhnutím −' + Math.round(LEAVE_PENALTY * 100) + ' %' : 'vrátený učiteľom' });
    }
    saveStarts_(testId, S); saveLogins_(testId, L);
  });
  // Ukončený test sa hneď odovzdá s odpoveďami, ktoré má server (žiak bol zamknutý, takže sú aktuálne).
  if (device) { const prog = progGet_(testId, pid); submitCore_(test, pid, device, prog ? prog.ans : {}, 0, true); }
  return { ok: true };
}
// Učiteľ alebo dozor pridá čas: p = žiak, alebo p = '*' všetkým, ktorí práve píšu (začali, neodovzdali, test im neukončil).
// Každé volanie pridá ADD_MIN minút, dá sa opakovať. Žiak sa to dozvie pri najbližšom spojení so serverom (najneskôr do pol minúty).
// Jednému žiakovi, ktorý už odovzdal (aj keď mu test ukončil učiteľ), sa test znova otvorí: odpovede z hárka výsledkov,
// zvyšný čas z chvíle odovzdania (najmenej 0) + ADD_MIN. Čas stojí, kým sa žiak do testu nevráti.
function tAddTime_(req) {
  const testId = String(req.t || ''), pid = String(req.p || '');
  const test = testCached_(testId);
  if (!test) fail_('no_test');
  if (test.state !== 'open') fail_('closed');
  const e0 = pid !== '*' ? logins_(testId).p[pid] : null;
  const last = e0 && e0.done ? readResults_(test).filter(function (r) { return r.pupilId === pid.split('#')[0] && !r.absent; }).pop() : null;
  let n = 0;
  withLock_(function () {
    const L = logins_(testId), S = starts_(testId), now = Date.now();
    let reopened = false;
    Object.keys(S).forEach(function (id) {
      if (pid !== '*' && id !== pid) return;
      const e = L.p[id], st = S[id];
      if (!e) return;
      if (e.done || st.end) {
        if (pid === '*' || !e.done) return;   // všetkým: len tí, čo píšu; ukončený, ale ešte neodovzdaný sa práve odovzdáva
        st.rw = st.sub || now; st.end = 0; st.lk = 0; st.aw = 0; st.ro = (st.ro || 0) + 1;
        const left = leftOf_(st, test);
        if (left < 0) st.pz = (st.pz || 0) - left;   // odovzdal po čase: začne od nuly
        L.p[id] = { d: e.d, t: e.t, n: e.n };
        L.f.push({ p: id, t: hms_(now), k: 'test znova otvorený (pridaný čas)' });
        reopened = true;
      }
      st.ad = (st.ad || 0) + ADD_MIN; n++;
    });
    if (n) saveStarts_(testId, S);
    if (reopened) {
      saveLogins_(testId, L);
      const ans = last ? last.ans : {};
      progPut_(testId, pid, { ans: ans, mk: [], n: Object.keys(ans).length, at: now_('HH:mm:ss') });
    }
  });
  if (!n && pid !== '*') fail_('not_writing');
  return { ok: true, n: n, min: ADD_MIN };
}
function pupilSubmit_(req) {
  const testId = String(req.t || ''), pupilId = String(req.p || ''), device = String(req.d || '').slice(0, 32);
  const test = testCached_(testId);
  if (!test) fail_('no_test');
  const L0 = logins_(testId), e0 = L0.p[pupilId];
  if (!e0 || e0.d !== device) fail_('not_logged');
  if (e0.done) return { ok: true, already: true };
  const st0 = starts_(testId)[pupilId];
  return submitCore_(test, pupilId, device, req.ans, parseInt(req.leaves, 10) || 0, !!req.ended || !!(st0 && st0.end));
}
function submitCore_(test, pupilId, device, rawAns, reqLeaves, ended) {
  const testId = test.id;
  const me = player_(test, pupilId), group = groupFor_(test, me);
  const keys = groupKeys_(test, group), pack = loadPack_(testId), ans = cleanAns_(rawAns, keys, pack);
  const st = starts_(testId)[pupilId] || null;
  const leaves = Math.max(Math.min(9, reqLeaves || 0), st ? st.pen || 0 : 0);
  const sc = scoreOf_(pack, keys, ans, leaves, relOf_(me.label)), miss = [];
  const cells = test.keys.map(function (k) {
    if (keys.indexOf(k) < 0) return '';
    if (ans[k] === undefined) miss.push(keys.indexOf(k) + 1);
    return cellOf_(pack.q[k], ans[k], ended, sc, k);
  });
  const notes = test.keys.map(function (k) { return keys.indexOf(k) < 0 ? '' : noteOf_(pack.q[k], ans[k], sc, k); });
  withLock_(function () {
    const L = logins_(testId), e = L.p[pupilId];
    if (e && e.done) return;
    const sh = resultsSheet_(test, pack);
    const flags = L.f.filter(function (x) { return x.p === pupilId && x.k.indexOf('odchod') !== 0; }).map(function (x) { return x.k + ' ' + x.t; });
    if (st && st.sh) flags.push('krátko mimo testu (vrátil sa sám): ' + st.sh + '×');
    if (st && st.ad) flags.push('pridaný čas +' + st.ad + ' min');
    if (st && st.ro) flags.push('pokračoval po odovzdaní');
    if (leaves > 0) flags.push('strhnuté za odchod −' + Math.round(LEAVE_PENALTY * 100) + ' %');
    if (ended && !(st && st.end)) flags.push('test ukončený');
    const over = st ? -leftOf_(st, test) : 0;
    if (st && over > GRACE_MS) flags.push('odovzdané po čase (+' + Math.round(over / 60000) + ' min)');
    if (miss.length) flags.push((ended ? 'nedokončené: ' : 'bez odpovede: ') + miss.length + '×');
    if (st && st.ro) deletePupilRows_(sh, me.label);   // pokračovanie toho istého pokusu: predošlý riadok nahradí nový
    appendResult_(sh, { odoslane: now_(), ziak: me.label, skupina: group, vysledok: sc.pct, body: ptsFmt(sc.ok) + '/' + sc.n, odchody: leaves, odpovede: JSON.stringify(ans), priznak: flags.join('; ') }, cells, notes);
    L.p[pupilId] = { d: device, t: e ? e.t : now_('HH:mm:ss'), n: me.label, done: 1 };
    saveLogins_(testId, L);
    const S = starts_(testId);
    if (S[pupilId]) { S[pupilId].sub = Date.now(); S[pupilId].rw = 0; saveStarts_(testId, S); }
  });
  progDel_(testId, pupilId);
  return { ok: true };
}
// Stav testu; so žiakom (p, d) aj jeho stav: zamknutý, ukončený, odovzdaný, zostávajúci čas.
function pupilState_(req) {
  const test = testCached_(String(req.t || ''));
  if (!test) fail_('no_test');
  const out = { state: test.state };
  if (req.p) {
    const pid = String(req.p), e = logins_(test.id).p[pid], st = starts_(test.id)[pid];
    if (e && e.d === String(req.d || '').slice(0, 32)) out.me = { done: e.done ? 1 : 0, lock: st && st.lk ? 1 : 0, end: st && st.end ? 1 : 0, left: st ? leftOf_(st, test) : null, ad: st ? st.ad || 0 : 0, leaves: st ? st.pen || 0 : 0 };
    else out.me = { gone: 1 };
  }
  return out;
}
// Po uzavretí testu: výsledok žiaka, pri nastavení „odpovede“ aj jeho odpovede so správnymi.
function pupilResult_(req) {
  const testId = String(req.t || ''), pupilId = String(req.p || ''), device = String(req.d || '').slice(0, 32);
  const test = testCached_(testId);
  if (!test) fail_('no_test');
  if (test.state !== 'closed') fail_('not_closed');
  const left = reviewLeft_(test);
  if (!left) fail_('review_over');
  const e = logins_(testId).p[pupilId];
  if (!e || e.d !== device) fail_('not_logged');
  const mine = readResults_(test).filter(function (r) { return r.pupilId === pupilId.split('#')[0] && !r.absent; }).pop();
  if (!mine) fail_('no_result');
  const pack = loadPack_(testId), sc = scoreOf_(pack, mine.keys, mine.ans, mine.leaves, mine.rel);
  const out = { name: mine.name, cls: test.cls, title: test.title, sent: mine.sent, group: mine.group, ok: sc.ok, n: sc.n, pct: sc.pct, leaves: mine.leaves, penalty: LEAVE_PENALTY,
    ended: mine.ended, reveal: test.reveal, left: left, dys: pupilDys_(mine.name) ? 1 : 0 };
  if (test.reveal === 'all') {
    out.keys = mine.keys; out.ans = mine.ans; out.qs = {}; out.st = {}; out.pts = {};
    const mc = pupilMc_(starts_(testId)[pupilId], mine.name);
    mine.keys.forEach(function (k) {
      const q = pack.q[k]; if (!q) return;
      out.pts[k] = ansPts(q, mine.ans[k]);
      if (q.num) { out.qs[k] = { q: q.q, opts: [], text: 1, num: 1, ok: numText_(q), img: q.img || '' }; out.st[k] = gradeAns(q, mine.ans[k]); return; }
      const a = mine.ans[k];
      // otázka s dopisovaním, ktorú žiak mal s možnosťami (vybral možnosť, alebo neodpovedal a píše s možnosťami)
      if (q.text && q.mc && (typeof a === 'number' || (a === undefined && mc))) out.qs[k] = { q: q.q, opts: q.mc, img: q.img || '', ok: q.mok };
      else out.qs[k] = q.text ? { q: q.q, opts: [], text: 1, acc: ansAccepted(q), img: q.img || '' } : { q: q.q, opts: q.opts, img: q.img || '', ok: q.ok };
      // prázdny stĺpec Správna (od 1.18): žiak vidí „uznáva sa každá odpoveď“
      if (q.any) { out.qs[k].any = 1; if (q.min) out.qs[k].min = q.min; }
      out.st[k] = gradeAns(q, a);
    });
    // anulované otázky: žiak vidí, že za ňu má plný bod, alebo že sa nepočíta
    mine.keys.forEach(function (k) { const q = pack.q[k]; if (q && q.void && out.qs[k]) out.qs[k].void = q.void; });
    // úľava: žiak vidí len „nezapočítava sa“, bez dôvodu
    sc.drop.forEach(function (k) { if (out.qs[k]) out.qs[k].void = 'rel'; });
  }
  return out;
}

/* ---------- usporiadanie hárkov výsledkov a premenovanie starých id (pred 1.3: 9A-261025-1949 -> 9A_10-25_19:49) ---------- */
// Zoradí hárky výsledkov hneď za hárok Testy: najnovší test vľavo.
function organizeResults_() {
  const tests = ss_().getSheetByName(SH.tests);
  if (!tests) return;
  const t = testsTable_(), cI = t.need('id testu'), active = ss_().getActiveSheet();
  // riadky v hárku Testy idú podľa času vytvorenia; najstarší sa presúva prvý, každý ďalší sa vloží pred neho
  t.rows.forEach(function (r) {
    const id = s_(r[cI]), sh = id ? resultsGet_(id) : null;
    if (!sh) return;
    const ti = tests.getIndex(), si = sh.getIndex();
    ss_().setActiveSheet(sh);
    ss_().moveActiveSheet(si < ti ? ti : ti + 1);
  });
  if (active) try { ss_().setActiveSheet(active); } catch (e) { /* nevadí */ }
}
function organizeResults() { withLock_(function () { renameOldIds_(); organizeResults_(); }); setOwnProp_('RESORD', '1'); }
// Staré id ostávajú ako prezývky: odkazy, QR kódy a odkazy pre dozor so starým id fungujú ďalej.
function aliases_() { try { return JSON.parse(ownProp_('ALIAS') || '{}') || {}; } catch (e) { return {}; } }
function renameOldIds_() {
  const t = testsTable_(), cI = t.need('id testu'), al = aliases_(), map = {};
  const ids = t.rows.map(function (r) { return s_(r[cI]); });
  ids.forEach(function (id, i) {
    const m = /^([0-9A-Za-z]*)-\d\d(\d\d)(\d\d)-(\d\d)(\d\d)([a-z]?)$/.exec(id);
    if (!m) return;
    let nid = (m[1] || 'test') + '_' + m[2] + '-' + m[3] + '_' + m[4] + ':' + m[5] + m[6];
    for (let k = 97; ids.indexOf(nid) >= 0 || ss_().getSheetByName(resultsName_(nid)); k++) nid = nid.replace(/[a-z]?$/, String.fromCharCode(k));
    map[id] = nid; ids[i] = nid;
  });
  const olds = Object.keys(map);
  if (!olds.length) return;
  // hárok Testy
  t.sheet.getRange(2, cI + 1, ids.length, 1).setNumberFormat('@').setValues(ids.map(function (x) { return [x]; }));
  // hárky výsledkov
  olds.forEach(function (o) {
    const sh = ss_().getSheetByName(resultsName_(o)) || ss_().getSheetByName(oldResultsName_(o));
    if (sh) sh.setName(resultsName_(map[o]));
  });
  // balíky testov
  const pk = ss_().getSheetByName(SH.packs);
  if (pk && pk.getLastRow() > 1) {
    const rng = pk.getRange(2, 1, pk.getLastRow() - 1, 1), v = rng.getValues();
    rng.setNumberFormat('@').setValues(v.map(function (r) { const o = s_(r[0]); return [map[o] || o]; }));
  }
  // prihlásenia a začiatky písania
  const all = props_().getProperties();
  Object.keys(all).forEach(function (k) {
    const m = /^([LS]1_)(.+)$/.exec(k);
    if (m && map[m[2]]) { props_().setProperty(m[1] + map[m[2]], all[k]); props_().deleteProperty(k); }
  });
  olds.forEach(function (o) { al[o] = map[o]; forgetTest_(o); });
  Object.keys(al).forEach(function (o) { if (map[al[o]]) al[o] = map[al[o]]; });
  setOwnProp_('ALIAS', JSON.stringify(al));
}

/* ---------- písomky žiakov ako PDF na Disk ---------- */
const EXPORT_DIR = 'Písomky – žiaci';
function exportFolder_(testId) {
  const it = DriveApp.getFileById(ss_().getId()).getParents(), root = it.hasNext() ? it.next() : DriveApp.getRootFolder();
  const sub = function (parent, name) { const f = parent.getFoldersByName(name); return f.hasNext() ? f.next() : parent.createFolder(name); };
  return sub(sub(root, EXPORT_DIR), testId);
}
// Obrázok otázky vložený priamo do PDF (prevod HTML na PDF obrázky z internetu sám nesťahuje). Chyba = bez obrázka.
const IMG_MEMO = {};
function imgData_(url) {
  if (IMG_MEMO[url] !== undefined) return IMG_MEMO[url];
  let out = '';
  try {
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
    const b = r.getBlob(), ct = b.getContentType() || '';
    if (r.getResponseCode() === 200 && /^image\//.test(ct) && b.getBytes().length < 3e6) out = 'data:' + ct + ';base64,' + Utilities.base64Encode(b.getBytes());
  } catch (e) { out = ''; }
  IMG_MEMO[url] = out;
  return out;
}
function h_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
// Písomka jedného žiaka: hlavička s výsledkom, potom každá otázka so všetkými možnosťami; zvolená a správna sú vyznačené.
function pupilSheetHtml_(test, pack, r) {
  const sc = scoreOf_(pack, r.keys, r.ans, r.leaves, r.rel);
  let html = '<html><head><meta charset="utf-8"><style>' +
    'body{font-family:Arial,sans-serif;font-size:11pt;color:#18262a;margin:0}h1{font-size:16pt;margin:0 0 2pt}' +
    '.meta{color:#56666a;font-size:9.5pt;margin-bottom:10pt}.score{font-size:13pt;font-weight:bold;margin:6pt 0 12pt}' +
    '.q{border-top:1px solid #c9d3cd;padding:7pt 0;page-break-inside:avoid}.qt{font-weight:bold;margin-bottom:4pt}' +
    '.tag{font-weight:normal;font-size:9pt;padding:1pt 5pt;border-radius:3pt;margin-left:6pt}.ok{background:#dcefe2;color:#1d6b38}.bad{background:#f7dede;color:#9c2a2a}.none{background:#eee;color:#56666a}.miss{background:#c62828;color:#fff;font-weight:bold}' +
    '.rev{background:#fbefd0;color:#8a5a00}.o{margin:1.5pt 0 1.5pt 10pt}.o.right{color:#1d6b38;font-weight:bold}.o.wrong{color:#9c2a2a;text-decoration:line-through}.o.noans{color:#c62828;font-weight:bold}' +
    '.note{color:#56666a;font-size:9pt;margin-top:10pt}img{max-width:300pt;max-height:180pt;margin:3pt 0}</style></head><body>';
  html += '<h1>' + h_(r.name) + '</h1><div class="meta">' + h_([test.title, 'trieda ' + test.cls, r.group ? 'skupina ' + r.group : '', 'odovzdané ' + r.sent].filter(String).join(' · ')) + '</div>';
  html += '<div class="score">Výsledok: ' + Math.round(sc.pct * 100) + ' % (' + ptsFmt(sc.ok) + ' b z ' + sc.n + ')' +
    (r.leaves > 0 ? ' <span style="font-weight:normal;font-size:10pt">· za odchod z testu −' + Math.round(LEAVE_PENALTY * 100) + ' %</span>' : '') + '</div>';
  r.keys.forEach(function (k, i) {
    const q = pack.q[k]; if (!q) return;
    const a = r.ans[k], st = gradeAns(q, a);
    const tag = { none: '<span class="tag miss">bez odpovede</span>', ok: '<span class="tag ok">správne</span>', bad: '<span class="tag bad">nesprávne</span>',
      review: '<span class="tag rev">na kontrolu</span>', part: '<span class="tag rev">' + ptsFmt(numPts(q, a)) + ' b</span>' }[st] +
      (q.void ? '<span class="tag none">' + (q.void === 'full' ? 'anulovaná – plný bod' : 'anulovaná – nezapočítava sa') + '</span>' : '') +
      (sc.drop.indexOf(k) >= 0 ? '<span class="tag none">nezapočítava sa</span>' : '');
    const img = q.img ? imgData_(q.img) : '';
    html += '<div class="q"><div class="qt">' + (i + 1) + '. ' + h_(q.q) + tag + '</div>' + (img ? '<img src="' + img + '">' : '');
    // bez odpovede výrazne červenou, aby sa nezamenilo so správnou odpoveďou (zelená je len kľúč)
    if (st === 'none') html += '<div class="o noans">✗ Žiak neodpovedal</div>';
    if (q.num) {
      if (st !== 'none') html += '<div class="o ' + (st === 'ok' ? 'right' : st === 'bad' ? 'wrong' : '') + '">Odpoveď žiaka: ' + h_(a) +
        (numParse(a) !== null && numFmt(numParse(a)) !== a ? ' (= ' + h_(numFmt(numParse(a))) + ')' : '') + (st === 'ok' ? ' ✓' : st === 'part' ? ' · ' + ptsFmt(numPts(q, a)) + ' b' : ' ✗') + '</div>';
      if (st !== 'ok') html += '<div class="o right">Správne: ' + h_(numText_(q)) + '</div>';
      html += '</div>';
      return;
    }
    // otázka s dopisovaním, pri ktorej žiak (z hárka Čas) vybral možnosť: ako otázka s možnosťami
    const opts = q.text ? (typeof a === 'number' && q.mc ? q.mc : null) : q.opts, okI = q.text ? q.mok : q.ok;
    if (q.text && !opts) {
      if (st !== 'none') html += '<div class="o ' + (st === 'ok' ? 'right' : st === 'bad' ? 'wrong' : '') + '">Odpoveď žiaka: ' + h_(a) + (st === 'ok' ? ' ✓' : st === 'review' ? ' (na kontrolu)' : q.min ? ' ✗ (' + ansLen(a) + ' znakov)' : ' ✗') + '</div>';
      if (st !== 'ok') html += '<div class="o right">Správne: ' + h_(accText_(q)) + '</div>';
      html += '</div>';
      return;
    }
    // prázdny stĺpec Správna (od 1.18): správna je každá možnosť
    const any = !q.text && q.any;
    opts.forEach(function (o, j) {
      const good = any ? j === a : j === okI;
      const cls = good ? 'right' : j === a ? 'wrong' : '';
      const mark = good && j === a ? ' ✓ (odpoveď žiaka)' : good ? ' ✓ správna' : j === a ? ' ✗ (odpoveď žiaka)' : '';
      html += '<div class="o ' + cls + '">' + LETTERS[j] + ') ' + h_(o) + mark + '</div>';
    });
    if (any && st === 'none') html += '<div class="o right">Správna je každá možnosť</div>';
    html += '</div>';
  });
  html += '<div class="note">Písmená možností sú podľa hárka Otázky; ak sa v teste miešali, žiak ich mohol vidieť v inom poradí.</div></body></html>';
  return html;
}
// Uloží písomku jedného žiaka (riadok hárka výsledkov) ako PDF do priečinka testu. Rovnomenný starší súbor ide do koša.
function tExportPupil_(req) {
  const f = findTest_(String(req.t || ''));
  if (!f) fail_('no_test');
  const test = f.test, pack = loadPack_(test.id), row = parseInt(req.row, 10), want = String(req.n || '');
  // Riadky sa zoraďujú podľa abecedy: kým učiteľ ťukol, mohol pribudnúť výsledok nad týmto žiakom. Platí meno, číslo riadku je len rada.
  const all = readResults_(test).filter(function (x) { return !x.absent; });
  const r = all.filter(function (x) { return x.row === row && (!want || x.name === want); })[0] ||
    (want ? all.filter(function (x) { return x.name === want && (!req.sent || x.sent === String(req.sent)); }).pop() : null);
  if (!r) fail_('no_result');
  const folder = exportFolder_(test.id);
  const name = (test.cls + ' ' + r.name + '.pdf').replace(/[\\/:*?"<>|]/g, '_');
  const old = folder.getFilesByName(name); while (old.hasNext()) old.next().setTrashed(true);
  const pdf = Utilities.newBlob(pupilSheetHtml_(test, pack, r), 'text/html', name).getAs('application/pdf').setName(name);
  const file = folder.createFile(pdf);
  return { url: file.getUrl(), folderUrl: folder.getUrl(), name: name };
}

/* ---------- učiteľ (s kľúčom) a dozor (s kľúčom jedného testu) ---------- */
function tInit_() {
  // Kontrola a doplnenie základných hárkov (aj premenovanie stĺpca Ú na Extra) raz po nasadení novej verzie skriptu,
  // potom len keď niektorý hárok chýba (napr. ho učiteľ zmazal).
  let map = sheetMap_();
  if (ownProp_('BASE') !== VERSION || !sheetByNames_(SH.questions, map) || !sheetByNames_(SH.pupils, map) || !sheetByNames_(SH.extra, map)) {
    ensureBaseSheets_(); setOwnProp_('BASE', VERSION); map = sheetMap_();
  }
  // jednorazovo po aktualizácii na 1.3: premenovanie starších testov a hárkov výsledkov, zoradenie
  if (ownProp_('RESORD') !== '1') { try { withLock_(function () { renameOldIds_(); organizeResults_(); }); setOwnProp_('RESORD', '1'); map = sheetMap_(); } catch (e) { /* skúsi sa znova nabudúce */ } }
  const pupils = readPupils_(), classes = {};
  pupils.filter(function (p) { return p.active; }).forEach(function (p) { (classes[p.cls] = classes[p.cls] || []).push(p.label); });
  const qs = sheetByNames_(SH.questions, map);
  if (!qs) fail_('no_sheet', SH.questions[0]);
  const qt = tableOf_(qs), t = testsTable_(), links = sheetLinks_(t, map, qs, qt);
  const tests = t.rows.map(function (r) { return testObj_(t, r); }).filter(function (x) { return x.id; })
    .map(function (x) { return { id: x.id, created: x.created, started: x.started, cls: x.cls, bank: x.bank, title: x.title, n: (x.groups ? x.keysA : x.keys).length, groups: x.groups, alt: x.alt, total: x.total,
      state: x.arch ? 'archived' : x.state, archived: x.arch ? x.archived.slice(0, 16) : '', note: x.note, src: x.src, only: x.only.length,
      shuffle: x.shuffle, reveal: x.reveal, keysA: x.keysA.length, keysB: x.keysB.length, link: links.tests[x.id] || null }; });
  return { v: VERSION, classes: classes, groups: classGroups_(pupils), penalty: LEAVE_PENALTY, tests: tests, taken: takenNames_(t, map), nameMax: NAME_MAX,
    bank: readBank_(qt), sheetUrl: sticky_('URL', function () { return ss_().getUrl(); }), sheetName: ss_().getName(), ssId: ssId_(), qGid: links.qGid, grades: grades_() };
}
// Odkazy do tabuľky: hárok Otázky (gid) a pri každej písomke prvý riadok jej testu v hárku Otázky (qRow), hárok výsledkov (gid)
// alebo pri archivovanej hárok Archív a prvý riadok písomky v ňom (aGid, aRow).
// map = sheetMap_(), qs = hárok Otázky a tq = jeho tableOf_ (už načítané v tInit_).
function sheetLinks_(t, map, qs, tq) {
  const out = { qGid: null, tests: {} }, ar = map[SH.archive] || null, first = {}, arow = {};
  if (qs) {
    out.qGid = qs.getSheetId();
    try {
      const cT = tq.col(['test']);
      if (cT >= 0) tq.rows.forEach(function (r, i) { const k = normName(r[cT]); if (k && !first[k]) first[k] = i + 2; });
    } catch (e) { /* bez odkazu na riadok */ }
  }
  if (ar && ar.getLastRow() > 1) ar.getRange(2, 1, ar.getLastRow() - 1, 1).getValues().forEach(function (r, i) { const id = s_(r[0]); if (id && !arow[id]) arow[id] = i + 2; });
  const cI = t.col('id testu'), cB = t.col('test z banky'), arGid = ar && Object.keys(arow).length ? ar.getSheetId() : null;
  t.rows.forEach(function (r) {
    const id = s_(r[cI]); if (!id) return;
    const res = map[resultsName_(id)] || (map[oldResultsName_(id)] ? resultsGet_(id) : null);
    out.tests[id] = { qRow: first[normName(r[cB])] || 0, gid: res ? res.getSheetId() : null, aGid: arow[id] && ar ? arGid : null, aRow: arow[id] || 0 };
  });
  return out;
}
// Stupnica známok: od koľkých percent je 1, 2, 3, 4 (menej = 5). Nastavuje učiteľ v aplikácii (Kopírovať známky).
function grades_() {
  try { const g = JSON.parse(ownProp_('GRADES') || 'null'); if (validGrades_(g)) return g; } catch (e) { /* predvolená */ }
  return GRADES_DEF.slice();
}
function validGrades_(g) {
  return Array.isArray(g) && g.length === 4 && g.every(function (x, i) { return typeof x === 'number' && x >= 0 && x <= 100 && Math.floor(x) === x && (i === 0 || x < g[i - 1]); });
}
function tGrades_(req) {
  const g = [].concat(req.g || []).map(Number);
  if (!validGrades_(g)) fail_('bad_grades');
  setOwnProp_('GRADES', JSON.stringify(g));
  return { ok: true, grades: g };
}
// Obsadené názvy písomiek (malými písmenami): id testov, staré id (prezývky) a hárky výsledkov „Res_…“.
// map = sheetMap_() (voliteľne, ak už je načítaný)
function takenNames_(t, map) {
  const out = {}, cI = t.need('id testu'), add = function (x) { x = String(x || '').trim().toLowerCase(); if (x) out[x] = 1; };
  t.rows.forEach(function (r) { add(r[cI]); });
  Object.keys(aliases_()).forEach(add);
  Object.keys(map || sheetMap_()).forEach(function (n) { const m = /^res_(.+)$/i.exec(n); if (m) add(m[1]); });
  return Object.keys(out);
}
// cfg: {cls, bank (názov testu v hárku Otázky), title, total (min), state, shuffle, reveal ('all'|'pct'), only ('all'|'A'|'B' pri triede bez skupín), alt (šachovnica)}
// Otázky si skript prečíta z hárka Otázky sám a uloží ich snímku (balík) k testu.
function tCreateTest_(req) {
  const cfg = req.cfg || {}, cls = String(cfg.cls || '').trim(), name = checkName_(cfg.title);
  if (!cls) fail_('bad_request');
  const bank = readBank_().tests.filter(function (x) { return normName(x.name) === normName(cfg.bank); })[0];
  if (!bank || !bank.qs.length) fail_('no_questions', String(cfg.bank || ''));
  const cg0 = classGroups_(readPupils_())[cls] || { A: 0, B: 0, none: [], alt: { A: 0, B: 0 } };
  // šachovnica: v každom druhom rade sú skupiny prehodené (len pri zasadacom poriadku)
  const alt = !!cfg.alt && !!cg0.seat, cg = alt ? { A: cg0.alt.A || 0, B: cg0.alt.B || 0, none: cg0.none } : cg0;
  const qsA = bank.qs.filter(function (q) { return q.g !== 'B'; }), qsB = bank.qs.filter(function (q) { return q.g !== 'A'; });
  const groups = bank.A > 0 && bank.B > 0 && cg.A > 0 && cg.B > 0;
  let keysA, keysB = [];
  const ks = function (list) { return list.map(function (q) { return q.k; }); };
  if (groups) { keysA = ks(qsA); keysB = ks(qsB); }
  else keysA = ks(cfg.only === 'A' ? qsA : cfg.only === 'B' ? qsB : bank.qs);
  if (!keysA.length) fail_('no_questions', bank.name);
  const pack = { v: 1, bank: bank.name, q: {} };
  bank.qs.forEach(function (q) {
    if (keysA.indexOf(q.k) < 0 && keysB.indexOf(q.k) < 0) return;
    if (q.num) { pack.q[q.k] = { q: q.q, opts: [], ok: null, num: 1, val: q.val, full: q.full, tol: q.tol, fullP: q.fullP, tolP: q.tolP, img: q.img, g: q.g, row: q.row }; return; }
    if (q.text) { pack.q[q.k] = { q: q.q, opts: [], ok: null, text: 1, acc: q.acc, add: [], rej: [], img: q.img, g: q.g, row: q.row }; if (q.mc) { pack.q[q.k].mc = q.mc; pack.q[q.k].mok = q.mok; } return; }
    pack.q[q.k] = { q: q.q, opts: q.opts, ok: q.ok, img: q.img, g: q.g, row: q.row }; });
  // úľava (U), posledná otázka (P), prázdny stĺpec Správna (any) s najmenšou dĺžkou odpovede (min)
  bank.qs.forEach(function (q) { const p = pack.q[q.k]; if (!p) return; if (q.rel) p.rel = 1; if (q.last) p.last = 1; if (q.any) p.any = 1; if (q.min) p.min = q.min; });
  return newTest_({ id: name, cls: cls, bank: bank.name, total: cfg.total, state: cfg.state, keysA: keysA, keysB: keysB, groups: groups,
    only: groups ? '' : cfg.only, shuffle: cfg.shuffle !== false, reveal: cfg.reveal, alt: groups && alt, pupils: [], src: '' }, pack);
}
// Otázky „posledná“ (stĺpec Extra = P) presunie na koniec, ostatné aj tie posledné ostanú vo svojom poradí.
function lastSort_(keys, pack) {
  const last = function (k) { return !!(pack.q[k] && pack.q[k].last); };
  return keys.filter(function (k) { return !last(k); }).concat(keys.filter(last));
}
// Názov písomky (= id): len A–Z, a–z, 0–9, - a _, najviac NAME_MAX znakov.
function checkName_(v) {
  const name = String(v || '').trim();
  if (!name || name.length > NAME_MAX || !NAME_RE.test(name)) fail_('bad_name', name);
  return name;
}
// Zapíše novú písomku do hárka Testy, uloží jej balík a vytvorí hárok výsledkov.
// o: {id, cls, bank, total, state, keysA, keysB, groups, only ('A'|'B'|''), shuffle, reveal, alt, pupils (mená, prázdne = celá trieda), src (z ktorej písomky)}
function newTest_(o, pack) {
  // otázky „posledná“ (P) na koniec zoznamu (poradie v tlači, v PDF žiaka aj bez miešania); žiak ich má na konci aj pri náhodnom poradí
  o.keysA = lastSort_(o.keysA, pack); o.keysB = lastSort_(o.keysB, pack);
  const total = Math.max(1, Math.min(240, Math.round(Number(o.total) || 10)));
  return withLock_(function () {
    const t = testsTable_(), id = o.id;
    // id = názov písomky od učiteľa; musí byť unikátny bez ohľadu na veľké písmená (hárky a priečinky na Disku)
    if (takenNames_(t).indexOf(id.toLowerCase()) >= 0 || ss_().getSheetByName(oldResultsName_(id))) fail_('name_taken', id);
    const row = t.head.map(function () { return ''; });
    const put = function (p, v) { const i = t.col(p); if (i >= 0) row[i] = v; };
    const created = now_('yyyy-MM-dd HH:mm'), started = o.state === 'ready' ? '' : created;
    put('id testu', id); put('vytvoreny', created); put('spusteny', started); put('trieda', o.cls); put('test z banky', o.bank);
    put('nazov', id); put('stav', o.state === 'ready' ? STATE.ready : STATE.open); put('celkovy cas', total);
    put('pocet', o.keysA.length); put('skupiny', o.groups ? 'A/B' : o.only === 'A' || o.only === 'B' ? 'len ' + o.only : '');
    put('miesat', o.shuffle === false ? 'nie' : 'áno'); put('ziak po', o.reveal === 'pct' ? REVEAL.pct : REVEAL.all);
    put('otazky a', o.keysA.join('; ')); put('otazky b', o.keysB.join('; ')); put('sachovnica', o.groups && o.alt ? 'áno' : '');
    put('ziaci', (o.pupils || []).join('; ')); put('zdroj', o.src || '');
    const r = t.sheet.getLastRow() + 1;
    t.sheet.getRange(r, 1, 1, row.length).setNumberFormat('@').setValues([row.map(function (v) { return typeof v === 'number' ? v : String(v); })]);
    const test = { id: id, groups: o.groups, keysA: o.keysA, keysB: o.keysB, keys: uniq_(o.keysA.concat(o.keysB)) };
    savePack_(id, pack);
    createResultsSheet_(test, pack);
    try { pruneLogins_(testsTable_()); } catch (e) { /* upratovanie nie je dôležité */ }
    return { id: id, cls: o.cls, dk: dozorKey_(id), total: total, n: o.keysA.length, groups: o.groups, alt: !!(o.groups && o.alt), created: created, started: started,
      only: (o.pupils || []).length, src: o.src || '' };
  });
}
function tTest_(req) {
  const f = findTest_(String(req.t || ''));
  if (!f) fail_('no_test');
  const test = f.test, L = logins_(test.id), S = starts_(test.id);
  const pupils = classPupils_(test)
    .map(function (p) { return { id: p.id, label: p.label, group: test.groups ? p.group || 'A' : '', nogroup: test.groups && !p.group }; })
    .sort(function (a, b) { return a.label.localeCompare(b.label, 'sk'); });
  pupils.push({ id: teacherId_(test), label: TEACHER, teacher: true, group: test.groups ? 'A' : '' });
  // Priebeh písania: koľko odpovedí má žiak uložených, odkedy píše a koľkokrát odišiel.
  const prog = {}, writing = Object.keys(L.p).filter(function (id) { return !L.p[id].done; });
  if (writing.length) {
    let got = {};
    try { got = cache_().getAll(writing.map(function (id) { return progKey_(test.id, id); })); } catch (e) { got = {}; }
    writing.forEach(function (id) {
      let p = null; try { p = JSON.parse(got[progKey_(test.id, id)] || 'null'); } catch (e) { p = null; }
      const st = S[id];
      if (!p && !st) return;
      const g = prog[id] = { n: p ? p.n || 0 : 0, mk: p && p.mk ? p.mk.length : 0, lv: st ? st.pen || 0 : 0, left: st ? leftOf_(st, test) : null, ad: st ? st.ad || 0 : 0, rw: st && st.rw ? 1 : 0 };
      // zamknutý (čaká na učiteľa) alebo práve mimo testu dlhšie ako pár sekúnd
      if (st && st.lk) { g.lock = hms_(st.lk); g.why = st.lw || ''; }
      else if (st && st.aw && Date.now() - st.aw > 6000) { g.away = hms_(st.aw); g.why = st.aww || ''; }
      if (st && st.sh) g.sh = st.sh;
    });
  }
  const out = { test: test, pupils: pupils, logins: L, prog: prog, penalty: LEAVE_PENALTY, addMin: ADD_MIN, results: readResults_(test), again: {} };
  // odovzdali a dá sa im pridať čas (test sa im znova otvorí)
  Object.keys(L.p).forEach(function (id) { if (L.p[id].done && S[id]) out.again[id] = 1; });
  if (!req.dozor) { out.dk = dozorKey_(test.id); if (req.withPack) out.pack = loadPack_(test.id); }
  return out;
}
function tSetTest_(req) {
  const f = findTest_(String(req.t || ''));
  if (!f) fail_('no_test');
  const patch = req.patch || {}, t = f.t;
  const set = function (p, v) { const i = t.col(p); if (i >= 0) t.sheet.getRange(f.rowIndex, i + 1).setValue(v); };
  if (patch.state) {
    set('stav', STATE[patch.state] || STATE.open);
    // čas uzavretia: od neho beží REVIEW_MIN minút, keď žiaci vidia výsledky
    const c = t.col('uzavrety o');
    if (c >= 0) t.sheet.getRange(f.rowIndex, c + 1).setNumberFormat('@').setValue(patch.state === 'closed' ? now_() : '');
    // čas spustenia: prvé otvorenie pripravenej písomky (znovuotvorenie uzavretej ho nemení)
    const cS = t.col('spusteny');
    if (patch.state === 'open' && f.test.state === 'ready' && cS >= 0 && !f.test.started) t.sheet.getRange(f.rowIndex, cS + 1).setNumberFormat('@').setValue(now_('yyyy-MM-dd HH:mm'));
  }
  if (patch.reveal && !req.dozor) set('ziak po', patch.reveal === 'pct' ? REVEAL.pct : REVEAL.all);
  forgetTest_(f.test.id);
  // pri uzavretí písomky s úľavou (U) sa výsledky prepočítajú podľa aktuálneho hárka Čas
  if (patch.state === 'closed') {
    try { withLock_(function () { const pack = loadPack_(f.test.id); if (hasRel_(f.test, pack)) recalcAll_(f.test, pack); }); } catch (e) { /* výsledky sa dajú prepočítať aj ručne */ }
  }
  return { ok: true };
}
// Oprava správnej odpovede pri jednej otázke už vytvoreného testu (chyba v kľúči): zmení balík a prepočíta výsledky.
function tFixKey_(req) {
  const f = findTest_(String(req.t || ''));
  if (!f) fail_('no_test');
  const test = f.test, k = String(req.q || ''), ok = parseInt(req.ok, 10);
  return withLock_(function () {
    const pack = loadPack_(test.id), q = pack.q[k];
    if (!q || !(ok >= 0 && ok < q.opts.length)) fail_('bad_request');
    if (q.text) fail_('bad_request');
    q.ok = ok; delete q.any;   // otázka bez správnej odpovede (prázdny stĺpec Správna) tým dostane správnu možnosť
    savePack_(test.id, pack);
    return { ok: true, n: recalcQ_(test, pack, k) };
  });
}
// Po zmene kľúča jednej otázky: body a percentá všetkých žiakov, bunka a poznámka tej otázky, poznámka v hlavičke. Vráti počet prepočítaných.
function recalcQ_(test, pack, k) {
  // pri úľave môže zmena jednej otázky zmeniť, ktoré iné otázky sa žiakovi nezapočítajú: prepočíta sa všetko
  if (hasRel_(test, pack)) return recalcAll_(test, pack);
  const sh = resultsGet_(test.id), q = pack.q[k];
  let n = 0;
  if (!sh || sh.getLastRow() < 2) return 0;
  const tb = tableOf_(sh), cR = tb.need('vysledok'), cB = tb.need('body'), ci = cB + 1 + test.keys.indexOf(k);
  const rng = sh.getRange(2, 1, sh.getLastRow() - 1, tb.head.length), vals = rng.getValues();
  const notes = sh.getRange(2, ci + 1, vals.length, 1).getNotes();
  readResults_(test).forEach(function (r) {
    if (r.absent) return;
    const v = vals[r.row - 2], sc = scoreOf_(pack, r.keys, r.ans, r.leaves);
    v[cR] = sc.pct; v[cB] = ptsFmt(sc.ok) + '/' + sc.n;
    if (r.keys.indexOf(k) >= 0) { v[ci] = cellFor_(q, r.ans[k], r.ended); notes[r.row - 2][0] = noteFor_(q, r.ans[k]); }
    n++;
  });
  rng.setValues(vals);
  sh.getRange(2, ci + 1, vals.length, 1).setNotes(notes);
  sh.getRange(1, ci + 1).setNote(headNote_(q));
  return n;
}
// Kontrola odpovede na dopísanie: op 'accept' (uznať, pridá sa aj do stĺpca Správna v hárku Otázky), 'reject' (zamietnuť,
// už nebude na kontrolu), 'reset' (zrušiť rozhodnutie učiteľa). txt = odpoveď tak, ako ju žiak napísal. Výsledky sa prepočítajú.
function tTextAns_(req) {
  const f = findTest_(String(req.t || ''));
  if (!f) fail_('no_test');
  const test = f.test, k = String(req.q || ''), op = String(req.op || ''), raw = String(req.txt || '').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX), key = ansKey(raw);
  if (!key || ['accept', 'reject', 'reset'].indexOf(op) < 0) fail_('bad_request');
  return withLock_(function () {
    const pack = loadPack_(test.id), q = pack.q[k];
    if (!q || !q.text || q.any) fail_('bad_request');   // pri prázdnom stĺpci Správna sa nič neuznáva
    q.add = q.add || []; q.rej = q.rej || [];
    const same = function (x) { return ansKey(x) === key; };
    const removed = q.add.filter(same);
    q.add = q.add.filter(function (x) { return !same(x); });
    q.rej = q.rej.filter(function (x) { return x !== key; });
    let sheet = null;
    if (op === 'accept') {
      if (!q.acc.some(same)) { q.add.push(raw); sheet = sheetAcc_(q, raw, true); }
    } else {
      if (op === 'reject') q.rej.push(key);
      if (removed.length) sheet = sheetAcc_(q, raw, false);
    }
    savePack_(test.id, pack);
    return { ok: true, n: recalcQ_(test, pack, k), q: q, sheet: sheet };
  });
}
// Uznanú odpoveď zapíše (add) alebo zmaže (!add) v stĺpci Správna riadku otázky v hárku Otázky, ak je tam stále tá istá otázka.
// Odpovede, ktoré boli v stĺpci Správna už pri vytvorení testu, sa nemažú. Vráti true, ak sa hárok zmenil.
function sheetAcc_(q, raw, add) {
  try {
    const sh = sheetByNames_(SH.questions);
    if (!sh || !q.row) return false;
    const t = tableOf_(sh), cQ = t.need(['otazka', 'question']), cK = t.need(['spravna', 'correct']), row = t.rows[q.row - 2];
    if (!row || s_(row[cQ]) !== q.q) return false;
    const key = ansKey(raw), cur = s_(row[cK]).split(';').map(function (x) { return x.trim(); }).filter(String);
    let next;
    if (add) { if (cur.some(function (x) { return ansKey(x) === key; })) return false; next = cur.concat([raw]); }
    else {
      if (q.acc.some(function (x) { return ansKey(x) === key; })) return false;
      next = cur.filter(function (x) { return ansKey(x) !== key; });
      if (next.length === cur.length || !next.length) return false;
    }
    sh.getRange(q.row, cK + 1).setNumberFormat('@').setValue(next.join('; '));
    return true;
  } catch (e) { return false; }
}
// Odomknutie: žiak sa prihlási na inom zariadení a pokračuje (čas aj odchody ostávajú).
// Pri žiakovi, ktorý už odovzdal, je to nový pokus: začína od začiatku, s celým časom.
function tUnlock_(req) {
  const testId = String(req.t || ''), pid = String(req.p || '');
  withLock_(function () {
    const L = logins_(testId), e = L.p[pid];
    if (e && e.done) { const S = starts_(testId); if (S[pid]) { delete S[pid]; saveStarts_(testId, S); } progDel_(testId, pid); }
    delete L.p[pid]; saveLogins_(testId, L);
  });
  return { ok: true };
}
// Neprítomný žiak: v hárku výsledkov dostane riadok s textom „neprítomný“. on=false označenie zruší.
function tAbsent_(req) {
  const f = findTest_(String(req.t || ''));
  if (!f) fail_('no_test');
  const test = f.test, pid = String(req.p || '');
  if (pid === teacherId_(test)) fail_('bad_request');
  const me = readPupils_(test.alt).filter(function (p) { return sameCls_(p.cls, test.cls) && p.id === pid; })[0];
  if (!me) fail_('not_in_class');
  withLock_(function () {
    const L = logins_(test.id);
    L.a = L.a || {};
    if (req.on) {
      if (L.p[pid]) fail_('logged_in');
      if (!L.a[pid]) {
        appendResult_(resultsSheet_(test), { odoslane: now_(), ziak: me.label, skupina: groupFor_(test, me), vysledok: ABSENT, priznak: ABSENT }, []);
        L.a[pid] = 1;
      }
    } else {
      delete L.a[pid];
      clearAbsentRows_(test, me.label);
    }
    saveLogins_(test.id, L);
  });
  return { ok: true };
}

/* ---------- archív: hárok výsledkov sa presunie do spoločného hárka Archív a späť ---------- */
// Hárok Archív (na konci tabuľky). Stĺpce: písomka | č. | odoslané | žiak | skupina | výsledok (%) | body | riadok (dáta).
// Riadok č. 0 = hlavička hárka výsledkov, ostatné = riadky výsledkov v pôvodnom poradí. Stĺpec „riadok (dáta)“ sa nemá meniť.
function archSheet_() {
  const had = !!ss_().getSheetByName(SH.archive), sh = ensureSheet_(SH.archive, ARCH_HEAD);
  if (!had) {
    sh.getRange(1, ARCH_HEAD.length).setNote('Celý riadok hárka výsledkov, podľa neho aplikácia písomku obnoví. Neupravovať.');
    sh.setFrozenColumns(1); sh.setColumnWidth(ARCH_HEAD.length, 160);
  }
  return sh;
}
// Riadky hárka sh, ktorých prvý stĺpec je id (čísla riadkov od 2), a ich hodnoty.
function rowsOf_(sh, id, width) {
  const out = { idx: [], vals: [] };
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, width || sh.getLastColumn()).getValues().forEach(function (r, i) { if (s_(r[0]) === id) { out.idx.push(i + 2); out.vals.push(r); } });
  return out;
}
// Zmaže riadky (čísla riadkov), súvislé úseky naraz, odspodu.
function deleteRows_(sh, idx) {
  const a = idx.slice().sort(function (x, y) { return y - x; });
  for (let i = 0; i < a.length;) {
    let j = i; while (j + 1 < a.length && a[j + 1] === a[j] - 1) j++;
    sh.deleteRows(a[j], j - i + 1); i = j + 1;
  }
}
function setTestCells_(f, vals) {
  Object.keys(vals).forEach(function (p) { const i = f.t.col(p); if (i >= 0) f.t.sheet.getRange(f.rowIndex, i + 1).setNumberFormat('@').setValue(vals[p]); });
}
function tArchive_(req) {
  const id = String(req.t || '');
  return withLock_(function () {
    const f = findTest_(id);
    if (!f) fail_('no_test');
    if (f.test.arch) return { ok: true, already: true };
    if (f.test.state === 'open') fail_('arch_open');
    const sh = resultsGet_(id), rows = [];
    if (sh && sh.getLastRow() > 0 && sh.getLastColumn() > 0) {
      const rng = sh.getDataRange(), vals = rng.getValues(), disp = rng.getDisplayValues();
      const head = vals[0].map(function (h) { return normName(h); });
      const c = function (p) { const n = normName(p); for (let i = 0; i < head.length; i++) if (head[i] && head[i].indexOf(n) === 0) return i; return -1; };
      const cS = c('odoslane'), cN = c('ziak'), cG = c('skupina'), cR = c('vysledok'), cB = c('body');
      const json = function (a) { const j = JSON.stringify(a); if (j.length > 49000) fail_('arch_big'); return j; };
      rows.push([id, 0, '', '(hlavička hárka)', '', '', '', json(vals[0])]);
      for (let i = 1; i < vals.length; i++) {
        // dátum (čas odovzdania) ako text tak, ako ho ukazuje tabuľka; pri obnovení ho tabuľka znova prečíta ako dátum
        const row = vals[i].map(function (v, j) { return Object.prototype.toString.call(v) === '[object Date]' ? disp[i][j] : v; });
        if (row.every(function (v) { return v === ''; })) continue;
        const pick = function (ci, d) { return ci < 0 ? '' : d ? disp[i][ci] : row[ci]; };
        rows.push([id, i, pick(cS, true), pick(cN), pick(cG), pick(cR), pick(cB, true), json(row)]);
      }
    }
    if (rows.length) {
      const ar = archSheet_(), start = ar.getLastRow() + 1;
      if (ar.getMaxRows() < start + rows.length - 1) ar.insertRowsAfter(ar.getMaxRows(), start + rows.length - 1 - ar.getMaxRows());
      const fmt = ['@', '0', '@', '@', '@', '0%', '@', '@'];
      ar.getRange(start, 1, rows.length, ARCH_HEAD.length).setNumberFormats(rows.map(function () { return fmt; })).setValues(rows);
    }
    if (sh) ss_().deleteSheet(sh);
    // stav pred archivovaním: nespustená písomka sa po obnovení vráti ako pripravená, ostatné ako uzavreté
    setTestCells_(f, { stav: STATE.archived, archivovany: now_('yyyy-MM-dd HH:mm') + (f.test.state === 'ready' ? ' (bol pripravený)' : '') });
    forgetTest_(id);
    return { ok: true, rows: Math.max(0, rows.length - 1) };
  });
}
function tRestore_(req) {
  const id = String(req.t || '');
  return withLock_(function () {
    const f = findTest_(id);
    if (!f) fail_('no_test');
    if (!f.test.arch) return { ok: true, already: true };
    if (resultsGet_(id)) fail_('res_exists', resultsName_(id));
    const test = f.test, pack = loadPack_(id), ar = ss_().getSheetByName(SH.archive);
    const got = rowsOf_(ar, id, ARCH_HEAD.length), list = got.vals.map(function (r) { return { n: num_(r[1]) || 0, d: String(r[ARCH_HEAD.length - 1] || '') }; })
      .sort(function (a, b) { return a.n - b.n; });
    let head = null; try { head = list.length && list[0].n === 0 ? JSON.parse(list[0].d) : null; } catch (e) { head = null; }
    let sh, n = 0;
    if (!head) sh = createResultsSheet_(test, pack);   // písomka bez hárka výsledkov (napr. nikdy nespustená)
    else {
      sh = ss_().insertSheet(resultsName_(id), afterTests_());
      const w = head.length, data = list.filter(function (x) { return x.n > 0; }).map(function (x) {
        let r = []; try { r = JSON.parse(x.d) || []; } catch (e) { r = []; }
        r = r.slice(0, w); while (r.length < w) r.push('');
        return r;
      });
      n = data.length;
      const rowsNeed = Math.max(501, data.length + 1);
      if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
      if (sh.getMaxRows() < rowsNeed) sh.insertRowsAfter(sh.getMaxRows(), rowsNeed - sh.getMaxRows());
      sh.getRange(1, 1, 1, w).setValues([head]).setFontWeight('bold').setBackground('#d9d9d9').setWrap(true);
      sh.setFrozenRows(1); sh.setFrozenColumns(Math.min(2, w));
      const tb = tableOf_(sh), cR = tb.col('vysledok'), cB = tb.col('body');
      if (cR >= 0) sh.getRange(2, cR + 1, rowsNeed - 1, 1).setNumberFormat('0%');
      if (cB >= 0) {
        sh.getRange(2, cB + 1, rowsNeed - 1, 1).setNumberFormat('@');
        const nq = Math.min(test.keys.length, w - cB - 1);
        if (nq > 0) sh.getRange(2, cB + 2, rowsNeed - 1, nq).setHorizontalAlignment('center');
      }
      if (data.length) sh.getRange(2, 1, data.length, w).setValues(data);
      if (cB >= 0) try { fillNotes_(sh, test, pack); } catch (e) { /* poznámky nie sú dôležité */ }
      resFilter_(sh, w);
    }
    if (got.idx.length) deleteRows_(ar, got.idx);
    setTestCells_(f, { stav: /pripraven/.test(test.archived) ? STATE.ready : STATE.closed, archivovany: '' });
    forgetTest_(id);
    try { organizeResults_(); } catch (e) { /* poradie hárkov nie je dôležité */ }
    return { ok: true, rows: n, state: /pripraven/.test(test.archived) ? 'ready' : 'closed' };
  });
}
// Natrvalo: len archivovaná písomka. Zmažú sa jej riadky v Archíve, v hárku Testy a v _balíky, prihlásenia a prezývky (staré id).
// Priečinok s PDF na Disku ostáva.
function tDeleteTest_(req) {
  const id = String(req.t || '');
  return withLock_(function () {
    const f = findTest_(id);
    if (!f) return { ok: true, already: true };
    if (!f.test.arch) fail_('not_archived');
    const ar = ss_().getSheetByName(SH.archive), pk = ss_().getSheetByName(SH.packs);
    const a = rowsOf_(ar, id, 1); if (a.idx.length) deleteRows_(ar, a.idx);
    const p = rowsOf_(pk, id, 1); if (p.idx.length) deleteRows_(pk, p.idx);
    f.t.sheet.deleteRow(f.rowIndex);
    props_().deleteProperty('L1_' + id); props_().deleteProperty('S1_' + id);
    const al = aliases_(); let ch = false;
    Object.keys(al).forEach(function (o) { if (al[o] === id) { delete al[o]; ch = true; } });
    if (ch) setOwnProp_('ALIAS', JSON.stringify(al));
    forgetTest_(id);
    try { cache_().remove('Q1_' + id + '_n'); } catch (e) { /* nevadí */ }
    return { ok: true };
  });
}

/* ---------- 1.19: poradie v zozname písomiek ---------- */
// Presunie písomku v zozname o jedno miesto. Zoznam ukazuje hárok Testy odspodu (najnovšia hore), preto „vyššie v zozname“ (req.up)
// = o riadok nižšie v hárku. Prázdne riadky sa preskočia, riadky sa vymenia celé (hodnoty aj formát). Na kraji zoznamu sa nič nestane.
function tMove_(req) {
  const id = String(req.t || ''), up = !!req.up;
  return withLock_(function () {
    const t = testsTable_(), c = t.need('id testu'), step = up ? 1 : -1;
    let i = -1;
    for (let k = 0; k < t.rows.length; k++) if (s_(t.rows[k][c]) === id) { i = k; break; }
    if (i < 0) fail_('no_test');
    let j = i + step;
    while (j >= 0 && j < t.rows.length && !s_(t.rows[j][c])) j += step;
    if (j < 0 || j >= t.rows.length) return { ok: true, edge: true };
    const other = s_(t.rows[j][c]), w = t.sheet.getLastColumn();
    const ra = t.sheet.getRange(i + 2, 1, 1, w), rb = t.sheet.getRange(j + 2, 1, 1, w);
    const va = ra.getValues(), vb = rb.getValues(), fa = ra.getNumberFormats(), fb = rb.getNumberFormats();
    ra.setNumberFormats(fb).setValues(vb);
    rb.setNumberFormats(fa).setValues(va);
    // hárky výsledkov (najnovší vľavo): ak majú obe písomky hárok a sú v nesprávnom poradí, presunie sa hárok tejto písomky k druhému
    try {
      const a = resultsGet_(id), b = resultsGet_(other);
      if (a && b && (up ? a.getIndex() > b.getIndex() : a.getIndex() < b.getIndex())) {
        const active = ss_().getActiveSheet();
        ss_().setActiveSheet(a); ss_().moveActiveSheet(b.getIndex());
        if (active) try { ss_().setActiveSheet(active); } catch (e) { /* nevadí */ }
      }
    } catch (e) { /* poradie hárkov nie je dôležité */ }
    return { ok: true, other: other };
  });
}

/* ---------- 1.15: akcie v ponuke písomky ---------- */
// Poznámka k písomke (len pre učiteľa, v zozname písomiek a v prehľade). Dá sa aj pri archivovanej.
function tNote_(req) {
  const note = String(req.note || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, NOTE_MAX);
  return withLock_(function () {
    const f = findTest_(String(req.t || ''));
    if (!f) fail_('no_test');
    setTestCells_(f, { poznamka: note });
    forgetTest_(f.test.id);
    return { ok: true, note: note };
  });
}

// Premenovanie písomky: nové id = nový názov. Premenuje sa riadok v hárku Testy, hárok výsledkov, riadky v _balíky a v Archíve,
// prihlásenia a priebeh písania (vlastnosti skriptu) a priečinok s PDF na Disku. Staré id ostane prezývkou (aliases_), takže
// starý odkaz, QR kód aj papier pre dozor fungujú ďalej. Otvorenú písomku premenovať nemožno (žiaci práve píšu).
function tRename_(req) {
  const id = String(req.t || ''), name = checkName_(req.name);
  return withLock_(function () {
    const f = findTest_(id);
    if (!f) fail_('no_test');
    if (f.test.state === 'open' && !f.test.arch) fail_('rename_open');
    if (name === id) return { ok: true, id: id, dk: dozorKey_(id), same: true };
    const al = aliases_(), low = name.toLowerCase();
    // obsadené sú názvy iných písomiek; vlastné id, vlastný hárok výsledkov a vlastné staré id nie (dá sa vrátiť späť aj zmeniť len veľkosť písmen)
    const own = {}; own[id.toLowerCase()] = 1;
    Object.keys(al).forEach(function (o) { if (al[o] === id) own[o.toLowerCase()] = 1; });
    if (takenNames_(f.t).some(function (x) { return x === low && !own[x]; }) || ss_().getSheetByName(oldResultsName_(name))) fail_('name_taken', name);
    // hárok Testy: id, názov a odkazy „zdroj“ v náhradných termínoch
    const t = f.t, cI = t.need('id testu'), cN = t.col('nazov'), cZ = t.col('zdroj');
    t.sheet.getRange(f.rowIndex, cI + 1).setNumberFormat('@').setValue(name);
    if (cN >= 0) t.sheet.getRange(f.rowIndex, cN + 1).setNumberFormat('@').setValue(name);
    if (cZ >= 0) t.rows.forEach(function (r, i) { if (s_(r[cZ]) === id) t.sheet.getRange(i + 2, cZ + 1).setNumberFormat('@').setValue(name); });
    // hárok výsledkov
    const res = resultsGet_(id);
    if (res) res.setName(resultsName_(name));
    // balík a archív (prvý stĺpec = id)
    [ss_().getSheetByName(SH.packs), ss_().getSheetByName(SH.archive)].forEach(function (sh) {
      const got = rowsOf_(sh, id, 1);
      got.idx.forEach(function (r) { sh.getRange(r, 1).setNumberFormat('@').setValue(name); });
    });
    // prihlásenia a priebeh písania
    ['L1_', 'S1_'].forEach(function (p) { const v = props_().getProperty(p + id); if (v !== null) { props_().setProperty(p + name, v); props_().deleteProperty(p + id); } });
    // prezývky: staré id → nové; prezývka s novým názvom (premenovanie späť) zaniká
    Object.keys(al).forEach(function (o) { if (al[o] === id) al[o] = name; if (o.toLowerCase() === low) delete al[o]; });
    al[id] = name;
    setOwnProp_('ALIAS', JSON.stringify(al));
    forgetTest_(id); forgetTest_(name);
    try { cache_().remove('Q1_' + id + '_n'); } catch (e) { /* nevadí */ }
    return { ok: true, id: name, dk: dozorKey_(name), drive: renameFolder_(id, name) };
  });
}
// Priečinok s PDF písomky na Disku: „Písomky – žiaci/<id>“ → nové id. Vráti 'ok', 'none' (priečinok nie je), 'exists' (nový už je), 'error'.
function renameFolder_(id, name) {
  try {
    const it = DriveApp.getFileById(ss_().getId()).getParents(), root = it.hasNext() ? it.next() : DriveApp.getRootFolder();
    const base = root.getFoldersByName(EXPORT_DIR);
    if (!base.hasNext()) return 'none';
    const dir = base.next(), old = dir.getFoldersByName(id);
    if (!old.hasNext()) return 'none';
    const f = old.next();
    if (id.toLowerCase() !== name.toLowerCase() && dir.getFoldersByName(name).hasNext()) return 'exists';
    f.setName(name);
    return 'ok';
  } catch (e) { return 'error'; }
}

// Duplikovať / náhradný termín: nová písomka s otázkami (balíkom) pôvodnej, aj s opravami kľúča a anulovaním.
// cfg: {title, cls, mode, who, total, state}
//  mode: 'same' rovnako ako pôvodná, 'swap' prehodené skupiny (A píše otázky B a naopak), 'A' / 'B' všetci jednu skupinu, 'all' všetci všetko
//  who: 'all' celá trieda, 'missing' len žiaci, ktorí pôvodnú nepísali (aj neprítomní) – len v tej istej triede
function tDuplicate_(req) {
  const cfg = req.cfg || {}, name = checkName_(cfg.title);
  const f = findTest_(String(req.t || ''));
  if (!f) fail_('no_test');
  const src = f.test, cls = String(cfg.cls || src.cls).trim(), same = sameCls_(cls, src.cls);
  if (!readPupils_().some(function (p) { return p.active && sameCls_(p.cls, cls); })) fail_('no_class', cls);
  const mode = String(cfg.mode || 'same');
  let keysA, keysB = [];
  if (mode === 'same') { keysA = src.keysA.slice(); keysB = src.keysB.slice(); }
  else if (mode === 'swap') { if (!src.groups) fail_('bad_request'); keysA = src.keysB.slice(); keysB = src.keysA.slice(); }
  else if (mode === 'A') keysA = (src.groups ? src.keysA : src.keys).slice();
  else if (mode === 'B') { if (!src.groups) fail_('bad_request'); keysA = src.keysB.slice(); }
  else if (mode === 'all') keysA = src.keys.slice();
  else fail_('bad_request');
  let pupils = [];
  if (cfg.who === 'missing') {
    if (!same) fail_('dup_cls');
    pupils = missingNames_(src);
    if (!pupils.length) fail_('dup_none');
  }
  const pack0 = loadPack_(src.id), pack = { v: pack0.v || 1, bank: pack0.bank, q: {} };
  uniq_(keysA.concat(keysB)).forEach(function (k) { if (pack0.q[k]) pack.q[k] = JSON.parse(JSON.stringify(pack0.q[k])); });
  const groups = keysB.length > 0;
  return newTest_({ id: name, cls: cls, bank: src.bank, total: cfg.total || src.total, state: cfg.state, keysA: keysA, keysB: keysB, groups: groups,
    only: groups ? '' : mode === 'A' || mode === 'B' ? mode : '', shuffle: src.shuffle, reveal: src.reveal, alt: same && src.alt, pupils: pupils, src: src.id }, pack);
}
// Žiaci písomky, ktorí ju nepísali: nemajú výsledok (neprítomní a neprihlásení). Pri archivovanej sa výsledky čítajú z hárka Archív.
function missingNames_(test) {
  const done = {};
  if (test.arch) {
    rowsOf_(ss_().getSheetByName(SH.archive), test.id, ARCH_HEAD.length).vals.forEach(function (r) {
      if ((num_(r[1]) || 0) > 0 && !(typeof r[5] !== 'number' && normName(r[5]) === normName(ABSENT))) done[normName(r[3])] = 1;
    });
  } else readResults_(test).forEach(function (r) { if (!r.absent) done[normName(r.name)] = 1; });
  return classPupils_(test).filter(function (p) { return !done[normName(p.label)]; }).map(function (p) { return p.label; })
    .sort(function (a, b) { return a.localeCompare(b, 'sk'); });
}

// Prepočítať body: správne odpovede (a znenie otázok) sa znova načítajú z hárka Otázky a prepočítajú sa výsledky všetkých žiakov.
// Otázka sa v hárku hľadá podľa znenia (v teste s rovnakým názvom), keď sa znenie zmenilo, tak podľa riadku.
// Typ otázky ani počet možností sa nemení (odpovede žiakov sú uložené ako poradie možnosti) – také otázky sa vynechajú.
// dry = len zistiť, čo by sa zmenilo. Odpovede uznané učiteľom v aplikácii ostávajú.
function tRecalc_(req) {
  const f = findTest_(String(req.t || ''));
  if (!f) fail_('no_test');
  const test = f.test, dry = !!req.dry;
  return withLock_(function () {
    const pack = loadPack_(test.id), bank = readBank_();
    const bt = bank.tests.filter(function (x) { return normName(x.name) === normName(pack.bank); })[0];
    const pool = bt ? bt.qs : [], changes = [], skipped = [];
    const kind = function (q) { return q.num ? 'num' : q.text ? 'text' : 'opt'; };
    // znenia otázok tejto písomky: riadok s takým znením patrí inej otázke, podľa čísla riadku sa naň nepriradí
    const texts = {};
    test.keys.forEach(function (k) { if (pack.q[k]) texts[normName(pack.q[k].q)] = 1; });
    test.keys.forEach(function (k) {
      const q = pack.q[k];
      if (!q) return;
      const nq = normName(q.q);
      const b = pool.filter(function (x) { return x.row === q.row && normName(x.q) === nq; })[0] ||
        pool.filter(function (x) { return normName(x.q) === nq && x.g === q.g; })[0] ||
        pool.filter(function (x) { return normName(x.q) === nq; })[0] ||
        // zmenené znenie: ten istý riadok, tá istá skupina a znenie, ktoré nemá žiadna iná otázka písomky
        pool.filter(function (x) { return x.row === q.row && x.g === q.g && !texts[normName(x.q)]; })[0];
      const item = { k: k, tag: qTag_(test, k), q: q.q };
      if (!b) { item.why = 'nenašla sa v hárku Otázky'; skipped.push(item); return; }
      if (kind(b) !== kind(q)) { item.why = 'v hárku Otázky je iný typ otázky'; skipped.push(item); return; }
      if (kind(q) === 'opt' && b.opts.length !== q.opts.length) { item.why = 'v hárku Otázky je iný počet možností'; skipped.push(item); return; }
      const what = [];
      const okLbl = function (x) { return x.any ? 'každá' : LETTERS[x.ok]; };
      if (kind(q) === 'opt') {
        if (!!b.any !== !!q.any || (!b.any && b.ok !== q.ok)) { what.push('správna ' + okLbl(q) + ' → ' + okLbl(b)); q.ok = b.ok; if (b.any) q.any = 1; else delete q.any; }
        if (b.opts.join('\n') !== q.opts.join('\n')) { what.push('znenie možností'); q.opts = b.opts.slice(); }
      } else if (kind(q) === 'text') {
        const key = function (list) { return list.map(ansKey).sort().join('|'); };
        if (key(b.acc) !== key(q.acc) || !!b.any !== !!q.any || (b.min || 0) !== (q.min || 0)) {
          what.push('správne: ' + accText_(q) + ' → ' + accText_(b)); q.acc = b.acc.slice();
          if (b.any) q.any = 1; else delete q.any;
          if (b.min) q.min = b.min; else delete q.min;
        }
        // uznané v aplikácii, ktoré už sú v stĺpci Správna, netreba držať dvakrát
        q.add = (q.add || []).filter(function (x) { return !b.acc.some(function (y) { return ansKey(y) === ansKey(x); }); });
        // možnosti pre žiakov z hárka Čas: odpovede sú uložené ako poradie možnosti, preto sa počet meniť nesmie
        if (b.mc && q.mc && b.mc.length === q.mc.length) {
          if (b.mok !== q.mok) { what.push('správna možnosť ' + LETTERS[q.mok] + ' → ' + LETTERS[b.mok]); q.mok = b.mok; }
          if (b.mc.join('\n') !== q.mc.join('\n')) { what.push('znenie možností'); q.mc = b.mc.slice(); }
        } else if (b.mc && !q.mc) { what.push('pribudli možnosti pre žiakov z hárka Čas'); q.mc = b.mc.slice(); q.mok = b.mok; }
        else if (q.mc && !b.mc) what.push('možnosti pre žiakov z hárka Čas ostávajú (v hárku Otázky už nie sú)');
        else if (q.mc && b.mc.length !== q.mc.length) what.push('možnosti pre žiakov z hárka Čas ostávajú (v hárku Otázky je iný počet)');
      } else if (b.val !== q.val || b.full !== q.full || b.tol !== q.tol) {
        what.push('správne: ' + numText_(q) + ' → ' + numText_(b));
        q.val = b.val; q.full = b.full; q.tol = b.tol; q.fullP = b.fullP; q.tolP = b.tolP;
      }
      if (b.q !== q.q) { what.push('znenie otázky'); q.q = b.q; }
      if ((b.img || '') !== (q.img || '')) { what.push('obrázok'); q.img = b.img; }
      if (!!b.rel !== !!q.rel) { what.push(b.rel ? 'úľava (U) pre žiakov z hárka Čas' : 'bez úľavy (U)'); if (b.rel) q.rel = 1; else delete q.rel; }
      // posledná otázka (P): poradie u žiakov, ktorí už písali, sa nemení
      if (!!b.last !== !!q.last) { what.push(b.last ? 'posledná otázka (P)' : 'nie je posledná (P)'); if (b.last) q.last = 1; else delete q.last; }
      q.row = b.row;
      if (what.length) { item.what = what; changes.push(item); }
    });
    if (dry) return { ok: true, dry: true, bank: !!bt, changes: changes, skipped: skipped };
    savePack_(test.id, pack);
    return { ok: true, bank: !!bt, changes: changes, skipped: skipped, n: recalcAll_(test, pack), pack: pack };
  });
}
// Prepočíta celý hárok výsledkov podľa balíka: hlavičky a poznámky otázok, bunky a poznámky odpovedí, výsledok a body. Vráti počet žiakov.
function recalcAll_(test, pack) {
  const sh = resultsGet_(test.id);
  if (!sh) return 0;
  const tb = tableOf_(sh), cR = tb.need('vysledok'), cB = tb.need('body'), first = cB + 1;
  const nq = Math.min(test.keys.length, Math.max(0, tb.head.length - first)), keys = test.keys.slice(0, nq);
  if (nq) sh.getRange(1, first + 1, 1, nq).setValues([qLabels_(test, pack).slice(0, nq)]).setNotes([keys.map(function (k) { return headNote_(pack.q[k]); })]);
  if (sh.getLastRow() < 2) return 0;
  const rng = sh.getRange(2, 1, sh.getLastRow() - 1, tb.head.length), vals = rng.getValues();
  const nrng = nq ? sh.getRange(2, first + 1, vals.length, nq) : null, notes = nrng ? nrng.getNotes() : [];
  let n = 0;
  readResults_(test).forEach(function (r) {
    if (r.absent) return;
    const v = vals[r.row - 2], sc = scoreOf_(pack, r.keys, r.ans, r.leaves, r.rel);
    v[cR] = sc.pct; v[cB] = ptsFmt(sc.ok) + '/' + sc.n;
    keys.forEach(function (k, i) {
      if (r.keys.indexOf(k) < 0) return;
      v[first + i] = cellOf_(pack.q[k], r.ans[k], r.ended, sc, k); notes[r.row - 2][i] = noteOf_(pack.q[k], r.ans[k], sc, k);
    });
    n++;
  });
  rng.setValues(vals);
  if (nrng) nrng.setNotes(notes);
  return n;
}

// Anulovať otázku: mode 'full' = plný bod pre všetkých, 'skip' = nezapočíta sa (menej otázok v bodoch), '' = zrušiť anuláciu.
// Odpovede žiakov ostávajú, štatistika otázky sa ďalej ukazuje. Výsledky všetkých žiakov sa prepočítajú.
function tVoid_(req) {
  const f = findTest_(String(req.t || ''));
  if (!f) fail_('no_test');
  const test = f.test, k = String(req.q || ''), mode = String(req.mode || '');
  if (['full', 'skip', ''].indexOf(mode) < 0 || test.keys.indexOf(k) < 0) fail_('bad_request');
  return withLock_(function () {
    const pack = loadPack_(test.id), q = pack.q[k];
    if (!q) fail_('bad_request');
    if (mode === 'skip') {
      // každá skupina musí mať aspoň jednu otázku, ktorá sa počíta
      (test.groups ? [test.keysA, test.keysB] : [test.keys]).forEach(function (list) {
        if (list.indexOf(k) >= 0 && !list.some(function (x) { return x !== k && !voidSkip(pack.q[x]); })) fail_('void_last');
      });
    }
    if (mode) q.void = mode; else delete q.void;
    savePack_(test.id, pack);
    const n = recalcQ_(test, pack, k);
    const sh = resultsGet_(test.id);
    if (sh) { const tb = tableOf_(sh), ci = tb.need('body') + 1 + test.keys.indexOf(k); if (ci < tb.head.length) sh.getRange(1, ci + 1).setValue(qLabels_(test, pack)[test.keys.indexOf(k)]); }
    return { ok: true, n: n, q: q };
  });
}
