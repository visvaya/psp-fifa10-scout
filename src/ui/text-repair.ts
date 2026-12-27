// The texts of repairing a career save whose season end loops (save-repair.tsx), a part of the UI texts
// beside text.ts.
import type { Player } from "../logic/players.ts";
import { pl } from "./typeset.ts";

export const REPAIR_TEXT = {
  heading: pl`Koniec sezonu może się zawiesić`,
  explanation: pl`W twoim klubie z końcem tego sezonu nie wygasa żaden kontrakt, który można odnowić. Do tego twój klub kogoś wypożyczył albo ktoś z kadry kończy karierę. W takiej karierze gra może się zawiesić na końcu sezonu. Potwierdzone jest to dla zawodnika wypożyczonego z twojego klubu do innego, pozostałych przypadków nie sprawdzono w grze. Pomaga skrócenie kontraktu jednemu zawodnikowi: po sezonie gra zapyta, czy go odnowić.`,
  selectLabel: pl`Zawodnik, któremu skrócić kontrakt`,
  choosePlayer: pl`Wybierz zawodnika`,
  noCandidate: pl`Narzędzie nie znalazło w zapisie zawodnika, któremu może skrócić kontrakt.`,
  option: ({
    name,
    overall,
    contractEndYear,
  }: Pick<Player, "name" | "overall" | "contractEndYear">): string =>
    contractEndYear === null
      ? pl`${name}, OVR ${overall}`
      : pl`${name}, OVR ${overall}, kontrakt do ${contractEndYear}`,
  building: pl`Przygotowuję poprawiony zapis…`,
  ready: (name: string, seasonEndYear: number): string =>
    pl`Poprawiony zapis jest gotowy: ${name}, kontrakt do ${seasonEndYear}.`,
  failed: pl`Nie udało się przygotować poprawionego zapisu. Wybierz innego zawodnika albo wczytaj zapis jeszcze raz.`,
  download: (name: string): string => pl`Pobierz poprawiony ${name}`,
  howTitle: pl`Jak wgrać poprawiony zapis`,
  steps: [
    pl`Zrób kopię folderu zapisu, zwykle PSP/SAVEDATA/ULES01328081 (iPhone: Pliki, folder PPSSPP; komputer: folder PPSSPP w Dokumentach). Dzięki niej wrócisz do poprzedniego stanu.`,
    pl`Wgraj do tego folderu oba pobrane pliki, z dokładnie tymi nazwami, w miejsce starych. Plik ICON0.PNG zostaw.`,
    pl`Uruchom grę od nowa i wczytaj karierę. Ustawień PPSSPP nie trzeba zmieniać.`,
  ],
  questionsTitle: pl`Pytania o poprawiony zapis`,
  questions: [
    {
      question: pl`Co się zmienia?`,
      answer: pl`Tylko rok końca kontraktu wybranego zawodnika. Reszta kariery zostaje taka sama. Wszystko dzieje się w przeglądarce, pliki nie trafiają na żaden serwer.`,
    },
    {
      question: pl`Dlaczego zapis nie jest zaszyfrowany?`,
      answer: pl`Gra szyfruje swoje zapisy, a poprawiony jest zapisany jawnie i tak oznaczony. PPSSPP go wczyta, a gra zaszyfruje karierę przy następnym zapisie.`,
    },
    {
      question: pl`Czy zadziała na konsoli PSP?`,
      answer: pl`Nie jest to potwierdzone. Narzędzie obsługuje PPSSPP.`,
    },
  ],
} as const;
