/**
 * Renders subtle ambient aurora backdrop underneath the glass panels
 * using hardware-friendly soft radial gradients (no expensive CSS blur filters or infinite animations).
 */
export function LiquidGlassDefs() {
  return null;
}

export function AmbientBackdrop() {
  return (
    <div className="ambient-backdrop" aria-hidden="true">
      <div className="ambient-orb ambient-orb-1" />
      <div className="ambient-orb ambient-orb-2" />
      <div className="ambient-orb ambient-orb-3" />
      <div className="ambient-orb ambient-orb-4" />
    </div>
  );
}
