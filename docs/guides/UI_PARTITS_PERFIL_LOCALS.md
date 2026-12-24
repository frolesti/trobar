# UI de partits, perfil i incidències de local

## Comportament esperat

- Mapa i Partits: data i jornada o fase i eliminatòria comparteixen fila. Amb text ampliat i anada/tornada s’omet el dia de la setmana visual, no la data accessible. Es permet replegar contingut excepcionalment llarg. «Proper partit» queda a sota al mapa. Els dos beixos es mantenen i la categoria es comunica al lector de pantalla.
- Escuts de 36/44 unitats en lloc de 30/38 i logotip de competició de 36 × 38 dins del mateix espai, amb ajust `contain`. Historial: conservar la càrrega anterior, l’àrea d’activació i la separació entre mesos.
- Perfil: la mascota decorativa no és l’avatar. No es mostra l’avís incondicional de manca de disponibilitat. Els resultats de permisos, registre i errors continuen generant els avisos corresponents.
- Local: els vots no reserven espai per a un avís inexistent. L’enllaç té subratllat de 2 px a 0,4 em al web; en natiu és una línia sota el bloc amb 4 unitats de separació, no una línia per cada rengle. El motiu seleccionat és l’assumpte enviat. Contacte general conserva el camp i la validació.

## Comprovació local

```sh
node --test tests/testMatchCard.cjs tests/testMatchesScreen.cjs tests/testProfileScreen.cjs tests/testSettingsSearchUX.cjs tests/testBarCommunityVotes.cjs tests/testMapControlVisuals.cjs tests/testContactScreen.cjs
node node_modules/typescript/bin/tsc --noEmit
```

77 proves superades. Inclouen canvi de partit i filtre, historial, avatar, permisos denegats i registre fallit, selecció i reintent dels vots, validació, conservació d’esborranys i enviament simulat d’ambdós formularis.

Comparatives `UI24-{320,390}-{100,200}.png`: components React Native Web en Chrome amb Barlow i dades fictícies, abans a l’esquerra. Quatre escenes: targetes i vots aïllats, Partits, Perfil amb preferències i incidència de local. Text al 200% simulat duplicant mides i interlineats de regles CSS en px; no afecta tots els estils en línia. Captures de seccions, no recorreguts complets.

| Alçada en px CSS, abans → després | 320 normal | 390 normal | 320 ampliat | 390 ampliat |
|---|---:|---:|---:|---:|
| Mapa, J18 | 136 → 128 | 136 → 128 | 382 → 364 | 346 → 328 |
| Resultat, 1/2 Anada | 196 → 186 | 154 → 146 | 416 → 362 | 416 → 362 |

A 320 normal, la primera targeta puja de y=276 a 252; la fletxa manté 44 × 44. Vots de 48 com a mínim i centres verticals dels dos recomptes i l’avís coincidents (510 normal, 1030 ampliat). Sense desbordament horitzontal detectat als elements mesurats. A 320, comprovació separada de zoom CSS al 200% sense desbordament del document, focus inicial de 2 px, activació de filtre i selecció per teclat i clic a l’historial.

Contrast WCAG calculat amb colors CSS i fons efectius: jornada 6,41:1, fase 7,61:1, data 9,09–10,78:1, pregunta de vots 14,23:1, enllaç 9,09:1, blanc/grana 11,20:1, contorn de les opcions sobre grana 4,42:1 després de compondre l’opacitat. En grisos i simulacions de protanopia, deuteranopia i tritanopia es distingeixen el polze ple del buit i l’opció plena de les perfilades. Els beixos sols no identifiquen inequívocament la categoria.

Límits: no s’ha renderitzat el mapa complet ni el proveïdor. Serveis, navegació i adaptadors d’imatge aïllats; el tint dels logotips pot diferir. Sense prova física de notificacions, Dynamic Type, teclat natiu, VoiceOver/TalkBack ni proves amb persones. No és una certificació WCAG ni de lliurament remot.

## Ajust posterior: marge inferior del mapa

Només al mapa, `mapTeamsCompact` deixa 12 unitats RN (abans 2) sota tota la fila d’equips i horari. Es manté `minHeight: 76` sense fixar l’alçada. Partits no utilitza aquest estil.

`marge-mapa.png`: pila real aïllada en Chrome amb React Native Web, dades de prova i imatges locals. A 320, 390 i 402 px, amb text al 100% i al 200% simulat, la distància entre la caixa més baixa i l’interior del contorn passa de 2 a 12 px CSS. Sense retalls visibles ni canvis de Barlow, escuts (36 × 36) o contrast de text (mínim 6,41:1).

| Alçada de la targeta frontal (px CSS) | 100% | 200% a 320 | 200% a 390/402 |
|---|---:|---:|---:|
| SD Eibar – FC Barcelona, Horari per confirmar | 131 → 141 | 327 → 337 | 327 → 337 |
| RCD Espanyol de Barcelona – FC Barcelona, 21:00 | 128 → 138 | 364 → 374 | 328 → 338 |
