import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COMPONENT_CONFIG } from './componentConfig.js';

const loader = new GLTFLoader();

export async function loadAllComponents(scene) {
    const components = {};
    const refs = {
        shaftMotor: null,
        ventMotor: null,
        encoderRotor: null,
        motorRotorProxy: null,
        encoderRotorProxy: null,
        shaftCouplingProxy: null,
        encoderDirectionIndicator: null,
        plcIndicators: null,
        psuIndicator: null,
        vfdIndicators: null
    };

    const tasks = Object.entries(COMPONENT_CONFIG).map(async ([key, config]) => {
        const gltf = await loadGLTF(config.path);
        const wrapper = setupModel(scene, gltf.scene, config);
        attachAnchorMarkers(wrapper, config.anchors);
        components[key] = wrapper;

        if (config.deviceType === 'plc') {
            refs.plcIndicators = createPlcIndicators(scene, wrapper);
        }
        if (config.deviceType === 'psu') {
            refs.psuIndicator = createPsuIndicator(scene, wrapper);
        }
        if (config.deviceType === 'vfd') {
            refs.vfdIndicators = createVfdIndicators(scene, wrapper);
        }

        if (key === 'motor') {
            const motorParts = findMotorRotatingParts(gltf.scene);
            refs.shaftMotor = motorParts.shaft;
            refs.ventMotor = motorParts.vent;

            addSpinMarkerToShaft(refs.shaftMotor);
            addSpinMarkerToVent(refs.ventMotor);
        }

        if (key === 'encoder') {
            refs.encoderRotor = findEncoderRotor(gltf.scene);
            addSpinMarkerToEncoder(refs.encoderRotor);
            emphasizeEncoderRotor(refs.encoderRotor);
        }
    });

    await Promise.all(tasks);

    // Part 8.4: coupling fisik dipakai agar hubungan motor–encoder lebih terbaca.
    refs.shaftCouplingProxy = createShaftCouplingProxy(scene);

    // Part 8.4.1: indikator arah visual encoder (CW / CCW).
    refs.encoderDirectionIndicator = createEncoderDirectionIndicator(scene, components.encoder);

    return { components, refs };
}

function loadGLTF(path) {
    return new Promise((resolve, reject) => {
        loader.load(path, resolve, undefined, reject);
    });
}

function setupModel(scene, model, config) {
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    const maxDim = Math.max(size.x, size.y, size.z);
    const scale = maxDim > 0 ? config.targetSize / maxDim : 1;

    model.scale.set(scale, scale, scale);

    // Part 8.4: material dan bayangan dibuat lebih konsisten untuk tampilan studio.
    model.traverse((child) => {
        if (!child?.isMesh) return;

        child.castShadow = true;
        child.receiveShadow = true;

        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.filter(Boolean).forEach((material) => {
            if ('envMapIntensity' in material) material.envMapIntensity = 0.7;
            if ('roughness' in material && material.roughness == null) material.roughness = 0.55;
            material.needsUpdate = true;
        });
    });

    const wrapper = new THREE.Group();
    wrapper.name = `${config.label} Wrapper`;
    wrapper.add(model);

    model.position.x = -center.x * scale;
    model.position.y = -center.y * scale;
    model.position.z = -center.z * scale;

    wrapper.position.set(...config.position);
    wrapper.rotation.set(...config.rotation);

    scene.add(wrapper);
    return wrapper;
}

function attachAnchorMarkers(parent, anchors = {}) {
    Object.entries(anchors).forEach(([name, position]) => {
        const existingMarker = parent.getObjectByName(name);
        if (existingMarker) return;

        const marker = new THREE.Object3D();
        marker.name = name;
        marker.position.set(...position);
        parent.add(marker);
    });
}

function findMotorRotatingParts(root) {
    // Tetap mengikuti pembacaan aset yang sudah terbukti pada Part 8.1.3:
    // objek terakhir bernama Shaft dan Vent adalah mesh visual yang berputar.
    let shaft = null;
    let vent = null;

    root.traverse((child) => {
        if (!child?.name) return;
        if (child.name.includes('Shaft')) shaft = child;
        if (child.name.includes('Vent')) vent = child;
    });

    console.log('[Motor rotating parts]', {
        shaft: shaft?.name ?? null,
        vent: vent?.name ?? null
    });

    return { shaft, vent };
}

