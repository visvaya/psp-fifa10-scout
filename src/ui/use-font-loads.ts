import { useLayoutEffect, useState } from "react";

/**
 * How many times web fonts finished loading since the first render. As a key it builds a list again whose
 * widths were measured in the fallback font.
 */
export const useFontLoads = (): number => {
  const [loads, setLoads] = useState(0);
  useLayoutEffect(() => {
    const count = () => {
      setLoads((before) => before + 1);
    };
    document.fonts.addEventListener("loadingdone", count);
    return () => {
      document.fonts.removeEventListener("loadingdone", count);
    };
  }, []);
  return loads;
};
