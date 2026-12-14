import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCampusScene, CampusCameraAngleId, CampusHotspot } from '../three/campusBuilder';

export type LightingPaletteId = 'daylight-campus' | 'golden-hour' | 'evening-study';
export type CameraPresetId = CampusCameraAngleId;

export const LIGHTING_PALETTES: Record<
  LightingPaletteId,
  {
    id: LightingPaletteId;
    label: string;
    swatchSky: string;
    skyTop: number;
    skyHorizon: number;
    sunHex: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    exposure: number;
    windowGlow: number;
    lampGlow: number;
    floodIntensity: number;
  }
> = {
  'daylight-campus': {
    id: 'daylight-campus',
    label: 'Bright Daylight',
    swatchSky: '#60A5FA',
    skyTop: 0x3b82d6,
    skyHorizon: 0xdbeafe,
    sunHex: 0xfff8ea,
    sunIntensity: 2.35,
    sunPos: [-28, 38, 22],
    hemiSky: 0x93c5fd,
    hemiGround: 0x5c7f43,
    hemiIntensity: 0.85,
    exposure: 1.05,
    windowGlow: 0,
    lampGlow: 0,
    floodIntensity: 0,
  },
  'golden-hour': {
    id: 'golden-hour',
    label: 'Golden Sun',
    swatchSky: '#FBBF24',
    skyTop: 0x45628f,
    skyHorizon: 0xfcd39a,
    sunHex: 0xffb76c,
    sunIntensity: 2.65,
    sunPos: [-38, 16, 14],
    hemiSky: 0xfdc57a,
    hemiGround: 0x5b4634,
    hemiIntensity: 0.72,
    exposure: 1.08,
    windowGlow: 0.25,
    lampGlow: 0.4,
    floodIntensity: 4,
  },
  'evening-study': {
    id: 'evening-study',
    label: 'Evening Campus',
    swatchSky: '#0F172A',
    skyTop: 0x070d1f,
    skyHorizon: 0x1b3262,
    sunHex: 0x93c5fd,
    sunIntensity: 0.75,
    sunPos: [22, 28, -18],
    hemiSky: 0x2b4578,
    hemiGround: 0x111827,
    hemiIntensity: 0.55,
    exposure: 1.15,
    windowGlow: 1.15,
    lampGlow: 1.9,
    floodIntensity: 22,
  },
};

export const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number]; label: string; description: string }
> = {
  overview: {
    pos: [2.5, 38.0, 74.0],
    target: [1.5, -0.5, -2.5],
    label: 'Whole Campus 3D',
    description: '21°17\'03"N 76°11\'57"E · Complete stitched Macro Vision Academy campus from Google Earth',
  },
  satellite: {
    pos: [1.5, 86.0, -2.5],
    target: [1.5, 0.0, -3.0],
    label: 'Google Earth Top',
    description: '21°17\'03"N 76°11\'57"E · True nadir top-down satellite angle matching Google Earth',
  },
  'main-block': {
    pos: [-6.0, 15.0, 36.0],
    target: [11.0, 3.0, 18.5],
    label: 'Main Block & Park',
    description: '21°17\'01"N 76°11\'58"E · Main Academic Building (Paradise Wing) & tricolour lawn park',
  },
  'petals-mantra': {
    pos: [-4.5, 16.0, 31.0],
    target: [-14.0, 2.2, 12.0],
    label: 'Petals, Mantra & Swad',
    description: '21°17\'01"N 76°11\'55"E · Vision Petals, Vision Mantra (Class 1–5 Academic Wing) & Swad Sansad dining hall',
  },
  'udaan-ground': {
    pos: [-24.5, 20.5, 3.0],
    target: [-14.5, 1.8, -22.5],
    label: 'Academy Ground & Udaan',
    description: '21°17\'03"N 76°11\'55"E · Unified C-shaped Vision Udaan Wing, dual football turfs & courts',
  },
  dome: {
    pos: [5.5, 11.5, 11.5],
    target: [18.5, 3.5, 0.5],
    label: 'Marble Taj Dome',
    description: '21°17\'02"N 76°11\'58"E · 1/3-scale Makrana white marble Taj Mahal monument & lawns',
  },
  'white-house': {
    pos: [15.5, 12.5, 11.0],
    target: [3.2, 3.6, 0.6],
    label: 'White House Pavilion',
    description: '21°17\'02"N 76°11\'56"E · White neoclassical domed building whose main gate and golden eagle in full flight face the Marble Taj Dome',
  },
  'passion-divine': {
    pos: [22.0, 22.5, -3.0],
    target: [25.5, 2.5, -28.0],
    label: 'Passion & Divine Wing',
    description: '21°17\'05"N 76°11\'58"E · O-quad Passion Hostel, plus Divine Girls Hostel & Girls Academic Wing',
  },
  'josh-studio': {
    pos: [20.0, 20.0, 18.0],
    target: [28.0, 2.0, -5.0],
    label: 'Studio, Ground & Josh Club',
    description: '21°17\'03"N 76°12\'00"E · Octagonal Transformation Studio, Red Parade Ground & solar-roofed Josh Club',
  },
  'vision-vista': {
    pos: [35.5, 12.0, 17.0],
    target: [36.5, 2.2, -1.5],
    label: 'Vision Vista & Josh Club',
    description: '21°17\'02"N 76°12\'00"E · Vision Vista (Staff Stay & Classes of Girls) directly beside Josh Club',
  },
};

