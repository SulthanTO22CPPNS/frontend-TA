import * as THREE from 'three';
import { setupScene, applyThemeToScene } from './sceneSetup.js';
import { createPanelBox } from './panelLayout.js';
import { loadAllComponents } from './componentLoader.js';
import { CABLES } from './cableRegistry.js';
import { renderCableRegistry } from './cableRenderer.js';

const SNAP = {
    x: [-3.18, 3.18, 3.58, 8.85],
    y: [4.18, 2.65, 0.55, -1.15, -3.18, -3.75, -4.18],
    z: [0.86, 1.02, 1.18, 1.32, 1.55, 1.86]
};

const STEP_OPTIONS = [0.02, 0.05, 0.10, 0.25];

const state = {
    cableMeshes: [],
    activeCable: null,
    routePoints: [],
    handles: [],
    selectedIndex: null,
    step: 0.10,
    snapEnabled: true,
    showOnlyActive: true,
    showGrid: true,
    showLabels: false,
    raycaster: new THREE.Raycaster(),
    pointer: new THREE.Vector2()
};

const { scene, camera, renderer, controls } = setupScene();
controls.target.set(1.8, 0.0, -0.3);
camera.position.set(2.4, 1.2, 13.5);
controls.update();

const panelBundle = createPanelBox(scene);
const editorGroup = new THREE.Group();
editorGroup.name = 'Dedicated_Cable_Editor_Handles';
scene.add(editorGroup);

const gridGroup = createEditorGrid();
scene.add(gridGroup);

const ui = bindUi();

loadAllComponents(scene)
    .then(({ components }) => {
        const allComponents = { ...components, ...(panelBundle?.externalObjects || {}) };
        const { cableMeshes, cableLabels, cableEndpointMarkers } = renderCableRegistry(scene, allComponents, CABLES);

        state.cableMeshes = cableMeshes;
        state.cableLabels = cableLabels;
        state.cableEndpointMarkers = cableEndpointMarkers;

        setupCableSelect(cableMeshes);
        bindEvents();
        selectCable(cableMeshes[0]?.name ?? '');

        const loading = document.getElementById('loading');
        if (loading) loading.style.display = 'none';
    })
    .catch((error) => {
        console.error('Gagal memuat workspace editor:', error);
        const loading = document.getElementById('loading');
        if (loading) loading.innerText = 'Gagal memuat Cable Editor. Cek console browser.';
    });

animate();

function bindUi() {
    return {
        cableSelect: document.getElementById('cableSelect'),
        pointSelect: document.getElementById('pointSelect'),
        selectedInfo: document.getElementById('selectedInfo'),
        output: document.getElementById('routeOutput'),
        showOnlyActive: document.getElementById('showOnlyActive'),
        showGrid: document.getElementById('showGrid'),
        showLabels: document.getElementById('showLabels'),
        snapEnabled: document.getElementById('snapEnabled'),
        copyBtn: document.getElementById('copyRouteBtn'),
        copyAllBtn: document.getElementById('copyAllBtn'),
        resetBtn: document.getElementById('resetRouteBtn'),
        addPointBtn: document.getElementById('addPointBtn'),
        deletePointBtn: document.getElementById('deletePointBtn'),
        snapPointBtn: document.getElementById('snapPointBtn'),
        stepButtons: Array.from(document.querySelectorAll('[data-step]')),
        moveButtons: Array.from(document.querySelectorAll('[data-axis]')),
        viewButtons: Array.from(document.querySelectorAll('[data-view]')),
        toast: document.getElementById('toast')
    };
}

function setupCableSelect(cableMeshes) {
    ui.cableSelect.innerHTML = '';
    for (const mesh of cableMeshes) {
        const opt = document.createElement('option');
        opt.value = mesh.name;
        opt.textContent = `${mesh.userData.label || mesh.name} — ${mesh.name}`;
        ui.cableSelect.appendChild(opt);
    }
}

