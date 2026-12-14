import { bindCamera } from "./camera.js";
import { estimate } from "./quote.js";
import { bindRequestForm } from "./request-form.js";
import { coveredCountry, gardenBenchmark } from "./market-benchmarks.mjs";
const $ = (id) => document.getElementById(id),
  canvas = $("garden"),
  ctx = canvas.getContext("2d");
const fields = [
  "type",
  "area",
  "height",
  "finish",
  "weed",
  "hedge",
  "edge",
  "waste",
  "patio",
  "frequency",
];

const state = { after: true, view: "overview", angle: 0, zoom: 1 };
const on = (id) => $(id).checked;
// Keep the customer's non-personal configuration on this device.
const storageKey = "rakecrew.garden.v1";
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
  if (saved && typeof saved === "object") {
    for (const id of fields) {
      const el = $(id),
        v = saved[id];
      if (el.type === "checkbox" && typeof v === "boolean") el.checked = v;
      else if (
        el.tagName === "SELECT" &&
        [...el.options].some((o) => o.value === v)
      )
        el.value = v;
      else if (el.type === "range" && Number.isFinite(Number(v)) && v !== null)
        el.value = Math.min(+el.max, Math.max(+el.min, +v));
    }
  }
} catch {}
function readJob() {
  return Object.fromEntries(
    fields.map((id) => [id, $(id).type === "checkbox" ? on(id) : $(id).value]),
  );
}
function saveConfiguration() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(readJob()));
  } catch {}
}
fields.forEach((id) => $(id).addEventListener("input", saveConfiguration));
$("type").addEventListener("change", () => {
  document.getElementById("journey-note").textContent =
    $("type").value === "Commercial"
      ? "Grounds maintenance: configure a representative zone. Final scope and recurring contracts require a site assessment."
      : "Home gardening: configure your lawn and choose the finishing services you need.";
});
$("type").dispatchEvent(new Event("change"));

const money = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});
const staticHosting = document.body.dataset.hosting !== "next";
const postcodeShape = /^(?:GIR|[A-Z]{1,2}[0-9][A-Z0-9]?)\s*[0-9][A-Z]{2}$/i;
const suppliedPostcode = new URLSearchParams(location.search).get("postcode") || "";
if (postcodeShape.test(suppliedPostcode)) $("postcode").value = suppliedPostcode.toUpperCase();
let locationEstimate;
let lookupVersion = 0;
let rateTimer;
let expiryTimer;

function render() {
  const job = readJob();
  $("areaOut").value = job.area + " m²";
  $("heightOut").value = job.height + " cm";
  $("duration").textContent = "Estimated labour: " + estimate(job).hours.toFixed(1) + " hours per visit";
  const price = locationEstimate?.rateExpires && Date.parse(locationEstimate.rateExpires) > Date.now()
    ? locationEstimate.estimatePence : null;
  const excluded = locationEstimate?.covered === false;
  const total = excluded
    ? "Outside our service area"
    : price !== null
      ? "Estimated " + money.format(price / 100) + " per visit"
      : job.type === "Commercial" ? "Site assessment required" : "Request a local quote";
  $("price").textContent = total;
  $("rate-note").textContent = excluded
    ? "This postcode is outside Rakecrew’s garden service area."
    : price !== null
      ? `Approved local cost data checked ${new Date(locationEstimate.rateChecked).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "Europe/London" })}.`
      : staticHosting
        ? "Check your postcode for coverage and any local market benchmark. Ask Rakecrew for a price for your garden."
        : "Enter and check your postcode. If a current local rate is unavailable, we’ll use a quote.";
  const benchmark = $("market-benchmark");
  benchmark.replaceChildren();
  benchmark.hidden = !locationEstimate?.benchmark;
  if (locationEstimate?.benchmark) {
    const data = locationEstimate.benchmark;
    const link = document.createElement("a");
    link.href = data.url;
    link.textContent = "HaMuch";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    benchmark.append(
      `2026 market benchmark for ${data.area}: ${data.rate}. `,
      link,
      `, checked ${data.checked}. Excludes VAT and call-out charges. It is a market comparison.`,
    );
  }

  const lines = fields.map((id) => id + ": " + job[id]);
  lines.push("Postcode: " + $("postcode").value, "Local estimate: " + total);
  $("quote").hidden = excluded;
  $("quote").href = "mailto:sales@rakecrew.com?subject=Garden%20quote&body=" +
    encodeURIComponent(lines.join("\n"));
}

