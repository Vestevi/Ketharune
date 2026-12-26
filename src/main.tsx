import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles/index.css";

declare global {
  interface Window {
    __kethBoot?: {
      setProgress: (pct: number, label?: string) => void;
      finish: (label?: string, onDone?: () => void) => void;
    };
  }
}

window.__kethBoot?.setProgress(48);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
document.body.style.visibility = 'visible';
window.__kethBoot?.setProgress(72);