function bindEvents() {
    ui.cableSelect.addEventListener('change', () => selectCable(ui.cableSelect.value));

    ui.pointSelect.addEventListener('change', () => {
        const next = Number(ui.pointSelect.value);
        if (!Number.isFinite(next)) return;
        state.selectedIndex = next;
        updateHandleColors();
        updateSelectedInfo();
    });

    ui.stepButtons.forEach((button) => {
        button.addEventListener('click', () => {
            state.step = Number(button.dataset.step);
            updateStepButtons();
        });
    });

    ui.moveButtons.forEach((button) => {
        button.addEventListener('click', () => {
            nudgeSelected(button.dataset.axis, Number(button.dataset.sign));
        });
    });

    ui.viewButtons.forEach((button) => {
        button.addEventListener('click', () => setCameraView(button.dataset.view));
    });

    ui.showOnlyActive.addEventListener('change', () => {
        state.showOnlyActive = ui.showOnlyActive.checked;
        applyCableVisibility();
    });

    ui.showGrid.addEventListener('change', () => {
        state.showGrid = ui.showGrid.checked;
        gridGroup.visible = state.showGrid;
    });

    ui.showLabels.addEventListener('change', () => {
        state.showLabels = ui.showLabels.checked;
        applyCableVisibility();
    });

    ui.snapEnabled.addEventListener('change', () => {
        state.snapEnabled = ui.snapEnabled.checked;
    });

    ui.copyBtn.addEventListener('click', () => copyRoute(false));
    ui.copyAllBtn.addEventListener('click', () => copyRoute(true));
    ui.resetBtn.addEventListener('click', () => selectCable(ui.cableSelect.value));
    ui.addPointBtn.addEventListener('click', addPoint);
    ui.deletePointBtn.addEventListener('click', deleteSelectedPoint);
    ui.snapPointBtn.addEventListener('click', snapSelectedPoint);

    renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown, true);
    window.addEventListener('keydown', onKeyDown);

    updateStepButtons();
}

function selectCable(cableId) {
    clearHandles();

    const cable = state.cableMeshes.find((mesh) => mesh.name === cableId);
    state.activeCable = cable ?? null;
    state.selectedIndex = null;

    if (!state.activeCable) {
        state.routePoints = [];
        rebuildPointSelect();
        updateOutput();
        updateSelectedInfo();
        return;
    }

    state.routePoints = (state.activeCable.userData.routePoints || []).map((arr) => new THREE.Vector3(...arr));

    if (state.routePoints.length < 2) {
        showToast('Route point belum tersedia untuk kabel ini.');
        rebuildPointSelect();
        updateOutput();
        updateSelectedInfo();
        return;
    }

    createHandles();
    state.selectedIndex = state.routePoints.length > 2 ? 1 : null;
    rebuildPointSelect();
    updateHandleColors();
    updateOutput();
    updateSelectedInfo();
    applyCableVisibility();
}

function createHandles() {
    for (let i = 0; i < state.routePoints.length; i++) {
        const locked = i === 0 || i === state.routePoints.length - 1;
        const handle = createHandle(i, locked);
        handle.position.copy(state.routePoints[i]);
        editorGroup.add(handle);
        state.handles.push(handle);
    }
}

function createHandle(index, locked) {
    const geometry = locked
        ? new THREE.BoxGeometry(0.32, 0.32, 0.32)
        : new THREE.SphereGeometry(0.25, 32, 32);

    const material = new THREE.MeshBasicMaterial({
        color: locked ? 0xffffff : 0x00d2ff,
        transparent: true,
        opacity: locked ? 0.88 : 1,
        depthTest: false,
        depthWrite: false
    });

    const handle = new THREE.Mesh(geometry, material);
    handle.name = locked ? `LOCKED_ENDPOINT_${index}` : `ROUTE_POINT_${index}`;
    handle.userData = { index, locked, isEditorHandle: true };
    handle.renderOrder = 6000;

    const haloGeometry = new THREE.TorusGeometry(locked ? 0.30 : 0.38, 0.018, 8, 48);
    const haloMaterial = new THREE.MeshBasicMaterial({
        color: locked ? 0xffffff : 0xffcc33,
        transparent: true,
        opacity: locked ? 0.68 : 0.95,
        depthTest: false,
        depthWrite: false
    });
    const halo = new THREE.Mesh(haloGeometry, haloMaterial);
    halo.name = `${handle.name}_HALO`;
    halo.renderOrder = 5999;
    handle.add(halo);

    const label = createHandleLabel(locked ? 'LOCK' : `P${index}`);
    label.position.set(0, 0.44, 0);
    handle.add(label);

    return handle;
}

