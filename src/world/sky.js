// Sky, sun, and time of day. `tod` runs 0 (golden hour) to 1 (night) and drives everything here.
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { NOISE } from './glsl.js';
import { U } from './air.js';

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const dir = (az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
const D = Math.PI / 180;
const SUN_AZ = -70 * D, MOON_AZ = 8 * D;

// The photographs: where the sun or moon sits in each panorama, so they can be turned to agree.
const turn = (u, az) => u - 0.5 - az / (2 * Math.PI);

export const SKY = /* glsl */`
uniform sampler2D tSunset,tDusk,tNight; uniform vec3 uW; uniform vec3 uTurn; uniform vec3 uTintB,uTintC,uSunAz;
vec3 dec(vec3 v){ v=pow(v,vec3(2.2)); return v/(1.004-v); }
vec2 pano(vec3 d,float t){ return vec2(atan(d.x,-d.z)*.15915494+.5+t, asin(clamp(d.y,0.,1.))*.63661977); }
// The photograph gives the clouds and the light; this gives the hour: amber at the sun, through rose, to violet overhead.
vec3 hour(vec3 d){ float sd=dot(normalize(d.xz+1e-4),uSunAz.xz)*.5+.5; float g=clamp(d.y*1.55+(1.-sd)*.5,0.,1.); return mix(mix(vec3(1.5,.60,.20),vec3(1.22,.48,.46),smoothstep(0.,.30,g)),vec3(.44,.36,.78),smoothstep(.22,.85,g)); }
vec3 skyTex(vec3 d,float lod){
  d.y=abs(d.y); vec3 c=vec3(0.);
  // The seam where atan wraps would pick the smallest mip, so sample with an explicit level.
  vec3 sun=dec(textureLod(tSunset,pano(d,uTurn.x),lod).rgb);
  if(uW.x>.001){ float y=dot(sun,vec3(.3,.5,.2)); vec3 k=mix(sun,vec3(y),.25); k*=(.6+.5*smoothstep(.2,1.6,y))/(1.+max(y-1.6,0.)*.22); c+=k*hour(d)*uW.x; }
  if(uW.y>.001) c+=dec(textureLod(tDusk,pano(d,uTurn.y),max(lod-2.,0.)).rgb)*uTintB*(.75+.35*smoothstep(.3,1.6,sun.g))*uW.y;
  if(uW.z>.001){ vec3 n=dec(textureLod(tNight,pano(d,uTurn.z),max(lod-3.,0.)).rgb); float cl=dot(sun,vec3(.3,.5,.2)); float m=smoothstep(.35,1.6,cl/(1.+cl*.25)); c+=(n*uTintC*(1.-.6*m)+vec3(.075,.040,.046)*m*(1.-.7*d.y)+vec3(.05,.022,.030)*exp(-d.y*7.))*uW.z; }
  return c;
}
`;

export function createSky(renderer, tex) {
  for (const k of ['sunset', 'dusk', 'night']) { const t = tex[k]; t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; }
  const u = {
    tSunset: { value: tex.sunset }, tDusk: { value: tex.dusk }, tNight: { value: tex.night },
    uW: { value: new THREE.Vector3(1, 0, 0) }, uTurn: { value: new THREE.Vector3(turn(0.604, SUN_AZ), turn(0.608, SUN_AZ), turn(0.6, MOON_AZ)) },
    uSunAz: { value: dir(SUN_AZ, 0) }, uTintB: { value: new THREE.Color(0.40, 0.20, 0.30) }, uTintC: { value: new THREE.Color(0.11, 0.14, 0.24) },
    uDisc: { value: new THREE.Color(0, 0, 0) }, uDiscDir: { value: dir(SUN_AZ, 2.6 * D) }, uMoon: { value: 0 }, uMoonDir: { value: dir(MOON_AZ + 0.5, 19 * D) }, uFlash: { value: 0 },
    uTime: U.uTime, uScan: U.uScan,
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position*1500.,1.); }',
    fragmentShader: /* glsl */`
    ${NOISE}${SKY}
    varying vec3 vD; uniform vec3 uDisc,uDiscDir,uMoonDir; uniform float uMoon,uTime,uFlash; uniform vec4 uScan;
    void main(){
      vec3 d=normalize(vD); vec3 c=skyTex(d,0.);
      // Sun: a soft-edged disc with a wide warm glow, brighter than anything else so it blooms.
      float s=max(dot(d,uDiscDir),0.);
      float band=smoothstep(-.004,.012,d.y);
      c+=uDisc*(smoothstep(.99980,.99990,s)*9.+pow(s,1400.)*1.6+pow(s,160.)*.28+pow(s,14.)*.05)*mix(.35,1.,band);
      // Stars and moon
      if(uMoon>.01){
        vec3 q=d*190.; vec3 ip=floor(q); vec3 fp=fract(q)-.5; float h=h21(ip.xy+ip.z*37.); float st=step(.985,h)*smoothstep(.34,.02,length(fp))*(h-.985)*66.;
        st*=.55+.45*sin(uTime*(1.5+h*4.)+h*90.); c+=vec3(.75,.85,1.)*st*uMoon*smoothstep(.04,.4,d.y)*.8;
        float m=max(dot(d,uMoonDir),0.); c+=vec3(.75,.85,1.)*uMoon*(smoothstep(.99988,.99993,m)*5.+pow(m,600.)*.5+pow(m,30.)*.05);
      }
      c+=vec3(.5,.55,.8)*uFlash*smoothstep(.9,0.,d.y)*(.4+.6*fbm(d.xz*6.+3.));
      c+=(h21(gl_FragCoord.xy)-.5)*.006*(c+.02);
      c=mix(c,c*.02,uScan.x);
      gl_FragColor=vec4(max(c,0.),1.);
    }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -10; dome.matrixAutoUpdate = false;
  dome.onBeforeRender = (r, s, cam) => { dome.matrixWorld.makeTranslation(cam.matrixWorld.elements[12], cam.matrixWorld.elements[13], cam.matrixWorld.elements[14]); };

  // Tiny blurred panorama: the colour of the air in every direction.
  const airRT = new THREE.WebGLRenderTarget(96, 24, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping });
  U.uAir.value = airRT.texture;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { ...u, uLod: { value: Math.log2(tex.sunset.image.width / 40) } },
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `${SKY} varying vec2 v; uniform float uLod,uFlash; void main(){ float a=(v.x-.5)*6.2831853, e=(max(v.y-.03,0.)/.94)*1.5707963; vec3 d=vec3(sin(a)*cos(e),sin(e)*.9+.03,-cos(a)*cos(e)); vec3 c=skyTex(normalize(d),uLod); c+=vec3(.16,.18,.26)*uFlash; gl_FragColor=vec4(c,1.); }`,
  }));
  const quadScene = new THREE.Scene(); quadScene.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Image-based light for each time of day.
  const envScene = new THREE.Scene();
  const ground = { value: new THREE.Color() };
  const shell = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { ...u, uGround: ground },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `${SKY} varying vec3 vD; uniform vec3 uGround; void main(){ vec3 d=normalize(vD); vec3 c=min(skyTex(d,3.),vec3(9.)); vec3 g=uGround*skyTex(vec3(d.x,.12,d.z),7.); gl_FragColor=vec4(mix(g,c,smoothstep(-.06,.03,d.y)),1.); }`,
  }));
  envScene.add(shell);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envs = [[1, 0, 0, [0.34, 0.3, 0.28]], [0, 1, 0, [0.3, 0.28, 0.3]], [0, 0, 1, [0.5, 0.45, 0.42]]].map(([a, b, c, g]) => { u.uW.value.set(a, b, c); ground.value.setRGB(...g); return pmrem.fromScene(envScene, 0, 0.1, 100).texture; });
  pmrem.dispose(); shell.geometry.dispose();

  const sun = new SunLight('#ffffff', 1);
  sun.castShadow = true; sun.shadow.camera.far = 110; sun.shadow.camera.near = 1; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.2;

  const gold = new THREE.Color(1, 0.55, 0.25), pink = new THREE.Color(1, 0.42, 0.38), moon = new THREE.Color(0.42, 0.55, 0.9), col = new THREE.Color();
  return {
    dome, sun, uniforms: u,
    update(tod, scene) {
      const d1 = ss(0.12, 0.44, tod), n = ss(0.5, 0.8, tod);
      u.uW.value.set(1 - d1, d1 * (1 - n), n);
      U.uNight.value = ss(0.3, 0.62, tod); U.uLamp.value = ss(0.15, 0.3, tod);
      // The sun sinks into the sea, then the moon takes over once it has gone.
      const day = 1 - ss(0.02, 0.42, tod), night = ss(0.6, 0.85, tod);
      const el = (9.5 - 7.5 * ss(0, 0.42, tod)) * D;
      if (day > 0.001) { sun.position.copy(dir(SUN_AZ, el)); col.copy(gold).lerp(pink, ss(0, 0.35, tod)); sun.color.copy(col); sun.intensity = 5.2 * day; }
      else { sun.position.copy(dir(MOON_AZ + 0.5, 38 * D)); sun.color.copy(moon); sun.intensity = 0.55 * night; }
      sun.castShadow = true;
      u.uDiscDir.value.copy(dir(SUN_AZ, (3.4 - 4.6 * ss(0, 0.4, tod)) * D));
      u.uDisc.value.setRGB(1.6, 0.72, 0.28).multiplyScalar(1 - ss(0.28, 0.44, tod));
      u.uMoon.value = ss(0.62, 0.9, tod);
      U.uSunDir.value.copy(day > 0.001 ? u.uDiscDir.value : u.uMoonDir.value).normalize();
      U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
      U.uSunGlow.value.setRGB(1.5, 0.62, 0.3).multiplyScalar(0.22 * (1 - ss(0.2, 0.45, tod)));
      // Environment: sunset -> dusk -> night
      const a = n > 0 ? 1 : 0; scene.environment = envs[a]; U.envMapB.value = envs[a + 1]; U.envMapMix.value = a ? n : d1;
      U.uFog.value.x = 0.00115 + 0.0006 * ss(0.1, 0.4, tod) + 0.0004 * n;
    },
    renderAir(r) { const t = r.getRenderTarget(); r.setRenderTarget(airRT); r.render(quadScene, flat); r.setRenderTarget(t); },
    dispose() { airRT.dispose(); envs.forEach((e) => e.dispose()); },
  };
}
