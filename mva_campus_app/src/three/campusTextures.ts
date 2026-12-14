import * as THREE from 'three';

export interface CampusTextures {
  landscapeColor: THREE.CanvasTexture;
  paverColor: THREE.CanvasTexture;
  paverBump: THREE.CanvasTexture;
  roadAsphalt: THREE.CanvasTexture;
  metalRoofColor: THREE.CanvasTexture;
  terracottaTile: THREE.CanvasTexture;
  solarPanelColor: THREE.CanvasTexture;
  skylightGridColor: THREE.CanvasTexture;
  petalsRoofColor: THREE.CanvasTexture;
  udaanRoofColor: THREE.CanvasTexture;
  marbleArchColor: THREE.CanvasTexture;
  stuccoRoughness: THREE.CanvasTexture;
  dualFootballTurfColor: THREE.CanvasTexture;
  courtColor: THREE.CanvasTexture;
  redGroundColor: THREE.CanvasTexture;
  poolTileColor: THREE.CanvasTexture;
  signBoardColor: THREE.CanvasTexture;
  flagColor: THREE.CanvasTexture;
}

export function createCampusTextures(
  trackTex: <T extends THREE.Texture>(t: T) => T,
  maxAniso: number
): CampusTextures {
  const mkCanvasTex = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
    repeatX = 1,
    repeatY = 1,
    isColor = true
  ) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAniso;
    return trackTex(tex);
  };

  // Surrounding Burhanpur Mohammadpura countryside terrain (matches Google Earth browns & greens)
  const landscapeColor = mkCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#5c7241';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4800; i++) {
        const px = (i * 157 + (i % 7) * 19) % w;
        const py = (i * 293 + (i % 11) * 13) % h;
        const r = 3 + (i % 10);
        ctx.fillStyle =
          i % 4 === 0
            ? 'rgba(118, 138, 72, 0.22)'
            : i % 4 === 1
              ? 'rgba(66, 92, 42, 0.20)'
              : i % 4 === 2
                ? 'rgba(148, 126, 92, 0.16)'
                : 'rgba(84, 112, 54, 0.14)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    14,
    14
  );

  // Warm dusty-terracotta plaza pavers seen across MVA courtyards in Google Earth
  const paverColor = mkCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#9c7869';
      ctx.fillRect(0, 0, w, h);
      const bw = 32;
      const bh = 16;
      for (let y = 0; y < h; y += bh) {
        const offset = (y / bh) % 2 === 0 ? 0 : bw / 2;
        for (let x = -bw; x < w + bw; x += bw) {
          ctx.fillStyle = (x + y) % 3 === 0 ? '#936e5f' : '#a78272';
          ctx.fillRect(x + offset + 1, y + 1, bw - 2, bh - 2);
        }
      }
    },
    14,
    14
  );

  const paverBump = mkCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#666';
      ctx.fillRect(0, 0, w, h);
      const bw = 32;
      const bh = 16;
      for (let y = 0; y < h; y += bh) {
        const offset = (y / bh) % 2 === 0 ? 0 : bw / 2;
        for (let x = -bw; x < w + bw; x += bw) {
          ctx.fillStyle = '#d0d0d0';
          ctx.fillRect(x + offset + 1, y + 1, bw - 2, bh - 2);
        }
      }
    },
    14,
    14,
    false
  );

  const roadAsphalt = mkCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#2d333b';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1200; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect((i * 53) % w, (i * 97) % h, 2, 2);
      }
      ctx.fillStyle = '#d1d5db';
      for (let x = 8; x < w; x += 48) {
        ctx.fillRect(x, h / 2 - 2, 22, 3);
      }
    },
    6,
    1
  );

  const metalRoofColor = mkCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#e5e2d5';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = x % 32 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(90,85,70,0.06)';
        ctx.fillRect(x, 0, 4, h);
      }
    },
    4,
    4
  );

  // Vision Mantra hipped terracotta brown-slate roof texture
  const terracottaTile = mkCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#8b6456';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 18) {
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(0, y, w, 3);
      }
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = 'rgba(255,220,200,0.07)';
        ctx.fillRect(x, 0, 4, h);
      }
    },
    4,
    4
  );

  // Solar PV arrays seen on Divine Hostel, Udaan & Josh Club
  const solarPanelColor = mkCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#253348';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#cbd5e1';
      for (let y = 0; y < h; y += 22) {
        ctx.fillRect(0, y, w, 4);
      }
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1.5;
      for (let x = 0; x < w; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    },
    3,
    3
  );

  // Translucent teal-green atrium skylights seen on Divine Hostel & Swad Sansad
  const skylightGridColor = mkCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#6ba398';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d1e5e0';
      ctx.lineWidth = 4;
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    2,
    2
  );

  // Vision Petals distinctive roof with blue skylight spine & arrayed rooftop units
  const petalsRoofColor = mkCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d7cdb8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#334e68';
    ctx.fillRect(w * 0.44, 0, w * 0.12, h);
    ctx.fillStyle = '#f8fafc';
    for (let y = 20; y < h - 20; y += 34) {
      ctx.fillRect(w * 0.12, y, w * 0.24, 18);
      ctx.fillRect(w * 0.64, y, w * 0.24, 18);
    }
  });

  // Vision Udaan / Miya Bhai ribbed rooftop skylight + solar strips
  const udaanRoofColor = mkCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#d6d1c4';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#384654';
      for (let y = 8; y < h; y += 16) {
        ctx.fillRect(10, y, w - 20, 7);
      }
    },
    1,
    3
  );

  const marbleArchColor = mkCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f8f7f2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dedbd2';
    ctx.fillRect(w * 0.25, h * 0.28, w * 0.5, h * 0.72);
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.28, w * 0.25, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,170,150,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, w - 20, h - 20);
  });

  const stuccoRoughness = mkCanvasTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#cfcfcf';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#bfbfbf' : '#dfdfdf';
        ctx.fillRect((i * 31) % w, (i * 47) % h, 3, 3);
      }
    },
    4,
    4,
    false
  );

  // Dual side-by-side synthetic green football pitches (exact match to Google Earth Academy Ground)
  const dualFootballTurfColor = mkCanvasTex(1024, 768, (ctx, w, h) => {
    ctx.fillStyle = '#255c3c';
    ctx.fillRect(0, 0, w, h);

    // Mowed lawn stripes across both fields
    for (let x = 0; x < w; x += 40) {
      if ((x / 40) % 2 === 0) {
        ctx.fillStyle = 'rgba(140, 210, 150, 0.14)';
        ctx.fillRect(x, 0, 20, h);
      }
    }

    const drawPitch = (yTop: number, pitchH: number) => {
      const marginX = 56;
      const pw = w - marginX * 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.82)';
      ctx.lineWidth = 4;
      ctx.strokeRect(marginX, yTop, pw, pitchH);
      // Halfway line
      ctx.beginPath();
      ctx.moveTo(w / 2, yTop);
      ctx.lineTo(w / 2, yTop + pitchH);
      ctx.stroke();
      // Center circle
      ctx.beginPath();
      ctx.arc(w / 2, yTop + pitchH / 2, 46, 0, Math.PI * 2);
      ctx.stroke();
      // Left & right penalty boxes
      ctx.strokeRect(marginX, yTop + pitchH * 0.25, 95, pitchH * 0.5);
      ctx.strokeRect(w - marginX - 95, yTop + pitchH * 0.25, 95, pitchH * 0.5);
    };

    drawPitch(36, h * 0.43);
    drawPitch(h * 0.52, h * 0.43);
  });

  // Blue & Maroon Basketball Court matching Google Earth courts
  const courtColor = mkCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6d4b4a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2c415c';
    ctx.fillRect(26, 20, w - 52, h - 40);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 20, w - 52, h - 40);
    ctx.beginPath();
    ctx.moveTo(w / 2, 20);
    ctx.lineTo(w / 2, h - 20);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8b4d49';
    ctx.fillRect(26, h / 2 - 36, 68, 72);
    ctx.strokeRect(26, h / 2 - 36, 68, 72);
    ctx.fillRect(w - 94, h / 2 - 36, 68, 72);
    ctx.strokeRect(w - 94, h / 2 - 36, 68, 72);
  });

  // Large Red-Earth Parade / Sports Ground North of Josh Club
  const redGroundColor = mkCanvasTex(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#8f524a';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3200; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(170, 102, 88, 0.16)' : 'rgba(95, 50, 44, 0.15)';
        ctx.fillRect((i * 71) % w, (i * 113) % h, 5, 5);
      }
    },
    3,
    3
  );

  const poolTileColor = mkCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 2;
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let y = 32; y < h; y += 36) {
        ctx.fillRect(8, y, w - 16, 3);
      }
    },
    1,
    1
  );

  const signBoardColor = mkCanvasTex(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MACRO VISION ACADEMY', w / 2, h * 0.42);
    ctx.fillStyle = '#fcd34d';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('BURHANPUR · ACADEMIC EXCELLENCE', w / 2, h * 0.74);
  });

  const flagColor = mkCanvasTex(180, 120, (ctx, w, h) => {
    ctx.fillStyle = '#FF9933';
    ctx.fillRect(0, 0, w, h / 3);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, h / 3, w, h / 3);
    ctx.fillStyle = '#138808';
    ctx.fillRect(0, (h * 2) / 3, w, h / 3);
    ctx.strokeStyle = '#000080';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 14, 0, Math.PI * 2);
    ctx.stroke();
  });

  return {
    landscapeColor,
    paverColor,
    paverBump,
    roadAsphalt,
    metalRoofColor,
    terracottaTile,
    solarPanelColor,
    skylightGridColor,
    petalsRoofColor,
    udaanRoofColor,
    marbleArchColor,
    stuccoRoughness,
    dualFootballTurfColor,
    courtColor,
    redGroundColor,
    poolTileColor,
    signBoardColor,
    flagColor,
  };
}
