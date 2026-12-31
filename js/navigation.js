export function showModal(id) { document.getElementById(id)?.classList.remove("hidden"); }
export function hideModal(id) {
 const modal=document.getElementById(id);
 modal?.classList.add("hidden");
 if(id==="game-modal") { const video=document.getElementById("game-preview-video"); if(video){video.pause();video.removeAttribute("src");video.load();video.classList.add("hidden");} }
 if(id==="feature-detail-modal") modal?.querySelectorAll("video").forEach(video=>{video.pause();video.removeAttribute("src");});
}
export function bindModalClose() {
 document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => hideModal(button.dataset.close)));
 document.querySelectorAll(".modal-backdrop").forEach(backdrop => backdrop.addEventListener("click", e => {
   if (e.target === backdrop) hideModal(backdrop.id);
 }));
 document.addEventListener("keydown", e => {
   if (e.key === "Escape") document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.add("hidden"));
 });
}
