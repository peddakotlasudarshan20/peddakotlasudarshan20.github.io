import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const canvas = document.getElementById("scene"), root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const WORLDS = {
  japan: { top: "#1f4f82", mid: "#a9c7d3", low: "#f1e3cf", disc: "#d23a22", deep: "#123a63", sea: "#2b6a98", foam: "#eef5f4", light: "#fff4e4", amb: "#9fb9cc", k: 2.1 },
  china: { top: "#06181d", mid: "#0d3a3d", low: "#2f7467", disc: "#f6e3a8", deep: "#062327", sea: "#125052", foam: "#9fd0b4", light: "#ffd48a", amb: "#4f8f88", k: 1.7 },
};
const C = Object.fromEntries(Object.entries(WORLDS).map(([w, o]) => [w,
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? new THREE.Color(v) : v]))]));

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);

  // Colours shared by every shader, so one blend value repaints the world.
  const small = innerWidth < 760;
  const mirror = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
  const U = { uTime: { value: 0 }, uMix: { value: 0 }, uShift: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uMirror: { value: mirror.texture }, uMirrorAmt: { value: 1 },
    uRip: { value: Array.from({ length: 5 }, () => new THREE.Vector3(0, 0, -99)) } };
  for (const k of ["top", "mid", "low", "disc", "deep", "sea", "foam"]) U[k] = { value: new THREE.Color() };
  const sun = new THREE.DirectionalLight("#fff", 2);
  sun.position.set(-6, 9, 8);
  const amb = new THREE.AmbientLight("#fff", 1.6);
  scene.add(sun, amb);

  const NOISE = `
    float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
  const OUT = `\n#include <colorspace_fragment>\n`;

  // Sky: a printed gradient with a hand-wiped band at the top
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: U, depthWrite: false, depthTest: false,
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader: `varying vec2 v;uniform vec3 top,mid,low;uniform float uMix,uShift;${NOISE}
      void main(){float g=ns(vec2(v.x*3.,v.y*160.))*.03;float y=v.y-uShift+g+ns(v*vec2(2.5,1.))*.05;
      vec3 c=mix(low,mid,smoothstep(.34,.74,y));c=mix(c,top,smoothstep(.86,1.04,y)*(1.-uMix)+smoothstep(.6,1.,y)*uMix);
      vec2 q=v*vec2(260.,150.);float s=step(.9965,h2(floor(q)))*smoothstep(.3,.0,length(fract(q)-.3-.4*vec2(h2(floor(q)+7.),h2(floor(q)+19.))));
      c+=s*uMix*smoothstep(.5,.8,v.y)*.8;gl_FragColor=vec4(c,1.);${OUT}}`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  const disc = new THREE.Mesh(new THREE.CircleGeometry(11, 64), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;uniform vec3 disc,low;uniform float uMix;
      void main(){vec3 c=mix(mix(disc,low,smoothstep(.55,0.,v.y)*.55),disc,uMix);gl_FragColor=vec4(c,1.);${OUT}}`,
  }));
  disc.position.set(27, 25, -130); disc.renderOrder = -9; scene.add(disc);

  // Sea: flat inks with drawn crest lines
  const seaGeo = new THREE.PlaneGeometry(260, 190, small ? 80 : 150, small ? 90 : 150);
  seaGeo.rotateX(-Math.PI / 2);
  const WAVE = `float wave(vec2 p,float t){return sin(p.x*.55+t)*.16+sin(p.y*.8-t*1.2+p.x*.3)*.17+sin((p.x+p.y)*1.4+t*1.6)*.05;}`;
  const sea = new THREE.Mesh(seaGeo, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `uniform float uTime;varying vec3 w;varying float d;varying float hh;${WAVE}
      void main(){vec4 p=modelMatrix*vec4(position,1.);float h=wave(p.xz,uTime);p.y+=h;hh=h;w=p.xyz;vec4 m=viewMatrix*p;d=-m.z;gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform vec3 deep,sea,foam,low,disc;uniform float uTime,uMix,uMirrorAmt;uniform vec2 uRes;uniform sampler2D uMirror;uniform vec3 uRip[5];varying vec3 w;varying float d;varying float hh;${NOISE}
      void main(){vec2 p=w.xz;float n=ns(p*vec2(.35,.9)+vec2(uTime*.15,0.));
      float b=hh*1.6+n*.75;vec3 c=mix(deep,sea,smoothstep(.3,.34,b)*.55+smoothstep(.62,.66,b)*.45);
      vec2 s=gl_FragCoord.xy/uRes;s.y=1.-s.y;s+=vec2((n-.5)*.05+hh*.05,hh*.09+(n-.5)*.05)*smoothstep(70.,4.,d);
      vec3 r=texture2D(uMirror,clamp(s,.002,.998)).rgb;c=mix(c,r,uMirrorAmt*mix(.34,.66,smoothstep(6.,44.,d)));
      for(int i=0;i<5;i++){float age=uTime-uRip[i].z;float q=length(p-uRip[i].xy);float on=step(0.,age)*smoothstep(3.6,.4,age);
        for(int k=0;k<3;k++){float e=abs(q-(age*2.6-float(k)*.75));c=mix(c,foam,smoothstep(.09,.05,e)*on*step(.05,age*2.6-float(k)*.75));}}
      float l=abs(fract(b*3.+.1)-.5);float aa=fwidth(b*3.);float line=1.-smoothstep(.03,.03+aa*1.4,l);
      c=mix(c,foam,line*.42*smoothstep(46.,6.,d));
      c=mix(c,foam,smoothstep(.86,.9,b)*.85*smoothstep(60.,10.,d));
      c=mix(c,low,smoothstep(26.,92.,d));gl_FragColor=vec4(c,1.);${OUT}}`,
  }));
  sea.position.z = -76; scene.add(sea);

  // The two sets. Switching worlds sinks one and raises the other.
  const japan = new THREE.Group(), china = new THREE.Group();
  scene.add(japan, china);

  const peakMat = (a, b, cap, capAt, strength) => new THREE.ShaderMaterial({
    uniforms: { ...U, a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) }, cap: { value: new THREE.Color(cap) }, capAt: { value: capAt }, st: { value: strength } },
    side: THREE.DoubleSide,
    vertexShader: `varying vec3 o;varying float y;attribute float hy;void main(){o=position;y=hy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec3 a,b,cap,low;uniform float capAt,st;varying vec3 o;varying float y;${NOISE}
      void main(){float an=atan(o.z,o.x);float r=ns(vec2(an*9.,y*2.))*.16+ns(vec2(an*26.,y*3.))*.09;
      vec3 c=mix(b,a,smoothstep(.1,.85,y));float hat=step(.62,ns(vec2(an*34.,y*5.)));c=mix(c,b*.75,hat*.35*st);
      c=mix(c,cap,step(capAt,y+r-.12));c=mix(low,c,smoothstep(.0,.42,y+r*.5-.05));gl_FragColor=vec4(c,1.);${OUT}}`,
  });
  const withHeight = (g, h) => {
    const p = g.attributes.position, a = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) a[i] = p.getY(i) / h;
    g.setAttribute("hy", new THREE.BufferAttribute(a, 1)); return g;
  };

  // Japan: the mountain
  const prof = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; prof.push(new THREE.Vector2(2.6 + 39 * Math.pow(1 - t, 1.9), 21 * t)); }
  const fuji = new THREE.Mesh(withHeight(new THREE.LatheGeometry(prof, 90), 21), peakMat("#2d5f8f", "#7fa7bd", "#f6f8f5", 0.72, 1));
  fuji.position.set(20, -1, -96); japan.add(fuji);
  const hillMat = peakMat("#3f7f86", "#8fb7b4", "#3f7f86", 9, 0.6);
  for (const [x, z, r, h] of [[-46, -84, 24, 6], [-22, -88, 18, 4], [52, -80, 22, 6.5]]) {
    const pr = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pr.push(new THREE.Vector2(0.01 + r * Math.pow(1 - t, 0.8), h * t)); }
    const m = new THREE.Mesh(withHeight(new THREE.LatheGeometry(pr, 40), h), hillMat); m.position.set(x, -0.8, z); japan.add(m);
  }

  // China: karst peaks in the blue-green landscape manner
  const karstMats = [peakMat("#1f8a72", "#1c5f77", "#d8a947", 1.03, 1), peakMat("#2b9c80", "#1f6d80", "#d8a947", 1.05, 1), peakMat("#1b6b78", "#174f62", "#d8a947", 1.06, 0.8)];
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(77);
  [[24, -92, 7, 27], [15, -84, 5, 17], [34, -86, 6, 21], [43, -78, 7, 15], [8, -98, 5, 13], [52, -92, 8, 24], [29, -72, 4, 11], [-20, -98, 6, 9], [-33, -90, 7, 13], [-44, -84, 7, 10], [-55, -92, 9, 17], [19, -70, 3, 7]]
    .forEach(([x, z, r, h], n) => {
      const pr = []; for (let i = 0; i <= 26; i++) { const t = i / 26; pr.push(new THREE.Vector2(0.01 + r * Math.pow(1 - Math.pow(t, 3.2), 0.6) * (1.25 - 0.35 * t), h * t)); }
      const g = new THREE.LatheGeometry(pr, 32), p = g.attributes.position, s = rnd() * 9;
      for (let i = 0; i < p.count; i++) {
        const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), a = Math.atan2(Z, X);
        const k = 1 + 0.16 * Math.sin(a * 3 + s + Y * 0.3) + 0.09 * Math.sin(a * 5 - s + Y * 0.8);
        p.setXYZ(i, X * k + Math.sin(Y * 0.25 + s) * 0.6, Y, Z * k);
      }
      const m = new THREE.Mesh(withHeight(g, h), karstMats[n % 3]); m.position.set(x, -1, z); china.add(m);
    });

  const ramp = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat); ramp.needsUpdate = true;
  const toon = (color, o = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, side: THREE.DoubleSide, ...o });
  const ink = new THREE.LineBasicMaterial({ color: "#10213a" }), gold = new THREE.LineBasicMaterial({ color: "#e6b450" });
  const put = (parent, geo, mat, x = 0, y = 0, z = 0, line = ink) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    if (line) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), line));
    parent.add(m); return m;
  };

  // Joins a group's pieces into one mesh per material, which is far cheaper to draw
  const bake = (group, skip = []) => {
    group.updateMatrixWorld(true);
    const inv = group.matrixWorld.clone().invert(), sets = new Map(), out = new THREE.Group();
    const walk = o => {
      if (skip.includes(o)) return;
      if (o.geometry) {
        const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, g = new THREE.BufferGeometry();
        g.setAttribute("position", src.attributes.position.clone()); if (o.isMesh) g.setAttribute("normal", src.attributes.normal.clone());
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
        if (!sets.has(o.material)) sets.set(o.material, { line: !o.isMesh, list: [] }); sets.get(o.material).list.push(g);
      }
      o.children.forEach(walk);
    };
    walk(group);
    for (const [mat, { line, list }] of sets) { const g = mergeGeometries(list); out.add(line ? new THREE.LineSegments(g, mat) : new THREE.Mesh(g, mat)); }
    return out;
  };

  // Torii
  const torii = new THREE.Group(); japan.add(torii);
  const red = toon("#d8402a"), black = toon("#1c2433");
  const beam = (w, h, d, lift) => {
    const g = new THREE.BoxGeometry(w, h, d, 24, 1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (w / 2); p.setY(i, p.getY(i) + lift * u * u * Math.abs(u)); if (p.getY(i) > 0) p.setX(i, p.getX(i) * 1.03); }
    g.computeVertexNormals(); return g;
  };
  for (const s of [-1, 1]) {
    const c = put(torii, new THREE.CylinderGeometry(0.24, 0.3, 7, 20), red, s * 2.35, 2.2, 0); c.rotation.z = s * 0.035;
    put(torii, new THREE.CylinderGeometry(0.36, 0.4, 1.1, 20), black, s * 2.47, 0, 0);
    for (const q of [-1, 1]) {
      put(torii, new THREE.CylinderGeometry(0.13, 0.15, 3.2, 12), red, s * 2.45, 0.7, q * 1.1);
      put(torii, new THREE.BoxGeometry(0.16, 0.2, 2.6), red, s * 2.42, 1.35, 0);
    }
  }
  put(torii, new THREE.BoxGeometry(5.7, 0.4, 0.3), red, 0, 4.3, 0);
  put(torii, beam(6.7, 0.42, 0.5, 0.34), red, 0, 5.6, 0);
  put(torii, beam(7.3, 0.26, 0.74, 0.4), black, 0, 5.94, 0);
  put(torii, new THREE.BoxGeometry(0.62, 0.86, 0.36), black, 0, 4.94, 0);

  // Paifang gate and pagoda
  const roof = (w, d, h, flare) => {
    const g = new THREE.PlaneGeometry(w, d, 28, 14); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = Math.abs(p.getX(i) / (w / 2)), v = Math.abs(p.getZ(i) / (d / 2)), r = w > d * 1.6 ? Math.max(v, (u - 0.8) * 5) : Math.max(u, v);
      p.setY(i, h * Math.pow(Math.max(0, 1 - r), 1.7) + flare * Math.pow(u, 5) * (0.35 + 0.65 * v * v));
    }
    g.computeVertexNormals(); return g;
  };
  const gate = new THREE.Group(); china.add(gate);
  const lacquer = toon("#a8281e"), tile = toon("#1f7f6d"), brass = toon("#d9a441");
  for (const s of [-1, 1]) {
    put(gate, new THREE.CylinderGeometry(0.26, 0.26, 7.2, 16), lacquer, s * 2.3, 1.8, 0, gold);
    put(gate, new THREE.CylinderGeometry(0.2, 0.2, 5, 16), lacquer, s * 4.1, 1, 0, gold);
    put(gate, new THREE.BoxGeometry(2, 0.5, 0.3), brass, s * 3.25, 2.9, 0, ink);
    put(gate, roof(3, 1.6, 0.8, 0.5), tile, s * 3.4, 3.45, 0, null);
    put(gate, new THREE.BoxGeometry(0.8, 1, 0.8), toon("#cfd8c8"), s * 2.3, 0, 0);
  }
  put(gate, new THREE.BoxGeometry(5, 0.6, 0.34), brass, 0, 4.1, 0);
  put(gate, new THREE.BoxGeometry(4.4, 0.7, 0.24), lacquer, 0, 4.8, 0, gold);
  put(gate, roof(6.4, 2, 1.1, 0.75), tile, 0, 5.3, 0, null);
  const glow = new THREE.MeshBasicMaterial({ color: "#ff8a3c" });
  const hung = [-1.25, 0, 1.25].map(x => {
    const g = new THREE.Group(); g.position.set(x, 3.8, 0); gate.add(g);
    const s = put(g, new THREE.SphereGeometry(0.34, 14, 10), glow, 0, -0.62, 0, null); s.scale.y = 0.82;
    put(g, new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10), brass, 0, -0.32, 0, null);
    put(g, new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4), brass, 0, -0.1, 0, null);
    put(g, new THREE.CylinderGeometry(0.05, 0.02, 0.4, 6), lacquer, 0, -1.1, 0, null); return g;
  });
  const pagoda = new THREE.Group(); pagoda.position.set(17, 0, -38); china.add(pagoda);
  put(pagoda, new THREE.CylinderGeometry(4.2, 5.4, 1.6, 9), toon("#1d5a58"), 0, 0, 0, null);
  for (let i = 0; i < 6; i++) {
    const w = 3.7 - i * 0.42, y = 0.8 + i * 1.62;
    put(pagoda, new THREE.BoxGeometry(w * 0.7, 1.25, w * 0.7), lacquer, 0, y + 0.6, 0, gold);
    put(pagoda, new THREE.PlaneGeometry(w * 0.34, 0.6), glow, 0, y + 0.6, w * 0.352, null);
    put(pagoda, roof(w * 1.4, w * 1.4, 0.85, 0.42), tile, 0, y + 1.2, 0, null);
  }
  put(pagoda, new THREE.ConeGeometry(0.14, 2, 8), brass, 0, 11.7, 0, null);

  // More gates along the route
  const copies = [];
  for (const g of [torii, gate]) { const b = bake(g); for (const n of [1, 2]) { const c = b.clone(); g.parent.add(c); copies.push([c, n]); } }
  const pagodaBaked = bake(pagoda); pagodaBaked.position.copy(pagoda.position); china.remove(pagoda); china.add(pagodaBaked);
  const pieces = [...torii.children, ...gate.children.filter(o => !hung.includes(o))], whole = [bake(torii), bake(gate, hung)];
  torii.add(whole[0]); gate.add(whole[1]);

  // Japan: folded paper cranes
  const crane = new THREE.BufferGeometry();
  const tri = [], wing = [], tone = [];
  const T = (pts, w, k) => { pts.forEach(p => tri.push(...p)); wing.push(...w); tone.push(k, k, k); };
  T([[0.9, 0.05, 0], [-0.5, 0.1, 0.16], [-0.5, 0.1, -0.16]], [0, 0, 0], 0.8);
  T([[0.6, 0, 0], [1.5, 0.55, 0], [0.5, 0.12, 0]], [0, 0, 0], 0.92); T([[1.5, 0.55, 0], [1.85, 0.42, 0], [1.46, 0.44, 0]], [0, 0, 0], 2);
  T([[-0.4, 0.1, 0], [-1.5, 0.4, 0.1], [-1.4, 0.2, -0.1]], [0, 0, 0], 0.7);
  for (const s of [-1, 1]) { T([[0.55, 0.08, 0], [-0.35, 0.08, 0], [0.1, 0.1, s * 1.1]], [0, 0, 0.5], s > 0 ? 1 : 0.84); T([[0.36, 0.1, s * 0.5], [-0.12, 0.1, s * 0.6], [-0.35, 0.1, s * 2]], [0.22, 0.27, 1], s > 0 ? 0.93 : 0.76); }
  crane.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3)); crane.setAttribute("wing", new THREE.Float32BufferAttribute(wing, 1)); crane.setAttribute("tone", new THREE.Float32BufferAttribute(tone, 1));
  const NC = 11, cranes = new THREE.InstancedMesh(crane, new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute float wing,tone;varying float k;uniform float uTime;void main(){k=tone;vec3 p=position;float ph=instanceMatrix[3][1]*3.+instanceMatrix[3][2];p.y+=sin(uTime*4.2+ph)*wing*1.15;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}`,
    fragmentShader: `varying float k;void main(){vec3 c=k>1.5?vec3(.62,.04,.02):mix(vec3(.32,.45,.6),vec3(.97,.97,.94),smoothstep(.6,.95,k));gl_FragColor=vec4(c,1.);${OUT}}`,
  }), NC);
  cranes.frustumCulled = false; japan.add(cranes);

  // China: a dragon that circles the sky
  const dragon = new THREE.Group(); china.add(dragon);
  const ND = small ? 64 : 96, SEG = 16.3 / (small ? 64 : 96), scale = new THREE.ConeGeometry(0.92, 1.5, 9, 1); scale.rotateX(Math.PI / 2);
  const bodyMesh = new THREE.InstancedMesh(scale, toon("#d23a22"), ND);
  const belly = new THREE.InstancedMesh(new THREE.SphereGeometry(0.66, 8, 6), toon("#f0b545"), ND);
  const finG = new THREE.ConeGeometry(0.26, 1.15, 4); finG.translate(0, 0.95, -0.2);
  const fins = new THREE.InstancedMesh(finG, toon("#f0b545"), ND);
  [bodyMesh, belly, fins].forEach(x => { x.frustumCulled = false; dragon.add(x); });
  const head = new THREE.Group(); dragon.add(head);
  { const R = toon("#d23a22"), G = toon("#f6c65a"), W = toon("#fff6da"), K = toon("#1a0f0c");
    const add = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = put(head, g, m, x, y, z, null); o.rotation.set(rx, ry, rz); return o; };
    add(new THREE.DodecahedronGeometry(1.15), R, 0, 0, 0); add(new THREE.BoxGeometry(1.15, 0.5, 1.7), R, 0, 0.02, 1.35, 0.06); add(new THREE.BoxGeometry(1, 0.24, 1.4), G, 0, -0.6, 1.15, 0.3);
    for (const s of [-1, 1]) {
      add(new THREE.SphereGeometry(0.3, 10, 8), W, s * 0.62, 0.55, 0.75); add(new THREE.SphereGeometry(0.15, 8, 6), K, s * 0.72, 0.6, 1);
      add(new THREE.SphereGeometry(0.22, 8, 6), G, s * 0.34, 0.34, 2.15); add(new THREE.ConeGeometry(0.16, 2.1, 6), G, s * 0.55, 1.45, -0.75, -0.75, 0, -s * 0.3); add(new THREE.ConeGeometry(0.1, 0.9, 5), G, s * 0.95, 1.75, -1, -0.2, 0, -s * 1);
      for (let i = 0; i < 5; i++) add(new THREE.ConeGeometry(0.2, 1.5, 4), G, s * (0.9 - i * 0.06), 0.7 - i * 0.42, -0.85, -1.7, 0, s * (0.7 - i * 0.25));
      const w = new THREE.CatmullRomCurve3([[0.4, 0.05, 2.1], [1.2, 0.3, 2.3], [1.8, -0.1, 1.3], [2.3, 0.35, 0.1]].map(p => new THREE.Vector3(s * p[0], p[1], p[2])));
      put(head, new THREE.TubeGeometry(w, 16, 0.05, 5), G, 0, 0, 0, null);
    } }
  { const b = bake(head); head.clear(); head.add(b); }
  const fly = (t, v) => { const a = t * 0.2; return v.set(15 + 17 * Math.cos(a) + Math.sin(t * 0.9) * 0.9, 13.5 + 3 * Math.sin(a * 2 + 0.6) + Math.sin(t * 1.15) * 0.8, -47 + 11 * Math.sin(a)); };

  // Boat that sails for both worlds
  const boat = new THREE.Group(); scene.add(boat);
  const hull = new THREE.BoxGeometry(2.6, 0.42, 0.8, 16, 2, 2), hp = hull.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const u = hp.getX(i) / 1.3, low = hp.getY(i) < 0 ? 0.6 : 1;
    hp.setZ(i, hp.getZ(i) * (1 - Math.pow(Math.abs(u), 3) * 0.85) * low); hp.setY(i, hp.getY(i) + u * u * 0.34); hp.setX(i, hp.getX(i) * (low < 1 ? 0.86 : 1));
  }
  hull.computeVertexNormals(); put(boat, hull, toon("#8a5a34"), 0, 0.2, 0, ink);
  put(boat, new THREE.CylinderGeometry(0.035, 0.045, 2.7, 8), toon("#5b3a22"), 0.1, 1.5, 0, null);
  const sailG = new THREE.PlaneGeometry(1.35, 1.8, 10, 6), sp = sailG.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setZ(i, 0.26 * Math.cos((sp.getX(i) / 0.68) * 1.4));
  sailG.computeVertexNormals();
  const sail = put(boat, sailG, toon("#f7f3e6"), 0.1, 1.85, 0.05, null);
  for (const y of [-0.9, -0.3, 0.3, 0.9]) {
    const pts = []; for (let i = 0; i <= 10; i++) { const x = -0.675 + 0.135 * i; pts.push(new THREE.Vector3(x, y, 0.27 * Math.cos((x / 0.68) * 1.4))); }
    sail.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ink));
  }

  // Petals and sky lanterns
  const NP = small ? 70 : 150, NL = small ? 26 : 54;
  const pg = new THREE.PlaneGeometry(0.17, 0.13, 3, 1), pp = pg.attributes.position;
  for (let i = 0; i < pp.count; i++) pp.setZ(i, pp.getX(i) ** 2 * 5);
  const petals = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ color: "#f3a9b4", side: THREE.DoubleSide }), NP);
  const lg = new THREE.CylinderGeometry(0.3, 0.2, 0.62, 10, 1, true);
  const lanterns = new THREE.InstancedMesh(lg, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: `varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `varying float y;void main(){gl_FragColor=vec4(mix(vec3(1.,.78,.36),vec3(.86,.22,.06),y),1.);${OUT}}`,
  }), NL);
  petals.frustumCulled = lanterns.frustumCulled = false; scene.add(petals, lanterns);
  const P = Array.from({ length: NP }, () => ({ x: rnd() * 34 - 17, y: rnd() * 12, z: rnd() * 26 - 18, s: 0.6 + rnd(), r: rnd() * 6 }));
  const L = Array.from({ length: NL }, () => ({ x: small ? rnd() * 24 - 12 : rnd() * 58 - 1, y: rnd() * 26, z: -12 - rnd() * 52, s: 0.7 + rnd() * 0.9, r: rnd() * 6 }));

  let mix = document.documentElement.dataset.world === "china" ? 1 : 0, goal = mix;
  let scroll = 0, eased = 0, px = 0, py = 0, ex = 0, ey = 0, gust = 0, wide = 1, time = 0, last = 0, live = true, queued = false, intro = calm.matches ? 1 : 0, quality = 3, slow = 0, seen = 0, ripN = 0, odd = false, settled = false, frozen = false;
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), A = new THREE.Vector3(), B = new THREE.Vector3(), eye = camera.clone(), path = new THREE.CatmullRomCurve3([0, 1, 2, 3, 4].map(() => new THREE.Vector3()));
  const above = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.05)], none = [];
  const parts = [torii, gate].flatMap(g => g.children.filter(o => !whole.includes(o)).map((o, i) => ({ o, y: o.position.y, d: (i % 9) * 0.045 })));
  const composer = small ? null : new EffectComposer(renderer, new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 2 }));
  const bloom = composer && new UnrealBloomPass(new THREE.Vector2(256, 256), 0, 0.7, 0.55);
  if (composer) { composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass()); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const ease = t => t * t * (3 - 2 * t);

  function resize() {
    const w = innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; wide = Math.min(1, Math.max(0, (camera.aspect - 0.7) / 0.7));
    camera.fov = 40 + (1 - wide) * 12; camera.updateProjectionMatrix();
    const pr = renderer.getPixelRatio(), q = small ? 0.4 : 0.5; mirror.setSize(Math.round(w * q), Math.round(h * q)); U.uRes.value.set(w * pr, h * pr);
    if (composer) { composer.setPixelRatio(Math.min(pr, 1.25)); composer.setSize(w, h); } draw();
  }

  // dt moves the scenery and is capped; real is the true time passed, for the timed changes
  function frame(dt, real = dt) {
    time += dt;
    const jump = still();
    if (mix !== goal) { const d = goal - mix, step = real / 1.7; mix = jump || Math.abs(d) <= step ? goal : mix + Math.sign(d) * step; }
    const m = ease(mix), k = jump ? 1 : Math.min(1, real * 4);
    eased += (scroll - eased) * k; ex += (px - ex) * k * 0.6; ey += (py - ey) * k * 0.6; gust *= 1 - Math.min(1, dt * 1.5);
    U.uTime.value = time; U.uMix.value = m; const dark = mix > 0.5 ? "china" : "japan"; if (root.dataset.sky !== dark) root.dataset.sky = dark;
    for (const c of ["top", "mid", "low", "disc", "deep", "sea", "foam"]) U[c].value.lerpColors(C.japan[c], C.china[c], m);
    sun.color.lerpColors(C.japan.light, C.china.light, m); amb.color.lerpColors(C.japan.amb, C.china.amb, m);
    sun.intensity = C.japan.k + (C.china.k - C.japan.k) * m;

    japan.position.y = -30 * ease(Math.min(1, mix * 2)); japan.visible = mix < 0.5;
    china.position.y = -32 * ease(Math.min(1, (1 - mix) * 2)); china.visible = mix > 0.5;

    const gx = 4.7 * wide, gz = -4 - 11 * (1 - wide);
    const e = Math.min(1, eased), turn = 1 - ease(Math.min(1, e * 3));
    torii.position.set(gx, 0, gz); gate.position.set(gx, 0, gz);
    torii.rotation.y = gate.rotation.y = -0.3 * wide * turn;
    for (const [c, n] of copies) { c.position.set(gx + (n === 1 ? 2.2 * wide : 0), 0, gz - 17 * n); c.rotation.y = (n === 1 ? -0.1 : 0.1) * wide; }
    const pts = path.points; pts[0].set(0, 2.1, 11 + (1 - wide) * 3); pts[1].set(gx, 2.1, gz); pts[2].set(gx + 2.2 * wide, 2.3, gz - 17); pts[3].set(gx, 2.5, gz - 34); pts[4].set(gx, 3.1, gz - 42);
    path.getPoint(e, A);
    intro = Math.min(1, intro + real / 2.6); const fall = Math.pow(1 - intro, 3);
    const built = intro >= 1; pieces.forEach(o => { o.visible = !built; }); whole.forEach(o => { o.visible = built; });
    if (!built || !settled) for (const { o, y, d } of parts) { const t = Math.min(1, Math.max(0, (intro - d - 0.12) / 0.42)); o.position.y = y + 16 * Math.pow(1 - t, 3); }
    settled = built;
    camera.position.set(A.x + ex * 0.7, A.y - ey * 0.25 + fall * 9, A.z + fall * 10);
    camera.rotation.set(0.115 - 0.02 * e - ey * 0.012 - fall * 0.35, -ex * 0.035, Math.sin(e * Math.PI * 2) * 0.012, "YXZ");
    disc.position.y = 25 - e * 5; disc.position.x = 27 - 12 * (1 - wide) - 7 * e; fuji.position.x = 20 - 14 * (1 - wide) - 6 * wide * e; fuji.position.z = -96 - 24 * e;

    if (japan.visible) for (let i = 0; i < NC; i++) {
      const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, x = ((time * 2.1 + 62) % 120) - 46 - row * 2.7;
      E.set(0, 0.12, 0.05 * Math.sin(time + i));
      cranes.setMatrixAt(i, M.compose(V.set(x, 15 + Math.sin(time * 0.5 + i) * 0.5 + side * row * 0.75, -44 + side * row * 2.4), Q.setFromEuler(E), S.setScalar(0.95)));
    }
    if (china.visible) {
      const t0 = time * 2.4 + 26;
      for (let i = 0; i < ND; i++) {
        fly(t0 - i * SEG, A); fly(t0 - i * SEG + 0.1, B); M.lookAt(B, A, camera.up); Q.setFromRotationMatrix(M);
        const f = i / ND, r = (0.72 + 0.45 * Math.sin(Math.min(1, f * 3) * 1.57)) * Math.pow(1 - f, 0.55) + 0.08;
        bodyMesh.setMatrixAt(i, M.compose(A, Q, S.set(r, r, small ? 1.4 : 1))); V.set(0, -0.36 * r, 0).applyQuaternion(Q).add(A); belly.setMatrixAt(i, M.compose(V, Q, S.set(r, r, r)));
        fins.setMatrixAt(i, M.compose(A, Q, S.setScalar(i % 2 ? r : 0)));
      }
      fly(t0, A); fly(t0 + 0.1, B); M.lookAt(B, A, camera.up); head.quaternion.setFromRotationMatrix(M); head.position.copy(B); head.scale.setScalar(1.15);
      [bodyMesh, belly, fins].forEach(x => { x.instanceMatrix.needsUpdate = true; });
    }
    cranes.instanceMatrix.needsUpdate = true; path.getPoint(e, A);

    boat.position.set(A.x + (1.5 * turn - 1.1 * (1 - turn) + ex * 1.2) * wide, Math.sin(time * 1.1) * 0.09 - 0.03, A.z - 14.2);
    boat.rotation.set(Math.sin(time * 0.9) * 0.05, 0.35 + ex * 0.25 + (1 - turn) * 0.9, Math.sin(time * 1.3) * 0.06);
    hung.forEach((h, i) => { h.rotation.x = Math.sin(time * 1.3 + i) * 0.12 + gust * 0.2; h.rotation.z = Math.sin(time + i * 2) * 0.06 + gust * 0.25; });

    const ps = 1 - m, cz = camera.position.z - 11;
    petals.visible = ps > 0.01; lanterns.visible = m > 0.01;
    if (petals.visible) for (let i = 0; i < NP; i++) {
      const p = P[i]; p.v = (p.v || 0) * (1 - Math.min(1, dt * 1.1)); p.x += dt * (0.55 * p.s + gust * 3.2 + p.v * Math.cos(p.r) * 0.5); p.y -= dt * (0.32 + 0.2 * p.s - gust * 0.5 - p.v);
      if (p.y < 0) { p.y = 10 + rnd() * 2; p.x = rnd() * 34 - 20; } if (p.x > 17) p.x -= 34;
      E.set(time * p.s + p.r, time * 0.7 + p.r, time * p.s * 0.6);
      petals.setMatrixAt(i, M.compose(V.set(p.x + Math.sin(time + p.r) * 0.5 + A.x, p.y, p.z + cz), Q.setFromEuler(E), S.setScalar(p.s * ps)));
    }
    if (lanterns.visible) for (let i = 0; i < NL; i++) {
      const p = L[i]; p.y += dt * (0.22 * p.s); p.x += dt * gust * 1.5; const top = small ? 10 : 28; if (p.y > top) p.y = -1;
      E.set(Math.sin(time + p.r) * 0.08, p.r, Math.cos(time * 0.8 + p.r) * 0.08);
      lanterns.setMatrixAt(i, M.compose(V.set(p.x + Math.sin(time * 0.3 + p.r) * 0.8, p.y, p.z + cz * 0.6), Q.setFromEuler(E), S.setScalar(p.s * m * Math.min(1, (top - p.y) / 2))));
    }
    petals.instanceMatrix.needsUpdate = lanterns.instanceMatrix.needsUpdate = true;

    // Mirror image for the water
    if (quality > 0 && (!small || (odd = !odd) || still())) {
      eye.copy(camera); eye.position.y *= -1; eye.rotation.set(-camera.rotation.x, camera.rotation.y, -camera.rotation.z, "YXZ");
      U.uShift.value = Math.tan(camera.rotation.x) / Math.tan(camera.fov * Math.PI / 360);
      sea.visible = false; renderer.clippingPlanes = above; renderer.setRenderTarget(mirror); renderer.render(scene, eye);
      renderer.setRenderTarget(null); renderer.clippingPlanes = none; sea.visible = true; U.uShift.value = 0;
    }
    if (composer && quality > 2 && m > 0.7) { bloom.strength = m - 0.7; composer.render(); } else renderer.render(scene, camera);
  }
  const still = () => calm.matches || frozen;
  function draw() { if (still()) frame(0.0001); }
  // Slower devices get a lighter scene, one step at a time: no glow, fewer pixels, no reflections,
  // fewer pixels again, and at last a picture that moves only with the scroll.
  function lighter() {
    quality--; slow = 0; seen = 0;
    if (quality === 1) { renderer.setPixelRatio(1); resize(); }
    if (quality === 0) U.uMirrorAmt.value = 0;
    if (quality === -1) { renderer.setPixelRatio(0.6); resize(); }
    if (quality === -2) { frozen = true; intro = 1; draw(); }
  }
  function loop(now) {
    queued = false; if (!live || still() || document.hidden) return;
    const ms = now - last; last = now;
    frame(Math.min(0.05, ms / 1000 || 0.016), Math.min(0.6, ms / 1000 || 0.016));
    if (ms < 3000 && ++seen > 8) {
      slow = Math.max(0, slow + (ms > 120 ? 15 : ms > 55 ? 5 : ms > 24 ? 1 : -0.5));
      if (slow > 45) lighter();
    }
    wake();
  }
  function wake() { if (!queued && live && !still() && !document.hidden) { queued = true; requestAnimationFrame(loop); } }

  addEventListener("resize", resize);
  addEventListener("pointermove", e => {
    const nx = (e.clientX / innerWidth) * 2 - 1; gust = Math.max(-1, Math.min(1, gust + (nx - px) * 0.7)); px = nx; py = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });
  document.addEventListener("visibilitychange", () => { last = performance.now(); wake(); });
  calm.addEventListener("change", () => { draw(); wake(); });

  // A click on the water makes ripples and sends up petals or lanterns
  function touch(cx, cy) {
    ray.setFromCamera(new THREE.Vector2((cx / innerWidth) * 2 - 1, 1 - (cy / canvas.clientHeight) * 2), camera);
    const hit = ray.ray.intersectPlane(ground, new THREE.Vector3());
    const at = hit && hit.distanceTo(camera.position) <= 60 ? hit : ray.ray.at(16, new THREE.Vector3());
    U.uRip.value[ripN++ % 5].set(at.x, at.z, time);
    const cz = camera.position.z - 11, up = Math.max(0.1, at.y);
    path.getPoint(Math.min(1, eased), A);
    if (goal === 0) for (let i = 0; i < 26; i++) { const p = P[Math.floor(rnd() * NP)]; p.x = at.x - A.x + rnd() - 0.5; p.y = up; p.z = at.z - cz + rnd() - 0.5; p.v = 2 + rnd() * 4; }
    else for (let i = 0; i < 5; i++) { const p = L[Math.floor(rnd() * NL)]; p.x = at.x + (rnd() - 0.5) * 3; p.y = up; p.z = at.z - cz * 0.6 + (rnd() - 0.5) * 3; }
    draw();
  }

  window.portfolioScene = {
    touch, quality: () => quality, draws: () => renderer.info.render.calls,
    world(w) { goal = w === "china" ? 1 : 0; if (still()) { mix = goal; draw(); } },
    scroll(v) { scroll = v; draw(); },
    live(v) { if (v && !live) last = performance.now(); live = v; wake(); draw(); },
  };
  resize(); frame(0.016); document.documentElement.classList.add("has-scene"); wake();
  dispatchEvent(new Event("sceneready"));
}

try { start(); } catch (e) { console.warn("3D scene unavailable, showing the plain background.", e); }
