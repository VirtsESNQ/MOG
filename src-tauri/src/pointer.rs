//! 3D mode on the Mac: the page may hold on to the mouse, so that moving it looks around. WebKit asks the window's delegate for that,
//! and the one that comes with the app has no answer, which counts as a no. This adds the answer.
use objc2::{ffi, msg_send, rc::Retained, runtime::{AnyClass, AnyObject, Bool, Imp, Sel}, sel};
use block2::DynBlock;
use tauri::Manager;

unsafe extern "C-unwind" fn asked(_: *mut AnyObject, _: Sel, _view: *mut AnyObject, answer: *mut DynBlock<dyn Fn(Bool)>) { if let Some(a) = unsafe { answer.as_ref() } { a.call((Bool::YES,)); } }

pub fn allow(app: &tauri::AppHandle) {
    let Some(w) = app.get_webview_window("main") else { return };
    let _ = w.with_webview(|v| unsafe {
        let view = v.inner().cast::<AnyObject>(); if view.is_null() { return }
        let d: Option<Retained<AnyObject>> = msg_send![view, UIDelegate]; let Some(d) = d else { return };
        let c = d.class() as *const AnyClass as *mut AnyClass;
        let imp = std::mem::transmute::<unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject, *mut DynBlock<dyn Fn(Bool)>), Imp>(asked);
        ffi::class_addMethod(c, sel!(_webViewDidRequestPointerLock:completionHandler:), imp, c"v@:@@?".as_ptr());
        // WebKit looks only once, when the delegate is set, which answers it has.
        let none: Option<&AnyObject> = None; let _: () = msg_send![view, setUIDelegate: none]; let _: () = msg_send![view, setUIDelegate: &*d];
    });
}
