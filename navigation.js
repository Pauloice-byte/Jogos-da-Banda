export function showModal(id) { document.getElementById(id)?.classList.remove("hidden"); }
export function hideModal(id) { document.getElementById(id)?.classList.add("hidden"); }
export function bindModalClose() {
 document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => hideModal(button.dataset.close)));
 document.querySelectorAll(".modal-backdrop").forEach(backdrop => backdrop.addEventListener("click", e => {
   if (e.target === backdrop) backdrop.classList.add("hidden");
 }));
 document.addEventListener("keydown", e => {
   if (e.key === "Escape") document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.add("hidden"));
 });
}
