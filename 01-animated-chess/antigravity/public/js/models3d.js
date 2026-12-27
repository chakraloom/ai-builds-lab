// Sculpted Volumetric 3D Chess Pieces & Articulated 3D Weapon Rigs (Three.js)
// Uses LatheGeometry profiles, extruded 3D warhorse head/mane, beveled crenellations,
// imperial crowns, faceted gems, and PBR physical materials (Gilded Ivory vs Royal Obsidian).

import * as THREE from 'three';

function lathe(points, segments = 32) {
  const pts = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geom = new THREE.LatheGeometry(pts, segments);
  geom.computeVertexNormals();
  return geom;
}

export function createPieceMaterials() {
  const whiteBody = new THREE.MeshPhysicalMaterial({
    color: 0xf4ead4,
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
  });

  const whiteTrim = new THREE.MeshStandardMaterial({
    color: 0xe6b843,
    roughness: 0.26,
    metalness: 0.88,
  });

  const whiteGem = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.75,
    roughness: 0.15,
    metalness: 0.2,
  });

  const blackBody = new THREE.MeshPhysicalMaterial({
    color: 0x1b202d,
    roughness: 0.22,
    metalness: 0.28,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });

  const blackTrim = new THREE.MeshStandardMaterial({
    color: 0xd9a433,
    roughness: 0.28,
    metalness: 0.9,
  });

  const blackGem = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.2,
  });

  const steel = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.95,
  });

  const darkIron = new THREE.MeshStandardMaterial({
    color: 0x2a2f3a,
    roughness: 0.42,
    metalness: 0.85,
  });

  const glowingGold = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.7,
  });

  const glowingCrimson = new THREE.MeshStandardMaterial({
    color: 0xfda4af,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.3,
  });

  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.55,
    roughness: 0.08,
    metalness: 0.1,
    transmission: 0.55,
    transparent: true,
    opacity: 0.84,
  });

  const woodShaft = new THREE.MeshStandardMaterial({
    color: 0x5c3317,
    roughness: 0.65,
    metalness: 0.12,
  });

  return {
    w: { body: whiteBody, trim: whiteTrim, gem: whiteGem },
    b: { body: blackBody, trim: blackTrim, gem: blackGem },
    shared: { steel, darkIron, glowingGold, glowingCrimson, crystalMat, woodShaft },
  };
}

function addShadows(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return obj;
}

// ---------------------------------------------------------------------------
// 1. PAWN — Fluted Staunton Silhouette with Gilded Collar & Armored Helm
// ---------------------------------------------------------------------------
function buildPawn(pal) {
  const root = new THREE.Group();
  const bodyGeom = lathe([
    [0.0, 0.0],
    [0.34, 0.0],
    [0.35, 0.06],
    [0.31, 0.12],
    [0.26, 0.18],
    [0.20, 0.26],
    [0.15, 0.44],
    [0.12, 0.56],
    [0.17, 0.61],
    [0.11, 0.66],
    [0.0, 0.66],
  ]);
  root.add(new THREE.Mesh(bodyGeom, pal.body));

  // Brass base ring & collar ring
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.025, 12, 28), pal.trim);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.065;
  root.add(baseRing);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.024, 12, 24), pal.trim);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.61;
  root.add(collar);

  // Sculpted spherical helm + top crest fin
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 24, 18), pal.body);
  head.position.y = 0.79;
  root.add(head);

  const crest = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 16, Math.PI * 0.72), pal.trim);
  crest.position.set(0, 0.8, 0);
  crest.rotation.y = Math.PI / 2;
  crest.rotation.z = 0.45;
  root.add(crest);

  return addShadows(root);
}

