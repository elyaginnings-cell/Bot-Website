import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../dashboard.html", import.meta.url), "utf8");
const mobileCss = readFileSync(new URL("../coffee-shop-mobile.css", import.meta.url), "utf8");

test("mobile dashboard keeps the logout action visible and touch-accessible", () => {
  assert.match(html, /<button class="logout-btn" id="logout-button" type="button">Logout<\/button>/);
  const mobileRules = mobileCss.split("@media (max-width: 768px)")[1].split("@media (max-width: 420px)")[0];
  assert.match(mobileRules, /#app \.logout-btn\s*\{[^}]*display:\s*inline-flex\s*!important/s);
  assert.doesNotMatch(mobileRules, /#app \.logout-btn\s*\{[^}]*display:\s*none\s*!important/s);
  assert.match(mobileRules, /#app \.account\s*\{[^}]*flex-direction:\s*column/s);
});


test("latest mobile dashboard layout overrides older rules that hid logout", () => {
  const redesign = readFileSync(new URL("../mobile-dashboard-redesign.css", import.meta.url), "utf8");
  assert.match(redesign, /@media\s*\(max-width:\s*768px\)[\s\S]*?\.account\s+\.logout-btn\s*\{[^}]*display:\s*inline-flex\s*!important/s);
  assert.match(redesign, /\.account\s*\{[^}]*flex-direction:\s*row\s*!important/s);
});
