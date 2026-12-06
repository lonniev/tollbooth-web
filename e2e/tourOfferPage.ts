// The page script for the tour-offer e2e test: the real `offerTour`, in front of
// a "board" that counts every press it receives.

import { offerTour } from "../src/tour/run.ts";

const log: string[] = [];
const press = () => log.push("board pressed");

document.body.innerHTML = `
  <main id="app"><button id="board" type="button" style="position:fixed;left:0;top:0;width:100vw;height:100vh">board</button></main>
  <aside id="toast">a portal outside the app root</aside>`;
document.getElementById("board")!.addEventListener("click", press);
document.addEventListener("keydown", (e) => { if (e.target === document.getElementById("board") && e.key === "Enter") press(); });

let offer: ReturnType<typeof offerTour> | null = null;

const api = {
  open() {
    log.length = 0;
    offer = offerTour({ onYes: () => log.push("yes"), onNo: () => log.push("no") });
    document.getElementById("board")!.focus();
    offer.show();
  },
  /** Everything the page set aside, by id. */
  held: () => ["app", "toast"].filter((id) => (document.getElementById(id) as HTMLElement).inert),
  log: () => [...log],
  popover: () => !!document.querySelector(".tb-tour-offer"),
  /** What the No button prints, and whether the Esc key cap is on screen. */
  no: () => {
    const b = document.querySelector<HTMLElement>(".tb-tour-no")!;
    const k = b.querySelector<HTMLElement>(".tb-tour-key")!;
    return { text: b.textContent, keyShown: getComputedStyle(k).display !== "none", shortcut: b.getAttribute("aria-keyshortcuts") };
  },
  closeButton: () => !!document.querySelector(".tb-tour-offer .driver-popover-close-btn"),
};

(globalThis as { offerPage?: typeof api }).offerPage = api;
