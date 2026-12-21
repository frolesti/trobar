# Criteri editorial del producte

- Els textos de l'app han de respondre a les necessitats reals del producte i de les persones que l'utilitzen, no a la conversa amb el desenvolupador.
- No converteixis prompts, justificacions dels canvis o intents d'obtenir aprovació en copy de la interfície.
- Conserva els textos existents en fer canvis visuals o tècnics. Modifica'ls només quan es demani o quan un canvi funcional ho requereixi, sense explicar funcionalitats que no necessiten explicació.
- Escriu copy estable, natural i orientat a l'usuari final. No hi facis referències a peticions anteriors, processos d'implementació o decisions internes.

## Agent de disseny de l'app per defecte

- En tasques que modifiquin l'estètica o la UX/UI de l'app React Native/Expo
  (inclosa la seva versió web), utilitza per defecte l'agent
  **Trobar App Design**, definit a [app-design.agent.md](agents/app-design.agent.md).
  Inclou canvis de pantalles, formularis, targetes, modals, botons, textos,
  jerarquia, espaiat, tipografia, accessibilitat visual i responsive.
- En aquests canvis, exigeix alhora identitat visual pròpia de troBar i
  accessibilitat: significats no dependents només del color, contrast mesurat,
  adaptació a baixa visió i text ampliat. L'agent ha d'indicar què ha verificat
  i què queda pendent, sense presentar una simulació com a prova amb usuaris.
- Mantén patrons compartits coherents per a controls equivalents i exigeix
  comparatives abans/després en els canvis visuals, amb les mateixes condicions
  de prova. En passades globals, explicita la cobertura real de pantalles;
  les proves amb persones queden fora de la comprovació rutinària actual.
- Deriva-li el canvi visual abans d'editar: dona-li l'objectiu, l'abast,
  les captures disponibles i què s'ha de conservar. L'agent ha d'implementar
  i validar el resultat, no només assessorar. No dupliquis la seva feina
  en paral·lel; en tasques mixtes, ocupa't separadament de la part no visual.
- No activis aquest agent per a canvis només de backend, dades, Stripe,
  desplegaments, el web comercial o Figma. No encadenis altres agents de
  disseny per a la mateixa tasca.
- Si l'agent encara no apareix entre els disponibles de la sessió, informa
  que cal recarregar-ne la descoberta o iniciar una conversa nova. Fins
  aleshores, segueix directament el seu workflow i explicita que no s'ha
  pogut invocar; no afirmis que s'ha utilitzat un agent que no s'ha executat.
