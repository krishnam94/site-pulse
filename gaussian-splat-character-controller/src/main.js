import * as THREE from 'three'
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { SplatMesh, SparkRenderer } from '@sparkjsdev/spark'
import { normalizeTier, getPassCount, calcVerdict, buildVerdictMessage, escHtml } from './assessment.js'
import './style.css'

// ============================================
// STATE MANAGEMENT
// ============================================
let appState = {
  currentScreen: 'landing', // 'landing', 'loading', 'walkthrough', 'assessment', 'verdict'
  currentSite: null,
  worldsData: null,
  splatMesh: null,
  colliderModel: null,
  // NEW
  uploadedImages: [],      // Array of { file, dataUrl, base64, isPrimary }
  selectedClinicType: 'triage',
  userEmail: null,
  assessmentData: null,    // AI assessment results
  userOverrides: {},       // { criterionId: { passed: bool, note: string } }
  isGeneratedWorld: false  // true if user uploaded photo (vs pre-gen demo)
}

// ============================================
// DOM ELEMENTS
// ============================================
const landingScreen = document.getElementById('landing-screen')
const loadingScreen = document.getElementById('loading-screen')
const loadingText = document.getElementById('loading-text')
const walkthroughScreen = document.getElementById('walkthrough-screen')
const canvasContainer = document.getElementById('canvas-container')
const clickToStart = document.getElementById('click-to-start')
const pausedMenu = document.getElementById('paused-menu')
const currentSiteName = document.getElementById('current-site-name')
const resumeWalkthroughBtn = document.getElementById('resume-walkthrough-btn')
const readyToAssessBtn = document.getElementById('ready-to-assess-btn')
const exitWalkthroughBtn = document.getElementById('exit-walkthrough-btn')
const assessmentScreen = document.getElementById('assessment-screen')
const assessmentSiteName = document.getElementById('assessment-site-name')
const assessmentClinicType = document.getElementById('assessment-clinic-type')
const backToWalkthroughBtn = document.getElementById('back-to-walkthrough-btn')
const showVerdictBtn = document.getElementById('show-verdict-btn')
const downloadReportBtn = document.getElementById('download-report-btn')
const verdictPanel = document.getElementById('verdict-panel')
const verdictIcon = document.getElementById('verdict-icon')
const verdictTitle = document.getElementById('verdict-title')
const verdictMessage = document.getElementById('verdict-message')
const tryOtherSiteBtn = document.getElementById('try-other-site')
const backToMenuBtn = document.getElementById('back-to-menu')

// Assessment sub-elements
const assessmentLoading = document.getElementById('assessment-loading')
const qualityWarning = document.getElementById('quality-warning')
const qualityWarningText = document.getElementById('quality-warning-text')
const proceedAnywayBtn = document.getElementById('proceed-anyway-btn')
const regenerateBtn = document.getElementById('regenerate-btn')
const assessmentResults = document.getElementById('assessment-results')
const sourceImagesSection = document.getElementById('source-images-section')
const sourceImagesContainer = document.getElementById('source-images-container')
const tier1Criteria = document.getElementById('tier-1-criteria')
const tier2Criteria = document.getElementById('tier-2-criteria')
const tier3Criteria = document.getElementById('tier-3-criteria')

// Upload elements
const uploadArea = document.getElementById('upload-area')
const imageInput = document.getElementById('image-input')
const uploadPrompt = uploadArea?.querySelector('.upload-prompt')
const uploadPreview = document.getElementById('upload-preview')
const previewImages = document.getElementById('preview-images')
const generateBtn = document.getElementById('generate-btn')
const generatingStatus = document.getElementById('generating-status')
const generatingText = document.getElementById('generating-text')

// Email modal elements
const emailModal = document.getElementById('email-modal')
const emailInput = document.getElementById('email-input')
const emailCancelBtn = document.getElementById('email-cancel-btn')
const emailSubmitBtn = document.getElementById('email-submit-btn')
const rateLimitInfo = document.getElementById('rate-limit-info')

// Clinic type buttons
const clinicTypeBtns = document.querySelectorAll('.clinic-type-btn')

// ============================================
// SCENE SETUP
// ============================================
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x000000)

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  5000
)

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance'
})
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.VSMShadowMap
canvasContainer.appendChild(renderer.domElement)

// Spark renderer for splats
const spark = new SparkRenderer({ renderer })
spark.focalDistance = 1
scene.add(spark)

// ============================================
// POST-PROCESSING
// ============================================
const postProcessingParams = {
  enabled: true,
  vignetteIntensity: 0.4,
  vignetteSmoothness: 0.65,
  saturation: 1.00,
  contrast: 1.00,
  brightness: 1.30,
  chromaticAberration: 0.3,
  filmGrain: 0.05,
  exposure: 1.2,
  toneMapping: false,
  sharpStrength: 0.25,
  bloomEnabled: true,
  bloomStrength: 0.6,
  bloomRadius: 0.4,
  bloomThreshold: 0.8
}

