# Vista ampliada de notificacions iOS

Aquesta extensió és opcional i no està inclosa a la configuració actual de
l'app. Les notificacions remotes normals no la necessiten; iOS mostra la seva
presentació estàndard sense aquest target. No cal crear cap projecte nou
d'EAS ni de Firebase per activar push.

L'extensió `TrobarNotificationContent` és un target natiu generat pel plugin
`plugins/withNotificationContent.js`. La vista ampliada utilitza grana `#7A0033`,
text blanc i les fonts Barlow incloses; el bàner breu i la capçalera els controla
iOS. El contingut és el títol, subtítol i cos reals de la notificació. La vista
admet Dynamic Type i desplaçament del text llarg, pendents de verificació nativa.

## Contracte d'integració

- Categoria exacta: `TROBAR_EXPANDED`. L'app l'ha de registrar com a categoria
  iOS; el payload APNs ha de portar `aps.category` amb el mateix valor. En una
  notificació local d'Expo, el camp és `categoryIdentifier`; en un missatge
  enviat a Expo Push Service és `categoryId`.
- La prova de Configuració programa una notificació **local**; no comprova cap
  servei remot ni garanteix la presentació per iOS.
- L'extensió no necessita App Group si no comparteix dades amb l'app. El permís
  push continua sent el de l'app; el target té identificador propi
  `com.trobar.app.notificationcontent` i requereix perfil de signatura propi.
- `extra.eas.build.experimental.ios.appExtensions` és declarat pel plugin abans
  de la generació. EAS CNG executa el plugin durant prebuild i ha de resoldre
  les credencials del target. No cal una service extension ni `mutable-content`
  només per mostrar aquesta vista.

## Abans de distribuir

La generació del projecte es prova amb la plantilla Expo instal·lada, però això
no substitueix Xcode. En una build iOS real, comprovar target i embedding,
signatura, coincidència de `CFBundleVersion`/versió amb l'app (especialment amb
la versió remota EAS), i que la categoria del payload coincideix. A l'iPhone,
provar notificació local en segon pla, vista ampliada, títol/subtítol/cos llargs,
Dynamic Type, VoiceOver, scroll, permís denegat i recuperació. Verificar també
un payload remot quan el servei estigui disponible. No afirmar recepció remota
basant-se en la prova local.
