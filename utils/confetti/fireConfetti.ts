export async function fireScreenConfetti() {
  if (typeof window === "undefined") return;

  const { default: confetti } = await import("canvas-confetti");

  const canvas = document.createElement("canvas");
  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "9999";
  document.body.appendChild(canvas);

  const myConfetti = confetti.create(canvas, { resize: true, useWorker: true });

  const end = Date.now() + 900;

  (function frame() {
    myConfetti({
      particleCount: 6,
      startVelocity: 45,
      spread: 360,
      ticks: 180,
      origin: { x: Math.random(), y: -0.1 },
      colors: ["#2200FF", "#0A0244", "#FFFFFF", "#F6C945", "#10B981"],
    });

    if (Date.now() < end) {
      window.requestAnimationFrame(frame);
    } else {
      window.setTimeout(() => {
        try {
          myConfetti.reset();
        } catch {
          // ignore
        }
        canvas.remove();
      }, 250);
    }
  })();
}

