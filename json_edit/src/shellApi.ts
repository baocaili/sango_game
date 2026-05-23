import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export function isTauriShell(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

type OpenedFileRust = {
  path: string;
  content?: string | null;
  error?: string | null;
};

type OpenFilesResultRust = {
  canceled: boolean;
  files: OpenedFileRust[];
};

export type OpenedFile = { path: string; content?: string; error?: string };

export type OpenDialogResult = { canceled: boolean; files: OpenedFile[] };

export type ShellApi = {
  openDialog: () => Promise<OpenDialogResult>;
  writeFile: (filePath: string, content: string) => Promise<void>;
  saveAsDialog: (
    defaultPath: string | null,
    content: string
  ) => Promise<{ canceled: boolean; filePath?: string }>;
  subscribeMenu: (listener: (channel: string) => void) => () => void;
};

export function getShellApi(): ShellApi | undefined {
  if (!isTauriShell()) return undefined;

  return {
    async openDialog() {
      const res = await invoke<OpenFilesResultRust>("open_files_dialog");
      return {
        canceled: res.canceled,
        files: res.files.map((f) => ({
          path: f.path,
          content: f.content ?? undefined,
          error: f.error ?? undefined,
        })),
      };
    },

    async writeFile(filePath: string, content: string) {
      await invoke("write_file", { path: filePath, content });
    },

    async saveAsDialog(defaultPath: string | null, content: string) {
      const filePath = await invoke<string | null>("save_file_as", {
        defaultPath: defaultPath ?? "",
        content,
      });
      if (filePath == null) return { canceled: true };
      return { canceled: false, filePath };
    },

    subscribeMenu(listener) {
      let unlisten: (() => void) | undefined;
      let cancelled = false;
      void listen<string>("app-menu", (event) => {
        if (!cancelled) listener(event.payload);
      }).then((fn) => {
        if (cancelled) fn();
        else unlisten = fn;
      });
      return () => {
        cancelled = true;
        unlisten?.();
      };
    },
  };
}
