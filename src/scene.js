// A bright morning on the water: Mount Fuji, a red sun and shrine gates to sail through.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const canvas = document.getElementById("scene"), root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 77; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const small = innerWidth < 760, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  // a budget of pixels rather than a fixed sharpness, so large screens stay smooth as well
  let share = 1; const sharp = () => Math.min(devicePixelRatio, small ? 1.6 : 1.5, Math.max(0.8, Math.sqrt(1.35e6 / (innerWidth * innerHeight)))) * share;
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;

  const SUN = V3(-0.62, 0.62, 0.5).normalize(); // light comes from the upper left, over the visitor's shoulder
  const mirror = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
  const U = { uTime: { value: 0 }, uShift: { value: 0 }, uTan: { value: new THREE.Vector2(1, 1) }, uRes: { value: new THREE.Vector2(1, 1) }, uMirror: { value: mirror.texture }, uMirrorAmt: { value: 1 }, uFine: { value: 1 }, uBoat: { value: V3(0, 0, 0) },
    uRip: { value: Array.from({ length: 5 }, () => V3(0, 0, -99)) } };
  const COL = { top: "#2f6ea8", mid: "#9cc7dc", low: "#fbe6cd", deep: "#0d4468", sea: "#2f8fae", foam: "#ffffff" };
  for (const k in COL) U[k] = { value: new THREE.Color(COL[k]) };

  const sun = new THREE.DirectionalLight("#fff0d8", 3.1); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 1536); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 14, bottom: -10, near: 1, far: 70 }); sun.shadow.radius = 3;
  scene.add(sun, sun.target, new THREE.HemisphereLight("#cfe6f5", "#5d8c9c", 1.75));

  const NOISE = `
    float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){return ns(p)*.5+ns(p*2.03+7.)*.27+ns(p*4.1+3.)*.15+ns(p*8.3)*.08;}`;
  const OUT = `\n#include <colorspace_fragment>\n`;

  /* sky with drifting cloud */
  // The sky is soft, so it is painted small, a few times a second, and stretched over both views.
  const skyPic = new THREE.WebGLRenderTarget(small ? 320 : 720, small ? 400 : 420, { type: THREE.HalfFloatType, depthBuffer: false }), skyScene = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), cover = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { ...U, uSky: { value: skyPic.texture } }, depthWrite: false, depthFunc: THREE.LessEqualDepth, vertexShader: cover,
    fragmentShader: `varying vec2 v;uniform sampler2D uSky;uniform float uShift;void main(){gl_FragColor=vec4(texture2D(uSky,vec2(v.x,(v.y-uShift-.3)/.8)).rgb,1.);${OUT}}` }));
  const paint = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: U, depthWrite: false, depthTest: false, vertexShader: cover,
    fragmentShader: `varying vec2 v;uniform vec3 top,mid,low;uniform float uTime;${NOISE}
      void main(){float y=v.y*.8+.3;vec3 c=mix(low,mid,smoothstep(.40,.72,y));c=mix(c,top,smoothstep(.66,1.12,y));
      c=mix(c,vec3(1.,.72,.56),.34*smoothstep(.62,.40,y)*smoothstep(.1,.8,v.x));
      vec2 q=vec2(v.x*3.4+uTime*.006,y*11.);vec2 m=vec2(fb(q*.7)*1.2,0.);float n=fb(q+m);float k=smoothstep(.50,.80,n)*smoothstep(.44,.60,y);
      float lit=smoothstep(.0,.16,n-fb(q+vec2(.16,-.38)+m)+.08);
      c=mix(c,mix(vec3(.88,.80,.82),vec3(1.,.985,.95),lit),k*.78);gl_FragColor=vec4(c,1.);}`,
  }));
  paint.frustumCulled = false; skyScene.add(paint); sky.frustumCulled = false; sky.renderOrder = 20; scene.add(sky);

  const disc = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;uniform vec3 low;uniform float uTime;${NOISE}
      void main(){float r=length(v)*30.;float w=fwidth(r);float d=smoothstep(11.+w,11.-w,r);vec3 c=mix(vec3(.93,.30,.16),vec3(.80,.055,.045),smoothstep(-.36,.3,v.y));
      c=mix(c,low,.5*smoothstep(-.12,-.37,v.y));float cl=smoothstep(.54,.74,fb(vec2(v.x*2.2+uTime*.008,v.y*13.)+5.));c=mix(c,vec3(1.,.93,.86),cl*.72*d);
      float g=exp(-max(0.,r-11.)*.22)*.36*(1.-d)*smoothstep(30.,16.,r);gl_FragColor=vec4(mix(vec3(1.,.60,.40),c,d),max(d,g));${OUT}}`,
  }));
  disc.position.set(27, 25, -150); disc.renderOrder = 21; scene.add(disc);

  /* water: soft waves, a true reflection, and light that moves over it */
  const seaGeo = new THREE.PlaneGeometry(300, 210, small ? 70 : 120, small ? 90 : 140); seaGeo.rotateX(-Math.PI / 2);
  const WAVE = `float wave(vec2 p,float t){return sin(p.x*.42+p.y*.18+t*.8)*.075+sin(p.y*.66-t*1.05+p.x*.22)*.085+sin((p.x*.8+p.y)*1.15+t*1.3)*.03;}`;
  const sea = new THREE.Mesh(seaGeo, new THREE.ShaderMaterial({
    uniforms: { ...U, uSun: { value: V3(0.19, 0.2, -1).normalize() }, uPost: { value: Array.from({ length: 6 }, () => V3(0, 0, 1)) } },
    vertexShader: `uniform float uTime;varying vec3 w;varying float d;${WAVE}
      void main(){vec4 p=modelMatrix*vec4(position,1.);p.y+=wave(p.xz,uTime)*smoothstep(110.,20.,-p.z);w=p.xyz;vec4 m=viewMatrix*p;d=-m.z;gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform vec3 deep,sea,foam,low,uSun,uBoat;uniform float uTime,uMirrorAmt,uFine;uniform vec2 uRes;uniform sampler2D uMirror;uniform vec3 uRip[5],uPost[6];varying vec3 w;varying float d;${NOISE}
      vec2 g(vec2 p,vec2 k,float s,float a){return k*cos(dot(p,k)+uTime*s)*a;}
      void main(){vec2 p=w.xz;float near=exp(-d*.028);
      vec2 n=g(p,vec2(.42,.18),.8,.075)+g(p,vec2(.22,.66),-1.05,.085)+g(p,vec2(.92,1.15),1.3,.03);vec2 q=p+vec2(ns(p*.5),ns(p*.5+9.))*2.2;
      n+=(g(q,vec2(1.9,2.6),1.9,.030)+g(q,vec2(-2.7,3.4),2.4,.021)+g(q,vec2(4.6,3.1),3.0,.012)+g(q,vec2(-1.2,6.8),3.3,.010))*(.25+.75*near);
      if(uFine>.5)n+=(vec2(ns(q*5.+uTime*.7),ns(q*5.+31.-uTime*.6))-.5)*.16*near;
      float cut=0.;for(int i=0;i<5;i++){float age=uTime-uRip[i].z;if(age<0.||age>4.)continue;vec2 r=p-uRip[i].xy;float l=length(r)+.001;float x=l-age*2.3;float env=exp(-x*x*.9)*exp(-age*.8)*smoothstep(0.,.3,age);n+=r/l*cos(x*6.)*env*.75;cut+=env;}
      vec3 N=normalize(vec3(-n.x,1.,-n.y));vec3 E=normalize(cameraPosition-w);float fres=.03+.97*pow(1.-max(0.,dot(N,E)),4.2);
      vec3 body=mix(sea,deep,smoothstep(.02,.55,max(0.,dot(N,E))+.06*sin(p.x*.13+p.y*.09)));body=mix(body,sea*1.12,smoothstep(.03,.2,w.y)*.35);
      vec2 s=gl_FragCoord.xy/uRes;s.y=1.-s.y;s+=vec2(n.x*.55,abs(n.y)*.42+n.y*.35)*mix(.10,.42,near);
      vec3 r=texture2D(uMirror,clamp(s,.002,.998)).rgb;r=mix(mix(low,vec3(.36,.60,.74),.55),r,uMirrorAmt);
      vec3 c=mix(body,r,clamp(fres*.92+.10,0.,.90));
      vec3 H=normalize(uSun+E);float sp=pow(max(0.,dot(normalize(vec3(-n.x*1.5,1.,-n.y*1.5)),H)),220.);c+=vec3(1.,.62,.42)*sp*.85*smoothstep(3.,16.,d);
      float gl=pow(max(0.,dot(N,normalize(vec3(-.62,.62,.5)+E))),90.);c+=vec3(1.,.97,.9)*gl*.25*near;
      float fo=0.,jag=(ns(p*4.+uTime*.4)-.5)*.22;for(int i=0;i<6;i++){float l=length(p-uPost[i].xy)-uPost[i].z;fo+=smoothstep(.34,.0,abs(l-.10-.07*sin(uTime*1.3+float(i))+jag))*.55*step(-.2,l);}
      vec2 b=p-uBoat.xy;float cs=cos(uBoat.z),sn=sin(uBoat.z);b=vec2(b.x*cs-b.y*sn,b.x*sn+b.y*cs);float back=max(0.,-b.x);fo+=smoothstep(.20,.0,abs(abs(b.y)-.30-back*.24))*exp(-back*.42)*step(b.x,.9)*.5*(.4+.6*ns(p*5.));
      c=mix(c,foam,clamp(fo*(.55+.6*ns(p*9.-uTime*.3)),0.,.75)*smoothstep(60.,12.,d));
      c=mix(c,mix(low,vec3(.66,.82,.88),.35),smoothstep(34.,135.,d)*.86);gl_FragColor=vec4(c,1.);${OUT}}`,
  }));
  sea.position.z = -88; sea.renderOrder = 10; scene.add(sea);

  /* land far away, shaded by the same sun and softened by the air */
  const land = (o) => new THREE.ShaderMaterial({ uniforms: { ...U, uSun: { value: SUN }, a: { value: new THREE.Color(o.a) }, b: { value: new THREE.Color(o.b) }, air: { value: o.air }, snow: { value: o.snow || 9 }, tall: { value: o.h } },
    vertexShader: `varying vec3 o,n;void main(){o=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec3 a,b,low,mid,uSun;uniform float air,snow,tall;varying vec3 o,n;${NOISE}
      void main(){vec3 N=normalize(n);float y=o.y/tall,an=atan(o.z,o.x);float f=fb(o.xy*vec2(.9,1.3)+o.z*.7);
      float li=max(0.,dot(N,uSun));vec3 c=mix(b,a,clamp(f*1.3-.1,0.,1.))*(.50+.95*li);
      float edge=snow+(fb(vec2(an*11.,y*2.))-.5)*.34+(ns(vec2(an*38.,y*3.))-.5)*.16;float sn=smoothstep(edge-.012,edge+.022,y);
      c=mix(c,mix(vec3(.55,.68,.86),vec3(1.,.985,.96),smoothstep(.12,.62,li+(ns(vec2(an*30.,y*6.))-.5)*.2)),sn);
      float haze=air+(1.-air)*smoothstep(.42,-.02,y)*.92;c=mix(c,mix(low,mid,clamp(y*1.2,0.,.6)),haze);gl_FragColor=vec4(c,1.);${OUT}}` });
  const mount = (r, h, pow, seg, rough, foot = 0) => { // a cone with worn ridges running down its sides
    const g = new THREE.PlaneGeometry(1, 1, seg, Math.round(seg * 0.36)), p = g.attributes.position, s = rnd(0, 50);
    const hash = (i, k) => { const q = Math.sin(i * 127.1 + k * 311.7 + s) * 43758.5453; return q - Math.floor(q); }, line = (x, n, k) => { x = ((x % 1) + 1) % 1 * n; const i = Math.floor(x), f = x - i, e = f * f * (3 - 2 * f); return hash(i % n, k) * (1 - e) + hash((i + 1) % n, k) * e; };
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, t = p.getY(i) + 0.5, a = u * Math.PI * 2; const R = foot + r * Math.pow(1 - t, pow), w = Math.sin(Math.min(1, (1 - t) * 1.25) * Math.PI * 0.62);
      const rid = Math.abs(line(u + t * 0.02, 17, 1) - 0.5) * 2 * 0.55 + Math.abs(line(u - t * 0.015, 41, 2) - 0.5) * 2 * 0.3 + line(u, 97, 3) * 0.15; const k = 1 + (rid - 0.5) * rough * w;
      p.setXYZ(i, Math.cos(a) * R * k, h * t + (t > 0.93 ? (line(u, 9, 4) - 0.5) * h * 0.035 : 0), Math.sin(a) * R * k); }
    g.computeVertexNormals(); const nn = g.attributes.normal; let up = 0; for (let i = 0; i < nn.count; i++) up += nn.getY(i); if (up < 0) { for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i)); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; } return g;
  };
  const fuji = new THREE.Mesh(mount(42, 22, 1.9, small ? 200 : 320, 0.3, 2.7), land({ a: "#4c7fae", b: "#2b5887", air: 0.13, snow: 0.6, h: 22 })); fuji.position.set(20, -1, -100); scene.add(fuji);
  for (const [x, z, r, h, a, b, air] of [[-50, -92, 27, 7.5, "#5b97a0", "#3d7788", 0.42], [-26, -84, 20, 4.6, "#4d8f86", "#2f6f72", 0.3], [-66, -78, 22, 6, "#4d8f86", "#2f6f72", 0.28], [56, -84, 24, 7.6, "#4f9184", "#2c6a6b", 0.26], [38, -76, 11, 3.0, "#4a8c70", "#28635a", 0.18]]) {
    const m = new THREE.Mesh(mount(r, h, 0.82, 90, 0.42), land({ a, b, air, h })); m.position.set(x, -0.8, z); scene.add(m);
  }
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(210, 13), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;uniform float uTime;uniform vec3 low;${NOISE}void main(){float n=fb(vec2(v.x*15.+uTime*.02,v.y*3.5));float a=smoothstep(.32,.75,n)*smoothstep(0.,.22,v.y)*smoothstep(1.,.35,v.y)*.8;gl_FragColor=vec4(mix(low,vec3(1.),.45),a);${OUT}}` }));
  mist.position.set(10, 5, -73); mist.renderOrder = 22; scene.add(mist);

  /* ---------- things close by, made of wood, stone and paper ---------- */
  const wood = (o = {}) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vO,vWd;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvO=position;vWd=(modelMatrix*vec4(position,1.)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vO,vWd;${NOISE}`).replace("#include <color_fragment>", `#include <color_fragment>
        float gr=ns(vec2((vO.x+vO.z)*26.,vO.y*1.6))*.6+ns(vec2((vO.x-vO.z)*70.,vO.y*3.))*.4;diffuseColor.rgb*=.86+.24*gr;
        float worn=smoothstep(1.25,.25,vWd.y+(ns(vO.xy*7.)-.5)*.5);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.38,.40,.38)+vec3(.01,.025,.02),worn*.8);`); };
    return m; };
  const lit = wood(), parts = [];
  const add = (g, color, x = 0, y = 0, z = 0, r) => { g = g.index ? g.toNonIndexed() : g; if (r) { g.rotateX(r[0]); g.rotateY(r[1]); g.rotateZ(r[2]); } g.translate(x, y, z); const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); g.deleteAttribute("uv"); parts.push(g); return g; };
  const done = (mat = lit, cast = true) => { const m = new THREE.Mesh(mergeGeometries(parts.splice(0)), mat); m.castShadow = cast; m.receiveShadow = true; return m; };
  const round = (w, h, d, r = 0.05) => { const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.moveTo(-a, -b - r); s.lineTo(a, -b - r); s.absarc(a, -b, r, -Math.PI / 2, 0); s.lineTo(a + r, b); s.absarc(a, b, r, 0, Math.PI / 2); s.lineTo(-a, b + r); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.lineTo(-a - r, -b); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); const g = new THREE.ExtrudeGeometry(s, { depth: d - r * 2, bevelEnabled: true, bevelThickness: r * 0.6, bevelSize: r * 0.6, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -d / 2 + r); return g; };
  const bend = (w, h, d, lift, flare = 1.04) => { const g = new THREE.BoxGeometry(w, h, d, 48, 2, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (w / 2), top = p.getY(i) > 0; p.setY(i, p.getY(i) + lift * u * u * Math.abs(u)); if (top) p.setX(i, p.getX(i) * flare); } g.computeVertexNormals(); return g; };

  // The gate, in the manner of the one that stands in the sea at Miyajima
  const RED = "#d2331c", RED2 = "#b92a17", BLACK = "#23262e", GOLD = "#e3a93c";
  for (const s of [-1, 1]) {
    const post = new THREE.CylinderGeometry(0.27, 0.36, 7.4, 32, 14), p = post.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.035 * Math.sin(a * 3 + y * 0.7) + 0.02 * Math.sin(a * 7 - y); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } post.computeVertexNormals(); add(post, RED, s * 2.75, 2.2, 0, [0, 0, s * 0.032]);
    add(new THREE.CylinderGeometry(0.41, 0.45, 0.5, 32), BLACK, s * 2.88, 0.12, 0); add(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 32), BLACK, s * 2.655, 5.45, 0);
    for (const q of [-1, 1]) { add(new THREE.CylinderGeometry(0.15, 0.19, 3.5, 20), RED2, s * 2.86, 0.75, q * 1.35, [q * -0.03, 0, 0]); add(round(0.52, 0.1, 0.52, 0.04), BLACK, s * 2.86, 2.55, q * 1.35); add(new THREE.ConeGeometry(0.33, 0.2, 4), BLACK, s * 2.86, 2.7, q * 1.35, [0, Math.PI / 4, 0]); }
    for (const y of [0.95, 1.95]) { add(round(0.15, 0.24, 3.3), RED2, s * 2.86, y, 0); for (const q of [-1, 1]) add(round(0.17, 0.27, 0.07, 0.03), GOLD, s * 2.86, y, q * 1.66); }
    add(round(0.09, 0.62, 0.52, 0.03), GOLD, s * 3.5, 4.35, 0);
  }
  add(round(6.95, 0.46, 0.34), RED, 0, 4.35, 0); add(bend(7.7, 0.36, 0.52, 0.42), RED, 0, 5.72, 0); add(bend(8.1, 0.2, 0.66, 0.46), RED2, 0, 5.99, 0); add(bend(8.5, 0.16, 1.0, 0.5), BLACK, 0, 6.17, 0); add(bend(8.5, 0.1, 0.42, 0.5, 1.02), "#30343f", 0, 6.29, 0);
  add(round(0.86, 1.12, 0.16), BLACK, 0, 5.03, 0.24); add(round(0.96, 1.22, 0.1), GOLD, 0, 5.03, 0.19);
  { // a rope of rice straw, with paper folds
    const at = u => V3(u * 2.45, 4.02 - 0.5 * (1 - u * u), 0.26), curve = new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => at(i / 8 - 1))); for (const k of [0, 1, 2]) { const pts = []; for (let i = 0; i <= 90; i++) { const u = i / 90, q = curve.getPoint(u), a = u * 46 + k * 2.094, r = 0.075 * (0.55 + 0.75 * Math.sin(u * Math.PI)); pts.push(q.add(V3(0, Math.cos(a) * r, Math.sin(a) * r))); } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), small ? 110 : 180, 0.062, 6), "#d9bd7c"); }
    for (const u of [-0.62, -0.21, 0.21, 0.62]) { const q = at(u); for (let i = 0; i < 4; i++) { const g = new THREE.PlaneGeometry(0.2, 0.2); add(g, "#ffffff", q.x + (i % 2 ? 0.07 : -0.03) + i * 0.02, q.y - 0.16 - i * 0.15, q.z + 0.04 + (i % 2) * 0.03, [0, 0.3 * (i % 2 ? 1 : -1), 0.35]); } } }
  const torii = done(), gates = [torii, torii.clone(), torii.clone()]; gates.forEach(g => scene.add(g));
  { // the name board: 夢, "dream"
    const c = document.createElement("canvas"); c.width = 128; c.height = 176; const x = c.getContext("2d"); x.fillStyle = "#1a1c22"; x.fillRect(0, 0, 128, 176); x.fillStyle = "#f0bd55"; x.font = `800 100px "Yu Mincho","Hiragino Mincho ProN","Noto Serif CJK JP",serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("夢", 64, 92); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }); for (const g of gates) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 1.0), m); b.position.set(0, 5.03, 0.345); g.add(b); } }

  /* cherry trees and pines on small rocky islands */
  const leaf = (draw) => { const c = document.createElement("canvas"); c.width = c.height = 128; draw(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true });
    m.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;").replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.x+=sin(uTime*1.1+position.y*1.3+position.z)*.045;transformed.y+=sin(uTime*1.4+position.x*1.7)*.025;"); s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;"); }; return m; };
  const blossom = leaf(x => { for (let i = 0; i < 40; i++) { const a = rnd(0, 6.3), r = Math.sqrt(rnd()) * 50, X = 64 + Math.cos(a) * r, Y = 64 + Math.sin(a) * r, l = rnd(84, 97); x.fillStyle = `hsl(${rnd(338, 350)},${rnd(65, 95)}%,${l}%)`; for (let k = 0; k < 5; k++) { x.beginPath(); x.ellipse(X + Math.cos(k * 1.257 + a) * 5, Y + Math.sin(k * 1.257 + a) * 5, 5.4, 3.7, k * 1.257 + a, 0, 7); x.fill(); } x.fillStyle = "#e58aa6"; x.beginPath(); x.arc(X, Y, 1.4, 0, 7); x.fill(); } });
  const needles = leaf(x => { x.lineCap = "round"; for (let i = 0; i < 190; i++) { const a = rnd(0, 6.3), r = rnd(0, 34), X = 64 + Math.cos(a) * r, Y = 64 + Math.sin(a) * r, b = a + rnd(-0.6, 0.6); x.strokeStyle = `hsl(${rnd(120, 158)},${rnd(28, 46)}%,${rnd(24, 46)}%)`; x.lineWidth = rnd(1.4, 3); x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(b) * rnd(14, 26), Y + Math.sin(b) * rnd(14, 26)); x.stroke(); } });
  const puffs = (list, mat, tint) => { const gs = list.map(({ p, c, s, flat }) => { const g = new THREE.PlaneGeometry(s, s); g.rotateX(flat ? rnd(-1.5, -0.7) : rnd(-0.8, 0.8)); g.rotateY(rnd(-1.4, 1.4)); g.translate(p.x, p.y, p.z); const n = p.clone().sub(c).normalize().add(V3(0, 0.25, 0.15)).normalize(), nn = g.attributes.normal, col = new Float32Array(12), k = tint(); for (let i = 0; i < 4; i++) { nn.setXYZ(i, n.x, n.y, n.z); col.set([k.r, k.g, k.b], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(col, 3)); return g; }); const m = new THREE.Mesh(mergeGeometries(gs), mat); m.castShadow = true; m.receiveShadow = false; return m; };
  const limb = (a, b, r0, r1, k) => { const m = a.clone().lerp(b, 0.5).add(V3(rnd(-0.25, 0.25), rnd(0, 0.3), rnd(-0.25, 0.25)).multiplyScalar(k)), c = new THREE.QuadraticBezierCurve3(a, m, b), g = new THREE.TubeGeometry(c, 8, 1, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 8) / 8, q = c.getPoint(t), r = r0 + (r1 - r0) * t; p.setXYZ(i, q.x + (p.getX(i) - q.x) * r, q.y + (p.getY(i) - q.y) * r, q.z + (p.getZ(i) - q.z) * r); } g.computeVertexNormals(); add(g, "#5a4038"); return b; };
  const rocks = (r, n) => { for (let i = 0; i < n; i++) { const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, s = rnd(0, 9), a = i / n * 6.283, d = i ? rnd(0.35, 0.95) * r : 0; const sx = i ? rnd(0.5, 1.1) * r * 0.55 : r, sy = i ? rnd(0.3, 0.7) * r * 0.5 : r * 0.36; for (let k = 0; k < p.count; k++) { const v = V3(p.getX(k), p.getY(k), p.getZ(k)), q = 1 + 0.17 * Math.sin(v.x * 3.1 + s) * Math.sin(v.y * 4 + s * 2) + 0.1 * Math.sin(v.z * 7 + v.x * 5 + s) + 0.05 * Math.sin(v.y * 15 + v.z * 9); p.setXYZ(k, v.x * q * sx, v.y * q * sy, v.z * q * sx); } g.computeVertexNormals(); const f = add(g, "#7f8184", Math.cos(a) * d, 0.02, Math.sin(a) * d), nn = f.attributes.normal, c = f.attributes.color, m = new THREE.Color("#6f9a4a"), w = new THREE.Color("#85878a"); for (let k = 0; k < nn.count; k++) { const t = smooth(0.55, 0.85, nn.getY(k)) * smooth(0.1, 0.4, f.attributes.position.getY(k)); c.setXYZ(k, w.r + (m.r - w.r) * t, w.g + (m.g - w.g) * t, w.b + (m.b - w.b) * t); } } };
  function sakura(x, y, z, s, lean, n) {
    const tips = [], o = V3(x, y, z), f = limb(o, V3(x + lean * 0.8, y + 2.1 * s, z + 0.1), 0.34 * s, 0.22 * s, s); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + rnd(-0.3, 0.3), l = rnd(1.5, 2.9) * s, e = V3(f.x + Math.cos(a) * l + lean * 0.8, f.y + rnd(0.7, 2.2) * s, f.z + Math.sin(a) * l * 0.85); limb(f, e, 0.13 * s, 0.05 * s, s); tips.push(e); for (let k = 0; k < 3; k++) { const e2 = e.clone().add(V3(rnd(-1.2, 1.2) + lean * 0.3, rnd(-0.55, 0.95), rnd(-1.2, 1.2)).multiplyScalar(s)); limb(e, e2, 0.05 * s, 0.018 * s, s * 0.6); tips.push(e2); } }
    const mid = V3(f.x + lean * 0.8, f.y + 1.1 * s, f.z), out = []; for (let i = 0; i < n; i++) { const t = tips[i % tips.length]; out.push({ p: V3(t.x + rnd(-1, 1) * rnd(0.1, 0.85) * s, t.y + rnd(-0.5, 0.6) * s, t.z + rnd(-1, 1) * rnd(0.1, 0.85) * s), c: t.clone().lerp(mid, 0.45), s: rnd(0.42, 0.78) * s }); } return out; }
  function pine(x, y, z, s, lean, n) { const out = [], o = V3(x, y, z), k = [o, V3(x + lean * 0.5, y + 1.2 * s, z), V3(x + lean * 0.2, y + 2.4 * s, z + 0.1), V3(x + lean, y + 3.5 * s, z)]; for (let i = 0; i < 3; i++) limb(k[i], k[i + 1], (0.2 - i * 0.05) * s, (0.15 - i * 0.05) * s, s * 0.6); for (let i = 0; i < 7; i++) { const b = k[1 + (i % 3)], a = i * 2.4, l = (1.7 - (i % 3) * 0.5) * s, c = V3(b.x + Math.cos(a) * l * 0.8, b.y + 0.15 * s, b.z + Math.sin(a) * l * 0.6); limb(b, c, 0.07 * s, 0.03 * s, s * 0.3); for (let j = 0; j < n / 7; j++) { const q = rnd(0, 6.3), r = Math.sqrt(rnd()) * 0.85 * s; out.push({ p: V3(c.x + Math.cos(q) * r, c.y + rnd(0, 0.32) * s * (1 - r / s * 0.7), c.z + Math.sin(q) * r * 0.8), c: V3(c.x, c.y - 0.5 * s, c.z), s: rnd(0.4, 0.62) * s, flat: true }); } } return out; }
  const pinks = ["#ffffff", "#ffe9ee", "#ffd6e0", "#ffc4d3"], greens = ["#ffffff", "#dff0d8", "#c9e2c8"], isle = new THREE.Group(); scene.add(isle);
  { rocks(2.7, 9); const b = sakura(0.2, 0.75, 0, 1.35, -0.85, small ? 620 : 1050); // stone lantern
    const S = "#b4b2aa"; add(new THREE.CylinderGeometry(0.3, 0.36, 0.2, 6), S, -1.75, 0.8, 0.9); add(new THREE.CylinderGeometry(0.12, 0.15, 0.75, 12), S, -1.75, 1.2, 0.9); add(new THREE.CylinderGeometry(0.29, 0.2, 0.14, 6), S, -1.75, 1.62, 0.9); add(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 6), "#ffd88f", -1.75, 1.84, 0.9); add(new THREE.ConeGeometry(0.46, 0.3, 6), S, -1.75, 2.14, 0.9); add(new THREE.SphereGeometry(0.07, 8, 8), S, -1.75, 2.33, 0.9); isle.add(done()); isle.add(puffs(b, blossom, () => new THREE.Color(pinks[rnd(0, 4) | 0]))); }
  const isle2 = new THREE.Group(); scene.add(isle2); { rocks(2.4, 7); const a = pine(0, 0.6, 0, 1.15, 0.7, 260), b = pine(-1.3, 0.35, 0.8, 0.7, -0.6, 150); isle2.add(done()); isle2.add(puffs([...a, ...b], needles, () => new THREE.Color(greens[rnd(0, 3) | 0]))); }
  const isle3 = new THREE.Group(); scene.add(isle3); { rocks(3.2, 8); const a = pine(-1.1, 0.9, 0, 1.4, -0.8, 260), b = sakura(1.6, 0.8, 0.3, 1.15, 0.6, small ? 300 : 560); isle3.add(done()); isle3.add(puffs(a, needles, () => new THREE.Color(greens[rnd(0, 3) | 0]))); isle3.add(puffs(b, blossom, () => new THREE.Color(pinks[rnd(0, 4) | 0]))); }

  /* a pagoda on the far shore */
  { let y = 1.6, w = 3.6; const roof = (W, H, L, Y) => { const g = new THREE.PlaneGeometry(2, 2, 16, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), r = Math.max(Math.abs(a), Math.abs(b)); p.setXYZ(i, a * W / 2, H * Math.pow(1 - r, 1.6) + L * Math.pow(Math.abs(a * b), 3), -b * W / 2); } g.computeVertexNormals(); add(g, "#4d5f70", 0, Y, 0); };
    add(new THREE.CylinderGeometry(3.4, 4.6, 2.4, 14), "#7d8f78", 0, 0.4, 0); for (let i = 0; i < 5; i++) { add(new THREE.BoxGeometry(w * 0.62, 1.7, w * 0.62), "#c9482e", 0, y + 0.85, 0); add(new THREE.BoxGeometry(w * 0.66, 0.7, w * 0.3), "#fbeed6", 0, y + 0.8, 0); add(new THREE.BoxGeometry(w * 0.3, 0.7, w * 0.66), "#fbeed6", 0, y + 0.8, 0); roof(w * 1.5, 0.95, 0.42, y + 1.62); y += 2.2; w *= 0.87; } add(new THREE.ConeGeometry(0.12, 3, 8), "#d9a441", 0, y + 0.9, 0);
    const p = done(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), false); p.receiveShadow = false; p.position.set(34, 1.2, -66); p.scale.setScalar(0.92); scene.add(p); }

  /* paper cranes */
  const crane = new THREE.BufferGeometry(), tri = [], wing = [], tone = []; const T = (pts, w, k) => { pts.forEach(p => tri.push(...p)); wing.push(...w); tone.push(k, k, k); };
  T([[0.9, 0.05, 0], [-0.5, 0.1, 0.16], [-0.5, 0.1, -0.16]], [0, 0, 0], 0.8); T([[0.6, 0, 0], [1.5, 0.55, 0], [0.5, 0.12, 0]], [0, 0, 0], 0.92); T([[1.5, 0.55, 0], [1.85, 0.42, 0], [1.46, 0.44, 0]], [0, 0, 0], 2); T([[-0.4, 0.1, 0], [-1.5, 0.4, 0.1], [-1.4, 0.2, -0.1]], [0, 0, 0], 0.7);
  for (const s of [-1, 1]) { T([[0.55, 0.08, 0], [-0.35, 0.08, 0], [0.1, 0.1, s * 1.1]], [0, 0, 0.5], s > 0 ? 1 : 0.84); T([[0.36, 0.1, s * 0.5], [-0.12, 0.1, s * 0.6], [-0.35, 0.1, s * 2]], [0.22, 0.27, 1], s > 0 ? 0.93 : 0.76); }
  crane.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3)); crane.setAttribute("wing", new THREE.Float32BufferAttribute(wing, 1)); crane.setAttribute("tone", new THREE.Float32BufferAttribute(tone, 1));
  const NC = 9, cranes = new THREE.InstancedMesh(crane, new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute float wing,tone;varying float k;uniform float uTime;void main(){k=tone;vec3 p=position;float ph=instanceMatrix[3][1]*3.+instanceMatrix[3][2];p.y+=sin(uTime*3.4+ph)*wing*1.05;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}`,
    fragmentShader: `varying float k;void main(){vec3 c=k>1.5?vec3(.62,.04,.02):mix(vec3(.45,.55,.68),vec3(1.,.985,.95),smoothstep(.6,.95,k));gl_FragColor=vec4(c,1.);${OUT}}` }), NC); cranes.frustumCulled = false; scene.add(cranes);

  /* the boat that sails ahead */
  const boat = new THREE.Group(); scene.add(boat);
  { const L = 1.7, nx = 30, ny = 7, hull = (o, color, inner) => { const g = new THREE.PlaneGeometry(2, 2, nx, ny * 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), w = Math.pow(1 - Math.pow(Math.abs(u), 2.6), 0.62) * 0.46 * o, a = v * Math.PI / 2; p.setXYZ(i, u * L * (0.86 + 0.14 * Math.abs(v)), -Math.pow(Math.cos(a), 0.7) * 0.42 * o + 0.42 * Math.pow(Math.abs(u), 2.8) + 0.42 + Math.round(Math.abs(v) * 5) * 0.004, Math.sin(a) * w); } g.computeVertexNormals(); add(g, color); }; hull(1, "#a8683a"); hull(0.93, "#6d4124");
    for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 24; i++) { const u = i / 12 - 1; pts.push(V3(u * L, 0.44 + 0.42 * Math.pow(Math.abs(u), 2.8), s * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), 0.62) * 0.46)); } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.035, 6), "#4b2a17"); }
    for (const x of [-0.95, -0.35, 0.75]) add(round(0.2, 0.05, 0.8, 0.02), "#c08a54", x, 0.4, 0, [0, 0, 0]); add(new THREE.CylinderGeometry(0.035, 0.055, 3.3, 10), "#6a4228", 0.1, 1.95, 0); add(new THREE.CylinderGeometry(0.03, 0.03, 1.75, 8), "#8a5a34", 0.1, 3.3, 0.06, [Math.PI / 2, Math.PI / 2, 0]); add(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 8), "#8a5a34", 0.1, 1.12, 0.06, [Math.PI / 2, Math.PI / 2, 0]);
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6), "#4b2a17", 1.42, 1.0, 0); add(new THREE.SphereGeometry(0.13, 14, 10), "#e8452a", 1.42, 1.24, 0.0); boat.add(done(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })));
    const c = document.createElement("canvas"); c.width = 256; c.height = 320; const x = c.getContext("2d"); x.fillStyle = "#fbf4e2"; x.fillRect(0, 0, 256, 320); for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(160,130,90,${rnd(0, 0.09)})`; x.fillRect(rnd(0, 256), rnd(0, 320), rnd(1, 30), 1); } x.fillStyle = "#d2331c"; x.beginPath(); x.arc(128, 135, 52, 0, 7); x.fill(); x.strokeStyle = "rgba(110,80,50,.45)"; x.lineWidth = 2; for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(i * 51.2, 0); x.lineTo(i * 51.2, 320); x.stroke(); } x.strokeStyle = "rgba(90,60,35,.65)"; x.lineWidth = 4; for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(0, i * 64); x.lineTo(256, i * 64); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const g = new THREE.PlaneGeometry(1.62, 2.14, 14, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.81, v = p.getY(i) / 1.07; p.setZ(i, 0.38 * Math.cos(u * 1.35) * (1 - v * v * 0.55)); } g.computeVertexNormals(); const s = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, emissive: "#8a765c", emissiveIntensity: 0.55 })); s.position.set(0.1, 2.2, 0.08); s.castShadow = true; boat.add(s); }

  /* petals: each is notched and cupped like a real one, and turns as it falls */
  const NP = small ? 90 : 190, ps = new THREE.Shape(); ps.moveTo(0, -0.1); ps.bezierCurveTo(0.075, -0.06, 0.085, 0.05, 0.03, 0.1); ps.lineTo(0, 0.075); ps.lineTo(-0.03, 0.1); ps.bezierCurveTo(-0.085, 0.05, -0.075, -0.06, 0, -0.1);
  const pg = new THREE.ShapeGeometry(ps, 5); { const p = pg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getX(i) ** 2 * 5 + p.getY(i) ** 2 * 1.6); pg.computeVertexNormals(); }
  const petals = new THREE.InstancedMesh(pg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uSun: { value: SUN } }, vertexShader: `varying float vY;varying vec3 vN;void main(){vY=position.y*5.+.5;vN=normalize(mat3(instanceMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec3 uSun;varying float vY;varying vec3 vN;void main(){float l=abs(dot(normalize(vN),uSun));vec3 c=mix(vec3(.92,.38,.50),vec3(1.,.80,.85),smoothstep(-.1,.75,vY))*(.74+.36*l);gl_FragColor=vec4(c,1.);${OUT}}` }), NP); petals.frustumCulled = false; scene.add(petals);
  const P = Array.from({ length: NP }, () => ({ x: rnd(-17, 17), y: rnd(0, 11), z: rnd(-19, 9), s: rnd(0.6, 1.35), r: rnd(0, 6.3), v: 0 }));

  /* ---------- the voyage ---------- */
  let scroll = 0, at = 0, speed = 0, px = 0, py = 0, ex = 0, ey = 0, gust = 0, wide = 1, time = 0, last = 0, live = true, queued = false, intro = calm.matches ? 1 : 0, quality = 3, slow = 0, seen = 0, ripN = 0, odd = false, turnNo = 0, frozen = false;
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(V3(0, 1, 0), 0), A = V3(), B = V3(), eye = camera.clone(), shade = V3(0, 0, 999), shaded = [], path = new THREE.CatmullRomCurve3([0, 1, 2, 3, 4, 5].map(() => V3())), above = [new THREE.Plane(V3(0, 1, 0), 0.03)], none = [];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = V3(), S = V3();
  const still = () => calm.matches || frozen;

  function resize() {
    const w = innerWidth, h = canvas.clientHeight || innerHeight; renderer.setPixelRatio(sharp()); renderer.setSize(w, h, false); camera.aspect = w / h; wide = Math.min(1, Math.max(0, (camera.aspect - 0.7) / 0.7)); camera.fov = 40 + (1 - wide) * 14; camera.updateProjectionMatrix();
    const pr = renderer.getPixelRatio(), q = 0.42 * Math.min(1, pr); mirror.setSize(Math.round(w * q), Math.round(h * q)); U.uRes.value.set(Math.floor(w * pr), Math.floor(h * pr));
    const gx = 5.0 * wide, gz = -5 - 13 * (1 - wide), pts = path.points; gates.forEach((g, n) => { g.position.set(gx + [0, 2.6, 0.4][n] * wide, 0, gz - 19 * n); g.rotation.y = [-0.24, -0.1, 0.06][n] * wide; });
    sea.material.uniforms.uPost.value.forEach((p, i) => { const g = gates[i >> 1], s = i % 2 ? 1 : -1; p.set(g.position.x + Math.cos(g.rotation.y) * 2.88 * s, g.position.z - Math.sin(g.rotation.y) * 2.88 * s, 0.45); });
    isle.position.set(gx + 9.2 - 3.6 * (1 - wide), 0, gz - 10 - 6 * (1 - wide)); isle2.position.set(gx - 11, 0, gz - 27); isle3.position.set(gx + 12.5, 0, gz - 45);
    pts[0].set(0, 2.1, 11 + (1 - wide) * 3); pts[1].set(gx * 0.72, 2.12, gz + 8.5); pts[2].set(gx + 0.1, 2.15, gz); pts[3].set(gx + 2.6 * wide, 2.3, gz - 19); pts[4].set(gx + 0.4 * wide, 2.5, gz - 38); pts[5].set(gx - 0.5, 3.0, gz - 45); path.updateArcLengths(); draw();
  }
  // dt moves the scenery and is capped; real is the true time passed
  function frame(dt, real = dt) {
    time += dt; const jump = still(), k = Math.min(1, real * 2.6);
    if (jump) { at = scroll; speed = 0; } else { let left = Math.min(0.25, real); while (left > 0) { const s = Math.min(0.016, left); speed += ((scroll - at) * 26 - speed * 10.2) * s; at += speed * s; left -= s; } } // a spring that settles without a bounce
    ex += (px - ex) * (jump ? 1 : k); ey += (py - ey) * (jump ? 1 : k); gust *= 1 - Math.min(1, dt * 1.3); intro = Math.min(1, intro + real / 3); const fall = Math.pow(1 - intro, 3), e = Math.min(1, Math.max(0, at));
    U.uTime.value = time; path.getPoint(e, A); path.getPoint(Math.min(1, e + 0.03), B); const yaw = Math.max(-0.12, Math.min(0.12, (A.x - B.x) * 0.07)) * smooth(0, 0.06, e) * smooth(1, 0.9, e);
    camera.position.set(A.x + ex * 0.55, A.y - ey * 0.22 + fall * 6 + Math.sin(time * 0.7) * 0.03, A.z + fall * 7); camera.rotation.set(0.118 - 0.02 * e - ey * 0.012 - fall * 0.2, yaw - ex * 0.03, -speed * 0.05 + Math.sin(time * 0.5) * 0.003, "YXZ");
    disc.position.set(27 - 12 * (1 - wide) - 6 * e, 26 - e * 4, -150); fuji.position.set(20 - 14 * (1 - wide) - 6 * wide * e, -1, -100 - 22 * e);
    for (let i = 0; i < NC; i++) { const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, x = ((time * 1.7 + 66) % 125) - 48 - row * 2.7; E.set(0, 0.12, 0.05 * Math.sin(time + i)); cranes.setMatrixAt(i, M.compose(V.set(x, 15.5 + Math.sin(time * 0.5 + i) * 0.5 + side * row * 0.75, -44 + side * row * 2.4), Q.setFromEuler(E), S.setScalar(0.9))); } cranes.instanceMatrix.needsUpdate = true;
    const turn = 1 - smooth(0, 0.36, e); boat.position.set(A.x + (6.2 * turn - 1.1 * (1 - turn) + ex * 0.8) * wide + 0.9 * turn * (1 - wide), Math.sin(time * 1.1) * 0.05 - 0.13, A.z - 14.6 - turn * (7 + 9 * (1 - wide))); boat.rotation.set(Math.sin(time * 0.9) * 0.035, 0.5 + ex * 0.15 + (1 - turn) * 0.75, Math.sin(time * 1.25) * 0.035); U.uBoat.value.set(boat.position.x, boat.position.z, boat.rotation.y);
    const cz = camera.position.z - 11; for (let i = 0; i < NP; i++) {
      const p = P[i], w = time * 0.9 * p.s + p.r; p.v *= 1 - Math.min(1, dt * 1.1); p.x += dt * (0.42 + 0.3 * p.s + gust * 2.6 + p.v * Math.cos(p.r) * 0.5 + Math.sin(w * 1.3) * 0.5); p.y -= dt * (0.30 + 0.16 * p.s + Math.cos(w * 1.3) * 0.16 - gust * 0.3 - p.v); if (p.y < 0) { p.y = rnd(9, 11); p.x = rnd(-20, 14); } if (p.x > 17) p.x -= 34; if (p.x < -20) p.x += 34;
      E.set(Math.sin(w) * 1.1 + 0.6, w * 0.7, Math.cos(w * 0.8) * 0.9 + p.r); petals.setMatrixAt(i, M.compose(V.set(p.x + A.x, p.y, p.z + cz), Q.setFromEuler(E), S.setScalar(p.s))); } petals.instanceMatrix.needsUpdate = true;
    turnNo++; if (shade.distanceTo(A) > 0.6 || turnNo === 2) { shade.copy(A); sun.target.position.set(A.x + 3, 0, A.z - 13); sun.position.copy(sun.target.position).addScaledVector(SUN, 34); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true; }
    if (turnNo % 6 === 2 || still() || turnNo < 3) { renderer.setRenderTarget(skyPic); renderer.render(skyScene, flat); renderer.setRenderTarget(null); }
    if (quality > 0 && ((!small && quality > 2) || (odd = !odd) || still())) { // the mirror image for the water
      eye.copy(camera); eye.position.y *= -1; eye.rotation.set(-camera.rotation.x, camera.rotation.y, -camera.rotation.z, "YXZ"); U.uShift.value = Math.tan(camera.rotation.x) / Math.tan(camera.fov * Math.PI / 360);
      sea.visible = petals.visible = mist.visible = false; shaded.forEach(o => { o.receiveShadow = false; }); renderer.clippingPlanes = above; renderer.setRenderTarget(mirror); renderer.render(scene, eye); renderer.setRenderTarget(null); renderer.clippingPlanes = none; sea.visible = petals.visible = mist.visible = true; shaded.forEach(o => { o.receiveShadow = true; }); U.uShift.value = 0; }
    renderer.render(scene, camera);
  }
  function draw() { if (still()) frame(0.0001); }
  // Slower devices get a lighter scene, one step at a time: plainer water and still shadows, fewer pixels,
  // no reflections, fewer pixels again, and at last a picture that moves only with the scroll.
  function lighter() { quality--; slow = 0; seen = 0; if (quality === 2) { U.uFine.value = 0; share = 0.88; resize(); } if (quality === 1) { share = 0.7; resize(); } if (quality === 0) U.uMirrorAmt.value = 0; if (quality === -1) { share = 0.5; resize(); } if (quality === -2) { frozen = true; intro = 1; draw(); } }
  function loop(now) {
    queued = false; if (!live || still() || document.hidden) return; const ms = now - last; last = now; frame(Math.min(0.05, ms / 1000 || 0.016), Math.min(0.6, ms / 1000 || 0.016));
    if (ms < 3000 && ++seen > 8) { slow = Math.max(0, slow + (ms > 120 ? 15 : ms > 55 ? 5 : ms > 24 ? 1 : -0.5)); if (slow > 45) lighter(); } wake();
  }
  function wake() { if (!queued && live && !still() && !document.hidden) { queued = true; requestAnimationFrame(loop); } }
  addEventListener("resize", resize);
  addEventListener("pointermove", e => { const nx = (e.clientX / innerWidth) * 2 - 1; gust = Math.max(-1, Math.min(1, gust + (nx - px) * 0.6)); px = nx; py = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });
  document.addEventListener("visibilitychange", () => { last = performance.now(); wake(); }); calm.addEventListener("change", () => { draw(); wake(); });

  // A click on the water makes ripples and sends up petals
  function touch(cx, cy) {
    ray.setFromCamera(new THREE.Vector2((cx / innerWidth) * 2 - 1, 1 - (cy / canvas.clientHeight) * 2), camera); const hit = ray.ray.intersectPlane(ground, V3()), p0 = hit && hit.distanceTo(camera.position) <= 60 ? hit : ray.ray.at(16, V3());
    U.uRip.value[ripN++ % 5].set(p0.x, p0.z, time); const cz = camera.position.z - 11, up = Math.max(0.1, p0.y); path.getPoint(Math.min(1, Math.max(0, at)), A);
    for (let i = 0; i < 26; i++) { const p = P[rnd(0, NP) | 0]; p.x = p0.x - A.x + rnd(-0.5, 0.5); p.y = up; p.z = p0.z - cz + rnd(-0.5, 0.5); p.v = rnd(2, 6); } draw();
  }
  window.portfolioScene = { touch, quality: () => quality, info: () => ({ quality, frozen, at: +at.toFixed(3), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    scroll(v) { scroll = v; draw(); }, live(v) { if (v && !live) last = performance.now(); live = v; wake(); draw(); } };
  for (const far of [gates[2], isle2, isle3]) far.traverse(o => { o.receiveShadow = false; });
  scene.traverse(o => { if (o.receiveShadow) shaded.push(o); });
  resize(); frame(0.016); root.classList.add("has-scene"); last = performance.now(); wake(); dispatchEvent(new Event("sceneready"));
}
try { start(); } catch (e) { root.classList.add("no-scene"); console.warn("3D scene unavailable, showing the plain background.", e); }
