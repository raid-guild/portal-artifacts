// Coordinates follow the artboard. The matte excludes the banks, leaves and flower heads.
const shoreline = new Path2D(
  'M0 413 L60 401 62 382 171 357 310 350 412 327 491 304 497 299 579 292 630 280 942 283 1205 295 1241 300 1241 341 1256 353 1258 424 1290 391 1312 368 1349 308 1586 337 Q1576 393 1503 465 L1392 595 1244 694 Q1140 719 965 697 Q726 688 605 756 L446 806 516 769 409 801 420 736 333 825 301 823 288 780 198 773 257 713 169 639 84 638 174 595 72 615 118 575 0 608 Z',
)
const vertex = `#version 300 es
out vec2 uv;
uniform vec4 lens;
void main(){
 vec2 pos=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(pos*2.-1.,0.,1.);
 uv=lens.xy+vec2(pos.x,1.-pos.y)*lens.zw;
}`
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D scene,matte,field,fishLayer;
uniform sampler2D firstLight, lastLight, moonlight;
uniform vec3 lightMix;
vec3 painted(vec2 pt) {
 vec3 col=texture(scene,pt).rgb*(1.-dot(lightMix,vec3(1.)));
 if(lightMix.x>0.)col+=texture(firstLight,pt).rgb*lightMix.x;
 if(lightMix.y>0.)col+=texture(lastLight,pt).rgb*lightMix.y;
 if(lightMix.z>0.)col+=texture(moonlight,pt).rgb*lightMix.z;
 return col;
}
uniform float phase, travel;
uniform float fishTop;
uniform vec4 lake;

