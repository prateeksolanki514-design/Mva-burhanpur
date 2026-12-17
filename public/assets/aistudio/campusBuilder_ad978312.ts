import * as THREE from 'three';
import { createCampusTextures } from './campusTextures';

export type CampusCameraAngleId =
  | 'overview'
  | 'satellite'
  | 'main-block'
  | 'petals-mantra'
  | 'udaan-ground'
  | 'dome'
  | 'white-house'
  | 'passion-divine'
  | 'josh-studio'
  | 'vision-vista';

export interface CampusHotspot {
  id: CampusCameraAngleId;
  title: string;
  subtitle: string;
}

export interface BuiltCampusScene {
  root: THREE.Group;
  palmCrowns: THREE.Group[];
  flagMesh: THREE.Mesh;
  flagRestPos: Float32Array;
  movingBus: THREE.Group;
  busCurve: THREE.CatmullRomCurve3;
  clouds: THREE.Group[];
  waterSurfaces: THREE.Mesh[];
  orbitalRings: THREE.Mesh[];
  floatingOrbs: THREE.Mesh[];
  windowMaterials: THREE.MeshPhysicalMaterial[];
  lampBulbs: THREE.MeshStandardMaterial[];
  domeFloodLights: THREE.PointLight[];
  headlineSprites: THREE.Sprite[];
  interactiveTargets: THREE.Object3D[];
  dispose: () => void;
}

class ResourceTracker {
  geos: THREE.BufferGeometry[] = [];
  mats: THREE.Material[] = [];
  texs: THREE.Texture[] = [];

  geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }
  mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }
  tex<T extends THREE.Texture>(t: T): T {
    this.texs.push(t);
    return t;
  }
  dispose() {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.texs.forEach((t) => t.dispose());
  }
}

function tagHotspot(obj: THREE.Object3D, hotspot: CampusHotspot, targets: THREE.Object3D[]) {
  obj.userData.hotspot = hotspot;
  obj.traverse((child) => {
    child.layers.enable(1);
    child.userData.hotspot = hotspot;
  });
  targets.push(obj);
}

type MapPinCategory = 'academic' | 'hostel' | 'sports' | 'monument' | 'dining' | 'park';

function createMapHeadlineSprite(
  tracker: ResourceTracker,
  maxAniso: number,
  opts: {
    name: string;
    subtitle?: string;
    category: MapPinCategory;
    hotspot?: CampusHotspot;
  }
): THREE.Sprite {
  const { name, subtitle, category, hotspot } = opts;
  const w = 768;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const badgePalette: Record<MapPinCategory, { bg: string; border: string; sub: string }> = {
    academic: { bg: '#2563EB', border: '#60A5FA', sub: '#BAE6FD' },
    hostel: { bg: '#7C3AED', border: '#A78BFA', sub: '#DDD6FE' },
    sports: { bg: '#16A34A', border: '#4ADE80', sub: '#BBF7D0' },
    monument: { bg: '#D97706', border: '#FBBF24', sub: '#FDE68A' },
    dining: { bg: '#EA580C', border: '#FB923C', sub: '#FED7AA' },
    park: { bg: '#0D9488', border: '#2DD4BF', sub: '#99F6E4' },
  };
  const pal = badgePalette[category];

  ctx.clearRect(0, 0, w, h);

  // Measure title + subtitle to center a tight, balanced map label card
  ctx.font = '700 35px "Inter", "Segoe UI", system-ui, sans-serif';
  const titleMetrics = ctx.measureText(name);
  let subWidth = 0;
  if (subtitle) {
    ctx.font = '600 22px "Inter", "Segoe UI", system-ui, sans-serif';
    subWidth = ctx.measureText(subtitle).width;
  }

  const iconColW = 68;
  const padX = 28;
  const textW = Math.max(titleMetrics.width, subWidth);
  const cardW = Math.min(w - 24, Math.max(250, iconColW + textW + padX * 2));
  const cardH = subtitle ? 104 : 78;
  const cardX = (w - cardW) / 2;
  const cardY = 18;
  const r = 24;

  // Soft outer glow & drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.72)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = 'rgba(8, 22, 62, 0.92)';
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, r);
  ctx.fill();
  ctx.restore();

  // Crisp luminous border
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, r);
  ctx.stroke();

  // Left circular map-pin emblem (matching Google Maps pin badges)
  const badgeCx = cardX + 44;
  const badgeCy = cardY + cardH / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(badgeCx, badgeCy, 25, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal.bg;
  ctx.beginPath();
  ctx.arc(badgeCx, badgeCy, 21, 0, Math.PI * 2);
  ctx.fill();

  // Crisp vector glyph inside map pin badge
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (category === 'academic') {
    ctx.beginPath();
    ctx.moveTo(badgeCx, badgeCy - 10);
    ctx.lineTo(badgeCx + 12, badgeCy - 4);
    ctx.lineTo(badgeCx, badgeCy + 2);
    ctx.lineTo(badgeCx - 12, badgeCy - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(badgeCx - 6, badgeCy + 2, 12, 6);
  } else if (category === 'sports') {
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(badgeCx - 7, badgeCy);
    ctx.lineTo(badgeCx + 7, badgeCy);
    ctx.moveTo(badgeCx, badgeCy - 7);
    ctx.lineTo(badgeCx, badgeCy + 7);
    ctx.stroke();
  } else if (category === 'monument') {
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy - 1, 8, Math.PI, 0);
    ctx.lineTo(badgeCx + 9, badgeCy + 9);
    ctx.lineTo(badgeCx - 9, badgeCy + 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(badgeCx - 1.5, badgeCy - 12, 3, 5);
  } else if (category === 'hostel') {
    ctx.fillRect(badgeCx - 9, badgeCy - 6, 18, 14);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(badgeCx - 5, badgeCy - 2, 4, 4);
    ctx.fillRect(badgeCx + 1, badgeCy - 2, 4, 4);
    ctx.fillStyle = '#FFFFFF';
  } else {
    ctx.beginPath();
    ctx.moveTo(badgeCx, badgeCy - 10);
    ctx.lineTo(badgeCx + 9, badgeCy + 6);
    ctx.lineTo(badgeCx - 9, badgeCy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(badgeCx - 2, badgeCy + 6, 4, 4);
  }

  // Building headline text
  const textX = cardX + 82;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 35px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
  const titleY = subtitle ? cardY + cardH * 0.37 : cardY + cardH * 0.51;
  ctx.strokeText(name, textX, titleY);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(name, textX, titleY);

  if (subtitle) {
    ctx.font = '600 22px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = pal.sub;
    ctx.fillText(subtitle, textX, cardY + cardH * 0.72);
  }

  // Pointer stem & pin tip descending straight toward building roof
  const stemTop = cardY + cardH;
  const stemBot = h - 18;
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w / 2, stemTop);
  ctx.lineTo(w / 2, stemBot);
  ctx.stroke();

  ctx.fillStyle = pal.border;
  ctx.beginPath();
  ctx.arc(w / 2, stemBot, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(w / 2, stemBot, 3.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = tracker.tex(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;

  const mat = tracker.mat(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    })
  );
  const sprite = new THREE.Sprite(mat);
  sprite.center.set(0.5, 0.05);
  sprite.renderOrder = 14;
  if (hotspot) {
    sprite.layers.enable(1);
    sprite.userData.hotspot = hotspot;
  }
  return sprite;
}

/**
 * Helper to project local coordinates inside a rotated campus grid frame (y rotation = ry)
 * In Three.js: rotating (lx, 0, lz) by ry gives:
 *   x = originX + lx * cos(ry) + lz * sin(ry)
 *   z = originZ - lx * sin(ry) + lz * cos(ry)
 */
function frameToWorld(
  originX: number,
  originZ: number,
  ry: number,
  lx: number,
  lz: number
): [number, number] {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return [originX + lx * c + lz * s, originZ - lx * s + lz * c];
}

function addWindowFacade(
  parent: THREE.Group,
  tracker: ResourceTracker,
  windowMat: THREE.Material,
  pillarMat: THREE.Material,
  opts: {
    faceWidth: number;
    floors: number;
    bays: number;
    floorHeight: number;
    startY: number;
    zOffset: number;
    rotY?: number;
    xOffset?: number;
    ledgeMat?: THREE.Material;
    bayPadding?: number;
  }
) {
  const {
    faceWidth,
    floors,
    bays,
    floorHeight,
    startY,
    zOffset,
    rotY = 0,
    xOffset = 0,
    ledgeMat,
    bayPadding = 0.35,
  } = opts;
  const g = new THREE.Group();
  g.position.set(xOffset, 0, zOffset);
  g.rotation.y = rotY;
  const usableW = faceWidth - bayPadding * 2;
  const bayW = usableW / bays;
  const winW = bayW * 0.64;
  const winH = floorHeight * 0.54;
  const winGeo = tracker.geo(new THREE.BoxGeometry(winW, winH, 0.08));
  const sillGeo = tracker.geo(new THREE.BoxGeometry(winW + 0.14, 0.09, 0.16));
  const pilasterGeo = tracker.geo(new THREE.BoxGeometry(bayW * 0.24, floors * floorHeight, 0.18));

  for (let b = 0; b <= bays; b++) {
    const px = -usableW / 2 + b * bayW;
    const pil = new THREE.Mesh(pilasterGeo, pillarMat);
    pil.position.set(px, startY + (floors * floorHeight) / 2, 0.04);
    pil.castShadow = true;
    pil.receiveShadow = true;
    g.add(pil);
  }

  for (let f = 0; f < floors; f++) {
    const wy = startY + f * floorHeight + floorHeight * 0.54;
    if (ledgeMat) {
      const ledge = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(faceWidth + 0.22, 0.18, 0.32)), ledgeMat);
      ledge.position.set(0, startY + f * floorHeight + 0.08, 0.14);
      ledge.castShadow = true;
      ledge.receiveShadow = true;
      g.add(ledge);
    }
    for (let b = 0; b < bays; b++) {
      const wx = -usableW / 2 + (b + 0.5) * bayW;
      const win = new THREE.Mesh(winGeo, windowMat);
      win.position.set(wx, wy, 0.02);
      g.add(win);
      const sill = new THREE.Mesh(sillGeo, pillarMat);
      sill.position.set(wx, wy - winH * 0.52, 0.06);
      g.add(sill);
    }
  }
  parent.add(g);
}

