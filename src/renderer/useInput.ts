import { useEffect, useState } from "react";
import { emptyInputView, type InputView } from "../shared/input";

export function useInput() {
  const [view, setView] = useState<InputView>(emptyInputView);
  useEffect(() => {
    let live = true;
    window.api.getInput().then(
      (current) => live && setView(current),
      () => {},
    );
    const off = window.api.onInput(setView);
    return () => {
      live = false;
      off();
    };
  }, []);
  return { view, setView };
}
