// Draws the ground and the scents. Each scent is a cloud of particles sampled
// from a photo (or from a word). Positions are computed in the vertex shader
// from time alone: far from the dog a particle rides the wind, close to it the
// particle goes back to its own place in the picture.
// Colors follow what a dog sees: blues and yellows, no reds or greens.

const GROUND_VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v=p; gl_Position=vec4(p,0.,1.); }`;

const GROUND_FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform vec2 uCam,uHalf,uWind; uniform float uZoom,uTime,uWorld,uNight; uniform sampler2D uLand;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
// One layer of grass: a short stroke per cell, leaning with the wind.
float blades(vec2 w,float cell,float gust){
  vec2 id=floor(w/cell); float r=h(id);
  vec2 q=(fract(w/cell)-.5)*cell-(vec2(h(id+7.),h(id+3.))-.5)*cell*.5;
  vec2 d=normalize(uWind*(.5+gust)+vec2(r-.5,-.9)); float len=cell*(.16+.2*r);
  float t=clamp(dot(q,d),-len,len); float wd=1.1*(1.-.8*(t+len)/(2.*len));
  return smoothstep(wd+.9/uZoom,wd,length(q-d*t))*step(.35,r);
}
void main(){
  vec2 w=uCam+v*vec2(1,-1)*uHalf;
  vec3 c=texture(uLand,w/uWorld+.5).rgb;
  float gust=n(w*.0021-uWind*uTime*.35), patchy=n(w*.0045+9.)*.6+n(w*.017)*.4;
  c*=.93+.08*patchy+.05*gust;
  float close=smoothstep(.35,.7,uZoom);
  // Grass where the ground is yellow, ripples where it is blue, nothing on snow or concrete.
  float grass=smoothstep(.1,.26,c.r-c.b), water=smoothstep(.09,.17,c.b-c.r);
  float tuft=smoothstep(.42,.68,n(w*.011+31.));
  float g=max(blades(w,27.,gust),blades(w+17.,19.,gust)*.8);
  c*=1.-.2*g*close*grass*(.25+.75*tuft);
  float swell=n(w*vec2(.004,.02)-uWind*uTime*.12);
  float line=abs(fract(w.y*.022+n(w*vec2(.009,.014)+uTime*.07)*2.6)-.5);
  c+=.085*water*close*smoothstep(.045,.012,line)*smoothstep(.5,.72,swell);
  c=mix(c,vec3(.075,.095,.2)+c*.13,uNight);
  o=vec4(c,1);
}`;

const SCENT_VS = `#version 300 es
in vec2 aUv; in vec4 aSeed;
uniform vec2 uCam,uHalf,uWind,uSrc,uSize,uGrid,uNose; uniform float uZoom,uTime,uAsm,uPx,uNight,uInk,uPhase,uFade;
uniform vec4 uClear; uniform float uClearing;
uniform sampler2D uTex;
out vec4 vC; out float vA; out float vRot;
void main(){
  vec4 t=texture(uTex,aUv);
  vec3 dog=vec3(t.r*.45+t.g*.55); dog.b=t.b*.85+t.g*.15;
  // Hold colors away from the ground so pale skies still read as scent.
  dog=mix(dog,dog*dog*(3.-2.*dog),.5);
  vec2 home=uSrc+(aUv-.5)*uSize;
  // Out on the wind
  float life=16.+12.*aSeed.x, age=fract(uTime/life+aSeed.y+uPhase);
  float along=pow(age,.8)*(780.+520.*aSeed.z);
  vec2 perp=vec2(-uWind.y,uWind.x);
  float a=aSeed.w*6.2832;
  float spread=16.+along*.17;
  float mean=sin(along*.0065-uTime*.32+uPhase*40.)*along*.11+sin(along*.017-uTime*.5+uPhase*17.)*along*.035;
  vec2 air=uSrc+(aUv-.5)*uSize*.55+uWind*along+perp*(mean+sin(a+age*3.)*spread*(aSeed.x-.2))+uWind*cos(a)*spread*.4;
  // Coming home: each particle has its own moment, and swings in on a curve.
  float k=smoothstep(0.,1.,clamp((uAsm*1.55-aSeed.x*.55),0.,1.));
  vec2 p=mix(air,home,k); vec2 d=home-air;
  p+=vec2(-d.y,d.x)*sin(k*3.1416)*.22*(aSeed.z-.3);
  // Breathing in: loose particles bend toward the nose.
  vec2 to=uNose-p; float nd=length(to);
  p+=to*(1.-k)*.55*exp(-nd*nd/52000.);
  vec2 s=(p-uCam)/uHalf; gl_Position=vec4(s.x,-s.y,0,1);
  float cell=uSize.x/uGrid.x;
  float loose=(3.+11.*aSeed.z*aSeed.z*aSeed.z)*(1.+age*.5);
  float px=mix(loose,cell*1.12,k)*uZoom;
  gl_PointSize=max(px,1.35)*uPx;
  vA=mix(smoothstep(0.,.05,age)*smoothstep(1.,.55,age)*(.55+.45*aSeed.z),uFade,k)*t.a;
  // Loose scent parts around the words being read.
  vec2 q=abs(p-uClear.xy)-uClear.zw; float off=length(max(q,0.));
  vA*=1.-(1.-k)*uClearing*.93*(1.-smoothstep(0.,55.,off));
  vC=vec4(dog,k); vRot=a+uTime*(aSeed.z-.5);
  if(uInk>.5) vC.rgb=mix(vec3(.08,.11,.2),vec3(.94,.92,.82),uNight);
  else vC.rgb=mix(vC.rgb,vC.rgb*1.1+.06,uNight);
  if(t.a<.35) gl_Position=vec4(2,2,0,1);
}`;

