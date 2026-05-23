import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import { yaml } from "@codemirror/lang-yaml";
import { html } from "@codemirror/lang-html";
import { markdown } from "@codemirror/lang-markdown";
import { xml } from "@codemirror/lang-xml";
import { css } from "@codemirror/lang-css";
import { javascript } from "@codemirror/lang-javascript";
import { vscodeDark, vscodeLight } from "@uiw/codemirror-theme-vscode";
import { EditorView } from "@codemirror/view";
import { getShellApi } from "./shellApi";

type Tab = {
  id: string;
  title: string;
  path: string | null;
  content: string;
  dirty: boolean;
};

function basename(p: string) {
  const parts = p.replace(/\\/g, "/").split("/");
  return parts[parts.length - 1] || p;
}

function extOf(pathOrTitle: string) {
  const i = pathOrTitle.lastIndexOf(".");
  if (i <= 0) return "";
  return pathOrTitle.slice(i + 1).toLowerCase();
}

function languageExtensions(path: string | null, title: string) {
  const key = path ?? title;
  const ext = extOf(key);
  switch (ext) {
    case "json":
      return [json()];
    case "yaml":
    case "yml":
      return [yaml()];
    case "html":
    case "htm":
      return [html()];
    case "xml":
    case "svg":
      return [xml()];
    case "md":
    case "markdown":
      return [markdown()];
    case "css":
      return [css()];
    case "js":
    case "mjs":
    case "cjs":
      return [javascript()];
    case "ts":
    case "tsx":
      return [javascript({ typescript: true })];
    case "jsx":
      return [javascript({ jsx: true })];
    default:
      return [];
  }
}

let untitledSeq = 1;
function nextUntitledTitle() {
  return `未命名-${untitledSeq++}`;
}

