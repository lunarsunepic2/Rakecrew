import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

export function createScene(canvas, fallback) {
  const mobile = matchMedia("(pointer:coarse), (max-width:760px)").matches;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcddccc);
  const camera = new THREE.PerspectiveCamera(48, 4 / 3, 0.016, 120);
  scene.add(new THREE.HemisphereLight(0xf2f8ff, 0x958166, 1.65));
  const sun = new THREE.DirectionalLight(0xffefd5, 2.1);
  sun.position.set(5, 10, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(mobile ? 512 : 1536);
  Object.assign(sun.shadow.camera, {
    left: -10,
    right: 10,
    top: 10,
    bottom: -10,
    near: 0.1,
    far: 60,
  });
  sun.shadow.normalBias = 0.018;
  scene.add(sun);

  const garden = new THREE.Group();
  scene.add(garden);
  const dummy = new THREE.Object3D(),
    color = new THREE.Color();
  let seed = 19;
  function rnd() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const material = (color, map = null) =>
    new THREE.MeshLambertMaterial({ color, map });
  function batch(geo, mat, count, place, shadows = true) {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.receiveShadow = true;
    mesh.castShadow = shadows;
    for (let i = 0; i < count; i++) {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      const tint = place(i);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (tint !== undefined) mesh.setColorAt(i, tint);
    }
    garden.add(mesh);
    return mesh;
  }
  function blocks(w, h, d, mat, points) {
    return batch(new THREE.BoxGeometry(w, h, d), mat, points.length, (i) => {
      dummy.position.set(...points[i]);
    });
  }
  function texture(base, kind) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 16000; i++) {
      ctx.fillStyle = rnd() > 0.5 ? "#fff2" : "#23160518";
      ctx.fillRect(
        rnd() * 512,
        rnd() * 512,
        kind === "wood" ? 1 : 2,
        kind === "wood" ? 10 + rnd() * 90 : 2 + rnd() * 4,
      );
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(
      mobile ? 2 : 4,
      renderer.capabilities.getMaxAnisotropy(),
    );
    return map;
  }
  const wood = material(0xffffff, texture("#a88b6a", "wood"));
  const stone = texture("#c4bbaa");
  const soil = material(0xffffff, texture("#584131"));
  soil.map.wrapS = soil.map.wrapT = THREE.RepeatWrapping;
  soil.map.repeat.set(5, 5);
  blocks(12, 0.31, 12, soil, [[0, -0.17, 0]]);
  const boards = Array.from({ length: 38 }, (_, i) => -5.55 + i * 0.3);
  blocks(
    0.285,
    1.8,
    0.12,
    wood,
    boards.map((x) => [x, 0.9, -5.65]),
  );
  blocks(
    0.12,
    1.8,
    0.285,
    wood,
    boards.map((z) => [-5.65, 0.9, z]),
  );
  blocks(
    11.2,
    0.12,
    0.13,
    wood,
    [0.45, 1.35].map((y) => [0, y, -5.53]),
  );
  blocks(
    0.13,
    0.12,
    11.2,
    wood,
    [0.45, 1.35].map((y) => [-5.53, y, 0]),
  );
  const patio = blocks(
    0.534,
    0.08,
    0.534,
    material(0xffffff, stone),
    Array.from({ length: 25 }, (_, i) => [
      2.525 + (i % 5) * 0.55,
      0.065,
      2.525 + Math.floor(i / 5) * 0.55,
    ]),
  );
  // Cut the lawn around the patio and hedge bed. Share these limits with blade and weed placement.
  const left = -4.18,
    patioStart = 2.25;
  const turf = material(0xffffff, texture("#59843a"));
  blocks(5 - left, 0.06, patioStart + 5, turf, [
    [(left + 5) / 2, 0.01, (patioStart - 5) / 2],
  ]);
  blocks(patioStart - left, 0.06, 5 - patioStart, turf, [
    [(left + patioStart) / 2, 0.01, (patioStart + 5) / 2],
  ]);
  const edge = material(0xbdb299, stone);
  const borders = [
    blocks(0.14, 0.11, 10, edge, [
      [left - 0.07, 0.04, 0],
      [5.07, 0.04, 0],
    ]),
    blocks(9.46, 0.11, 0.14, edge, [
      [0.41, 0.04, -5.07],
      [0.41, 0.04, 5.07],
    ]),
  ];
  function lawnPoint(pad) {
    let x, z;
    do {
      x = left + pad + rnd() * (5 - left - 2 * pad);
      z = -5 + pad + rnd() * (10 - 2 * pad);
    } while (x > patioStart - pad && z > patioStart - pad);
    return [x, z];
  }

  // Stable low-frequency colour patches under fine, tapered blades.
  // Height, cut stripes and breeze vary in the vertex shader, never rebuild instance buffers.
  const blade = new THREE.BufferGeometry();
  // Three blades in a tuft share one transform and three triangles.
  blade.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        -0.015, 0, 0, 0, 0, 0, -0.028, 0.82, 0.012, -0.006, 0, 0.006, 0.006, 0,
        -0.006, 0.008, 1, 0.022, 0.004, 0, -0.004, 0.017, 0, -0.004, 0.03, 0.69,
        -0.012,
      ],
      3,
    ),
  );
  const height = { value: 0.05 },
    stripes = { value: 1 },
    time = { value: 0 };
  const grassMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  grassMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      cutHeight: height,
      striped: stripes,
      breeze: time,
    });
    shader.vertexShader =
      "uniform float cutHeight, striped, breeze;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
 #include <begin_vertex>
 vec2 root=instanceMatrix[3].xz;
 float stripe=mod(floor((root.x+4.18)*1.525),2.);
 vColor *= mix(vec3(.46,.54,.40),vec3(1.39,1.38,1.05),position.y);
 vColor *= 1.+striped*(stripe-.5)*.48;
 transformed.y*=cutHeight;
 transformed.x+=sin(breeze+root.x*1.7+root.y)*position.y*.005;
 `,
      );
  };
  batch(
    blade,
    grassMaterial,
    mobile ? 24000 : 78000,
    () => {
      const [x, z] = lawnPoint(0.065);
      dummy.position.set(x, 0.04, z);
      dummy.rotation.y = rnd() * Math.PI * 2;
      dummy.scale.set(
        (mobile ? 1.36 : 1) * (0.75 + rnd() * 0.6),
        0.66 + rnd() * 0.65,
        1,
      );
      const patch = Math.sin(2 * x + Math.sin(3 * z)) * Math.cos(2.6 * z);
      return color.setHSL(
        0.24 + rnd() * 0.032,
        0.49,
        0.145 + 0.058 * rnd() + 0.025 * patch,
      );
    },
    false,
  );

  const plants = Array.from({ length: 35 }, (_, i) => [
    ...(i ? lawnPoint(0.24) : [-1.5, 1]),
    i ? 0.54 + rnd() * 0.5 : 1,
  ]);
  const weeds = [
    batch(
      new THREE.SphereGeometry(1, 8, 5),
      material(0x58852b),
      plants.length * 7,
      (i) => {
        const [x, z, size] = plants[Math.floor(i / 7)],
          a = (i * Math.PI * 2) / 7;
        dummy.scale.set(0.105 * size, 0.012, 0.032 * size);
        dummy.position.set(
          x + Math.cos(a) * 0.094 * size,
          0.09,
          z + Math.sin(a) * 0.094 * size,
        );
        dummy.rotation.y = -a;
        dummy.rotation.z = 0.12 + rnd() * 0.3;
      },
    ),
    batch(
      new THREE.CylinderGeometry(0.008, 0.012, 0.22, 6),
      material(0x598334),
      plants.length,
      (i) => {
        const [x, z, size] = plants[i];
        dummy.position.set(x, 0.04 + 0.11 * size, z);
        dummy.scale.y = size;
      },
    ),
    batch(
      new THREE.SphereGeometry(0.045, 10, 6),
      material(0xffc443),
      plants.length,
      (i) => {
        const [x, z, size] = plants[i];
        dummy.position.set(x, 0.04 + 0.22 * size, z);
        dummy.scale.set(size, 0.58 * size, size);
      },
    ),
  ];
  const hedge = batch(
    new THREE.IcosahedronGeometry(0.21, mobile ? 0 : 1),
    material(0xffffff),
    mobile ? 900 : 1600,
    () => {
      dummy.position.set(
        -4.98 + (rnd() - 0.5) * 0.55,
        0.18 + rnd() * 1.28,
        -4.9 + rnd() * 9.8,
      );
      dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
      dummy.scale.setScalar(0.7 + rnd() * 0.65);
      return color.setHSL(
        0.27 + rnd() * 0.04,
        0.39,
        0.056 + 0.075 * rnd() + dummy.position.y * 0.025,
      );
    },
  );
  const blossoms = [0xe8c9eb, 0xa68ad5, 0xffecd8];
  batch(new THREE.SphereGeometry(0.055, 6, 5), material(0xffffff), 135, (i) => {
    dummy.position.set(
      -4.47 + rnd() * 0.1,
      0.14 + rnd() * 0.15,
      -4.9 + rnd() * 9.8,
    );
    return color.setHex(blossoms[i % 3]);
  });
  batch(new THREE.IcosahedronGeometry(0.11), material(0x567537), 200, () => {
    dummy.position.set(
      -4.51 + rnd() * 0.12,
      0.082 + rnd() * 0.09,
      -4.9 + rnd() * 9.8,
    );
    dummy.scale.set(0.85, 1, 1.5);
  });

  // Render on demand on phones. Pause even the desktop breeze off screen.
  const surface = renderer.domElement;
  const $ = (id) => document.getElementById(id);
  const target = new THREE.Vector3(),
    desired = new THREE.Vector3(),
    look = new THREE.Vector3();
  let visible = false,
    frame = 0,
    last = 0,
    ready = false,
    dirty = true,
    lost = false,
    previous;
  function request() {
    if (visible && !document.hidden && !frame && !lost)
      frame = requestAnimationFrame(paint);
  }
  function paint(now) {
    frame = 0;
    if (!visible || document.hidden || lost || !ready) return;
    const k = motion.matches ? 1 : 1 - Math.exp(-Math.max(1, now - last) / 85);
    camera.position.lerp(desired, k);
    look.lerp(target, k);
    const moving =
      camera.position.distanceToSquared(desired) +
        look.distanceToSquared(target) >
      0.000001;
    if (!moving) {
      camera.position.copy(desired);
      look.copy(target);
    }
    const breeze = !motion.matches && !mobile;
    if (dirty || moving || now - last >= 40) {
      camera.lookAt(look);
      time.value = breeze ? now * 0.0014 : 0;
      renderer.render(scene, camera);
      dirty = false;
      last = now;
    }
    if (moving || breeze) request();
  }
  function invalidate() {
    dirty = true;
    request();
  }
  function update({ angle, view, after, zoom }) {
    if (lost) return;
    const s = Math.sqrt(+$("area").value / 95);
    const config = [
      s,
      after,
      $("height").value,
      $("finish").value,
      $("weed").checked,
      $("hedge").checked,
      $("edge").checked,
      $("patio").checked,
    ].join();
    if (config !== previous) {
      previous = config;
      garden.scale.set(s, 1, s);
      height.value = after ? 0.058 : +$("height").value / 100;
      stripes.value = after && $("finish").value === "Striped" ? 1 : 0;
      weeds.forEach((m) => (m.visible = !after || !$("weed").checked));
      hedge.scale.y = after && $("hedge").checked ? 0.7 : 1;
      borders.forEach((m) => (m.visible = after && $("edge").checked));
      patio.material.color.set(
        after && $("patio").checked ? 0xffffff : 0x99917c,
      );
      sun.position.set(5, 10, 7).multiplyScalar(s);
      Object.assign(sun.shadow.camera, {
        left: -9 * s,
        right: 9 * s,
        top: 9 * s,
        bottom: -9 * s,
      });
      sun.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
    }
    // Fence height stays fixed as the footprint shrinks.
    const framing = s + Math.max(0, 0.65 - s) * 0.2;
    const views = {
      overview: [0, (-1.26 * s) / zoom, 0, 14.6 * framing, 11.5 * framing],
      weeds: [-1.5 * s, 0.2, s, 1, 0.58],
      lawn: [0, 0.055, 0, 2, 0.65],
      hedge: [-4.8 * s, 0.7, 0, 2.8, 1.2],
    };
    const [x, y, z, r, e] = views[view];
    const a = angle + (view === "hedge" ? 1.38 : 0.65);
    target.set(x, y, z);
    desired.set(
      x + (Math.sin(a) * r) / zoom,
      y + e / zoom,
      z + (Math.cos(a) * r) / zoom,
    );
    if (!ready) {
      camera.position.copy(desired);
      look.copy(target);
      ready = true;
    }
    invalidate();
  }
  function resize() {
    const width = surface.clientWidth;
    if (width) renderer.setSize(width, width * 0.75, false);
    invalidate();
  }
  const size = new ResizeObserver(resize);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    invalidate();
  });
  surface.setAttribute(
    "aria-label",
    "Interactive three-dimensional illustrative garden",
  );
  surface.addEventListener(
    "webglcontextlost",
    (e) => {
      e.preventDefault();
      lost = true;
      cancelAnimationFrame(frame);
      visibility.disconnect();
      size.disconnect();
      document.removeEventListener("visibilitychange", invalidate);
      motion.removeEventListener("change", invalidate);
      surface.remove();
      canvas.hidden = false;
      fallback();
    },
    { once: true },
  );
  canvas.after(surface);
  canvas.hidden = true;
  size.observe(surface);
  visibility.observe(surface);
  document.addEventListener("visibilitychange", invalidate);
  motion.addEventListener("change", invalidate);
  resize();
  return update;
}