function findEncoderRotor(root) {
    const preferredNames = ['e6b2-cwz6c-3', 'e6b2-cwz6c-3.001', 'shaft', 'rotor'];

    for (const targetName of preferredNames) {
        let match = null;
        root.traverse((child) => {
            if (match || !child?.name) return;
            const lowered = child.name.toLowerCase();
            if (lowered === targetName || lowered.includes(targetName)) {
                match = child;
            }
        });
        if (match) {
            console.log('[Encoder Rotor]', match.name);
            return match;
        }
    }

    let fallback = null;
    root.traverse((child) => {
        if (fallback || !child?.name) return;
        const lowered = child.name.toLowerCase();
        if (lowered.includes('shaft') || lowered.includes('rotor') || lowered.includes('e6b2')) {
            fallback = child;
        }
    });

    console.log('[Encoder Rotor Fallback]', fallback?.name ?? null);
    return fallback;
}


function createMotionCueMaterial(color, opacity) {
    const material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthTest: false,
        depthWrite: false
    });

    material.userData.motionCueBaseOpacity = opacity;
    return material;
}

function addSpinMarkerToEncoder(_rotor) {
    // Part 8.4.1:
    // Marker fisik kecil di rotor sengaja dinonaktifkan.
    // Penanda arah sekarang memakai sprite CW/CCW yang lebih mudah dibaca.
}

function createEncoderDirectionIndicator(scene, encoderWrapper) {
    if (!encoderWrapper) return null;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;

    const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        opacity: 0.36
    });

    const sprite = new THREE.Sprite(material);
    sprite.name = 'ENCODER_DIRECTION_CW_CCW_INDICATOR';
    sprite.renderOrder = 2900;

    const encoderWorld = new THREE.Vector3();
    encoderWrapper.getWorldPosition(encoderWorld);

    // Posisi sedikit di atas/depan encoder. Sprite selalu menghadap kamera.
    sprite.position.set(
        encoderWorld.x + 0.10,
        encoderWorld.y + 0.58,
        encoderWorld.z + 0.72
    );
    sprite.scale.set(0.70, 0.70, 1);

    const indicator = {
        sprite,
        canvas,
        ctx: canvas.getContext('2d'),
        texture,
        lastKey: ''
    };

    drawEncoderDirectionIndicator(indicator, 'STOP', false);
    scene.add(sprite);

    return indicator;
}

export function updateEncoderDirectionIndicator(indicator, motorDirection, isMoving) {
    if (!indicator?.sprite) return;

    // Encoder dipasang berlawanan arah visual terhadap motor.
    let encoderDirection = 'STOP';
    if (motorDirection === 'CW') encoderDirection = 'CCW';
    if (motorDirection === 'CCW') encoderDirection = 'CW';

    const key = `${encoderDirection}|${isMoving}`;
    if (indicator.lastKey !== key) {
        drawEncoderDirectionIndicator(indicator, encoderDirection, isMoving);
        indicator.lastKey = key;
    }

    indicator.sprite.visible = true;
    indicator.sprite.material.opacity = isMoving ? 0.98 : 0.34;
    indicator.sprite.material.needsUpdate = true;
}

function drawEncoderDirectionIndicator(indicator, direction, isMoving) {
    const { ctx, canvas, texture } = indicator;
    const size = canvas.width;
    const cx = size / 2;
    const cy = 225;
    const radius = 130;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const color = direction === 'CW'
        ? '#ffc95f'
        : direction === 'CCW'
            ? '#69d8ff'
            : '#a6b3c0';

    // Background lembut supaya tetap terbaca di atas model 3D.
    ctx.beginPath();
    ctx.arc(cx, cy, 188, 0, Math.PI * 2);
    ctx.fillStyle = isMoving ? 'rgba(8, 18, 29, 0.76)' : 'rgba(8, 18, 29, 0.44)';
    ctx.fill();

    ctx.lineWidth = 4;
    ctx.strokeStyle = isMoving ? 'rgba(204, 232, 255, 0.48)' : 'rgba(204, 232, 255, 0.20)';
    ctx.stroke();

    ctx.lineWidth = 30;
    ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = isMoving ? 22 : 8;

    if (direction === 'CW') {
        drawCircularArrow(ctx, cx, cy, radius, 0.32 * Math.PI, 1.82 * Math.PI, false, color);
    } else if (direction === 'CCW') {
        drawCircularArrow(ctx, cx, cy, radius, 0.68 * Math.PI, -0.82 * Math.PI, true, color);
    } else {
        // Saat berhenti, tampilkan dua panah pendek netral.
        drawCircularArrow(ctx, cx, cy, radius, 0.24 * Math.PI, 0.92 * Math.PI, false, color);
        drawCircularArrow(ctx, cx, cy, radius, 1.24 * Math.PI, 1.92 * Math.PI, false, color);
    }

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#edf7ff';
    ctx.textAlign = 'center';
    ctx.font = '800 34px Segoe UI, Arial';
    ctx.fillText('ENCODER', cx, 432);

    ctx.font = '900 52px Segoe UI, Arial';
    ctx.fillStyle = color;
    ctx.fillText(direction, cx, 486);

    texture.needsUpdate = true;
}