function clearHandles() {
    for (const handle of state.handles) {
        disposeObject(handle);
        editorGroup.remove(handle);
    }
    state.handles = [];
}

function rebuildPointSelect() {
    ui.pointSelect.innerHTML = '';

    if (!state.routePoints.length) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'Tidak ada titik';
        ui.pointSelect.appendChild(opt);
        return;
    }

    state.routePoints.forEach((point, index) => {
        const locked = index === 0 || index === state.routePoints.length - 1;
        const opt = document.createElement('option');
        opt.value = String(index);
        opt.textContent = locked
            ? `Point ${index} — LOCKED (${fmt(point.x)}, ${fmt(point.y)}, ${fmt(point.z)})`
            : `Point ${index} — editable (${fmt(point.x)}, ${fmt(point.y)}, ${fmt(point.z)})`;
        ui.pointSelect.appendChild(opt);
    });

    if (state.selectedIndex !== null) {
        ui.pointSelect.value = String(state.selectedIndex);
    }
}

function onCanvasPointerDown(event) {
    if (!state.activeCable) return;

    updatePointer(event);
    state.raycaster.setFromCamera(state.pointer, camera);
    const hits = state.raycaster.intersectObjects(state.handles, true);

    if (!hits.length) return;

    let handle = hits[0].object;
    while (handle && handle.parent && !handle.userData.isEditorHandle) {
        handle = handle.parent;
    }
    if (!handle?.userData?.isEditorHandle) return;

    state.selectedIndex = handle.userData.index;
    ui.pointSelect.value = String(state.selectedIndex);
    updateHandleColors();
    updateSelectedInfo();
    event.preventDefault();
    event.stopPropagation();
}

