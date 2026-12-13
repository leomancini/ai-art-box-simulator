import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import woodUrl from "./assets/wood.webp";
import { litPath, gridPath, COLS, ROWS, PITCH_X, PITCH_Y } from "./lcdFont";

// Units are millimetres. Frame and case meshes are tessellated straight from
// the Onshape part studio (public/models/*.bin: xyz + normal per vertex), with
// x to the right, y up the front panel and z out of the panel toward the viewer.
// The wood plate in the part studio is a blank stand-in, so it is rebuilt here
// with the cutouts from the laser file.
const PLATE = { w: 196, h: 246, t: 5 };
const SCREEN = { x: 0, y: 57.57, w: 150, h: 84, r: 8 };
const LCD = { x: 0, y: -30, w: 76, h: 26 };
const KNOBS = [-56.54, 0, 56.54].map((x) => [x, -86.67]);
const SCREWS = [
  [-93.4, 118.4],
  [93.4, 118.4],
  [-93.4, -118.4],
  [93.4, -118.4]
];
const FRAME_FRONT_Z = 5;
// the top of the box down to just under the prompt display, for the close-up view
const BOTH_SCREENS = (() => {
  const top = 128; // top edge of the frame
  const bottom = LCD.y - LCD.h / 2 - 12;
  return { x: 0, y: (top + bottom) / 2, w: 206, h: top - bottom };
})();
// Case faces, measured from the mesh: outward normal and distance from origin
const BOTTOM = { normal: [0, -0.932, -0.362], d: 122.92 };
const BACK_NORMAL = new THREE.Vector3(0, 0.362, -0.932).normalize();
const BACK_UP = new THREE.Vector3(0, 0.932, 0.362).normalize();
const ROCKER_AT = new THREE.Vector3(0, 27.8, -142.6); // on the back face, upper middle
const TILT = Math.atan2(0.362, 0.932); // the panel leans back this far when the case sits flat

export const STEP_DEG = 30; // 1P6T rotary switch: 6 stops, 30 degrees apart
// Position 1 points straight up; each further position is one stop to the left
const angleFor = (position) => THREE.MathUtils.degToRad(-STEP_DEG * position);

async function loadMesh(url) {
  const data = new Float32Array(await (await fetch(url)).arrayBuffer());
  const buffer = new THREE.InterleavedBuffer(data, 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(buffer, 3, 0));
  geometry.setAttribute("normal", new THREE.InterleavedBufferAttribute(buffer, 3, 3));
  return geometry;
}

function roundedRect(path, cx, cy, w, h, r) {
  const x = cx - w / 2;
  const y = cy - h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  if (r) path.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x + w, y + h - r);
  if (r) path.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(x + r, y + h);
  if (r) path.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x, y + r);
  if (r) path.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

