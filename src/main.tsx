import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ForceUpdater from "./ForceUpdater";
import "./pop.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ForceUpdater>
      <App />
    </ForceUpdater>
  </React.StrictMode>
);
