import * as THREE from 'three';

const SNAP = {
    x: [-3.18, 3.18, 3.58],
    y: [4.18, 0.55, -3.18, -4.18],
    z: [1.02, 1.18, 1.32, 1.55]
};

const STEP_OPTIONS = [0.05, 0.10, 0.25];

export function initCableEditor({ scene, camera, renderer, controls, cableMeshes }) {
    const state = {
        enabled: false,
        expanded: false,
        activeCable: null,
        routePoints: [],
        handles: [],
        selectedIndex: null,
        raycaster: new THREE.Raycaster(),
        pointer: new THREE.Vector2(),
        snapEnabled: true,
        gridVisible: false,
        step: 0.10
    };

    const editorGroup = new THREE.Group();
    editorGroup.name = 'Cable_Edit_Nudge_Mode_Group';
    editorGroup.visible = false;
    scene.add(editorGroup);

    const gridGroup = createCableGridHelper();
    gridGroup.visible = false;
    scene.add(gridGroup);

    const ui = createEditorPanel(cableMeshes);
    renderer.domElement.style.touchAction = 'none';

    ui.toggleBtn.addEventListener('click', () => {
        state.expanded = !state.expanded;
        ui.root.classList.toggle('expanded', state.expanded);
        ui.toggleBtn.textContent = state.expanded ? '−' : '+';
    });

    ui.enableBtn.addEventListener('click', () => {
        state.enabled = !state.enabled;
        editorGroup.visible = state.enabled;
        gridGroup.visible = state.enabled && state.gridVisible;
        ui.enableBtn.textContent = state.enabled ? 'Disable Edit' : 'Enable Edit';
        ui.root.classList.toggle('active', state.enabled);
        if (state.enabled) {
            selectCable(ui.select.value);
        } else {
            clearHandles();
            state.activeCable = null;
            state.selectedIndex = null;
            ui.output.value = '';
            updateSelectedInfo();
        }
    });

    ui.select.addEventListener('change', () => {
        if (state.enabled) selectCable(ui.select.value);
    });

    ui.pointSelect.addEventListener('change', () => {
        const value = Number(ui.pointSelect.value);
        if (!Number.isFinite(value)) return;
        state.selectedIndex = value;
        updateHandleColors();
        if (ui.pointSelect) ui.pointSelect.value = String(state.selectedIndex);
        updateSelectedInfo();
        updateOutput();
    });

    ui.snap.addEventListener('change', () => {
        state.snapEnabled = ui.snap.checked;
    });

    ui.grid.addEventListener('change', () => {
        state.gridVisible = ui.grid.checked;
        gridGroup.visible = state.enabled && state.gridVisible;
    });

    ui.stepButtons.forEach((button) => {
        button.addEventListener('click', () => {
            state.step = Number(button.dataset.step);
            updateStepButtons();
        });
    });

    ui.moveButtons.forEach((button) => {
        button.addEventListener('click', () => {
            const axis = button.dataset.axis;
            const sign = Number(button.dataset.sign);
            nudgeSelected(axis, sign);
        });
    });

    ui.addPointBtn.addEventListener('click', () => addPoint());
    ui.deletePointBtn.addEventListener('click', () => deleteSelectedPoint());
    ui.resetBtn.addEventListener('click', () => selectCable(ui.select.value));
    ui.copyBtn.addEventListener('click', () => copyCurrentPath());
    ui.snapSelectedBtn.addEventListener('click', () => snapSelectedPoint());
    ui.copyAllBtn.addEventListener('click', () => copyCurrentPath(true));

    renderer.domElement.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);

    updateStepButtons();
    updateSelectedInfo();

    function selectCable(cableId) {
        const cable = cableMeshes.find((mesh) => mesh.name === cableId);
        state.activeCable = cable ?? null;
        state.selectedIndex = null;
        clearHandles();

        if (!state.activeCable) {
            ui.output.value = '';
            updateSelectedInfo();
            return;
        }

        state.routePoints = (state.activeCable.userData.routePoints || []).map((p) => new THREE.Vector3(...p));
        if (state.routePoints.length < 2) {
            ui.output.value = '// Route point tidak ditemukan. Kemungkinan routePoints belum tersimpan dari renderer.';
            rebuildPointSelect();
            updateSelectedInfo();
            return;
        }

        createHandles();
        // Pilih titik tengah pertama agar tombol nudge langsung bisa dipakai.
        state.selectedIndex = state.routePoints.length > 2 ? 1 : null;
        rebuildPointSelect();
        updateHandleColors();
        updateOutput();
        updateSelectedInfo();
    }

    function createHandles() {
        for (let i = 0; i < state.routePoints.length; i++) {
            const isEndpoint = i === 0 || i === state.routePoints.length - 1;

            const geometry = isEndpoint
                ? new THREE.BoxGeometry(0.30, 0.30, 0.30)
                : new THREE.SphereGeometry(0.24, 28, 28);

            const material = new THREE.MeshBasicMaterial({
                color: isEndpoint ? 0xffffff : 0x00d2ff,
                transparent: true,
                opacity: isEndpoint ? 0.85 : 1.0,
                depthTest: false,
                depthWrite: false
            });

            const handle = new THREE.Mesh(geometry, material);
            handle.name = isEndpoint ? `LOCKED_ENDPOINT_${i}` : `ROUTE_POINT_${i}`;
            handle.position.copy(state.routePoints[i]);
            handle.userData = { index: i, locked: isEndpoint, isCableEditorHandle: true };
            handle.renderOrder = 5000;

            const haloGeometry = new THREE.TorusGeometry(isEndpoint ? 0.26 : 0.34, 0.018, 8, 40);
            const haloMaterial = new THREE.MeshBasicMaterial({
                color: isEndpoint ? 0xffffff : 0xffcc33,
                transparent: true,
                opacity: isEndpoint ? 0.72 : 0.95,
                depthTest: false,
                depthWrite: false
            });
            const halo = new THREE.Mesh(haloGeometry, haloMaterial);
            halo.name = `${handle.name}_HALO`;
            halo.renderOrder = 4999;
            handle.add(halo);

            const label = createHandleLabel(i, isEndpoint ? 'LOCK' : `P${i}`);
            label.position.set(0, 0.36, 0);
            handle.add(label);

            state.handles.push(handle);
            editorGroup.add(handle);
        }
    }

    function clearHandles() {
        for (const handle of state.handles) {
            disposeObject(handle);
            editorGroup.remove(handle);
        }
        state.handles = [];
        state.selectedIndex = null;
        if (typeof rebuildPointSelect === 'function') rebuildPointSelect();
    }

    function onPointerDown(event) {
        if (!state.enabled || !state.activeCable) return;

        updatePointer(event);
        state.raycaster.setFromCamera(state.pointer, camera);
        const hits = state.raycaster.intersectObjects(state.handles, true);
        if (!hits.length) return;

        let handle = hits[0].object;
        while (handle && handle.parent && !handle.userData.isCableEditorHandle) {
            handle = handle.parent;
        }
        if (!handle?.userData?.isCableEditorHandle) return;

        state.selectedIndex = handle.userData.index;
        updateHandleColors();
        updateSelectedInfo();
        updateOutput();

        // Hanya cegah OrbitControls saat klik titik editor.
        event.preventDefault();
        event.stopPropagation();
    }

    function onKeyDown(event) {
        if (!state.enabled || !state.activeCable || state.selectedIndex === null) return;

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

    function updatePointer(event) {
        const rect = renderer.domElement.getBoundingClientRect();
        state.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        state.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    }

    function nudgeSelected(axis, sign) {
        if (!canMoveSelected()) return;

        const point = state.routePoints[state.selectedIndex];
        point[axis] += sign * state.step;
        point.x = fmt(point.x);
        point.y = fmt(point.y);
        point.z = fmt(point.z);

        if (state.snapEnabled) {
            // Nudge tetap halus. Snap hanya mengunci ketika sudah dekat rail/duct.
            const snapped = snapPoint(point, true);
            point.copy(snapped);
        }

        syncHandleFromPoint(state.selectedIndex);
        updateCableGeometry();
        updateHandleColors();
        updateSelectedInfo();
        updateOutput();
    }

    function snapSelectedPoint() {
        if (!canMoveSelected()) return;
        const point = state.routePoints[state.selectedIndex];
        point.copy(snapPoint(point, false));
        syncHandleFromPoint(state.selectedIndex);
        updateCableGeometry();
        updateSelectedInfo();
        updateOutput();
    }

    function canMoveSelected() {
        if (state.selectedIndex === null) return false;
        if (state.selectedIndex <= 0 || state.selectedIndex >= state.routePoints.length - 1) return false;
        return true;
    }

    function snapPoint(point, thresholdOnly = true) {
        const snapped = point.clone();

        if (thresholdOnly) {
            snapped.x = snapToList(snapped.x, SNAP.x, 0.10);
            snapped.y = snapToList(snapped.y, SNAP.y, 0.10);
            snapped.z = snapToList(snapped.z, SNAP.z, 0.08);
        } else {
            snapped.x = nearestInList(snapped.x, SNAP.x);
            snapped.y = nearestInList(snapped.y, SNAP.y);
            snapped.z = nearestInList(snapped.z, SNAP.z);
        }

        snapped.x = fmt(snapped.x);
        snapped.y = fmt(snapped.y);
        snapped.z = fmt(snapped.z);
        return snapped;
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

    function syncHandleFromPoint(index) {
        const handle = state.handles.find((h) => h.userData.index === index);
        if (handle) handle.position.copy(state.routePoints[index]);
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
        state.activeCable.userData.routePoints = state.routePoints.map((p) => p.toArray());
    }

    function addPoint() {
        if (!state.enabled || !state.activeCable || state.routePoints.length < 2) return;

        const selectedIndex = state.selectedIndex;
        const insertAt = selectedIndex && selectedIndex > 0 && selectedIndex < state.routePoints.length - 1
            ? selectedIndex + 1
            : state.routePoints.length - 1;

        const a = state.routePoints[insertAt - 1];
        const b = state.routePoints[insertAt];
        const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
        state.routePoints.splice(insertAt, 0, snapPoint(mid, true));
        state.selectedIndex = insertAt;
        rebuildHandlesAndCable();
    }

    function deleteSelectedPoint() {
        if (!canMoveSelected()) return;
        state.routePoints.splice(state.selectedIndex, 1);
        state.selectedIndex = Math.min(state.selectedIndex, state.routePoints.length - 2);
        if (state.selectedIndex <= 0) state.selectedIndex = state.routePoints.length > 2 ? 1 : null;
        rebuildHandlesAndCable();
    }

    function rebuildHandlesAndCable() {
        clearHandles();
        createHandles();
        rebuildPointSelect();
        updateCableGeometry();
        updateHandleColors();
        updateSelectedInfo();
        updateOutput();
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

    function updateStepButtons() {
        ui.stepButtons.forEach((button) => {
            button.classList.toggle('selected', Number(button.dataset.step) === state.step);
        });
    }

    function rebuildPointSelect() {
        if (!ui.pointSelect) return;
        ui.pointSelect.innerHTML = '';

        if (!state.routePoints.length) {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = 'Tidak ada titik';
            ui.pointSelect.appendChild(option);
            return;
        }

        for (let i = 0; i < state.routePoints.length; i++) {
            const option = document.createElement('option');
            option.value = String(i);
            const locked = i === 0 || i === state.routePoints.length - 1;
            option.textContent = locked ? `Point ${i} (LOCKED)` : `Point ${i} (bisa digeser)`;
            ui.pointSelect.appendChild(option);
        }

        if (state.selectedIndex !== null) {
            ui.pointSelect.value = String(state.selectedIndex);
        }
    }

    function updateSelectedInfo() {
        const point = state.selectedIndex !== null ? state.routePoints[state.selectedIndex] : null;
        const locked = state.selectedIndex === 0 || state.selectedIndex === state.routePoints.length - 1;

        if (!point) {
            ui.selectedInfo.textContent = 'Belum ada titik dipilih';
            return;
        }

        ui.selectedInfo.textContent = locked
            ? `Point ${state.selectedIndex} terkunci (${fmt(point.x)}, ${fmt(point.y)}, ${fmt(point.z)})`
            : `Point ${state.selectedIndex} aktif (${fmt(point.x)}, ${fmt(point.y)}, ${fmt(point.z)})`;
    }

    function updateOutput() {
        if (!state.activeCable) return;
        const middle = state.routePoints.slice(1, -1).map((p) => `[${fmt(p.x)}, ${fmt(p.y)}, ${fmt(p.z)}]`);
        ui.output.value = `// ${state.activeCable.name}\npathPoints: [\n    ${middle.join(',\n    ')}\n],`;
    }

    function copyCurrentPath(includeEndpoints = false) {
        if (!state.activeCable) return;
        const list = includeEndpoints ? state.routePoints : state.routePoints.slice(1, -1);
        const points = list.map((p) => `[${fmt(p.x)}, ${fmt(p.y)}, ${fmt(p.z)}]`);
        const suffix = includeEndpoints ? ' // termasuk endpoint untuk referensi' : '';
        ui.output.value = `// ${state.activeCable.name}${suffix}\npathPoints: [\n    ${points.join(',\n    ')}\n],`;

        ui.output.select();
        const text = ui.output.value;
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(text).catch(() => document.execCommand('copy'));
        } else {
            document.execCommand('copy');
        }
    }

    function fmt(num) {
        return Number(num.toFixed(2));
    }
}

function createEditorPanel(cableMeshes) {
    const root = document.createElement('div');
    root.id = 'cable-editor-panel';
    root.innerHTML = `
        <div class="cable-editor-header">
            <div>
                <strong>Cable Editor</strong>
                <small>Nudge Mode</small>
            </div>
            <button id="cableEditorToggle" title="Buka/tutup panel">+</button>
        </div>
        <div class="cable-editor-body">
            <button id="cableEditEnable" class="primary-btn">Enable Edit</button>

            <label>Kabel</label>
            <select id="cableEditSelect"></select>

            <div id="cableSelectedInfo" class="selected-info">Belum ada titik dipilih</div>

            <label>Pilih titik</label>
            <select id="cablePointSelect"></select>

            <div class="section-label">Step gerak</div>
            <div class="cable-editor-row step-row">
                ${STEP_OPTIONS.map((step) => `<button class="step-btn" data-step="${step}">${step}</button>`).join('')}
            </div>

            <div class="section-label">Move selected point</div>
            <div class="nudge-grid">
                <button data-axis="x" data-sign="-1">X−</button>
                <button data-axis="x" data-sign="1">X+</button>
                <button data-axis="y" data-sign="1">Y+</button>
                <button data-axis="y" data-sign="-1">Y−</button>
                <button data-axis="z" data-sign="-1">Z−</button>
                <button data-axis="z" data-sign="1">Z+</button>
            </div>

            <div class="cable-editor-row">
                <label><input type="checkbox" id="cableEditSnap" checked> Snap dekat rail</label>
                <label><input type="checkbox" id="cableEditGrid"> Grid</label>
            </div>

            <div class="cable-editor-row buttons">
                <button id="cableEditSnapSelected">Snap Point</button>
                <button id="cableEditAdd">Add Point</button>
                <button id="cableEditDelete">Delete Point</button>
                <button id="cableEditReset">Reset</button>
                <button id="cableEditCopy">Copy Route</button>
                <button id="cableEditCopyAll">Copy All</button>
            </div>

            <div class="cable-editor-help">
                Klik titik biru/putih untuk memilih. Titik putih terkunci. Geser titik biru dengan tombol X/Y/Z atau keyboard A-D, W-S, Q-E.
            </div>

            <textarea id="cableEditOutput" spellcheck="false" placeholder="pathPoints akan tampil di sini"></textarea>
        </div>
    `;
    document.body.appendChild(root);

    const style = document.createElement('style');
    style.textContent = `
        #cable-editor-panel {
            position: absolute;
            left: 18px;
            bottom: 38px;
            width: 220px;
            z-index: 20;
            color: var(--text-color, #fff);
            background: rgba(13,17,23,0.92);
            border: 1px solid rgba(255,255,255,0.14);
            border-radius: 10px;
            backdrop-filter: blur(8px);
            overflow: hidden;
            box-shadow: 0 12px 26px rgba(0,0,0,0.35);
        }
        #cable-editor-panel.expanded { width: 405px; }
        #cable-editor-panel .cable-editor-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 9px 11px;
            border-bottom: 1px solid rgba(255,255,255,0.12);
        }
        #cable-editor-panel small { display:block; opacity:.72; font-size:11px; margin-top:2px; }
        #cable-editor-panel .cable-editor-body { display:none; padding: 10px 12px 12px; }
        #cable-editor-panel.expanded .cable-editor-body { display:block; }
        #cable-editor-panel.active .cable-editor-header { border-color: rgba(0,210,255,.45); }
        #cable-editor-panel label, #cable-editor-panel .section-label { font-size: 12px; opacity: .86; margin-top: 8px; display:block; }
        #cable-editor-panel select, #cable-editor-panel textarea {
            width: 100%;
            box-sizing: border-box;
            margin-top: 5px;
            background: rgba(255,255,255,0.08);
            color: var(--text-color, #fff);
            border: 1px solid rgba(255,255,255,0.16);
            border-radius: 7px;
            padding: 7px;
        }
        #cable-editor-panel option { color:#111; }
        #cable-editor-panel textarea {
            height: 96px;
            font-family: Consolas, monospace;
            font-size: 11px;
            resize: vertical;
        }
        #cable-editor-panel button {
            border: 1px solid rgba(255,255,255,0.16);
            background: rgba(0,210,255,0.16);
            color: var(--text-color, #fff);
            border-radius: 7px;
            padding: 7px 9px;
            cursor: pointer;
            font-weight: 600;
        }
        #cable-editor-panel button:hover { border-color:#00d2ff; }
        #cable-editor-panel button.selected {
            background: rgba(255,204,51,0.25);
            border-color: #ffcc33;
        }
        #cable-editor-panel .primary-btn {
            width: 100%;
            margin-bottom: 9px;
            background: rgba(56,239,125,0.16);
        }
        #cable-editor-panel .selected-info {
            margin: 8px 0;
            padding: 7px;
            border-radius: 7px;
            background: rgba(255,255,255,.07);
            font-size: 12px;
            opacity: .9;
        }
        #cable-editor-panel .cable-editor-row {
            display:flex;
            gap:8px;
            flex-wrap:wrap;
            align-items:center;
            margin:8px 0;
        }
        #cable-editor-panel .step-row button { flex: 1; }
        #cable-editor-panel .nudge-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 7px;
            margin: 7px 0 9px;
        }
        #cable-editor-panel .nudge-grid button {
            padding: 10px 0;
            font-size: 14px;
        }
        #cable-editor-panel .buttons button { flex: 1 1 30%; font-size: 11px; padding: 7px 6px; }
        #cable-editor-panel .cable-editor-help {
            font-size: 11px;
            line-height: 1.35;
            opacity: .78;
            border: 1px dashed rgba(255,255,255,.18);
            border-radius: 7px;
            padding: 7px;
            margin: 8px 0;
        }
    `;
    document.head.appendChild(style);

    const select = root.querySelector('#cableEditSelect');
    for (const mesh of cableMeshes) {
        const option = document.createElement('option');
        option.value = mesh.name;
        option.textContent = `${mesh.userData.label || mesh.name} — ${mesh.name}`;
        select.appendChild(option);
    }

    return {
        root,
        toggleBtn: root.querySelector('#cableEditorToggle'),
        enableBtn: root.querySelector('#cableEditEnable'),
        select,
        selectedInfo: root.querySelector('#cableSelectedInfo'),
        pointSelect: root.querySelector('#cablePointSelect'),
        snap: root.querySelector('#cableEditSnap'),
        grid: root.querySelector('#cableEditGrid'),
        stepButtons: Array.from(root.querySelectorAll('.step-btn')),
        moveButtons: Array.from(root.querySelectorAll('.nudge-grid button')),
        addPointBtn: root.querySelector('#cableEditAdd'),
        deletePointBtn: root.querySelector('#cableEditDelete'),
        resetBtn: root.querySelector('#cableEditReset'),
        copyBtn: root.querySelector('#cableEditCopy'),
        copyAllBtn: root.querySelector('#cableEditCopyAll'),
        snapSelectedBtn: root.querySelector('#cableEditSnapSelected'),
        output: root.querySelector('#cableEditOutput')
    };
}

function createHandleLabel(index, text) {
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    roundRect(ctx, 10, 12, 172, 40, 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Segoe UI, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 96, 33);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.name = `POINT_LABEL_${index}`;
    sprite.scale.set(0.62, 0.21, 1);
    sprite.renderOrder = 5100;
    return sprite;
}

function createCableGridHelper() {
    const group = new THREE.Group();
    group.name = 'Cable_Edit_Rail_Grid_Helper';

    const materialRail = new THREE.LineBasicMaterial({ color: 0x00d2ff, transparent: true, opacity: 0.55, depthTest: false });
    const materialSub = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthTest: false });

    const makeLine = (a, b, material = materialSub) => {
        const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
        const line = new THREE.Line(geometry, material);
        line.renderOrder = 2500;
        group.add(line);
    };

    for (const y of SNAP.y) {
        makeLine([-4.2, y, 1.18], [9.4, y, 1.18], materialRail);
    }
    for (const x of SNAP.x) {
        makeLine([x, -4.7, 1.18], [x, 4.5, 1.18], materialRail);
    }
    for (let x = -4; x <= 9.5; x += 0.5) {
        makeLine([x, -4.6, 1.02], [x, 4.5, 1.02], materialSub);
    }
    for (let y = -4.5; y <= 4.5; y += 0.5) {
        makeLine([-4.2, y, 1.02], [9.4, y, 1.02], materialSub);
    }
    return group;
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
