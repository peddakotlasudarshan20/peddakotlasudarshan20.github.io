import * as THREE from "three";

const canvas = document.getElementById("scene");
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
  const U = { uTime: { value: 0 }, uMix: { value: 0 } };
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
    fragmentShader: `varying vec2 v;uniform vec3 top,mid,low;uniform float uMix;${NOISE}
      void main(){float g=ns(vec2(v.x*3.,v.y*160.))*.03;float y=v.y+g+ns(v*vec2(2.5,1.))*.05;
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
  const seaGeo = new THREE.PlaneGeometry(260, 190, 150, 150);
  seaGeo.rotateX(-Math.PI / 2);
  const WAVE = `float wave(vec2 p,float t){return sin(p.x*.55+t)*.16+sin(p.y*.8-t*1.2+p.x*.3)*.17+sin((p.x+p.y)*1.4+t*1.6)*.05;}`;
  const sea = new THREE.Mesh(seaGeo, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `uniform float uTime;varying vec3 w;varying float d;varying float hh;${WAVE}
      void main(){vec4 p=modelMatrix*vec4(position,1.);float h=wave(p.xz,uTime);p.y+=h;hh=h;w=p.xyz;vec4 m=viewMatrix*p;d=-m.z;gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform vec3 deep,sea,foam,low,disc;uniform float uTime,uMix;varying vec3 w;varying float d;varying float hh;${NOISE}
      void main(){vec2 p=w.xz;float n=ns(p*vec2(.35,.9)+vec2(uTime*.15,0.));
      float b=hh*1.6+n*.75;vec3 c=mix(deep,sea,smoothstep(.3,.34,b)*.55+smoothstep(.62,.66,b)*.45);
      float l=abs(fract(b*3.+.1)-.5);float aa=fwidth(b*3.);float line=1.-smoothstep(.03,.03+aa*1.4,l);
      c=mix(c,foam,line*.42*smoothstep(46.,6.,d));
      c=mix(c,foam,smoothstep(.86,.9,b)*.85*smoothstep(60.,10.,d));
      float gx=abs(p.x-27.*(1.-(p.y+130.)/150.));float gl=smoothstep(5.+n*4.,0.,gx)*step(.5,ns(vec2(p.x*.5,p.y*2.2-uTime)));
      c=mix(c,disc,gl*.42*smoothstep(8.,40.,d));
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
  const small = innerWidth < 760, NP = small ? 70 : 150, NL = small ? 26 : 54;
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
  let scroll = 0, eased = 0, px = 0, py = 0, ex = 0, ey = 0, gust = 0, wide = 1, time = 0, last = 0, live = true, queued = false;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const ease = t => t * t * (3 - 2 * t);

  function resize() {
    const w = innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; wide = Math.min(1, Math.max(0, (camera.aspect - 0.7) / 0.7));
    camera.fov = 40 + (1 - wide) * 12; camera.updateProjectionMatrix(); draw();
  }

  function frame(dt) {
    time += dt;
    const still = calm.matches;
    if (mix !== goal) { const d = goal - mix, step = dt / 1.7; mix = still || Math.abs(d) <= step ? goal : mix + Math.sign(d) * step; }
    const m = ease(mix), k = still ? 1 : Math.min(1, dt * 4);
    eased += (scroll - eased) * k; ex += (px - ex) * k * 0.6; ey += (py - ey) * k * 0.6; gust *= 1 - Math.min(1, dt * 1.5);
    U.uTime.value = time; U.uMix.value = m;
    for (const c of ["top", "mid", "low", "disc", "deep", "sea", "foam"]) U[c].value.lerpColors(C.japan[c], C.china[c], m);
    sun.color.lerpColors(C.japan.light, C.china.light, m); amb.color.lerpColors(C.japan.amb, C.china.amb, m);
    sun.intensity = C.japan.k + (C.china.k - C.japan.k) * m;

    japan.position.y = -30 * ease(Math.min(1, mix * 2)); japan.visible = mix < 0.5;
    china.position.y = -32 * ease(Math.min(1, (1 - mix) * 2)); china.visible = mix > 0.5;

    const gx = 4.7 * wide, gz = -4 - 11 * (1 - wide);
    torii.position.set(gx, 0, gz); gate.position.set(gx, 0, gz);
    torii.rotation.y = gate.rotation.y = -0.3 * wide * (1 - eased);
    const e = ease(Math.min(1, eased));
    camera.position.set(gx * e + ex * 0.7, 2.1 - ey * 0.25, 11 + (1 - wide) * 3 - e * (23 + 9 * (1 - wide)));
    camera.rotation.set(0.115 - 0.02 * e - ey * 0.012, -ex * 0.03 * (1 - e), 0, "YXZ");
    disc.position.y = 25 - e * 5; disc.position.x = 27 - 12 * (1 - wide); fuji.position.x = 20 - 14 * (1 - wide);

    boat.position.set((1.5 + ex * 1.2) * wide + gx * e * 0.8, Math.sin(time * 1.1) * 0.09 - 0.03, 0.4 - 3.6 * wide - e * 23 - (1 - wide) * 2);
    boat.rotation.set(Math.sin(time * 0.9) * 0.05, 0.35 + ex * 0.25 + e * 0.9, Math.sin(time * 1.3) * 0.06);
    hung.forEach((h, i) => { h.rotation.x = Math.sin(time * 1.3 + i) * 0.12 + gust * 0.2; h.rotation.z = Math.sin(time + i * 2) * 0.06 + gust * 0.25; });

    const ps = 1 - m, cz = camera.position.z - 11;
    petals.visible = ps > 0.01; lanterns.visible = m > 0.01;
    if (petals.visible) for (let i = 0; i < NP; i++) {
      const p = P[i]; p.x += dt * (0.55 * p.s + gust * 3.2); p.y -= dt * (0.32 + 0.2 * p.s - gust * 0.5);
      if (p.y < 0) { p.y = 10 + rnd() * 2; p.x = rnd() * 34 - 20; } if (p.x > 17) p.x -= 34;
      E.set(time * p.s + p.r, time * 0.7 + p.r, time * p.s * 0.6);
      petals.setMatrixAt(i, M.compose(V.set(p.x + Math.sin(time + p.r) * 0.5, p.y, p.z + cz), Q.setFromEuler(E), S.setScalar(p.s * ps)));
    }
    if (lanterns.visible) for (let i = 0; i < NL; i++) {
      const p = L[i]; p.y += dt * (0.22 * p.s); p.x += dt * gust * 1.5; const top = small ? 10 : 28; if (p.y > top) p.y = -1;
      E.set(Math.sin(time + p.r) * 0.08, p.r, Math.cos(time * 0.8 + p.r) * 0.08);
      lanterns.setMatrixAt(i, M.compose(V.set(p.x + Math.sin(time * 0.3 + p.r) * 0.8, p.y, p.z + cz * 0.6), Q.setFromEuler(E), S.setScalar(p.s * m * Math.min(1, (top - p.y) / 2))));
    }
    petals.instanceMatrix.needsUpdate = lanterns.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }
  function draw() { if (calm.matches) frame(0.0001); }
  function loop(now) {
    queued = false; if (!live || calm.matches || document.hidden) return;
    frame(Math.min(0.05, (now - last) / 1000 || 0.016)); last = now; wake();
  }
  function wake() { if (!queued && live && !calm.matches && !document.hidden) { queued = true; requestAnimationFrame(loop); } }

  addEventListener("resize", resize);
  addEventListener("pointermove", e => {
    const nx = (e.clientX / innerWidth) * 2 - 1; gust = Math.max(-1, Math.min(1, gust + (nx - px) * 0.7)); px = nx; py = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });
  document.addEventListener("visibilitychange", () => { last = performance.now(); wake(); });
  calm.addEventListener("change", () => { draw(); wake(); });

  window.portfolioScene = {
    world(w) { goal = w === "china" ? 1 : 0; if (calm.matches) { mix = goal; draw(); } },
    scroll(v) { scroll = v; draw(); },
    live(v) { if (v && !live) last = performance.now(); live = v; wake(); draw(); },
  };
  resize(); frame(0.016); document.documentElement.classList.add("has-scene"); wake();
  dispatchEvent(new Event("sceneready"));
}

try { start(); } catch (e) { console.warn("3D scene unavailable, showing the plain background.", e); }
