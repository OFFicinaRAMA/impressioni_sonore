# Impressione sonora · mappa e server

Il sito dei telefoni (`index.html`) e la mappa dell'androne (`mappa.html`) si parlano attraverso `server.js`, un piccolo server che gira sul tuo computer. Quando qualcuno tocca LASCIA, il telefono rende il mix (20 secondi, con gli effetti e le forme della traccia), lo manda al server con postura e posizione GPS, e la mappa sull'iPad lo mostra entro pochi secondi nel punto in cui è stato registrato.

Le impressioni restano sul computer, nella cartella `dati/`: `dati/impressioni.json` (elenco e forme) e `dati/audio/<numero>.wav` (il suono). La cartella non va su GitHub.

## Cosa serve

- Node.js 18 o successivo (https://nodejs.org). Il server non ha dipendenze: niente `npm install`.
- `cloudflared` per dare al computer un indirizzo HTTPS. Su Mac: `brew install cloudflared`. Su Windows: `winget install Cloudflare.cloudflared`.

L'HTTPS è obbligatorio: senza, il telefono non concede il microfono e la posizione.

## La sera dell'evento

1. Scarica la repository e apri un terminale nella cartella:

   ```
   node server.js
   ```

   Il server parte sulla porta 8080 e scrive quante impressioni ha già in archivio.

2. In un secondo terminale:

   ```
   cloudflared tunnel --url http://localhost:8080
   ```

   Dopo qualche secondo compare un indirizzo del tipo `https://parole-a-caso.trycloudflare.com`. Cambia ogni volta che riavvii il tunnel.

3. Con quell'indirizzo:
   - telefoni: `https://parole-a-caso.trycloudflare.com/` (è il sito servito dal tuo computer, già collegato; mettilo nel QR code);
   - iPad nell'androne: `https://parole-a-caso.trycloudflare.com/mappa.html` (in Safari, poi Condividi > Aggiungi a Home per averla a tutto schermo).

In alternativa i telefoni possono usare il sito su GitHub Pages indicando il server una volta:
`https://dekamoremusic-web.github.io/fotografia-sonora-wildcare/?server=https://parole-a-caso.trycloudflare.com`
Il telefono ricorda il server; se il tunnel cambia indirizzo basta riaprire il link con il nuovo `?server=`. Vale lo stesso per `mappa.html?server=...`.

## Da sapere

- Se il computer va in stop, il tunnel si interrompe: tienilo in carica e disattiva lo stop.
- Se l'invio fallisce, il telefono mostra "riprova l'invio" e tiene il suono già pronto.
- Senza GPS l'impressione viene disposta intorno all'androne e nel pannello compare "posizione mancante".
- Le coordinate della SMS Rifredi in `mappa.html` (`CENTER`) vengono dal primo prototipo e vanno verificate sul posto.
- La modalità dimostrazione non invia nulla.
- Per ricominciare da zero, sposta o rinomina la cartella `dati/` a server spento.
- Il fondo della mappa (OpenFreeMap) e MapLibre arrivano da internet: l'iPad deve essere collegato.

## Indirizzi del server

- `GET /api/ping`: controlla che il server sia acceso.
- `GET /api/impressioni?dopo=<numero>`: elenco delle impressioni successive a quel numero.
- `POST /api/impressioni`: `{ meta, wav }` con il WAV in base64 (massimo 25 MB).