function drawCircularArrow(ctx, cx, cy, radius, startAngle, endAngle, anticlockwise, color) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle, anticlockwise);
    ctx.stroke();

    const tipAngle = endAngle;
    const x = cx + radius * Math.cos(tipAngle);
    const y = cy + radius * Math.sin(tipAngle);

    // Arah tangen pada ujung arc.
    const tangent = anticlockwise
        ? tipAngle - Math.PI / 2
        : tipAngle + Math.PI / 2;

    const headLength = 56;
    const headWidth = 38;

    const leftX = x - headLength * Math.cos(tangent) + headWidth * Math.cos(tangent + Math.PI / 2);
    const leftY = y - headLength * Math.sin(tangent) + headWidth * Math.sin(tangent + Math.PI / 2);
    const rightX = x - headLength * Math.cos(tangent) + headWidth * Math.cos(tangent - Math.PI / 2);
    const rightY = y - headLength * Math.sin(tangent) + headWidth * Math.sin(tangent - Math.PI / 2);

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(leftX, leftY);
    ctx.lineTo(rightX, rightY);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

function emphasizeEncoderRotor(rotor) {
    if (!rotor) return;

    rotor.traverse?.((child) => {
        if (!child?.isMesh || !child.material) return;
        if (child.userData?.encoderEmphasisApplied) return;

        const mat = child.material.clone ? child.material.clone() : child.material;
        child.material = mat;

        if ('emissive' in mat) {
            mat.emissive = new THREE.Color(0x0e252d);
            mat.emissiveIntensity = 0.42;
        }
        if ('metalness' in mat) mat.metalness = Math.max(mat.metalness ?? 0, 0.28);
        if ('roughness' in mat) mat.roughness = Math.min(mat.roughness ?? 1, 0.68);

        child.userData.encoderEmphasisApplied = true;
    });
}

function addSpinMarkerToShaft(shaft) {
    if (!shaft || shaft.getObjectByName?.('SHAFT_SPIN_MARKER')) return;

    // Penanda kecil pada shaft: lebih natural dibanding marker besar Part 8.1.
    const pivot = new THREE.Group();
    pivot.name = 'SHAFT_SPIN_MARKER';
    pivot.userData.motionCue = true;
    pivot.renderOrder = 2700;

    const timingMark = new THREE.Mesh(
        new THREE.BoxGeometry(0.145, 0.022, 0.022),
        createMotionCueMaterial(0xf0b84a, 0.64)
    );
    timingMark.name = 'Shaft_Timing_Mark';
    timingMark.position.set(0.072, 0.045, 0);
    timingMark.renderOrder = 2700;
    pivot.add(timingMark);

    const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.020, 12, 12),
        createMotionCueMaterial(0xf3f5f7, 0.68)
    );
    tip.name = 'Shaft_Timing_Tip';
    tip.position.set(0.150, 0.045, 0);
    tip.renderOrder = 2701;
    pivot.add(tip);

    shaft.add(pivot);
}

function addSpinMarkerToVent(vent) {
    if (!vent || vent.getObjectByName?.('VENT_SPIN_MARKER')) return;

    // Satu notch halus pada fan cover, bukan baling-baling tambahan.
    const pivot = new THREE.Group();
    pivot.name = 'VENT_SPIN_MARKER';
    pivot.userData.motionCue = true;
    pivot.renderOrder = 2700;

    const notch = new THREE.Mesh(
        new THREE.BoxGeometry(0.135, 0.018, 0.018),
        createMotionCueMaterial(0x86d7ef, 0.46)
    );
    notch.name = 'Vent_Timing_Notch';
    notch.position.set(0.068, 0.0, 0.0);
    notch.renderOrder = 2700;
    pivot.add(notch);

    const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.016, 10, 10),
        createMotionCueMaterial(0xf0b84a, 0.56)
    );
    dot.name = 'Vent_Timing_Dot';
    dot.position.set(0.140, 0.0, 0.0);
    dot.renderOrder = 2701;
    pivot.add(dot);

    vent.add(pivot);
}

