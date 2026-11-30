!macro customUnInstall
  ; Pulizia della cache degli aggiornamenti (sempre).
  RMDir /r "$LOCALAPPDATA\reception-bnb-updater"
  ; I dati (prenotazioni, ospiti, impostazioni) si cancellano solo se l'utente lo conferma.
  ; In disinstallazione silenziosa (aggiornamenti automatici) la risposta e' No: i dati restano.
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Vuoi eliminare anche i dati di Reception (prenotazioni, ospiti, spese, impostazioni)?$\r$\n$\r$\nSe hai fatto una copia di sicurezza o non ti servono piu', scegli Si. Se pensi di reinstallare il programma, scegli No." /SD IDNO IDYES reception_del_data IDNO reception_keep_data
  reception_del_data:
    RMDir /r "$APPDATA\Reception"
  reception_keep_data:
!macroend
