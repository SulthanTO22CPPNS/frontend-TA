import * as THREE from 'three';
import { setupScene, applyThemeToScene } from './sceneSetup.js';
import { createPanelBox } from './panelLayout.js';
import { loadAllComponents, updateEncoderDirectionIndicator } from './componentLoader.js';
import { CABLES } from './cableRegistry.js';
import { renderCableRegistry } from './cableRenderer.js';
import { initCableInteraction } from './cableInteraction.js';
import { startQosSimulation } from './plcData.js';
import { initUIController } from './uiController.js';
import { initPlcClient } from './plcClient.js';

const appState = {
    isRunning: false,
    speed: 0,
    direction: 'STOP',
    pendingDirection: 'STOP',
    requestedDirection: 'STOP',
    pendingFrequencyHz: 10,
    appliedFrequencyHz: 0,
    actualFrequencyHz: 0,
    actualRpm: 0,
    speedErrorPct: 0,
    isStable: false,
    commandWord: 0,
    inputVoltage: 220,
    canApplyFrequency: true,
    systemFault: false,

    // Part 8.3 - state tampilan/dashboard
    uiMode: 'SIMULATION',
    serverConnected: true,
    dataSource: 'LOCAL MODEL',
    referenceFrequencyHz: 0,

    // Part 9 - state backend/PLC
    plcConnected: false,
    webSocketConnected: false,
    lastPlcError: null,
    vfdStatus: 0,
    refFrequencyHz: 0,
    actualOutput: 0,
    actualFreqFromVfdHz: 0,
    rawModbus: {},
    components: {},
    refs: {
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
    },
    cableMeshes: []
};

const { scene, camera, renderer, controls } = setupScene();

const panelBundle = createPanelBox(scene);
initUIController({ state: appState, scene, applyThemeToScene });
initPlcClient(appState);
startQosSimulation();

loadAllComponents(scene)
    .then(({ components, refs }) => {
        const allComponents = { ...components, ...(panelBundle?.externalObjects || {}) };
        appState.components = allComponents;
        appState.refs = refs;

        const { cableMeshes, cableLabels, cableEndpointMarkers } = renderCableRegistry(scene, allComponents, CABLES);
        appState.cableMeshes = cableMeshes;

        initCableInteraction({
            scene,
            camera,
            renderer,
            cableMeshes,
            cableLabels,
            cableEndpointMarkers
        });

        const loading = document.getElementById('loading');
        if (loading) loading.style.display = 'none';
    })
    .catch((error) => {
        console.error('Gagal memuat aset 3D:', error);
        const loading = document.getElementById('loading');
        if (loading) loading.innerText = 'Gagal memuat aset 3D. Cek path file model.';
    });

function updateDriveSimulation() {
    const targetFrequency = appState.isRunning ? appState.appliedFrequencyHz : 0;

    if (!appState.isRunning) {
        appState.pendingDirection = 'STOP';
        appState.direction = 'STOP';
    }

    const isDirectionTransition = appState.isRunning && appState.pendingDirection !== appState.direction;
    let simulationTarget = targetFrequency;

    if (isDirectionTransition) {
        simulationTarget = 0;
        if (Math.abs(appState.actualFrequencyHz) < 0.45) {
            appState.direction = appState.pendingDirection;
            simulationTarget = targetFrequency;
        }
    }

    const responseFactor = appState.isRunning ? 0.085 : 0.12;
    appState.actualFrequencyHz += (simulationTarget - appState.actualFrequencyHz) * responseFactor;

    if (Math.abs(simulationTarget - appState.actualFrequencyHz) < 0.03) {
        appState.actualFrequencyHz = simulationTarget;
    }

    if (appState.appliedFrequencyHz > 0) {
        appState.speedErrorPct = Math.abs(appState.appliedFrequencyHz - appState.actualFrequencyHz) / appState.appliedFrequencyHz * 100;
    } else {
        appState.speedErrorPct = 0;
    }

    appState.isStable = appState.isRunning
        ? appState.actualFrequencyHz > 0 && appState.speedErrorPct < 5 && appState.direction === appState.pendingDirection
        : false;

    appState.canApplyFrequency = !appState.isRunning || appState.isStable;

    const directionSign = appState.direction === 'CCW' ? -1 : 1;
    appState.actualRpm = Math.round(appState.actualFrequencyHz * 30 * (appState.direction === 'STOP' ? 0 : directionSign));
    appState.speed = (appState.actualFrequencyHz / 50) * directionSign;
    appState.systemFault = false;

    // Data tambahan untuk dashboard Part 8.3 saat masih memakai simulasi lokal.
    appState.vfdStatus = appState.isRunning ? 1 : 0;
    appState.referenceFrequencyHz = appState.appliedFrequencyHz;
}

