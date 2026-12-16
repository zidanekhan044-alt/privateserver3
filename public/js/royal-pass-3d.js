import * as THREE from './three.module.js';

const mount = document.getElementById('royalPassPhoenix');
if (!mount) throw new Error('Royal Pass phoenix mount is missing.');

try {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 0.79, 0.1, 40);
  camera.position.set(0, 0, 7.5);

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  mount.replaceChildren(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xb8f5ff, 0x142143, 1.3));
  const rimLight = new THREE.PointLight(0x16cfff, 14, 7, 2);
  rimLight.position.set(0.7, 0.1, 2.1);
  scene.add(rimLight);

  const flight = new THREE.Group();
  flight.scale.setScalar(1.16);
  scene.add(flight);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const imageTexture = new THREE.TextureLoader().load('public/image/RoyalPassExactReference.png', () => renderer.render(scene, camera), undefined, error => {
    mount.dataset.threeError = `Phoenix image failed to load: ${String(error?.message || error)}`;
  });
  imageTexture.colorSpace = THREE.SRGBColorSpace;
  imageTexture.wrapS = THREE.ClampToEdgeWrapping;
  imageTexture.wrapT = THREE.ClampToEdgeWrapping;
  imageTexture.repeat.set(1, 1);
  imageTexture.minFilter = THREE.LinearMipmapLinearFilter;
  imageTexture.magFilter = THREE.LinearFilter;
  imageTexture.generateMipmaps = true;

  const phoenixMask = `
    float phoenixMask(vec3 color) {
      float high = max(max(color.r, color.g), color.b);
      float low = min(min(color.r, color.g), color.b);
      float luminance = dot(color, vec3(0.299, 0.587, 0.114));
      float chroma = high - low;
      return max(smoothstep(0.13, 0.29, luminance), smoothstep(0.028, 0.12, chroma));
    }
  `;
  const cropWidth = 0.445;
  const textureVertexShader = `
    varying vec2 vUv;
    void main() {
      vUv = vec2(uv.x * 0.445, uv.y);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const makeMaskTexture = points => {
    const canvas = document.createElement('canvas');
    canvas.width = 1672;
    canvas.height = 941;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.beginPath();
    points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
    context.closePath();
    context.fill();
    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
  };
  // These masks cut the original reference pixels into independent wing layers.
  const leftWingMask = makeMaskTexture([[281,42],[260,88],[238,136],[214,102],[201,161],[177,133],[170,205],[137,177],[153,238],[101,224],[123,279],[55,264],[87,308],[14,318],[65,349],[8,363],[56,392],[27,408],[94,429],[65,444],[148,463],[132,480],[230,481],[288,456],[331,419],[369,384],[358,350],[332,315],[310,269],[295,216],[286,159]]);
  const rightWingMask = makeMaskTexture([[421,357],[438,322],[472,319],[454,293],[500,283],[479,260],[537,247],[513,224],[565,206],[548,183],[591,167],[579,137],[603,77],[630,118],[650,171],[684,223],[719,299],[698,321],[739,343],[701,364],[730,389],[682,407],[715,421],[642,442],[662,456],[573,477],[488,452],[438,421],[410,390]]);
  const imageUniforms = { value: imageTexture };
  const timeUniform = { value: 0 };
  const revealUniform = { value: reducedMotion ? 1 : 0 };
  const baseUniforms = {
    uImage: imageUniforms,
    uLeftWingMask: { value: leftWingMask },
    uRightWingMask: { value: rightWingMask },
    uOpacity: revealUniform
  };
  const phoenixMaterial = new THREE.ShaderMaterial({
    uniforms: baseUniforms,
    vertexShader: textureVertexShader,
    fragmentShader: `
      uniform sampler2D uImage;
      uniform sampler2D uLeftWingMask;
      uniform sampler2D uRightWingMask;
      uniform float uOpacity;
      varying vec2 vUv;
      ${phoenixMask}
      void main() {
        vec4 pixel = texture2D(uImage, vUv);
        float leftWing = texture2D(uLeftWingMask, vUv).r;
        float rightWing = texture2D(uRightWingMask, vUv).r;
        float alpha = phoenixMask(pixel.rgb) * (1.0 - max(leftWing, rightWing)) * uOpacity;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(pixel.rgb, alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });

  const bodyGeometry = new THREE.PlaneGeometry(1.78, 2.25);
  const phoenixPlane = new THREE.Mesh(bodyGeometry, phoenixMaterial);
  phoenixPlane.position.z = 0.03;
  phoenixPlane.renderOrder = 2;
  flight.add(phoenixPlane);

  const wingMaterial = maskTexture => new THREE.ShaderMaterial({
    uniforms: {
      uImage: imageUniforms,
      uWingMask: { value: maskTexture },
      uOpacity: revealUniform
    },
    vertexShader: textureVertexShader,
    fragmentShader: `
      uniform sampler2D uImage;
      uniform sampler2D uWingMask;
      uniform float uOpacity;
      varying vec2 vUv;
      ${phoenixMask}
      void main() {
        vec4 pixel = texture2D(uImage, vUv);
        float cutout = smoothstep(0.015, 0.48, texture2D(uWingMask, vUv).r);
        float alpha = phoenixMask(pixel.rgb) * cutout * uOpacity;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(pixel.rgb, alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });
  const wingGeometry = new THREE.PlaneGeometry(1.78, 2.25, 1, 1);
  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.035, 0.23, 0.1);
  const leftWing = new THREE.Mesh(wingGeometry, wingMaterial(leftWingMask));
  leftWing.position.set(0.035, -0.23, -0.04);
  leftWing.renderOrder = 3;
  leftWingPivot.add(leftWing);
  flight.add(leftWingPivot);
  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.12, 0.23, 0.1);
  const rightWing = new THREE.Mesh(wingGeometry, wingMaterial(rightWingMask));
  rightWing.position.set(-0.12, -0.23, -0.04);
  rightWing.renderOrder = 3;
  rightWingPivot.add(rightWing);
  flight.add(rightWingPivot);

  const flameUniforms = { uTime: timeUniform, uOpacity: revealUniform };
  const blueFlameMaterial = new THREE.ShaderMaterial({
    uniforms: flameUniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform float uOpacity; varying vec2 vUv;
      void main(){
        float wobble=sin(uTime*5.2+vUv.y*12.0)*0.055;
        float width=mix(0.32,0.015,vUv.y);
        float edge=abs(vUv.x-0.5-wobble);
        float shape=1.0-smoothstep(width-0.035,width+0.035,edge);
        float tip=1.0-smoothstep(0.86,1.0,vUv.y);
        float alpha=shape*tip*uOpacity*0.15;
        vec3 color=mix(vec3(0.02,0.16,0.92),vec3(0.10,0.82,1.0),vUv.y);
        gl_FragColor=vec4(color,alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false
  });
  const blueFlames = [];
  for (let i=0;i<3;i++) {
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(0.24,0.44), blueFlameMaterial);
    flame.position.set((i-1)*0.16,-0.78,0.16+i*0.004);
    flame.userData.phase=i*1.8;
    flame.renderOrder=4;
    flight.add(flame);
    blueFlames.push(flame);
  }

  const aura = new THREE.Mesh(
    new THREE.TorusGeometry(1.23, 0.012, 6, 100),
    new THREE.MeshBasicMaterial({ color: 0x37d9ff, transparent: true, opacity: reducedMotion ? 0.2 : 0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  aura.scale.x = 0.79;
  aura.position.set(0, 0, -0.25);
  aura.rotation.set(0.08, 0.06, 0.14);
  flight.add(aura);

  const sparkCount = 26;
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkSeeds = [];
  for (let i = 0; i < sparkCount; i++) {
    const angle = (i / sparkCount) * Math.PI * 2;
    const radius = 1.1 + (i % 4) * 0.07;
    const x = Math.cos(angle) * radius * 0.7;
    const y = Math.sin(angle) * radius;
    const z = Math.sin(i * 2.2) * 0.2;
    sparkPositions.set([x, y, z], i * 3);
    sparkSeeds.push({ angle, radius, z, speed: 0.1 + (i % 3) * 0.025 });
  }
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  const sparkMaterial = new THREE.PointsMaterial({
    color: 0x83eaff,
    size: 0.026,
    transparent: true,
    opacity: reducedMotion ? 0.58 : 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true
  });
  flight.add(new THREE.Points(sparkGeometry, sparkMaterial));

  const glints = [];
  for (let i = 0; i < 4; i++) {
    const glint = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.035, 0),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0x75eaff : 0xbbefff, transparent: true, opacity: reducedMotion ? 0.6 : 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    glint.userData.phase = i * 1.5;
    glint.userData.baseY = Math.cos(i * 1.7) * 1.2;
    glint.position.set(Math.sin(i * 1.7) * 0.88, glint.userData.baseY, 0.22);
    flight.add(glint);
    glints.push(glint);
  }

  function resize() {
    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  resize();

  let animationStart = performance.now();
  let animationFrame = 0;
  let active = false;
  let inViewport = false;
  function renderFrame() {
    animationFrame = 0;
    if (!active || reducedMotion) return;
    animationFrame = requestAnimationFrame(renderFrame);
    const time = (performance.now() - animationStart) / 1000;
    timeUniform.value = time;
    const entry = Math.min(1, time / 0.9);
    const reveal = entry * entry * (3 - 2 * entry);
    revealUniform.value = reveal;
    flight.scale.setScalar(1.16 * (0.84 + 0.16 * reveal));
    flight.position.y = -0.12 * (1 - reveal) + Math.sin(time * 1.15) * 0.06 * reveal;
    flight.rotation.y = Math.sin(time * 0.48) * 0.11;
    flight.rotation.x = Math.sin(time * 0.73) * 0.035;
    flight.rotation.z = Math.sin(time * 0.56) * 0.022;
    const wingTime = Math.max(0, time - 0.72);
    const flap = Math.sin(wingTime * 3.35) * reveal;
    leftWingPivot.rotation.z = -flap * 0.34;
    rightWingPivot.rotation.z = flap * 0.34;
    leftWingPivot.rotation.y = -0.08 - flap * 0.12;
    rightWingPivot.rotation.y = 0.08 + flap * 0.12;
    const breathe = 1 + Math.sin(time * 1.4) * 0.008;
    phoenixPlane.scale.set(breathe, breathe, 1);
    aura.rotation.z += 0.0014;
    aura.material.opacity = (0.14 + (Math.sin(time * 1.5) + 1) * 0.035) * reveal;
    blueFlames.forEach(flame => {
      const phase = time * 6 + flame.userData.phase;
      flame.scale.y = 0.72 + (Math.sin(phase) + 1) * 0.17;
      flame.position.y = -0.78 + Math.sin(phase) * 0.025;
    });
    const positions = sparkGeometry.attributes.position.array;
    for (let i = 0; i < sparkCount; i++) {
      const spark = sparkSeeds[i];
      const angle = spark.angle + time * spark.speed;
      positions[i * 3] = Math.cos(angle) * spark.radius * 0.7;
      positions[i * 3 + 1] = Math.sin(angle) * spark.radius;
      positions[i * 3 + 2] = spark.z + Math.sin(time * 1.7 + i) * 0.035;
    }
    sparkGeometry.attributes.position.needsUpdate = true;
    sparkMaterial.opacity = 0.58 * reveal;
    glints.forEach((glint, i) => {
      const phase = time * 1.5 + glint.userData.phase;
      glint.scale.setScalar(0.35 + (Math.sin(phase) + 1) * 0.28);
      glint.material.opacity = (0.24 + (Math.sin(phase) + 1) * 0.18) * reveal;
      glint.position.y = glint.userData.baseY + Math.sin(phase) * 0.04;
      glint.rotation.x += 0.007;
      glint.rotation.y += 0.009;
    });
    renderer.render(scene, camera);
  }

  function setActive() {
    const shouldBeActive = inViewport && document.visibilityState === 'visible';
    if (shouldBeActive && !active) animationStart = performance.now();
    active = shouldBeActive;
    if (active && !reducedMotion && !animationFrame) renderFrame();
    if (!active && animationFrame) {
      cancelAnimationFrame(animationFrame);
      animationFrame = 0;
    }
  }
  new IntersectionObserver(entries => {
    inViewport = entries.some(entry => entry.isIntersecting);
    setActive();
  }, { threshold: 0.08 }).observe(mount);
  document.addEventListener('visibilitychange', setActive);
  new ResizeObserver(resize).observe(mount);
} catch (error) {
  mount.dataset.threeError = String(error?.message || error);
  console.error('Royal Pass 3D phoenix could not start:', error);
}
