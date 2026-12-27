// Gives a file of a career save back under the name the game reads it by. One file per tap: Safari on the
// iPhone keeps only the last of several downloads started by one tap.
import type { SaveFiles } from "../logic/load-scout.ts";

export type SaveFileName = "DATA.BIN" | "PARAM.SFO";

/** A save's bytes as the files to store or hand out. */
export const blobs = ({ dataBin, paramSfo }: SaveFiles<Uint8Array>): SaveFiles<Blob> => ({
  dataBin: new Blob([dataBin.slice()]),
  paramSfo: new Blob([paramSfo.slice()]),
});

const download = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // The download has taken the URL by the next task.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  });
};

/** Hands one file of the save in use back as picked; null when no save is loaded. */
export const downloadSaveFile = (save: SaveFiles<Blob> | null, name: SaveFileName): void => {
  if (save === null) return;
  download(name === "DATA.BIN" ? save.dataBin : save.paramSfo, name);
};