uniform vec3 winds;
uniform vec4 drops[4];
out vec4 color;
void main(){
 vec3 base=painted(uv);
 float edge=smoothstep(.13,.94,texture(matte,uv).a);
 color=vec4(base,1.);
 if(edge<.005)return;
 // A projected plane, with increasingly short ripples toward the far bank.
 float t=phase;
 float z=lake.y>1.? .84 : uv.y+.08;
 vec2 p=vec2((uv.x-.5)/z,lake.y>1.? uv.y*.94:-.72/z);
 vec2 a=texture(field,p*vec2(.30,1.12)+vec2(-.30*travel,.016*t)).rg-.5;
 vec2 b=texture(field,p*vec2(.74,2.61)+vec2(-.46*travel,.023*t)).rg-.5;
 vec2 c=texture(field,p*vec2(.14,.37)-t*vec2(.012,.003)).rg-.5;
 float across=clamp(uv.x+.09*c.x,0.,1.);
 float wind=mix(mix(winds.x,winds.y,min(1.,across*2.)),winds.z,max(0.,across*2.-1.));
 float gust=abs(wind)*(.92+.42*c.y);
 vec2 slope=(a*.65+b*.31+c*.34)*(.24+gust*1.31);
 float shallow=smoothstep(.55,.84,uv.y);
 float mirror=1.-smoothstep(.28,.49,uv.x);
 vec2 bend=slope*vec2(.0042,.0036)*edge*(1.+mirror*.8+shallow);
 // Expanding surface waves displace the refracted image under each ring.
 for(int i=0;i<4;i++){
   float age=drops[i].z;
   if(age<=0.||age>=3.4)continue;
   vec2 d=(((uv*vec2(1672.,941.)-lake.zw)/lake.xy)/vec2(1672.,941.)-drops[i].xy)*vec2(1672.,3764.);
   float r=length(d);
   float delta=r-36.*pow(age,.79);
   float falloff=exp(-abs(delta)*.13)*(1.-age/3.4);
   bend+=d/max(r,1.)*sin(delta*.75)*.006*drops[i].w*falloff*edge;
 }
 vec3 water=painted(uv+bend);
 // Refracted light on the sand. Interference prevents a single repeating lattice.
 vec2 q=p*vec2(1.,1.34);
 float beam=texture(field,q*.31+vec2(.004*t,.0)+slope*.007).b;
 float pool=texture(field,q*.22-vec2(0.,.007*t)+a*.006).b;
 water+=vec3(.92,.82,.45)*shallow*(beam*.14+pool*.09-.021);
 // The same normals bend the fish and the pool floor. Reflections sit above both.
 vec2 fishUV=(((uv+bend*.72)*vec2(1672.,941.)-lake.zw)/lake.xy-vec2(0.,fishTop))/vec2(textureSize(fishLayer,0));
 vec4 shoal=texture(fishLayer,fishUV);
 water=water*(1.-shoal.a)+shoal.rgb*(vec3(1.)-vec3(.16,.08,.02)*lightMix.x-vec3(.2,.38,.28)*lightMix.y-vec3(.54,.46,.33)*lightMix.z);
 float reflected=1.-dot(lightMix,vec3(.31,.59,.79));
 float sky=smoothstep(.045,.235,slope.y+.28*slope.x);
 water+=vec3(.27,.51,.57)*sky*reflected*(.068+.046*gust)+vec3(.04,.13,.17)*slope.y;
 float light=exp(-abs(p.x+.23+.13*c.x)*4.);
 float shine=smoothstep(.228,.315,slope.y+.35*slope.x)*(.045+.955*light)*(1.-shallow)*(.34+.6*sky);
 water=mix(water,vec3(1.,.96,.78),shine*reflected*(lake.y>1.?.23:.55));
 color=vec4(mix(base,water,edge),1.);
}`
// Periodic height gradients and a Voronoi light pattern. Generated once, then
// advected in opposing directions by the shader with no per-frame uploads.
function waveTexture() {
  const size = 512,
    pixels = new Uint8Array(size * size * 4)
  let seed = 5125
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const count = 16
  const points = Array.from({ length: count * count }, () => [
    0.1 + 0.8 * random(),
    0.1 + 0.8 * random(),
  ])
  const wrap = (k) => (k + count) % count
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i * count) / size,
        y = (j * count) / size,
        idx = (j * size + i) * 4
      let m = 9,
        n = 9
      for (let v = Math.floor(y) - 1; v <= Math.floor(y) + 1; v++)
        for (let u = Math.floor(x) - 1; u <= Math.floor(x) + 1; u++) {
          const [dx, dy] = points[wrap(u) + count * wrap(v)]
          const d = (x - u - dx) ** 2 + (y - v - dy) ** 2
          if (d < m) {
            n = m
            m = d
          } else if (d < n) n = d
        }
      pixels[idx + 2] = 255 * Math.exp(-24 * (Math.sqrt(n) - Math.sqrt(m)))
      pixels[idx + 3] = 255
    }
  for (let channel = 0; channel < 2; channel++) {
    const height = new Float32Array(size * size)
    for (let k = 0; k < 36; k++) {
      const l = 4 + random() * 46,
        angle = random() * Math.PI * 2
      const dx = Math.round(l * Math.cos(angle)),
        dy = Math.round(l * Math.sin(angle)),
        phase = random() * size
      const lut = Array.from(
        { length: size },
        (_, i) => Math.sin(((i + phase) * Math.PI * 2) / size) * 32,
      )
      for (let j = 0; j < size; j++)
        for (let i = 0; i < size; i++)
          height[j * size + i] += lut[(i * dx + j * dy) & 511]
    }
    for (let i = 0; i < height.length; i++)
      pixels[i * 4 + channel] = Math.min(
        255,
        Math.max(0, 128 + height[i] * 0.3),
      )
  }
  return pixels
}
function createWater(canvas, plate) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: 'low-power',
  })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, src)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const mask = document.createElement('canvas')
  mask.width = W
  mask.height = H
  const ctx = mask.getContext('2d')
  ctx.filter = 'blur(9px)'
  ctx.fillStyle = 'white'
  ctx.fill(shoreline)
  const ridgeMask = document.createElement('canvas')
  ridgeMask.width = W
  ridgeMask.height = H
  const high = ridgeMask.getContext('2d')
  high.fillStyle = 'white'
  high.filter = 'blur(7px)'
  high.fill(lagoon)
  const textures = []
  const uniform = (name) => gl.getUniformLocation(program, name)
  for (const [i, name] of [
    'scene',
    'matte',
    'field',
    'ridge',
    'ridgeMask',
  ].entries()) {
    const target = gl.TEXTURE_2D
    gl.activeTexture(gl.TEXTURE0 + i)
    const texture = gl.createTexture()
    textures.push(texture)
    gl.bindTexture(target, texture)
    if (i < 3) gl.uniform1i(uniform(name), i)
    if (i === 2)
      gl.texImage2D(
        target,
        0,
        gl.RGBA,
        512,
        512,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        waveTexture(),
      )
    else if (i === 3)
      continue // Upload the ridge on its first appearance.
    else
      gl.texImage2D(
        target,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        [plate, mask, null, null, ridgeMask][i],
      )
    for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(target, param, i === 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.generateMipmap(target)
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }
  // Keep the dynamic texture cropped to the basin, in premultiplied alpha.
  gl.activeTexture(gl.TEXTURE3)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.uniform1i(uniform('fishLayer'), 3)
  gl.uniform1f(uniform('fishTop'), fishTop)
  gl.texStorage2D(
    gl.TEXTURE_2D,
    1,
    gl.RGBA8,
    underwater.width,
    underwater.height,
  )
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const phase = uniform('phase'),
    travel = uniform('travel'),
    wind = uniform('winds'),
    centers = uniform('drops[0]'),
    waves = new Float32Array(16)
  let ridgeUploaded = false
  let current = null,
    uploaded = -1
  const lightMix = uniform('lightMix')
  const shades = [[], []]
  for (const [i, name] of ['firstLight', 'lastLight', 'moonlight'].entries())
    gl.uniform1i(uniform(name), 4 + i)
  // Reuse the lit textures on subsequent visits. Keep the other camera
  // in its own cache so a passing palm can show both at once.
  function lightTexture(above, i) {
    const set = shades[Number(above)]
    if (set[i]) return set[i]
    const obj = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, obj)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      litScene(above, i),
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.generateMipmap(gl.TEXTURE_2D)
    set[i] = obj
    return obj
  }
  const lake = uniform('lake')
  const lens = uniform('lens')
  return (t, wavePhase, above = false, camera) => {
    // Sample the visible region at drawing-buffer resolution during closeups.
    const span = 1 / (camera?.zoom || 1)
    gl.uniform4f(lens, (camera?.x || 0) / W, (camera?.y || 0) / H, span, span)
    if (above && !ridgeUploaded) {
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, textures[3])
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ridge)
      for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE)
      gl.generateMipmap(gl.TEXTURE_2D)
      ridgeUploaded = true
    }
    if (above !== current) {
      current = above
      for (let i = 0; i < 2; i++) {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, textures[i + (above ? 3 : 0)])
      }
      gl.activeTexture(gl.TEXTURE3)
      gl.uniform4fv(lake, above ? projection : [1, 1, 0, 0])
    }
    gl.uniform3fv(lightMix, light)
    for (let i = 0; i < 3; i++) {
      gl.activeTexture(gl.TEXTURE4 + i)
      gl.bindTexture(
        gl.TEXTURE_2D,
        light[i] > 0 ? lightTexture(above, i) : textures[above ? 3 : 0],
      )
    }
    gl.activeTexture(gl.TEXTURE3)
    if (uploaded !== t) {
      uploaded = t
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        underwater,
      )
    }
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform1f(phase, wavePhase)
    gl.uniform1f(travel, rippleTravel / W)
    gl.uniform3f(
      wind,
      surfaceWind(t, 0),
      surfaceWind(t, W / 2),
      surfaceWind(t, W),
    )
    waves.fill(0)
    drops.forEach(({ x, y, start, strength }, i) => {
      waves[4 * i] = x / W
      waves[4 * i + 1] = y / H
      waves[4 * i + 2] = t - start
      waves[4 * i + 3] = strength
    })
    gl.uniform4fv(centers, waves)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
