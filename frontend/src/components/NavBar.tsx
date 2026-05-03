interface NavBarProps {
  activeView: "upload" | "query";
  onNavigate: (view: "upload" | "query") => void;
}

export function NavBar({ activeView, onNavigate }: NavBarProps) {
  return (
    <nav className="navbar" aria-label="Main navigation">
      {/* Brand */}
      <a
        className="navbar-brand"
        href="#"
        onClick={(e) => {
          e.preventDefault();
          onNavigate("upload");
        }}
        aria-label="ConstructIQ — go to Documents"
        style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}
      >
        {/* Building / document SVG icon */}
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ flexShrink: 0 }}
        >
          {/* Building outline */}
          <rect x="3" y="3" width="18" height="18" rx="1" />
          <path d="M3 9h18" />
          <path d="M9 21V9" />
          {/* Document lines */}
          <path d="M13 13h4" />
          <path d="M13 17h4" />
        </svg>
        ConstructIQ
      </a>

      {/* Nav links */}
      <ul className="navbar-nav" role="list">
        <li>
          <button
            type="button"
            className={`nav-link${activeView === "upload" ? " nav-link-active" : ""}`}
            onClick={() => onNavigate("upload")}
            aria-current={activeView === "upload" ? "page" : undefined}
            style={{ background: "none", border: "none", cursor: "pointer" }}
          >
            Documents
          </button>
        </li>
        <li>
          <button
            type="button"
            className={`nav-link${activeView === "query" ? " nav-link-active" : ""}`}
            onClick={() => onNavigate("query")}
            aria-current={activeView === "query" ? "page" : undefined}
            style={{ background: "none", border: "none", cursor: "pointer" }}
          >
            Query
          </button>
        </li>
      </ul>
    </nav>
  );
}
