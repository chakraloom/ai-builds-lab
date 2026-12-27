// True WebGL / Three.js 3D Chess Arena & Physical 3D Duel Choreography Engine
// - Real volumetric sculpted PBR chess pieces casting soft PCF shadows
// - Procedural veined marble, obsidian, walnut frame, and RoomEnvironment reflections
// - Orbitable 3D camera + cinematic low-angle tracking shots during captures
// - Articulated 3D weapons, physical recoil/knockback, and bouncing 3D gravity debris

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createBoardTextures, createCoordLabelTexture } from './textures3d.js';
import { createPieceMaterials, createChessPieceMesh, createWeapon3D } from './models3d.js';
import { PIECE_NAMES } from './pieces.js';
import { soundEngine } from './audio.js';

const BOARD_Y = 0.07; // Top surface of marble tiles

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function squareToWorld(sq) {
  const file = sq.charCodeAt(0) - 97; // 0..7 (a..h -> -3.5..+3.5)
  const rank = Number(sq[1]) - 1;     // 0..7 (1..8 -> +3.5..-3.5)
  return new THREE.Vector3(file - 3.5, BOARD_Y, 3.5 - rank);
}

const FINISHER_TITLES = {
  n: { kicker: 'CAVALRY DUEL', title: 'WARHORSE LANCE IMPALE', accent: '#fb7185' },
  r: { kicker: 'SIEGE BASTION', title: 'TURRET CANNON SMASH', accent: '#38bdf8' },
  b: { kicker: 'SERAPH WRATH', title: 'CRYSTAL PRISM SHATTER', accent: '#a855f7' },
  q: { kicker: 'IMPERIAL WALTZ', title: 'SIX-BLADE CONVERGENCE', accent: '#f472b6' },
  k: { kicker: 'SOVEREIGN DECREE', title: 'GREATSWORD EXECUTION', accent: '#fbbf24' },
  p: { kicker: 'VANGUARD CHARGE', title: 'SHIELD BASH & SPEAR VAULT', accent: '#34d399' },
};

export class ChessScene3D {
  constructor(container, { onSquareClick, bannerEl, cutinEls }) {
    this.container = container;
    this.onSquareClick = onSquareClick;
    this.bannerEl = bannerEl;
    this.cutinEls = cutinEls;

    this.flipped = false;
    this.cameraPreset = '3d'; // '3d' | 'top'
    this.speedMode = 'cinematic'; // 'cinematic' | 'snappy' | 'off'
    this.piecesBySq = new Map();
    this.squareMeshes = new Map();
    this.highlightMeshes = [];
    this.debris = [];
    this.shockRings = [];
    this.selectedSq = null;
    this.hoveredSq = null;
    this.busy = false;
    this.cameraLerp = null;
    this.shakePower = 0;

    this._initRenderer();
    this._initLighting();
    this._initBoard();
    this._initOverlays();
    this._initInteraction();
    this._setCameraTargetForSide(false, true);
    this._startLoop();
  }