// ---------------------------------------------------------------------------
// 2. ROOK — Fortified Castle Tower with 6 Beveled Battlements & Brazier
// ---------------------------------------------------------------------------
function buildRook(pal) {
  const root = new THREE.Group();
  const towerGeom = lathe([
    [0.0, 0.0],
    [0.38, 0.0],
    [0.39, 0.08],
    [0.34, 0.16],
    [0.27, 0.25],
    [0.24, 0.56],
    [0.22, 0.78],
    [0.29, 0.87],
    [0.30, 0.94],
    [0.21, 0.94],
    [0.21, 0.88],
    [0.0, 0.88],
  ]);
  root.add(new THREE.Mesh(towerGeom, pal.body));

  // Decorative armor bands
  for (const y of [0.08, 0.44, 0.86]) {
    const r = y < 0.2 ? 0.365 : y < 0.6 ? 0.252 : 0.295;
    const band = new THREE.Mesh(new THREE.TorusGeometry(r, 0.024, 12, 32), pal.trim);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    root.add(band);
  }

  // Crown group (can lift/spin during Rook's Siege Turret transformation!)
  const crown = new THREE.Group();
  crown.name = 'rookCrown';
  crown.position.y = 0.94;
  const merlons = 6;
  for (let i = 0; i < merlons; i++) {
    const a = (i / merlons) * Math.PI * 2;
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.16, 0.095), pal.body);
    merlon.position.set(Math.cos(a) * 0.245, 0.08, Math.sin(a) * 0.245);
    merlon.rotation.y = -a + Math.PI / 2;
    crown.add(merlon);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.03, 0.105), pal.trim);
    cap.position.set(Math.cos(a) * 0.245, 0.165, Math.sin(a) * 0.245);
    cap.rotation.y = -a + Math.PI / 2;
    crown.add(cap);
  }
  // Glowing inner core crystal
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), pal.gem);
  core.position.y = 0.02;
  crown.add(core);
  root.add(crown);

  return addShadows(root);
}

// ---------------------------------------------------------------------------
// 3. KNIGHT — Articulated Sculpted 3D Warhorse Head, Layered Gold Mane & Armor
// ---------------------------------------------------------------------------
function buildKnight(pal) {
  const root = new THREE.Group();

  // Solid pedestal base
  const baseGeom = lathe([
    [0.0, 0.0],
    [0.38, 0.0],
    [0.39, 0.08],
    [0.34, 0.16],
    [0.27, 0.25],
    [0.24, 0.32],
    [0.0, 0.32],
  ]);
  root.add(new THREE.Mesh(baseGeom, pal.body));

  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.026, 12, 32), pal.trim);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.085;
  root.add(baseRing);

  // Upper warhorse bust (grouped for expressive rearing/nodding!)
  const bust = new THREE.Group();
  bust.name = 'knightBust';
  bust.position.y = 0.28;

  // Extruded sculpted horse profile facing +Z (we rotate pieces by color later)
  const shape = new THREE.Shape();
  shape.moveTo(-0.20, 0.0);
  shape.quadraticCurveTo(-0.26, 0.28, -0.18, 0.56);
  shape.quadraticCurveTo(-0.12, 0.78, -0.02, 0.88); // back of head
  shape.lineTo(0.05, 0.99); // swept ear tip
  shape.lineTo(0.11, 0.86); // forehead
  shape.quadraticCurveTo(0.24, 0.80, 0.34, 0.63); // brow -> snout bridge
  shape.quadraticCurveTo(0.38, 0.56, 0.31, 0.51); // muzzle tip
  shape.lineTo(0.20, 0.52); // lower jaw
  shape.quadraticCurveTo(0.11, 0.56, 0.13, 0.44); // throat latch
  shape.quadraticCurveTo(0.23, 0.26, 0.21, 0.0); // proud chest
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.20,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.055,
    bevelSegments: 4,
    curveSegments: 16,
  });
  extrude.center();
  // Rotate profile so horse snout points along +Z
  const horseMesh = new THREE.Mesh(extrude, pal.body);
  horseMesh.rotation.y = -Math.PI / 2;
  horseMesh.position.set(0, 0.44, 0.04);
  bust.add(horseMesh);

  // Layered sculpted golden mane plates along the arched neck
  const maneCurve = [
    [0.78, -0.12, -0.35],
    [0.64, -0.18, -0.2],
    [0.49, -0.21, -0.05],
    [0.34, -0.22, 0.1],
    [0.19, -0.21, 0.22],
  ];
  for (const [my, mz, rot] of maneCurve) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.08), pal.trim);
    plate.position.set(0, my, mz);
    plate.rotation.x = rot;
    bust.add(plate);
  }

  // Armored golden chanfron (forehead guard) & bridle collar
  const chanfron = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.045), pal.trim);
  chanfron.position.set(0, 0.66, 0.24);
  chanfron.rotation.x = -0.58;
  bust.add(chanfron);

  const breastplate = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 10, 24), pal.trim);
  breastplate.rotation.x = Math.PI / 2 + 0.18;
  breastplate.position.set(0, 0.08, 0.02);
  bust.add(breastplate);

  // Glowing fierce anime warhorse eyes (left + right)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), pal.gem);
    eye.position.set(side * 0.128, 0.72, 0.14);
    bust.add(eye);
  }

  root.add(bust);
  return addShadows(root);
}

