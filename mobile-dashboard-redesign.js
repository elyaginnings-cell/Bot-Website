/* Put the server switcher immediately below the mobile app bar.
   Restore its original desktop position when the viewport grows. */
(function () {
  "use strict";
  function initMobileServerPanel() {
    var app = document.getElementById("app");
    var main = app && app.querySelector(":scope > .main.coffee-main");
    var header = main && main.querySelector(":scope > .coffee-counter");
    var panel = app && app.querySelector(":scope > .cafe-server-card");
    if (!app || !main || !header || !panel) return;

    panel.classList.add("mobile-server-panel");
    var media = window.matchMedia("(max-width: 900px)");
    function place() {
      if (media.matches) {
        if (panel.parentElement !== main || panel.previousElementSibling !== header) {
          header.insertAdjacentElement("afterend", panel);
        }
      } else if (panel.parentElement !== app) {
        main.insertAdjacentElement("afterend", panel);
      }
    }
    place();
    if (media.addEventListener) media.addEventListener("change", place);
    else if (media.addListener) media.addListener(place);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMobileServerPanel, { once: true });
  } else {
    initMobileServerPanel();
  }
})();