  _initRenderer() {
    const w = this.container.clientWidth || 680;
    const h = this.container.clientHeight || 620;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090b12);
    this.scene.fog = new THREE.FogExp2(0x090b12, 0.022);

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 80);
    this.camera.position.set(0, 8.8, 9.2);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.container.appendChild(this.renderer.domElement);

    // Studio reflection environment so ivory, obsidian & gold truly gleam
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minPolarAngle = 0.1;
    this.controls.minDistance = 5.2;
    this.controls.maxDistance = 19.5;
    this.controls.enablePan = false;
    // Left-click selects/moves pieces; right-click or middle-click orbits freely!
    this.controls.mouseButtons = {
      LEFT: null,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.ROTATE,
    };

    this.materials = createPieceMaterials();

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(this.container);
  }

  _initLighting() {
    const hemi = new THREE.HemisphereLight(0xfff4dd, 0x1a1e2e, 0.65);
    this.scene.add(hemi);

    // Warm golden key spotlight casting crisp soft shadows across pieces
    const key = new THREE.DirectionalLight(0xfff2d6, 2.35);
    key.position.set(6.5, 13.5, 7.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 30;
    const d = 6.2;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    // Cool sapphire/indigo rim light for sculptural 3D edge separation
    const rim = new THREE.DirectionalLight(0x7aa7ff, 1.05);
    rim.position.set(-8, 7, -8);
    this.scene.add(rim);

    // Dynamic combat accent light (flashes during weapon strikes!)
    this.combatLight = new THREE.PointLight(0xffb703, 0, 9);
    this.combatLight.position.set(0, 2.5, 0);
    this.scene.add(this.combatLight);
  }

  _initBoard() {
    const { lightMarble, darkMarble, walnut } = createBoardTextures();
    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    // Ambient dark arena stone table beneath the chess board
    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 12.2, 0.5, 48),
      new THREE.MeshStandardMaterial({ color: 0x0e111a, roughness: 0.78, metalness: 0.22 })
    );
    table.position.y = -0.68;
    table.receiveShadow = true;
    this.scene.add(table);

    // Subtle golden inlaid table halo ring
    const haloRing = new THREE.Mesh(
      new THREE.RingGeometry(6.35, 6.46, 64),
      new THREE.MeshStandardMaterial({ color: 0xd4a017, roughness: 0.35, metalness: 0.85, side: THREE.DoubleSide })
    );
    haloRing.rotation.x = -Math.PI / 2;
    haloRing.position.y = -0.42;
    this.scene.add(haloRing);

    // Carved Walnut Outer Board Frame (tiered pedestal)
    const walnutMat = new THREE.MeshStandardMaterial({ map: walnut, roughness: 0.42, metalness: 0.1 });
    const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.42, 9.2), walnutMat);
    outerFrame.position.y = -0.18;
    outerFrame.castShadow = true;
    outerFrame.receiveShadow = true;
    this.boardGroup.add(outerFrame);

    const lowerLip = new THREE.Mesh(new THREE.BoxGeometry(9.65, 0.16, 9.65), walnutMat);
    lowerLip.position.y = -0.35;
    lowerLip.castShadow = true;
    lowerLip.receiveShadow = true;
    this.boardGroup.add(lowerLip);

    // Brushed Gold Brass Inner Rim Border
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a433, roughness: 0.28, metalness: 0.9 });
    const brassFrame = new THREE.Mesh(new THREE.BoxGeometry(8.24, 0.16, 8.24), brassMat);
    brassFrame.position.y = -0.02;
    brassFrame.receiveShadow = true;
    this.boardGroup.add(brassFrame);

    // 64 individually beveled 3D marble squares
    const lightMat = new THREE.MeshPhysicalMaterial({
      map: lightMarble, roughness: 0.28, metalness: 0.04, clearcoat: 0.45, clearcoatRoughness: 0.22,
    });
    const darkMat = new THREE.MeshPhysicalMaterial({
      map: darkMarble, roughness: 0.26, metalness: 0.12, clearcoat: 0.55, clearcoatRoughness: 0.18,
    });
    const tileGeom = new THREE.BoxGeometry(0.985, 0.14, 0.985);

    this.tilePickTargets = [];
    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const sqName = String.fromCharCode(97 + file) + String(rank + 1);
        const isLight = (file + rank) % 2 === 1;
        const tile = new THREE.Mesh(tileGeom, isLight ? lightMat : darkMat);
        tile.position.set(file - 3.5, 0, 3.5 - rank);
        tile.receiveShadow = true;
        tile.userData = { square: sqName };
        this.boardGroup.add(tile);
        this.squareMeshes.set(sqName, tile);
        this.tilePickTargets.push(tile);
      }
    }

    // Engraved gold coordinate labels along all 4 wooden rims
    const coordGeom = new THREE.PlaneGeometry(0.36, 0.36);
    for (let i = 0; i < 8; i++) {
      const fileChar = String.fromCharCode(65 + i);
      const rankChar = String(i + 1);
      const fileMat = new THREE.MeshBasicMaterial({ map: createCoordLabelTexture(fileChar), transparent: true, depthWrite: false });
      const rankMat = new THREE.MeshBasicMaterial({ map: createCoordLabelTexture(rankChar), transparent: true, depthWrite: false });

      // Bottom (White side) & Top (Black side) files
      const fBot = new THREE.Mesh(coordGeom, fileMat);
      fBot.rotation.x = -Math.PI / 2;
      fBot.position.set(i - 3.5, 0.04, 4.34);
      this.boardGroup.add(fBot);

      const fTop = new THREE.Mesh(coordGeom, fileMat);
      fTop.rotation.x = -Math.PI / 2;
      fTop.rotation.z = Math.PI;
      fTop.position.set(i - 3.5, 0.04, -4.34);
      this.boardGroup.add(fTop);

      // Left & Right ranks
      const rLeft = new THREE.Mesh(coordGeom, rankMat);
      rLeft.rotation.x = -Math.PI / 2;
      rLeft.position.set(-4.34, 0.04, 3.5 - i);
      this.boardGroup.add(rLeft);

      const rRight = new THREE.Mesh(coordGeom, rankMat);
      rRight.rotation.x = -Math.PI / 2;
      rRight.rotation.z = Math.PI;
      rRight.position.set(4.34, 0.04, 3.5 - i);
      this.boardGroup.add(rRight);
    }

    // Group containers
    this.piecesGroup = new THREE.Group();
    this.scene.add(this.piecesGroup);

    this.highlightsGroup = new THREE.Group();
    this.scene.add(this.highlightsGroup);

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);
  }

  _initOverlays() {
    // Subtle hover cursor ring
    this.hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.45, 32),
      new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.position.y = BOARD_Y + 0.015;
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);
  }

  _initInteraction() {
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    const dom = this.renderer.domElement;

    const getHitSquare = (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);

      // First check pieces so clicking the top of a tall King/Queen picks its square accurately!
      const pieceMeshes = [];
      for (const [sq, grp] of this.piecesBySq.entries()) {
        grp.traverse((child) => {
          if (child.isMesh) {
            child.userData._pickSq = sq;
            pieceMeshes.push(child);
          }
        });
      }
      const pieceHits = this.raycaster.intersectObjects(pieceMeshes, false);
      if (pieceHits.length > 0 && pieceHits[0].object.userData._pickSq) {
        return pieceHits[0].object.userData._pickSq;
      }

      const tileHits = this.raycaster.intersectObjects(this.tilePickTargets, false);
      if (tileHits.length > 0) return tileHits[0].object.userData.square;
      return null;
    };

    dom.addEventListener('pointermove', (e) => {
      if (this.busy) {
        this.hoverRing.visible = false;
        return;
      }
      const sq = getHitSquare(e);
      this.hoveredSq = sq;
      if (sq) {
        const pos = squareToWorld(sq);
        this.hoverRing.position.set(pos.x, BOARD_Y + 0.014, pos.z);
        this.hoverRing.visible = true;
        dom.style.cursor = 'pointer';
      } else {
        this.hoverRing.visible = false;
        dom.style.cursor = 'grab';
      }
    });

    dom.addEventListener('pointerleave', () => {
      this.hoverRing.visible = false;
    });

    let downPos = null;
    dom.addEventListener('pointerdown', (e) => {
      if (e.button === 0) downPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener('pointerup', (e) => {
      if (e.button !== 0 || !downPos) return;
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      downPos = null;
      if (dist > 14 || this.busy) return;
      const sq = getHitSquare(e);
      if (sq && this.onSquareClick) this.onSquareClick(sq);
    });
  }

  resize() {
    const w = this.container.clientWidth || 680;
    const h = this.container.clientHeight || 620;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setSpeed(mode) {
    this.speedMode = mode;
  }

  setFlipped(flipped, instant = false) {
    this.flipped = Boolean(flipped);
    this._setCameraTargetForSide(this.flipped, instant);
  }

  setCameraPreset(preset) {
    this.cameraPreset = preset;
    this._setCameraTargetForSide(this.flipped, false);
  }

  resetCamera() {
    this._setCameraTargetForSide(this.flipped, false);
  }

  _getHomeCamera() {
    const sign = this.flipped ? -1 : 1;
    if (this.cameraPreset === 'top') {
      return {
        pos: new THREE.Vector3(0, 12.6, sign * 0.85),
        target: new THREE.Vector3(0, 0, 0),
      };
    }
    return {
      pos: new THREE.Vector3(0, 8.6, sign * 9.75),
      target: new THREE.Vector3(0, 0.05, sign * 0.25),
    };
  }

  _setCameraTargetForSide(_flipped, instant = false) {
    const home = this._getHomeCamera();
    if (instant) {
      this.camera.position.copy(home.pos);
      this.controls.target.copy(home.target);
      this.controls.update();
      this.cameraLerp = null;
    } else {
      this._flyCamera(home.pos, home.target, 520);
    }
  }

  _flyCamera(toPos, toTarget, duration = 480) {
    this.cameraLerp = {
      fromPos: this.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: toTarget.clone(),
      start: performance.now(),
      duration,
    };
  }

  // Sync full board from chess.js instance
  syncFromChess(chess, { selectedSq = null, legalMoves = [], lastMove = null } = {}) {
    this.selectedSq = selectedSq;

    // Clear old pieces cleanly
    for (const grp of this.piecesBySq.values()) {
      this.piecesGroup.remove(grp);
    }
    this.piecesBySq.clear();

    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p) continue;
        const sq = String.fromCharCode(97 + c) + String(8 - r);
        const mesh = createChessPieceMesh(p.type, p.color, this.materials);
        const worldPos = squareToWorld(sq);
        mesh.position.copy(worldPos);
        this.piecesGroup.add(mesh);
        this.piecesBySq.set(sq, mesh);
      }
    }

    this.updateHighlights(chess, { selectedSq, legalMoves, lastMove });
  }

  updateHighlights(chess, { selectedSq = null, legalMoves = [], lastMove = null } = {}) {
    this.selectedSq = selectedSq;
    for (const m of this.highlightMeshes) this.highlightsGroup.remove(m);
    this.highlightMeshes = [];

    const addFlatMesh = (geom, color, opacity, sq, yOff = 0.01) => {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(geom, mat);
      const pos = squareToWorld(sq);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(pos.x, BOARD_Y + yOff, pos.z);
      this.highlightsGroup.add(mesh);
      this.highlightMeshes.push(mesh);
      return mesh;
    };

    if (lastMove) {
      addFlatMesh(new THREE.PlaneGeometry(0.94, 0.94), 0xf6c945, 0.28, lastMove.from, 0.008);
      addFlatMesh(new THREE.PlaneGeometry(0.94, 0.94), 0xf6c945, 0.36, lastMove.to, 0.008);
    }

    if (selectedSq) {
      addFlatMesh(new THREE.PlaneGeometry(0.95, 0.95), 0x34d399, 0.34, selectedSq, 0.011);
      addFlatMesh(new THREE.RingGeometry(0.39, 0.46, 32), 0x6ee7b7, 0.95, selectedSq, 0.016);
    }

    for (const m of legalMoves) {
      if (m.captured || m.flags?.includes('e')) {
        const ring = addFlatMesh(new THREE.RingGeometry(0.35, 0.45, 32), 0xef4444, 0.92, m.to, 0.018);
        ring.userData.pulse = true;
      } else {
        addFlatMesh(new THREE.CircleGeometry(0.16, 24), 0x10b981, 0.85, m.to, 0.015);
      }
    }

    // Highlight king in check with pulsing crimson aura
    if (chess && chess.isCheck()) {
      const turn = chess.turn();
      for (const [sq, grp] of this.piecesBySq.entries()) {
        if (grp.userData.type === 'k' && grp.userData.color === turn) {
          const checkRing = addFlatMesh(new THREE.RingGeometry(0.36, 0.49, 32), 0xff2a2a, 0.95, sq, 0.02);
          checkRing.userData.pulse = true;
          addFlatMesh(new THREE.CircleGeometry(0.45, 32), 0xdc2626, 0.42, sq, 0.012);
          break;
        }
      }
    }
  }

  // Smooth physical 3D slide (or parabolic Knight jump!) for normal moves
  async animateNormalMove(moveObj) {
    const piece = this.piecesBySq.get(moveObj.from);
    if (!piece) return;

    this.busy = true;
    const start = squareToWorld(moveObj.from);
    const end = squareToWorld(moveObj.to);
    const isKnight = moveObj.piece === 'n';
    const dur = isKnight ? 360 : 250;
    const dir = new THREE.Vector3().subVectors(end, start).normalize();

    await new Promise((resolve) => {
      const t0 = performance.now();
      const step = (now) => {
        const p = clamp((now - t0) / dur, 0, 1);
        const ease = easeInOutCubic(p);
        piece.position.lerpVectors(start, end, ease);
        if (isKnight) {
          piece.position.y = BOARD_Y + Math.sin(p * Math.PI) * 1.45;
          piece.rotation.x = Math.sin(p * Math.PI) * dir.z * 0.25;
          piece.rotation.z = -Math.sin(p * Math.PI) * dir.x * 0.25;
        } else {
          piece.position.y = BOARD_Y + Math.sin(p * Math.PI) * 0.14;
          piece.rotation.x = Math.sin(p * Math.PI) * dir.z * 0.1;
          piece.rotation.z = -Math.sin(p * Math.PI) * dir.x * 0.1;
        }
        if (p < 1) {
          requestAnimationFrame(step);
        } else {
          piece.position.copy(end);
          piece.rotation.set(0, piece.userData.baseRotY, 0);
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
    this.busy = false;
  }

  // Real 3D Bouncing Solid Debris Physics (ivory/obsidian + gold chunks bouncing on marble!)
  spawnShatter3D(origin, victimColor, knockDir, { count = 16, crystal = false, speed = 4.6 } = {}) {
    const pal = this.materials[victimColor];
    const mats = crystal
      ? [this.materials.shared.crystalMat, pal.body, pal.trim, this.materials.shared.glowingGold]
      : [pal.body, pal.body, pal.trim];

    const geoms = [
      new THREE.DodecahedronGeometry(0.11, 0),
      new THREE.BoxGeometry(0.15, 0.12, 0.11),
      new THREE.TetrahedronGeometry(0.13, 0),
    ];

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        geoms[i % geoms.length],
        mats[i % mats.length]
      );
      mesh.castShadow = true;
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.38,
        origin.y + 0.25 + Math.random() * 0.65,
        origin.z + (Math.random() - 0.5) * 0.38
      );
      const scale = 0.65 + Math.random() * 0.85;
      mesh.scale.setScalar(scale);
      this.fxGroup.add(mesh);

      const spreadAngle = Math.random() * Math.PI * 2;
      const radial = 1.2 + Math.random() * speed * 0.65;
      const vel = new THREE.Vector3(
        knockDir.x * speed * (0.45 + Math.random() * 0.7) + Math.cos(spreadAngle) * radial,
        2.6 + Math.random() * 3.8,
        knockDir.z * speed * (0.45 + Math.random() * 0.7) + Math.sin(spreadAngle) * radial
      );
      this.debris.push({
        mesh,
        vel,
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
        life: 0,
        maxLife: 1.45 + Math.random() * 0.55,
        baseScale: scale,
      });
    }
  }

  spawnShockRing3D(origin, color = 0xfbbf24, maxRadius = 2.1, duration = 0.55) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.32, 36), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, BOARD_Y + 0.03, origin.z);
    this.fxGroup.add(mesh);
    this.shockRings.push({ mesh, life: 0, maxLife: duration, maxRadius });
  }

  _showDuelBanner(attackerType, victimType) {
    const meta = FINISHER_TITLES[attackerType] || FINISHER_TITLES.p;
    if (this.bannerEl) {
      this.bannerEl.textContent = `${meta.title} • ${PIECE_NAMES[attackerType].toUpperCase()} ✕ ${PIECE_NAMES[victimType].toUpperCase()}`;
      this.bannerEl.classList.add('show');
    }
    if (this.cutinEls?.cutin && this.speedMode === 'cinematic') {
      const c = this.cutinEls;
      c.cutin.style.setProperty('--cutin-accent', meta.accent);
      c.kicker.textContent = meta.kicker;
      c.title.textContent = meta.title;
      c.sub.textContent = `${PIECE_NAMES[attackerType].toUpperCase()} ✕ ${PIECE_NAMES[victimType].toUpperCase()}`;
      c.cutin.classList.remove('show');
      void c.cutin.offsetWidth;
      c.cutin.classList.add('show');
    }
  }

  _hideDuelBanner() {
    if (this.bannerEl) this.bannerEl.classList.remove('show');
    if (this.cutinEls?.cutin) this.cutinEls.cutin.classList.remove('show');
  }

  // -------------------------------------------------------------------------
  // CINEMATIC 3D CAPTURE DUEL ORCHESTRATOR
  // -------------------------------------------------------------------------
  async playCapture3D({
    attackerType,
    attackerColor,
    victimType,
    victimColor,
    fromSq,
    toSq,
    isDemo = false,
  }) {
    if (this.speedMode === 'off') {
      soundEngine.playMove();
      return;
    }

    this.busy = true;
    const savedCamPos = this.camera.position.clone();
    const savedCamTarget = this.controls.target.clone();
    this.controls.enabled = false;

    const start = squareToWorld(fromSq);
    const target = squareToWorld(toSq);
    const dir = new THREE.Vector3().subVectors(target, start);
    if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
    dir.normalize();
    const yawToTarget = Math.atan2(dir.x, dir.z);

    // Prepare 3D duel actors (hide board originals during duel, or spawn temporary actors in demo mode)
    const origAttacker = !isDemo ? this.piecesBySq.get(fromSq) : null;
    const origVictim = !isDemo ? this.piecesBySq.get(toSq) : null;
    if (origAttacker) origAttacker.visible = false;
    if (origVictim) origVictim.visible = false;

    // Also dim/hide any unrelated pieces right on the demo squares during Lab Demo
    const tempHidden = [];
    if (isDemo) {
      for (const sq of [fromSq, toSq]) {
        const existing = this.piecesBySq.get(sq);
        if (existing) {
          existing.visible = false;
          tempHidden.push(existing);
        }
      }
    }

    const attacker = createChessPieceMesh(attackerType, attackerColor, this.materials);
    attacker.position.copy(start);
    attacker.rotation.y = yawToTarget;
    this.fxGroup.add(attacker);

    const victim = createChessPieceMesh(victimType, victimColor, this.materials);
    victim.position.copy(target);
    victim.rotation.y = yawToTarget + Math.PI;
    this.fxGroup.add(victim);

    // Swoop camera into a dramatic low-angle 3D duel shot!
    const perp = new THREE.Vector3(-dir.z, 0, dir.x);
    const mid = new THREE.Vector3().addVectors(start, target).multiplyScalar(0.5);
    const camSpot = target.clone()
      .addScaledVector(perp, 3.6)
      .addScaledVector(dir, -1.6)
      .add(new THREE.Vector3(0, 2.35, 0));
    const lookSpot = target.clone().add(new THREE.Vector3(0, 0.72, 0));
    const camInMs = this.speedMode === 'snappy' ? 220 : 380;
    this._flyCamera(camSpot, lookSpot, camInMs);

    this._showDuelBanner(attackerType, victimType);
    soundEngine.playCutIn(attackerType);

    const scale = this.speedMode === 'snappy' ? 0.55 : 1.0;
    const duelMs = Math.round(1700 * scale);
    const props = [];

    const standoffDist = Math.min(1.55, Math.max(1.18, start.distanceTo(target) * 0.5));
    const standPos = target.clone().addScaledVector(dir, -standoffDist);

    const fired = {};
    const once = (k, fn) => {
      if (!fired[k]) {
        fired[k] = true;
        fn();
      }
    };

    const flashLight = (hex, intensity = 6) => {
      this.combatLight.color.setHex(hex);
      this.combatLight.position.set(target.x, 1.8, target.z);
      this.combatLight.intensity = intensity;
    };

    const duelCtx = {
      attacker, victim, start, target, standPos, dir, perp, yawToTarget,
      victimColor, attackerColor, props, once, flashLight, mid,
    };

    try {
      await new Promise((r) => setTimeout(r, Math.round(camInMs * 0.65)));
      soundEngine.playCapture(attackerType, scale);

      await new Promise((resolve) => {
        const t0 = performance.now();
        const step = (now) => {
          try {
            const p = clamp((now - t0) / duelMs, 0, 1);
            switch (attackerType) {
              case 'n': this._duelKnight3D(p, duelCtx); break;
              case 'r': this._duelRook3D(p, duelCtx); break;
              case 'b': this._duelBishop3D(p, duelCtx); break;
              case 'q': this._duelQueen3D(p, duelCtx); break;
              case 'k': this._duelKing3D(p, duelCtx); break;
              default:  this._duelPawn3D(p, duelCtx); break;
            }
            if (p < 1) requestAnimationFrame(step);
            else resolve();
          } catch (err) {
            console.error('3D duel error:', err);
            resolve();
          }
        };
        requestAnimationFrame(step);
      });
    } finally {
      this.fxGroup.remove(attacker);
      this.fxGroup.remove(victim);
      for (const pr of props) this.fxGroup.remove(pr);
      for (const h of tempHidden) h.visible = true;
      if (origAttacker) origAttacker.visible = true;
      if (origVictim) origVictim.visible = true;
      this.combatLight.intensity = 0;
      this._hideDuelBanner();

      // Smoothly return 3D camera to player's angle
      this._flyCamera(savedCamPos, savedCamTarget, this.speedMode === 'snappy' ? 240 : 420);
      await new Promise((r) => setTimeout(r, this.speedMode === 'snappy' ? 180 : 320));
      this.controls.enabled = true;
      this.busy = false;
    }
  }

  // -------------------------------------------------------------------------
  // 1. KNIGHT 3D — Warhorse Trot, Dramatic 44° Rear-Up & 3D Lance Impale!
  // -------------------------------------------------------------------------
  _duelKnight3D(p, { attacker, victim, start, target, standPos, dir, yawToTarget, victimColor, props, once, flashLight }) {
    if (!props._lance) {
      const lance = createWeapon3D('lance', this.materials);
      lance.position.set(0.28, 0.56, 0.1);
      lance.scale.setScalar(0.01);
      attacker.add(lance);
      props._lance = lance;
    }
    const lance = props._lance;

    if (p < 0.28) {
      // Galloping 3D stride toward standoff
      const t = p / 0.28;
      attacker.position.lerpVectors(start, standPos, easeOutCubic(t));
      attacker.position.y = BOARD_Y + Math.abs(Math.sin(t * Math.PI * 3)) * 0.34;
      attacker.rotation.set(Math.sin(t * Math.PI * 3) * 0.14, yawToTarget, 0);
      victim.rotation.set(0, yawToTarget + Math.PI, Math.sin(t * 22) * 0.04);
    } else if (p < 0.52) {
      // HEROIC WARHORSE REAR-UP! Front lifts 44° high as 3D lance gleams!
      const t = (p - 0.28) / 0.24;
      const ease = easeOutCubic(t);
      attacker.position.copy(standPos).addScaledVector(dir, -0.25 * ease);
      attacker.position.y = BOARD_Y + 0.32 * ease;
      attacker.rotation.set(-0.76 * ease, yawToTarget, 0);
      lance.scale.setScalar(0.01 + ease * 0.95);
      lance.rotation.x = 0.42 * ease;

      // Victim leans back defensively
      victim.rotation.set(-0.22 * ease, yawToTarget + Math.PI, 0);
      once('nRear', () => {
        flashLight(0xfb7185, 3.2);
        this.spawnShockRing3D(standPos, 0xfb7185, 1.3, 0.42);
      });
    } else if (p < 0.68) {
      // BRUTAL STABBING LUNGE FORWARD!
      const t = (p - 0.52) / 0.16;
      const ease = easeOutCubic(t);
      const from = standPos.clone().addScaledVector(dir, -0.25);
      const hitPos = target.clone().addScaledVector(dir, -0.45);
      attacker.position.lerpVectors(from, hitPos, ease);
      attacker.position.y = BOARD_Y + (1 - ease) * 0.32;
      attacker.rotation.set(-0.76 + 1.06 * ease, yawToTarget, 0);
      lance.rotation.x = 0.42 * (1 - ease);
      lance.position.z = 0.1 + ease * 0.55;

      once('nHit', () => {
        this.shakePower = 0.24;
        flashLight(0xff4d6d, 9);
        this.spawnShockRing3D(target, 0xf43f5e, 2.3, 0.5);
        this.spawnShatter3D(target, victimColor, dir, { count: 18, speed: 5.5 });
      });

      // Victim physically launched backwards off its base & spinning!
      victim.position.copy(target).addScaledVector(dir, ease * 1.4);
      victim.position.y = BOARD_Y + Math.sin(ease * Math.PI * 0.7) * 0.9;
      victim.rotation.set(-ease * 2.2, yawToTarget + Math.PI, ease * 1.3);
      victim.scale.setScalar(Math.max(0.001, 1 - ease * 1.15));
    } else {
      // Triumphant step onto target square + proud horse head nod
      const t = (p - 0.68) / 0.32;
      victim.visible = false;
      const hitPos = target.clone().addScaledVector(dir, -0.45);
      attacker.position.lerpVectors(hitPos, target, easeOutCubic(t));
      attacker.position.y = BOARD_Y + Math.sin(t * Math.PI) * 0.18;
      attacker.rotation.set(0.3 * (1 - easeOutBack(t)), yawToTarget, 0);
      lance.scale.setScalar(Math.max(0.001, 1 - t * 2.5));
    }
  }

  // -------------------------------------------------------------------------
  // 2. ROOK 3D — Battlement Crown Rises, Twin Brass Cannon Fires Solid 3D Shell!
  // -------------------------------------------------------------------------
  _duelRook3D(p, { attacker, victim, start, target, standPos, dir, yawToTarget, victimColor, props, once, flashLight }) {
    if (!props._cannon) {
      const cannon = createWeapon3D('cannon', this.materials);
      cannon.position.set(0, 0.88, 0.05);
      cannon.scale.setScalar(0.01);
      attacker.add(cannon);
      props._cannon = cannon;

      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 18, 16),
        this.materials.shared.glowingGold
      );
      shell.visible = false;
      this.fxGroup.add(shell);
      props.push(shell);
      props._shell = shell;
    }

    const crown = attacker.getObjectByName('rookCrown');
    const cannon = props._cannon;
    const shell = props._shell;

    if (p < 0.36) {
      // Rook rumbles into firing position & top battlements lift open!
      const t = p / 0.36;
      attacker.position.lerpVectors(start, standPos, easeOutCubic(t));
      attacker.position.y = BOARD_Y;
      if (crown) {
        crown.position.y = 0.94 + easeOutCubic(t) * 0.38;
        crown.rotation.y = t * Math.PI;
      }
      cannon.scale.setScalar(0.01 + easeOutBack(t) * 0.95);
    } else if (p < 0.56) {
      // FIRE SOLID 3D CANNONBALL WITH TURRET RECOIL!
      const t = (p - 0.36) / 0.2;
      const recoil = Math.exp(-t * 8) * 0.35;
      attacker.position.copy(standPos).addScaledVector(dir, -recoil);
      attacker.rotation.x = -recoil * 0.4;

      const muzzle = standPos.clone().add(new THREE.Vector3(0, 0.88, 0)).addScaledVector(dir, 0.72);
      const impactPt = target.clone().add(new THREE.Vector3(0, 0.55, 0));
      shell.visible = true;
      shell.position.lerpVectors(muzzle, impactPt, easeInOutCubic(t));

      once('rFire', () => {
        this.shakePower = 0.14;
        flashLight(0xf97316, 7);
        this.spawnShockRing3D(standPos, 0x38bdf8, 1.2, 0.35);
      });
    } else if (p < 0.74) {
      // HEAVY PHYSICAL IMPACT & SHATTER!
      const t = (p - 0.56) / 0.18;
      shell.visible = false;
      attacker.rotation.x = 0;

      once('rBoom', () => {
        this.shakePower = 0.32;
        flashLight(0xfbbf24, 11);
        this.spawnShockRing3D(target, 0xf97316, 2.6, 0.55);
        this.spawnShatter3D(target, victimColor, dir, { count: 22, speed: 6.2 });
      });

      victim.position.copy(target).addScaledVector(dir, t * 1.9);
      victim.position.y = BOARD_Y + Math.sin(t * Math.PI * 0.8) * 1.15;
      victim.rotation.set(-t * 3.1, yawToTarget + Math.PI, t * 1.8);
      victim.scale.setScalar(Math.max(0.001, 1 - t * 1.3));
    } else {
      const t = (p - 0.74) / 0.26;
      victim.visible = false;
      if (crown) crown.position.y = 1.32 - easeOutCubic(t) * 0.38;
      cannon.scale.setScalar(Math.max(0.001, 1 - t * 2.4));
      attacker.position.lerpVectors(standPos, target, easeOutCubic(t));
      attacker.position.y = BOARD_Y;
    }
  }

  // -------------------------------------------------------------------------
  // 3. BISHOP 3D — Arcane Levitation & 4 Rising 3D Crystal Obelisks Crush!
  // -------------------------------------------------------------------------
  _duelBishop3D(p, { attacker, victim, start, target, standPos, dir, yawToTarget, victimColor, props, once, flashLight }) {
    if (!props._crystals) {
      props._crystals = [];
      for (let i = 0; i < 4; i++) {
        const ob = createWeapon3D('crystalObelisk', this.materials);
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        ob.position.set(target.x + Math.cos(a) * 1.05, -1.7, target.z + Math.sin(a) * 1.05);
        ob.userData.ang = a;
        this.fxGroup.add(ob);
        props.push(ob);
        props._crystals.push(ob);
      }
    }

    const crystals = props._crystals;

    if (p < 0.38) {
      // Bishop levitates; 4 translucent 3D crystal obelisks erupt out of the marble!
      const t = p / 0.38;
      const ease = easeOutCubic(t);
      attacker.position.lerpVectors(start, standPos, ease);
      attacker.position.y = BOARD_Y + ease * 0.85;
      attacker.rotation.y = yawToTarget + t * Math.PI * 2;

      crystals.forEach((ob) => {
        ob.position.y = -1.6 + ease * 1.67;
      });
      once('bRise', () => {
        flashLight(0x38bdf8, 4.5);
        this.spawnShockRing3D(target, 0x38bdf8, 1.8, 0.55);
      });
    } else if (p < 0.62) {
      // Crystal prism cage rotates & tilts inward lifting the victim helplessly off the board!
      const t = (p - 0.38) / 0.24;
      const ease = easeInOutCubic(t);
      attacker.position.y = BOARD_Y + 0.85 + Math.sin(t * Math.PI) * 0.25;

      crystals.forEach((ob) => {
        const a = ob.userData.ang + t * 1.4;
        const rad = 1.05 - ease * 0.55;
        ob.position.x = target.x + Math.cos(a) * rad;
        ob.position.z = target.z + Math.sin(a) * rad;
        ob.lookAt(target.x, BOARD_Y + 1.1, target.z);
      });

      victim.position.y = BOARD_Y + ease * 0.95;
      victim.rotation.y = yawToTarget + Math.PI + t * 4.5;
      victim.rotation.z = Math.sin(t * 20) * 0.14;
    } else if (p < 0.76) {
      // CRUSH & PRISMATIC SHATTER IN MID-AIR!
      const t = (p - 0.62) / 0.14;
      once('bShatter', () => {
        this.shakePower = 0.26;
        flashLight(0xc084fc, 10);
        this.spawnShockRing3D(target, 0xa855f7, 2.5, 0.52);
        this.spawnShatter3D(target.clone().add(new THREE.Vector3(0, 0.75, 0)), victimColor, dir, { count: 24, crystal: true, speed: 5.2 });
      });
      crystals.forEach((ob) => { ob.visible = false; });
      victim.scale.setScalar(Math.max(0.001, 1 - t * 1.5));
    } else {
      const t = (p - 0.76) / 0.24;
      victim.visible = false;
      attacker.position.lerpVectors(standPos, target, easeOutCubic(t));
      attacker.position.y = BOARD_Y + (1 - easeOutCubic(t)) * 0.85;
      attacker.rotation.set(0, yawToTarget, 0);
    }
  }

  // -------------------------------------------------------------------------
  // 4. QUEEN 3D — 6 Floating 3D Crescent Blades & 3-Hit Aerial Waltz!
  // -------------------------------------------------------------------------
  _duelQueen3D(p, { attacker, victim, target, standPos, dir, yawToTarget, victimColor, props, once, flashLight }) {
    if (!props._blades) {
      props._blades = [];
      for (let i = 0; i < 6; i++) {
        const b = createWeapon3D('blade', this.materials);
        this.fxGroup.add(b);
        props.push(b);
        props._blades.push(b);
      }
    }

    const blades = props._blades;

    if (p < 0.56) {
      // Queen orbits rapidly in mid-air while 6 gleaming 3D blades fan & strike!
      const t = p / 0.56;
      const orbAng = yawToTarget + Math.PI + t * Math.PI * 3.2;
      const orbRad = 1.65;
      attacker.position.set(
        target.x + Math.sin(orbAng) * orbRad,
        BOARD_Y + 0.55 + Math.sin(t * Math.PI * 2) * 0.2,
        target.z + Math.cos(orbAng) * orbRad
      );
      attacker.lookAt(target.x, BOARD_Y + 0.6, target.z);

      // 6 blades form a menacing spinning halo around the victim
      blades.forEach((b, i) => {
        const a = (i / 6) * Math.PI * 2 + t * 5.2;
        const r = 1.45 - Math.sin(t * Math.PI * 3) * 0.25;
        b.position.set(target.x + Math.cos(a) * r, BOARD_Y + 0.85 + Math.sin(a * 2) * 0.2, target.z + Math.sin(a) * r);
        b.lookAt(target.x, BOARD_Y + 0.55, target.z);
        b.rotateX(Math.PI / 2);
      });

      // Physical staggers on pass 1 and pass 2
      if (t > 0.34) {
        once('qHit1', () => {
          this.shakePower = 0.1;
          flashLight(0xf472b6, 5);
          this.spawnShockRing3D(target, 0xf472b6, 1.3, 0.3);
        });
        victim.rotation.z = Math.sin(t * 26) * 0.28;
      }
      if (t > 0.68) {
        once('qHit2', () => {
          this.shakePower = 0.14;
          flashLight(0xfde68a, 6);
          this.spawnShockRing3D(target, 0xfde68a, 1.6, 0.3);
        });
      }
    } else if (p < 0.76) {
      // ALL 6 BLADES CONVERGE SIMULTANEOUSLY!
      const t = (p - 0.56) / 0.2;
      const ease = easeOutCubic(t);
      attacker.position.lerp(standPos.clone().add(new THREE.Vector3(0, 0.65, 0)), 0.25);

      blades.forEach((b, i) => {
        const a = (i / 6) * Math.PI * 2 + 5.2;
        const r = 1.45 * (1 - ease * 1.1);
        b.position.set(target.x + Math.cos(a) * r, BOARD_Y + 0.7, target.z + Math.sin(a) * r);
        b.scale.setScalar(Math.max(0.001, 1 - t * 0.9));
      });

      once('qFinal', () => {
        this.shakePower = 0.28;
        flashLight(0xe879f9, 10);
        this.spawnShockRing3D(target, 0xe879f9, 2.6, 0.52);
        this.spawnShatter3D(target, victimColor, dir, { count: 22, speed: 5.8 });
      });

      victim.position.y = BOARD_Y + ease * 0.55;
      victim.rotation.x = ease * 1.8;
      victim.scale.setScalar(Math.max(0.001, 1 - ease * 1.35));
    } else {
      const t = (p - 0.76) / 0.24;
      victim.visible = false;
      blades.forEach((b) => { b.visible = false; });
      attacker.position.lerpVectors(standPos.clone().add(new THREE.Vector3(0, 0.65, 0)), target, easeOutCubic(t));
      attacker.position.y = BOARD_Y + (1 - easeOutCubic(t)) * 0.65;
      attacker.rotation.set(0, yawToTarget, 0);
    }
  }

  // -------------------------------------------------------------------------
  // 5. KING 3D — Colossal Forged 3D Greatsword Overhead Execution Cleave!
  // -------------------------------------------------------------------------
  _duelKing3D(p, { attacker, victim, start, target, standPos, dir, yawToTarget, victimColor, props, once, flashLight }) {
    if (!props._sword) {
      const sword = createWeapon3D('greatsword', this.materials);
      sword.position.set(0.45, 0.65, 0.2);
      sword.scale.setScalar(0.01);
      attacker.add(sword);
      props._sword = sword;
    }
    const sword = props._sword;

    if (p < 0.44) {
      // Regal march face-to-face + hoisting giant 3D greatsword high overhead
      const t = p / 0.44;
      const ease = easeOutCubic(t);
      attacker.position.lerpVectors(start, standPos, ease);
      sword.scale.setScalar(0.01 + ease * 1.0);
      sword.rotation.x = -0.55 * ease; // pulled back overhead
      attacker.rotation.x = -0.14 * ease;
      victim.rotation.x = -0.12 * ease;
    } else if (p < 0.64) {
      // THUNDEROUS OVERHEAD CLEAVE!
      const t = (p - 0.44) / 0.2;
      const ease = t * t;
      sword.rotation.x = -0.55 + ease * 2.15; // slams down past horizontal!
      attacker.rotation.x = -0.14 + ease * 0.34;

      if (t > 0.55) {
        once('kCleave', () => {
          this.shakePower = 0.32;
          flashLight(0xfbbf24, 11);
          this.spawnShockRing3D(target, 0xfbbf24, 2.7, 0.58);
          this.spawnShatter3D(target, victimColor, dir, { count: 20, speed: 5.0 });
        });
        const squash = clamp((t - 0.55) / 0.45, 0, 1);
        victim.scale.set(1 + squash * 0.35, Math.max(0.05, 1 - squash * 0.95), 1 + squash * 0.35);
      }
    } else {
      const t = (p - 0.64) / 0.36;
      victim.visible = false;
      sword.scale.setScalar(Math.max(0.001, 1 - t * 2.2));
      attacker.position.lerpVectors(standPos, target, easeOutCubic(t));
      attacker.rotation.set(0.2 * (1 - t), yawToTarget, 0);
    }
  }

  // -------------------------------------------------------------------------
  // 6. PAWN 3D — Vanguard Shield Bash & Heroic Spear Vault!
  // -------------------------------------------------------------------------
  _duelPawn3D(p, { attacker, victim, start, target, standPos, dir, yawToTarget, victimColor, props, once, flashLight }) {
    if (!props._gear) {
      const gear = createWeapon3D('shieldSpear', this.materials);
      gear.scale.setScalar(0.01);
      attacker.add(gear);
      props._gear = gear;
    }
    const gear = props._gear;

    if (p < 0.34) {
      // Low brave sprint + shield bash staggering the victim!
      const t = p / 0.34;
      const ease = easeOutCubic(t);
      attacker.position.lerpVectors(start, standPos, ease);
      gear.scale.setScalar(0.01 + ease * 0.98);
      attacker.rotation.x = 0.25 * ease;

      if (t > 0.78) {
        once('pBash', () => {
          this.shakePower = 0.12;
          flashLight(0x34d399, 5);
          this.spawnShockRing3D(target, 0x34d399, 1.3, 0.32);
        });
        victim.rotation.x = -0.52 * ((t - 0.78) / 0.22);
      }
    } else if (p < 0.62) {
      // Heroic 3D vault + spear thrust sending victim spinning end-over-end!
      const t = (p - 0.34) / 0.28;
      const ease = easeOutCubic(t);
      attacker.position.lerpVectors(standPos, target, ease);
      attacker.position.y = BOARD_Y + Math.sin(t * Math.PI) * 1.15;
      attacker.rotation.x = 0.35 - t * 0.5;

      if (t > 0.35) {
        once('pStab', () => {
          this.shakePower = 0.22;
          flashLight(0x34d399, 8.5);
          this.spawnShockRing3D(target, 0x34d399, 2.1, 0.48);
          this.spawnShatter3D(target, victimColor, dir, { count: 16, speed: 5.4 });
        });
        const vt = (t - 0.35) / 0.65;
        victim.position.copy(target).addScaledVector(dir, vt * 1.7);
        victim.position.y = BOARD_Y + Math.sin(vt * Math.PI * 0.75) * 1.2;
        victim.rotation.set(-vt * 3.8, yawToTarget + Math.PI, vt * 1.5);
        victim.scale.setScalar(Math.max(0.001, 1 - vt * 1.25));
      }
    } else {
      const t = (p - 0.62) / 0.38;
      victim.visible = false;
      attacker.position.copy(target);
      attacker.position.y = BOARD_Y;
      attacker.rotation.set(0, yawToTarget, 0);
      gear.scale.setScalar(Math.max(0.001, 1 - t * 2.5));
    }
  }

  // -------------------------------------------------------------------------
  // Main 60FPS Render Loop (Camera Lerp, Gravity Debris Bounce, Breathing Hover)
  // -------------------------------------------------------------------------
  _startLoop() {
    let last = performance.now();
    const tick = (now) => {
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      // Smooth camera flight
      if (this.cameraLerp) {
        const cl = this.cameraLerp;
        const p = clamp((now - cl.start) / cl.duration, 0, 1);
        const ease = easeInOutCubic(p);
        this.camera.position.lerpVectors(cl.fromPos, cl.toPos, ease);
        this.controls.target.lerpVectors(cl.fromTarget, cl.toTarget, ease);
        if (p >= 1) this.cameraLerp = null;
      }

      // Camera impact shake decay
      if (this.shakePower > 0.004) {
        this.camera.position.x += (Math.random() - 0.5) * this.shakePower;
        this.camera.position.y += (Math.random() - 0.5) * this.shakePower * 0.7;
        this.shakePower *= Math.pow(0.02, dt);
      } else {
        this.shakePower = 0;
      }

      // Combat light decay
      if (this.combatLight.intensity > 0.05) {
        this.combatLight.intensity *= Math.pow(0.08, dt);
      }

      // Selected piece gentle 3D levitation & pulse highlights
      if (!this.busy) {
        for (const [sq, grp] of this.piecesBySq.entries()) {
          const targetY = sq === this.selectedSq ? BOARD_Y + 0.24 + Math.sin(now * 0.006) * 0.045 : BOARD_Y;
          grp.position.y += (targetY - grp.position.y) * Math.min(1, dt * 14);
        }
      }

      for (const h of this.highlightMeshes) {
        if (h.userData.pulse) {
          const s = 1 + Math.sin(now * 0.008) * 0.08;
          h.scale.set(s, s, 1);
        }
      }

      // Real 3D gravity + floor bounce physics for shattered debris chunks!
      for (let i = this.debris.length - 1; i >= 0; i--) {
        const d = this.debris[i];
        d.life += dt;
        if (d.life >= d.maxLife) {
          this.fxGroup.remove(d.mesh);
          this.debris.splice(i, 1);
          continue;
        }
        d.vel.y -= 16.5 * dt; // Gravity
        d.mesh.position.addScaledVector(d.vel, dt);
        d.mesh.rotation.x += d.rotVel.x * dt;
        d.mesh.rotation.y += d.rotVel.y * dt;
        d.mesh.rotation.z += d.rotVel.z * dt;

        // Bounce physically off the 3D marble board surface!
        if (d.mesh.position.y < BOARD_Y + 0.06) {
          d.mesh.position.y = BOARD_Y + 0.06;
          d.vel.y = Math.abs(d.vel.y) * 0.46;
          d.vel.x *= 0.76;
          d.vel.z *= 0.76;
          d.rotVel.multiplyScalar(0.75);
        }

        // Smooth shrink-out in final 35% of life
        const remain = 1 - d.life / d.maxLife;
        if (remain < 0.35) {
          d.mesh.scale.setScalar(d.baseScale * (remain / 0.35));
        }
      }

      // Expanding 3D ground shockwave rings
      for (let i = this.shockRings.length - 1; i >= 0; i--) {
        const sr = this.shockRings[i];
        sr.life += dt;
        const p = sr.life / sr.maxLife;
        if (p >= 1) {
          this.fxGroup.remove(sr.mesh);
          sr.mesh.geometry.dispose();
          sr.mesh.material.dispose();
          this.shockRings.splice(i, 1);
          continue;
        }
        const s = 1 + easeOutCubic(p) * (sr.maxRadius / 0.25);
        sr.mesh.scale.set(s, s, 1);
        sr.mesh.material.opacity = (1 - p) * 0.85;
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(tick);
  }
}