// ---------------------------------------------------------------------------
// 4. BISHOP — Slender Robed Spire with Sculpted Mitre & Golden Finial
// ---------------------------------------------------------------------------
function buildBishop(pal) {
  const root = new THREE.Group();
  const bodyGeom = lathe([
    [0.0, 0.0],
    [0.37, 0.0],
    [0.38, 0.08],
    [0.33, 0.16],
    [0.24, 0.25],
    [0.17, 0.48],
    [0.14, 0.72],
    [0.21, 0.79],
    [0.15, 0.85],
    [0.22, 0.99],
    [0.19, 1.13],
    [0.08, 1.24],
    [0.0, 1.27],
  ]);
  root.add(new THREE.Mesh(bodyGeom, pal.body));

  for (const [y, r] of [[0.08, 0.355], [0.79, 0.205], [0.85, 0.16]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.023, 12, 28), pal.trim);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    root.add(ring);
  }

  // Golden diagonal mitre slash/sash band
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.02, 10, 24), pal.trim);
  sash.position.y = 1.04;
  sash.rotation.set(0.62, 0.2, 0.55);
  root.add(sash);

  // Top orb + glowing gem
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 14), pal.trim);
  orb.position.y = 1.32;
  root.add(orb);

  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), pal.gem);
  gem.position.set(0, 1.03, 0.20);
  root.add(gem);

  return addShadows(root);
}

// ---------------------------------------------------------------------------
// 5. QUEEN — Tall Regal Hourglass Spire with 8-Point Pearl Coronet
// ---------------------------------------------------------------------------
function buildQueen(pal) {
  const root = new THREE.Group();
  const bodyGeom = lathe([
    [0.0, 0.0],
    [0.40, 0.0],
    [0.41, 0.09],
    [0.35, 0.18],
    [0.26, 0.30],
    [0.18, 0.60],
    [0.15, 0.88],
    [0.24, 0.96],
    [0.17, 1.04],
    [0.27, 1.24],
    [0.20, 1.24],
    [0.15, 1.15],
    [0.0, 1.15],
  ]);
  root.add(new THREE.Mesh(bodyGeom, pal.body));

  for (const [y, r] of [[0.09, 0.385], [0.96, 0.235], [1.21, 0.255]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 12, 32), pal.trim);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    root.add(ring);
  }

  // 8 sculpted golden crown spikes with pearl tips
  const spikes = 8;
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.20, 8), pal.trim);
    spike.position.set(Math.cos(a) * 0.235, 1.31, Math.sin(a) * 0.235);
    spike.rotation.z = -Math.cos(a) * 0.25;
    spike.rotation.x = Math.sin(a) * 0.25;
    root.add(spike);

    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), pal.trim);
    pearl.position.set(Math.cos(a) * 0.26, 1.42, Math.sin(a) * 0.26);
    root.add(pearl);
  }

  // Central faceted royal gemstone dome
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 16), pal.body);
  dome.position.y = 1.25;
  root.add(dome);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), pal.gem);
  finial.position.y = 1.46;
  root.add(finial);

  return addShadows(root);
}

// ---------------------------------------------------------------------------
// 6. KING — Commanding Sovereign Spire with Imperial Crown & 3D Maltese Cross
// ---------------------------------------------------------------------------
function buildKing(pal) {
  const root = new THREE.Group();
  const bodyGeom = lathe([
    [0.0, 0.0],
    [0.42, 0.0],
    [0.43, 0.10],
    [0.37, 0.20],
    [0.27, 0.34],
    [0.20, 0.66],
    [0.17, 0.96],
    [0.27, 1.05],
    [0.19, 1.13],
    [0.29, 1.35],
    [0.23, 1.42],
    [0.12, 1.45],
    [0.0, 1.45],
  ]);
  root.add(new THREE.Mesh(bodyGeom, pal.body));

  for (const [y, r] of [[0.10, 0.405], [1.05, 0.265], [1.34, 0.285]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.028, 12, 32), pal.trim);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    root.add(ring);
  }

  // Arched imperial crown ribs
  for (let i = 0; i < 4; i++) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 8, 20, Math.PI), pal.trim);
    arch.position.y = 1.34;
    arch.rotation.y = (i * Math.PI) / 4;
    root.add(arch);
  }

  // Sculpted 3D Imperial Cross finial
  const cross = new THREE.Group();
  cross.position.y = 1.66;
  cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.30, 0.075), pal.trim));
  cross.add(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.085, 0.075), pal.trim));
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), pal.gem);
  gem.position.z = 0.045;
  cross.add(gem);
  root.add(cross);

  return addShadows(root);
}

