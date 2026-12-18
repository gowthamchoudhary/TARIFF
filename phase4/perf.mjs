import { chromium } from "playwright-core";
const b = await chromium.launch({
  channel: "chrome",
  args: [
    ...(process.env.UNLIMITED
      ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"]
      : []),
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--disable-background-timer-throttling",
  ],
});
const p = await b.newPage({ viewport: { width: 1920, height: 1200 } });
await p.goto("http://127.0.0.1:" + (process.env.PORT || 3094));
await p.waitForSelector("canvas[data-gpu]");
await p.waitForTimeout(1200);
console.log(
  await p.evaluate(async () => {
    const canvas = document.querySelector("canvas"),
      map = document.querySelector(".map");
    const gl = canvas.getContext("webgl2");
    const pixel = new Uint8Array(4);
    let draws = 0;
    const clear = gl.clear.bind(gl);
    gl.clear = (...a) => {
      clear(...a);
      queueMicrotask(() => {
        gl.readPixels(683, 384, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        if (pixel[3]) draws++;
      });
    };
    map.dispatchEvent(
      new WheelEvent("wheel", {
        bubbles: true,
        deltaY: -500,
        clientX: 683,
        clientY: 384,
      }),
    );
    await new Promise((r) => setTimeout(r, 500));

    const times = [],
      start = performance.now(),
      count = draws;
    await new Promise((resolve) => {
      function step(t) {
        if (t - start < times.length * (1000 / 60)) {
          requestAnimationFrame(step);
          return;
        }

        times.push(t);
        map.dispatchEvent(
          new WheelEvent("wheel", {
            bubbles: true,
            deltaY: 3 * Math.sin((t - start) / 300),
            clientX: 700,
            clientY: 370,
          }),
        );
        if (t - start < 4500) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
    const dt = (times.at(-1) - times[0]) / 1000;
    return {
      gpu: canvas.dataset.gpu,
      dt,
      pixel: [...pixel],
      raf: (times.length - 1) / dt,
      render: (draws - count) / dt,
    };
  }),
);
await b.close();