export default function App() {
  const api = getShellApi();
  const [tabs, setTabs] = useState<Tab[]>([
    { id: crypto.randomUUID(), title: nextUntitledTitle(), path: null, content: "", dirty: false },
  ]);
  const [activeId, setActiveId] = useState(() => tabs[0].id);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [status, setStatus] = useState("");
  const statusTimer = useRef<number | null>(null);

  const activeTab = useMemo(() => tabs.find((t) => t.id === activeId) ?? tabs[0], [tabs, activeId]);

  const showStatus = useCallback((msg: string) => {
    setStatus(msg);
    if (statusTimer.current) window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => setStatus(""), 3200);
  }, []);

  const updateActive = useCallback(
    (patch: Partial<Tab> | ((t: Tab) => Partial<Tab>)) => {
      setTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeId) return t;
          const p = typeof patch === "function" ? patch(t) : patch;
          return { ...t, ...p };
        })
      );
    },
    [activeId]
  );

  const newTab = useCallback(() => {
    const t: Tab = {
      id: crypto.randomUUID(),
      title: nextUntitledTitle(),
      path: null,
      content: "",
      dirty: false,
    };
    setTabs((prev) => [...prev, t]);
    setActiveId(t.id);
    showStatus("已新建标签");
  }, [showStatus]);

  const closeTab = useCallback(
    (id: string) => {
      setTabs((prev) => {
        if (prev.length <= 1) return prev;
        const idx = prev.findIndex((t) => t.id === id);
        const next = prev.filter((t) => t.id !== id);
        if (id === activeId) {
          const ni = Math.max(0, idx - 1);
          setActiveId(next[ni]?.id ?? next[0].id);
        }
        return next;
      });
    },
    [activeId]
  );

  const openPaths = useCallback(async () => {
    if (!api) {
      showStatus("当前为纯网页预览：请运行 npm run dev 使用 Tauri 打开文件");
      return;
    }
    const res = await api.openDialog();
    if (res.canceled) return;

    const errors: string[] = [];
    let focusId: string | null = null;

    setTabs((prev) => {
      let next = [...prev];
      for (const f of res.files) {
        if (f.error) {
          errors.push(`${f.path}: ${f.error}`);
          continue;
        }
        const content = f.content ?? "";
        const hit = next.find((t) => t.path === f.path);
        if (hit) {
          next = next.map((t) => (t.id === hit.id ? { ...t, content, dirty: false } : t));
          focusId = hit.id;
        } else {
          const tab: Tab = {
            id: crypto.randomUUID(),
            title: basename(f.path),
            path: f.path,
            content,
            dirty: false,
          };
          next = [...next, tab];
          focusId = tab.id;
        }
      }
      return next;
    });

    if (focusId) setActiveId(focusId);
    if (errors.length) showStatus(errors[0]);
    else showStatus("已打开文件");
  }, [api, showStatus]);

  const save = useCallback(async () => {
    if (!api) {
      showStatus("请在 Tauri 桌面版中保存文件");
      return;
    }
    const t = tabs.find((x) => x.id === activeId);
    if (!t) return;
    if (t.path) {
      await api.writeFile(t.path, t.content);
      updateActive({ dirty: false });
      showStatus(`已保存：${basename(t.path)}`);
      return;
    }
    const guess = t.title.includes(".") ? t.title : `${t.title}.txt`;
    const r = await api.saveAsDialog(guess, t.content);
    if (r.canceled || !r.filePath) return;
    const title = basename(r.filePath);
    updateActive({ path: r.filePath, title, dirty: false });
    showStatus(`已保存：${title}`);
  }, [api, activeId, tabs, updateActive, showStatus]);

  const saveAs = useCallback(async () => {
    if (!api) {
      showStatus("请在 Tauri 桌面版中另存为");
      return;
    }
    const t = tabs.find((x) => x.id === activeId);
    if (!t) return;
    const guess = t.path ?? (t.title.includes(".") ? t.title : `${t.title}.txt`);
    const r = await api.saveAsDialog(guess, t.content);
    if (r.canceled || !r.filePath) return;
    const title = basename(r.filePath);
    updateActive({ path: r.filePath, title, dirty: false });
    showStatus(`已另存为：${title}`);
  }, [api, activeId, tabs, updateActive, showStatus]);

  const formatJson = useCallback(() => {
    const t = tabs.find((x) => x.id === activeId);
    if (!t) return;
    const ext = extOf(t.path ?? t.title);
    if (ext !== "json") {
      showStatus("仅 JSON 文件可格式化");
      return;
    }
    try {
      const obj = JSON.parse(t.content);
      const pretty = JSON.stringify(obj, null, 2);
      updateActive({ content: pretty, dirty: true });
      showStatus("JSON 已格式化");
    } catch (e) {
      showStatus(`JSON 解析失败：${String(e)}`);
    }
  }, [activeId, tabs, updateActive, showStatus]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (!api) return;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === "n") {
        e.preventDefault();
        newTab();
      } else if (k === "o") {
        e.preventDefault();
        void openPaths();
      } else if (k === "s" && e.shiftKey) {
        e.preventDefault();
        void saveAs();
      } else if (k === "s") {
        e.preventDefault();
        void save();
      } else if (k === "d" && e.shiftKey) {
        e.preventDefault();
        setTheme((x) => (x === "dark" ? "light" : "dark"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [api, newTab, openPaths, save, saveAs]);

  useEffect(() => {
    if (!api) return;
    const unsub = api.subscribeMenu((channel: string) => {
      switch (channel) {
        case "menu:new":
          newTab();
          break;
        case "menu:open":
          void openPaths();
          break;
        case "menu:save":
          void save();
          break;
        case "menu:save-as":
          void saveAs();
          break;
        case "menu:toggle-theme":
          setTheme((x) => (x === "dark" ? "light" : "dark"));
          break;
        default:
          break;
      }
    });
    return unsub;
  }, [api, newTab, openPaths, save, saveAs]);

  const cmTheme = theme === "dark" ? vscodeDark : vscodeLight;
  const extensions = useMemo(
    () => [
      ...languageExtensions(activeTab.path, activeTab.title),
      EditorView.theme({
        "&": { height: "100%" },
        ".cm-scroller": { fontFamily: "Consolas, 'Cascadia Code', monospace", fontSize: "14px" },
      }),
    ],
    [activeTab.path, activeTab.title]
  );

  return (
    <div
      style={{
        height: "100%",
        minHeight: 0,
        display: "grid",
        gridTemplateRows: "auto auto 1fr auto",
        overflow: "hidden",
      }}
    >
      <header
        style={{
          padding: "8px 12px",
          borderBottom: "1px solid var(--border)",
          background: "var(--bg-elevated)",
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <strong style={{ marginRight: 8 }}>SimEditor</strong>
        <button type="button" className="btn" onClick={newTab}>
          新建
        </button>
        <button type="button" className="btn" onClick={() => void openPaths()}>
          打开…
        </button>
        <button type="button" className="btn" onClick={() => void save()}>
          保存
        </button>
        <button type="button" className="btn" onClick={() => void saveAs()}>
          另存为…
        </button>
        <button type="button" className="btn" onClick={formatJson}>
          格式化 JSON
        </button>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn" onClick={() => setTheme((x) => (x === "dark" ? "light" : "dark"))}>
          {theme === "dark" ? "浅色" : "深色"}
        </button>
        {!api && (
          <span style={{ color: "var(--danger)", fontSize: 12 }}>非 Tauri 环境，仅可预览界面</span>
        )}
      </header>

      <div
        style={{
          display: "flex",
          gap: 2,
          padding: "4px 6px 0",
          background: "var(--bg-elevated)",
          borderBottom: "1px solid var(--border)",
          overflowX: "auto",
          minHeight: 0,
        }}
      >
        {tabs.map((t) => {
          const active = t.id === activeId;
          return (
            <div
              key={t.id}
              role="tab"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 10px",
                borderRadius: "6px 6px 0 0",
                background: active ? "var(--tab-active)" : "transparent",
                border: "1px solid var(--border)",
                borderBottom: active ? "1px solid var(--tab-active)" : undefined,
                marginBottom: -1,
                cursor: "pointer",
                whiteSpace: "nowrap",
                maxWidth: 220,
              }}
              onClick={() => setActiveId(t.id)}
            >
              <span
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  color: t.dirty ? "var(--accent)" : "var(--fg)",
                }}
                title={t.path ?? t.title}
              >
                {t.dirty ? "● " : ""}
                {t.title}
              </span>
              <button
                type="button"
                aria-label="关闭标签"
                style={{
                  border: "none",
                  background: "transparent",
                  color: "var(--muted)",
                  cursor: "pointer",
                  padding: "0 4px",
                  fontSize: 16,
                  lineHeight: 1,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(t.id);
                }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>

      <div
        style={{
          minHeight: 0,
          height: "100%",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <CodeMirror
          key={activeTab.id}
          value={activeTab.content}
          height="100%"
          theme={cmTheme}
          extensions={extensions}
          onChange={(v) => updateActive({ content: v, dirty: true })}
          basicSetup={{
            lineNumbers: true,
            foldGutter: true,
            dropCursor: false,
            allowMultipleSelections: false,
            indentOnInput: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: true,
            highlightSelectionMatches: true,
          }}
          style={{ flex: 1, minHeight: 0 }}
        />
      </div>

      <footer
        style={{
          padding: "4px 10px",
          fontSize: 12,
          color: "var(--muted)",
          borderTop: "1px solid var(--border)",
          background: "var(--bg-elevated)",
          display: "flex",
          gap: 12,
        }}
      >
        <span>{activeTab.path ?? "未保存缓冲区"}</span>
        <span>语言：{extOf(activeTab.path ?? activeTab.title) || "纯文本"}</span>
        <span style={{ marginLeft: "auto" }}>{status}</span>
      </footer>

      <style>{`
        .btn {
          padding: 6px 12px;
          border-radius: 6px;
          border: 1px solid var(--border);
          background: var(--bg);
          color: var(--fg);
          cursor: pointer;
          font-size: 13px;
        }
        .btn:hover {
          border-color: var(--accent);
        }
      `}</style>
    </div>
  );
}
