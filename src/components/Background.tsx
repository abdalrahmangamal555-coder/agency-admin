/** Soft layered "liquid glass" orbs behind all content. */
export function Background() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="orb" style={{ width: 620, height: 620, top: -180, left: "18%", background: "#0A84FF", animation: "drift-a 28s ease-in-out infinite" }} />
      <div className="orb" style={{ width: 520, height: 520, top: "38%", right: -140, background: "#64D2FF", animation: "drift-b 34s ease-in-out infinite" }} />
      <div className="orb" style={{ width: 560, height: 560, bottom: -220, left: "35%", background: "#BF5AF2", animation: "drift-c 40s ease-in-out infinite" }} />
    </div>
  );
}
