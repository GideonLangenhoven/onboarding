import type { CSSProperties } from "react";

// Brand colours only: pine and amber, full and lighter. Mint vanishes on the paper background.
const COLOURS = ["rgb(var(--accent))", "rgb(var(--warm))", "rgb(var(--accent) / 0.55)", "rgb(var(--warm) / 0.6)"];

// Fixed noise rather than Math.random, so render stays pure. Each property reads
// its own stretch of the noise, otherwise the pieces fall in visible bands.
const noise = (n: number) => {
  const x = Math.sin(n) * 43758.5453;
  return x - Math.floor(x);
};

const PIECES = Array.from({ length: 72 }, (_, i) => ({
  left: noise(i + 1) * 100,
  delay: noise(i + 101) * 700,
  duration: 1800 + noise(i + 201) * 1200,
  drift: noise(i + 301) * 200 - 100,
  spin: 270 + noise(i + 401) * 630,
  width: 6 + (i % 3) * 2,
  colour: COLOURS[i % COLOURS.length],
}));

/** A short burst of the brand's colours for a big moment. Hidden under reduced motion. */
export default function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {PIECES.map((p, i) => (
        <span
          key={i}
          style={
            {
              left: `${p.left}%`,
              width: p.width,
              height: p.width / 2,
              background: p.colour,
              animationDelay: `${p.delay}ms`,
              animationDuration: `${p.duration}ms`,
              "--drift": `${p.drift}px`,
              "--spin": `${p.spin}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