function buildWood(texture) {
  const shape = roundedRect(new THREE.Shape(), 0, 0, PLATE.w, PLATE.h, 0);
  shape.holes.push(roundedRect(new THREE.Path(), SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h, SCREEN.r));
  shape.holes.push(roundedRect(new THREE.Path(), LCD.x, LCD.y, LCD.w, LCD.h, 0));
  for (const [x, y] of KNOBS) shape.holes.push(new THREE.Path().absarc(x, y, 4.5, 0, Math.PI * 2, true));
  for (const [x, y] of SCREWS) shape.holes.push(new THREE.Path().absarc(x, y, 1.6, 0, Math.PI * 2, true));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: PLATE.t, bevelEnabled: false, curveSegments: 24 });
  geometry.translate(0, 0, -PLATE.t);
  // face UVs are in shape millimetres; stretch the grain across the plate
  texture.repeat.set(1 / PLATE.w, 1 / PLATE.h);
  texture.offset.set(0.5, 0.5);
  const face = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.72 });
  const edge = new THREE.MeshStandardMaterial({ color: 0x2b1408, roughness: 0.9 }); // laser-burnt edges
  const mesh = new THREE.Mesh(geometry, [face, edge]);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function buildKnob(plastic, metal) {
  const group = new THREE.Group();
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 2, 6), metal);
  nut.rotation.x = Math.PI / 2;
  nut.position.z = 1;
  group.add(nut);

  const body = new THREE.Group();
  const profile = [
    [0, 2],
    [11, 2],
    [11, 5.5],
    [10.4, 8.5],
    [8.4, 11.5],
    [5, 13.4],
    [0, 14]
  ].map(([r, z]) => new THREE.Vector2(r, z));
  const skirt = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), plastic);
  skirt.rotation.x = Math.PI / 2;
  body.add(skirt);

  const wing = new THREE.Shape();
  wing.moveTo(-5, -8.5);
  wing.quadraticCurveTo(-5, -12.5, 0, -12.5);
  wing.quadraticCurveTo(5, -12.5, 5, -8.5);
  // tapers to a sharp point
  wing.lineTo(0.35, 19.5);
  wing.lineTo(-0.35, 19.5);
  wing.closePath();
  const pointer = new THREE.Mesh(
    new THREE.ExtrudeGeometry(wing, {
      depth: 11,
      bevelEnabled: true,
      bevelThickness: 1.4,
      bevelSize: 0.9,
      bevelSegments: 4,
      curveSegments: 12
    }),
    plastic
  );
  pointer.position.z = 4.5;
  body.add(pointer);

  // white indicator line along the top of the pointer
  const mark = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 10, 0.3),
    new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 })
  );
  mark.position.set(0, 12.5, 16.95);
  body.add(mark);

  body.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  group.add(body);

  // generous invisible target the size of the switch's footprint
  const hit = new THREE.Mesh(
    new THREE.CylinderGeometry(21, 21, 18, 24),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hit.rotation.x = Math.PI / 2;
  hit.position.z = 9;
  group.add(hit);
  return { group, body, hit };
}

// Pan-head Phillips screw: a low dome with a tapered cross recess
function buildScrew() {
  const R = 3.5;
  const size = 256;
  const draw = (paint) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d");
    g.translate(size / 2, size / 2);
    g.scale(size / (2 * R), size / (2 * R)); // millimetres, origin at the centre
    paint(g);
    return new THREE.CanvasTexture(canvas);
  };
  // four arms, wide at the centre and narrowing to blunt tips
  const cross = (g, grow = 0) => {
    g.beginPath();
    for (let arm = 0; arm < 4; arm++) {
      g.save();
      g.rotate((arm * Math.PI) / 2);
      g.moveTo(-0.62 - grow, 0);
      g.lineTo(-0.28 - grow, 2.15 + grow);
      g.lineTo(0.28 + grow, 2.15 + grow);
      g.lineTo(0.62 + grow, 0);
      g.restore();
    }
    g.arc(0, 0, 0.75 + grow, 0, Math.PI * 2);
  };
  const color = draw((g) => {
    g.fillStyle = "#d9dbde";
    g.fillRect(-R, -R, 2 * R, 2 * R);
    g.fillStyle = "#8d9094";
    cross(g, 0.12); // worn edge of the recess
    g.fill();
    const depth = g.createRadialGradient(0, 0, 0, 0, 0, 2.2);
    depth.addColorStop(0, "#050506");
    depth.addColorStop(0.6, "#1d1e20");
    depth.addColorStop(1, "#3a3c3f");
    g.fillStyle = depth;
    cross(g);
    g.fill();
  });
  color.colorSpace = THREE.SRGBColorSpace;
  const bump = draw((g) => {
    g.fillStyle = "#fff";
    g.fillRect(-R, -R, 2 * R, 2 * R);
    g.filter = "blur(4px)";
    const depth = g.createRadialGradient(0, 0, 0, 0, 0, 2.3);
    depth.addColorStop(0, "#000");
    depth.addColorStop(1, "#777");
    g.fillStyle = depth;
    cross(g);
    g.fill();
  });
  const rough = draw((g) => {
    g.fillStyle = "#555"; // polished head
    g.fillRect(-R, -R, 2 * R, 2 * R);
    g.fillStyle = "#fff"; // dull recess
    cross(g);
    g.fill();
  });

  const profile = [
    [3.5, 0],
    [3.35, 0.5],
    [2.95, 1.0],
    [2.2, 1.45],
    [1.2, 1.7],
    [0, 1.75]
  ].map(([r, z]) => new THREE.Vector2(r, z));
  const geometry = new THREE.LatheGeometry(profile, 40);
  geometry.rotateX(Math.PI / 2);
  // project the textures straight down onto the dome
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / (2 * R) + 0.5, position.getY(i) / (2 * R) + 0.5);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      map: color,
      bumpMap: bump,
      bumpScale: 3,
      roughnessMap: rough,
      roughness: 0.6,
      metalness: 0.95,
      envMapIntensity: 2
    })
  );
  mesh.castShadow = true;
  return mesh;
}

