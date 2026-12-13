// Both renderers read the same state, including during WebGL startup or loss.
export function bindCamera(viewport, state, redraw) {
  const get = (id) => document.getElementById(id);
  const presets = [...document.querySelectorAll("[data-camera]")];
  const pointers = new Map();
  const min = 0.55,
    max = 4;
  function zoom(value) {
    state.zoom = Math.min(max, Math.max(min, value));
    get("magnification").value = Math.round(state.zoom * 100) + "%";
    get("in").disabled = state.zoom >= max;
    get("out").disabled = state.zoom <= min;
    redraw();
  }
  function rotate(delta) {
    state.angle += delta;
    redraw();
  }
  function select(view) {
    state.view = view;
    if (view === "weeds") state.after = false;
    presets.forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.camera === view)),
    );
    zoom(1);
  }
  function reset() {
    state.angle = 0;
    select("overview");
  }
  presets.forEach((b) =>
    b.addEventListener("click", () => select(b.dataset.camera)),
  );
  get("rotate").onclick = () => rotate(Math.PI / 4);
  get("reset").onclick = reset;
  get("in").onclick = () => zoom(state.zoom * 1.25);
  get("out").onclick = () => zoom(state.zoom / 1.25);
  get("toggle").onclick = () => {
    state.after = !state.after;
    redraw();
  };
  viewport.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case "+":
      case "=":
        get("in").click();
        break;
      case "-":
        get("out").click();
        break;
      case "ArrowLeft":
        rotate(-Math.PI / 12);
        break;
      case "ArrowRight":
        rotate(Math.PI / 12);
        break;
      case "0":
        reset();
        break;
      default:
        return;
    }
    event.preventDefault();
  });
  viewport.addEventListener(
    "wheel",
    (event) => {
      if (!event.deltaY) return;
      const unit = [1, 16, viewport.clientHeight][event.deltaMode] || 1;
      const delta = event.deltaY * unit * (event.ctrlKey ? 0.01 : 0.002);
      if (
        !event.ctrlKey &&
        ((delta > 0 && state.zoom === min) || (delta < 0 && state.zoom === max))
      )
        return;
      event.preventDefault();
      zoom(state.zoom * Math.exp(-Math.max(-0.5, Math.min(0.5, delta))));
    },
    { passive: false },
  );
  // Safari exposes desktop trackpad pinch as a gesture instead of a wheel.
  // Touchscreens already have two captured pointers.
  let pinchStart = 1;
  viewport.addEventListener("gesturestart", (event) => {
    event.preventDefault();
    pinchStart = state.zoom;
  });
  viewport.addEventListener("gesturechange", (event) => {
    event.preventDefault();
    if (!pointers.size && event.scale > 0) zoom(pinchStart * event.scale);
  });
  const distance = () => {
    const [a, b] = pointers.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  viewport.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    viewport.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  });
  viewport.addEventListener("pointermove", (e) => {
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    const gap = pointers.size === 2 && distance();
    pointers.set(e.pointerId, e);
    if (pointers.size === 1) rotate((e.clientX - previous.clientX) * 0.009);
    else if (gap > 1 && distance() > 1) zoom((state.zoom * distance()) / gap);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    viewport.addEventListener(type, (e) => pointers.delete(e.pointerId));
  reset();
}