function updatePointer(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    state.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    state.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function onKeyDown(event) {
    const tag = document.activeElement?.tagName?.toLowerCase();
    if (tag === 'textarea' || tag === 'input' || tag === 'select') return;

    const key = event.key.toLowerCase();
    if (key === 'a') nudgeSelected('x', -1);
    else if (key === 'd') nudgeSelected('x', 1);
    else if (key === 'w') nudgeSelected('y', 1);
    else if (key === 's') nudgeSelected('y', -1);
    else if (key === 'q') nudgeSelected('z', -1);
    else if (key === 'e') nudgeSelected('z', 1);
    else return;

    event.preventDefault();
}

function nudgeSelected(axis, sign) {
    if (!canMoveSelected()) {
        showToast('Pilih point editable, bukan LOCKED endpoint.');
        return;
    }

    const point = state.routePoints[state.selectedIndex];
    point[axis] = fmt(point[axis] + sign * state.step);

    if (state.snapEnabled) {
        const snapped = snapNearRail(point);
        point.copy(snapped);
    }

    syncSelectedHandle();
    updateCableGeometry();
    rebuildPointSelect();
    updateSelectedInfo();
    updateOutput();
}

function canMoveSelected() {
    return state.selectedIndex !== null
        && state.selectedIndex > 0
        && state.selectedIndex < state.routePoints.length - 1;
}

function syncSelectedHandle() {
    const handle = state.handles.find((h) => h.userData.index === state.selectedIndex);
    if (handle) handle.position.copy(state.routePoints[state.selectedIndex]);
}

function snapSelectedPoint() {
    if (!canMoveSelected()) {
        showToast('Pilih point editable terlebih dahulu.');
        return;
    }

    const point = state.routePoints[state.selectedIndex];
    point.copy(snapToNearestRail(point));
    syncSelectedHandle();
    updateCableGeometry();
    rebuildPointSelect();
    updateSelectedInfo();
    updateOutput();
}

function snapNearRail(point) {
    const p = point.clone();
    p.x = snapToList(p.x, SNAP.x, 0.08);
    p.y = snapToList(p.y, SNAP.y, 0.08);
    p.z = snapToList(p.z, SNAP.z, 0.06);
    p.x = fmt(p.x);
    p.y = fmt(p.y);
    p.z = fmt(p.z);
    return p;
}

function snapToNearestRail(point) {
    const p = point.clone();
    p.x = nearestInList(p.x, SNAP.x);
    p.y = nearestInList(p.y, SNAP.y);
    p.z = nearestInList(p.z, SNAP.z);
    p.x = fmt(p.x);
    p.y = fmt(p.y);
    p.z = fmt(p.z);
    return p;
}

function snapToList(value, list, threshold) {
    let best = value;
    let bestDistance = threshold;
    for (const candidate of list) {
        const distance = Math.abs(value - candidate);
        if (distance < bestDistance) {
            best = candidate;
            bestDistance = distance;
        }
    }
    return best;
}

function nearestInList(value, list) {
    return list.reduce((best, candidate) => (
        Math.abs(candidate - value) < Math.abs(best - value) ? candidate : best
    ), list[0]);
}

function addPoint() {
    if (!state.activeCable || state.routePoints.length < 2) return;

    const selected = state.selectedIndex;
    const insertAt = selected && selected > 0 && selected < state.routePoints.length - 1
        ? selected + 1
        : state.routePoints.length - 1;

    const a = state.routePoints[insertAt - 1];
    const b = state.routePoints[insertAt];
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    state.routePoints.splice(insertAt, 0, snapNearRail(mid));
    state.selectedIndex = insertAt;
    rebuildHandlesAndCable();
}

function deleteSelectedPoint() {
    if (!canMoveSelected()) {
        showToast('Endpoint LOCKED tidak bisa dihapus.');
        return;
    }

    state.routePoints.splice(state.selectedIndex, 1);
    state.selectedIndex = Math.min(state.selectedIndex, state.routePoints.length - 2);
    if (state.selectedIndex <= 0) state.selectedIndex = state.routePoints.length > 2 ? 1 : null;
    rebuildHandlesAndCable();
}

function rebuildHandlesAndCable() {
    clearHandles();
    createHandles();
    updateCableGeometry();
    rebuildPointSelect();
    updateHandleColors();
    updateSelectedInfo();
    updateOutput();
}

function updateCableGeometry() {
    if (!state.activeCable) return;

    const curve = new THREE.CatmullRomCurve3(state.routePoints, false, 'catmullrom', 0.05);
    const geometry = new THREE.TubeGeometry(
        curve,
        state.activeCable.userData.segments ?? 96,
        state.activeCable.userData.radius ?? 0.035,
        state.activeCable.userData.radialSegments ?? 10,
        false
    );

    state.activeCable.geometry.dispose();
    state.activeCable.geometry = geometry;
    state.activeCable.userData.routePoints = state.routePoints.map((point) => point.toArray());
}

function updateHandleColors() {
    for (const handle of state.handles) {
        const { index, locked } = handle.userData;
        if (locked) {
            handle.material.color.setHex(index === state.selectedIndex ? 0xffcc33 : 0xffffff);
            continue;
        }
        handle.material.color.setHex(index === state.selectedIndex ? 0xffcc33 : 0x00d2ff);
    }
}

function updateSelectedInfo() {
    if (state.selectedIndex === null || !state.routePoints[state.selectedIndex]) {
        ui.selectedInfo.innerText = 'Belum ada titik dipilih';
        return;
    }

    const p = state.routePoints[state.selectedIndex];
    const locked = state.selectedIndex === 0 || state.selectedIndex === state.routePoints.length - 1;

    ui.selectedInfo.innerText = locked
        ? `Point ${state.selectedIndex} LOCKED — (${fmt(p.x)}, ${fmt(p.y)}, ${fmt(p.z)})`
        : `Point ${state.selectedIndex} aktif — (${fmt(p.x)}, ${fmt(p.y)}, ${fmt(p.z)})`;
}

function updateStepButtons() {
    ui.stepButtons.forEach((button) => {
        button.classList.toggle('selected', Number(button.dataset.step) === state.step);
    });
}

function updateOutput() {
    if (!state.activeCable || state.routePoints.length < 2) {
        ui.output.value = '';
        return;
    }

    const middle = state.routePoints.slice(1, -1)
        .map((point) => `    [${fmt(point.x)}, ${fmt(point.y)}, ${fmt(point.z)}]`)
        .join(',\n');

    ui.output.value = `// ${state.activeCable.name}\npathPoints: [\n${middle}\n],`;
}

function copyRoute(includeEndpoints) {
    if (!state.activeCable || state.routePoints.length < 2) return;

    const list = includeEndpoints ? state.routePoints : state.routePoints.slice(1, -1);
    const points = list
        .map((point) => `    [${fmt(point.x)}, ${fmt(point.y)}, ${fmt(point.z)}]`)
        .join(',\n');

    ui.output.value = `// ${state.activeCable.name}${includeEndpoints ? ' — with endpoints' : ''}\npathPoints: [\n${points}\n],`;
    ui.output.select();

    const text = ui.output.value;
    if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(
            () => showToast('Route disalin ke clipboard.'),
            () => fallbackCopy()
        );
    } else {
        fallbackCopy();
    }
}