export interface CampusAerialPhoto {
  id: string;
  label: string;
  shortLabel: string;
  anglePreset: CameraPresetId;
  coords: string;
  bearing: string;
  elevation: string;
  areaOrCapacity: string;
  src: string;
  caption: string;
  highlights: string[];
}

export const CAMPUS_AERIAL_PHOTOS: CampusAerialPhoto[] = [
  {
    id: 'ge-south-courtyard',
    label: 'Google Earth View 1 · Main Block, Mantra, Petals & Swad Sansad',
    shortLabel: 'GE · South & Main Block',
    anglePreset: 'main-block',
    coords: '21°17\'01"N 76°11\'57"E',
    bearing: 'Google Earth Satellite Capture · South Arrival Zone',
    elevation: '247 m ASL',
    areaOrCapacity: 'Main Block · Mantra · Petals · Swad',
    src: '/assets/aistudio/Screenshot_2026-11-30_at_5.48.51_PM_37960be3.png',
    caption: 'Zoomed Google Earth capture showing the Main Academic Building, glass corner entrance, central green tricolour park, car plaza, Vision Petals, Vision Mantra (Class 1–5 Academic Wing), White House & Swad Sansad.',
    highlights: [
      'East side: Macro Vision Academy Main Block with colonnade drive & glass corner rotunda',
      'Center: Green lawn park, White House courtyard pavilion & red paver car-parking plaza',
      'West side: Vision Petals, pitched-roof Vision Mantra (Class 1–5 Academic Wing) & Swad Sansad',
    ],
  },
  {
    id: 'ge-west-ground',
    label: 'Google Earth View 2 · Academy Ground, Vision Udaan & Taj Monument',
    shortLabel: 'GE · Academy Ground',
    anglePreset: 'udaan-ground',
    coords: '21°17\'03"N 76°11\'56"E',
    bearing: 'Google Earth Satellite Capture · Central Athletics & West Zone',
    elevation: '247 m ASL',
    areaOrCapacity: 'Dual Turfs · Udaan · Taj Monument',
    src: '/assets/aistudio/Screenshot_2026-11-30_at_5.49.33_PM_f18caba2.png',
    caption: 'Zoomed Google Earth capture showing the dual striped green synthetic football turfs (Academy Ground), NW Basketball Court, Vision Udaan Wing, Miya Bhai HQ & Marble Taj Monument.',
    highlights: [
      'Dual angled synthetic football fields with bright mowed stripes & adjacent basketball courts',
      'West edge: Vision Udaan Wing & Miya Bhai Association featuring striped skylight & solar roofs',
      'South-East corner: 1/3-scale white Makrana marble Taj Mahal monument beside the loop road',
    ],
  },
  {
    id: 'ge-east-hostels',
    label: 'Google Earth View 3 · Passion, Divine Wing, Vision Vista & Josh Club',
    shortLabel: 'GE · Passion & Divine',
    anglePreset: 'passion-divine',
    coords: '21°17\'05"N 76°11\'59"E',
    bearing: 'Google Earth Satellite Capture · North-East Residential & Club Zone',
    elevation: '247 m ASL',
    areaOrCapacity: 'Passion · Divine · Vision Vista · Josh',
    src: '/assets/aistudio/Screenshot_2026-11-30_at_5.49.55_PM_34ff8863.png',
    caption: 'Zoomed Google Earth capture showing Passion Hostel (hollow tree quad), Divine Wing (Girls Hostel & Girls Academic Wing), Transformation Studio, Red Ground, Vision Vista (Staff Stay & Girls Classes) & Josh Club.',
    highlights: [
      'Passion Hostel: 3-storey square courtyard quad enclosing green trees beside the football courts',
      'Divine Wing: Girls Hostel & Girls Academic Wing with cyan-green skylight atriums + solar PV roof',
      'Vision Vista (Staff Stay & Girls Classes) sitting directly beside Transformation Studio & solar-roofed Josh Club',
    ],
  },
];