// Round 3-position rocker (I / O / II), as fitted to the back of the case
function buildRocker(plastic) {
  const group = new THREE.Group();
  const ring = [
    [9.6, 0],
    [9.6, 2.4],
    [11.5, 2.4],
    [11.5, 0]
  ].map(([r, z]) => new THREE.Vector2(r, z));
  const bezel = new THREE.Mesh(new THREE.LatheGeometry(ring, 48), plastic);
  bezel.rotation.x = Math.PI / 2;
  group.add(bezel);
  const well = new THREE.Mesh(
    new THREE.CircleGeometry(9.6, 48),
    new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9 })
  );
  well.position.z = 0.2;
  group.add(well);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d");
  g.fillStyle = "#1a1a1b";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#f4f4f4";
  g.lineCap = "round";
  g.lineWidth = 11;
  const line = (x) => {
    g.beginPath();
    g.moveTo(x, 104);
    g.lineTo(x, 152);
    g.stroke();
  };
  line(52); // I
  g.beginPath();
  g.ellipse(128, 128, 15, 24, 0, 0, Math.PI * 2); // O
  g.stroke();
  line(192); // II
  line(214);
  const label = new THREE.CanvasTexture(canvas);
  label.colorSpace = THREE.SRGBColorSpace;
  label.anisotropy = 8;

  const cap = new THREE.Group();
  const side = new THREE.MeshStandardMaterial({ color: 0x1a1a1b, roughness: 0.35 });
  const top = new THREE.MeshStandardMaterial({ map: label, roughness: 0.35 });
  const capMesh = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 3.2, 48), [side, top, side]);
  capMesh.rotation.x = Math.PI / 2;
  capMesh.rotation.y = Math.PI / 2; // turn the top cap's UVs so the legend reads left to right
  capMesh.position.z = 1.6;
  cap.add(capMesh);
  cap.position.z = 1;
  group.add(cap);

  const hit = new THREE.Mesh(new THREE.CircleGeometry(13, 24), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.z = 5.5;
  group.add(hit);
  return { group, cap, hit };
}

function drawLcd(context, lines, paths) {
  const scale = context.canvas.width / LCD.w;
  context.setTransform(1, 0, 0, 1, 0, 0);
  // violet-blue backlight of the 2004 module, with each character cell a shade lighter
  context.fillStyle = "#2f2bd6";
  context.fillRect(0, 0, context.canvas.width, context.canvas.height);
  const textW = (COLS - 1) * PITCH_X + 2.92;
  const textH = (ROWS - 1) * PITCH_Y + 4.72;
  context.setTransform(scale, 0, 0, scale, ((LCD.w - textW) / 2) * scale, ((LCD.h - textH) / 2) * scale);
  context.fillStyle = "#4340f2";
  for (let row = 0; row < ROWS; row++)
    for (let col = 0; col < COLS; col++) context.fillRect(col * PITCH_X - 0.12, row * PITCH_Y - 0.12, 3.16, 4.96);
  context.fillStyle = "rgba(40, 36, 200, 0.35)";
  context.fill(paths.grid);
  context.shadowColor = "rgba(230, 240, 255, 0.9)";
  context.shadowBlur = 0.5 * scale;
  context.fillStyle = "#f2f6ff";
  context.fill(new Path2D(litPath(lines)));
  context.shadowBlur = 0;
}