function createMotorRotorProxy(scene) {
    const group = new THREE.Group();
    group.name = 'Motor_Rotor_Proxy_VISIBLE';
    group.position.set(7.72, -2.72, 0.45);

    const torus = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.025, 12, 48),
        new THREE.MeshBasicMaterial({
            color: 0xffcc33,
            transparent: true,
            opacity: 0.92,
            depthTest: false,
            depthWrite: false
        })
    );
    torus.rotation.y = Math.PI / 2;
    torus.renderOrder = 2600;
    group.add(torus);

    const hub = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 18, 18),
        new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.95,
            depthTest: false,
            depthWrite: false
        })
    );
    hub.renderOrder = 2601;
    group.add(hub);

    for (let i = 0; i < 3; i++) {
        const spoke = new THREE.Mesh(
            new THREE.BoxGeometry(0.035, 0.44, 0.035),
            new THREE.MeshBasicMaterial({
                color: 0xffcc33,
                transparent: true,
                opacity: 0.94,
                depthTest: false,
                depthWrite: false
            })
        );
        spoke.position.y = 0.19;
        spoke.rotation.x = (Math.PI * 2 / 3) * i;
        spoke.renderOrder = 2601;
        group.add(spoke);
    }

    const rimMarker = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 16, 16),
        new THREE.MeshBasicMaterial({
            color: 0x38ef7d,
            transparent: true,
            opacity: 0.96,
            depthTest: false,
            depthWrite: false
        })
    );
    rimMarker.position.set(0, 0.34, 0);
    rimMarker.renderOrder = 2602;
    group.add(rimMarker);

    scene.add(group);
    return group;
}

function createEncoderRotorProxy(scene) {
    const group = new THREE.Group();
    group.name = 'Encoder_Rotor_Proxy_VISIBLE';
    group.position.set(8.48, -2.72, 0.45);

    const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.020, 12, 44),
        new THREE.MeshBasicMaterial({
            color: 0x00d2ff,
            transparent: true,
            opacity: 0.95,
            depthTest: false,
            depthWrite: false
        })
    );
    ring.rotation.y = Math.PI / 2;
    ring.renderOrder = 2600;
    group.add(ring);

    const marker = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.31, 0.045),
        new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.95,
            depthTest: false,
            depthWrite: false
        })
    );
    marker.position.y = 0.12;
    marker.renderOrder = 2601;
    group.add(marker);

    const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 14, 14),
        new THREE.MeshBasicMaterial({
            color: 0xffcc33,
            transparent: true,
            opacity: 0.98,
            depthTest: false,
            depthWrite: false
        })
    );
    dot.position.set(0, 0.22, 0);
    dot.renderOrder = 2602;
    group.add(dot);

    scene.add(group);
    return group;
}

function createShaftCouplingProxy(scene) {
    // Coupling pendek antara shaft motor dan encoder.
    // Pivot berada tepat di tengah agar dapat diputar pada sumbu shaft (X).
    const group = new THREE.Group();
    group.name = 'Motor_Encoder_Shaft_Coupling_Proxy';
    group.position.set(8.10, -2.72, 0.45);

    const metalMaterial = new THREE.MeshStandardMaterial({
        color: 0x66717d,
        roughness: 0.34,
        metalness: 0.82
    });

    const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.70, 20),
        metalMaterial
    );
    shaft.name = 'Rotating_Coupling_Shaft';
    shaft.rotation.z = Math.PI / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    const collarMaterial = new THREE.MeshStandardMaterial({
        color: 0x25313d,
        roughness: 0.29,
        metalness: 0.72
    });

    [-0.26, 0.26].forEach((x, index) => {
        const collar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.084, 0.084, 0.10, 18),
            collarMaterial
        );
        collar.name = `Coupling_Collar_${index + 1}`;
        collar.rotation.z = Math.PI / 2;
        collar.position.x = x;
        collar.castShadow = true;
        collar.receiveShadow = true;
        group.add(collar);
    });

    const timingBand = new THREE.Mesh(
        new THREE.BoxGeometry(0.060, 0.025, 0.025),
        createMotionCueMaterial(0xf0b84a, 0.58)
    );
    timingBand.name = 'Coupling_Timing_Band';
    timingBand.position.set(0.02, 0.054, 0);
    timingBand.renderOrder = 2700;
    group.add(timingBand);

    scene.add(group);
    return group;
}


