# Ammiragli allo sbaraglio

Battaglia navale in 3D da giocare online, in due o in tre, con sei flotte che si possono mescolare.
Si gioca su https://seasick.lorenzozuin.com.
Nel mare grande, 10 × 10, ogni flotta ha nove navi: una da 5 caselle, una da 4, tre da 3, due da 2 e due da 1.
Nel mare piccolo, 5 × 5, le navi sono quattro: una da 3 caselle, due da 2 e una da 1. Si sceglie al porto, per due o per tre. In partita c'è una chat con le reazioni, che sparisce con la stanza.

## Mosse speciali e serie

Lo stile della nave più lunga decide la mossa speciale, una sola per partita. Se la nave affonda prima, la mossa va a fondo con lei.

| Stile | Mossa | Cosa fa |
| --- | --- | --- |
| Marina | Sonar | Dice quante navi ci sono in un quadrato di nove caselle, poi si spara |
| Pirati | Palla incatenata | Colpisce tre caselle in fila con un tiro solo |
| Paperelle | Papera esca | Sembra una nave colpita. Chi la scopre salta un turno |
| Serenissima | Acqua alta | Sposta una nave senza colpi e cancella fino a dodici tiri a vuoto (quattro nel mare piccolo), poi si spara |
| Galattica | Raggio traente | Un avversario salta il prossimo turno, poi si spara |
| Buffet | Abbuffata | Se il tiro va a segno, ce ne sono altri due anche a vuoto |

Chi apre una stanza può spegnere le mosse e scegliere una serie: in due vince chi arriva a due partite su tre o a tre su cinque, in tre chi arriva per primo a due o a tre vittorie. Con «Trova avversari» si gioca sempre una partita sola, con le mosse.

A fine partita si può fare una cartolina con la propria flotta, da mandare agli amici: la disegna il browser e non passa dal server.

## Comandi

| Comando | Cosa fa |
| --- | --- |
| `npm run build` | Prepara il gioco in `dist` |
| `npm run serve` | Avvia tutto in locale su http://localhost:8787 (prima serve `build`) |
| `npm test` | Prova le regole, le mosse e la stanza del server, con partite intere giocate dai bot |
| `npm run sim` | Gioca partite complete contro il server locale. Accetta un altro indirizzo e le parti da provare: `npm run sim -- https://… folla,bot`. La parte `calma` scrive in classifica |
| `npm run deploy` | Controlla i tipi, prova le regole, prepara il gioco e lo rilascia su Cloudflare |

## Classifica e nomi

La classifica si azzera da sola a mezzanotte. Per azzerarla prima, nella pagina [Durable Objects](https://dash.cloudflare.com/?to=/:account/workers/durable-objects) di Cloudflare apri lo spazio che finisce con `Scores`, premi **Data Studio**, scrivi il nome `classifica` ed esegui:

```sql
DELETE FROM scores;
```

Per togliere un solo giocatore: `DELETE FROM scores WHERE nick = 'Nome';`. La cancellazione è definitiva.

I nomi volgari sono fermati da `src/shared/names.ts`, sia nella pagina sia sul server. Per vietare un'altra parola basta aggiungerla lì: sparisce anche dalla classifica già salvata.

## Com'è fatto

- `src/shared`: regole e messaggi, usati dal gioco e dal server.
- `src/server`: un Worker con tre Durable Object. `Room` è la stanza e decide ogni tiro, `Port` abbina chi cerca una partita veloce, `Scores` tiene la classifica del giorno, che si azzera a mezzanotte.
- `src/shared/moves.ts`: quello che serve al gioco e al server per le mosse speciali.
- `src/client`: interfaccia, suoni e scena 3D. Le navi sono costruite dal codice in `src/client/three/ships`, un file per flotta.
- `test/galleria.html`: tutte le navi in fila, da aprire con `npx vite` all'indirizzo `/test/galleria.html?stile=pirati`.

Il server non manda mai al browser la posizione delle navi avversarie ancora a galla.
Le partite con i bot non entrano in classifica.
Non ci entrano nemmeno quelle più corte di metà delle animazioni dei loro tiri (`LEAST` in `src/server/room.ts`): le ha giocate un programma.
Ogni giocatore ha al massimo 20 partite valide al giorno (`DAY_MAX` in `src/server/scores.ts`).