export function buildCampusScene(maxAniso: number): BuiltCampusScene {
  const tracker = new ResourceTracker();
  const root = new THREE.Group();
  const palmCrowns: THREE.Group[] = [];
  const windowMaterials: THREE.MeshPhysicalMaterial[] = [];
  const lampBulbs: THREE.MeshStandardMaterial[] = [];
  const domeFloodLights: THREE.PointLight[] = [];
  const clouds: THREE.Group[] = [];
  const waterSurfaces: THREE.Mesh[] = [];
  const orbitalRings: THREE.Mesh[] = [];
  const floatingOrbs: THREE.Mesh[] = [];
  const headlineSprites: THREE.Sprite[] = [];
  const interactiveTargets: THREE.Object3D[] = [];

  const addBuildingHeadline = (
    parent: THREE.Object3D,
    lx: number,
    ly: number,
    lz: number,
    opts: {
      name: string;
      subtitle?: string;
      category: MapPinCategory;
      hotspot?: CampusHotspot;
    }
  ) => {
    const sprite = createMapHeadlineSprite(tracker, maxAniso, opts);
    sprite.position.set(lx, ly, lz);
    sprite.scale.set(9.2, 2.3, 1);
    parent.add(sprite);
    headlineSprites.push(sprite);
    if (opts.hotspot) {
      interactiveTargets.push(sprite);
    }
  };

  const textures = createCampusTextures((t) => tracker.tex(t), maxAniso);

  const glassWinMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0x164e63,
      emissive: 0xffc66d,
      emissiveIntensity: 0,
      roughness: 0.1,
      metalness: 0.25,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    })
  );
  windowMaterials.push(glassWinMat);

  const stuccoMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f1e6,
      roughness: 0.84,
      roughnessMap: textures.stuccoRoughness,
      metalness: 0.02,
    })
  );
  const warmStoneMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0xdfd8c8, roughness: 0.85 }));
  const plinthMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0xd9d2c3, roughness: 0.86, metalness: 0.02 }));
  const ledgeMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0x67c796, roughness: 0.56, metalness: 0.05 }));
  const roofMat = tracker.mat(
    new THREE.MeshStandardMaterial({ map: textures.metalRoofColor, color: 0xf8f6ec, roughness: 0.42, metalness: 0.12 })
  );
  const darkRoofTrimMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.35 }));
  const porticoMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.78, metalness: 0.08 }));
  const terraMat = tracker.mat(new THREE.MeshStandardMaterial({ map: textures.terracottaTile, color: 0xb97a66, roughness: 0.7 }));
  const solarMat = tracker.mat(new THREE.MeshStandardMaterial({ map: textures.solarPanelColor, roughness: 0.22, metalness: 0.55 }));
  const skylightMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      map: textures.skylightGridColor,
      roughness: 0.18,
      metalness: 0.15,
      clearcoat: 0.8,
    })
  );
  const lawnMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0x3b6f36, roughness: 0.9, metalness: 0 }));

  // =========================================================================
  // 1. SCULPTED FLOATING CIRCULAR CAMPUS ISLAND (Centered at [1.5, 0, -3.0], R = 54.5)
  // =========================================================================
  const islandCx = 1.5;
  const islandCz = -3.0;
  const islandRadius = 54.5;

  const ground = new THREE.Mesh(
    tracker.geo(new THREE.CircleGeometry(islandRadius, 96)),
    tracker.mat(new THREE.MeshStandardMaterial({ map: textures.landscapeColor, roughness: 0.92, metalness: 0 }))
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(islandCx, 0, islandCz);
  ground.receiveShadow = true;
  root.add(ground);

  const islandBase = new THREE.Mesh(
    tracker.geo(new THREE.CylinderGeometry(islandRadius + 0.15, islandRadius - 6.0, 3.2, 72)),
    tracker.mat(
      new THREE.MeshStandardMaterial({
        color: 0x071436,
        roughness: 0.35,
        metalness: 0.72,
      })
    )
  );
  islandBase.position.set(islandCx, -1.62, islandCz);
  islandBase.receiveShadow = true;
  root.add(islandBase);

  const rimGlowRing = new THREE.Mesh(
    tracker.geo(new THREE.TorusGeometry(islandRadius + 0.35, 0.28, 14, 128)),
    tracker.mat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.85,
        roughness: 0.2,
        metalness: 0.5,
      })
    )
  );
  rimGlowRing.rotation.x = Math.PI / 2;
  rimGlowRing.position.set(islandCx, -0.06, islandCz);
  root.add(rimGlowRing);
  orbitalRings.push(rimGlowRing);

  const goldOrbitRing = new THREE.Mesh(
    tracker.geo(new THREE.TorusGeometry(islandRadius + 3.8, 0.18, 12, 128)),
    tracker.mat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        roughness: 0.25,
        metalness: 0.6,
        transparent: true,
        opacity: 0.9,
      })
    )
  );
  goldOrbitRing.rotation.set(Math.PI / 2 + 0.055, 0.14, 0);
  goldOrbitRing.position.set(islandCx, -0.8, islandCz);
  root.add(goldOrbitRing);
  orbitalRings.push(goldOrbitRing);

  const outerBlueOrbitRing = new THREE.Mesh(
    tracker.geo(new THREE.TorusGeometry(islandRadius + 6.8, 0.14, 12, 128)),
    tracker.mat(
      new THREE.MeshStandardMaterial({
        color: 0x60a5fa,
        emissive: 0x2563eb,
        emissiveIntensity: 1.65,
        roughness: 0.2,
        metalness: 0.5,
        transparent: true,
        opacity: 0.78,
      })
    )
  );
  outerBlueOrbitRing.rotation.set(Math.PI / 2 - 0.045, -0.1, 0);
  outerBlueOrbitRing.position.set(islandCx, -1.2, islandCz);
  root.add(outerBlueOrbitRing);
  orbitalRings.push(outerBlueOrbitRing);

  const orbGeo = tracker.geo(new THREE.SphereGeometry(1.18, 24, 18));
  const orbMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1d4ed8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.75,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    })
  );
  const orbConfigs = [
    { angle: 0.35, radius: 56.5, y: 3.6, scale: 0.85 },
    { angle: 1.45, radius: 59.0, y: 7.4, scale: 0.72 },
    { angle: 2.65, radius: 57.0, y: 2.2, scale: 0.95 },
    { angle: 3.85, radius: 55.5, y: 5.5, scale: 0.68 },
    { angle: 5.15, radius: 58.5, y: -1.3, scale: 1.1 },
  ];
  orbConfigs.forEach((cfg) => {
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.scale.setScalar(cfg.scale);
    orb.position.set(
      islandCx + Math.cos(cfg.angle) * cfg.radius,
      cfg.y,
      islandCz + Math.sin(cfg.angle) * cfg.radius
    );
    orb.userData.orbitAngle = cfg.angle;
    orb.userData.orbitRadius = cfg.radius;
    orb.userData.baseY = cfg.y;
    orb.userData.islandCx = islandCx;
    orb.userData.islandCz = islandCz;
    root.add(orb);
    floatingOrbs.push(orb);
  });

  // =========================================================================
  // UNIFIED CAMPUS FRAMES (Systematically non-overlapping zones)
  // South-West Campus Frame (Main Block, Park, Petals, Mantra, Swad, Taj):
  //   Origin SW = (16.5, 19.5), rotation.y = SW_RY (-0.18 rad)
  // North-East Boulevard Frame (Road B, Passion, Divine, Studio, Red Ground, Josh):
  //   Origin NE = (10.5, -13.5), rotation.y = NE_RY (+0.36 rad)
  // =========================================================================
  const SW_OX = 16.5;
  const SW_OZ = 19.5;
  const SW_RY = -0.18;

  const NE_OX = 10.5;
  const NE_OZ = -13.5;
  const NE_RY = 0.36;

  // =========================================================================
  // 2. PAVED TERRACOTTA BRICK COURTYARDS & PARKING APRONS
  // =========================================================================
  const plazaMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      map: textures.paverColor,
      bumpMap: textures.paverBump,
      bumpScale: 0.03,
      roughness: 0.82,
      metalness: 0.02,
    })
  );

  // South Arrival Parking Plaza + Pedestrian Courtyard between Central Park & Mantra/Petals
  const swPlazaGroup = new THREE.Group();
  swPlazaGroup.position.set(SW_OX, 0.03, SW_OZ);
  swPlazaGroup.rotation.y = SW_RY;

  // Walkway plaza between Central Park (lx=-15.8) and Vision Petals/Mantra (lz in [-11.4, +13.0], clear of White House)
  const midCourtyard = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(10.4, 0.04, 24.4)), plazaMat);
  midCourtyard.position.set(-22.2, 0, 0.8);
  midCourtyard.receiveShadow = true;
  swPlazaGroup.add(midCourtyard);

  // Wide South Car-Parking Plaza strictly south of Petals, Central Park & Main Block (lz in [+12.0, +21.5])
  const southCarPlaza = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(36.0, 0.04, 9.5)), plazaMat);
  southCarPlaza.position.set(-19.5, 0, 16.8);
  southCarPlaza.receiveShadow = true;
  swPlazaGroup.add(southCarPlaza);

  // Udaan Courtyard Parking Apron (lx in [-43.0, -25.0], lz in [-32.5, -20.5])
  const udaanCarPlaza = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(17.5, 0.04, 11.8)), plazaMat);
  udaanCarPlaza.position.set(-34.0, 0, -26.5);
  udaanCarPlaza.receiveShadow = true;
  swPlazaGroup.add(udaanCarPlaza);
  root.add(swPlazaGroup);

  // =========================================================================
  // 3. SYSTEMATIC NON-OVERLAPPING ASPHALT ROAD NETWORK (Strictly Between Parcels!)
  // =========================================================================
  const roadMat = tracker.mat(
    new THREE.MeshStandardMaterial({ map: textures.roadAsphalt, roughness: 0.86, metalness: 0.02 })
  );
  const curbMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 }));

  const addRoadSegment = (x1: number, z1: number, x2: number, z2: number, width: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const angle = Math.atan2(dx, dz);
    const rg = new THREE.Group();
    rg.position.set((x1 + x2) / 2, 0.05, (z1 + z2) / 2);
    rg.rotation.y = angle;

    const curb = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(width + 0.42, 0.05, len)), curbMat);
    curb.receiveShadow = true;
    rg.add(curb);

    const surface = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(width, 0.065, len + 0.1)), roadMat);
    surface.receiveShadow = true;
    rg.add(surface);
    root.add(rg);
  };

  const addRoadRoundabout = (x: number, z: number, radius: number) => {
    const curb = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(radius + 0.22, radius + 0.22, 0.05, 28)), curbMat);
    curb.position.set(x, 0.05, z);
    curb.receiveShadow = true;
    root.add(curb);
    const pad = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(radius, radius, 0.065, 28)), roadMat);
    pad.position.set(x, 0.05, z);
    pad.receiveShadow = true;
    root.add(pad);
  };

  // Key verified road nodes in World Space (zero collision with any building/turf!)
  const [gateX, gateZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -9.8, 24.5);
  const [southHubX, southHubZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -9.8, 12.2);
  const [swMidX, swMidZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -9.8, -11.5);
  const [tajWestX, tajWestZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -9.8, -23.0);
  const [neJuncX, neJuncZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 0.0, 0.0); // (10.5, -13.5)
  const [neEastTurnX, neEastTurnZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 34.5, 0.0);

  // West Courtyard Connector Road (from Central Junction West through clear gap north of Swad Sansad -> Udaan Plaza)
  const [westLinkA_X, westLinkA_Z] = frameToWorld(SW_OX, SW_OZ, SW_RY, -11.5, -24.4);
  const [westLinkB_X, westLinkB_Z] = frameToWorld(SW_OX, SW_OZ, SW_RY, -36.5, -24.4);

  // South Parking Spur (strictly inside southCarPlaza southern edge)
  const [southParkEastX, southParkEastZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -10.0, 15.6);
  const [southParkWestX, southParkWestZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -28.0, 15.6);

  addRoadRoundabout(gateX, gateZ, 2.2);
  addRoadSegment(gateX, gateZ, southHubX, southHubZ, 2.6);
  addRoadRoundabout(southHubX, southHubZ, 2.0);
  addRoadSegment(southHubX, southHubZ, swMidX, swMidZ, 2.6);
  addRoadSegment(swMidX, swMidZ, tajWestX, tajWestZ, 2.6);
  addRoadSegment(tajWestX, tajWestZ, neJuncX, neJuncZ, 2.6);
  addRoadRoundabout(neJuncX, neJuncZ, 2.3);
  addRoadSegment(neJuncX, neJuncZ, neEastTurnX, neEastTurnZ, 2.6);
  addRoadRoundabout(neEastTurnX, neEastTurnZ, 2.5);

  addRoadSegment(neJuncX, neJuncZ, westLinkA_X, westLinkA_Z, 2.2);
  addRoadSegment(westLinkA_X, westLinkA_Z, westLinkB_X, westLinkB_Z, 2.2);
  addRoadSegment(southHubX, southHubZ, southParkEastX, southParkEastZ, 2.2);
  addRoadSegment(southParkEastX, southParkEastZ, southParkWestX, southParkWestZ, 2.2);

  // Continuous closed shuttle route strictly following ONLY asphalt roads & turnarounds!
  const [bMid1X, bMid1Z] = frameToWorld(NE_OX, NE_OZ, NE_RY, 16.0, -0.35);
  const [bTurnNorthX, bTurnNorthZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 34.5, -0.55);
  const [bTurnEastX, bTurnEastZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 35.8, 0.25);
  const [bTurnSouthX, bTurnSouthZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 34.3, 1.05);
  const [bMid2X, bMid2Z] = frameToWorld(NE_OX, NE_OZ, NE_RY, 16.0, 0.45);
  const [swReturnMidX, swReturnMidZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -9.3, -11.5);
  const [tajReturnX, tajReturnZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -9.3, -23.0);
  const [southReturnX, southReturnZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -9.3, 12.2);
  const [gateEastX, gateEastZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -8.8, 24.5);
  const [gateSouthX, gateSouthZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -9.8, 25.6);
  const [gateWestX, gateWestZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -10.8, 24.5);

  const busCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(gateWestX, 0.08, gateWestZ),
      new THREE.Vector3(southHubX, 0.08, southHubZ),
      new THREE.Vector3(swMidX, 0.08, swMidZ),
      new THREE.Vector3(tajWestX, 0.08, tajWestZ),
      new THREE.Vector3(neJuncX, 0.08, neJuncZ),
      new THREE.Vector3(bMid1X, 0.08, bMid1Z),
      new THREE.Vector3(bTurnNorthX, 0.08, bTurnNorthZ),
      new THREE.Vector3(bTurnEastX, 0.08, bTurnEastZ),
      new THREE.Vector3(bTurnSouthX, 0.08, bTurnSouthZ),
      new THREE.Vector3(bMid2X, 0.08, bMid2Z),
      new THREE.Vector3(neJuncX + 0.35, 0.08, neJuncZ + 0.35),
      new THREE.Vector3(tajReturnX, 0.08, tajReturnZ),
      new THREE.Vector3(swReturnMidX, 0.08, swReturnMidZ),
      new THREE.Vector3(southReturnX, 0.08, southReturnZ),
      new THREE.Vector3(gateEastX, 0.08, gateEastZ),
      new THREE.Vector3(gateSouthX, 0.08, gateSouthZ),
    ],
    true
  );

  // =========================================================================
  // ZONE 1: MAIN ACADEMIC BLOCK ("Macro Vision Academy", lx = 0, lz = 0 in SW frame)
  // Footprint: lx in [-7.2, +7.2], lz in [-10.6, +10.6] (strictly East of Road A lx = -9.8!)
  // =========================================================================
  const mainBlock = new THREE.Group();
  mainBlock.position.set(SW_OX, 0, SW_OZ);
  mainBlock.rotation.y = SW_RY;

  const mbBase = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(14.4, 0.28, 21.2)), plinthMat);
  mbBase.position.y = 0.14;
  mbBase.receiveShadow = true;
  mainBlock.add(mbBase);

  const mbArcade = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(12.8, 1.6, 19.6)), porticoMat);
  mbArcade.position.y = 1.04;
  mbArcade.castShadow = true;
  mbArcade.receiveShadow = true;
  mainBlock.add(mbArcade);

  const colGeo = tracker.geo(new THREE.BoxGeometry(0.32, 1.65, 0.32));
  for (let i = 0; i <= 9; i++) {
    const c = new THREE.Mesh(colGeo, stuccoMat);
    c.position.set(-6.55, 1.06, -9.2 + (i / 9) * 18.4);
    c.castShadow = true;
    mainBlock.add(c);
  }

  const mbBody = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(13.6, 6.2, 20.4)), stuccoMat);
  mbBody.position.y = 4.94;
  mbBody.castShadow = true;
  mbBody.receiveShadow = true;
  mainBlock.add(mbBody);

  const mbRoof = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(13.0, 0.48, 19.8)), roofMat);
  mbRoof.position.y = 8.26;
  mbRoof.castShadow = true;
  mbRoof.receiveShadow = true;
  mainBlock.add(mbRoof);

  const westAwning = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.3, 0.18, 11.4)), darkRoofTrimMat);
  westAwning.position.set(-7.3, 6.2, -3.2);
  westAwning.castShadow = true;
  mainBlock.add(westAwning);

  const eastAwning = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.3, 0.18, 13.5)), darkRoofTrimMat);
  eastAwning.position.set(7.3, 6.2, 2.0);
  eastAwning.castShadow = true;
  mainBlock.add(eastAwning);

  const signMat = tracker.mat(
    new THREE.MeshStandardMaterial({ map: textures.signBoardColor, roughness: 0.35, metalness: 0.15 })
  );
  const signBoard = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(0.18, 1.05, 7.0)), signMat);
  signBoard.position.set(-6.92, 2.45, 2.2);
  mainBlock.add(signBoard);

  addWindowFacade(mainBlock, tracker, glassWinMat, stuccoMat, {
    faceWidth: 18.6,
    floors: 4,
    bays: 12,
    floorHeight: 1.48,
    startY: 1.85,
    xOffset: -6.82,
    zOffset: 0,
    rotY: -Math.PI / 2,
    ledgeMat,
  });
  addWindowFacade(mainBlock, tracker, glassWinMat, stuccoMat, {
    faceWidth: 12.6,
    floors: 4,
    bays: 8,
    floorHeight: 1.48,
    startY: 1.85,
    zOffset: 10.22,
  });
  addWindowFacade(mainBlock, tracker, glassWinMat, stuccoMat, {
    faceWidth: 18.6,
    floors: 4,
    bays: 12,
    floorHeight: 1.48,
    startY: 1.85,
    xOffset: 6.82,
    zOffset: 0,
    rotY: Math.PI / 2,
  });
  tagHotspot(
    mainBlock,
    {
      id: 'main-block',
      title: 'Main Academic Block & Entrance Atrium',
      subtitle: '21°17\'01"N 76°11\'58"E · 4-storey smart academic complex beside Macro Vision Academy Road.',
    },
    interactiveTargets
  );
  addBuildingHeadline(mainBlock, 0, 9.6, 0, {
    name: 'Main Academic Block',
    subtitle: 'Paradise Wing',
    category: 'academic',
    hotspot: mainBlock.userData.hotspot as CampusHotspot,
  });
  root.add(mainBlock);

  // =========================================================================
  // ZONE 2: CENTRAL TRICOLOUR LAWN PARK (lx = -15.5, lz = 0 in SW frame)
  // Footprint: lx in [-18.2, -12.8], lz in [-7.5, +7.5] (1.7 units West of Road A!)
  // =========================================================================
  const centralPark = new THREE.Group();
  const [cpX, cpZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -15.5, 0);
  centralPark.position.set(cpX, 0, cpZ);
  centralPark.rotation.y = SW_RY;

  const parkLawn = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(5.4, 0.14, 15.0)), lawnMat);
  parkLawn.position.y = 0.08;
  parkLawn.receiveShadow = true;
  centralPark.add(parkLawn);

  const ringBorder = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(1.7, 1.8, 0.18, 24)), warmStoneMat);
  ringBorder.position.set(0, 0.11, -1.0);
  centralPark.add(ringBorder);

  const polePed = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.45, 0.55, 0.3, 12)), warmStoneMat);
  polePed.position.set(0, 0.25, -1.0);
  centralPark.add(polePed);
  const goldMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0xd4a437, roughness: 0.22, metalness: 0.88 }));
  const pole = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.04, 0.06, 6.8, 10)), goldMat);
  pole.position.set(0, 3.6, -1.0);
  pole.castShadow = true;
  centralPark.add(pole);

  const flagGeo = tracker.geo(new THREE.PlaneGeometry(1.5, 0.95, 16, 6));
  const flagMesh = new THREE.Mesh(
    flagGeo,
    tracker.mat(new THREE.MeshStandardMaterial({ map: textures.flagColor, side: THREE.DoubleSide, roughness: 0.58 }))
  );
  flagMesh.position.set(0.76, 6.45, -1.0);
  const flagRestPos = new Float32Array(flagGeo.attributes.position.array);
  centralPark.add(flagMesh);
  addBuildingHeadline(centralPark, 0, 7.6, 0.5, {
    name: 'Tricolour Lawn Park',
    subtitle: 'Central Flag Plaza',
    category: 'park',
    hotspot: {
      id: 'main-block',
      title: 'Main Academic Block & Tricolour Lawn Park',
      subtitle: '21°17\'01"N 76°11\'58"E · Central landscaped park & national flag plaza.',
    },
  });
  root.add(centralPark);

  // =========================================================================
  // ZONE 3: VISION PETALS, VISION MANTRA HOSTEL & SWAD SANSAD (West side of SW Frame)
  // Strict z_local separation: Petals [+0.5,+11.1], Mantra [-14.0,-2.6], Swad [-21.4,-17.0]
  // =========================================================================
  const westAcadGroup = new THREE.Group();

  // 3A. Vision Petals (lx = -33.0, lz = +5.8 -> 10.2 x 10.6)
  const petals = new THREE.Group();
  const [petX, petZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -33.0, 5.8);
  petals.position.set(petX, 0, petZ);
  petals.rotation.y = SW_RY;
  const pBody = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(10.2, 4.2, 10.6)), stuccoMat);
  pBody.position.y = 2.1;
  pBody.castShadow = true;
  pBody.receiveShadow = true;
  petals.add(pBody);
  const pRoof = new THREE.Mesh(
    tracker.geo(new THREE.PlaneGeometry(10.0, 10.4)),
    tracker.mat(new THREE.MeshStandardMaterial({ map: textures.petalsRoofColor, roughness: 0.7 }))
  );
  pRoof.rotation.x = -Math.PI / 2;
  pRoof.position.y = 4.23;
  petals.add(pRoof);
  const unitGeo = tracker.geo(new THREE.BoxGeometry(1.05, 0.45, 0.85));
  for (let row = 0; row < 4; row++) {
    for (const sx of [-2.7, 2.7]) {
      const u = new THREE.Mesh(unitGeo, stuccoMat);
      u.position.set(sx, 4.45, -3.4 + row * 2.25);
      u.castShadow = true;
      petals.add(u);
    }
  }
  addWindowFacade(petals, tracker, glassWinMat, stuccoMat, {
    faceWidth: 9.4,
    floors: 3,
    bays: 7,
    floorHeight: 1.32,
    startY: 0.25,
    xOffset: 5.12,
    zOffset: 0,
    rotY: Math.PI / 2,
  });
  addBuildingHeadline(petals, 0, 5.8, 0, {
    name: 'Vision Petals',
    subtitle: 'Primary Academic Wing',
    category: 'academic',
    hotspot: {
      id: 'petals-mantra',
      title: 'Vision Petals, Vision Mantra & Swad Sansad',
      subtitle: '21°17\'01"N 76°11\'55"E · Vision Petals, Vision Mantra (Class 1 to 5 Academic Wing) & Swad Sansad dining hall.',
    },
  });
  westAcadGroup.add(petals);

  // 3B. Vision Mantra — Academic Wing of Class 1 to 5 (lx = -31.2, lz = -8.2 -> 3.0 units North of Petals!)
  const mantra = new THREE.Group();
  const [manX, manZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -31.2, -8.2);
  mantra.position.set(manX, 0, manZ);
  mantra.rotation.y = SW_RY;
  const mBody = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(6.8, 3.8, 11.4)), warmStoneMat);
  mBody.position.y = 1.9;
  mBody.castShadow = true;
  mBody.receiveShadow = true;
  mantra.add(mBody);
  const hipGeo = tracker.geo(new THREE.ConeGeometry(6.2, 2.2, 4));
  hipGeo.rotateY(Math.PI / 4);
  const hipRoof = new THREE.Mesh(hipGeo, terraMat);
  hipRoof.scale.set(0.84, 1, 1.38);
  hipRoof.position.y = 4.9;
  hipRoof.castShadow = true;
  mantra.add(hipRoof);
  // Attached corrugated west hall shed
  const mShed = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(3.8, 2.9, 11.6)), darkRoofTrimMat);
  mShed.position.set(-5.3, 1.45, 0);
  mShed.castShadow = true;
  mantra.add(mShed);
  addWindowFacade(mantra, tracker, glassWinMat, stuccoMat, {
    faceWidth: 10.4,
    floors: 3,
    bays: 8,
    floorHeight: 1.2,
    startY: 0.2,
    xOffset: 3.42,
    zOffset: 0,
    rotY: Math.PI / 2,
  });
  addBuildingHeadline(mantra, 0, 7.0, 0, {
    name: 'Vision Mantra',
    subtitle: 'Academic Wing (Class 1 to 5)',
    category: 'academic',
    hotspot: {
      id: 'petals-mantra',
      title: 'Vision Petals, Vision Mantra & Swad Sansad',
      subtitle: '21°17\'01"N 76°11\'55"E · Vision Petals, Vision Mantra (Class 1 to 5 Academic Wing) & Swad Sansad dining hall.',
    },
  });
  westAcadGroup.add(mantra);

  // 3C. Swad Sansad Dining Complex (lx = -30.5, lz = -19.2 -> 3.1 units North of Mantra, 1.2 units South of Road C!)
  const swad = new THREE.Group();
  const [swadX, swadZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -30.5, -19.2);
  swad.position.set(swadX, 0, swadZ);
  swad.rotation.y = SW_RY;
  const sMain = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(7.8, 3.2, 4.4)), stuccoMat);
  sMain.position.set(2.2, 1.6, 0);
  sMain.castShadow = true;
  swad.add(sMain);
  const sCanopy = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(9.2, 2.8, 4.6)), skylightMat);
  sCanopy.position.set(-6.3, 1.4, 0);
  sCanopy.castShadow = true;
  swad.add(sCanopy);
  addBuildingHeadline(swad, -1.5, 4.8, 0, {
    name: 'Swad Sansad',
    subtitle: 'Campus Dining Hall',
    category: 'dining',
    hotspot: {
      id: 'petals-mantra',
      title: 'Vision Petals, Vision Mantra & Swad Sansad',
      subtitle: '21°17\'01"N 76°11\'55"E · Vision Petals, Vision Mantra (Class 1 to 5 Academic Wing) & Swad Sansad dining hall.',
    },
  });
  westAcadGroup.add(swad);

  tagHotspot(
    westAcadGroup,
    {
      id: 'petals-mantra',
      title: 'Vision Petals, Vision Mantra & Swad Sansad',
      subtitle: '21°17\'01"N 76°11\'55"E · Vision Petals, Vision Mantra (Class 1 to 5 Academic Wing) & Swad Sansad dining hall.',
    },
    interactiveTargets
  );
  root.add(westAcadGroup);

  // =========================================================================
  // ZONE 4: ACADEMY GROUND (DUAL FOOTBALL TURFS), COURTS & VISION UDAAN WING
  // Strictly separated from Swad Sansad, Road A, and Passion Hostel!
  // =========================================================================
  const udaanGroundGroup = new THREE.Group();

  // 4A. Academy Ground (Centered around [-3.4, 0.04, -26.2], aligned with NE_RY = +0.36 rad)
  const fieldGroup = new THREE.Group();
  fieldGroup.position.set(-3.4, 0.04, -26.2);
  fieldGroup.rotation.y = NE_RY;

  const dualTurf = new THREE.Mesh(
    tracker.geo(new THREE.PlaneGeometry(15.6, 12.6)),
    tracker.mat(new THREE.MeshStandardMaterial({ map: textures.dualFootballTurfColor, roughness: 0.85 }))
  );
  dualTurf.rotation.x = -Math.PI / 2;
  dualTurf.position.y = 0.04;
  dualTurf.receiveShadow = true;
  fieldGroup.add(dualTurf);

  // NW Basketball Court at corner of Academy Ground
  const nwCourt = new THREE.Mesh(
    tracker.geo(new THREE.PlaneGeometry(4.2, 3.4)),
    tracker.mat(new THREE.MeshStandardMaterial({ map: textures.courtColor, roughness: 0.78 }))
  );
  nwCourt.rotation.x = -Math.PI / 2;
  nwCourt.position.set(-10.2, 0.045, -4.0);
  nwCourt.receiveShadow = true;
  fieldGroup.add(nwCourt);

  // Two parallel courts along the NE edge of Academy Ground (facing tree promenade before Passion Hostel)
  const neCourtMat = tracker.mat(new THREE.MeshStandardMaterial({ map: textures.courtColor, roughness: 0.8 }));
  for (const cz of [-3.2, 2.6]) {
    const c = new THREE.Mesh(tracker.geo(new THREE.PlaneGeometry(2.5, 4.8)), neCourtMat);
    c.rotation.x = -Math.PI / 2;
    c.position.set(9.5, 0.045, cz);
    c.receiveShadow = true;
    fieldGroup.add(c);
  }
  addBuildingHeadline(fieldGroup, 0, 3.6, 0, {
    name: 'Academy Ground',
    subtitle: 'Football Turfs & Courts',
    category: 'sports',
    hotspot: {
      id: 'udaan-ground',
      title: 'Academy Ground, Basketball Courts & Udaan Wing',
      subtitle: '21°17\'03"N 76°11\'55"E · Dual striped synthetic football turfs, courts & Vision Udaan Wing.',
    },
  });
  udaanGroundGroup.add(fieldGroup);

  // 4B. Vision Udaan Wing — Single Unified C-Shaped Architectural Complex (opening East to Udaan Courtyard)
  const udaan = new THREE.Group();
  const [udX, udZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -45.0, -33.5);
  udaan.position.set(udX, 0, udZ);
  udaan.rotation.y = SW_RY;

  // Helpers to build continuous C-shaped silhouettes (rotated -PI/2 around X: shapeX -> +X, shapeY -> -Z, depth -> +Y)
  const makeUdaanCShape = (
    xMin: number,
    xMax: number,
    yHalf: number,
    spineRight: number,
    innerHalf: number
  ) => {
    const s = new THREE.Shape();
    s.moveTo(xMin, -yHalf);
    s.lineTo(xMax, -yHalf);
    s.lineTo(xMax, -innerHalf);
    s.lineTo(spineRight, -innerHalf);
    s.lineTo(spineRight, innerHalf);
    s.lineTo(xMax, innerHalf);
    s.lineTo(xMax, yHalf);
    s.lineTo(xMin, yHalf);
    s.closePath();
    return s;
  };

  const makeUdaanCPath = (
    xMin: number,
    xMax: number,
    yHalf: number,
    spineRight: number,
    innerHalf: number
  ) => {
    const p = new THREE.Path();
    p.moveTo(xMin, -yHalf);
    p.lineTo(xMin, yHalf);
    p.lineTo(xMax, yHalf);
    p.lineTo(xMax, innerHalf);
    p.lineTo(spineRight, innerHalf);
    p.lineTo(spineRight, -innerHalf);
    p.lineTo(xMax, -innerHalf);
    p.lineTo(xMax, -yHalf);
    p.closePath();
    return p;
  };

  // Continuous C-bounds in local Udaan space: W->E [-8.4, +2.0] (10.4w), N->S [-6.8, +6.8] (13.6d), Courtyard notch [-4.0..+2.0 x -2.8..+2.8]
  const uXMin = -8.4;
  const uXMax = 2.0;
  const uYHalf = 6.8;
  const uSpineRight = -4.0;
  const uInnerHalf = 2.8;

  // 1. Unified Stepped Stone Plinth Base (sits flush on terrain at y=0.02..0.40)
  const uPlinthGeo = tracker.geo(
    new THREE.ExtrudeGeometry(
      makeUdaanCShape(uXMin - 0.28, uXMax + 0.28, uYHalf + 0.28, uSpineRight + 0.28, uInnerHalf - 0.28),
      { depth: 0.38, bevelEnabled: false }
    )
  );
  const uPlinth = new THREE.Mesh(uPlinthGeo, plinthMat);
  uPlinth.rotation.x = -Math.PI / 2;
  uPlinth.position.y = 0.02;
  uPlinth.castShadow = true;
  uPlinth.receiveShadow = true;
  udaan.add(uPlinth);

  // 2. Unified Monolithic C-Shaped Main Body (single seamless mesh, zero gaps between arms)
  const uBodyGeo = tracker.geo(
    new THREE.ExtrudeGeometry(makeUdaanCShape(uXMin, uXMax, uYHalf, uSpineRight, uInnerHalf), {
      depth: 4.05,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    })
  );
  uBodyGeo.computeVertexNormals();
  const uBody = new THREE.Mesh(uBodyGeo, stuccoMat);
  uBody.rotation.x = -Math.PI / 2;
  uBody.position.y = 0.42;
  uBody.castShadow = true;
  uBody.receiveShadow = true;
  udaan.add(uBody);

  // 3. Continuous Mid-Floor Architectural Cornice Band wrapping the entire C-building
  const uCorniceGeo = tracker.geo(
    new THREE.ExtrudeGeometry(
      makeUdaanCShape(uXMin - 0.08, uXMax + 0.08, uYHalf + 0.08, uSpineRight + 0.08, uInnerHalf - 0.08),
      { depth: 0.16, bevelEnabled: false }
    )
  );
  const uCornice = new THREE.Mesh(uCorniceGeo, warmStoneMat);
  uCornice.rotation.x = -Math.PI / 2;
  uCornice.position.y = 2.38;
  uCornice.castShadow = true;
  udaan.add(uCornice);

  // 4. Unified Continuous C-Shaped Parapet Wall (with inner courtyard roof recess hole)
  const uParapetShape = makeUdaanCShape(uXMin - 0.14, uXMax + 0.14, uYHalf + 0.14, uSpineRight + 0.14, uInnerHalf - 0.14);
  uParapetShape.holes.push(
    makeUdaanCPath(uXMin + 0.24, uXMax - 0.24, uYHalf - 0.24, uSpineRight - 0.24, uInnerHalf + 0.24)
  );
  const uParapetGeo = tracker.geo(new THREE.ExtrudeGeometry(uParapetShape, { depth: 0.36, bevelEnabled: false }));
  const uParapet = new THREE.Mesh(uParapetGeo, darkRoofTrimMat);
  uParapet.rotation.x = -Math.PI / 2;
  uParapet.position.y = 4.46;
  uParapet.castShadow = true;
  udaan.add(uParapet);

  // 5. Recessed Continuous C-Shaped Roof Deck with Normalized Ribbed Skylight UVs
  const uRoofGeo = tracker.geo(
    new THREE.ExtrudeGeometry(
      makeUdaanCShape(uXMin + 0.22, uXMax - 0.22, uYHalf - 0.22, uSpineRight - 0.22, uInnerHalf + 0.22),
      { depth: 0.14, bevelEnabled: false }
    )
  );
  const rPos = uRoofGeo.attributes.position;
  const rUv = uRoofGeo.attributes.uv;
  if (rUv && rPos) {
    for (let i = 0; i < rPos.count; i++) {
      const px = rPos.getX(i);
      const py = rPos.getY(i);
      rUv.setXY(i, (px - uXMin) / (uXMax - uXMin), (py + uYHalf) / (uYHalf * 2));
    }
    rUv.needsUpdate = true;
  }
  const uRoofMat = tracker.mat(new THREE.MeshStandardMaterial({ map: textures.udaanRoofColor, roughness: 0.5 }));
  const uRoofDeck = new THREE.Mesh(uRoofGeo, uRoofMat);
  uRoofDeck.rotation.x = -Math.PI / 2;
  uRoofDeck.position.y = 4.44;
  uRoofDeck.receiveShadow = true;
  udaan.add(uRoofDeck);

  // 6. West Spine Skylight Gallery & Symmetrical North/South Arm Solar PV Arrays
  const uSpineSkylight = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(2.1, 0.2, 11.4)), skylightMat);
  uSpineSkylight.position.set(-6.2, 4.66, 0);
  uSpineSkylight.castShadow = true;
  udaan.add(uSpineSkylight);

  for (const armZ of [-4.8, 4.8]) {
    const armSolar = new THREE.Mesh(tracker.geo(new THREE.PlaneGeometry(5.1, 2.5)), solarMat);
    armSolar.rotation.x = -Math.PI / 2;
    armSolar.position.set(-0.85, 4.61, armZ);
    udaan.add(armSolar);
  }

  // 7. Inner Courtyard Paver Apron & Portico Canopy joining seamlessly to Udaan Car Plaza
  const uCourtyardApron = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(6.5, 0.04, 5.4)), plazaMat);
  uCourtyardApron.position.set(-0.75, 0.03, 0);
  uCourtyardApron.receiveShadow = true;
  udaan.add(uCourtyardApron);

  const uPortico = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.35, 0.22, 4.4)), porticoMat);
  uPortico.position.set(-3.32, 2.18, 0);
  uPortico.castShadow = true;
  udaan.add(uPortico);
  const uColGeo = tracker.geo(new THREE.CylinderGeometry(0.11, 0.13, 1.82, 10));
  for (const cz of [-1.75, 1.75]) {
    const col = new THREE.Mesh(uColGeo, porticoMat);
    col.position.set(-2.78, 1.28, cz);
    col.castShadow = true;
    udaan.add(col);
  }

  // 8. Architectural Window Facades on Inner Courtyard & Outer Elevations
  addWindowFacade(udaan, tracker, glassWinMat, stuccoMat, {
    faceWidth: 5.0,
    floors: 3,
    bays: 4,
    floorHeight: 1.18,
    startY: 0.62,
    xOffset: -3.96,
    zOffset: 0,
    rotY: Math.PI / 2,
  });
  addWindowFacade(udaan, tracker, glassWinMat, stuccoMat, {
    faceWidth: 5.2,
    floors: 3,
    bays: 4,
    floorHeight: 1.18,
    startY: 0.62,
    xOffset: -0.95,
    zOffset: -2.76,
    rotY: 0,
  });
  addWindowFacade(udaan, tracker, glassWinMat, stuccoMat, {
    faceWidth: 5.2,
    floors: 3,
    bays: 4,
    floorHeight: 1.18,
    startY: 0.62,
    xOffset: -0.95,
    zOffset: 2.76,
    rotY: Math.PI,
  });
  addWindowFacade(udaan, tracker, glassWinMat, stuccoMat, {
    faceWidth: 9.4,
    floors: 3,
    bays: 7,
    floorHeight: 1.18,
    startY: 0.62,
    xOffset: -3.2,
    zOffset: 6.84,
    rotY: 0,
  });
  addWindowFacade(udaan, tracker, glassWinMat, stuccoMat, {
    faceWidth: 9.4,
    floors: 3,
    bays: 7,
    floorHeight: 1.18,
    startY: 0.62,
    xOffset: -3.2,
    zOffset: -6.84,
    rotY: Math.PI,
  });
  for (const endZ of [-4.8, 4.8]) {
    addWindowFacade(udaan, tracker, glassWinMat, stuccoMat, {
      faceWidth: 3.4,
      floors: 3,
      bays: 3,
      floorHeight: 1.18,
      startY: 0.62,
      xOffset: 2.04,
      zOffset: endZ,
      rotY: Math.PI / 2,
    });
  }

  udaanGroundGroup.add(udaan);
  addBuildingHeadline(udaan, -3.2, 6.2, 0, {
    name: 'Vision Udaan Wing',
    subtitle: 'C-Shaped Wing & Hostel',
    category: 'academic',
    hotspot: {
      id: 'udaan-ground',
      title: 'Academy Ground, Basketball Courts & Udaan Wing',
      subtitle: '21°17\'03"N 76°11\'55"E · Dual striped synthetic football turfs, courts & Vision Udaan Wing.',
    },
  });

  tagHotspot(
    udaanGroundGroup,
    {
      id: 'udaan-ground',
      title: 'Academy Ground, Basketball Courts & Udaan Wing',
      subtitle: '21°17\'03"N 76°11\'55"E · Dual striped synthetic football turfs, courts & Vision Udaan Wing.',
    },
    interactiveTargets
  );
  root.add(udaanGroundGroup);

  // =========================================================================
  // ZONE 5: MAKRANA WHITE MARBLE TAJ MAHAL MONUMENT
  // Placed cleanly East of Road A & North of Main Block (lx = -1.2, lz = -19.0 in SW Frame)
  // =========================================================================
  const domeGroup = new THREE.Group();
  const [tajX, tajZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -1.2, -19.0);
  domeGroup.position.set(tajX, 0, tajZ);
  domeGroup.rotation.y = SW_RY;

  const marbleMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.34, metalness: 0.04 }));
  const marbleArchMat = tracker.mat(
    new THREE.MeshStandardMaterial({ map: textures.marbleArchColor, color: 0xffffff, roughness: 0.42, metalness: 0.03 })
  );

  // Surrounding Garden Lawn beside the Taj Monument (9.4w x 11.4d)
  const tajLawn = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(9.4, 0.1, 11.4)), lawnMat);
  tajLawn.position.set(0, 0.05, 0);
  tajLawn.receiveShadow = true;
  domeGroup.add(tajLawn);

  const dPlinth = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(7.2, 0.55, 7.2)), marbleMat);
  dPlinth.position.y = 0.28;
  dPlinth.castShadow = true;
  dPlinth.receiveShadow = true;
  domeGroup.add(dPlinth);

  const dBody = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(5.2, 3.8, 5.2)), marbleArchMat);
  dBody.position.y = 2.45;
  dBody.castShadow = true;
  dBody.receiveShadow = true;
  domeGroup.add(dBody);

  const dCornice = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(5.6, 0.28, 5.6)), marbleMat);
  dCornice.position.y = 4.48;
  domeGroup.add(dCornice);

  const drum = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(1.45, 1.52, 0.9, 32)), marbleMat);
  drum.position.y = 4.95;
  domeGroup.add(drum);

  const lathePts: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    let r = 0;
    let y = 0;
    if (t < 0.38) {
      const k = t / 0.38;
      r = 1.44 + Math.sin(k * Math.PI * 0.5) * 0.3;
      y = k * 0.95;
    } else if (t < 0.88) {
      const k = (t - 0.38) / 0.5;
      r = 1.74 * Math.cos(k * Math.PI * 0.47);
      y = 0.95 + Math.sin(k * Math.PI * 0.5) * 1.55;
    } else {
      const k = (t - 0.88) / 0.12;
      r = Math.max(0.02, 0.18 * (1 - k));
      y = 2.5 + k * 0.28;
    }
    lathePts.push(new THREE.Vector2(r, y));
  }
  const onionDome = new THREE.Mesh(tracker.geo(new THREE.LatheGeometry(lathePts, 40)), marbleMat);
  onionDome.position.y = 5.4;
  onionDome.castShadow = true;
  domeGroup.add(onionDome);

  const spire = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.02, 0.06, 0.95, 12)), goldMat);
  spire.position.y = 8.6;
  domeGroup.add(spire);
  const finialOrb = new THREE.Mesh(tracker.geo(new THREE.SphereGeometry(0.14, 14, 12)), goldMat);
  finialOrb.position.y = 8.3;
  domeGroup.add(finialOrb);

  for (const [cx, cz] of [
    [-1.75, -1.75],
    [1.75, -1.75],
    [-1.75, 1.75],
    [1.75, 1.75],
  ]) {
    const chBase = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.42, 0.45, 0.58, 12)), marbleMat);
    chBase.position.set(cx, 4.82, cz);
    domeGroup.add(chBase);
    const chDome = new THREE.Mesh(
      tracker.geo(new THREE.SphereGeometry(0.44, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6)),
      marbleMat
    );
    chDome.position.set(cx, 5.06, cz);
    domeGroup.add(chDome);
  }
  for (const [mx, mz] of [
    [-3.25, -3.25],
    [3.25, -3.25],
    [-3.25, 3.25],
    [3.25, 3.25],
  ]) {
    const min = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.19, 0.26, 4.3, 14)), marbleMat);
    min.position.set(mx, 2.7, mz);
    min.castShadow = true;
    domeGroup.add(min);
    const cap = new THREE.Mesh(tracker.geo(new THREE.SphereGeometry(0.25, 14, 10)), marbleMat);
    cap.position.set(mx, 5.2, mz);
    domeGroup.add(cap);
  }

  const floodLight = new THREE.PointLight(0xffd796, 0, 20, 1.5);
  floodLight.position.set(0, 6.5, 3.6);
  domeGroup.add(floodLight);
  domeFloodLights.push(floodLight);

  tagHotspot(
    domeGroup,
    {
      id: 'dome',
      title: 'Makrana White Marble Taj Monument',
      subtitle: '21°17\'02"N 76°11\'58"E · Iconic 1/3-scale Makrana marble monument beside Academy Ground.',
    },
    interactiveTargets
  );
  addBuildingHeadline(domeGroup, 0, 10.2, 0, {
    name: 'Marble Taj Dome',
    subtitle: 'Makrana Monument',
    category: 'monument',
    hotspot: domeGroup.userData.hotspot as CampusHotspot,
  });
  root.add(domeGroup);

  // =========================================================================
  // ZONE 5B: WHITE HOUSE BUILDING (Positioned strictly AFTER Swad Sansad & BETWEEN Swad Sansad and Marble Taj Dome!)
  // SW Frame (lx = -16.5, lz = -16.2) -> clear between Swad Sansad (-30.5) & Marble Taj Dome (-1.2), North of Central Park!
  // =========================================================================
  const whiteHouse = new THREE.Group();
  const [whX, whZ] = frameToWorld(SW_OX, SW_OZ, SW_RY, -16.5, -16.2);
  whiteHouse.position.set(whX, 0, whZ);
  // Turn the pavilion so its stepped main entrance / columned portico faces the
  // Marble Taj Dome instead of the Swad Sansad courtyard. The portico is built
  // on local -X, so aim that axis directly at the dome's centre (computed from
  // the actual world positions rather than the rotated grid frame).
  whiteHouse.rotation.y = Math.atan2(tajZ - whZ, -(tajX - whX));

  const whiteLimestoneMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48, metalness: 0.04 })
  );
  const whiteTrimMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.08 })
  );

  // Landscaped white stone terrace & paved promenade paths front (toward Marble Dome) and rear (toward Swad Sansad)
  const whLawn = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(7.2, 0.1, 8.2)), lawnMat);
  whLawn.position.set(0, 0.05, 0);
  whLawn.receiveShadow = true;
  whiteHouse.add(whLawn);

  const whRearPath = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(2.6, 0.08, 1.6)), plinthMat);
  whRearPath.position.set(3.8, 0.06, 0);
  whRearPath.receiveShadow = true;
  whiteHouse.add(whRearPath);

  const whFrontPath = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(2.6, 0.08, 1.6)), plinthMat);
  whFrontPath.position.set(-4.0, 0.06, 0);
  whFrontPath.receiveShadow = true;
  whiteHouse.add(whFrontPath);

  const whPlinth = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(6.2, 0.36, 7.0)), whiteTrimMat);
  whPlinth.position.y = 0.22;
  whPlinth.castShadow = true;
  whPlinth.receiveShadow = true;
  whiteHouse.add(whPlinth);

  const whFrontSteps = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(0.95, 0.18, 2.8)), plinthMat);
  whFrontSteps.position.set(-3.15, 0.15, 0);
  whFrontSteps.receiveShadow = true;
  whiteHouse.add(whFrontSteps);

  // Main 2-storey neoclassical hall body
  const whBody = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(4.8, 2.75, 5.8)), whiteLimestoneMat);
  whBody.position.y = 1.77;
  whBody.castShadow = true;
  whBody.receiveShadow = true;
  whiteHouse.add(whBody);

  // Raised roof balustrade parapet + recessed roof deck (matches crisp white rooftop frame)
  const whCornice = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(5.15, 0.24, 6.15)), whiteTrimMat);
  whCornice.position.y = 3.24;
  whCornice.castShadow = true;
  whiteHouse.add(whCornice);

  const whParapet = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(4.95, 0.32, 5.95)), whiteLimestoneMat);
  whParapet.position.y = 3.5;
  whParapet.castShadow = true;
  whiteHouse.add(whParapet);

  // Projecting MAIN Entrance Portico with 4 columns & extruded triangular pediment.
  // The whole pavilion is rotated so this entrance faces the Marble Taj Dome.
  const whFrontPorticoDeck = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.15, 0.26, 2.8)), whiteTrimMat);
  whFrontPorticoDeck.position.set(-2.78, 3.22, 0);
  whFrontPorticoDeck.castShadow = true;
  whiteHouse.add(whFrontPorticoDeck);

  const whPedShape = new THREE.Shape();
  whPedShape.moveTo(-1.42, 0);
  whPedShape.lineTo(1.42, 0);
  whPedShape.lineTo(0, 0.72);
  whPedShape.closePath();
  const whPedimentGeo = tracker.geo(
    new THREE.ExtrudeGeometry(whPedShape, { depth: 0.96, bevelEnabled: false })
  );
  whPedimentGeo.rotateY(Math.PI / 2);
  const whPediment = new THREE.Mesh(whPedimentGeo, whiteLimestoneMat);
  whPediment.position.set(-3.32, 3.35, 0);
  whPediment.castShadow = true;
  whiteHouse.add(whPediment);

  const whColGeo = tracker.geo(new THREE.CylinderGeometry(0.1, 0.12, 2.78, 12));
  for (const cz of [-1.1, -0.38, 0.38, 1.1]) {
    const col = new THREE.Mesh(whColGeo, whiteLimestoneMat);
    col.position.set(-3.16, 1.78, cz);
    col.castShadow = true;
    whiteHouse.add(col);
  }

  // Curved rear portico bay (opposite the dome-facing main entrance)
  const whRearBay = new THREE.Mesh(
    tracker.geo(new THREE.CylinderGeometry(1.22, 1.24, 2.75, 20, 1, false, 0, Math.PI)),
    whiteLimestoneMat
  );
  whRearBay.position.set(2.38, 1.77, 0);
  whRearBay.castShadow = true;
  whiteHouse.add(whRearBay);
  const whRearBayCap = new THREE.Mesh(
    tracker.geo(new THREE.CylinderGeometry(1.3, 1.3, 0.26, 20, 1, false, 0, Math.PI)),
    whiteTrimMat
  );
  whRearBayCap.position.set(2.38, 3.24, 0);
  whiteHouse.add(whRearBayCap);
  for (let i = 0; i < 4; i++) {
    const ang = -Math.PI * 0.36 + (i / 3) * Math.PI * 0.72;
    const col = new THREE.Mesh(whColGeo, whiteLimestoneMat);
    col.position.set(2.38 + Math.cos(ang) * 1.18, 1.78, Math.sin(ang) * 1.18);
    col.castShadow = true;
    whiteHouse.add(col);
  }

  // Central Circular Drum & Ribbed White Dome (matches rooftop circle visible in Google Earth photo!)
  const whDrumBase = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(1.48, 1.58, 0.34, 28)), whiteTrimMat);
  whDrumBase.position.y = 3.8;
  whDrumBase.castShadow = true;
  whiteHouse.add(whDrumBase);

  const whDrum = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(1.22, 1.28, 0.62, 28)), whiteLimestoneMat);
  whDrum.position.y = 4.26;
  whDrum.castShadow = true;
  whiteHouse.add(whDrum);

  const whDome = new THREE.Mesh(
    tracker.geo(new THREE.SphereGeometry(1.24, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    whiteLimestoneMat
  );
  whDome.position.y = 4.54;
  whDome.castShadow = true;
  whiteHouse.add(whDome);

  const whCupola = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 16)), whiteTrimMat);
  whCupola.position.y = 5.92;
  whiteHouse.add(whCupola);

  const whFinial = new THREE.Mesh(tracker.geo(new THREE.SphereGeometry(0.11, 12, 10)), goldMat);
  whFinial.position.y = 6.22;
  whiteHouse.add(whFinial);

  // Golden eagle statue crowning the White House dome — wings fully spread in
  // flight, head and hooked beak aimed straight at the Marble Taj Dome.
  const goldenEagle = new THREE.Group();
  goldenEagle.position.set(0, 6.28, 0);
  // The model flies along local +Z; turning it -90° aims that heading along
  // local -X, which is the dome-facing direction of the rotated pavilion.
  goldenEagle.rotation.y = -Math.PI / 2;

  const eagleGold = tracker.mat(
    new THREE.MeshStandardMaterial({ color: 0xd4a437, roughness: 0.22, metalness: 0.88 })
  );
  const eagleHighlight = tracker.mat(
    new THREE.MeshStandardMaterial({ color: 0xffd779, roughness: 0.2, metalness: 0.82 })
  );
  const eagleDarkGold = tracker.mat(
    new THREE.MeshStandardMaterial({ color: 0xa96819, roughness: 0.32, metalness: 0.7 })
  );
  const eagleWingMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a437,
      roughness: 0.24,
      metalness: 0.86,
      side: THREE.DoubleSide,
    })
  );
  const eagleWingDarkMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: 0xa96819,
      roughness: 0.3,
      metalness: 0.72,
      side: THREE.DoubleSide,
    })
  );
  const eagleEyeMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.25, metalness: 0.1 })
  );

  // Streamlined body, raised chest and neck
  const eagleBody = new THREE.Mesh(tracker.geo(new THREE.SphereGeometry(0.3, 20, 14)), eagleGold);
  eagleBody.scale.set(0.74, 0.72, 1.36);
  eagleBody.position.set(0, 0.38, 0);
  eagleBody.castShadow = true;
  goldenEagle.add(eagleBody);

  const eagleChest = new THREE.Mesh(tracker.geo(new THREE.SphereGeometry(0.18, 16, 12)), eagleHighlight);
  eagleChest.scale.set(0.95, 1.1, 0.9);
  eagleChest.position.set(0, 0.37, 0.24);
  eagleChest.castShadow = true;
  goldenEagle.add(eagleChest);

  const eagleNeck = new THREE.Mesh(
    tracker.geo(new THREE.CylinderGeometry(0.14, 0.2, 0.32, 16)),
    eagleHighlight
  );
  eagleNeck.rotation.x = Math.PI / 2;
  eagleNeck.position.set(0, 0.43, 0.36);
  eagleNeck.castShadow = true;
  goldenEagle.add(eagleNeck);

  const eagleHead = new THREE.Mesh(tracker.geo(new THREE.SphereGeometry(0.155, 18, 14)), eagleHighlight);
  eagleHead.scale.set(0.95, 1, 1.08);
  eagleHead.position.set(0, 0.49, 0.5);
  eagleHead.castShadow = true;
  goldenEagle.add(eagleHead);

  // Brow ridges, eyes and hooked beak
  const eagleBrowGeo = tracker.geo(new THREE.BoxGeometry(0.11, 0.035, 0.12));
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(eagleBrowGeo, eagleDarkGold);
    brow.position.set(side * 0.082, 0.57, 0.56);
    brow.rotation.y = side * 0.18;
    goldenEagle.add(brow);

    const eye = new THREE.Mesh(tracker.geo(new THREE.SphereGeometry(0.033, 10, 8)), eagleEyeMat);
    eye.position.set(side * 0.112, 0.53, 0.605);
    goldenEagle.add(eye);
  }

  const eagleBeak = new THREE.Mesh(tracker.geo(new THREE.ConeGeometry(0.072, 0.28, 12)), eagleDarkGold);
  eagleBeak.rotation.x = Math.PI / 2 + 0.12;
  eagleBeak.position.set(0, 0.46, 0.66);
  eagleBeak.castShadow = true;
  goldenEagle.add(eagleBeak);

  const eagleBeakHook = new THREE.Mesh(tracker.geo(new THREE.ConeGeometry(0.043, 0.14, 10)), eagleDarkGold);
  eagleBeakHook.rotation.x = Math.PI;
  eagleBeakHook.position.set(0, 0.395, 0.78);
  eagleBeakHook.castShadow = true;
  goldenEagle.add(eagleBeakHook);

  const eagleLowerBeak = new THREE.Mesh(
    tracker.geo(new THREE.ConeGeometry(0.045, 0.16, 10)),
    eagleDarkGold
  );
  eagleLowerBeak.rotation.x = Math.PI / 2 + 0.2;
  eagleLowerBeak.position.set(0, 0.425, 0.65);
  eagleLowerBeak.castShadow = true;
  goldenEagle.add(eagleLowerBeak);

  // Broad soaring wing planform with a smooth, tapered trailing edge
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.02, -0.3);
  wingShape.quadraticCurveTo(0.62, -0.4, 1.02, -0.26);
  wingShape.quadraticCurveTo(1.14, -0.18, 1.16, -0.02);
  wingShape.quadraticCurveTo(1.13, 0.18, 0.94, 0.26);
  wingShape.quadraticCurveTo(0.62, 0.4, 0.3, 0.46);
  wingShape.quadraticCurveTo(0.12, 0.48, 0.02, 0.42);
  wingShape.closePath();
  const wingGeo = tracker.geo(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 1,
    })
  );
  wingGeo.rotateX(-Math.PI / 2);

  const primaryFeatherGeo = tracker.geo(
    (() => {
      const shape = new THREE.Shape();
      shape.moveTo(0, -0.06);
      shape.quadraticCurveTo(0.22, -0.085, 0.38, -0.035);
      shape.quadraticCurveTo(0.44, -0.005, 0.38, 0.025);
      shape.quadraticCurveTo(0.22, 0.075, 0, 0.06);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.028,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 1,
      });
      geo.rotateX(-Math.PI / 2);
      return geo;
    })()
  );

  const rightWing = new THREE.Group();
  rightWing.position.set(0.16, 0.47, 0.01);
  rightWing.rotation.x = -0.08;
  rightWing.rotation.y = 0.08;
  rightWing.rotation.z = 0.3;

  const wingPanel = new THREE.Mesh(wingGeo, eagleWingMat);
  wingPanel.castShadow = true;
  wingPanel.receiveShadow = true;
  rightWing.add(wingPanel);

  // Fanned primary "finger" feathers at the wingtip
  const primaryAngles = [0.08, 0.2, 0.34, 0.5, 0.66];
  for (let i = 0; i < primaryAngles.length; i++) {
    const feather = new THREE.Mesh(
      primaryFeatherGeo,
      i % 2 === 0 ? eagleWingMat : eagleWingDarkMat
    );
    feather.position.set(1.0, 0.035 + i * 0.004, 0.02 - i * 0.05);
    feather.rotation.y = primaryAngles[i];
    feather.rotation.z = 0.05 + i * 0.015;
    feather.castShadow = true;
    rightWing.add(feather);
  }

  // Overlapping secondary feathers along the trailing edge
  const secondaryLayout: Array<[number, number, number]> = [
    [0.28, -0.41, 1.35],
    [0.46, -0.43, 1.3],
    [0.64, -0.39, 1.24],
    [0.8, -0.31, 1.18],
  ];
  for (let i = 0; i < secondaryLayout.length; i++) {
    const [sx, sz, angle] = secondaryLayout[i];
    const feather = new THREE.Mesh(
      primaryFeatherGeo,
      i % 2 === 0 ? eagleWingDarkMat : eagleWingMat
    );
    feather.position.set(sx, 0.048, sz);
    feather.rotation.y = angle;
    feather.rotation.z = 0.03;
    feather.scale.set(0.8, 1, 1.35);
    feather.castShadow = true;
    rightWing.add(feather);
  }

  // Gold shoulder covert blending the wing root into the body
  const shoulderCovert = new THREE.Mesh(
    tracker.geo(new THREE.SphereGeometry(0.13, 14, 10)),
    eagleWingMat
  );
  shoulderCovert.scale.set(1.3, 0.5, 1.45);
  shoulderCovert.position.set(0.04, 0.04, 0.01);
  shoulderCovert.castShadow = true;
  rightWing.add(shoulderCovert);

  goldenEagle.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.position.x = -0.16;
  leftWing.scale.x = -1;
  leftWing.rotation.x = -0.08;
  leftWing.rotation.y = -0.08;
  leftWing.rotation.z = -0.3;
  goldenEagle.add(leftWing);

  // Fanned tail feathers and tucked legs
  const tail = new THREE.Group();
  tail.position.set(0, 0.34, -0.38);
  tail.rotation.x = -0.12;

  const tailFeatherGeo = tracker.geo(new THREE.CapsuleGeometry(0.065, 0.42, 4, 8));
  tailFeatherGeo.rotateX(Math.PI / 2);
  tailFeatherGeo.translate(0, 0, -0.27);
  for (let i = 0; i < 5; i++) {
    const feather = new THREE.Mesh(
      tailFeatherGeo,
      i % 2 === 0 ? eagleGold : eagleDarkGold
    );
    feather.rotation.y = (i - 2) * 0.17;
    feather.scale.set(1.35, 0.55, 1);
    feather.castShadow = true;
    tail.add(feather);
  }
  goldenEagle.add(tail);

  const tailCovert = new THREE.Mesh(tracker.geo(new THREE.SphereGeometry(0.16, 14, 10)), eagleGold);
  tailCovert.scale.set(1.45, 0.55, 1.15);
  tailCovert.position.set(0, 0.39, -0.33);
  tailCovert.castShadow = true;
  goldenEagle.add(tailCovert);

  const tuckedLegGeo = tracker.geo(new THREE.CapsuleGeometry(0.035, 0.2, 3, 8));
  tuckedLegGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(tuckedLegGeo, eagleDarkGold);
    leg.position.set(side * 0.1, 0.26, -0.06);
    leg.rotation.x = -0.5;
    leg.rotation.z = side * 0.18;
    leg.scale.set(1.2, 1.1, 1);
    leg.castShadow = true;
    goldenEagle.add(leg);
  }

  whiteHouse.add(goldenEagle);

  // Neoclassical Window Bays (2 floors on both side walls & the dome-facing wall)
  addWindowFacade(whiteHouse, tracker, glassWinMat, whiteLimestoneMat, {
    faceWidth: 4.2,
    floors: 2,
    bays: 4,
    floorHeight: 1.22,
    startY: 0.58,
    zOffset: 2.92,
  });
  addWindowFacade(whiteHouse, tracker, glassWinMat, whiteLimestoneMat, {
    faceWidth: 4.2,
    floors: 2,
    bays: 4,
    floorHeight: 1.22,
    startY: 0.58,
    zOffset: -2.92,
    rotY: Math.PI,
  });
  addWindowFacade(whiteHouse, tracker, glassWinMat, whiteLimestoneMat, {
    faceWidth: 5.0,
    floors: 2,
    bays: 4,
    floorHeight: 1.22,
    startY: 0.58,
    xOffset: -2.42,
    zOffset: 0,
    rotY: -Math.PI / 2,
  });

  tagHotspot(
    whiteHouse,
    {
      id: 'white-house',
      title: 'White House Pavilion',
      subtitle: '21°17\'02"N 76°11\'56"E · Iconic white neoclassical domed building crowned by a golden eagle soaring toward the Marble Taj Dome.',
    },
    interactiveTargets
  );
  addBuildingHeadline(whiteHouse, 0, 8.2, 0, {
    name: 'White House',
    subtitle: 'Between Swad & Taj Dome',
    category: 'monument',
    hotspot: whiteHouse.userData.hotspot as CampusHotspot,
  });
  root.add(whiteHouse);

  // =========================================================================
  // ZONE 6: PASSION HOSTEL & DIVINE HOSTEL (Strictly North of Road B in NE Frame: lz < -2.6!)
  // =========================================================================
  const passionDivineGroup = new THREE.Group();

  // 6A. Passion Hostel (lx = +9.8, lz = -8.4 -> 10.2 x 10.2 O-Quad strictly North of Road B!)
  const passion = new THREE.Group();
  const [pasX, pasZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 9.8, -8.4);
  passion.position.set(pasX, 0, pasZ);
  passion.rotation.y = NE_RY;

  const pN = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(10.2, 3.8, 2.4)), warmStoneMat);
  pN.position.set(0, 1.9, -3.9);
  pN.castShadow = true;
  passion.add(pN);
  const pS = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(10.2, 3.8, 2.4)), warmStoneMat);
  pS.position.set(0, 1.9, 3.9);
  pS.castShadow = true;
  passion.add(pS);
  const pW = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(2.4, 3.8, 5.4)), warmStoneMat);
  pW.position.set(-3.9, 1.9, 0);
  pW.castShadow = true;
  passion.add(pW);
  const pE = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(2.4, 3.8, 5.4)), warmStoneMat);
  pE.position.set(3.9, 1.9, 0);
  pE.castShadow = true;
  passion.add(pE);

  const pInnerGarden = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(5.4, 0.1, 5.4)), lawnMat);
  pInnerGarden.position.set(0, 0.06, 0);
  passion.add(pInnerGarden);

  addWindowFacade(passion, tracker, glassWinMat, stuccoMat, {
    faceWidth: 9.4,
    floors: 3,
    bays: 8,
    floorHeight: 1.18,
    startY: 0.2,
    zOffset: 5.12,
  });
  addBuildingHeadline(passion, 0, 5.4, 0, {
    name: 'Passion Hostel',
    subtitle: 'Courtyard Residence',
    category: 'hostel',
    hotspot: {
      id: 'passion-divine',
      title: 'Passion Hostel & Divine Girls Complex',
      subtitle: '21°17\'05"N 76°11\'58"E · O-quad Passion Hostel, plus Divine Girls Hostel & Girls Academic Wing.',
    },
  });
  passionDivineGroup.add(passion);

  // 6B. Divine Girls Hostel & Girls Academic Wing (lx = +26.2, lz = -11.4 -> 18.0w x 10.6d, cleanly East of Passion & North of Basketball Court!)
  const divine = new THREE.Group();
  const [divX, divZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 26.2, -11.4);
  divine.position.set(divX, 0, divZ);
  divine.rotation.y = NE_RY;

  const divWest = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(10.0, 4.4, 10.6)), stuccoMat);
  divWest.position.set(-4.0, 2.2, 0);
  divWest.castShadow = true;
  divine.add(divWest);

  for (const az of [-2.2, 2.2]) {
    const atriumRoof = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(6.8, 0.35, 3.2)), skylightMat);
    atriumRoof.position.set(-4.0, 4.55, az);
    atriumRoof.castShadow = true;
    divine.add(atriumRoof);
  }

  const divEast = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(7.6, 4.4, 10.6)), stuccoMat);
  divEast.position.set(5.0, 2.2, 0);
  divEast.castShadow = true;
  divine.add(divEast);
  const divSolarRoof = new THREE.Mesh(tracker.geo(new THREE.PlaneGeometry(7.2, 10.2)), solarMat);
  divSolarRoof.rotation.x = -Math.PI / 2;
  divSolarRoof.position.set(5.0, 4.44, 0);
  divine.add(divSolarRoof);

  // Basketball Court directly between Divine East Solar Wing and Road B (strictly outside both!)
  const divCourt = new THREE.Mesh(
    tracker.geo(new THREE.PlaneGeometry(6.2, 3.2)),
    tracker.mat(new THREE.MeshStandardMaterial({ map: textures.courtColor, roughness: 0.8 }))
  );
  divCourt.rotation.x = -Math.PI / 2;
  divCourt.position.set(4.8, 0.06, 7.15);
  divCourt.receiveShadow = true;
  divine.add(divCourt);

  addWindowFacade(divine, tracker, glassWinMat, stuccoMat, {
    faceWidth: 16.4,
    floors: 3,
    bays: 12,
    floorHeight: 1.32,
    startY: 0.3,
    zOffset: 5.32,
    xOffset: 0.4,
  });
  addBuildingHeadline(divine, 0.5, 6.0, 0, {
    name: 'Divine Wing',
    subtitle: 'Girls Hostel & Girls Academic Wing',
    category: 'hostel',
    hotspot: {
      id: 'passion-divine',
      title: 'Passion Hostel & Divine Girls Complex',
      subtitle: '21°17\'05"N 76°11\'58"E · O-quad Passion Hostel, plus Divine Girls Hostel & Girls Academic Wing.',
    },
  });
  passionDivineGroup.add(divine);

  tagHotspot(
    passionDivineGroup,
    {
      id: 'passion-divine',
      title: 'Passion Hostel & Divine Girls Complex',
      subtitle: '21°17\'05"N 76°11\'58"E · O-quad Passion Hostel, plus Divine Girls Hostel & Girls Academic Wing.',
    },
    interactiveTargets
  );
  root.add(passionDivineGroup);

  // =========================================================================
  // ZONE 7: TRANSFORMATION STUDIO, RED PARADE GROUND & JOSH CLUB
  // Strictly South of Road B in NE Frame (lz > +2.0)!
  // =========================================================================
  const joshStudioGroup = new THREE.Group();

  // 7A. Transformation Studio (lx = +8.2, lz = +5.2 -> cleanly South of Road B & East of Taj!)
  const studio = new THREE.Group();
  const [stuX, stuZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 8.2, 5.2);
  studio.position.set(stuX, 0, stuZ);
  const stWall = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(2.6, 2.7, 3.2, 8)), warmStoneMat);
  stWall.position.y = 1.6;
  stWall.castShadow = true;
  studio.add(stWall);
  const stRoof = new THREE.Mesh(tracker.geo(new THREE.ConeGeometry(3.0, 1.4, 8)), roofMat);
  stRoof.position.y = 3.9;
  stRoof.castShadow = true;
  studio.add(stRoof);
  addBuildingHeadline(studio, 0, 5.7, 0, {
    name: 'Transformation Studio',
    subtitle: 'Octagonal Pavilion',
    category: 'park',
    hotspot: {
      id: 'josh-studio',
      title: 'Transformation Studio, Red Ground & Josh Club',
      subtitle: '21°17\'03"N 76°12\'00"E · Octagonal studio pavilion, parade plaza & solar-roofed Josh Club.',
    },
  });
  joshStudioGroup.add(studio);

  // 7B. Large Red-Earth Parade Ground (lx = +23.8, lz = +11.6 -> 16.4w x 14.6d, cleanly South of Road B parking apron!)
  const redGroundGroup = new THREE.Group();
  const [rgX, rgZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 23.8, 11.6);
  redGroundGroup.position.set(rgX, 0.04, rgZ);
  redGroundGroup.rotation.y = NE_RY;

  const redGround = new THREE.Mesh(
    tracker.geo(new THREE.PlaneGeometry(16.4, 14.6)),
    tracker.mat(new THREE.MeshStandardMaterial({ map: textures.redGroundColor, roughness: 0.92 }))
  );
  redGround.rotation.x = -Math.PI / 2;
  redGround.receiveShadow = true;
  redGroundGroup.add(redGround);
  addBuildingHeadline(redGroundGroup, 0, 3.6, 0, {
    name: 'Red Parade Ground',
    subtitle: 'Athletics & Assembly',
    category: 'sports',
    hotspot: {
      id: 'josh-studio',
      title: 'Transformation Studio, Red Ground & Josh Club',
      subtitle: '21°17\'03"N 76°12\'00"E · Octagonal studio pavilion, parade plaza & solar-roofed Josh Club.',
    },
  });
  joshStudioGroup.add(redGroundGroup);

  // 7C. Vision Vista — Staff Stay & Classes of Girls (lx = +18.2, lz = +22.2, directly beside Josh Club!)
  const visionVista = new THREE.Group();
  const [vvX, vvZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 18.2, 22.2);
  visionVista.position.set(vvX, 0, vvZ);
  visionVista.rotation.y = NE_RY;

  const vvPlinth = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(8.2, 0.24, 5.4)), plinthMat);
  vvPlinth.position.y = 0.12;
  vvPlinth.receiveShadow = true;
  visionVista.add(vvPlinth);

  const vvBody = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(7.6, 3.8, 4.8)), stuccoMat);
  vvBody.position.y = 2.1;
  vvBody.castShadow = true;
  vvBody.receiveShadow = true;
  visionVista.add(vvBody);

  // Terracotta sloped fascia strip along south edge & north canopy matching Google Earth screenshot
  const vvSouthAwning = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(7.7, 0.36, 0.72)), terraMat);
  vvSouthAwning.position.set(0, 3.92, 2.25);
  vvSouthAwning.rotation.x = 0.35;
  vvSouthAwning.castShadow = true;
  visionVista.add(vvSouthAwning);

  const vvNorthTrim = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(7.7, 0.22, 0.42)), terraMat);
  vvNorthTrim.position.set(0, 4.02, -2.28);
  visionVista.add(vvNorthTrim);

  // Grey rooftop deck + rectangular roof skylight arrays & HVAC/service penthouse matching aerial screenshot
  const vvRoof = new THREE.Mesh(
    tracker.geo(new THREE.PlaneGeometry(7.2, 4.2)),
    tracker.mat(new THREE.MeshStandardMaterial({ map: textures.udaanRoofColor, roughness: 0.52 }))
  );
  vvRoof.rotation.x = -Math.PI / 2;
  vvRoof.position.y = 4.03;
  visionVista.add(vvRoof);

  const vvPenthouse = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.4, 0.45, 1.5)), warmStoneMat);
  vvPenthouse.position.set(-1.3, 4.22, 0);
  vvPenthouse.castShadow = true;
  visionVista.add(vvPenthouse);

  const vvUnitGeo = tracker.geo(new THREE.BoxGeometry(0.45, 0.28, 0.55));
  for (const ux of [-2.8, -2.2, 1.6, 2.2, 2.8]) {
    for (const uz of [-1.2, 1.1]) {
      const unit = new THREE.Mesh(vvUnitGeo, darkRoofTrimMat);
      unit.position.set(ux, 4.16, uz);
      visionVista.add(unit);
    }
  }

  addWindowFacade(visionVista, tracker, glassWinMat, stuccoMat, {
    faceWidth: 6.8,
    floors: 3,
    bays: 6,
    floorHeight: 1.12,
    startY: 0.35,
    zOffset: 2.42,
  });
  addWindowFacade(visionVista, tracker, glassWinMat, stuccoMat, {
    faceWidth: 6.8,
    floors: 3,
    bays: 6,
    floorHeight: 1.12,
    startY: 0.35,
    zOffset: -2.42,
    rotY: Math.PI,
  });

  tagHotspot(
    visionVista,
    {
      id: 'vision-vista',
      title: 'Vision Vista (Staff Stay & Girls Classes)',
      subtitle: '21°17\'02"N 76°12\'00"E · Dedicated building beside Josh Club for faculty staff residences & girls classrooms.',
    },
    interactiveTargets
  );
  addBuildingHeadline(visionVista, 0, 5.9, 0, {
    name: 'Vision Vista',
    subtitle: 'Staff Stay & Girls Classes',
    category: 'hostel',
    hotspot: visionVista.userData.hotspot as CampusHotspot,
  });
  root.add(visionVista);

  // 7D. Josh Club (lx = +28.2, lz = +22.2 -> Dual-bay solar-panel recreation hall cleanly East of Vision Vista!)
  const josh = new THREE.Group();
  const [joshX, joshZ] = frameToWorld(NE_OX, NE_OZ, NE_RY, 28.2, 22.2);
  josh.position.set(joshX, 0, joshZ);
  josh.rotation.y = NE_RY;

  const jPlinth = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(10.8, 0.24, 5.4)), plinthMat);
  jPlinth.position.y = 0.12;
  jPlinth.receiveShadow = true;
  josh.add(jPlinth);

  const jRight = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(10.2, 3.8, 4.8)), stuccoMat);
  jRight.position.set(0, 2.02, 0);
  jRight.castShadow = true;
  jRight.receiveShadow = true;
  josh.add(jRight);

  const jRightSolar = new THREE.Mesh(tracker.geo(new THREE.PlaneGeometry(9.8, 4.4)), solarMat);
  jRightSolar.rotation.x = -Math.PI / 2;
  jRightSolar.position.set(0, 3.95, 0);
  josh.add(jRightSolar);

  addWindowFacade(josh, tracker, glassWinMat, stuccoMat, {
    faceWidth: 9.2,
    floors: 3,
    bays: 8,
    floorHeight: 1.12,
    startY: 0.35,
    zOffset: 2.42,
  });

  addBuildingHeadline(josh, 0, 5.6, 0, {
    name: 'Josh Club',
    subtitle: 'Indoor Sports & Solar Hall',
    category: 'sports',
    hotspot: {
      id: 'josh-studio',
      title: 'Transformation Studio, Red Ground, Vision Vista & Josh Club',
      subtitle: '21°17\'03"N 76°12\'00"E · Octagonal studio pavilion, Red Parade Ground, Vision Vista & solar-roofed Josh Club.',
    },
  });
  joshStudioGroup.add(josh);

  tagHotspot(
    joshStudioGroup,
    {
      id: 'josh-studio',
      title: 'Transformation Studio, Red Ground & Josh Club',
      subtitle: '21°17\'03"N 76°12\'00"E · Octagonal studio pavilion, Red Parade Ground & solar-roofed Josh Club.',
    },
    interactiveTargets
  );
  root.add(joshStudioGroup);

  // =========================================================================
  // 8. SYSTEMATIC PARKED CARS (Strictly inside paved lots) & MOVING MVA BUS
  // =========================================================================
  const busYellowMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0xf5b31d, roughness: 0.34, metalness: 0.12 }));
  const darkWinMat = tracker.mat(
    new THREE.MeshPhysicalMaterial({ color: 0x111827, roughness: 0.08, metalness: 0.2, clearcoat: 1 })
  );
  const tireMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.86 }));

  const makeBus = () => {
    const b = new THREE.Group();
    const hull = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.12, 0.88, 2.75)), busYellowMat);
    hull.position.y = 0.66;
    hull.castShadow = true;
    b.add(hull);
    const glass = new THREE.Mesh(tracker.geo(new THREE.BoxGeometry(1.14, 0.32, 2.4)), darkWinMat);
    glass.position.y = 0.8;
    b.add(glass);
    const wheelGeo = tracker.geo(new THREE.CylinderGeometry(0.21, 0.21, 0.14, 10));
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.53, 0.88],
      [0.53, 0.88],
      [-0.53, -0.88],
      [0.53, -0.88],
    ]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.21, wz);
      b.add(w);
    }
    return b;
  };

  const carSpots: Array<[number, number, number, number]> = [];
  // South Main Car-Parking Plaza (cars flank the central drive aisle lz = 15.6 cleanly!)
  const colors = [0xf8fafc, 0xe2e8f0, 0x334155, 0xf8fafc, 0xcbd5e1, 0x475569];
  for (let i = 0; i < 6; i++) {
    const [cx1, cz1] = frameToWorld(SW_OX, SW_OZ, SW_RY, -25.0 + i * 2.1, 13.2);
    carSpots.push([cx1, cz1, SW_RY, colors[i % colors.length]]);
    const [cx2, cz2] = frameToWorld(SW_OX, SW_OZ, SW_RY, -25.0 + i * 2.1, 18.6);
    carSpots.push([cx2, cz2, SW_RY, colors[(i + 2) % colors.length]]);
  }
  // Udaan Courtyard Parking Apron (north of Road_WestConn2 at lz = -27.2, cleanly East of MiyaWing)
  for (let i = 0; i < 4; i++) {
    const [ux, uz] = frameToWorld(SW_OX, SW_OZ, SW_RY, -32.0 + i * 1.9, -27.2);
    carSpots.push([ux, uz, SW_RY, colors[(i + 1) % colors.length]]);
  }
  // Red Ground North Edge Parking Row (strictly inside Red Ground north apron: NE lx in [17, 27], lz = +5.2)
  for (let i = 0; i < 5; i++) {
    const [rx, rz] = frameToWorld(NE_OX, NE_OZ, NE_RY, 17.5 + i * 2.2, 5.2);
    carSpots.push([rx, rz, NE_RY, colors[i % colors.length]]);
  }

  const carBodyGeo = tracker.geo(new THREE.BoxGeometry(0.82, 0.28, 1.65));
  const carCabGeo = tracker.geo(new THREE.BoxGeometry(0.72, 0.24, 0.88));
  carSpots.forEach(([cx, cz, ry, col]) => {
    const c = new THREE.Group();
    const cMat = tracker.mat(
      new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.24, metalness: 0.35, clearcoat: 0.9 })
    );
    const lower = new THREE.Mesh(carBodyGeo, cMat);
    lower.position.y = 0.22;
    lower.castShadow = true;
    c.add(lower);
    const cab = new THREE.Mesh(carCabGeo, cMat);
    cab.position.set(0, 0.44, -0.05);
    c.add(cab);
    c.position.set(cx, 0.04, cz);
    c.rotation.y = ry;
    root.add(c);
  });

  const movingBus = makeBus();
  root.add(movingBus);

  // =========================================================================
  // 9. CAMPUS STREET LAMPS, PALM TREES & INSTANCED FOLIAGE (Strictly Outside Buildings & Roads!)
  // =========================================================================
  const lampPostMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 }));
  const lampSpots: Array<[number, number]> = [
    frameToWorld(SW_OX, SW_OZ, SW_RY, -11.6, 8.0),
    frameToWorld(SW_OX, SW_OZ, SW_RY, -11.6, -4.0),
    frameToWorld(SW_OX, SW_OZ, SW_RY, -11.6, -15.5),
    frameToWorld(NE_OX, NE_OZ, NE_RY, 6.0, -2.0),
    frameToWorld(NE_OX, NE_OZ, NE_RY, 21.5, -2.0),
  ];
  for (const [lx, lz] of lampSpots) {
    const post = new THREE.Mesh(tracker.geo(new THREE.CylinderGeometry(0.05, 0.08, 3.2, 8)), lampPostMat);
    post.position.set(lx, 1.64, lz);
    root.add(post);
    const bulbMat = tracker.mat(
      new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd07b, emissiveIntensity: 0 })
    );
    lampBulbs.push(bulbMat);
    const bulb = new THREE.Mesh(tracker.geo(new THREE.SphereGeometry(0.16, 10, 8)), bulbMat);
    bulb.position.set(lx, 3.3, lz);
    root.add(bulb);
  }

  const trunkMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0x7c5a32, roughness: 0.9 }));
  const frondMat = tracker.mat(
    new THREE.MeshStandardMaterial({ color: 0x3b8b3b, roughness: 0.65, side: THREE.DoubleSide })
  );
  const makePalm = (h: number) => {
    const tGroup = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.18, h * 0.35, 0.08),
      new THREE.Vector3(0.28, h * 0.72, -0.05),
      new THREE.Vector3(0.16, h, -0.08),
    ]);
    const trunk = new THREE.Mesh(tracker.geo(new THREE.TubeGeometry(curve, 12, 0.14, 8, false)), trunkMat);
    trunk.castShadow = true;
    tGroup.add(trunk);
    const crown = new THREE.Group();
    crown.position.set(0.16, h, -0.08);
    const frondGeo = tracker.geo(new THREE.ConeGeometry(0.42, 1.95, 5));
    frondGeo.rotateX(Math.PI * 0.44);
    frondGeo.translate(0, -0.15, 0.85);
    for (let f = 0; f < 9; f++) {
      const frond = new THREE.Mesh(frondGeo, frondMat);
      frond.rotation.y = (f / 9) * Math.PI * 2;
      frond.rotation.x = f % 2 === 0 ? -0.18 : 0.12;
      frond.castShadow = true;
      crown.add(frond);
    }
    tGroup.add(crown);
    return { tree: tGroup, crown };
  };

  const palmSpots: Array<[number, number, number]> = [
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, -15.5, 5.4), 3.9],
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, -15.5, -5.4), 4.1],
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, -5.0, -14.0), 4.2],
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, 3.0, -23.0), 4.0],
  ];
  for (const [px, pz, ph] of palmSpots) {
    const p = makePalm(ph);
    p.tree.position.set(px, 0.1, pz);
    root.add(p.tree);
    palmCrowns.push(p.crown);
  }

  // Instanced Campus Trees (Passion courtyard interior + landscaped avenues + outer green belt)
  const treeCoords: Array<[number, number, number]> = [
    // Inside Passion Hostel open tree courtyard
    [...frameToWorld(NE_OX, NE_OZ, NE_RY, 9.0, -9.0), 1.0],
    [...frameToWorld(NE_OX, NE_OZ, NE_RY, 10.6, -8.0), 1.05],
    [...frameToWorld(NE_OX, NE_OZ, NE_RY, 9.5, -7.4), 0.92],
    // Tree promenade between Academy Ground NE Courts and Passion Hostel
    [...frameToWorld(NE_OX, NE_OZ, NE_RY, 3.45, -7.2), 1.05],
    [...frameToWorld(NE_OX, NE_OZ, NE_RY, 3.45, -10.8), 1.05],
    // South Entrance Green Avenue & Garden Borders
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, -30.0, 24.5), 1.45],
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, -16.0, 24.5), 1.4],
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, 6.0, 24.5), 1.45],
    // Garden Promenade South of Taj & East of Main Block
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, 12.5, -14.0), 1.45],
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, 13.5, 4.0), 1.4],
    // North & East Campus Perimeter Groves (inside island disc)
    [...frameToWorld(NE_OX, NE_OZ, NE_RY, 15.8, -15.5), 1.35],
    [...frameToWorld(NE_OX, NE_OZ, NE_RY, 36.8, -10.2), 1.35],
    [...frameToWorld(NE_OX, NE_OZ, NE_RY, 36.5, 11.5), 1.4],
    // West Island Green Belt behind Mantra/Petals
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, -43.5, 6.0), 1.5],
    [...frameToWorld(SW_OX, SW_OZ, SW_RY, -43.5, -8.5), 1.45],
  ];

  const tTrunkMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0x5c3f23, roughness: 0.92 }));
  const tLeafMat = tracker.mat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02 }));
  const tTrunkGeo = tracker.geo(new THREE.CylinderGeometry(0.14, 0.24, 1.6, 8));
  const tLeafGeo = tracker.geo(new THREE.IcosahedronGeometry(1, 2));
  const instTrunks = new THREE.InstancedMesh(tTrunkGeo, tTrunkMat, treeCoords.length);
  const instLeaves = new THREE.InstancedMesh(tLeafGeo, tLeafMat, treeCoords.length * 3);
  instTrunks.castShadow = true;
  instLeaves.castShadow = true;

  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  const greens = [0x2d6a2e, 0x3b7a34, 0x265c27, 0x46893c, 0x336f2f];
  treeCoords.forEach(([x, z, s], i) => {
    dummy.position.set(x, 0.8 * s, z);
    dummy.scale.set(s, s, s);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.updateMatrix();
    instTrunks.setMatrixAt(i, dummy.matrix);

    [
      [0, 2.05 * s, 0, 1.18 * s],
      [0.45 * s, 1.75 * s, 0.35 * s, 0.88 * s],
      [-0.45 * s, 1.8 * s, -0.3 * s, 0.92 * s],
    ].forEach(([ox, oy, oz, os], j) => {
      dummy.position.set(x + ox, oy, z + oz);
      dummy.scale.set(os, os * 0.84, os);
      dummy.rotation.set(j * 0.4, i * 0.7 + j, 0);
      dummy.updateMatrix();
      const idx = i * 3 + j;
      instLeaves.setMatrixAt(idx, dummy.matrix);
      cColor.setHex(greens[(i + j) % greens.length]);
      instLeaves.setColorAt(idx, cColor);
    });
  });
  instTrunks.instanceMatrix.needsUpdate = true;
  instLeaves.instanceMatrix.needsUpdate = true;
  if (instLeaves.instanceColor) instLeaves.instanceColor.needsUpdate = true;
  instTrunks.computeBoundingSphere();
  instLeaves.computeBoundingSphere();
  root.add(instTrunks);
  root.add(instLeaves);

  // Soft Drifting Clouds
  const cloudMat = tracker.mat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.84,
    })
  );
  const cloudPuffGeo = tracker.geo(new THREE.IcosahedronGeometry(1.6, 2));
  for (let i = 0; i < 6; i++) {
    const cg = new THREE.Group();
    for (let p = 0; p < 4; p++) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set((p - 1.5) * 1.5, Math.sin(p) * 0.4, (p % 2) * 0.8);
      puff.scale.set(1.2 - Math.abs(p - 1.5) * 0.2, 0.68, 0.95);
      cg.add(puff);
    }
    cg.position.set(-45 + i * 18, 32 + (i % 3) * 3, -34 + (i % 2) * 40);
    root.add(cg);
    clouds.push(cg);
  }

  return {
    root,
    palmCrowns,
    flagMesh,
    flagRestPos,
    movingBus,
    busCurve,
    clouds,
    waterSurfaces,
    orbitalRings,
    floatingOrbs,
    windowMaterials,
    lampBulbs,
    domeFloodLights,
    headlineSprites,
    interactiveTargets,
    dispose: () => tracker.dispose(),
  };
}
