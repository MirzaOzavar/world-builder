//! Puts what the window lays out for paper into a PDF file, or hands it to a printer.
//! The page does the layout with its print styles; each system has its own way to
//! make pages of it.

use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Sender, channel};
use std::time::Duration;
use tauri::{Error, WebviewWindow};

/// A4 and the margins around the text, in points. `print.css` has the same margins.
const WIDTH: f64 = 595.0;
const HEIGHT: f64 = 842.0;
const SIDE: f64 = 48.0;
const TOP: f64 = 51.0;
const BOTTOM: f64 = 57.0;

/// A whole world with its pictures takes a while.
const LONGEST: Duration = Duration::from_secs(300);

/// What came of it.
type Told = Sender<Result<(), String>>;

/// Writes the file, and comes back when it is there.
pub fn save(window: &WebviewWindow, to: &Path) -> Result<(), String> {
    let (told, done) = channel();
    let file = to.to_owned();
    window
        .with_webview(move |view| {
            if let Err(error) = system::save(&view, file, told.clone()) {
                let _ = told.send(Err(error));
            }
        })
        .map_err(|e| e.to_string())?;
    done.recv_timeout(LONGEST)
        .map_err(|_| "the PDF was not finished".to_owned())??;
    // A system can say that it is done and have nothing written.
    let mut begins = [0; 5];
    File::open(to)
        .and_then(|mut file| file.read_exact(&mut begins))
        .map_err(|e| e.to_string())?;
    if &begins != b"%PDF-" {
        return Err("what was written is no PDF".into());
    }
    Ok(())
}

/// Opens the window of the system in which a printer is chosen.
pub fn print(window: &WebviewWindow) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return window
        .with_webview(|view| system::print(&view))
        .map_err(|e: Error| e.to_string());
    #[cfg(not(target_os = "macos"))]
    window.print().map_err(|e: Error| e.to_string())
}

/// The first name that is still free, so that no earlier file is lost.
pub fn free_name(folder: &Path, name: &str) -> PathBuf {
    let numbered = (2..).map(|n| format!("{name} {n}.pdf"));
    std::iter::once(format!("{name}.pdf"))
        .chain(numbered)
        .map(|file| folder.join(file))
        .find(|path| !path.exists())
        .expect("there are endless numbers")
}

#[cfg(windows)]
mod system {
    use super::{BOTTOM, HEIGHT, PathBuf, SIDE, TOP, Told, WIDTH};
    use tauri::webview::PlatformWebview;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_7, ICoreWebView2Environment6,
    };
    use webview2_com::PrintToPdfCompletedHandler;
    use windows::core::{HSTRING, Interface, Result};

    const INCH: f64 = 72.0;

    pub fn save(
        view: &PlatformWebview,
        to: PathBuf,
        told: Told,
    ) -> std::result::Result<(), String> {
        start(view, to, told).map_err(|e| e.to_string())
    }

    fn start(view: &PlatformWebview, to: PathBuf, told: Told) -> Result<()> {
        let done = PrintToPdfCompletedHandler::create(Box::new(move |error, written| {
            let _ = told.send(match error {
                Err(error) => Err(error.to_string()),
                Ok(()) if !written => Err("the PDF could not be written".into()),
                Ok(()) => Ok(()),
            });
            Ok(())
        }));
        // SAFETY: this runs on the thread of the window, to which these objects belong.
        unsafe {
            let page = view
                .controller()
                .CoreWebView2()?
                .cast::<ICoreWebView2_7>()?;
            let settings = view
                .environment()
                .cast::<ICoreWebView2Environment6>()?
                .CreatePrintSettings()?;
            settings.SetPageWidth(WIDTH / INCH)?;
            settings.SetPageHeight(HEIGHT / INCH)?;
            settings.SetMarginLeft(SIDE / INCH)?;
            settings.SetMarginRight(SIDE / INCH)?;
            settings.SetMarginTop(TOP / INCH)?;
            settings.SetMarginBottom(BOTTOM / INCH)?;
            settings.SetShouldPrintBackgrounds(true)?;
            settings.SetShouldPrintHeaderAndFooter(false)?;
            page.PrintToPdf(&HSTRING::from(to.as_path()), &settings, &done)
        }
    }
}

#[cfg(target_os = "macos")]
mod system {
    use super::{BOTTOM, HEIGHT, PathBuf, SIDE, TOP, Told, WIDTH};
    use objc2::rc::Retained;
    use objc2::runtime::{AnyObject, NSObject, ProtocolObject};
    use objc2::{DefinedClass, MainThreadMarker, MainThreadOnly, define_class, msg_send, sel};
    use objc2_app_kit::{
        NSPrintInfo, NSPrintJobSavingURL, NSPrintOperation, NSPrintSaveJob,
        NSPrintingPaginationMode, NSWindow,
    };
    use objc2_foundation::{NSCopying, NSPoint, NSRect, NSSize, NSString, NSURL};
    use objc2_web_kit::WKWebView;
    use std::cell::Cell;
    use std::ffi::c_void;
    use std::ptr::null_mut;
    use tauri::webview::PlatformWebview;

