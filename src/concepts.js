// Bedeutungen, ihre Umschreibungen (Bestimmung + Grundwort) und Wege des Bedeutungswandels.
// '@' steht für das bisherige eigene Wort, etwa „Vogel-Ei“ für „Ei“.
const raw = `
Natur
wasser|Wasser|regen meer,trinken @
feuer|Feuer|warm licht,baum licht
erde|Erde|garten stein,fuss stein
stein|Stein|berg knochen,erde knochen
berg|Berg|gross stein,himmel erde
sonne|Sonne|tag feuer,himmel auge,tag stern
mond|Mond|nacht sonne,nacht licht,nacht auge
stern|Stern|klein licht,nacht feuer,klein mond
himmel|Himmel|stern haus,stern meer,vogel weg
wind|Wind|himmel atem,meer atem|laut
regen|Regen|himmel wasser,wind wasser
nacht|Nacht|mond tag,schlafen tag
tag|Tag|sonne weg,sonne licht
monat|Monat|mond weg,mond @
licht|Licht|sonne blatt,tag feuer
weg|Weg|gehen erde,fuss erde
Meer
meer|Meer|salz wasser,gross wasser
welle|Welle|meer berg,wasser berg|laut
insel|Insel|meer erde,klein erde,meer berg
ufer|Ufer|wasser mund,meer weg
boot|Boot|meer haus,wasser baum,welle fuss
fisch|Fisch|wasser vogel,meer essen
hai|Hai|gross fisch,zahn fisch,blut fisch|tabu
muschel|Muschel|meer ohr,stein fisch
salz|Salz|meer stein,meer blut
netz|Netz|fisch hand,fisch haus
Tiere und Pflanzen
vogel|Vogel|himmel fisch,wind kind|laut
ei|Ei|vogel stein,vogel @,vogel same
baum|Baum|gross wurzel,blatt mensch
blatt|Blatt|baum hand,baum zunge,baum haut
wurzel|Wurzel|baum fuss,erde hand
frucht|Frucht|baum ei,baum kind
same|Same|frucht herz,baum ei
Körper
auge|Auge|sehen stein,sehen frucht,kopf stern
ohr|Ohr|kopf muschel,kopf blatt
mund|Mund|essen weg,kopf ufer
zahn|Zahn|mund stein,mund knochen
zunge|Zunge|mund blatt,mund fisch
hand|Hand|geben wurzel,fuenf wurzel
fuss|Fuß|gehen hand,gehen wurzel
kopf|Kopf|haut berg,knochen topf,auge haus
herz|Herz|blut stein,blut frucht,blut haus
blut|Blut|herz wasser,warm wasser||tabu
knochen|Knochen|mensch stein,tod baum
haut|Haut|mensch blatt,blut haus
atem|Atem|mund wind,herz wind
Menschen
mensch|Mensch|insel kind,sprechen kind
mutter|Mutter|geben mensch,haus herz
vater|Vater|alt mensch,gross mensch
kind|Kind|klein mensch,neu mensch
freund|Freund|herz mensch,gut mensch,feuer mensch
fremder|Fremder|boot mensch,welle mensch,neu mensch
haus|Haus|feuer stein,schlafen baum,mensch muschel
name|Name|mensch wort,geist wort|tabu
wort|Wort|mund atem,zunge stein,sprechen @
sprache|Sprache|zunge weg,mund weg,insel wort
lied|Lied|vogel wort,herz wort,wind wort|laut
traum|Traum|nacht weg,schlafen wort,schlafen auge
geist|Geist|tod atem,tod mensch,nacht mensch|tabu
tod|Tod|gross nacht,alt schlafen,atem nacht|tabu
Tun
gehen|gehen|fuss geben,weg geben
sehen|sehen|auge geben,auge gehen
essen|essen|mund geben,zahn geben
trinken|trinken|wasser essen,mund wasser
schlafen|schlafen|nacht gehen,traum gehen
sprechen|sprechen|wort geben,zunge gehen
geben|geben|hand gehen,hand @
Eigenschaften
gross|groß|berg gleich,alt baum
klein|klein|kind gleich,neu blatt,same gleich
alt|alt|stein gleich,gross tag
neu|neu|kind tag,ei gleich
gut|gut|herz warm,frucht gleich,sonne gleich
warm|warm|sonne gleich,feuer gleich
gleich|gleich|zwei auge,eins haut
Zahlen
eins|eins|klein hand,neu hand
zwei|zwei|eins eins,auge gleich
fuenf|fünf|hand @,gross hand
Errungenschaften
topf|Topf|feuer muschel,erde haut,erde mund|neu250
garten|Garten|same haus,wurzel haus,frucht erde|neu350
segel|Segel|wind haut,wind blatt,boot blatt|neu450
brot|Brot|feuer frucht,wurzel stein,same stein|neu600
haeuptling|Häuptling|gross vater,kopf mensch,insel vater|neu700
bier|Bier|lied wasser,frucht wasser,brot wasser|neu850
tempel|Tempel|geist haus,himmel haus,stein haus|neu1000
markt|Markt|fremder ufer,geben ufer,boot haus|neu1150
kupfer|Kupfer|sonne stein,feuer stein,blut stein|neu1300
seekarte|Seekarte|stern weg,welle wort,meer haut|neu1500
schrift|Schrift|stein wort,auge wort,blatt wort|neu1700`;

