import { useEffect, useRef } from "react";

interface LogoProps {
  className?: string;
}

/**
 * Official POKKING geometric wordmark SVG.
 */
export function PokkingLogo({ className = "h-7 w-auto" }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 947.9 145.8"
      role="img"
      aria-label="POKKING"
      className={className}
    >
      <path d="M1.7,5.9h50.7c32.2,0,68.3,9.2,68.3,47.5c0,34.4-28.9,48.3-62,48.3h-1.8v38.1H1.7V5.9z M58.3,67.7c9.4,0,13.9-5,13.9-11.3 s-4.6-11.3-13.9-11.3h-1.5v22.6H58.3z" />
      <path d="M204.3,3.9c42,0,74.7,30.2,74.7,69s-32.7,69-74.7,69s-74.7-30.1-74.7-69S162.3,3.9,204.3,3.9z M204.3,94.5 c11.5,0,20.7-9.2,20.7-20.7s-9.2-20.7-20.7-20.7s-20.7,9.2-20.7,20.7S192.8,94.5,204.3,94.5z" />
      <path d="M292.3,5.9h55.1v55.9l0.4,0.2l22.8-56h60.3l-31.6,62.1l34.2,71.8h-62l-23.7-63.1l-0.4,0.2v62.9h-55.1V5.9z" />
      <path d="M443.4,5.9h55.1v55.9l0.4,0.2l22.8-56H582l-31.6,62.1l34.2,71.8h-62l-23.7-63.1l-0.4,0.2v62.9h-55.1V5.9z" />
      <path d="M594.6,5.9h55.1v133.9h-55.1V5.9z" />
      <path d="M666,5.9h50.1l39.4,57.2l0.4-0.2v-57h49.6v133.9h-50.1l-39.4-57.2l-0.4,0.2v57H666V5.9z" />
      <path d="M818.4,74c0-40.3,33.1-70.1,79.9-70.1c17.8,0,34,4.3,44.6,9.6v45.9c-10.7-4.6-27.4-9.1-39.8-9.1 c-19.6,0-29.8,11.1-29.8,25.5c0,15.7,12.4,25.2,25.9,25.2c2.6,0,4.4-0.4,5.5-0.7v-6.8h-13.3v-30h54.8v66.2 c-9.8,6.1-27.2,12.2-49.2,12.2C848.7,141.9,818.4,112.5,818.4,74z" />
    </svg>
  );
}

/**
 * Interactive mouse-tracking goker footer logo (same pupil physics as ui.goker.dev).
 */
