document.addEventListener("DOMContentLoaded", () => {
  const pingElement = document.getElementById("pingResult");
  if (pingElement) {
    void fetch("/ping")
      .then((response) => response.json())
      .then((payload: { message?: string }) => {
        pingElement.textContent = `Ping response: ${payload.message ?? JSON.stringify(payload)}`;
      })
      .catch((error: unknown) => {
        pingElement.textContent = `Ping failed: ${String(error)}`;
      });
  }

  const helloButton = document.getElementById("helloBtn");
  const helloOutput = document.getElementById("helloOutput");
  if (!(helloButton instanceof HTMLButtonElement) || !helloOutput) return;

  helloButton.addEventListener("click", () => {
    helloOutput.textContent = "Hello from the static JS!";
  });
});