    define_class!(
        // SAFETY: NSObject asks nothing of those that are made from it, and this has no Drop.
        #[unsafe(super(NSObject))]
        #[thread_kind = MainThreadOnly]
        #[ivars = Cell<Option<Told>>]
        struct Waiting;

        impl Waiting {
            #[unsafe(method(printed:success:context:))]
            fn printed(&self, _: &NSPrintOperation, success: bool, _: *mut c_void) {
                if let Some(told) = self.ivars().take() {
                    let failed = || Err("the PDF could not be written".to_owned());
                    let _ = told.send(if success { Ok(()) } else { failed() });
                }
            }
        }
    );

    pub fn save(view: &PlatformWebview, to: PathBuf, told: Told) -> Result<(), String> {
        let here = MainThreadMarker::new().ok_or("not the thread of the window")?;
        let info = paper();
        let file = to
            .to_str()
            .ok_or("this folder has a name that cannot be read")?;
        let file = NSURL::fileURLWithPath(&NSString::from_str(file));
        // SAFETY: the key expects the address of a file.
        unsafe {
            let key = ProtocolObject::<dyn NSCopying>::from_ref(NSPrintJobSavingURL);
            info.dictionary().setObject_forKey(&file, key);
            info.setJobDisposition(NSPrintSaveJob);
        }
        let waiting = Waiting::alloc(here).set_ivars(Cell::new(Some(told)));
        // SAFETY: this is how every NSObject begins.
        let waiting: Retained<Waiting> = unsafe { msg_send![super(waiting), init] };
        run(view, &info, Some(waiting));
        Ok(())
    }

    pub fn print(view: &PlatformWebview) {
        run(view, &paper(), None);
    }

    fn paper() -> Retained<NSPrintInfo> {
        let info = NSPrintInfo::sharedPrintInfo().copy();
        info.setPaperSize(NSSize::new(WIDTH, HEIGHT));
        info.setLeftMargin(SIDE);
        info.setRightMargin(SIDE);
        info.setTopMargin(TOP);
        info.setBottomMargin(BOTTOM);
        info.setHorizontalPagination(NSPrintingPaginationMode::Automatic);
        info.setVerticalPagination(NSPrintingPaginationMode::Automatic);
        info.setHorizontallyCentered(false);
        info.setVerticallyCentered(false);
        info
    }

    /// Without somebody who waits, the system asks for the printer.
    fn run(view: &PlatformWebview, info: &NSPrintInfo, waiting: Option<Retained<Waiting>>) {
        // SAFETY: both belong to the window, which is there as long as this runs on its
        // thread, and the method that is called at the end has the form that is expected.
        unsafe {
            let page = &*view.inner().cast::<WKWebView>();
            let window = &*view.ns_window().cast::<NSWindow>();
            let work = page.printOperationWithPrintInfo(info);
            work.setShowsPrintPanel(waiting.is_none());
            work.setShowsProgressPanel(waiting.is_none());
            // Without a size it makes no pages.
            if let Some(sheet) = work.view() {
                sheet.setFrame(NSRect::new(NSPoint::ZERO, NSSize::new(WIDTH, HEIGHT)));
            }
            // Nobody else keeps it until the end. It is small, so it is never given back.
            let waiting = waiting.map(|w| &*Retained::into_raw(w));
            work.runOperationModalForWindow_delegate_didRunSelector_contextInfo(
                window,
                waiting.map(|w| -> &AnyObject { w }),
                waiting.map(|_| sel!(printed:success:context:)),
                null_mut(),
            );
        }
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod system {
    use super::{BOTTOM, HEIGHT, PathBuf, SIDE, TOP, Told, WIDTH};
    use gtk::{PageSetup, PaperSize, PrintSettings, Unit};
    use std::cell::RefCell;
    use tauri::webview::PlatformWebview;
    use webkit2gtk::{PrintOperation, PrintOperationExt};

    thread_local! {
        /// It has to stay until it is done.
        static WORK: RefCell<Option<PrintOperation>> = const { RefCell::new(None) };
    }

    pub fn save(view: &PlatformWebview, to: PathBuf, told: Told) -> Result<(), String> {
        let address = tauri::Url::from_file_path(&to).map_err(|()| "not a whole path")?;
        let settings = PrintSettings::new();
        settings.set_printer("Print to File");
        settings.set("output-file-format", Some("pdf"));
        settings.set("output-uri", Some(address.as_str()));
        let page = PageSetup::new();
        page.set_paper_size(&PaperSize::new_custom(
            "a4",
            "A4",
            WIDTH,
            HEIGHT,
            Unit::Points,
        ));
        page.set_left_margin(SIDE, Unit::Points);
        page.set_right_margin(SIDE, Unit::Points);
        page.set_top_margin(TOP, Unit::Points);
        page.set_bottom_margin(BOTTOM, Unit::Points);
        let work = PrintOperation::new(&view.inner());
        work.set_print_settings(&settings);
        work.set_page_setup(&page);
        let failed = told.clone();
        work.connect_failed(move |_, error| {
            let _ = failed.send(Err(error.to_string()));
        });
        work.connect_finished(move |_| {
            let _ = told.send(Ok(()));
        });
        work.print();
        WORK.set(Some(work));
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_earlier_file_stays() {
        let folder = tempfile::tempdir().unwrap();
        for expected in ["Mill.pdf", "Mill 2.pdf", "Mill 3.pdf"] {
            let path = free_name(folder.path(), "Mill");
            assert_eq!(path, folder.path().join(expected));
            std::fs::write(path, "").unwrap();
        }
    }
}
