use serde::Serialize;
use tauri::menu::{MenuBuilder, SubmenuBuilder};
use tauri::Emitter;

#[derive(Debug, Serialize)]
pub struct OpenedFile {
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub content: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct OpenFilesResult {
    pub canceled: bool,
    pub files: Vec<OpenedFile>,
}

#[tauri::command]
fn open_files_dialog() -> OpenFilesResult {
    let picked = rfd::FileDialog::new()
        .add_filter(
            "所有支持",
            &[
                "json", "yaml", "yml", "html", "htm", "xml", "md", "txt", "css", "js", "ts",
                "tsx", "jsx",
            ],
        )
        .add_filter("JSON", &["json"])
        .add_filter("YAML", &["yaml", "yml"])
        .add_filter("网页", &["html", "htm", "xml"])
        .add_filter("文本", &["txt", "md"])
        .add_filter("所有文件", &["*"])
        .pick_files();

    let Some(paths) = picked else {
        return OpenFilesResult {
            canceled: true,
            files: vec![],
        };
    };

    if paths.is_empty() {
        return OpenFilesResult {
            canceled: true,
            files: vec![],
        };
    }

    let mut files = Vec::new();
    for p in paths {
        let path = p.to_string_lossy().to_string();
        match std::fs::read_to_string(&p) {
            Ok(content) => files.push(OpenedFile {
                path,
                content: Some(content),
                error: None,
            }),
            Err(e) => files.push(OpenedFile {
                path,
                content: None,
                error: Some(e.to_string()),
            }),
        }
    }

    OpenFilesResult {
        canceled: false,
        files,
    }
}

#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteFileArgs {
    pub path: String,
    pub content: String,
}

#[tauri::command]
fn write_file(args: WriteFileArgs) -> Result<(), String> {
    std::fs::write(&args.path, args.content.as_bytes()).map_err(|e| e.to_string())
}

#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveAsArgs {
    pub default_path: String,
    pub content: String,
}

fn dialog_default_name(default_path: &str) -> String {
    if default_path.is_empty() {
        return "未命名.txt".to_string();
    }
    std::path::Path::new(default_path)
        .file_name()
        .and_then(|s| s.to_str())
        .map(String::from)
        .unwrap_or_else(|| default_path.to_string())
}

#[tauri::command]
fn save_file_as(args: SaveAsArgs) -> Result<Option<String>, String> {
    let name = dialog_default_name(&args.default_path);
    let path = rfd::FileDialog::new()
        .set_file_name(&name)
        .add_filter("JSON", &["json"])
        .add_filter("YAML", &["yaml", "yml"])
        .add_filter("HTML", &["html", "htm"])
        .add_filter("XML", &["xml"])
        .add_filter("Markdown", &["md"])
        .add_filter("文本", &["txt"])
        .add_filter("所有文件", &["*"])
        .save_file();

    let Some(p) = path else {
        return Ok(None);
    };

    std::fs::write(&p, args.content.as_bytes()).map_err(|e| e.to_string())?;
    Ok(Some(p.to_string_lossy().into_owned()))
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            open_files_dialog,
            write_file,
            save_file_as
        ])
        .setup(|app| {
            let file_menu = SubmenuBuilder::new(app, "文件")
                .text("menu:new", "新建")
                .text("menu:open", "打开…")
                .separator()
                .text("menu:save", "保存")
                .text("menu:save-as", "另存为…")
                .separator()
                .text("menu:quit", "退出")
                .build()?;

            let edit_menu = SubmenuBuilder::new(app, "编辑")
                .undo()
                .redo()
                .separator()
                .cut()
                .copy()
                .paste()
                .separator()
                .select_all()
                .build()?;

            let view_menu = SubmenuBuilder::new(app, "视图")
                .text("menu:toggle-theme", "切换深色主题")
                .build()?;

            let help_menu = SubmenuBuilder::new(app, "帮助")
                .text("menu:about", "关于")
                .build()?;

            let menu = MenuBuilder::new(app)
                .items(&[&file_menu, &edit_menu, &view_menu, &help_menu])
                .build()?;

            app.set_menu(menu)?;

            let handle = app.handle().clone();
            app.on_menu_event(move |_app, event| {
                let id = event.id().as_ref();
                match id {
                    "menu:quit" => {
                        handle.exit(0);
                    }
                    "menu:about" => {
                        rfd::MessageDialog::new()
                            .set_title("关于 SimEditor")
                            .set_description(
                                "支持 JSON / YAML / HTML / XML / Markdown / 纯文本 等，带语法高亮。\n使用 Tauri 打包，体积远小于 Electron。",
                            )
                            .show();
                    }
                    "menu:new"
                    | "menu:open"
                    | "menu:save"
                    | "menu:save-as"
                    | "menu:toggle-theme" => {
                        let _ = handle.emit("app-menu", id.to_string());
                    }
                    _ => {}
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
