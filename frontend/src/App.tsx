import { useState } from "react";
import { NavBar } from "./components/NavBar";
import { UploadView } from "./views/UploadView";
import { QueryView } from "./views/QueryView";

type View = "upload" | "query";

export default function App() {
  const [activeView, setActiveView] = useState<View>("upload");

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--color-bg)" }}>
      <NavBar activeView={activeView} onNavigate={setActiveView} />
      {activeView === "upload" ? <UploadView /> : <QueryView />}
    </div>
  );
}