export const CONCEPTS = [];
let group = '';
for (const line of raw.trim().split('\n')) {
  if (!line.includes('|')) { group = line; continue; }
  const [id, gloss, recipes, ...flags] = line.split('|');
  const f = flags.join(' ');
  const inv = f.match(/neu(\d+)/);
  CONCEPTS.push({
    id, gloss, group,
    recipes: recipes.split(',').map((r) => r.split(' ')),
    sound: f.includes('laut'), taboo: f.includes('tabu'),
    from: inv ? +inv[1] : 0,
  });
}
export const CONCEPT = Object.fromEntries(CONCEPTS.map((c) => [c.id, c]));
export const CORE = CONCEPTS.filter((c) => !c.from);
export const INVENTIONS = CONCEPTS.filter((c) => c.from);

// Das Wort für A bekommt die Bedeutung B, weil …
export const SHIFTS = `
mond>monat>Wer den Mond beobachtet, zählt die Monate.
sonne>tag>Ein Tag dauert von Sonne zu Sonne.
tag>licht>Mit dem Tag kommt das Licht.
licht>tag>Es ist Tag, solange es hell ist.
feuer>haus>Wo das Feuer brennt, ist man zu Hause.
feuer>warm>Was wie Feuer ist, ist warm.
sonne>warm>Was die Sonne bescheint, ist warm.
zunge>sprache>Mit der Zunge wird gesprochen.
mund>wort>Aus dem Mund kommen die Worte.
wort>sprache>Viele Worte sind eine Sprache.
lied>wort>Überliefert wird, was man singen kann.
wind>atem>Der Atem ist ein kleiner Wind.
atem>geist>Wer nicht mehr atmet, hat seinen Geist verloren.
wind>geist>Der Wind bewegt Dinge und bleibt unsichtbar.
traum>geist>Im Traum begegnet man den Verstorbenen.
schlafen>traum>Im Schlaf kommen die Träume.
nacht>traum>Träume gehören der Nacht.
schlafen>tod>Man sagt lieber, jemand schlafe.
nacht>tod>Die große Nacht ist ein sanftes Wort für den Tod.
gehen>tod>Man sagt lieber, jemand sei gegangen.
geist>name>Im Namen lebt der Geist weiter.
baum>boot>Boote werden aus einem einzigen Stamm gehauen.
stein>berg>Der Berg ist ein einziger großer Stein.
berg>insel>Vom Boot aus ist jede Insel ein Berg.
erde>insel>Die eigene Insel ist das ganze Land.
welle>meer>Auf offener See gibt es nur Wellen.
ufer>insel>Wer das Ufer erreicht, hat die Insel erreicht.
wasser>regen>Auf kleinen Inseln kommt alles Wasser vom Himmel.
himmel>regen>Man sagt: Der Himmel fällt.
wasser>trinken>Wasser ist zum Trinken da.
meer>salz>Das Meer lässt sein Salz am Ufer zurück.
muschel>ohr>In der Muschel hört man das Meer.
stein>zahn>Zähne sind die Steine im Mund.
stein>ei>Ein Ei liegt im Nest wie ein Stein.
ei>same>Aus beiden schlüpft etwas Neues.
same>frucht>Man nennt das Ganze nach seinem Kern.
frucht>gut>Reife Früchte schmecken gut.
frucht>kind>Kinder sind die Früchte der Familie.
haut>blatt>Blätter sind die Haut der Bäume.
hand>fuenf>Eine Hand hat fünf Finger.
hand>geben>Gegeben wird mit der Hand.
fuss>gehen>Gegangen wird mit dem Fuß.
fuss>wurzel>Der Baum steht auf seinen Wurzeln.
weg>gehen>Auf dem Weg geht man.
auge>sehen>Gesehen wird mit dem Auge.
stern>auge>Augen leuchten wie Sterne.
mund>essen>Gegessen wird mit dem Mund.
zahn>essen>Gegessen wird mit den Zähnen.
kopf>mensch>Menschen werden nach Köpfen gezählt.
name>mensch>Ein Mensch ist, wer einen Namen hat.
fremder>freund>Der Gast wird zum Freund.
mensch>freund>Einer von uns ist ein Freund.
herz>freund>Einen Freund nennt man „mein Herz“.
herz>gut>Was von Herzen kommt, ist gut.
blut>herz>Das Herz ist voller Blut.
kind>klein>Kinder sind klein.
kind>neu>Was eben geboren ist, ist neu.
vater>alt>Der Vater ist der Ältere.
alt>gross>Was alt ist, ist groß gewachsen.
gross>vater>„Der Große“ ist ein Ehrenname für den Vater.
alt>vater>„Der Alte“ ist ein Ehrenname für den Vater.
eins>gleich>Zwei Dinge, die eins sind, sind gleich.
zwei>freund>Freunde sind zu zweit.
vater>haeuptling>Der Häuptling ist der Vater aller.
kopf>haeuptling>Der Häuptling ist der Kopf der Insel.
muschel>topf>Die ersten Töpfe waren große Muscheln.
blatt>segel>Die ersten Segel waren aus Blättern geflochten.
haut>segel>Segel werden aus Häuten genäht.
ufer>markt>Gehandelt wird am Ufer.
haus>tempel>Der Tempel ist das Haus schlechthin.
stern>seekarte>Die Sterne sind die älteste Karte.
frucht>bier>Bier wird aus Früchten gebraut.`.trim().split('\n').map((l) => {
  const [from, to, why] = l.split('>');
  return { from, to, why };
});