function updateMotionCueState(refs, isMoving) {
    const targets = [
        [refs.shaftMotor, 'SHAFT_SPIN_MARKER'],
        [refs.ventMotor, 'VENT_SPIN_MARKER'],
        [refs.encoderRotor, 'ENCODER_SPIN_MARKER'],
        [refs.shaftCouplingProxy, 'Coupling_Timing_Band']
    ];

    for (const [root, cueName] of targets) {
        if (!root) continue;

        const cue = cueName === 'Coupling_Timing_Band'
            ? root.getObjectByName?.(cueName)
            : root.getObjectByName?.(cueName);

        if (!cue) continue;

        cue.visible = true;
        cue.traverse?.((child) => {
            const materials = child?.material
                ? (Array.isArray(child.material) ? child.material : [child.material])
                : [];

            materials.forEach((material) => {
                if (!material || !('opacity' in material)) return;

                const baseOpacity = material.userData?.motionCueBaseOpacity ?? material.opacity ?? 1;
                material.transparent = true;
                material.opacity = baseOpacity * (isMoving ? 1 : 0.18);
                material.needsUpdate = true;
            });
        });

        // Coupling_Timing_Band sendiri adalah mesh, sedangkan cue lain adalah group.
        if (cue.material && 'opacity' in cue.material) {
            const baseOpacity = cue.material.userData?.motionCueBaseOpacity ?? cue.material.opacity ?? 1;
            cue.material.transparent = true;
            cue.material.opacity = baseOpacity * (isMoving ? 1 : 0.18);
            cue.material.needsUpdate = true;
        }
    }
}

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    if (!appState.plcConnected) {
        updateDriveSimulation();
    }

    const { refs } = appState;
    const rotationStep = appState.speed * 0.1;
    const motorRotationStep = appState.speed * 0.14;
    const blinkOn = Math.floor(performance.now() / 550) % 2 === 0;

    const isMoving = Math.abs(rotationStep) > 0.0001;
    updateMotionCueState(refs, isMoving);
    updateEncoderDirectionIndicator(refs.encoderDirectionIndicator, appState.direction, isMoving);

    if (isMoving) {
        // Motor memakai part asli dari GLB: Shaft dan Vent.
        // Sumbu Z mengikuti rumus lama dari simulasi_after_sempro yang sudah terverifikasi.
        if (refs.shaftMotor) refs.shaftMotor.rotateZ(motorRotationStep);
        if (refs.ventMotor) refs.ventMotor.rotateZ(motorRotationStep);

        // Coupling mekanis berada pada sumbu motor, jadi mengikuti arah putar motor.
        if (refs.shaftCouplingProxy) refs.shaftCouplingProxy.rotateX(motorRotationStep);

        // Encoder fisik diposisikan berlawanan arah terhadap motor,
        // sehingga orientasi visualnya dibalik.
        if (refs.encoderRotor) refs.encoderRotor.rotateY(-rotationStep);
    }

    updatePlcIndicators(refs.plcIndicators, appState, blinkOn);
    updatePsuIndicator(refs.psuIndicator, appState);
    updateVfdIndicators(refs.vfdIndicators, appState, blinkOn);

    renderer.render(scene, camera);
}

