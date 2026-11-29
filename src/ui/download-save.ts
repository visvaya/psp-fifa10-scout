// Gives a career save back as the two files the game reads, under the names it reads them by.
import type { SaveFiles } from "../logic/load-scout.ts";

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

/** Hands the save in use back as picked, so the game can go back to it; null when none is loaded. */
export const downloadSaveFiles = (save: SaveFiles<Blob> | null): void => {
  if (save === null) return;
  download(save.dataBin, "DATA.BIN");
  download(save.paramSfo, "PARAM.SFO");
};
