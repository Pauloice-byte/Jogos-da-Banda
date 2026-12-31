export function showModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
}
export function hideModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
  modal.querySelectorAll("video").forEach(video => { try { video.pause(); } catch (_) {} });
}
export function bindModalClose() {
  if (document.documentElement.dataset.jdbModalCloseBound === "true") return;
  document.documentElement.dataset.jdbModalCloseBound = "true";
  // Capture phase avoids game-specific handlers swallowing the close action.
  document.addEventListener("click", event => {
    const button = event.target.closest?.("[data-close]");
    if (!button) return;
    event.preventDefault();
    hideModal(button.dataset.close);
  }, true);
  document.querySelectorAll(".modal-backdrop").forEach(backdrop => backdrop.addEventListener("click", event => {
    if (event.target === backdrop) hideModal(backdrop.id);
  }));
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    const open = [...document.querySelectorAll(".modal-backdrop:not(.hidden)")];
    if (open.length) hideModal(open[open.length - 1].id);
  });
}