async function lookupMarket(postcode) {
  if (!postcodeShape.test(postcode)) return { error: "Enter a valid UK postcode." };
  const url = "https://api.postcodes.io/postcodes/" + encodeURIComponent(postcode.replace(/\s+/g, ""));
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (response.status === 404) return { error: "Enter a valid UK postcode." };
  if (!response.ok) throw new Error("Postcode lookup unavailable");
  const { result: location } = await response.json();
  return { location, covered: coveredCountry(location.country), benchmark: gardenBenchmark(location) };
}

async function lookupEstimate() {
  clearTimeout(rateTimer);
  clearTimeout(expiryTimer);
  const version = ++lookupVersion;
  const postcode = $("postcode").value.trim();
  const out = $("location");
  out.textContent = "Checking your postcode…";
  try {
    const query = new URLSearchParams({ postcode, garden: JSON.stringify(readJob()) });
    const data = staticHosting
      ? await lookupMarket(postcode)
      : await fetch(`/api/garden-estimate?${query}`).then((response) => response.json());
    if (version !== lookupVersion) return;
    if (data.error) {
      locationEstimate = undefined;
      out.textContent = data.error || "Unable to check the postcode.";
      return;
    }
    locationEstimate = data;
    const place = data.location;
    out.textContent = `${place.postcode} · ${place.admin_district || place.country}. `;
    if (data.covered && Number.isFinite(place.latitude) && Number.isFinite(place.longitude)) {
      const link = document.createElement("a");
      link.href = "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(place.latitude + "," + place.longitude);
      link.textContent = "View postcode on map";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      out.append(link);
    }
    if (data.rateExpires) {
      const remaining = Date.parse(data.rateExpires) - Date.now();
      expiryTimer = setTimeout(render, Math.max(0, Math.min(remaining, 2_147_483_647)));
    }
  } catch {
    if (version === lookupVersion) {
      locationEstimate = undefined;
      out.textContent = "Postcode pricing is unavailable. You can request a quote.";
    }
  } finally {
    if (version === lookupVersion) render();
  }
}

fields.forEach((id) => $(id).addEventListener("input", () => {
  if (!staticHosting && (locationEstimate || $("location").textContent === "Checking your postcode…")) {
    lookupVersion++;
    // Keep the postcode and benchmark context while refreshing the price.
    if (locationEstimate) locationEstimate = { ...locationEstimate, estimatePence: null, rateExpires: null };
    clearTimeout(rateTimer);
    rateTimer = setTimeout(lookupEstimate, 300);
  }
  render();
  if (!["type", "waste", "frequency"].includes(id)) redraw();
}));

