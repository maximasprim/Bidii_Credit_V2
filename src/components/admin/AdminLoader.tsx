/**
 * The spinners of the admin area. They all use the SAME spinner and, for the full-screen ones, the SAME position (the centre of the
 * screen on the dashboard's background), so while the admin code downloads and then the menus are fetched the spinner stays put instead of
 * jumping between two different places.
 */
function Spinner() {
  return (
    <div
      className="h-8 w-8 animate-spin rounded-full border-2 border-mist-200"
      style={{ borderTopColor: "var(--color-ember-500)" }}
    />
  );
}

/** Whole screen: used before the dashboard shell exists (code downloading, menus loading). */
export function AdminScreenLoader() {
  return (
    <div className="flex h-screen items-center justify-center" style={{ backgroundColor: "var(--color-mist-50)" }}>
      <Spinner />
    </div>
  );
}

/**
 * Used inside the dashboard while a page's code downloads, so the sidebar and header stay where they are. Centred on the screen exactly like
 * the full-screen loader (and not blocking clicks), so the spinner does not move when the shell appears around it.
 */
export function AdminPageLoader() {
  return (
    <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
      <Spinner />
    </div>
  );
}