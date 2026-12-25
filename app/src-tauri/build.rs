fn main() {
    // What Windows shows for the program file, for example in the Task Manager.
    // `productName` itself keeps the earlier name (see names/README.md).
    if std::env::var_os("TAURI_CONFIG").is_none() {
        let shown = r#"{"productName": "Eä the World Builder"}"#;
        // SAFETY: nothing else runs in this program yet.
        unsafe { std::env::set_var("TAURI_CONFIG", shown) };
    }
    tauri_build::build()
}
