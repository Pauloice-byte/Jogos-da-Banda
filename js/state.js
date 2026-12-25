export const state = {
  language: localStorage.getItem("jdb-language") || "pt",
  user: null,
  profile: null,
  authMode: "login",
  selectedGame: null
};
export function setLanguage(language) {
  state.language = language;
  localStorage.setItem("jdb-language", language);
  document.documentElement.lang = language === "pt" ? "pt-AO" : "en";
}
