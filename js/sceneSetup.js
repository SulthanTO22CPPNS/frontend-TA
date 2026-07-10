import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function setupScene() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x10161e);
    scene.fog = new THREE.Fog(0x10161e, 18, 75);

    const camera = new THREE.PerspectiveCamera(
        42,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
    );
    camera.position.set(1.2, 2.2, 18.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    document.body.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.target.set(1.1, 0.05, -0.2);
    controls.maxDistance = 32;
    controls.minDistance = 6;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minPolarAngle = Math.PI * 0.17;

    const ambientLight = new THREE.HemisphereLight(0xcfe7ff, 0x17202a, 1.65);
    ambientLight.name = 'Studio_Hemisphere_Light';
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
    keyLight.name = 'Key_Light';
    keyLight.position.set(7, 10, 10);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.00035;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x9fcfff, 1.05);
    fillLight.name = 'Fill_Light';
    fillLight.position.set(-8, 5, 8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x65c8ff, 1.15);
    rimLight.name = 'Rim_Light';
    rimLight.position.set(4, 1, -9);
    scene.add(rimLight);

    createStudioFloor(scene);

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    return { scene, camera, renderer, controls };
}

function createStudioFloor(scene) {
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(72, 72),
        new THREE.MeshStandardMaterial({
            color: 0x111a23,
            roughness: 0.88,
            metalness: 0.04
        })
    );
    floor.name = 'Studio_Floor';
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -5.10;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(42, 42, 0x4a657c, 0x253643);
    grid.name = 'Floor_Grid';
    grid.position.y = -5.075;
    const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMaterials.forEach((material) => {
        material.transparent = true;
        material.opacity = 0.38;
    });
    scene.add(grid);

    scene.userData.studio = { floor, grid };
}

export function applyThemeToScene(scene, isLightMode) {
    const studio = scene.userData.studio;

    if (isLightMode) {
        scene.background = new THREE.Color(0xf0f3f7);
        scene.fog = new THREE.Fog(0xf0f3f7, 18, 75);

        if (studio?.floor?.material) {
            studio.floor.material.color.setHex(0xe8edf2);
            studio.floor.material.roughness = 0.9;
        }

        const gridMaterials = Array.isArray(studio?.grid?.material)
            ? studio.grid.material
            : studio?.grid?.material
                ? [studio.grid.material]
                : [];

        gridMaterials.forEach((material) => {
            material.color?.setHex?.(0xa7b4c0);
            material.opacity = 0.34;
        });
    } else {
        scene.background = new THREE.Color(0x10161e);
        scene.fog = new THREE.Fog(0x10161e, 18, 75);

        if (studio?.floor?.material) {
            studio.floor.material.color.setHex(0x111a23);
            studio.floor.material.roughness = 0.88;
        }

        const gridMaterials = Array.isArray(studio?.grid?.material)
            ? studio.grid.material
            : studio?.grid?.material
                ? [studio.grid.material]
                : [];

        gridMaterials.forEach((material) => {
            material.color?.setHex?.(0x4a657c);
            material.opacity = 0.38;
        });
    }
}