// Loose particles are little curls, like the coat they end up in. Settled ones are square tiles.
const SCENT_FS = `#version 300 es
precision mediump float;
in vec4 vC; in float vA; in float vRot; out vec4 o;
void main(){
  vec2 q=gl_PointCoord*2.-1.; float c=cos(vRot),s=sin(vRot); vec2 r=mat2(c,-s,s,c)*q;
  // One turn of a spiral: thick in the middle of the curl, thin at both ends.
  float turn=atan(r.y,r.x)/6.2832+.5, l=length(r);
  float ring=1.-smoothstep(.1,.24,min(abs(l-(.3+.55*turn)),abs(l-(.3+.55*(turn-1.)))+step(turn,.55)));
  float a=mix(ring,1.,smoothstep(.55,.95,vC.a));
  a*=vA; if(a<.03) discard; o=vec4(vC.rgb*a,a);
}`;

export interface Source {
  x: number; y: number; w: number; h: number;
  /** 0 = all on the wind, 1 = settled into its picture. */
  asm: number;
  /** Opacity of the settled tiles. */
  fade: number;
  phase: number;
  word: boolean;
  tex: WebGLTexture | null;
}
export interface View { x: number; y: number; zoom: number; w: number; h: number }

const GRIDS = { photo: [72, 48], tall: [48, 72], word: [168, 38] } as const;

export function createScent(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  const program = (vs: string, fs: string) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const cache: Record<string, WebGLUniformLocation | null> = {};
    return { p, u: (n: string) => (cache[n] ??= gl.getUniformLocation(p, n)) };
  };
  const ground = program(GROUND_VS, GROUND_FS);
  const scent = program(SCENT_VS, SCENT_FS);

  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(ground.p, 'p'));
  gl.vertexAttribPointer(gl.getAttribLocation(ground.p, 'p'), 2, gl.FLOAT, false, 0, 0);

  // Shuffled, so drawing only the first part of a grid still covers the whole picture.
  const grid = ([cols, rows]: readonly [number, number]) => {
    const n = cols * rows;
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const data = new Float32Array(n * 6);
    order.forEach((c, i) => {
      data.set([((c % cols) + 0.5) / cols, (Math.floor(c / cols) + 0.5) / rows, Math.random(), Math.random(), Math.random(), Math.random()], i * 6);
    });
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const uv = gl.getAttribLocation(scent.p, 'aUv'), seed = gl.getAttribLocation(scent.p, 'aSeed');
    gl.enableVertexAttribArray(uv);
    gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(seed);
    gl.vertexAttribPointer(seed, 4, gl.FLOAT, false, 24, 8);
    return { vao, n, cols, rows };
  };
  const grids = { photo: grid(GRIDS.photo), tall: grid(GRIDS.tall), word: grid(GRIDS.word) };

  const texture = (source: TexImageSource) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  let land: WebGLTexture | null = null;
  let world = 1;

  return {
    texture,
    setLand(image: ImageData, size: number) {
      land = texture(image);
      world = size;
    },
    draw(view: View, sources: Source[], o: { time: number; wind: [number, number]; nose: [number, number]; night: number; dpr: number; clear: { x: number; y: number; hw: number; hh: number; by: number } }) {
      const w = Math.round(view.w * o.dpr), h = Math.round(view.h * o.dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      const half: [number, number] = [view.w / 2 / view.zoom, view.h / 2 / view.zoom];
      const shared = (g: typeof ground) => {
        gl.uniform2f(g.u('uCam'), view.x, view.y);
        gl.uniform2f(g.u('uHalf'), ...half);
        gl.uniform2f(g.u('uWind'), ...o.wind);
        gl.uniform1f(g.u('uZoom'), view.zoom);
        gl.uniform1f(g.u('uTime'), o.time);
        gl.uniform1f(g.u('uNight'), o.night);
      };

      gl.disable(gl.BLEND);
      gl.useProgram(ground.p);
      shared(ground);
      gl.uniform1f(ground.u('uWorld'), world);
      gl.bindTexture(gl.TEXTURE_2D, land);
      gl.bindVertexArray(quad);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(scent.p);
      shared(scent);
      gl.uniform2f(scent.u('uNose'), ...o.nose);
      gl.uniform1f(scent.u('uPx'), o.dpr);
      gl.uniform4f(scent.u('uClear'), o.clear.x, o.clear.y, o.clear.hw, o.clear.hh);
      gl.uniform1f(scent.u('uClearing'), o.clear.by);
      const share = Math.min(1, Math.max(0.6, view.zoom * 2.2));
      for (const s of sources) {
        if (!s.tex) continue;
        // Skip scents whose whole plume is off screen.
        const mx = s.x + o.wind[0] * 600, my = s.y + o.wind[1] * 600;
        if (Math.abs(mx - view.x) > half[0] + 1050 || Math.abs(my - view.y) > half[1] + 1050) continue;
        const g = s.word ? grids.word : s.h > s.w ? grids.tall : grids.photo;
        gl.uniform2f(scent.u('uSrc'), s.x, s.y);
        gl.uniform2f(scent.u('uSize'), s.w, s.h);
        gl.uniform2f(scent.u('uGrid'), g.cols, g.rows);
        gl.uniform1f(scent.u('uAsm'), s.asm);
        gl.uniform1f(scent.u('uFade'), s.fade);
        gl.uniform1f(scent.u('uPhase'), s.phase);
        gl.uniform1f(scent.u('uInk'), s.word ? 1 : 0);
        gl.bindTexture(gl.TEXTURE_2D, s.tex);
        gl.bindVertexArray(g.vao);
        gl.drawArrays(gl.POINTS, 0, Math.ceil(g.n * share));
      }
    },
  };
}
