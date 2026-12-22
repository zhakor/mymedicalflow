//! Stampa in PDF del contenuto della finestra, con il motore di WebView2.
//!
//! Tauri non espone questa funzione, quindi si usa direttamente
//! `ICoreWebView2_7::PrintToPdf`: nessuna finestra di stampa, testo
//! selezionabile e nessun dato fuori dal PC. Che cosa finisce sul foglio lo
//! decidono gli stili di stampa della pagina (vedi `src/lib/reportFatture.ts`).

/// Scrive il PDF in A4 orizzontale nel percorso scelto dall'utente e lo apre.
#[tauri::command]
pub async fn stampa_pdf(window: tauri::WebviewWindow, percorso: String) -> Result<(), String> {
    let path = std::path::PathBuf::from(&percorso);
    // Il file viene aperto subito dopo: può essere solo un PDF
    if !path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("pdf"))
    {
        return Err("Il nome del file deve finire con .pdf.".into());
    }

    scrivi_pdf(&window, percorso).await?;

    // Il PDF è già salvato: se non c'è un lettore predefinito non è un errore
    let _ = open::that_detached(&path);
    Ok(())
}

#[cfg(windows)]
pub async fn scrivi_pdf(window: &tauri::WebviewWindow, percorso: String) -> Result<(), String> {
    let (tx, mut rx) = tauri::async_runtime::channel::<Result<(), String>>(1);
    let esito = tx.clone();
    window
        .with_webview(move |webview| {
            // Gira sul thread della finestra: qui si avvia soltanto, il
            // risultato arriva dalla richiamata di WebView2
            if let Err(e) = unsafe { avvia(&webview.controller(), &percorso, tx) } {
                let _ = esito.try_send(Err(format!("Stampa in PDF non disponibile: {e}")));
            }
        })
        .map_err(|e| format!("Stampa in PDF non disponibile: {e}"))?;
    rx.recv()
        .await
        .unwrap_or_else(|| Err("La stampa in PDF si è interrotta.".into()))
}

#[cfg(windows)]
unsafe fn avvia(
    controller: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Controller,
    percorso: &str,
    tx: tauri::async_runtime::Sender<Result<(), String>>,
) -> windows::core::Result<()> {
    use webview2_com::{Microsoft::Web::WebView2::Win32::*, PrintToPdfCompletedHandler};
    use windows::core::{Interface, HSTRING};

    let webview = controller.CoreWebView2()?.cast::<ICoreWebView2_7>()?;
    let ambiente = webview.Environment()?.cast::<ICoreWebView2Environment6>()?;

    // A4 in pollici, senza margini: li disegna già il modello
    let opzioni = ambiente.CreatePrintSettings()?;
    opzioni.SetOrientation(COREWEBVIEW2_PRINT_ORIENTATION_LANDSCAPE)?;
    opzioni.SetPageWidth(210.0 / 25.4)?;
    opzioni.SetPageHeight(297.0 / 25.4)?;
    opzioni.SetMarginTop(0.0)?;
    opzioni.SetMarginBottom(0.0)?;
    opzioni.SetMarginLeft(0.0)?;
    opzioni.SetMarginRight(0.0)?;
    opzioni.SetShouldPrintBackgrounds(true)?;
    opzioni.SetShouldPrintHeaderAndFooter(false)?;

    let fatto = PrintToPdfCompletedHandler::create(Box::new(move |errore, riuscito| {
        let _ = tx.try_send(match errore {
            Ok(()) if riuscito => Ok(()),
            _ => Err(
                "Il PDF non è stato salvato. Controlla che la cartella esista e che un \
                      PDF con lo stesso nome non sia già aperto, poi riprova."
                    .into(),
            ),
        });
        Ok(())
    }));
    webview.PrintToPdf(&HSTRING::from(percorso), &opzioni, &fatto)
}

#[cfg(not(windows))]
pub async fn scrivi_pdf(_: &tauri::WebviewWindow, _: String) -> Result<(), String> {
    Err("L'export in PDF è disponibile solo su Windows.".into())
}
