# Ammiragli allo sbaraglio

Battaglia navale in 3D da giocare online, in due o in tre, con sei flotte che si possono mescolare.
Si gioca su https://seasick.lorenzozuin.com.
Ogni flotta ha nove navi: una da 5 caselle, una da 4, tre da 3, due da 2 e due da 1. In partita c'è una chat con le reazioni, che sparisce con la stanza.

## Comandi

| Comando | Cosa fa |
| --- | --- |
| `npm run build` | Prepara il gioco in `dist` |
| `npm run serve` | Avvia tutto in locale su http://localhost:8787 (prima serve `build`) |
| `npm test` | Prova le regole |
| `npm run sim` | Gioca partite complete contro il server locale. Accetta un altro indirizzo e le parti da provare: `npm run sim -- https://… folla,bot`. Le parti `1v1` e `1v1v1` scrivono in classifica |
| `npm run deploy` | Controlla i tipi, prova le regole, prepara il gioco e lo rilascia su Cloudflare |

## Com'è fatto

- `src/shared`: regole e messaggi, usati dal gioco e dal server.
- `src/server`: un Worker con tre Durable Object. `Room` è la stanza e decide ogni tiro, `Port` abbina chi cerca una partita veloce, `Scores` tiene la classifica del giorno, che si azzera a mezzanotte.
- `src/client`: interfaccia, suoni e scena 3D. Le navi sono costruite dal codice in `src/client/three/ships`, un file per flotta.
- `test/galleria.html`: tutte le navi in fila, da aprire con `npx vite` all'indirizzo `/test/galleria.html?stile=pirati`.

Il server non manda mai al browser la posizione delle navi avversarie ancora a galla.
Le partite con i bot non entrano in classifica.
