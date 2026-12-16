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
    var sidebar = app.querySelector(".sidebar");
    var media = window.matchMedia("(max-width: 900px)");
    function syncSidebarAccessibility() {
      if (!sidebar) return;
      var hidden = !media.matches || !document.body.classList.contains("dashboard-nav-open");
      var value = hidden ? "true" : "false";
      if (sidebar.getAttribute("aria-hidden") !== value) sidebar.setAttribute("aria-hidden", value);
    }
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
    syncSidebarAccessibility();
    if (sidebar && window.MutationObserver) {
      var observer = new MutationObserver(syncSidebarAccessibility);
      observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
      observer.observe(sidebar, { attributes: true, attributeFilter: ["aria-hidden"] });
    }
    if (media.addEventListener) media.addEventListener("change", function () { place(); syncSidebarAccessibility(); });
    else if (media.addListener) media.addListener(place);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMobileServerPanel, { once: true });
  } else {
    initMobileServerPanel();
  }
})();