$("postcode").addEventListener("input", () => {
  lookupVersion++;
  clearTimeout(rateTimer);
  clearTimeout(expiryTimer);
  locationEstimate = undefined;
  $("location").textContent = "";
  render();
});
$("lookup").addEventListener("submit", (event) => {
  event.preventDefault();
  locationEstimate = undefined;
  render();
  void lookupEstimate();
});
render();
bindRequestForm(readJob, [...fields.map($), $("postcode")], {
  readPostcode: () => $("postcode").value.trim(),
  readCoverage: () => locationEstimate,
  onlineRequests: !staticHosting,
});
let renderScene;
let frame;
function redraw() {
  $("toggle").textContent = state.after ? "Show before" : "Show after";
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (renderScene) renderScene(state);
    else draw();
  });
}
bindCamera($("viewport"), state, redraw);
if (new URLSearchParams(location.search).get("preview") !== "2d") {
  import("./scene3d.js")
    .then(({ createScene }) => {
      renderScene = createScene(canvas, () => {
        renderScene = null;
        redraw();
      });
      redraw();
    })
    .catch((error) => console.warn("Using illustrated preview", error));
}
function poly(points, fill) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function draw() {
  if (!ctx) return;
  const { after, view: camera, angle } = state;
  const zoom = state.zoom * (camera === "overview" ? 0.9 : 2.8);
  const a = +$("area").value,
    h = +$("height").value;
  ctx.lineWidth = 1;
  ctx.clearRect(0, 0, 800, 600);
  const bg = ctx.createLinearGradient(0, 0, 0, 600);
  bg.addColorStop(0, "#466d50");
  bg.addColorStop(1, "#14291d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 800, 600);
  const s = (0.72 + 0.28 * Math.sqrt(a / 500)) * zoom,
    focus = {
      overview: [0, 0],
      weeds: [-70, 35],
      lawn: [25, -30],
      hedge: [-180, 0],
    }[camera],
    p = (x, y, z = 0) => {
      x -= focus[0];
      y -= focus[1];
      const u = x * Math.cos(angle) - y * Math.sin(angle),
        v = x * Math.sin(angle) + y * Math.cos(angle);
      return [400 + (u - v) * s, 280 + (u + v) * 0.48 * s - z * s];
    };
  const tile = (x, y, w, d, color, z = 0) =>
    poly(
      [p(x, y, z), p(x + w, y, z), p(x + w, y + d, z), p(x, y + d, z)],
      color,
    );
  poly([p(-210, -210), p(210, -210), p(210, 210), p(-210, 210)], "#c5ad85");
  poly(
    [p(-210, 210), p(210, 210), p(210, 210, -22), p(-210, 210, -22)],
    "#78694e",
  );
  poly(
    [p(210, -210), p(210, 210), p(210, 210, -22), p(210, -210, -22)],
    "#998363",
  );
  for (let i = 0; i < 16; i++)
    tile(
      -190 + i * 23.75,
      -190,
      23.8,
      380,
      after
        ? $("finish").value === "Striped" && i % 2
          ? "#80a94d"
          : "#588c3b"
        : "#526c32",
    );
  for (let i = 0; i < 1400; i++) {
    const x = -185 + ((i * 73.17) % 370),
      y = -185 + ((i * 47.31) % 370);
    if (x < -168 || (x > 92 && y > 92)) continue;
    const [px, py] = p(x, y);
    ctx.strokeStyle = i % 3 ? "#a6c76b55" : "#244d2b66";
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + 2, py - (after ? 3 : Math.min(18, h * 0.45)));
    ctx.stroke();
  }
  tile(-205, -190, 36, 380, "#584435");
  for (let i = 0; i < 24; i++) {
    const [x, y] = p(-191, -190 + i * 16, after && on("hedge") ? 20 : 35);
    ctx.fillStyle = "#203d20";
    ctx.fillRect(x - 11 * s, y, 22 * s, (after && on("hedge") ? 20 : 35) * s);
    ctx.fillStyle = i % 2 ? "#315f32" : "#244d2a";
    ctx.beginPath();
    ctx.ellipse(
      x,
      y,
      15 * s,
      (after && on("hedge") ? 13 : 23) * s,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  if (!after || !on("weed"))
    for (let i = 0; i < 35; i++) {
      const u = i === 0 ? -70 : -160 + ((i * 71) % 330),
        v = i === 0 ? 35 : -170 + ((i * 53) % 340);
      if (u > 88 && v > 88) continue;
      const [x, y] = p(u, v);
      ctx.fillStyle = "#c2bf56";
      ctx.strokeStyle = "#b8ce70";
      ctx.lineWidth = Math.max(1, zoom);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 8 * zoom);
      ctx.stroke();
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = "#91a94c";
        ctx.beginPath();
        ctx.ellipse(
          x + Math.cos(k * 1.26) * 3 * zoom,
          y - 4 * zoom + Math.sin(k * 1.26) * 2 * zoom,
          3 * zoom,
          1.5 * zoom,
          k * 1.26,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  tile(95, 95, 95, 95, "#6e6354");
  for (let x = 95; x < 190; x += 24)
    for (let y = 95; y < 190; y += 24)
      tile(x, y, 22, 22, after && on("patio") ? "#e2d6bc" : "#9c947b");
  if (after && on("edge")) {
    ctx.strokeStyle = "#f0d8a0";
    ctx.lineWidth = 3;
    ctx.beginPath();
    [
      p(-169, -190),
      p(190, -190),
      p(190, 95),
      p(95, 95),
      p(95, 190),
      p(-169, 190),
      p(-169, -190),
    ].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  ctx.fillStyle = "#fff";
  ctx.font = "600 18px system-ui";
  ctx.fillText(
    (after ? "AFTER" : "BEFORE") + " / " + camera.toUpperCase(),
    24,
    35,
  );
}
