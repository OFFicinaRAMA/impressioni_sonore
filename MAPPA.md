# Impressione sonora · mappa e server

Il sito dei telefoni (`index.html`) e la mappa dell'androne (`mappa.html`) sono su GitHub Pages e si parlano attraverso `server.js`, che gira su un server Oracle Cloud (Always Free) dentro Portainer. Quando qualcuno tocca LASCIA, il telefono rende il mix (20 secondi, con gli effetti e le forme della traccia), lo manda al server con postura e posizione GPS, e la mappa sull'iPad lo mostra entro pochi secondi nel punto in cui è stato registrato.

## Indirizzi

- telefoni (QR code): `https://officinarama.github.io/impressioni_sonore/`
- mappa per l'iPad: `https://officinarama.github.io/impressioni_sonore/mappa.html` (in Safari, poi Condividi > Aggiungi a Home per averla a tutto schermo)
- dalla schermata finale del telefono si apre `mappa.html#n=<numero>`: la mappa si centra sulla propria impressione e la apre
- server: `https://158-180-231-253.sslip.io` (scritto in `SERVER_FISSO`, in cima alla sezione di invio di `index.html` e `mappa.html`)

Non serve più aggiungere `?server=` agli indirizzi. Resta possibile per le prove (`?server=https://altro-indirizzo`): ha la precedenza sul server fisso e il telefono lo ricorda, quindi dopo una prova riapri il link con l'indirizzo giusto.

## Sulla mappa

- **Collegare:** tieni premuta un'impressione e trascina il dito verso un'altra. Compare un filo tratteggiato. Massimo 3 impressioni: collegandone una quarta si scioglie il collegamento più vecchio (quello che non tocca l'impressione da cui parte il filo) e un avviso dice quale è uscita.
- **Ascoltare il flusso:** PLAY/STOP nel riquadro in basso a destra. Le impressioni collegate partono insieme e girano in loop; i collegamenti restano anche a flusso fermo. Un cursore per ciascuna regola il volume, anche mentre suonano.
- **Limiter:** tutto l'audio della mappa passa da compressore, limitatore e clip morbido con tetto a −1 dBFS (provato: tre sinusoidi a piena scala insieme escono a −1,8 dBFS).
- **Percorso del cono:** col cono ogni traccia salva il suo punto GPS e la direzione della bussola (media durante la registrazione; su iPhone il permesso si chiede quando si sceglie il cono). Da vicino la mappa mostra la linea tonica → segnale → soundmark con tre frecce orientate; quando il percorso sullo schermo è più corto di 40 px torna un solo segno. Senza bussola la freccia punta verso il punto successivo. Col cuscino resta un solo punto, media dei punti delle tracce pesata sulla precisione.
- **Cancellare:** tocca un'impressione, poi ⋯ > Cancella impressione, e scrivi la password. La password si chiede a ogni cancellazione e non viene ricordata; distingue maiuscole e minuscole. È scritta in `server.js` solo come impronta (la repository è pubblica): lì c'è anche il comando per cambiarla. Dopo 5 password sbagliate dallo stesso indirizzo il server blocca la cancellazione per un minuto. Le impressioni cancellate finiscono in `dati/cancellate/` e `dati/cancellate.json`, recuperabili a mano; i loro numeri non vengono riusati. La variabile `CANCELLA_PIN` non serve più.

## Il server

Stack Portainer `impressioni`, due container:
- `impressioni`: `node:20-alpine`, scarica questa repository e avvia `server.js` (porta 8080 interna). A ogni riavvio del container aggiorna il codice con `git pull`.
- `impressioni-https`: Caddy, certificato HTTPS automatico per `158-180-231-253.sslip.io` (porte 80 e 443 aperte su Oracle e su Ubuntu).

Le impressioni restano nel volume Docker `impressioni_sito`, cartella `dati/`: `dati/impressioni.json` (elenco e forme) e `dati/audio/<numero>.wav` (il suono). La cartella non va su GitHub. Fai una copia dei dati fuori da Oracle dopo ogni giornata.

L'HTTPS è obbligatorio: senza, il telefono non concede il microfono e la posizione, e il browser blocca l'invio dalla pagina di GitHub.

## In alternativa: il server sul tuo computer

`node server.js` (porta 8080) e in un secondo terminale `cloudflared tunnel --url http://localhost:8080`. Compare un indirizzo `https://parole-a-caso.trycloudflare.com` che cambia a ogni riavvio: va indicato una volta con `?server=` sul sito di GitHub Pages, oppure si apre direttamente (il sito servito dal computer usa il proprio indirizzo).

## Da sapere

- Se l'invio fallisce, il telefono mostra "riprova l'invio" e tiene il suono già pronto.
- Senza GPS l'impressione viene disposta intorno all'androne e nel pannello compare "posizione mancante".
- Le coordinate della SMS Rifredi in `mappa.html` (`CENTER`) vengono dal primo prototipo e vanno verificate sul posto.
- La modalità dimostrazione non invia nulla.
- Il sito dei telefoni c'è anche in inglese: si cambia lingua toccando la bandiera in alto a destra nel tutorial, e il telefono la ricorda. Le traduzioni sono nel dizionario `EN` in cima allo script di `index.html`; i dati inviati alla mappa restano uguali nelle due lingue.
- Per ricominciare da zero, ferma lo stack e sposta o rinomina la cartella `dati/` nel volume.
- Il fondo della mappa (OpenFreeMap) e MapLibre arrivano da internet: l'iPad deve essere collegato.

## Indirizzi del server

- `GET /api/ping`: controlla che il server sia acceso.
- `GET /api/impressioni?dopo=<numero>`: elenco delle impressioni successive a quel numero.
- `POST /api/impressioni`: `{ meta, wav }` con il WAV in base64 (massimo 25 MB).
