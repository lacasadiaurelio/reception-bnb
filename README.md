# Reception

Gestionale per B&B e appartamenti: calendario, prenotazioni dirette, lettura dei calendari iCal di Booking.com, arrivi e partenze, pulizie, preventivi in PDF, spese e report stagionale.

- Programma per Windows, i dati restano sul PC (cartella `%APPDATA%\Reception`).
- Le impostazioni dell'attività (nome, telefono, logo, link) si inseriscono nel programma; nel codice non c'è nessun dato personale.
- Aggiornamenti dal programma stesso (Impostazioni → Controlla aggiornamenti), tramite le Releases di questo repository.

## Sviluppo
```
npm install
npm start
```

## Pubblicare una versione
1. Aumenta `version` in `package.json`.
2. `git tag vX.Y.Z && git push --tags`: GitHub Actions costruisce l'installer e crea la Release.