function createSimulator(container, callbacks) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;

  const camera = new THREE.PerspectiveCamera(28, 1, 10, 5000);

  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(-40, 820, 160);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -320, right: 320, top: 320, bottom: -320, near: 50, far: 1500 });
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun);
  const back = new THREE.DirectionalLight(0xffffff, 1.3);
  back.position.set(200, 300, -420);
  scene.add(back);

  // The box, tilted so the case's base sits flat on the plinth
  const box = new THREE.Group();
  box.rotation.x = -TILT;
  scene.add(box);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({ opacity: 0.22 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -BOTTOM.d;
  ground.receiveShadow = true;
  scene.add(ground);

  const silver = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.36, metalness: 0.9, envMapIntensity: 2.2 });
  const black = new THREE.MeshStandardMaterial({ color: 0x29292c, roughness: 0.6 });
  const gloss = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.42 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb48a3a, roughness: 0.35, metalness: 0.95, envMapIntensity: 1.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.3, metalness: 0.9 });

  const loading = [];
  loading.push(loadMesh("/models/frame.bin").then((geometry) => {
    const mesh = new THREE.Mesh(geometry, silver);
    mesh.castShadow = mesh.receiveShadow = true;
    box.add(mesh);
  }));
  loading.push(loadMesh("/models/case.bin").then((geometry) => {
    const mesh = new THREE.Mesh(geometry, black);
    mesh.castShadow = mesh.receiveShadow = true;
    box.add(mesh);
  }));

  const loader = new THREE.TextureLoader();
  let woodReady;
  loading.push(new Promise((resolve) => (woodReady = resolve)));
  const woodTexture = loader.load(woodUrl, woodReady, undefined, woodReady);
  let firstImageReady;
  loading.push(new Promise((resolve) => (firstImageReady = resolve)));
  woodTexture.colorSpace = THREE.SRGBColorSpace;
  woodTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  box.add(buildWood(woodTexture));

  SCREWS.forEach(([x, y], index) => {
    const screw = buildScrew();
    screw.position.set(x, y, FRAME_FRONT_Z);
    screw.rotation.z = [0.4, 1.9, 1.1, 2.7][index]; // each driven to a different stop
    box.add(screw);
  });

  // 7 inch display, sitting just behind the wood
  const behind = -PLATE.t - 0.4;
  const backing = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN.w + 14, SCREEN.h + 14),
    new THREE.MeshBasicMaterial({ color: 0x050505 })
  );
  backing.position.set(SCREEN.x, SCREEN.y, behind - 0.2);
  box.add(backing);
  const screenMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, (SCREEN.w * 600) / 1024), screenMaterial);
  screen.position.set(SCREEN.x, SCREEN.y, behind);
  box.add(screen);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN.w + 10, SCREEN.h + 10),
    new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.08, transparent: true, opacity: 0.12 })
  );
  glass.position.set(SCREEN.x, SCREEN.y, behind + 0.2);
  box.add(glass);

  // 20x4 character LCD
  const lcdCanvas = document.createElement("canvas");
  lcdCanvas.width = 1216;
  lcdCanvas.height = 416;
  const lcdContext = lcdCanvas.getContext("2d");
  const lcdPaths = { grid: new Path2D(gridPath()) };
  const lcdTexture = new THREE.CanvasTexture(lcdCanvas);
  lcdTexture.colorSpace = THREE.SRGBColorSpace;
  lcdTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const lcd = new THREE.Mesh(
    new THREE.PlaneGeometry(LCD.w, LCD.h),
    new THREE.MeshBasicMaterial({ map: lcdTexture, toneMapped: false })
  );
  lcd.position.set(LCD.x, LCD.y, behind);
  box.add(lcd);
  const lcdBezel = new THREE.Mesh(
    new THREE.PlaneGeometry(LCD.w + 12, LCD.h + 12),
    new THREE.MeshBasicMaterial({ color: 0x08080a })
  );
  lcdBezel.position.set(LCD.x, LCD.y, behind - 0.2);
  box.add(lcdBezel);

  const knobs = KNOBS.map(([x, y], index) => {
    const knob = buildKnob(gloss, brass);
    knob.group.position.set(x, y, 0);
    knob.target = knob.body.rotation.z = -angleFor(0);
    knob.group.userData = { type: "knob", index };
    box.add(knob.group);
    return knob;
  });

  const rocker = buildRocker(gloss);
  rocker.group.position.copy(ROCKER_AT);
  rocker.group.setRotationFromMatrix(
    new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(BACK_UP, BACK_NORMAL), BACK_UP, BACK_NORMAL)
  );
  rocker.target = 0;
  rocker.group.userData = { type: "rocker" };
  box.add(rocker.group);

  // Camera: orbit freely, with eased moves to the front and back views
  const target = new THREE.Vector3(0, -4, -52);
  const RADIUS = 192; // sphere that holds the whole box, so no view crops it
  const fit = () => {
    const half = THREE.MathUtils.degToRad(camera.fov / 2);
    return RADIUS / Math.sin(Math.min(half, Math.atan(Math.tan(half) * camera.aspect)));
  };
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI / 2 + 0.05;
  const VIEWS = {
    isometric: { azimuth: -0.62, polar: Math.PI / 2 - 0.36 }, // three-quarter view from the left, slightly above
    front: { azimuth: 0, polar: Math.PI / 2 - TILT }, // square on to the panel
    back: { azimuth: Math.PI, polar: Math.PI / 2 - 0.36 },
    // close-up, square on: the picture and the prompt display under it, the knobs out of frame
    screen: { azimuth: 0, polar: Math.PI / 2 - TILT, around: BOTH_SCREENS, top: 22, bar: 104 }
  };
  let distance = 900;
  let move = null;
  const place = (azimuth, polar) => {
    camera.position.setFromSphericalCoords(distance, polar, azimuth).add(target);
    camera.lookAt(target);
  };
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const previous = distance;
    distance = fit();
    controls.minDistance = fit() * 0.5;
    controls.maxDistance = fit() * 1.6;
    camera.position.sub(target).multiplyScalar(distance / previous).add(target);
  };
  place(VIEWS.isometric.azimuth, VIEWS.isometric.polar);
  resize();
  place(VIEWS.isometric.azimuth, VIEWS.isometric.polar);
  const observer = new ResizeObserver(() => {
    resize();
    fitWindow();
    // resizing clears the canvas, so draw again before the browser paints or it flickers
    renderer.render(scene, camera);
  });

  // Pointer: knobs and the rocker take the gesture, everything else orbits
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pick = (event) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    // the case, frame and wood block anything behind them
    // the nearest thing under the pointer wins, so the case hides what is behind it
    const first = raycaster.intersectObjects(box.children, true)[0];
    if (!first) return null;
    for (let o = first.object; o && o !== box; o = o.parent) {
      if (o.userData.type) return { control: o.userData, point: first.point };
    }
    return null;
  };
  const panel = new THREE.Plane();
  const knobPosition = (index) => {
    // where the pointer's ray meets the front panel, as an angle around the knob
    box.updateMatrixWorld();
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(box.matrixWorld);
    const centre = knobs[index].group.getWorldPosition(new THREE.Vector3());
    panel.setFromNormalAndCoplanarPoint(normal, centre);
    const point = raycaster.ray.intersectPlane(panel, new THREE.Vector3());
    if (!point) return null;
    const local = box.worldToLocal(point);
    const degrees = THREE.MathUtils.radToDeg(Math.atan2(local.x - KNOBS[index][0], local.y - KNOBS[index][1]));
    if (degrees > 40 || degrees < -175) return null; // past the end stops
    return THREE.MathUtils.clamp(Math.round(-degrees / STEP_DEG), 0, 5);
  };

  let gesture = null;
  const element = renderer.domElement;
  const onDown = (event) => {
    move = null;
    const hit = pick(event);
    if (!hit) return;
    controls.enabled = false;
    element.setPointerCapture(event.pointerId);
    gesture = { ...hit.control, x: event.clientX, y: event.clientY, moved: false, point: hit.point };
  };
  const onMove = (event) => {
    if (!gesture) {
      if (event.pointerType === "mouse" && !event.buttons) {
        const hit = pick(event);
        element.style.cursor = hit ? (hit.control.type === "knob" ? "grab" : "pointer") : "";
      }
      return;
    }
    if (!gesture.moved && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 6) return;
    gesture.moved = true;
    if (gesture.type !== "knob") return;
    pick(event); // refresh the ray
    const position = knobPosition(gesture.index);
    if (position !== null) callbacks.current.onDial(gesture.index, position);
  };
  const onUp = () => {
    if (!gesture) return;
    const done = gesture;
    gesture = null;
    controls.enabled = true;
    if (done.type === "knob" && !done.moved) callbacks.current.onDialClick(done.index);
    if (done.type === "rocker" && !done.moved) callbacks.current.onMode(); // any press steps to the next model
  };
  element.addEventListener("pointerdown", onDown, true);
  element.addEventListener("pointermove", onMove);
  element.addEventListener("pointerup", onUp);
  element.addEventListener("pointercancel", onUp);
  controls.addEventListener("start", () => {
    move = null;
    callbacks.current.onOrbit();
  });

  // Size and centre the box for the window: measured once on the starting view
  // whenever the window changes, so orbiting never rescales it.
  const OUTLINE = [
    [128, 5],
    [-128, 5],
    [-58, -175],
    [64.4, -128.4],
    [83.3, -111.5],
    [123.9, -33.8]
  ].flatMap(([y, z]) => [new THREE.Vector3(-103, y, z), new THREE.Vector3(103, y, z)]);
  let introScale = 0.94; // the box starts a little small and eases up to size once everything has loaded
  const TOP = 30; // clear space kept above the box
  const BAR = 64; // strip at the bottom of the window kept clear for the view buttons
  const FILL = 0.95; // share of the space above that strip the box takes up
  // zoom and vertical shift that make the box fill and sit centred in the space above the buttons, for one preset view
  const measure = (name) => {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return { zoom: 1, offset: 0 };
    box.updateMatrixWorld();
    const probe = camera.clone();
    probe.clearViewOffset();
    probe.zoom = 1;
    probe.position.setFromSphericalCoords(fit(), VIEWS[name].polar, VIEWS[name].azimuth).add(target);
    probe.lookAt(target);
    probe.updateMatrixWorld();
    const corner = new THREE.Vector3();
    // a close-up is framed around its cutout in the panel rather than the whole box
    const { around, margin = 0 } = VIEWS[name];
    const outline = around
      ? [-1, 1].flatMap((sx) =>
          [-1, 1].map((sy) => new THREE.Vector3(around.x + sx * (around.w / 2 + margin), around.y + sy * (around.h / 2 + margin), FRAME_FRONT_Z))
        )
      : OUTLINE;
    const extent = () => {
      probe.updateProjectionMatrix();
      const e = { low: Infinity, high: -Infinity, left: Infinity, right: -Infinity };
      for (const point of outline) {
        corner.copy(point).applyMatrix4(box.matrixWorld).project(probe);
        e.low = Math.min(e.low, corner.y);
        e.high = Math.max(e.high, corner.y);
        e.left = Math.min(e.left, corner.x);
        e.right = Math.max(e.right, corner.x);
      }
      return e;
    };
    const loose = extent();
    const top = h < 480 ? 12 : VIEWS[name].top ?? TOP; // a close-up keeps more clear space under the top of the window
    // more under a close-up, where the panel blurs away; and on a phone, the home indicator's strip
    const inset = parseFloat(getComputedStyle(container.parentElement).paddingBottom) || 0;
    const compact = h < 480; // a phone on its side: the buttons sit lower, so the box can use more height
    const bar = (VIEWS[name].bar ?? BAR) - (compact ? 18 : 0) + inset;
    const room = Math.max(h - bar - top, h * 0.5) / h;
    probe.zoom = Math.min((2 * FILL * room) / (loose.high - loose.low), (2 * 0.94) / (loose.right - loose.left));
    const sized = extent();
    return { zoom: probe.zoom, offset: -((sized.low + sized.high) / 2) * (h / 2) + (bar - top) / 2 };
  };
  let fitName = "isometric"; // the preset the window is currently sized for
  let current = { zoom: 1, offset: 0 };
  const applyFit = () => {
    const { clientWidth: w, clientHeight: h } = container;
    if (!w || !h) return;
    camera.zoom = current.zoom * introScale;
    camera.setViewOffset(w, h, 0, current.offset, w, h);
  };
  const fitWindow = () => {
    current = measure(fitName);
    applyFit();
  };
  fitWindow();
  observer.observe(container);

  // Hold everything back until the meshes, wood and first picture are in, then fade and zoom in
  let intro = null;
  element.style.opacity = "0";
  Promise.race([Promise.allSettled(loading), new Promise((resolve) => setTimeout(resolve, 8000))]).then(() => {
    element.style.transition = "opacity 1.6s ease";
    element.style.opacity = "1";
    intro = { t: 0 };
  });

  let wasBehind = false;
  let frame;
  let last = performance.now();
  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const ease = 1 - Math.exp(-dt * 28);
    for (const knob of knobs) knob.body.rotation.z += (knob.target - knob.body.rotation.z) * ease;
    rocker.cap.rotation.y += (rocker.target - rocker.cap.rotation.y) * ease;
    if (move) {
      move.t = Math.min(1, move.t + dt / 0.5);
      const k = move.t < 0.5 ? 4 * move.t ** 3 : 1 - (-2 * move.t + 2) ** 3 / 2;
      distance = move.fromDistance + (move.toDistance - move.fromDistance) * k;
      place(move.fromAzimuth + (move.toAzimuth - move.fromAzimuth) * k, move.fromPolar + (move.toPolar - move.fromPolar) * k);
      current = {
        zoom: move.fromFit.zoom + (move.toFit.zoom - move.fromFit.zoom) * k,
        offset: move.fromFit.offset + (move.toFit.offset - move.fromFit.offset) * k
      };
      applyFit();
      if (move.t === 1) move = null;
    } else {
      controls.update();
    }
    if (intro) {
      intro.t = Math.min(1, intro.t + dt / 1.8);
      introScale = 0.94 + 0.06 * (1 - (1 - intro.t) ** 3);
      applyFit();
      if (intro.t === 1) intro = null;
    }
    // tell the page when the back of the case swings into view, or out of it
    const behind = Math.abs(Math.atan2(camera.position.x - target.x, camera.position.z - target.z)) > 2.1;
    if (behind !== wasBehind) {
      wasBehind = behind;
      callbacks.current.onFacing(behind);
    }
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(tick);

  let shownUrl = null;
  return {
    setPositions(positions) {
      positions.forEach((position, index) => (knobs[index].target = -angleFor(position)));
    },
    setMode(mode) {
      rocker.target = (mode - 1) * 0.2;
    },
    setLcd(lines) {
      drawLcd(lcdContext, lines, lcdPaths);
      lcdTexture.needsUpdate = true;
    },
    setImage(url) {
      shownUrl = url;
      if (!url) {
        screenMaterial.map = null;
        screenMaterial.color.set(0x000000);
        screenMaterial.needsUpdate = true;
        return;
      }
      loader.load(url, (texture) => {
        firstImageReady();
        if (shownUrl !== url) return texture.dispose();
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
        screenMaterial.map?.dispose();
        screenMaterial.map = texture;
        screenMaterial.color.set(0xffffff);
        screenMaterial.needsUpdate = true;
      }, undefined, firstImageReady);
    },
    view(name) {
      const spherical = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
      const to = VIEWS[name];
      fitName = name;
      // take the short way round
      let toAzimuth = to.azimuth;
      while (toAzimuth - spherical.theta > Math.PI) toAzimuth -= Math.PI * 2;
      while (toAzimuth - spherical.theta < -Math.PI) toAzimuth += Math.PI * 2;
      move = {
        t: 0,
        fromAzimuth: spherical.theta,
        toAzimuth,
        fromPolar: spherical.phi,
        toPolar: to.polar,
        fromDistance: spherical.radius,
        toDistance: fit(),
        fromFit: { ...current },
        toFit: measure(name)
      };
    },
    // true when the camera is looking at the back half of the box
    facingBack() {
      return camera.position.z < target.z;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      pmrem.dispose();
      renderer.dispose();
      element.remove();
    }
  };
}

export default function Scene({ image, lcdLines, positions, mode, view, onDial, onDialClick, onMode, onOrbit, onFacing }) {
  const container = useRef(null);
  const simulator = useRef(null);
  const callbacks = useRef({});
  callbacks.current = { onDial, onDialClick, onMode, onOrbit, onFacing };

  useEffect(() => {
    simulator.current = createSimulator(container.current, callbacks);
    return () => simulator.current.dispose();
  }, []);

  useEffect(() => simulator.current.setPositions(positions), [positions]);
  useEffect(() => simulator.current.setMode(mode), [mode]);
  useEffect(() => simulator.current.setImage(image), [image]);
  useEffect(() => simulator.current.setLcd(lcdLines), [lcdLines.join("\n")]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else simulator.current.view(view.name);
  }, [view]);

  return <div className="stage" ref={container} />;
}
