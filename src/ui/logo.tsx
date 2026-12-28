import type { JSX } from "react";

/** The tool's sticker logo: a yellow shirt and a scout's lens on a white sticker. */
export const Logo = (): JSX.Element => (
  <svg aria-hidden="true" width="50" height="50" viewBox="0 0 64 64" focusable="false">
    <path
      d="M10 3h44a7 7 0 0 1 7 7v34L44 61H10a7 7 0 0 1-7-7V10a7 7 0 0 1 7-7z"
      fill="#fff"
      stroke="#10241a"
      strokeWidth="2"
    />
    <path d="M11 9h42a2 2 0 0 1 2 2v31H42v13H11a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z" fill="#14633a" />
    <path
      d="M23 15l-11 7 4 10 6-2v18h20V30l6 2 4-10-11-7c-3 5-15 5-18 0z"
      fill="#f2c51d"
      transform="matrix(.86 0 0 .86 4.5 4.4)"
    />
    <circle cx="31" cy="33" r="4" fill="none" stroke="#10241a" strokeWidth="2.6" />
    <path d="M33.8 35.8l3.2 3.2" stroke="#10241a" strokeWidth="3" strokeLinecap="round" />
    <path
      d="M61 44H47a3 3 0 0 0-3 3v14z"
      fill="#dfe6e0"
      stroke="#10241a"
      strokeWidth="2"
      strokeLinejoin="round"
    />
  </svg>
);
