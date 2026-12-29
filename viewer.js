// A small, demand-rendered WebGL viewer. Mesh positions are in chart units.
(() => {
  const canvas = document.querySelector('#model');
  const panel = document.querySelector('#viewer');
  const status = document.querySelector('#modelStatus');
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: false,
  });
  const fail = () => {
    panel.hidden = true;
    status.textContent = '3D unavailable. The fingering diagrams are below.';
  };
  if (!gl) return fail();

  const program = gl.createProgram();
  function shader(type, source) {
    const part = gl.createShader(type);
    gl.shaderSource(part, source);
    gl.compileShader(part);
    if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part));
    gl.attachShader(program, part);
    gl.deleteShader(part);
  }
  try {
    shader(
      gl.VERTEX_SHADER,
      `
      attribute vec3 position, normal;
      attribute float packedTag, occlusion;
      uniform vec4 rotation;
      uniform vec2 scale, offset;
      varying vec3 n, base;
      varying float gloss;
      vec3 spin(vec3 v) {
        return v + 2.0 * cross(rotation.xyz, cross(rotation.xyz, v) + rotation.w*v);
      }
      void main() {
        vec3 p = position/64.0;
        vec3 q = spin(p);
        gl_Position = vec4(q.xy*scale+offset,-q.z/640.0,1.0);
        n = spin(normal);
        float material=mod(packedTag,4.);
        gloss = material == 1.0 ? 1.0 : 0.0;
        float stripe = sin(.061*p.x + .031*p.y + 1.5*sin(.065*p.y+.04*p.z));
        vec3 glaze = mix(vec3(.14,.62,.59),vec3(.38,.39,.29),smoothstep(-.7,1.1,stripe-.013*p.y));
        base = material < .5 ? vec3(.043,.08,.087) : material < 1.5 ? glaze :
          material < 2.5 ? vec3(.94,.65,.48) : vec3(1.,.79,.69);
        base *= (1.0-floor(packedTag/4.)/80.) * (1.0-occlusion);
        gloss *= 1.0-occlusion;
      }`,
    );
    shader(
      gl.FRAGMENT_SHADER,
      `
      precision mediump float;
      varying vec3 n, base;
      varying float gloss;
      void main() {
        vec3 N = normalize(n);
        vec3 light = normalize(vec3(-.55,.76,.67));
        float key = max(0.,dot(N,light));
        float shine = max(0.,dot(N,normalize(light+vec3(0.,0.,1.))));
        vec3 color = base*(.51+.49*key+.095*N.y);
        color += (.07+.29*gloss)*pow(shine,32.);
        color += vec3(.10,.13,.15)*max(0.,dot(N,vec3(.8,-.4,-.45)));
        gl_FragColor=vec4(color,1.);
      }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
  } catch (e) {
    console.error(e);
    return fail();
  }
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  const [position, normal, material] = ['position', 'normal', 'packedTag'].map((name) =>
    gl.getAttribLocation(program, name),
  );
  for (const i of [position, normal, material]) gl.enableVertexAttribArray(i);
  const shadow = gl.getAttribLocation(program, 'occlusion');
  const [rotation, scale, offset] = ['rotation', 'scale', 'offset'].map((name) =>
    gl.getUniformLocation(program, name),
  );
  const array = gl.ARRAY_BUFFER,
    elements = gl.ELEMENT_ARRAY_BUFFER;
  function upload(target, bytes) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, bytes, gl.STATIC_DRAW);
    return buffer;
  }
  async function fetchBytes(path, signal) {
    const response = await fetch('models/' + path, { signal });
    if (!response.ok) throw Error(response.status);
    return response.arrayBuffer();
  }
  function mesh(data, indices) {
    const [vertices, count] = new Uint32Array(data, 0, 2);
    const split = 8 + vertices * 10;
    if (
      indices
        ? split + shell.vertices !== data.byteLength || count !== indices.count
        : split + count * 2 !== data.byteLength
    )
      throw Error('Invalid model');
    return {
      vertices,
      shade: indices && upload(array, new Uint8Array(data, split)),
      v: upload(array, new Uint8Array(data, 8, split - 8)),
      i: indices?.buffer || upload(elements, new Uint16Array(data, split)),
      count,
    };
  }
  function draw(mesh) {
    gl.bindBuffer(array, mesh.v);
    gl.vertexAttribPointer(position, 3, gl.SHORT, false, 10, 0);
    gl.vertexAttribPointer(normal, 3, gl.BYTE, true, 10, 6);
    gl.vertexAttribPointer(material, 1, gl.UNSIGNED_BYTE, false, 10, 9);
    gl.bindBuffer(elements, mesh.i);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }
  const angles = {
    reset: [-0.33, 0.14, 0, 0.93],
    top: [0, 0, 0, 1],
    under: [1, 0, 0, 0],
    edge: [-0.707, 0, 0, 0.707],
  };
  const unit = (q) => {
    const len = Math.hypot(...q);
    return q.map((x) => x / len);
  };
  let q = unit(angles.reset),
    zoom = 1,
    dx = 0,
    dy = 0,
    frame = 0,
    shell,
    hands;
  let width = 1,
    height = 1,
    show = true;
  // Reduce fill cost only during sustained slow drags. A stationary pose
  // is always drawn at full detail, and has no animation loop.
  let previous = 0,
    slow = 0,
    quality = 1;
  function resize() {
    const ratio = Math.min(devicePixelRatio, 2, 1000 / width) * quality;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  function paint(now) {
    if (points.size) {
      const dt = now - previous;
      previous = now;
      slow = dt > 55 ? 0 : Math.max(0, slow + (dt > 21 ? 2 : -1));
      if (slow >= 10 && quality > 0.65) {
        quality *= 0.8;
        slow = 0;
        resize();
      }
    }
    frame = 0;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4fv(rotation, q);
    gl.uniform2f(scale, zoom / 238, (zoom * width) / height / 238);
    gl.uniform2f(offset, dx, dy);
    if (show && hands) {
      gl.bindBuffer(array, hands.shade);
      gl.enableVertexAttribArray(shadow);
      gl.vertexAttribPointer(shadow, 1, gl.UNSIGNED_BYTE, true, 1, 0);
    }
    if (shell) draw(shell);
    gl.disableVertexAttribArray(shadow);
    if (hands && show) draw(hands);
  }
  function refresh() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    if (!width || !height) return;
    resize();
    refresh();
  }).observe(canvas);
  function turn(x, y) {
    const r = Math.hypot(x, y);
    if (!r) return;
    const k = Math.sin(r / 2) / r,
      a = y * k,
      b = x * k,
      c = Math.cos(r / 2);
    const [i, j, h, w] = q;
    q = unit([
      c * i + a * w + b * h,
      c * j + b * w - a * h,
      c * h + a * j - b * i,
      c * w - a * i - b * j,
    ]);
    refresh();
  }
  function control(action) {
    if (Object.hasOwn(angles, action)) {
      q = unit(angles[action]);
      zoom = 1;
      dx = dy = 0;
    } else zoom = Math.min(3.4, Math.max(0.56, zoom * (action === 'in' ? 1.24 : 1 / 1.24)));
    refresh();
  }
  panel.addEventListener('click', (e) => {
    if (e.target.dataset.view) control(e.target.dataset.view);
  });
  const points = new Map();
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    points.set(e.pointerId, e);
  };
  canvas.onlostpointercapture =
    canvas.onpointercancel =
    canvas.onpointerup =
      (e) => {
        points.delete(e.pointerId);
        if (!points.size) {
          slow = previous = 0;
          if (quality < 1) {
            quality = 1;
            resize();
            refresh();
          }
        }
      };
  canvas.onpointermove = (e) => {
    const old = points.get(e.pointerId);
    if (!old) return;
    const x = e.clientX - old.clientX,
      y = e.clientY - old.clientY;
    if (points.size === 1) turn((x * 5) / width, (y * 5) / width);
    else if (points.size === 2) {
      const other = [...points.values()].find((p) => p !== old);
      const distance = (p) =>
        Math.max(5, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
      const angle = (p) => Math.atan2(p.clientY - other.clientY, p.clientX - other.clientX);
      const roll = (angle(old) - angle(e)) / 2;
      const c = Math.cos(roll),
        s = Math.sin(roll);
      const [i, j, h, w] = q;
      q = unit([c * i - s * j, c * j + s * i, c * h + s * w, c * w - s * h]);
      zoom = Math.min(3.4, Math.max(0.56, (zoom * distance(e)) / distance(old)));
      dx += x / width;
      dy -= y / height;
      refresh();
    }
    points.set(e.pointerId, e);
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || document.activeElement === canvas) {
        e.preventDefault();
        zoom = Math.max(0.56, Math.min(3.4, zoom * Math.exp(-e.deltaY * 0.003)));
        refresh();
      }
    },
    { passive: false },
  );
  canvas.onkeydown = (e) => {
    const arrows = {
      ArrowLeft: [-0.16, 0],
      ArrowRight: [0.16, 0],
      ArrowUp: [0, -0.16],
      ArrowDown: [0, 0.16],
    };
    if (Object.hasOwn(arrows, e.key)) turn(...arrows[e.key]);
    else if (['+', '=', '-', 'Home'].includes(e.key))
      control(e.key === 'Home' ? 'reset' : e.key === '-' ? 'out' : 'in');
    else return;
    e.preventDefault();
  };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fail();
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  const ready = Promise.all([
    fetchBytes('alto.bin').then((data) => {
      shell = mesh(data);
      refresh();
    }),
    fetchBytes('hands.idx').then((data) => ({
      buffer: upload(elements, new Uint16Array(data)),
      count: data.byteLength / 2,
    })),
  ]);
  let request;
  async function select(n) {
    request?.abort();
    const { signal } = (request = new AbortController());
    status.textContent = 'Loading 3D grip…';
    if (hands) {
      gl.deleteBuffer(hands.v);
      gl.deleteBuffer(hands.shade);
      hands = null;
      refresh();
    }
    try {
      const [[, indices], data] = await Promise.all([ready, fetchBytes(n + '.bin?v=2', signal)]);
      if (signal.aborted) return;
      hands = mesh(data, indices);
      panel.hidden = false;
      status.textContent = 'Drag to rotate · Pinch to zoom · Twist or pan with two fingers';
      refresh();
    } catch (e) {
      if (!signal.aborted) fail();
    }
  }
  document.addEventListener('gripchange', (e) => select(e.detail));
  document.querySelector('#toggle').addEventListener('click', () => {
    show = !document.body.classList.contains('noHands');
    refresh();
  });
  select(Number(canvas.dataset.note));
})();
