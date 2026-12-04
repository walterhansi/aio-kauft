// AIO kauft – Kategorien und Wörterbuch (Hochdeutsch + Bairisch)
// Reihenfolge = typischer Weg durch den Laden.
const KATEGORIEN = [
  { id: "obst", name: "Obst & Gemüse", icon: "🥦" },
  { id: "brot", name: "Brot & Backwaren", icon: "🥖" },
  { id: "fleisch", name: "Fleisch & Wurst", icon: "🥩" },
  { id: "kaese", name: "Käse", icon: "🧀" },
  { id: "milch", name: "Milch & Molkerei", icon: "🥛" },
  { id: "eier", name: "Eier", icon: "🥚" },
  { id: "vorrat", name: "Nudeln, Reis & Konserven", icon: "🍝" },
  { id: "gewuerz", name: "Gewürze, Öl & Backen", icon: "🧂" },
  { id: "fruehstueck", name: "Frühstück & Kaffee", icon: "☕" },
  { id: "suess", name: "Süßes & Knabberzeug", icon: "🍫" },
  { id: "getraenke", name: "Getränke", icon: "🥤" },
  { id: "tk", name: "Tiefkühl", icon: "🧊" },
  { id: "drogerie", name: "Drogerie & Haushalt", icon: "🧻" },
  { id: "baumarkt", name: "Baumarkt & Garten", icon: "🔨" },
  { id: "apotheke", name: "Apotheke & Gesundheit", icon: "💊" },
  { id: "sonst", name: "Sonstiges", icon: "📦" },
];

