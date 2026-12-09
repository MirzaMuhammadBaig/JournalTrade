/**
 * Soft glowing lights that drift slowly behind every page.
 * Pure CSS (styles in globals.css): no JavaScript, only transform animations
 * that the GPU handles cheaply, and motion stops for people who ask their
 * device to reduce motion. Hidden from screen readers and never clickable.
 */
export function AmbientBackground() {
  return (
    <div className="ambient" aria-hidden="true">
      <span className="orb orb-1" />
      <span className="orb orb-2" />
      <span className="orb orb-3" />
      <span className="orb orb-4" />
      <span className="orb orb-5" />
    </div>
  );
}