export function createChessPieceMesh(type, color, materials) {
  const pal = materials[color];
  let mesh;
  switch (type) {
    case 'p': mesh = buildPawn(pal); break;
    case 'r': mesh = buildRook(pal); break;
    case 'n': mesh = buildKnight(pal); break;
    case 'b': mesh = buildBishop(pal); break;
    case 'q': mesh = buildQueen(pal); break;
    case 'k': mesh = buildKing(pal); break;
    default:  mesh = buildPawn(pal); break;
  }
  // White faces -Z (toward Black), Black faces +Z (toward White)
  mesh.rotation.y = color === 'w' ? Math.PI : 0;
  mesh.userData = { type, color, baseRotY: mesh.rotation.y };
  return mesh;
}

// ---------------------------------------------------------------------------
// Articulated 3D Weapons for Physical Duel Choreography
// ---------------------------------------------------------------------------
export function createWeapon3D(type, materials) {
  const { steel, darkIron, glowingGold, glowingCrimson, crystalMat, woodShaft } = materials.shared;
  const g = new THREE.Group();

  if (type === 'lance') {
    // Long spiral jousting lance pointing along +Z
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.55, 16), steel);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 0.85;
    g.add(cone);

    const guard = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.24, 16), glowingGold);
    guard.rotation.x = -Math.PI / 2;
    guard.position.z = 0.02;
    g.add(guard);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.55, 12), woodShaft);
    grip.rotation.x = Math.PI / 2;
    grip.position.z = -0.32;
    g.add(grip);

    // Glowing spiral band
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 8, 20), glowingCrimson);
    band.position.z = 0.35;
    g.add(band);
  } else if (type === 'cannon') {
    // Heavy twin-barrel brass & iron siege cannon pointing along +Z
    for (const side of [-0.11, 0.11]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.85, 16), darkIron);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(side, 0, 0.38);
      g.add(barrel);

      const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 10, 18), glowingGold);
      muzzle.position.set(side, 0, 0.80);
      g.add(muzzle);
    }
    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.32), darkIron);
    breech.position.z = 0.02;
    g.add(breech);
  } else if (type === 'crystalObelisk') {
    // Tall faceted 3D crystal prism spire
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.18, 1.55, 6), crystalMat);
    shaft.position.y = 0.78;
    g.add(shaft);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 6), crystalMat);
    tip.position.y = 1.76;
    g.add(tip);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.016, 8, 18), glowingGold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.24;
    g.add(ring);
  } else if (type === 'blade') {
    // Sleek floating curved imperial crescent blade
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.085, 1.15, 4), steel);
    blade.scale.set(0.35, 1, 1.3);
    blade.position.y = 0.58;
    g.add(blade);
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.06), glowingGold);
    hilt.position.y = 0.02;
    g.add(hilt);
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), glowingCrimson);
    pommel.position.y = -0.14;
    g.add(pommel);
  } else if (type === 'greatsword') {
    // Colossal Royal Greatsword (pivot at hilt)
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.20, 1.85, 0.055), steel);
    blade.position.y = 1.05;
    g.add(blade);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), steel);
    tip.rotation.y = Math.PI / 4;
    tip.scale.set(1, 1, 0.35);
    tip.position.y = 2.14;
    g.add(tip);
    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.55, 0.07), glowingGold);
    fuller.position.y = 0.98;
    g.add(fuller);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.12), glowingGold);
    guard.position.y = 0.12;
    g.add(guard);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 12), woodShaft);
    handle.position.y = -0.14;
    g.add(handle);
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), glowingGold);
    pommel.position.y = -0.38;
    g.add(pommel);
  } else if (type === 'shieldSpear') {
    // Kite Shield + Halberd Spear for Pawn Vanguard
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.06, 6), glowingGold);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(-0.28, 0.42, 0.24);
    g.add(shield);

    const spear = new THREE.Group();
    spear.position.set(0.26, 0.48, 0.05);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 1.35, 10), woodShaft);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.3;
    spear.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.32, 4), steel);
    head.rotation.x = Math.PI / 2;
    head.position.z = 1.1;
    spear.add(head);
    g.add(spear);
  }

  return addShadows(g);
}