const WOERTER = {
  obst: `apfel äpfel birne birnen banane bananen orange orangen apfelsine mandarine mandarinen clementine clementinen zitrone zitronen limette limetten
    grapefruit kiwi kiwis mango mangos ananas melone wassermelone honigmelone trauben weintrauben erdbeeren erdbeere himbeeren himbeere heidelbeeren blaubeeren
    brombeeren johannisbeeren stachelbeeren kirschen kirsche zwetschgen zwetschge zwetschgn pflaumen pflaume aprikosen marillen pfirsich pfirsiche nektarinen
    feigen datteln granatapfel avocado avocados papaya maracuja kaki litschi obst gemüse salat kopfsalat eisbergsalat feldsalat rucola ruccola endivie radicchio
    chicorée chinakohl spinat mangold tomate tomaten paradeiser cocktailtomaten gurke gurken salatgurke essiggurken paprika peperoni chili zucchini zucchino aubergine
    karotte karotten möhre möhren gelbe rüben rübe rüben kartoffel kartoffeln erdapfel erdäpfel grumbiern süßkartoffel süßkartoffeln zwiebel zwiebeln
    frühlingszwiebeln lauchzwiebeln lauch porree knoblauch knofi ingwer sellerie staudensellerie knollensellerie fenchel kohlrabi brokkoli broccoli blumenkohl karfiol
    rosenkohl weißkohl weißkraut kraut blaukraut rotkohl rotkraut wirsing grünkohl spitzkohl radieschen radi rettich rote bete randen spargel champignons pilze
    schwammerl pfifferlinge reherl steinpilze kräuter petersilie schnittlauch basilikum dill koriander minze rosmarin thymian kresse sprossen mais maiskolben
    erbsen bohnen fisolen grüne bohnen kürbis hokkaido pastinake pastinaken schwarzwurzeln topinambur meerrettich kren rhabarber oliven`,
  brot: `brot brote brötchen semmel semmeln semmerl laugensemmel breze brezel brezn brezen laugenbrezel laugenstange vollkornbrot roggenbrot bauernbrot
    weißbrot toast toastbrot baguette ciabatta fladenbrot knäckebrot zwieback croissant croissants hörnchen kipferl krapfen berliner nussschnecke
    plunder kuchen torte zopf hefezopf brioche kaiser kaisersemmel mohnsemmel sesamsemmel körnersemmel schusterlaibe wecken stuten pumpernickel
    tortillas wraps burgerbrötchen hotdog semmelbrösel paniermehl semmelknödel brezenknödel`,
  fleisch: `fleisch hackfleisch hack faschiertes gehacktes rinderhack schweinehack hähnchen hähnchenbrust hendl hendlbrust huhn hühnchen pute putenbrust
    pute truthahn schnitzel kotelett koteletts steak steaks rindfleisch schweinefleisch kalbfleisch lamm lammfleisch braten schweinebraten krustenbraten
    rinderbraten gulasch geschnetzeltes rouladen schweinshaxe haxe haxn schäufele leber wurst würstchen würstl wiener weißwurst weißwürste weißwürscht
    bratwurst bratwürste nürnberger regensburger leberkäs leberkäse fleischkäse fleischpflanzerl frikadellen buletten salami schinken kochschinken
    rohschinken speck wammerl bauchfleisch lyoner gelbwurst stadtwurst aufschnitt mortadella leberwurst teewurst mettwurst mett blutwurst presssack
    obatzda wienerle cabanossi kabanos chorizo fisch lachs forelle thunfisch hering matjes garnelen shrimps scampi seelachs kabeljau dorade zander
    räucherlachs fischstäbchen backfisch tofu`,
  kaese: `käse emmentaler gouda edamer bergkäse allgäuer tilsiter butterkäse appenzeller leerdammer parmesan grana mozzarella burrata feta schafskäse
    hirtenkäse halloumi camembert brie gorgonzola blauschimmel roquefort weichkäse frischkäse philadelphia hüttenkäse körniger ricotta mascarpone
    reibekäse streukäse scheibenkäse raclette fondue limburger romadur weißlacker obazda harzer`,
  milch: `milch vollmilch h-milch frischmilch fettarme laktosefrei buttermilch kefir joghurt jogurt naturjoghurt griechischer skyr quark topfen
    magerquark sahne schlagsahne schlagrahm rahm saure sahne sauerrahm schmand creme fraiche crème fraîche butter margarine pudding grießpudding
    milchreis dickmilch ayran sojamilch hafermilch mandelmilch kakao trinkkakao kaffeesahne kondensmilch milchschnitte müllermilch fruchtzwerge
    schlagrahm sprühsahne`,
  eier: `ei eier freilandeier bioeier wachteleier`,
  vorrat: `nudeln spaghetti penne fusilli farfalle tagliatelle lasagne lasagneplatten makkaroni spätzle spätzla knöpfle tortellini ravioli gnocchi
    schupfnudeln reis basmati basmatireis jasminreis risottoreis milchreis couscous bulgur quinoa linsen kichererbsen bohnen kidneybohnen weiße bohnen
    dosentomaten tomatenmark passata passierte tomaten pizzatomaten konserven dose mais thunfischdose sauerkraut rotkohl glas brühe gemüsebrühe
    fleischbrühe suppe suppen tütensuppe ravioli dose fertiggericht kartoffelpüree püree knödel kloßteig semmelknödel kartoffelknödel klöße
    sugo pesto ketchup senf süßer senf mayonnaise mayo remoulade grillsoße bbq soße soße sojasoße worcestersoße essig balsamico apfelessig
    gurken gewürzgurken rote bete glas oliven kapern ajvar maronen`,
  gewuerz: `salz pfeffer paprikapulver curry currypulver zimt muskat oregano majoran kümmel lorbeer gewürz gewürze chiliflocken knoblauchpulver
    kräutersalz vanille vanillezucker backpulver hefe trockenhefe natron mehl weizenmehl dinkelmehl roggenmehl stärke speisestärke maizena
    zucker puderzucker brauner zucker rohrzucker gelierzucker öl olivenöl sonnenblumenöl rapsöl kokosöl bratöl essig backen kuvertüre schokotropfen
    streusel mandeln gemahlene mandeln haselnüsse gemahlene nüsse kokosraspeln rosinen sultaninen marzipan gelatine tortenguss backmischung
    paniermehl semmelbrösel grieß hartweizengrieß sesam leinsamen chiasamen sonnenblumenkerne kürbiskerne pinienkerne walnüsse`,
  fruehstueck: `kaffee kaffeebohnen bohnenkaffee espresso kaffeepads pads kapseln kaffeekapseln instantkaffee tee schwarztee grüntee früchtetee
    kräutertee pfefferminztee kamillentee müsli muesli haferflocken cornflakes flakes granola porridge marmelade konfitüre gelee honig nutella
    nusscreme erdnussbutter brotaufstrich aufstrich zwieback kakaopulver ovomaltine`,
  suess: `schokolade schoki schokoriegel riegel pralinen gummibärchen gummibären haribo bonbons lutscher kaugummi lakritz chips kartoffelchips
    flips erdnussflips salzstangen brezeln knabberzeug nüsse erdnüsse cashews pistazien studentenfutter popcorn kekse plätzchen butterkekse
    waffeln lebkuchen spekulatius stollen dominosteine kuchen muffins eis speiseeis gummi süßigkeiten süßes müsliriegel cracker tuc`,
  getraenke: `wasser mineralwasser sprudel stilles wasser medium saft apfelsaft orangensaft multivitaminsaft traubensaft schorle apfelschorle spezi
    cola limo limonade fanta sprite eistee radler russ russn bier helles weißbier weizen weißbier dunkles pils export bockbier alkoholfreies kasten
    wein rotwein weißwein rosé sekt prosecco champagner schnaps obstler enzian likör whisky gin wodka rum energy energydrink red bull tonic
    ginger ale sirup holundersirup brause`,
  tk: `tiefkühl tk pizza tiefkühlpizza tk-pizza pommes pommes frites kroketten fischstäbchen tk-gemüse rahmspinat tiefkühlspinat erbsen tk
    beeren tk eiswürfel eis speiseeis tk-brötchen aufbackbrötchen kaiserschmarrn dampfnudeln germknödel`,
  drogerie: `klopapier toilettenpapier klorolle küchenrolle küchenpapier taschentücher tempo servietten zahnpasta zahnbürste zahnseide mundwasser
    shampoo spülung duschgel seife flüssigseife handseife deo deodorant rasierer rasierklingen rasierschaum creme bodylotion sonnencreme
    tampons binden slipeinlagen windeln feuchttücher wattepads wattestäbchen spülmittel spüli spülmaschinentabs tabs geschirrspültabs
    klarspüler spülmaschinensalz regeneriersalz waschmittel weichspüler fleckenentferner putzmittel allzweckreiniger glasreiniger badreiniger
    wc-reiniger entkalker schwamm schwämme spülschwamm putzlappen müllbeutel müllsäcke mülltüten alufolie frischhaltefolie backpapier
    gefrierbeutel batterien glühbirne kerzen teelichter streichhölzer feuerzeug haargummi haarspray gel kosmetik nagellack abschminktücher
    katzenfutter hundefutter katzenstreu tierfutter vogelfutter`,
  baumarkt: `schrauben dübel nägel bohrer hammer schraubenzieher akkuschrauber farbe wandfarbe lack pinsel rolle malerkrepp klebeband panzertape
    silikon kleber sekundenkleber holz bretter leiste kabel verlängerungskabel mehrfachstecker steckdose lampe leuchtmittel led erde blumenerde
    pflanzerde dünger rasendünger rasensamen samen saatgut blumen pflanzen topf blumentopf übertopf gießkanne schlauch gartenschlauch
    handschuhe arbeitshandschuhe schleifpapier werkzeug säge zange spachtel gips fugenmasse streusalz grillkohle anzünder brennholz`,
  apotheke: `tabletten medikamente ibuprofen paracetamol aspirin schmerztabletten nasenspray hustensaft halstabletten lutschtabletten pflaster
    verband mullbinde desinfektion desinfektionsmittel fieberthermometer vitamine vitamin magnesium zink hustenbonbons salbe wundsalbe
    augentropfen ohrentropfen kopfschmerztabletten tee apotheke rezept zeckenzange elektrolyte kohletabletten`,
};

