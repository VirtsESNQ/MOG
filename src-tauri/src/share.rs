//! Exports on the iPhone: the file is written to a temporary folder, then the system asks where it should go.
use crate::R;
use tauri::WebviewWindow;

fn name(n: &str) -> R<String> { let s: String = n.chars().filter(|c| c.is_alphanumeric() || " ._-()".contains(*c)).take(120).collect(); if s.trim_matches('.').trim().is_empty() { Err("Invalid file name".into()) } else { Ok(s) } }

/// Parts of the file arrive one after another. The share sheet opens after the last one.
#[tauri::command(async)]
pub fn share_file(w: WebviewWindow, file: String, data: String, append: bool, done: bool) -> R<()> {
    use base64::Engine;
    let b = base64::engine::general_purpose::STANDARD.decode(data).map_err(crate::e)?;
    let d = std::env::temp_dir().join("share");
    if !append { let _ = std::fs::remove_dir_all(&d); }
    std::fs::create_dir_all(&d).map_err(crate::e)?;
    let p = d.join(name(&file)?);
    std::io::Write::write_all(&mut std::fs::OpenOptions::new().append(true).create(true).open(&p).map_err(crate::e)?, &b).map_err(crate::e)?;
    if done { open(w, p)?; }
    Ok(())
}
/// A file MOG already holds, such as a backup or a complete export.
#[tauri::command(async)]
pub fn share_stored(w: WebviewWindow, s: tauri::State<crate::App>, rel: String) -> R<()> { let d = s.inner.lock().map_err(crate::e)?.dir.clone(); if !["Backups/", "Exports/"].iter().any(|x| rel.starts_with(x)) { return Err("Not a file to share".into()); } open(w, crate::inside(&d, &rel)?) }
#[cfg(target_os = "ios")]
fn open(w: WebviewWindow, p: std::path::PathBuf) -> R<()> {
    use objc2::{rc::Retained, MainThreadMarker, MainThreadOnly};
    use objc2_foundation::{NSArray, NSString, NSTimer, NSURL};
    use objc2_ui_kit::{UIActivityViewController, UIViewController, UIWindow};
    w.with_webview(move |v| unsafe {
        let Some(mt) = MainThreadMarker::new() else { return };
        let Some(c) = Retained::retain(v.view_controller().cast::<UIViewController>()) else { return };
        let url = NSURL::fileURLWithPath(&NSString::from_str(&p.to_string_lossy()));
        let items = NSArray::from_slice(&[url.as_ref() as &objc2::runtime::AnyObject]);
        let s = UIActivityViewController::initWithActivityItems_applicationActivities(UIActivityViewController::alloc(mt), &items, None);
        // Opened from the app's own window, iOS 26 takes that window as 0 points wide and draws the share menu cut off.
        // A plain window of its own gives the right width. It goes away as soon as nothing is open in it any more.
        let Some(old) = c.view().and_then(|v| v.window()) else { return };
        let Some(scene) = old.windowScene() else { return };
        let win = UIWindow::initWithWindowScene(UIWindow::alloc(mt), &scene); let host = UIViewController::new(mt);
        win.setOverrideUserInterfaceStyle(c.overrideUserInterfaceStyle()); win.setRootViewController(Some(&host)); win.makeKeyAndVisible();
        // The iPad shows the menu as a bubble and stops the app if it does not know where the bubble starts.
        if let (Some(pop), Some(at)) = (s.popoverPresentationController(), host.view()) { let mut b = at.bounds(); b.origin.x = b.size.width / 2.0; b.origin.y = b.size.height / 2.0; b.size.width = 1.0; b.size.height = 1.0; pop.setSourceView(Some(&at)); pop.setSourceRect(b); pop.setPermittedArrowDirections(objc2_ui_kit::UIPopoverArrowDirection(0)); }
        host.presentViewController_animated_completion(&s, true, None);
        let check = block2::RcBlock::new(move |t: std::ptr::NonNull<NSTimer>| if host.presentedViewController().is_none() { t.as_ref().invalidate(); win.setHidden(true); win.setRootViewController(None); old.makeKeyAndVisible(); });
        NSTimer::scheduledTimerWithTimeInterval_repeats_block(0.3, true, &check);
    }).map_err(crate::e)
}
#[cfg(not(target_os = "ios"))]
fn open(_: WebviewWindow, _: std::path::PathBuf) -> R<()> { Err("Only available on the iPhone.".into()) }

/// Opens a web page in Safari. `google::browse` has checked the address.
#[cfg(target_os = "ios")]
pub fn browse(url: &str) -> R<()> {
    use objc2_foundation::{NSDictionary, NSString, NSURL};
    let u = url.to_string();
    dispatch2::DispatchQueue::main().exec_async(move || unsafe { let Some(mt) = objc2::MainThreadMarker::new() else { return }; if let Some(u) = NSURL::URLWithString(&NSString::from_str(&u)) { objc2_ui_kit::UIApplication::sharedApplication(mt).openURL_options_completionHandler(&u, &NSDictionary::new(), None); } });
    Ok(())
}

/// Clock and battery at the top stay readable on the chosen theme.
#[tauri::command]
#[allow(unused_variables)]
pub fn phone_theme(w: WebviewWindow, theme: String) -> R<()> {
    #[cfg(target_os = "ios")]
    w.with_webview(move |v| unsafe {
        use objc2_ui_kit::{UIUserInterfaceStyle as S, UIViewController};
        let Some(c) = objc2::rc::Retained::retain(v.view_controller().cast::<UIViewController>()) else { return };
        c.setOverrideUserInterfaceStyle(match theme.as_str() { "light" => S::Light, "dark" => S::Dark, _ => S::Unspecified });
    }).map_err(crate::e)?;
    Ok(())
}

#[cfg(test)]
mod tests { #[test] fn names_cannot_leave_the_folder() { assert_eq!(super::name("../../a b.mp4").unwrap(), "....a b.mp4"); assert!(super::name("..").is_err()); assert!(super::name("/").is_err()); } }