function createPlcIndicators(scene, parent) {
    const group = new THREE.Group();
    group.name = 'PLC_Indicator_Overlay_VISIBLE';
    scene.add(group);

    const leds = {};
    const base = new THREE.Vector3();
    parent.getWorldPosition(base);

    // World-space overlay sementara: dibuat sedikit di depan panel agar pasti terlihat.
    group.position.set(base.x + 0.72, base.y + 0.08, 1.86);

    const createLed = (name, color, position, radius = 0.075) => {
        const led = createRoundLed(color, radius);
        led.position.set(...position);
        led.renderOrder = 2000;
        group.add(led);
        leds[name] = led;
    };

    // Versi sederhana dulu: lampu utama terlihat jelas, bukan layout PLC detail.
    createLed('IN0', 0x4cff63, [-0.18, 0.16, 0.00], 0.070);
    createLed('PWR', 0x93ff7b, [-0.18, -0.08, 0.00], 0.075);
    createLed('RUN', 0x93ff7b, [-0.06, -0.08, 0.00], 0.075);
    createLed('ERR', 0xff483a, [0.06, -0.08, 0.00], 0.065);
    createLed('SL', 0x93ff7b, [0.18, -0.08, 0.00], 0.070);
    createLed('ethOrange', 0xffa221, [-0.20, -0.34, 0.00], 0.062);
    createLed('ethGreen', 0x73ff75, [-0.08, -0.34, 0.00], 0.062);

    setAllLedsOff(leds);
    return { group, leds };
}

function createPsuIndicator(scene, parent) {
    const base = new THREE.Vector3();
    parent.getWorldPosition(base);

    const led = createRoundLed(0x5eff71, 0.090);
    led.name = 'PSU_DC_OK_Led_VISIBLE';
    led.position.set(base.x + 0.18, base.y - 0.08, 1.86);
    led.renderOrder = 2000;
    scene.add(led);

    setLedOff(led, 0x1f240f);
    return { led };
}

function createVfdIndicators(scene, parent) {
    const group = new THREE.Group();
    group.name = 'VFD_Display_Overlay_VISIBLE';
    scene.add(group);

    const base = new THREE.Vector3();
    parent.getWorldPosition(base);
    group.position.set(base.x + 0.05, base.y + 0.18, 1.88);

    const frame = new THREE.Mesh(
        new THREE.PlaneGeometry(0.92, 0.58),
        new THREE.MeshBasicMaterial({
            color: 0x12161d,
            transparent: true,
            opacity: 0.95,
            side: THREE.DoubleSide,
            depthTest: false,
            depthWrite: false
        })
    );
    frame.renderOrder = 1999;
    group.add(frame);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.72, 0.36),
        new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            side: THREE.DoubleSide,
            depthTest: false,
            depthWrite: false
        })
    );
    screen.position.set(-0.04, 0.00, 0.01);
    screen.renderOrder = 2000;
    group.add(screen);

    const runLed = createRoundLed(0x4cff63, 0.070);
    runLed.position.set(0.42, 0.16, 0.02);
    runLed.renderOrder = 2001;
    group.add(runLed);

    const faultLed = createRoundLed(0xff4438, 0.070);
    faultLed.position.set(0.42, -0.16, 0.02);
    faultLed.renderOrder = 2001;
    group.add(faultLed);

    setLedOff(runLed, 0x122712);
    setLedOff(faultLed, 0x2a1111);

    return {
        group,
        runLed,
        faultLed,
        screen,
        canvas,
        texture,
        lastSignature: ''
    };
}

function createRoundLed(color, radius) {
    const geometry = new THREE.CircleGeometry(radius, 24);
    const material = new THREE.MeshStandardMaterial({
        color: 0x202624,
        emissive: 0x000000,
        emissiveIntensity: 0,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false
    });
    const led = new THREE.Mesh(geometry, material);
    led.userData.onColor = color;
    led.userData.offColor = 0x202624;
    led.userData.offEmissive = 0x000000;
    return led;
}

function setAllLedsOff(leds) {
    Object.values(leds).forEach((led) => setLedOff(led));
}

function setLedOff(led, offColorOverride) {
    if (!led?.material) return;
    led.material.color.setHex(offColorOverride ?? led.userData.offColor ?? 0x222222);
    led.material.emissive.setHex(led.userData.offEmissive ?? 0x000000);
    led.material.emissiveIntensity = 0;
}