export function GokerFooterLogo({ className = "h-6 w-auto" }: LogoProps) {
  const pupilLRef = useRef<SVGCircleElement | null>(null);
  const pupilRRef = useRef<SVGCircleElement | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let pointerX = 0;
    let pointerY = 0;
    let rafPending = false;

    const updatePupil = (pupil: SVGCircleElement | null) => {
      if (!pupil) return;
      const rect = pupil.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = pointerX - cx;
      const dy = pointerY - cy;
      const dist = Math.hypot(dx, dy);
      const scale = Math.min(
        Math.max(0.75 + (1 - Math.min(dist / 1600, 1)) * 0.75, 0.75),
        1.5,
      );
      const offset = Math.min(dist, 20);
      const angle = Math.atan2(dy, dx);
      pupil.style.transformOrigin = "center";
      pupil.style.transformBox = "fill-box";
      pupil.style.transform = `translate(${offset * Math.cos(angle)}px, ${offset * Math.sin(angle)}px) rotate(${angle * (180 / Math.PI) - 40}deg) scale(${scale})`;
    };

    const flush = () => {
      updatePupil(pupilLRef.current);
      updatePupil(pupilRRef.current);
      rafPending = false;
    };

    const onPointer = (e: MouseEvent | TouchEvent) => {
      if ("touches" in e && e.touches[0]) {
        pointerX = e.touches[0].clientX;
        pointerY = e.touches[0].clientY;
      } else if ("clientX" in e) {
        pointerX = e.clientX;
        pointerY = e.clientY;
      }
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(flush);
      }
    };

    document.addEventListener("mousemove", onPointer, { passive: true });
    document.addEventListener("touchmove", onPointer, { passive: true });
    return () => {
      document.removeEventListener("mousemove", onPointer);
      document.removeEventListener("touchmove", onPointer);
    };
  }, []);

  return (
    <a
      href="https://goker.dev"
      target="_blank"
      rel="noreferrer"
      aria-label="goker"
      className="inline-flex items-center opacity-90 transition hover:opacity-100"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 546.34 278.08"
        role="img"
        aria-label="goker"
        className={`goker-logo ${className}`}
      >
        <path
          fill="currentColor"
          d="M267,87.29c-2.26-42.46-36.85-75.14-77.25-73C165.13,15.61,144,29.61,131.81,50,117.56,29.17,94.43,16.2,69,17.55,28.62,19.7-2.22,57.25.13,101.41s37,78.23,77.4,76.08a68.83,68.83,0,0,0,41.83-17.27c3.26,12,7.37,23.3,11.56,35.42a5.16,5.16,0,0,1-1.46,5.55c-15.6,13.77-48.9,41.5-59.78,53.09-21.76,22.19-26.52,34.62,8,11.22,24-15.08,51.33-29.7,70.7-47.9,11.18-9.4,10.18-21.07,4.71-33.39-5.91-12.11-9.31-24.05-11.25-39.17,14.24,15.2,34.34,24.19,56.15,23C238.38,165.92,269.3,129.76,267,87.29ZM73.32,152.66c-28,0-50.72-24.89-50.72-55.6s22.71-55.6,50.72-55.6S124,66.36,124,97.06,101.33,152.66,73.32,152.66Zm121.8-7c-27.77,0-50.29-23.86-50.29-53.28S167.35,39.1,195.12,39.1,245.4,63,245.4,92.38,222.89,145.66,195.12,145.66Z"
        />
        <path
          fill="currentColor"
          opacity="0.35"
          d="M545.71,38.65c-12.37-33.33-59.26-49.13-81.64-14.43C459.94,7.15,440-2.3,422.73.48c-20.79,3-37,18.35-45.52,35.67-14.28,29.3-9.63,66.47,13.7,90.35h0c-18.81,14.76-38.63,5.66-50.77-12a142.46,142.46,0,0,1-17.48-32.09c-2.76-2.65-7.53-3.82-10.22-4.2C320.57,58.4,340,33,352.83,23.09c9.69-8.62,19-14.67,20.13-17.78C372.28,0,354.66,7.18,345.48,12c-22.71,11.6-43.51,32-54.2,53.59-3.16-13.15-5.15-27.75-11.33-40-1.17-2.29-3.52-4.79-5.65-5.59-4.06-1.52-9.08-1.12-12.13,1.06-3.5,2.49-5.52,7-4,10.91,17.85,47,13.89,94.64,13,111.39a12.07,12.07,0,0,0,11.7,12.47l.42,0A12.28,12.28,0,0,0,296.1,145c1.27-13.63,3.51-31.28,7.57-44.31,18.62,43.3,60.5,78.59,106.2,41.72C425.79,153.1,445.73,158.33,465,158c17.45-1.66,30.19-13.14,24-30.45-13-28.17-23.87-129.4,34.38-98.46C529.32,30.58,550.23,53.6,545.71,38.65Zm-137.55,70.7a55.08,55.08,0,0,1-13.55-28.11,62.66,62.66,0,0,1,3.49-31.45c3.64-9.22,10.48-18,19.28-22.81,10-6.23,25.54-3.56,23.23,9.9-.73,10.64-5.49,22-10,32.35C424.51,83.14,417.52,97.26,408.16,109.35ZM462,134.46c-12.14-.68-24.72-3.34-35-9.58,11.44-14.44,19.65-30.75,26.84-47.37C454.67,96.67,458,116,465,133.9,464,134.12,463,134.31,462,134.46Z"
        />
        <circle
          ref={pupilLRef}
          fill="currentColor"
          cx="74.3"
          cy="96.5"
          r="15.7"
        />
        <circle
          ref={pupilRRef}
          fill="currentColor"
          cx="195.1"
          cy="92.4"
          r="15.7"
        />
      </svg>
    </a>
  );
}