const TOUR_SEQUENCE: CameraPresetId[] = [
  'overview',
  'main-block',
  'petals-mantra',
  'white-house',
  'dome',
  'udaan-ground',
  'passion-divine',
  'josh-studio',
  'vision-vista',
  'satellite',
];

// Pre-allocated math helpers outside render loop (Zero GC)
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _busPos = new THREE.Vector3();
const _busAhead = new THREE.Vector3();
const _labelWorld = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();
const _colorTmp = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface Campus3DModelProps {
  paletteId: LightingPaletteId;
  cameraPreset: CameraPresetId;
  autoOrbit: boolean;
  tourActive: boolean;
  resetSignal: number;
  showPhotoMode: boolean;
  showLabels?: boolean;
  photoIndex?: number;
  onSelectPhotoIndex?: (idx: number) => void;
  onSelectPreset?: (preset: CameraPresetId) => void;
  onActiveHotspotChange?: (hotspot: CampusHotspot | null) => void;
  onStopTour?: () => void;
  className?: string;
}

export const Campus3DModel: React.FC<Campus3DModelProps> = ({
  paletteId,
  cameraPreset,
  autoOrbit,
  tourActive,
  resetSignal,
  showPhotoMode,
  showLabels = true,
  photoIndex = 0,
  onSelectPhotoIndex,
  onSelectPreset,
  onActiveHotspotChange,
  onStopTour,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const paletteRef = useRef(paletteId);
  const presetRef = useRef(cameraPreset);
  const autoOrbitRef = useRef(autoOrbit);
  const tourActiveRef = useRef(tourActive);
  const showLabelsRef = useRef(showLabels);
  const needsCamLerpRef = useRef(false);
  const tourTimerRef = useRef(0);
  const tourIdxRef = useRef(0);

  const onSelectPresetRef = useRef(onSelectPreset);
  const onActiveHotspotRef = useRef(onActiveHotspotChange);
  const onStopTourRef = useRef(onStopTour);

  useEffect(() => {
    onSelectPresetRef.current = onSelectPreset;
  }, [onSelectPreset]);
  useEffect(() => {
    onActiveHotspotRef.current = onActiveHotspotChange;
  }, [onActiveHotspotChange]);
  useEffect(() => {
    onStopTourRef.current = onStopTour;
  }, [onStopTour]);

  useEffect(() => {
    paletteRef.current = paletteId;
  }, [paletteId]);

  useEffect(() => {
    presetRef.current = cameraPreset;
    needsCamLerpRef.current = true;
    const presetMeta = CAMERA_PRESETS[cameraPreset];
    if (presetMeta) {
      onActiveHotspotRef.current?.({
        id: cameraPreset,
        title: presetMeta.label,
        subtitle: presetMeta.description,
      });
    }
  }, [cameraPreset, resetSignal]);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);

  useEffect(() => {
    tourActiveRef.current = tourActive;
    if (tourActive) {
      tourIdxRef.current = 0;
      tourTimerRef.current = 0;
      presetRef.current = TOUR_SEQUENCE[0];
      needsCamLerpRef.current = true;
      onSelectPresetRef.current?.(TOUR_SEQUENCE[0]);
    }
  }, [tourActive]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || showPhotoMode) return;
    if (!document.createElement('canvas').getContext('webgl2')) {
      setWebglFailed(true);
      return;
    }

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const initPal = LIGHTING_PALETTES[paletteRef.current];
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = initPal.exposure;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.outline = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(initPal.hemiSky, initPal.hemiGround, initPal.hemiIntensity);
    hemi.position.set(0, 45, 0);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(initPal.sunHex, initPal.sunIntensity);
    sun.position.set(...initPal.sunPos);
    sun.castShadow = !isSoftwareGl;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.left = -58;
    sun.shadow.camera.right = 58;
    sun.shadow.camera.top = 58;
    sun.shadow.camera.bottom = -58;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 160;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const campus = buildCampusScene(maxAniso);
    scene.add(campus.root);

    const rect = container.getBoundingClientRect();
    const camera = new THREE.PerspectiveCamera(42, Math.max(1, rect.width) / Math.max(1, rect.height), 0.5, 420);
    const startCam = CAMERA_PRESETS[presetRef.current];
    camera.position.set(...startCam.pos);
    renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...startCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 8;
    controls.maxDistance = 120;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minPolarAngle = 0.04; // Allows true Google Earth top-down nadir angle!
    controls.autoRotate = !isSoftwareGl && !reducedMotion && autoOrbitRef.current;
    controls.autoRotateSpeed = 0.55;
    controls.addEventListener('start', () => {
      needsCamLerpRef.current = false;
      if (tourActiveRef.current) {
        tourActiveRef.current = false;
        onStopTourRef.current?.();
      }
      renderer.domElement.style.cursor = 'grabbing';
    });
    controls.addEventListener('end', () => {
      renderer.domElement.style.cursor = 'grab';
    });

    // Raycaster for clicking any 3D building/landmark to inspect from its best angle
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let pointerDownX = 0;
    let pointerDownY = 0;
    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moved > 5) return; // Was a drag orbit, not a click
      const r = renderer.domElement.getBoundingClientRect();
      _rayMouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      _rayMouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      raycaster.setFromCamera(_rayMouse, camera);
      const hits = raycaster.intersectObjects(campus.interactiveTargets, true);
      if (hits.length > 0) {
        const hs = hits[0].object.userData.hotspot as CampusHotspot | undefined;
        if (hs) {
          if (tourActiveRef.current) {
            tourActiveRef.current = false;
            onStopTourRef.current?.();
          }
          presetRef.current = hs.id;
          needsCamLerpRef.current = true;
          onSelectPresetRef.current?.(hs.id);
          onActiveHotspotRef.current?.(hs);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      const r = container.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      camera.aspect = r.width / r.height;
      camera.updateProjectionMatrix();
      renderer.setSize(r.width, r.height, false);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const pal = LIGHTING_PALETTES[paletteRef.current];

      // Smoothly transition lighting palette (Zero GC)
      const lightAlpha = 1 - Math.exp(-4.5 * dt);
      _colorTmp.setHex(pal.sunHex);
      sun.color.lerp(_colorTmp, lightAlpha);
      sun.intensity = THREE.MathUtils.lerp(sun.intensity, pal.sunIntensity, lightAlpha);
      _targetPos.set(...pal.sunPos);
      sun.position.lerp(_targetPos, lightAlpha);
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, pal.hemiIntensity, lightAlpha);
      renderer.toneMappingExposure = THREE.MathUtils.lerp(renderer.toneMappingExposure, pal.exposure, lightAlpha);

      campus.windowMaterials.forEach((m) => {
        m.emissiveIntensity = THREE.MathUtils.lerp(m.emissiveIntensity, pal.windowGlow, lightAlpha);
      });
      campus.lampBulbs.forEach((b) => {
        b.emissiveIntensity = THREE.MathUtils.lerp(b.emissiveIntensity, pal.lampGlow, lightAlpha);
      });
      campus.domeFloodLights.forEach((l) => {
        l.intensity = THREE.MathUtils.lerp(l.intensity, pal.floodIntensity, lightAlpha);
      });

      // Live procedural animations (zero allocations)
      if (!reducedMotion) {
        // Gentle levitation float for the campus island
        campus.root.position.y = Math.sin(elapsed * 0.85) * 0.38;

        // Rotating cosmic rings around campus perimeter
        campus.orbitalRings.forEach((ring, idx) => {
          ring.rotation.z = elapsed * (idx === 0 ? 0.08 : idx === 1 ? -0.14 : 0.11);
        });

        // Orbiting floating sapphire spheres
        campus.floatingOrbs.forEach((orb, idx) => {
          const baseAngle = Number(orb.userData.orbitAngle || 0);
          const radius = Number(orb.userData.orbitRadius || 50);
          const baseY = Number(orb.userData.baseY || 2);
          const cx = Number(orb.userData.islandCx ?? 1.5);
          const cz = Number(orb.userData.islandCz ?? -3.0);
          const a = baseAngle + elapsed * (0.09 + (idx % 3) * 0.03);
          orb.position.set(
            cx + Math.cos(a) * radius,
            baseY + Math.sin(elapsed * 1.3 + idx * 1.1) * 0.95,
            cz + Math.sin(a) * radius
          );
        });

        // Palm fronds sway
        campus.palmCrowns.forEach((c, idx) => {
          c.rotation.z = Math.sin(elapsed * 1.4 + idx) * 0.035;
        });

        // Cloth vertex wave on Indian Tricolour flag
        const posArr = campus.flagMesh.geometry.attributes.position as THREE.BufferAttribute;
        const rest = campus.flagRestPos;
        for (let i = 0; i < posArr.count; i++) {
          const rx = rest[i * 3];
          const ry = rest[i * 3 + 1];
          const pinFactor = Math.max(0, (rx + 0.725) / 1.45);
          const wave = Math.sin(elapsed * 4.5 - rx * 4.2 + ry * 1.5) * 0.12 * pinFactor;
          posArr.setZ(i, rest[i * 3 + 2] + wave);
        }
        posArr.needsUpdate = true;

        // Shuttle bus driving campus perimeter loop
        const u = (elapsed * 0.032) % 1;
        const uNext = (u + 0.005) % 1;
        campus.busCurve.getPointAt(u, _busPos);
        campus.busCurve.getPointAt(uNext, _busAhead);
        campus.movingBus.position.copy(_busPos);
        campus.movingBus.lookAt(_busAhead);

        // Drifting sky clouds
        campus.clouds.forEach((cl, idx) => {
          cl.position.x += dt * (0.65 + (idx % 3) * 0.25);
          if (cl.position.x > 60) cl.position.x = -60;
        });

        // Gentle water specular shimmer
        campus.waterSurfaces.forEach((ws, idx) => {
          ws.position.y = (idx === 0 ? 0.19 : 0.2) + Math.sin(elapsed * 2.2 + idx) * 0.004;
        });
      }

      // Automated Cinematic All-Angles Tour
      if (tourActiveRef.current && !reducedMotion) {
        tourTimerRef.current += dt;
        if (tourTimerRef.current >= 4.2) {
          tourTimerRef.current = 0;
          tourIdxRef.current = (tourIdxRef.current + 1) % TOUR_SEQUENCE.length;
          const nextId = TOUR_SEQUENCE[tourIdxRef.current];
          presetRef.current = nextId;
          needsCamLerpRef.current = true;
          onSelectPresetRef.current?.(nextId);
          const meta = CAMERA_PRESETS[nextId];
          onActiveHotspotRef.current?.({
            id: nextId,
            title: meta.label,
            subtitle: meta.description,
          });
        }
      }

      // Smooth damped camera preset transitions
      if (needsCamLerpRef.current) {
        const targetPreset = CAMERA_PRESETS[presetRef.current];
        _targetPos.set(...targetPreset.pos);
        _targetLook.set(...targetPreset.target);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, 4.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, 4.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, 4.2, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, 4.8, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, 4.8, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, 4.8, dt);
        if (camera.position.distanceTo(_targetPos) < 0.09 && controls.target.distanceTo(_targetLook) < 0.09) {
          needsCamLerpRef.current = false;
        }
      }

      controls.autoRotate = !isSoftwareGl && !reducedMotion && autoOrbitRef.current && !tourActiveRef.current && !needsCamLerpRef.current;
      controls.update();

      // Keep map-style building headlines crisp and legible at all orbit/zoom distances (Zero GC)
      for (let i = 0; i < campus.headlineSprites.length; i++) {
        const spr = campus.headlineSprites[i];
        spr.visible = showLabelsRef.current;
        if (spr.visible) {
          spr.getWorldPosition(_labelWorld);
          const dist = camera.position.distanceTo(_labelWorld);
          const w = THREE.MathUtils.clamp(dist * 0.145, 4.2, 13.4);
          spr.scale.set(w, w * 0.25, 1);
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      campus.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [showPhotoMode, reducedMotion]);

  // Auto-advance Campus Photos smoothly when in Photo Mode
  useEffect(() => {
    if ((!showPhotoMode && !webglFailed) || !onSelectPhotoIndex || reducedMotion) return;
    const id = window.setInterval(() => {
      onSelectPhotoIndex((photoIndex + 1) % CAMPUS_AERIAL_PHOTOS.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [showPhotoMode, webglFailed, photoIndex, onSelectPhotoIndex, reducedMotion]);

  if (showPhotoMode || webglFailed) {
    const activePhoto = CAMPUS_AERIAL_PHOTOS[photoIndex] || CAMPUS_AERIAL_PHOTOS[0];
    return (
      <div className={`relative w-full h-full flex items-center justify-center p-2 ${className}`}>
        <div
          className="relative w-full h-full rounded-[28px] overflow-hidden border border-cyan-400/40 shadow-[0_0_50px_rgba(14,165,233,0.35)] bg-[#06143A]"
          style={{ perspective: '1200px' }}
        >
          <img
            key={activePhoto.id}
            src={activePhoto.src}
            alt={activePhoto.label}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-[5200ms] ease-out scale-105 hover:scale-110"
            style={{
              animation: reducedMotion ? undefined : 'mvaPhotoPan 11s ease-in-out infinite alternate',
            }}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030B24]/90 via-[#030B24]/25 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#030B24]/55 to-transparent" />
          <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col gap-2">
            <div className="text-xs font-semibold text-white drop-shadow-sm truncate">
              {activePhoto.label} · <span className="text-amber-300 font-mono">{activePhoto.coords}</span>
            </div>
            {onSelectPhotoIndex && (
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[#061336]/85 backdrop-blur-md border border-blue-400/30 self-start">
                {CAMPUS_AERIAL_PHOTOS.map((ph, idx) => (
                  <button
                    key={ph.id}
                    type="button"
                    onClick={() => onSelectPhotoIndex(idx)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      photoIndex === idx
                        ? 'bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white shadow-sm'
                        : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    {ph.shortLabel}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return <div ref={mountRef} className={`w-full h-full ${className}`} />;
};
