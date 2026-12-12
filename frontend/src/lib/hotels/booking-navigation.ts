export function navigateToHotelBookingStep(href: string) {
  // A new document lets the server read the current authentication cookies.
  const current = new URL(window.location.href);
  const destination = new URL(href, current);
  if (current.origin === destination.origin && current.pathname === destination.pathname && current.search === destination.search) {
    // A fragment-only change would otherwise keep the existing document.
    window.history.replaceState(window.history.state, "", href);
    window.location.reload();
    return;
  }
  window.location.assign(href);
}
