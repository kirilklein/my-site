"use client";

import { useState, useEffect, useCallback } from "react";

const navItems = [
  { label: "home", href: "#home" },
  { label: "lab", href: "#lab" },
  { label: "about", href: "#about" },
  { label: "projects", href: "#projects" },
  { label: "contact", href: "#contact" },
];

function navLinkClass(isActive: boolean) {
  return `px-3 py-1 rounded transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-400 focus-visible:outline-offset-2 ${
    isActive
      ? "text-green-300 bg-green-500/10"
      : "text-zinc-500 hover:text-green-400"
  }`;
}

export default function Navigation() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState("home");
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const closeMenu = useCallback(() => setIsMenuOpen(false), []);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);

      const sections = ["contact", "projects", "about", "lab"];
      for (const section of sections) {
        const element = document.getElementById(section);
        if (element) {
          const rect = element.getBoundingClientRect();
          if (rect.top <= 100) {
            setActiveSection(section);
            return;
          }
        }
      }
      setActiveSection("home");
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (!isMenuOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isMenuOpen, closeMenu]);

  return (
    <nav
      aria-label="Primary"
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled || isMenuOpen
          ? "bg-black/90 backdrop-blur-sm border-b border-zinc-800"
          : "bg-transparent"
      }`}
    >
      <div className="max-w-4xl mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <a
            href="#home"
            onClick={closeMenu}
            className="font-mono text-green-400 hover:text-green-300 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-400 focus-visible:outline-offset-2 rounded"
          >
            <span className="text-green-500">~/</span>kiril
          </a>

          <div className="hidden md:flex items-center gap-1 font-mono text-sm">
            {navItems.map((item, index) => (
              <span key={item.label} className="flex items-center">
                <a
                  href={item.href}
                  className={navLinkClass(activeSection === item.label)}
                >
                  {item.label}
                </a>
                {index < navItems.length - 1 && (
                  <span className="text-zinc-700" aria-hidden="true">
                    /
                  </span>
                )}
              </span>
            ))}
          </div>

          <button
            type="button"
            className="md:hidden font-mono text-sm text-green-400 px-2 py-1 rounded border border-zinc-700 hover:border-green-500/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-400 focus-visible:outline-offset-2"
            aria-expanded={isMenuOpen}
            aria-controls="mobile-nav-menu"
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? "[close]" : "[menu]"}
          </button>
        </div>

        {isMenuOpen && (
          <div
            id="mobile-nav-menu"
            className="md:hidden mt-4 pt-4 border-t border-zinc-800 font-mono text-sm"
          >
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  className={`block ${navLinkClass(activeSection === item.label)}`}
                  onClick={closeMenu}
                >
                  <span className="text-green-500">$</span> cd /{item.label}
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
