(() => {
  const root = new URL("../", document.currentScript.src);
  const button = document.getElementById("installApp");
  const status = document.getElementById("appStatus");
  let installPrompt;
  const show = text => { if (status) status.textContent = text; };

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register(new URL("sw.js", root), {scope:root.pathname})
      .then(async registration => {
        if (registration.active) {
          show("Core tools are ready offline.");
          return;
        }
        show("Downloading core tools for offline use…");
        const installing = registration.installing;
        installing?.addEventListener("statechange", () => {
          if (installing.state === "redundant") show("Offline download failed. Reload to try again.");
        });
        await navigator.serviceWorker.ready;
        show("Core tools are ready offline.");
      })
      .catch(() => show("Offline caching is unavailable in this browser."));
  }

  window.addEventListener("beforeinstallprompt", event => {
    if (!button) return;
    event.preventDefault();
    installPrompt = event;
    button.textContent = "Install Vermillion";
  });
  if (button) button.onclick = async () => {
    if (!installPrompt) {
      show("Use Install app in your browser menu, or Share → Add to Home Screen on iOS.");
      return;
    }
    const prompt = installPrompt;
    installPrompt = null;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      show(choice.outcome === "accepted" ? "Installation accepted." : "Installation dismissed.");
    } catch {
      show("Open the browser menu to install Vermillion.");
    }
  };
  window.addEventListener("appinstalled", () => show("Vermillion installed."));
})();