animate();

function updatePlcIndicators(plcIndicators, state, blinkOn) {
    if (!plcIndicators?.leds) return;

    const leds = plcIndicators.leds;
    setLedState(leds.IN0, true, 0x82ff6a, 0x273129, 1.3);
    setLedState(leds.PWR, true, 0x93ff7b, 0x253025, 1.4);
    setLedState(leds.RUN, true, 0x93ff7b, 0x253025, 1.4);
    setLedState(leds.ERR, state.systemFault, 0xff483a, 0x301e1e, 1.35);
    setLedState(leds.SL, blinkOn, 0x93ff7b, 0x253025, 1.4);
    setLedState(leds.ethOrange, true, 0xffa221, 0x392812, 1.25);
    setLedState(leds.ethGreen, blinkOn, 0x73ff75, 0x1e2e20, 1.15);
}

function updatePsuIndicator(psuIndicator, state) {
    if (!psuIndicator?.led) return;
    const dcOk = state.inputVoltage > 0;
    setLedState(psuIndicator.led, dcOk, 0x63ff63, 0x1b2d1b, 1.5);
}

function updateVfdIndicators(vfdIndicators, state, blinkOn) {
    if (!vfdIndicators) return;

    setLedState(vfdIndicators.runLed, state.isRunning, 0x64ff6a, 0x1b2d1b, 1.5);
    setLedState(vfdIndicators.faultLed, state.systemFault, 0xff4e42, 0x311616, 1.5);

    const signature = [
        state.direction,
        state.isRunning,
        state.appliedFrequencyHz,
        state.actualFrequencyHz.toFixed(1),
        state.actualRpm,
        state.systemFault,
        blinkOn
    ].join('|');

    if (signature !== vfdIndicators.lastSignature) {
        drawVfdScreen(vfdIndicators, state, blinkOn);
        vfdIndicators.lastSignature = signature;
    }
}

function drawVfdScreen(vfdIndicators, state, blinkOn) {
    const canvas = vfdIndicators.canvas;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#250000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#ff5533';
    ctx.shadowColor = '#ff5533';
    ctx.shadowBlur = 18;
    ctx.textAlign = 'left';

    ctx.font = 'bold 84px Consolas, monospace';
    const freq = state.isRunning ? Math.max(0, state.actualFrequencyHz).toFixed(1) : '0.0';
    ctx.fillText(freq, 28, 102);

    ctx.font = 'bold 28px Consolas, monospace';
    ctx.fillText('Hz', 390, 100);

    ctx.font = 'bold 24px Consolas, monospace';
    const status = state.systemFault ? 'FAULT' : state.isRunning ? (state.isStable ? 'RUN' : 'RAMP') : 'STOP';
    ctx.fillText(status, 28, 156);

    const dir = state.direction === 'CCW' ? 'CCW' : state.direction === 'CW' ? 'CW' : '--';
    ctx.fillText(`DIR ${dir}`, 166, 156);
    ctx.fillText(`RPM ${Math.abs(Math.round(state.actualRpm))}`, 286, 156);

    if (blinkOn) {
        ctx.fillStyle = '#ff7b60';
        ctx.fillRect(28, 188, 120, 18);
    }

    ctx.shadowBlur = 0;
    vfdIndicators.texture.needsUpdate = true;
}

function setLedState(led, isOn, onColor, offColor = 0x202020, onIntensity = 1.4) {
    if (!led?.material) return;
    if (isOn) {
        led.material.color.setHex(onColor);
        led.material.emissive.setHex(onColor);
        led.material.emissiveIntensity = onIntensity;
    } else {
        led.material.color.setHex(offColor);
        led.material.emissive.setHex(0x000000);
        led.material.emissiveIntensity = 0;
    }
}
