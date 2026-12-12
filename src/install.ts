interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function offerInstallation(button: HTMLButtonElement) {
  let deferred: InstallPrompt | undefined;
  window.addEventListener("beforeinstallprompt", (event) => {
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    event.preventDefault();
    deferred = event as InstallPrompt;
    button.hidden = false;
  });
  button.addEventListener("click", async () => {
    const prompt = deferred;
    deferred = undefined;
    button.hidden = true;
    await prompt?.prompt().catch(() => {});
  });
  window.addEventListener("appinstalled", () => {
    deferred = undefined;
    button.hidden = true;
  });
}
