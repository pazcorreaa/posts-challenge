"use client";

import { useEffect, useState } from "react";

type BackToTopProps = {
  // Element to focus after scrolling up, so the user can type right away.
  focusId: string;
};

// Floating button that appears after scrolling down one screen.
export default function BackToTop({ focusId }: BackToTopProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Visible once the user has scrolled more than one screen; hidden near the top.
    const onScroll = () => setVisible(window.scrollY > window.innerHeight);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function scrollToTop() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    // preventScroll keeps focusing from interrupting the smooth scroll.
    document.getElementById(focusId)?.focus({ preventScroll: true });
  }

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label="Back to top"
      // `invisible` also removes it from the tab order and the accessibility tree while hidden.
      className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-10 grid size-11 place-items-center rounded-full bg-teal text-white shadow-[0_6px_16px_-6px_rgb(47_65_86/0.5)] transition-[opacity,translate,scale,background-color,visibility] duration-200 ease-out hover:bg-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal motion-safe:active:scale-95 sm:bottom-6 sm:right-6 ${
        visible
          ? "visible opacity-100"
          : "invisible opacity-0 motion-safe:translate-y-2"
      }`}
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="size-5">
        <path
          d="M10 15.5V4.5M10 4.5 5 9.5M10 4.5l5 5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