function fallbackCopy() {
    document.execCommand('copy');
    showToast('Route disalin.');
}

function applyCableVisibility() {
    for (const mesh of state.cableMeshes) {
        const active = mesh === state.activeCable;
        mesh.visible = state.showOnlyActive ? active : true;

        if (mesh.material) {
            mesh.material.opacity = active ? 1 : (state.showOnlyActive ? 0 : 0.18);
            mesh.material.transparent = !active || mesh.material.transparent;
            mesh.material.emissiveIntensity = active ? 0.35 : 0.02;
        }
    }

    for (const marker of state.cableEndpointMarkers ?? []) {
        marker.visible = !state.showOnlyActive || marker.userData.cableId === state.activeCable?.name;
    }

    for (const label of state.cableLabels ?? []) {
        label.visible = state.showLabels && (!state.showOnlyActive || label.userData.id === state.activeCable?.name);
    }
}

function setCameraView(view) {
    const target = new THREE.Vector3(1.9, -0.15, -0.25);

    if (view === 'front') {
        camera.position.set(1.9, 0.0, 15.5);
    } else if (view === 'right') {
        camera.position.set(12.5, 0.0, 1.4);
    } else if (view === 'top') {
        camera.position.set(1.9, 12.8, 1.1);
    } else if (view === 'vfd') {
        camera.position.set(3.0, -1.0, 6.2);
        target.set(2.65, -1.4, 0.2);
    } else if (view === 'plc') {
        camera.position.set(0.8, 2.45, 6.4);
        target.set(0.35, 2.4, -0.1);
    } else if (view === 'motor') {
        camera.position.set(7.4, -2.45, 6.5);
        target.set(7.6, -2.7, 0.35);
    }

    controls.target.copy(target);
    controls.update();
}

function animate() {
    requestAnimationFrame(animate);
    controls.update();

    // Label titik selalu menghadap kamera via Sprite, handle tetap renderOrder tinggi.
    renderer.render(scene, camera);
}

function createEditorGrid() {
    const group = new THREE.Group();
    group.name = 'Dedicated_Editor_Rail_Grid';

    const railMat = new THREE.LineBasicMaterial({ color: 0x00d2ff, transparent: true, opacity: 0.52, depthTest: false });
    const subMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.15, depthTest: false });

    const makeLine = (a, b, mat) => {
        const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
        const line = new THREE.Line(geometry, mat);
        line.renderOrder = 2000;
        group.add(line);
    };

    for (const y of SNAP.y) makeLine([-4.4, y, 1.18], [9.6, y, 1.18], railMat);
    for (const x of SNAP.x) makeLine([x, -4.7, 1.18], [x, 4.6, 1.18], railMat);

    for (let x = -4.5; x <= 9.5; x += 0.5) makeLine([x, -4.7, 1.02], [x, 4.6, 1.02], subMat);
    for (let y = -4.5; y <= 4.5; y += 0.5) makeLine([-4.4, y, 1.02], [9.6, y, 1.02], subMat);

    return group;
}

function createHandleLabel(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(0,0,0,0.70)';
    roundRect(ctx, 8, 12, 176, 42, 13);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Segoe UI, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 96, 34);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false
    }));
    sprite.scale.set(0.65, 0.22, 1);
    sprite.renderOrder = 6100;
    return sprite;
}

function showToast(message) {
    ui.toast.innerText = message;
    ui.toast.classList.add('visible');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => ui.toast.classList.remove('visible'), 1600);
}

function disposeObject(object) {
    object.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
            if (child.material.map) child.material.map.dispose();
            child.material.dispose();
        }
    });
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
}

function fmt(num) {
    return Number(num.toFixed(2));
}

// Tombol tema opsional dari halaman editor.
window.toggleEditorTheme = function toggleEditorTheme() {
    document.body.classList.toggle('light-mode');
    applyThemeToScene(scene, document.body.classList.contains('light-mode'));
};