const PostProcessShader = {
  uniforms: {
    tDiffuse: { value: null },
    resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    vignetteIntensity: { value: 0.21 },
    vignetteSmoothness: { value: 0.65 },
    saturation: { value: 1.00 },
    contrast: { value: 1.00 },
    brightness: { value: 1.00 },
    chromaticAberration: { value: 0.20 },
    filmGrain: { value: 0.05 },
    time: { value: 0 },
    exposure: { value: 1.0 },
    toneMapping: { value: 1.0 },
    sharpStrength: { value: 0.25 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float vignetteIntensity;
    uniform float vignetteSmoothness;
    uniform float saturation;
    uniform float contrast;
    uniform float brightness;
    uniform float chromaticAberration;
    uniform float filmGrain;
    uniform float time;
    uniform float exposure;
    uniform float toneMapping;
    uniform float sharpStrength;
    varying vec2 vUv;

    float random(vec2 st) {
      return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
    }

    void main() {
      vec2 uv = vUv;
      vec2 dir = uv - 0.5;
      float dist = length(dir);
      vec2 dirNorm = (dist > 0.001) ? dir / dist : vec2(0.0);

      float caOffset = chromaticAberration * 0.035 * dist;
      float r = texture2D(tDiffuse, uv + dirNorm * caOffset).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv - dirNorm * caOffset).b;
      vec3 color = vec3(r, g, b);

      color *= brightness;
      color = (color - 0.5) * contrast + 0.5;

      float lum = dot(color, vec3(0.299, 0.587, 0.114));
      color = mix(vec3(lum), color, saturation);

      vec2 pixelSize = 1.0 / resolution;
      vec3 c1 = texture2D(tDiffuse, uv + vec2(pixelSize.x, 0.0)).rgb;
      vec3 c2 = texture2D(tDiffuse, uv - vec2(pixelSize.x, 0.0)).rgb;
      vec3 c3 = texture2D(tDiffuse, uv + vec2(0.0, pixelSize.y)).rgb;
      vec3 c4 = texture2D(tDiffuse, uv - vec2(0.0, pixelSize.y)).rgb;
      c1 = (c1 * brightness - 0.5) * contrast + 0.5;
      c2 = (c2 * brightness - 0.5) * contrast + 0.5;
      c3 = (c3 * brightness - 0.5) * contrast + 0.5;
      c4 = (c4 * brightness - 0.5) * contrast + 0.5;
      float lum1 = dot(c1, vec3(0.299, 0.587, 0.114));
      float lum2 = dot(c2, vec3(0.299, 0.587, 0.114));
      float lum3 = dot(c3, vec3(0.299, 0.587, 0.114));
      float lum4 = dot(c4, vec3(0.299, 0.587, 0.114));
      c1 = mix(vec3(lum1), c1, saturation);
      c2 = mix(vec3(lum2), c2, saturation);
      c3 = mix(vec3(lum3), c3, saturation);
      c4 = mix(vec3(lum4), c4, saturation);
      vec3 blur = (color + c1 + c2 + c3 + c4) * 0.2;
      color = color + (color - blur) * sharpStrength;

      float vignette = 1.0 - vignetteIntensity * smoothstep(1.0 - vignetteSmoothness, 1.0, dist * 2.0);
      color *= vignette;

      float grain = (random(uv + time) - 0.5) * filmGrain;
      color += grain;

      color *= exposure;

      if (toneMapping > 0.5) {
        color = color / (color + 1.0);
      }

      gl_FragColor = vec4(color, 1.0);
    }
  `
}

const composer = new EffectComposer(renderer)
composer.addPass(new RenderPass(scene, camera))
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  postProcessingParams.bloomStrength,
  postProcessingParams.bloomRadius,
  postProcessingParams.bloomThreshold
)
bloomPass.enabled = postProcessingParams.bloomEnabled
composer.addPass(bloomPass)
const postProcessPass = new ShaderPass(PostProcessShader)
composer.addPass(postProcessPass)

// Sync initial uniforms
postProcessPass.uniforms.resolution.value.set(window.innerWidth, window.innerHeight)
postProcessPass.uniforms.vignetteIntensity.value = postProcessingParams.vignetteIntensity
postProcessPass.uniforms.vignetteSmoothness.value = postProcessingParams.vignetteSmoothness
postProcessPass.uniforms.saturation.value = postProcessingParams.saturation
postProcessPass.uniforms.contrast.value = postProcessingParams.contrast
postProcessPass.uniforms.brightness.value = postProcessingParams.brightness
postProcessPass.uniforms.chromaticAberration.value = postProcessingParams.chromaticAberration
postProcessPass.uniforms.filmGrain.value = postProcessingParams.filmGrain
postProcessPass.uniforms.exposure.value = postProcessingParams.exposure
postProcessPass.uniforms.toneMapping.value = postProcessingParams.toneMapping ? 1 : 0
postProcessPass.uniforms.sharpStrength.value = postProcessingParams.sharpStrength

// Set initial camera position
camera.position.set(0, 2, 0)

// ============================================
// LIGHTING
// ============================================
const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
scene.add(ambientLight)

const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
directionalLight.position.set(10, 15, 10)
directionalLight.target.position.set(0, 0, 0)
scene.add(directionalLight.target)
scene.add(directionalLight)
directionalLight.castShadow = true
directionalLight.shadow.mapSize.set(2048, 2048)
directionalLight.shadow.camera.near = 0.5
directionalLight.shadow.camera.far = 80
directionalLight.shadow.camera.left = -35
directionalLight.shadow.camera.right = 35
directionalLight.shadow.camera.top = 35
directionalLight.shadow.camera.bottom = -35
directionalLight.shadow.bias = -0.0001

// Ground shadow catcher
const groundGeometry = new THREE.PlaneGeometry(80, 80)
const groundMaterial = new THREE.ShadowMaterial({ opacity: 0 })
groundMaterial.side = THREE.DoubleSide
groundMaterial.depthWrite = false
const ground = new THREE.Mesh(groundGeometry, groundMaterial)
ground.rotation.x = -Math.PI / 2
ground.position.y = -3
ground.receiveShadow = true
ground.renderOrder = -1
scene.add(ground)

// ============================================
// CHARACTER CONTROLLER
// ============================================
const normalFov = 90
const sprintFov = 100
const timeToJumpApex = 0.9
const maxJumpHeight = 0.5
const minJumpHeight = 0.18
const jumpGravity = -(2 * maxJumpHeight) / Math.pow(timeToJumpApex, 2)
const maxJumpVelocity = Math.abs(jumpGravity) * timeToJumpApex
const minJumpVelocity = Math.sqrt(2 * Math.abs(jumpGravity) * minJumpHeight)

let characterParams = {
  walkSpeed: 0.1,
  runSpeed: 0.2,
  jumpForce: 0.2,
  autostepMaxHeight: 2,
  autostepMinWidth: 0.05,
  maxSlopeClimbAngle: 75,
  minSlopeSlideAngle: 30,
  snapToGroundDistance: 0.15,
  characterOffset: 0.1,
  accelerationTimeAirborne: 0.18,
  accelerationTimeGrounded: 0.025,
  velocityXZSmoothing: 0.1,
  velocityXZMin: 0.0001,
  cameraSensitivityX: 0.04,
  cameraSensitivityY: 0.03,
  horizontalVelocity: { x: 0, z: 0 },
  jumpVelocity: 0,
  holdingJump: false,
  jumping: false
}

function createCharacterController() {
  if (!world || !RAPIER) return

  characterController = world.createCharacterController(characterParams.characterOffset)
  characterController.enableAutostep(characterParams.autostepMaxHeight, characterParams.autostepMinWidth, true)
  characterController.setSlideEnabled(true)
  characterController.enableSnapToGround(characterParams.snapToGroundDistance)
  characterController.setApplyImpulsesToDynamicBodies(true)
  characterController.setMaxSlopeClimbAngle(characterParams.maxSlopeClimbAngle * Math.PI / 180)
  characterController.setMinSlopeSlideAngle(characterParams.minSlopeSlideAngle * Math.PI / 180)

  const characterBodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased()
    .setTranslation(0, 2, 0)

  characterRigidBody = world.createRigidBody(characterBodyDesc)

  const characterColliderDesc = RAPIER.ColliderDesc.capsule(1.125, 0.5)
  characterCollider = world.createCollider(characterColliderDesc, characterRigidBody)

  const capsuleGroup = new THREE.Group()
  const cylinderGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1.25, 16)
  const capsuleMaterial = new THREE.MeshStandardMaterial({
    color: 0x00ff00,
    metalness: 0.3,
    roughness: 0.7
  })
  const cylinder = new THREE.Mesh(cylinderGeometry, capsuleMaterial)
  cylinder.rotation.x = Math.PI / 2
  cylinder.position.y = 0.625
  capsuleGroup.add(cylinder)

  const topSphere = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), capsuleMaterial)
  topSphere.position.y = 1.25
  capsuleGroup.add(topSphere)

  const bottomSphere = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 16), capsuleMaterial)
  bottomSphere.position.y = 0
  capsuleGroup.add(bottomSphere)

  characterMesh = capsuleGroup
  characterMesh.position.set(0, 2, 0)
  characterMesh.visible = false
  scene.add(characterMesh)

  console.log('Character controller created')
}

// ============================================
// INPUT HANDLING
// ============================================
const keys = { w: false, a: false, s: false, d: false, space: false, shift: false }

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase()
  if (key === 'w') keys.w = true
  if (key === 'a') keys.a = true
  if (key === 's') keys.s = true
  if (key === 'd') keys.d = true
  if (key === ' ') keys.space = true
  if (key === 'shift') keys.shift = true
})

window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase()
  if (key === 'w') keys.w = false
  if (key === 'a') keys.a = false
  if (key === 's') keys.s = false
  if (key === 'd') keys.d = false
  if (key === ' ') keys.space = false
  if (key === 'shift') keys.shift = false
})

function effectiveInput() {
  return {
    w: keys.w,
    a: keys.a,
    s: keys.s,
    d: keys.d,
    space: keys.space,
    shift: keys.shift
  }
}

// ============================================
// PHYSICS
// ============================================
let world = null
let physicsObjects = []
let RAPIER = null
let characterController = null
let characterRigidBody = null
let characterCollider = null
let characterMesh = null
let colliderRigidBody = null
let colliderCollider = null

// Rapier Debug Renderer
class RapierDebugRenderer {
  mesh
  world
  enabled = false

  constructor(scene, world) {
    this.world = world
    this.mesh = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.8
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1000
    scene.add(this.mesh)
  }

  update() {
    if (!this.enabled || !this.world) {
      this.mesh.visible = false
      return
    }
    const { vertices, colors } = this.world.debugRender()
    const posAttr = this.mesh.geometry.attributes.position
    const colorAttr = this.mesh.geometry.attributes.color
    const vertexCount = vertices.length / 3
    if (posAttr && posAttr.array.length === vertices.length) {
      posAttr.array.set(vertices)
      colorAttr.array.set(colors)
    } else {
      this.mesh.geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
      this.mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4))
    }
    this.mesh.geometry.setDrawRange(0, vertexCount)
    this.mesh.geometry.attributes.position.needsUpdate = true
    this.mesh.geometry.attributes.color.needsUpdate = true
    this.mesh.visible = true
  }
}

let rapierDebugRenderer = null

// Initialize Rapier
import('@dimforge/rapier3d-compat').then(async (RAPIERModule) => {
  RAPIER = RAPIERModule
  await RAPIER.init()
  console.log('Rapier initialized')

  const gravity = new RAPIER.Vector3(0.0, -0.5, 0.0)
  world = new RAPIER.World(gravity)

  console.log('Rapier physics world created')

  rapierDebugRenderer = new RapierDebugRenderer(scene, world)
  createCharacterController()
}).catch(error => {
  console.error('Failed to initialize Rapier:', error)
})

// First-person camera controls
const pointerLockControls = new PointerLockControls(camera, renderer.domElement)

// Handle pointer lock changes
document.addEventListener('pointerlockchange', () => {
  const isLocked = document.pointerLockElement === renderer.domElement
  if (isLocked) {
    // Hide overlays when locked
    clickToStart.classList.add('hidden')
    pausedMenu.classList.add('hidden')
    console.log('Pointer locked - First person mode enabled')
  } else {
    // Show paused menu when unlocked (ESC pressed) during walkthrough
    if (appState.currentScreen === 'walkthrough') {
      pausedMenu.classList.remove('hidden')
      clickToStart.classList.add('hidden')
    }
    console.log('Pointer unlocked')
  }
})

// GLTF Loader setup
const loader = new GLTFLoader()
const dracoLoader = new DRACOLoader()
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/')
loader.setDRACOLoader(dracoLoader)

// ============================================
// WORLD LOADING
// ============================================

async function loadWorldsData() {
  try {
    const response = await fetch('/worlds.json')
    appState.worldsData = await response.json()
    console.log('Worlds data loaded:', appState.worldsData)
  } catch (error) {
    console.error('Failed to load worlds.json:', error)
  }
}

function clearCurrentWorld() {
  // Remove existing splat
  if (appState.splatMesh) {
    scene.remove(appState.splatMesh)
    appState.splatMesh = null
  }

  // Remove existing collider
  if (appState.colliderModel) {
    scene.remove(appState.colliderModel)
    appState.colliderModel = null
  }

  // Remove collider from physics
  if (colliderCollider && colliderRigidBody && world) {
    world.removeCollider(colliderCollider, true)
    world.removeRigidBody(colliderRigidBody, true)
    colliderCollider = null
    colliderRigidBody = null
  }
}

async function loadSite(siteId) {
  if (!appState.worldsData) {
    await loadWorldsData()
  }

  const site = appState.worldsData.sites.find(s => s.id === siteId)
  if (!site) {
    console.error('Site not found:', siteId)
    return
  }

  appState.currentSite = site
  // Reset assessment state for new site
  appState.assessmentData = null
  appState.userOverrides = {}

  // Show loading screen
  showScreen('loading')
  loadingText.textContent = `Loading ${site.name}...`

  // Clear previous world
  clearCurrentWorld()

  // Load new splat
  const splat = new SplatMesh({ url: site.splat.url })
  splat.scale.set(site.splat.scale, site.splat.scale, site.splat.scale)
  splat.rotation.x = site.splat.rotationX || 0
  splat.rotation.y = site.splat.rotation || 0
  splat.position.set(...site.splat.position)
  scene.add(splat)
  appState.splatMesh = splat

  // Wait for splat to initialize
  await splat.initialized
  console.log(`Splat loaded: ${splat.numSplats} splats`)

  // Wait for physics to be ready
  while (!world || !RAPIER || !characterRigidBody) {
    await new Promise(r => setTimeout(r, 100))
  }

  // Load collider (if available)
  if (site.collider && site.collider.url) {
    await loadCollider(site)
  } else {
    // Create a simple ground plane collider - retry if it fails
    let groundCreated = false
    for (let attempt = 0; attempt < 3 && !groundCreated; attempt++) {
      groundCreated = createGroundPlane()
      if (!groundCreated) {
        console.warn(`Ground plane creation attempt ${attempt + 1} failed, retrying...`)
        await new Promise(r => setTimeout(r, 100))
      }
    }
    if (!groundCreated) {
      console.error('Failed to create ground plane after 3 attempts')
    }
    console.log('Created ground plane collider at y=' + (site.spawn.position[1] - 1))
  }

  // Step physics multiple times to ensure collider is fully active
  for (let i = 0; i < 5; i++) {
    world.step()
  }

  // Reset character position - place slightly above ground to let physics settle
  if (characterRigidBody && RAPIER) {
    const spawnPos = site.spawn.position
    // Start slightly higher to avoid initial collision issues
    const safeSpawnY = spawnPos[1] + 0.5
    characterRigidBody.setTranslation(new RAPIER.Vector3(spawnPos[0], safeSpawnY, spawnPos[2]), true)
    camera.position.set(spawnPos[0], safeSpawnY + 1.125, spawnPos[2])

    // Reset all velocity and jumping state
    characterParams.horizontalVelocity = { x: 0, z: 0 }
    characterParams.jumpVelocity = 0
    characterParams.jumping = false
    characterParams.holdingJump = false

    // Step physics a few more times to settle character on ground
    for (let i = 0; i < 3; i++) {
      world.step()
    }
  }

  // Update site name in HUD
  currentSiteName.textContent = site.name

  // Show walkthrough (checklist will be shown in assessment screen)
  showScreen('walkthrough')
}

async function loadCollider(site) {
  return new Promise((resolve, reject) => {
    loader.load(
      site.collider.url,
      async (gltf) => {
        const model = gltf.scene
        model.scale.set(site.collider.scale, site.collider.scale, site.collider.scale)
        model.rotation.y = site.collider.rotation
        model.position.set(...site.collider.position)
        model.visible = false
        scene.add(model)
        appState.colliderModel = model

        // Wait for physics
        while (!world || !RAPIER) {
          await new Promise(r => setTimeout(r, 100))
        }

        // Create collider from model
        createColliderFromModel(model)
        console.log('Collider loaded')
        resolve()
      },
      (progress) => {
        const percent = Math.round(progress.loaded / progress.total * 100)
        loadingText.textContent = `Loading collider... ${percent}%`
      },
      (error) => {
        console.error('Error loading collider:', error)
        reject(error)
      }
    )
  })
}

function spawnCharacter(spawnPos) {
  if (!characterRigidBody || !RAPIER) return
  const safeSpawnY = spawnPos[1] + 0.5
  characterRigidBody.setTranslation(new RAPIER.Vector3(spawnPos[0], safeSpawnY, spawnPos[2]), true)
  camera.position.set(spawnPos[0], safeSpawnY + 1.125, spawnPos[2])
  characterParams.horizontalVelocity = { x: 0, z: 0 }
  characterParams.jumpVelocity = 0
  characterParams.jumping = false
  characterParams.holdingJump = false
  if (currentSiteName) currentSiteName.textContent = appState.currentSite?.name || ''
  for (let i = 0; i < 3; i++) {
    world.step()
  }
}

function createGroundPlane() {
  if (!world || !RAPIER) {
    console.error('Cannot create ground plane: physics not ready')
    return false
  }

  // Always remove existing collider first
  if (colliderCollider) {
    try {
      world.removeCollider(colliderCollider, true)
    } catch (e) { /* ignore */ }
    colliderCollider = null
  }
  if (colliderRigidBody) {
    try {
      world.removeRigidBody(colliderRigidBody, true)
    } catch (e) { /* ignore */ }
    colliderRigidBody = null
  }

  // Create a large flat ground plane below spawn
  const spawnY = appState.currentSite?.spawn?.position?.[1] || -3
  const groundY = spawnY - 1  // Ground surface will be at spawnY - 0.5

  try {
    const groundBodyDesc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(0, groundY, 0)

    colliderRigidBody = world.createRigidBody(groundBodyDesc)

    // Create a very large cuboid as ground (200x1x200)
    const groundColliderDesc = RAPIER.ColliderDesc.cuboid(200, 0.5, 200)
    colliderCollider = world.createCollider(groundColliderDesc, colliderRigidBody)

    console.log(`Ground plane created: y=${groundY}, surface=${groundY + 0.5}, spawn=${spawnY}`)
    return true
  } catch (e) {
    console.error('Failed to create ground plane:', e)
    return false
  }
}

function createColliderFromModel(model) {
  if (!model || !world || !RAPIER) return

  model.updateMatrixWorld(true)

  model.traverse((child) => {
    if (child.isMesh) {
      const geometry = child.geometry
      const vertices = geometry.attributes.position.array
      const indices = geometry.index ? geometry.index.array : null

      const verticesArray = new Float32Array(vertices.length)
      for (let i = 0; i < vertices.length; i += 3) {
        verticesArray[i] = vertices[i] * model.scale.x
        verticesArray[i + 1] = vertices[i + 1] * model.scale.y
        verticesArray[i + 2] = vertices[i + 2] * model.scale.z
      }

      const indicesArray = indices ? new Uint32Array(indices) : null

      if (indicesArray && indicesArray.length > 0) {
        const modelQuat = model.quaternion.clone()
        const flipRotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)
        modelQuat.premultiply(flipRotation)

        const rigidBodyDesc = RAPIER.RigidBodyDesc.fixed()
          .setTranslation(model.position.x, model.position.y, model.position.z)
          .setRotation({ w: modelQuat.w, x: modelQuat.x, y: modelQuat.y, z: modelQuat.z })

        colliderRigidBody = world.createRigidBody(rigidBodyDesc)

        const colliderDesc = RAPIER.ColliderDesc.trimesh(verticesArray, indicesArray)
        colliderCollider = world.createCollider(colliderDesc, colliderRigidBody)

        console.log('Static mesh collider created')
      }
    }
  })
}

// ============================================
// UI FUNCTIONS
// ============================================

function showScreen(screen) {
  appState.currentScreen = screen

  // Hide all screens
  landingScreen.classList.add('hidden')
  loadingScreen.classList.add('hidden')
  walkthroughScreen.classList.add('hidden')
  clickToStart.classList.add('hidden')
  assessmentScreen.classList.add('hidden')
  verdictPanel.classList.add('hidden')

  switch (screen) {
    case 'landing':
      landingScreen.classList.remove('hidden')
      // Exit pointer lock when going to landing
      if (document.pointerLockElement) {
        document.exitPointerLock()
      }
      break
    case 'loading':
      loadingScreen.classList.remove('hidden')
      break
    case 'walkthrough':
      walkthroughScreen.classList.remove('hidden')
      clickToStart.classList.remove('hidden')
      pausedMenu.classList.add('hidden')
      // Resize renderer for container
      setTimeout(handleResize, 50)
      break
    case 'assessment':
      assessmentScreen.classList.remove('hidden')
      // Exit pointer lock for assessment
      if (document.pointerLockElement) {
        document.exitPointerLock()
      }
      // Update assessment screen
      if (appState.currentSite) {
        assessmentSiteName.textContent = appState.currentSite.name
        if (assessmentClinicType) {
          assessmentClinicType.textContent = appState.selectedClinicType.charAt(0).toUpperCase() + appState.selectedClinicType.slice(1)
        }
        // If it's a generated world and we don't have assessment data yet, run AI assessment
        if (appState.isGeneratedWorld && !appState.assessmentData) {
          runAIAssessment()
        } else if (!appState.isGeneratedWorld) {
          // Demo mode - show simplified assessment
          showDemoAssessment()
        } else {
          // Already have assessment data, just render
          renderAssessmentResults(appState.assessmentData)
        }
      }
      break
    case 'verdict':
      verdictPanel.classList.remove('hidden')
      break
  }
}

// ============================================
// CLINIC TYPE SELECTOR
// ============================================
clinicTypeBtns.forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation()
    clinicTypeBtns.forEach(b => b.classList.remove('active'))
    btn.classList.add('active')
    appState.selectedClinicType = btn.dataset.type
  })
})

// ============================================
// EMAIL GATE
// ============================================
function showEmailModal() {
  // Pre-fill from localStorage
  const savedEmail = localStorage.getItem('clinic_planner_email')
  if (savedEmail && emailInput) {
    emailInput.value = savedEmail
  }
  emailModal.classList.remove('hidden')
  rateLimitInfo.textContent = ''
}

function hideEmailModal() {
  emailModal.classList.add('hidden')
}

if (emailCancelBtn) {
  emailCancelBtn.addEventListener('click', () => {
    hideEmailModal()
  })
}

// Close modal on backdrop click
if (emailModal) {
  const backdrop = emailModal.querySelector('.modal-backdrop')
  if (backdrop) {
    backdrop.addEventListener('click', () => {
      hideEmailModal()
    })
  }
}

if (emailSubmitBtn) {
  emailSubmitBtn.addEventListener('click', async () => {
    const email = emailInput.value.trim()
    if (!email || !email.includes('@')) {
      rateLimitInfo.textContent = 'Please enter a valid email address.'
      rateLimitInfo.style.color = '#f44336'
      return
    }

    emailSubmitBtn.disabled = true
    emailSubmitBtn.textContent = 'Checking...'

    try {
      const response = await fetch('/api/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      })

      if (response.ok) {
        const data = await response.json()
        if (data.allowed) {
          appState.userEmail = email
          localStorage.setItem('clinic_planner_email', email)
          rateLimitInfo.textContent = `${data.remaining || '?'} of 5 generations remaining today`
          rateLimitInfo.style.color = '#6b7280'
          hideEmailModal()
          // Proceed with generation
          await startGeneration()
        } else {
          rateLimitInfo.textContent = 'Rate limit reached. Try again tomorrow.'
          rateLimitInfo.style.color = '#f44336'
        }
      } else {
        throw new Error('Gate API error')
      }
    } catch (error) {
      console.warn('Email gate API not available:', error)
      // In dev mode, allow proceeding without gate
      appState.userEmail = email
      localStorage.setItem('clinic_planner_email', email)
      rateLimitInfo.textContent = 'API not available in dev mode - proceeding...'
      rateLimitInfo.style.color = '#ffc107'
      setTimeout(async () => {
        hideEmailModal()
        await startGeneration()
      }, 1000)
    } finally {
      emailSubmitBtn.disabled = false
      emailSubmitBtn.textContent = 'Generate'
    }
  })
}

// ============================================
// AI ASSESSMENT
// ============================================

async function runAIAssessment() {
  // Show loading
  assessmentLoading.classList.remove('hidden')
  assessmentResults.classList.add('hidden')
  qualityWarning.classList.add('hidden')

  try {
    const sourceImages = appState.uploadedImages.map(img => img.base64)
    const thumbnailBase64 = appState.currentSite.thumbnail || ''

    const response = await fetch('/api/assess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source_images: sourceImages,
        thumbnail_base64: thumbnailBase64,
        clinic_type: appState.selectedClinicType
      })
    })

    if (response.ok) {
      const data = await response.json()
      appState.assessmentData = data
      appState.userOverrides = {}
      assessmentLoading.classList.add('hidden')
      renderAssessmentResults(data)
    } else {
      throw new Error('Assessment API error')
    }
  } catch (error) {
    console.warn('Assessment API not available:', error)
    assessmentLoading.classList.add('hidden')
    // Fall back to mock assessment in dev mode
    const mockData = generateMockAssessment()
    appState.assessmentData = mockData
    appState.userOverrides = {}
    renderAssessmentResults(mockData)
  }
}

function generateMockAssessment() {
  // Generate a mock 10-criterion assessment for dev/demo
  const clinicType = appState.selectedClinicType
  return {
    clinic_type: clinicType,
    criteria: [
      // Tier 1: Spatial (4 criteria)
      {
        id: 'S1',
        tier: 'spatial',
        name: 'Floor Space per Patient',
        standard: 'WHO EMT Type 1: min 7.5 m\u00b2/bed',
        passed: true,
        confidence: 0.85,
        reasoning: 'Estimated floor area appears adequate for the planned patient capacity based on visible room dimensions.',
        recommendation: null,
        source: '3D walkthrough + source images',
        requires_onsite: false
      },
      {
        id: 'S2',
        tier: 'spatial',
        name: 'Corridor & Aisle Width',
        standard: 'MSF: min 1.2m for stretcher access',
        passed: true,
        confidence: 0.78,
        reasoning: 'Main corridors appear wide enough for stretcher passage based on proportional analysis.',
        recommendation: 'Verify with tape measure on-site.',
        source: '3D walkthrough',
        requires_onsite: false
      },
      {
        id: 'S3',
        tier: 'spatial',
        name: 'Patient Flow Separation',
        standard: 'Sphere: separate triage, treatment, observation zones',
        passed: false,
        confidence: 0.72,
        reasoning: 'No clear physical separation between intake and treatment areas visible in the space.',
        recommendation: 'Use partitions or furniture to create distinct zones.',
        source: '3D walkthrough + source images',
        requires_onsite: false
      },
      {
        id: 'S4',
        tier: 'spatial',
        name: 'Emergency Exit Access',
        standard: 'iHFG: unobstructed paths to exits, max 30m travel distance',
        passed: true,
        confidence: 0.82,
        reasoning: 'At least one clear exit path visible with no major obstructions.',
        recommendation: null,
        source: '3D walkthrough',
        requires_onsite: false
      },
      // Tier 2: Environmental (3 criteria)
      {
        id: 'E1',
        tier: 'environmental',
        name: 'Natural Lighting',
        standard: 'WHO: adequate natural light for clinical procedures',
        passed: true,
        confidence: 0.70,
        reasoning: 'Windows visible in source images suggest reasonable natural light availability.',
        recommendation: 'Supplement with portable LED panels for clinical areas.',
        source: 'Source images',
        requires_onsite: true
      },
      {
        id: 'E2',
        tier: 'environmental',
        name: 'Ventilation',
        standard: 'Sphere: min 60 L/s/person or adequate cross-ventilation',
        passed: false,
        confidence: 0.45,
        reasoning: 'Difficult to fully assess airflow from images. Window placement suggests limited cross-ventilation.',
        recommendation: 'Install additional ventilation or fans. Verify airflow on-site.',
        source: 'Source images (partial)',
        requires_onsite: true
      },
      {
        id: 'E3',
        tier: 'environmental',
        name: 'Floor Surface',
        standard: 'MSF: cleanable, non-porous flooring',
        passed: true,
        confidence: 0.65,
        reasoning: 'Floor appears to be tile or concrete based on image analysis, which is cleanable.',
        recommendation: null,
        source: 'Source images',
        requires_onsite: true
      },
      // Tier 3: Operational (3 criteria)
      {
        id: 'O1',
        tier: 'operational',
        name: 'Water Supply Access',
        standard: 'Sphere: min 40-60 L/patient/day',
        passed: false,
        confidence: 0.30,
        reasoning: 'Cannot determine water supply availability from images alone.',
        recommendation: 'Verify water source, storage capacity, and plumbing on-site.',
        source: 'Requires on-site verification',
        requires_onsite: true
      },
      {
        id: 'O2',
        tier: 'operational',
        name: 'Power Supply',
        standard: 'WHO EMT: reliable power for medical equipment',
        passed: false,
        confidence: 0.25,
        reasoning: 'Electrical infrastructure cannot be verified from images.',
        recommendation: 'Check power outlets, generator availability, and load capacity.',
        source: 'Requires on-site verification',
        requires_onsite: true
      },
      {
        id: 'O3',
        tier: 'operational',
        name: 'Waste Management',
        standard: 'WHO: segregated medical waste disposal',
        passed: false,
        confidence: 0.20,
        reasoning: 'No waste management infrastructure visible in images.',
        recommendation: 'Set up color-coded waste bins and sharps containers before operations begin.',
        source: 'Requires on-site verification',
        requires_onsite: true
      }
    ],
    verdict_reasoning: 'This is a simulated assessment. In production, Claude AI analyzes your source photos and 3D walkthrough to evaluate each criterion against WHO EMT, MSF, Sphere, and iHFG standards.'
  }
}

function showDemoAssessment() {
  // For pre-generated demo sites, show simplified assessment from worlds.json
  const site = appState.currentSite
  if (!site || !site.whoCompliance) return

  const specs = appState.worldsData?.whoSpecifications || {}
  const compliance = site.whoCompliance

  // Convert worlds.json format to assessment data format
  const criteria = []
  let tierIdx = 1
  for (const [key, spec] of Object.entries(specs)) {
    const comp = compliance[key] || { passed: false, note: 'Not evaluated' }
    criteria.push({
      id: `D${tierIdx}`,
      tier: tierIdx <= 2 ? 1 : (tierIdx <= 4 ? 2 : 3),
      name: spec.label,
      standard: spec.requirement,
      passed: comp.passed,
      confidence: comp.passed ? 0.80 : 0.75,
      reasoning: comp.note,
      recommendation: comp.passed ? null : 'Verify and address on-site.',
      source: 'Pre-generated demo data',
      requires_onsite: tierIdx > 3
    })
    tierIdx++
  }

  const demoData = {
    clinic_type: appState.selectedClinicType,
    criteria,
    verdict_reasoning: site.verdictMessage || 'Pre-generated demo assessment based on predefined WHO compliance data.'
  }

  appState.assessmentData = demoData
  appState.userOverrides = {}

  // Hide loading, show results with demo note
  assessmentLoading.classList.add('hidden')
  renderAssessmentResults(demoData, true)
}

function renderAssessmentResults(data, isDemoMode = false) {
  assessmentResults.classList.remove('hidden')

  // Show source images if available
  const site = appState.currentSite
  if (site && site.sourceImages && site.sourceImages.length > 0) {
    sourceImagesContainer.innerHTML = ''
    site.sourceImages.forEach(src => {
      const img = document.createElement('img')
      img.src = src
      img.alt = 'Source photo'
      sourceImagesContainer.appendChild(img)
    })
    sourceImagesSection.classList.remove('hidden')
  } else if (appState.uploadedImages.length > 0) {
    sourceImagesContainer.innerHTML = ''
    appState.uploadedImages.forEach(imgData => {
      const img = document.createElement('img')
      img.src = imgData.dataUrl
      img.alt = 'Uploaded photo'
      sourceImagesContainer.appendChild(img)
    })
    sourceImagesSection.classList.remove('hidden')
  } else {
    sourceImagesSection.classList.add('hidden')
  }

  // Clear tier containers
  tier1Criteria.innerHTML = ''
  tier2Criteria.innerHTML = ''
  tier3Criteria.innerHTML = ''

  // Add accuracy disclaimer (always shown)
  document.querySelector('.accuracy-disclaimer')?.remove()
  const disclaimer = document.createElement('div')
  disclaimer.className = 'accuracy-disclaimer'
  disclaimer.textContent = 'Estimates based on AI analysis of images. Spatial measurements are approximate. On-site verification required.'
  disclaimer.style.cssText = 'padding: 8px 12px; margin-bottom: 12px; font-size: 0.8em; color: #aaa; background: rgba(255,255,255,0.05); border-radius: 6px; border-left: 3px solid #f59e0b; text-align: center;'
  tier1Criteria.parentElement.insertBefore(disclaimer, tier1Criteria.parentElement.firstChild)

  // Add demo note if applicable
  if (isDemoMode) {
    // Remove any existing demo note before inserting to avoid accumulation on re-renders
    document.querySelector('.demo-note')?.remove()
    const demoNote = document.createElement('div')
    demoNote.className = 'demo-note'
    demoNote.textContent = 'Pre-generated demo -- limited assessment. Upload your own photos for full 10-criterion AI assessment.'
    disclaimer.insertAdjacentElement('afterend', demoNote)
  }

  // Render criteria into tiers
  data.criteria.forEach(c => {
    const override = appState.userOverrides[c.id]
    const currentPassed = override ? override.passed : c.passed
    const hasOverride = !!override
    const originalLabel = c.passed ? 'PASS' : 'FAIL'
    const currentLabel = currentPassed ? 'PASS' : 'FAIL'

    const card = document.createElement('div')
    card.className = 'criterion-card'
    card.dataset.id = c.id

    card.innerHTML = `
      <div class="criterion-header">
        <div class="criterion-toggle ${currentPassed ? 'pass' : 'fail'}" data-id="${c.id}">
          ${currentLabel}
        </div>
        <div class="criterion-info">
          <h4>${escHtml(c.name)}</h4>
          <span class="criterion-standard">${escHtml(c.standard)}</span>
        </div>
        <div class="confidence-bar">
          <div class="confidence-fill" style="width: ${c.confidence * 100}%"></div>
          <span class="confidence-label">${Math.round(c.confidence * 100)}%</span>
        </div>
      </div>
      <div class="criterion-body">
        <p class="criterion-reasoning">${escHtml(c.reasoning)}</p>
        ${c.recommendation ? `<p class="criterion-recommendation">Recommendation: ${escHtml(c.recommendation)}</p>` : ''}
        <span class="criterion-source">Source: ${escHtml(c.source)}</span>
        ${c.requires_onsite ? '<span class="onsite-badge">Requires on-site verification</span>' : ''}
      </div>
      ${hasOverride ? `<div class="override-indicator">AI: ${originalLabel} &rarr; Assessor: ${currentLabel} (overridden)</div>` : ''}
    `

    // Add click handler for toggle
    const toggle = card.querySelector('.criterion-toggle')
    toggle.addEventListener('click', () => {
      toggleCriterion(c.id, c.passed)
    })

    // Place in correct tier
    const tierNum = normalizeTier(c.tier)
    if (tierNum === 1) {
      tier1Criteria.appendChild(card)
    } else if (tierNum === 2) {
      tier2Criteria.appendChild(card)
    } else {
      tier3Criteria.appendChild(card)
    }
  })
}

function toggleCriterion(criterionId, originalPassed) {
  const override = appState.userOverrides[criterionId]
  let newPassed

  if (override) {
    // Toggle: if override matches original, remove override
    newPassed = !override.passed
    if (newPassed === originalPassed) {
      delete appState.userOverrides[criterionId]
    } else {
      appState.userOverrides[criterionId] = { passed: newPassed, note: 'Assessor override' }
    }
  } else {
    // First override: flip from original
    newPassed = !originalPassed
    appState.userOverrides[criterionId] = { passed: newPassed, note: 'Assessor override' }
  }

  // Re-render
  if (appState.assessmentData) {
    renderAssessmentResults(appState.assessmentData, !appState.isGeneratedWorld)
  }
}

// ============================================
// VERDICT CALCULATION
// ============================================

function getVerdict() {
  if (!appState.assessmentData) return 'PENDING'
  const count = getPassCount(appState.assessmentData.criteria, appState.userOverrides)
  return calcVerdict(count)
}

function getVerdictMessage() {
  if (!appState.assessmentData) return ''
  const total = appState.assessmentData.criteria.length
  const count = getPassCount(appState.assessmentData.criteria, appState.userOverrides)
  const verdict = calcVerdict(count)
  return buildVerdictMessage(verdict, count, total)
}

function showVerdict() {
  const verdict = getVerdict()
  const message = getVerdictMessage()

  if (verdict === 'APPROVED') {
    verdictIcon.className = 'approved'
    verdictIcon.innerHTML = '&#10003;'
    verdictTitle.className = 'approved'
  } else if (verdict === 'CONDITIONAL') {
    verdictIcon.className = 'conditional'
    verdictIcon.innerHTML = '!'
    verdictTitle.className = 'conditional'
  } else {
    verdictIcon.className = 'rejected'
    verdictIcon.innerHTML = '&#10007;'
    verdictTitle.className = 'rejected'
  }

  verdictTitle.textContent = verdict
  verdictMessage.textContent = message

  // Exit pointer lock
  if (document.pointerLockElement) {
    document.exitPointerLock()
  }

  showScreen('verdict')
}

function getOtherSiteId() {
  if (!appState.currentSite) return null
  return appState.currentSite.id === 'wide' ? 'narrow' : 'wide'
}

// ============================================
// PDF REPORT
// ============================================

function generatePDFReport() {
  if (!window.jspdf) {
    console.error('jsPDF not loaded')
    alert('PDF library not loaded. Please try again.')
    return
  }

  const { jsPDF } = window.jspdf
  const doc = new jsPDF()

  // Title
  doc.setFontSize(20)
  doc.text('Mobile Clinic Site Assessment Report', 20, 20)

  // Site info
  doc.setFontSize(12)
  doc.text(`Site: ${appState.currentSite?.name || 'Unknown'}`, 20, 35)
  doc.text(`Clinic Type: ${appState.selectedClinicType}`, 20, 42)
  doc.text(`Date: ${new Date().toLocaleDateString()}`, 20, 49)
  if (appState.userEmail) {
    doc.text(`Assessor: ${appState.userEmail}`, 20, 56)
  }

  // Assessment table
  let y = appState.userEmail ? 72 : 65
  doc.setFontSize(14)
  doc.text('Assessment Results', 20, y)
  y += 10

  doc.setFontSize(9)
  const data = appState.assessmentData

  if (!data) {
    doc.text('No assessment data available.', 20, y)
    doc.save(`clinic-assessment-${appState.currentSite?.id || 'site'}-${new Date().toISOString().split('T')[0]}.pdf`)
    return
  }

  // Table header
  doc.setFont(undefined, 'bold')
  doc.text('#', 20, y)
  doc.text('Criterion', 30, y)
  doc.text('Result', 90, y)
  doc.text('Confidence', 110, y)
  doc.text('Source', 140, y)
  y += 7
  doc.setFont(undefined, 'normal')

  data.criteria.forEach((c) => {
    if (y > 270) { doc.addPage(); y = 20 }
    const override = appState.userOverrides[c.id]
    const passed = override ? override.passed : c.passed

    doc.text(`${c.id}`, 20, y)
    doc.text(c.name, 30, y)
    doc.text(passed ? 'PASS' : 'FAIL', 90, y)
    doc.text(`${Math.round(c.confidence * 100)}%`, 110, y)
    doc.text(c.source, 140, y)
    y += 5

    // Reasoning (wrapped)
    const lines = doc.splitTextToSize(c.reasoning, 170)
    lines.forEach(line => {
      if (y > 270) { doc.addPage(); y = 20 }
      doc.text(line, 22, y)
      y += 4
    })

    if (override) {
      doc.setFont(undefined, 'italic')
      doc.text(`Assessor override: ${override.passed ? 'PASS' : 'FAIL'}`, 22, y)
      doc.setFont(undefined, 'normal')
      y += 4
    }

    if (c.requires_onsite) {
      doc.text('[Requires on-site verification]', 22, y)
      y += 4
    }

    y += 3
  })

  // Verdict
  if (y > 250) { doc.addPage(); y = 20 }
  y += 5
  doc.setFontSize(14)
  doc.text(`Overall Verdict: ${getVerdict()}`, 20, y)
  y += 8
  doc.setFontSize(10)
  if (data.verdict_reasoning) {
    const verdictLines = doc.splitTextToSize(data.verdict_reasoning, 170)
    verdictLines.forEach(line => {
      if (y > 270) { doc.addPage(); y = 20 }
      doc.text(line, 20, y)
      y += 5
    })
  }

  // Footer
  y += 10
  if (y > 280) { doc.addPage(); y = 20 }
  doc.setFontSize(8)
  doc.text('AI-generated estimates only. 3D worlds are approximations, not reconstructions. On-site verification required before clinical deployment.', 20, y)
  y += 4
  doc.text('Generated using WHO EMT / MSF / Sphere / iHFG standards.', 20, y)

  doc.save(`clinic-assessment-${appState.currentSite?.id || 'site'}-${new Date().toISOString().split('T')[0]}.pdf`)
}

// ============================================
// QUALITY VALIDATION
// ============================================

async function validateGeneratedWorld() {
  try {
    const response = await fetch('/api/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        thumbnail_base64: appState.currentSite?.thumbnail || ''
      })
    })

    if (response.ok) {
      const data = await response.json()
      if (!data.quality_ok) {
        // Show quality warning
        qualityWarningText.textContent = data.issues || 'The generated 3D world may not accurately represent the site.'
        qualityWarning.classList.remove('hidden')
        return false
      }
    }
    return true
  } catch (error) {
    console.warn('Validation API not available:', error)
    return true // Proceed in dev mode
  }
}

// ============================================
// EVENT LISTENERS
// ============================================

// Site card selection
document.querySelectorAll('.site-card').forEach(card => {
  card.addEventListener('click', () => {
    const siteId = card.dataset.site
    appState.isGeneratedWorld = false
    loadSite(siteId)
  })
})

// Click to start walkthrough
clickToStart.addEventListener('click', () => {
  if (characterRigidBody) {
    pointerLockControls.lock()
  }
})

// Resume walkthrough button (in paused menu)
resumeWalkthroughBtn.addEventListener('click', () => {
  pausedMenu.classList.add('hidden')
  pointerLockControls.lock()
})

// Ready to assess button (in paused menu)
readyToAssessBtn.addEventListener('click', () => {
  pausedMenu.classList.add('hidden')
  showScreen('assessment')
})

// Exit walkthrough button (in paused menu)
exitWalkthroughBtn.addEventListener('click', () => {
  pausedMenu.classList.add('hidden')
  showScreen('landing')
})

// Back to walkthrough button
backToWalkthroughBtn.addEventListener('click', () => {
  showScreen('walkthrough')
})

// Show verdict button
showVerdictBtn.addEventListener('click', showVerdict)

// Download report button
if (downloadReportBtn) {
  downloadReportBtn.addEventListener('click', generatePDFReport)
}

// Quality warning buttons
if (proceedAnywayBtn) {
  proceedAnywayBtn.addEventListener('click', () => {
    qualityWarning.classList.add('hidden')
  })
}

if (regenerateBtn) {
  regenerateBtn.addEventListener('click', () => {
    qualityWarning.classList.add('hidden')
    showScreen('landing')
  })
}

// Verdict panel buttons
tryOtherSiteBtn.addEventListener('click', () => {
  const otherId = getOtherSiteId()
  if (otherId) {
    appState.isGeneratedWorld = false
    loadSite(otherId)
  }
})

backToMenuBtn.addEventListener('click', () => {
  showScreen('landing')
})

// ============================================
// FPS COUNTER
// ============================================
let frameCount = 0
let lastTime = performance.now()
let fps = 0

const fpsElement = document.createElement('div')
fpsElement.id = 'fps-counter'
fpsElement.textContent = 'FPS: 0'
document.body.appendChild(fpsElement)

// ============================================
// FULLSCREEN BUTTON
// ============================================
const fullscreenBtn = document.createElement('button')
fullscreenBtn.id = 'fullscreen-btn'
fullscreenBtn.setAttribute('aria-label', 'Toggle fullscreen')
fullscreenBtn.textContent = '\u26f6'
fullscreenBtn.title = 'Fullscreen'

function updateFullscreenButton() {
  const isFullscreen = !!(document.fullscreenElement || document.webkitFullscreenElement)
  fullscreenBtn.textContent = isFullscreen ? '\u2922' : '\u26f6'
  fullscreenBtn.title = isFullscreen ? 'Exit fullscreen' : 'Fullscreen'
}

fullscreenBtn.addEventListener('click', () => {
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    (document.exitFullscreen || document.webkitExitFullscreen).call(document)
  } else {
    const el = document.documentElement
    ;(el.requestFullscreen || el.webkitRequestFullscreen).call(el)
  }
})

document.addEventListener('fullscreenchange', updateFullscreenButton)
document.addEventListener('webkitfullscreenchange', updateFullscreenButton)
document.body.appendChild(fullscreenBtn)

// ============================================
// ANIMATION LOOP
// ============================================
let currentVignetteIntensity = postProcessingParams.vignetteIntensity
let currentChromaticAberration = postProcessingParams.chromaticAberration
const VIGNETTE_FADE_SPEED = 4

const clock = new THREE.Clock()

function animate() {
  requestAnimationFrame(animate)
  const delta = clock.getDelta()

  // Only run physics/rendering during walkthrough
  if (appState.currentScreen !== 'walkthrough' && appState.currentScreen !== 'verdict') {
    return
  }

  const input = effectiveInput()
  const isLocked = document.pointerLockElement === renderer.domElement

  // Step physics simulation
  if (world) {
    world.timestep = Math.min(delta, 0.1)

    if (characterController && characterRigidBody && characterCollider && isLocked) {
      const grounded = characterController.computedGrounded()
      const isSprinting = input.shift
      const speed = characterParams.walkSpeed * (isSprinting ? characterParams.runSpeed / characterParams.walkSpeed : 1)

      const frontVector = new THREE.Vector3(0, 0, Number(input.s) - Number(input.w))
      const sideVector = new THREE.Vector3(Number(input.a) - Number(input.d), 0, 0)

      const cameraWorldDirection = new THREE.Vector3()
      camera.getWorldDirection(cameraWorldDirection)
      const cameraYaw = Math.atan2(cameraWorldDirection.x, cameraWorldDirection.z)
      const up = new THREE.Vector3(0, 1, 0)

      const direction = new THREE.Vector3()
      direction.subVectors(frontVector, sideVector).normalize().multiplyScalar(speed)
      direction.applyAxisAngle(up, cameraYaw).multiplyScalar(-1)

      const horizontalVelocitySmoothing = characterParams.velocityXZSmoothing *
        (grounded ? characterParams.accelerationTimeGrounded : characterParams.accelerationTimeAirborne)
      const horizontalVelocityLerpFactor = 1 - Math.pow(horizontalVelocitySmoothing, 0.116)

      characterParams.horizontalVelocity.x = THREE.MathUtils.lerp(
        characterParams.horizontalVelocity.x, direction.x, horizontalVelocityLerpFactor
      )
      characterParams.horizontalVelocity.z = THREE.MathUtils.lerp(
        characterParams.horizontalVelocity.z, direction.z, horizontalVelocityLerpFactor
      )

      if (Math.abs(characterParams.horizontalVelocity.x) < characterParams.velocityXZMin) {
        characterParams.horizontalVelocity.x = 0
      }
      if (Math.abs(characterParams.horizontalVelocity.z) < characterParams.velocityXZMin) {
        characterParams.horizontalVelocity.z = 0
      }

      // Jump physics
      if (input.space && grounded) {
        characterParams.jumping = true
        characterParams.holdingJump = true
        characterParams.jumpVelocity = maxJumpVelocity * (characterParams.jumpForce / 0.5)
      }

      if (!input.space && grounded) {
        characterParams.jumping = false
      }

      if (characterParams.jumping && characterParams.holdingJump && !input.space) {
        if (characterParams.jumpVelocity > minJumpVelocity) {
          characterParams.jumpVelocity = minJumpVelocity
        }
      }

      if (!input.space && grounded) {
        characterParams.jumpVelocity = 0
      } else {
        characterParams.jumpVelocity += jumpGravity * delta
      }

      characterParams.holdingJump = input.space

      const movementDirection = {
        x: characterParams.horizontalVelocity.x,
        y: characterParams.jumpVelocity,
        z: characterParams.horizontalVelocity.z
      }

      characterController.computeColliderMovement(characterCollider, movementDirection)

      const translation = characterRigidBody.translation()
      const newPosition = new THREE.Vector3(translation.x, translation.y, translation.z)
      const movement = characterController.computedMovement()
      newPosition.add(movement)

      characterRigidBody.setNextKinematicTranslation(newPosition)

      if (characterMesh) {
        characterMesh.position.set(newPosition.x, newPosition.y, newPosition.z)
      }
    }

    world.step()

    // Update camera to follow character
    if (characterRigidBody) {
      const translation = characterRigidBody.translation()

      // Safety: respawn if fallen too low
      const minY = (appState.currentSite?.spawn?.position?.[1] || -3) - 10
      if (translation.y < minY) {
        console.warn('Character fell below threshold, respawning...')
        const spawnPos = appState.currentSite?.spawn?.position || [0, -3, 0]
        characterRigidBody.setTranslation(new RAPIER.Vector3(spawnPos[0], spawnPos[1] + 0.5, spawnPos[2]), true)
        characterParams.jumpVelocity = 0
        characterParams.horizontalVelocity = { x: 0, z: 0 }
      }

      const cameraPosition = new THREE.Vector3(translation.x, translation.y + 1.125, translation.z)
      camera.position.lerp(cameraPosition, delta * 30)

      const isSprinting = input.shift
      const currentSpeed = characterParams.horizontalVelocity ?
        Math.sqrt(characterParams.horizontalVelocity.x ** 2 + characterParams.horizontalVelocity.z ** 2) : 0

      if (camera instanceof THREE.PerspectiveCamera) {
        const targetFov = isSprinting && currentSpeed > 0.1 ? sprintFov : normalFov
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 10 * delta)
        camera.updateProjectionMatrix()
      }
    }

    // Update physics objects
    physicsObjects.forEach(({ mesh, rigidBody }) => {
      const translation = rigidBody.translation()
      const rotation = rigidBody.rotation()
      mesh.position.set(translation.x, translation.y, translation.z)
      mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w)
    })
  }

  // Update debug renderer
  if (rapierDebugRenderer) {
    rapierDebugRenderer.update()
  }

  // Running mode effects
  const currentSpeed = characterParams.horizontalVelocity
    ? Math.sqrt(characterParams.horizontalVelocity.x ** 2 + characterParams.horizontalVelocity.z ** 2)
    : 0
  const isRunningMode = input.shift && currentSpeed > 0.1
  const targetVignette = isRunningMode ? 0.8 : postProcessingParams.vignetteIntensity
  currentVignetteIntensity = THREE.MathUtils.lerp(currentVignetteIntensity, targetVignette, Math.min(delta * VIGNETTE_FADE_SPEED, 1))
  postProcessPass.uniforms.vignetteIntensity.value = currentVignetteIntensity
  const targetChromaticAberration = isRunningMode ? 0.4 : postProcessingParams.chromaticAberration
  currentChromaticAberration = THREE.MathUtils.lerp(currentChromaticAberration, targetChromaticAberration, Math.min(delta * VIGNETTE_FADE_SPEED, 1))
  postProcessPass.uniforms.chromaticAberration.value = currentChromaticAberration

  // Render
  postProcessPass.uniforms.time.value = clock.getElapsedTime()
  if (postProcessingParams.enabled) {
    composer.render()
  } else {
    renderer.render(scene, camera)
  }

  // Update FPS counter
  frameCount++
  const currentTime = performance.now()
  if (currentTime >= lastTime + 1000) {
    fps = Math.round((frameCount * 1000) / (currentTime - lastTime))
    frameCount = 0
    lastTime = currentTime
    fpsElement.textContent = `FPS: ${fps}`
  }
}

animate()

// Handle window resize
function handleResize() {
  const container = canvasContainer
  if (!container) return

  const w = container.clientWidth || window.innerWidth
  const h = container.clientHeight || window.innerHeight

  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h)
  composer.setSize(w, h)
  composer.setPixelRatio(renderer.getPixelRatio())
  bloomPass.resolution.set(w, h)
  postProcessPass.uniforms.resolution.value.set(w, h)
}

window.addEventListener('resize', handleResize)

// Also resize when entering walkthrough
const resizeObserver = new ResizeObserver(handleResize)
resizeObserver.observe(canvasContainer)

// ============================================
// IMAGE UPLOAD & WORLD GENERATION
// ============================================

if (uploadArea && imageInput) {
  // Click to upload
  uploadArea.addEventListener('click', (e) => {
    if (e.target !== generateBtn && !generateBtn?.contains(e.target) &&
        !e.target.classList.contains('clinic-type-btn') &&
        !e.target.classList.contains('primary-radio')) {
      imageInput.click()
    }
  })

  // File input change
  imageInput.addEventListener('change', (e) => {
    handleFiles(e.target.files)
  })

  // Drag and drop
  uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault()
    uploadArea.classList.add('dragover')
  })

  uploadArea.addEventListener('dragleave', (e) => {
    e.preventDefault()
    uploadArea.classList.remove('dragover')
  })

  uploadArea.addEventListener('drop', (e) => {
    e.preventDefault()
    uploadArea.classList.remove('dragover')
    handleFiles(e.dataTransfer.files)
  })
}

function handleFiles(files) {
  appState.uploadedImages = []
  previewImages.innerHTML = ''

  const imageFiles = Array.from(files).filter(f => f.type.startsWith('image/'))

  if (imageFiles.length === 0) {
    alert('Please upload image files (JPG, PNG)')
    return
  }

  let loadedCount = 0

  imageFiles.forEach((file, index) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const imgData = {
        file,
        dataUrl: e.target.result,
        base64: e.target.result.split(',')[1],
        isPrimary: index === 0 // First image is primary by default
      }
      appState.uploadedImages.push(imgData)

      // Create wrapper with radio button for primary selection
      const wrapper = document.createElement('div')
      wrapper.className = 'preview-image-wrapper'

      const radio = document.createElement('input')
      radio.type = 'radio'
      radio.name = 'primary-image'
      radio.className = 'primary-radio'
      radio.checked = index === 0
      radio.addEventListener('click', (ev) => {
        ev.stopPropagation()
        // Update isPrimary on all images
        appState.uploadedImages.forEach(img => { img.isPrimary = false })
        imgData.isPrimary = true
      })

      const img = document.createElement('img')
      img.src = e.target.result
      img.className = 'preview-image'
      img.alt = file.name

      const label = document.createElement('span')
      label.className = 'primary-label'
      label.textContent = 'Primary'

      wrapper.appendChild(radio)
      wrapper.appendChild(img)
      wrapper.appendChild(label)
      previewImages.appendChild(wrapper)

      loadedCount++
      // Show preview area once at least one image loaded
      if (loadedCount === 1) {
        if (uploadPrompt) uploadPrompt.classList.add('hidden')
        uploadPreview.classList.remove('hidden')
      }
    }
    reader.readAsDataURL(file)
  })
}

if (generateBtn) {
  generateBtn.addEventListener('click', async (e) => {
    e.stopPropagation()
    if (appState.uploadedImages.length === 0) return

    // Show email modal first
    showEmailModal()
  })
}

async function startGeneration() {
  const primaryImage = appState.uploadedImages.find(img => img.isPrimary) || appState.uploadedImages[0]
  if (!primaryImage) {
    alert('No image selected for generation.')
    return
  }

  // Show generating status
  generatingStatus.classList.remove('hidden')
  uploadArea.classList.add('hidden')
  if (generatingText) generatingText.textContent = 'Starting generation...'

  try {
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_base64: primaryImage.base64,
        clinic_type: appState.selectedClinicType,
        use_draft: true,
        email: appState.userEmail
      })
    })

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}))
      if (response.status === 429) {
        throw new Error('Rate limit reached. Try again tomorrow.')
      }
      throw new Error(errData.error || 'Generation failed')
    }

    const { operation_id } = await response.json()

    if (!operation_id) {
      throw new Error('No operation ID returned')
    }

    // Poll for completion
    pollForWorld(
      operation_id,
      async (worldData) => {
        // Success - load the generated world
        generatingStatus.classList.add('hidden')
        uploadArea.classList.remove('hidden')
        await loadGeneratedWorld(worldData)
      },
      (errorMsg) => {
        // Error
        generatingStatus.classList.add('hidden')
        uploadArea.classList.remove('hidden')
        alert('Generation failed: ' + errorMsg)
        appState.isGeneratedWorld = false
      }
    )
  } catch (error) {
    generatingStatus.classList.add('hidden')
    uploadArea.classList.remove('hidden')
    console.error('Generation error:', error)
    alert(error.message || 'Generation failed. Check API key configuration.')
    appState.isGeneratedWorld = false
  }
}

async function pollForWorld(operationId, onSuccess, onError) {
  const MAX_POLLS = 120 // 10 minutes at 5s intervals
  let pollCount = 0

  const messages = [
    'Analyzing your photo...',
    'Building 3D environment...',
    'Adding spatial details...',
    'Finalizing clinic layout...',
    'Almost ready...'
  ]

  async function poll() {
    if (pollCount >= MAX_POLLS) {
      onError('Generation timed out. Please try again.')
      return
    }

    // Update progress message
    const msgIdx = Math.min(Math.floor(pollCount / 10), messages.length - 1)
    if (generatingText) generatingText.textContent = messages[msgIdx]

    try {
      const response = await fetch('/api/poll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation_id: operationId })
      })

      if (!response.ok) throw new Error('Poll API error')
      const data = await response.json()

      if (data.error) {
        onError(data.error)
        return
      }

      if (data.done) {
        onSuccess(data)
        return
      }

      // Still processing - poll again after 5 seconds
      pollCount++
      setTimeout(poll, 5000)
    } catch (err) {
      console.warn('Poll failed:', err)
      pollCount++
      setTimeout(poll, 5000)
    }
  }

  poll()
}

async function loadGeneratedWorld(worldData) {
  appState.isGeneratedWorld = true

  // Create a synthetic site object from the generated world
  const generatedSite = {
    id: worldData.world_id,
    name: `Generated ${appState.selectedClinicType.charAt(0).toUpperCase() + appState.selectedClinicType.slice(1)} Site`,
    description: `AI-generated ${appState.selectedClinicType} clinic`,
    thumbnail: worldData.thumbnail_url,
    sourceImages: appState.uploadedImages.map(img => img.dataUrl),
    splat: {
      url: worldData.splat_url,
      scale: 5,
      position: [0, 0, 0],
      rotation: 0,
      rotationX: Math.PI,
    },
    collider: worldData.collider_url ? { url: worldData.collider_url } : null,
    spawn: { position: [0, -3, 0] },
  }

  appState.currentSite = generatedSite
  appState.assessmentData = null
  appState.userOverrides = {}

  // Load the world
  showScreen('loading')
  loadingText.textContent = 'Loading your generated clinic...'
  clearCurrentWorld()

  const splat = new SplatMesh({ url: generatedSite.splat.url })
  splat.scale.set(generatedSite.splat.scale, generatedSite.splat.scale, generatedSite.splat.scale)
  splat.rotation.x = generatedSite.splat.rotationX
  splat.position.set(...generatedSite.splat.position)
  scene.add(splat)
  appState.splatMesh = splat

  await splat.initialized

  while (!world || !RAPIER || !characterRigidBody) {
    await new Promise(r => setTimeout(r, 100))
  }

  if (generatedSite.collider?.url) {
    await loadCollider(generatedSite)
  }

  createGroundPlane(generatedSite.spawn.position[1])
  spawnCharacter(generatedSite.spawn.position)
  showScreen('walkthrough')
}

async function generateWorld(apiKey) {
  const primaryImage = appState.uploadedImages.find(img => img.isPrimary) || appState.uploadedImages[0]
  const imageBase64 = primaryImage.base64

  generatingText.textContent = 'Submitting to World Labs API...'

  // Start generation
  const response = await fetch('https://api.worldlabs.ai/marble/v1/worlds:generate', {
    method: 'POST',
    headers: {
      'WLT-Api-Key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      world_prompt: {
        type: 'image',
        text_prompt: `Medical clinic ${appState.selectedClinicType} area`,
        disable_recaption: false,
        image_prompt: {
          source: 'data_base64',
          data_base64: imageBase64
        }
      },
      model: 'Marble 0.1-mini'
    })
  })

  if (!response.ok) {
    throw new Error(`API error: ${response.status}`)
  }

  const result = await response.json()
  const operationId = result.operation_id

  generatingText.textContent = 'Generating 3D world...'

  // Poll for completion
  let operation
  while (true) {
    await new Promise(r => setTimeout(r, 5000))

    const opResponse = await fetch(`https://api.worldlabs.ai/marble/v1/operations/${operationId}`, {
      headers: { 'WLT-Api-Key': apiKey }
    })

    operation = await opResponse.json()

    if (operation.done) {
      break
    }

    generatingText.textContent = 'Generating 3D world... (this may take a minute)'
  }

  // Get world details
  const worldId = operation.response.world_id
  const worldResponse = await fetch(`https://api.worldlabs.ai/marble/v1/worlds/${worldId}`, {
    headers: { 'WLT-Api-Key': apiKey }
  })

  const worldData = await worldResponse.json()
  console.log('Generated world:', worldData)

  // Create a custom site entry for the generated world
  const generatedSite = {
    id: 'generated-' + Date.now(),
    name: 'Generated Site - ' + appState.selectedClinicType.charAt(0).toUpperCase() + appState.selectedClinicType.slice(1),
    description: 'Your uploaded location',
    thumbnail: worldData.thumbnail_url || '',
    splat: {
      url: worldData.gaussian_splat_url,
      scale: 5,
      position: [0, 0, 22],
      rotation: 0
    },
    collider: {
      url: worldData.collision_mesh_url || '/models/collider-v2.glb',
      scale: 5,
      position: [0, 0, 22],
      rotation: 0
    },
    spawn: { position: [0, 2, 0] },
    sourceImages: appState.uploadedImages.map(img => img.dataUrl)
  }

  // Add to worlds data
  if (!appState.worldsData) {
    await loadWorldsData()
  }
  appState.worldsData.sites.push(generatedSite)
  appState.isGeneratedWorld = true

  // Load the generated site
  resetUploadArea()
  await loadSite(generatedSite.id)

  // Validate quality after load
  await validateGeneratedWorld()
}

function resetUploadArea() {
  appState.uploadedImages = []
  previewImages.innerHTML = ''
  if (uploadPrompt) uploadPrompt.classList.remove('hidden')
  uploadPreview.classList.add('hidden')
  generatingStatus.classList.add('hidden')
  generatingText.textContent = 'Generating 3D world from your photos...'
}

// Load worlds data on startup
loadWorldsData()
