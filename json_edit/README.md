# SimEditor（json-edit）

轻量桌面文本编辑器，类似 Notepad++ 的常见用法：**Tauri 2 + Rust + React + CodeMirror 6**。仓库目录名 **json_edit**，应用显示名 **SimEditor**。相比 Electron，体积更小、内存占用更低。

## 支持格式与语法高亮

按扩展名自动选择语言模式：

| 类型 | 扩展名 |
|------|--------|
| JSON | `.json` |
| YAML | `.yaml`、`.yml` |
| HTML | `.html`、`.htm` |
| XML / SVG | `.xml`、`.svg` |
| Markdown | `.md`、`.markdown` |
| CSS | `.css` |
| JavaScript | `.js`、`.mjs`、`.cjs` |
| TypeScript / TSX | `.ts`、`.tsx` |
| JSX | `.jsx` |
| 纯文本 | `.txt` 或无匹配扩展名 |

当前标签为 **`.json`** 时，工具栏提供 **「格式化 JSON」**。

## 环境要求

- [Node.js](https://nodejs.org/)（建议 LTS）
- [Rust](https://www.rust-lang.org/tools/install)（`rustup`；Windows 需 **MSVC** 工具链）
- Windows 10/11 上的 **WebView2** 运行时（系统一般已带）

## 安装依赖

```powershell
cd <项目根目录>
npm install
```

## 开发

```powershell
npm run dev
```

会并行启动 **Vite**（`http://localhost:5173`，端口固定为 **5173**）并打开 **Tauri** 窗口。

仅调试前端（无系统文件对话框、无 `invoke`）时：

```powershell
npm run vite:dev
```

浏览器中打开/保存会提示需在 Tauri 桌面版中使用。

## 生产构建（Windows）

```powershell
npm run build
```

等价于：先执行 `vite build` 生成 `dist/`，再执行 `cargo`/Tauri 的 **release** 打包。

### 产物说明

| 说明 | 路径 |
|------|------|
| 主可执行文件 | `src-tauri\target\release\sim-editor.exe` |
| 构建中间与缓存 | `src-tauri\target\`（可整体删除后重新 `npm run build`） |
| 前端构建输出 | `dist\`（由 `beforeBuildCommand` 自动生成） |

当前 `src-tauri/tauri.conf.json` 中 **`bundle.targets` 为 `["app"]`**：生成便携应用布局，**不依赖**从 GitHub 下载 NSIS 工具链，适合网络不稳定环境。

若需要 **NSIS 安装程序**，在 `bundle.targets` 中加入 `"nsis"`（例如 `["app", "nsis"]`），再执行 `npm run build`。首次打 NSIS 需能访问 GitHub 下载 NSIS；若出现 `Peer disconnected` 等错误，可改回仅 `"app"` 或配置代理后重试。

## 项目结构

```
json_edit/
├── src/                 # React 前端（CodeMirror、界面）
├── src-tauri/           # Tauri / Rust
│   ├── src/             # main.rs、lib.rs（菜单、invoke、文件对话框）
│   ├── capabilities/    # 权限配置
│   ├── icons/           # 应用图标
│   ├── tauri.conf.json
│   ├── Cargo.toml
│   └── Cargo.lock
├── index.html
├── vite.config.ts
├── tsconfig.json
├── package.json
└── package-lock.json
```

## 图标

`src-tauri/icons/` 下提供 `icon.ico`、`icon.png`（用于 Windows 资源与打包）。替换品牌图：

```powershell
npx tauri icon path\to\your-1024.png
```

## 功能摘要

- 多标签、未保存圆点、关闭标签  
- 原生菜单：**文件 / 编辑 / 视图 / 帮助**（与工具栏行为一致）  
- 快捷键：`Ctrl+N` 新建、`Ctrl+O` 打开、`Ctrl+S` 保存、`Ctrl+Shift+S` 另存为、`Ctrl+Shift+D` 切换深/浅主题  
- 深色 / 浅色编辑器主题（VS Code 风格）  

## 技术栈

- [Tauri 2](https://v2.tauri.app/) — 窗口、菜单、事件；Rust 侧 [rfd](https://github.com/PolyMeilex/rfd) 负责系统打开/另存为对话框  
- [Vite](https://vitejs.dev/) + [React 18](https://react.dev/)  
- [@uiw/react-codemirror](https://github.com/uiwjs/react-codemirror) + [@codemirror/lang-*](https://codemirror.net/)  

## 常见问题

- **窗口空白或无法加载**：确认本机已安装 **WebView2**。  
- **`npm run dev` 报端口占用**：修改 `vite.config.ts` 中 `server.port` 与 `src-tauri/tauri.conf.json` 中 `build.devUrl` 保持一致。  
- **清理后重新编译**：可删除 `dist/`、`src-tauri/target/` 后再执行 `npm run build`。
