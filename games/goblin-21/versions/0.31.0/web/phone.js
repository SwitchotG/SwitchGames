// Safari on the iPhone lets no game go full screen. It only puts its bar away when a page is scrolled, so the page is made taller than the
// screen, the game is pinned to the screen, and while the bar is there a sheet on top asks for a swipe and takes it.
// Opened from the Home Screen there is no bar, and none of this happens. tools/release.sh puts this file next to index.html.
(function () {
  if (!/iPhone|iPod/.test(navigator.userAgent) || navigator.standalone || matchMedia("(display-mode: standalone)").matches) return;

  var style = document.createElement("style");
  style.textContent =
    "html { scrollbar-width: none; }" +
    "html, body { overflow: visible !important; touch-action: pan-y !important; }" +
    "body { height: calc(100vh + 400px); }" +
    "#canvas { position: fixed; left: 0; top: 0; touch-action: none; }" +
    "#status { position: fixed !important; }" +
    "#swipe { position: fixed; left: 0; top: 0; width: 100%; height: 100vh; z-index: 10; display: none; cursor: pointer; touch-action: pan-y;" +
    " background: rgba(20, 16, 12, .82); color: #f3e9d2; font: bold 22px Georgia, serif; text-align: center;" +
    " -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }" +
    "#swipe div { position: absolute; left: 0; right: 0; top: 14vh; }" +
    "#swipe b { display: block; font-size: 64px; line-height: 1; color: #8fae55; animation: swipe 1.1s ease-in-out infinite; }" +
    "#swipe small { display: block; margin-top: 14px; font-size: 14px; font-weight: normal; opacity: .8; }" +
    "#lvh { position: fixed; top: 0; width: 0; height: 100lvh; visibility: hidden; }" +
    "@keyframes swipe { 0% { transform: translateY(26px); opacity: 0; } 50% { opacity: 1; } 100% { transform: translateY(-14px); opacity: 0; } }";
  document.head.appendChild(style);

  addEventListener("DOMContentLoaded", function () {
    var sheet = document.createElement("div");
    sheet.id = "swipe";
    sheet.innerHTML = "<div><b>&#8593;</b>Swipe up for full screen<small>Tap to play like this. No bar at all: Share &rsaquo; Add to Home Screen</small></div>";
    var ruler = document.createElement("div");  // as high as the screen is without the bar
    ruler.id = "lvh";
    document.body.append(sheet, ruler);

    var width = 0, tallest = 0, refused = false, shown = false, timer = 0;
    function look() {
      if (innerWidth !== width) {  // the phone was turned
        width = innerWidth;
        tallest = 0;
        refused = false;
      }
      tallest = Math.max(tallest, innerHeight, ruler.offsetHeight);
      var show = !refused && innerWidth > innerHeight && innerHeight < tallest - 12;  // upright the game asks to turn the phone
      if (show === shown) return;
      shown = show;
      if (show) scrollTo(0, 0);  // room for the swipe
      sheet.style.display = show ? "block" : "none";
    }
    function soon() {  // the bar slides, and turning the phone takes a moment
      clearTimeout(timer);
      timer = setTimeout(look, 250);
    }
    addEventListener("resize", soon);
    addEventListener("orientationchange", soon);
    sheet.addEventListener("click", function () { refused = true; look(); });
    look();
  });
})();