// ---- Normalisierung & Wörterbuch aufbauen ----
function normWort(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\- ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const WOERTERBUCH = (() => {
  const map = new Map();
  for (const [cat, txt] of Object.entries(WOERTER)) {
    for (const w of txt.split(/\s+/)) {
      const n = normWort(w);
      if (n && !map.has(n)) map.set(n, cat);
    }
  }
  return map;
})();

// Liste der bekannten Wörter mit schöner Schreibweise (für Vorschläge beim Tippen)
const BEKANNTE_WOERTER = (() => {
  const set = new Map();
  for (const txt of Object.values(WOERTER)) {
    for (const w of txt.split(/\s+/)) {
      if (w.length < 3) continue;
      const pretty = w.charAt(0).toUpperCase() + w.slice(1);
      const n = normWort(w);
      if (!set.has(n)) set.set(n, pretty);
    }
  }
  return set;
})();

// Kategorie erraten: ganzes Wort → einzelne Wörter → Wortende (deutsche Komposita: „Vollkorntoast“ → „toast“)
function rateKategorie(name) {
  const n = normWort(name);
  if (!n) return "sonst";
  if (WOERTERBUCH.has(n)) return WOERTERBUCH.get(n);
  const teile = n.split(" ");
  for (let i = teile.length - 1; i >= 0; i--) {
    if (WOERTERBUCH.has(teile[i])) return WOERTERBUCH.get(teile[i]);
  }
  // längstes passendes Wortende suchen
  let best = null, bestLen = 0;
  for (let i = teile.length - 1; i >= 0; i--) {
    const t = teile[i];
    for (const [w, cat] of WOERTERBUCH) {
      if (w.length >= 3 && w.length > bestLen && !w.includes(" ") && (t.endsWith(w) || (w.length >= 5 && t.startsWith(w)))) {
        best = cat; bestLen = w.length;
      }
    }
    if (best) return best;
  }
  return "sonst";
}
