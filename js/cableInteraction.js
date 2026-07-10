import * as THREE from 'three';
import { CABLE_CATEGORIES } from './cableRegistry.js';

const VISUAL_MODE = {
    NORMAL: 'normal',
    DIMMED: 'dimmed',
    HOVER: 'hover',
    SELECTED: 'selected'
};

export function initCableInteraction({
    scene,
    camera,
    renderer,
    cableMeshes,
    cableLabels = [],
    cableEndpointMarkers = []
}) {
    if (!renderer || !camera || !Array.isArray(cableMeshes)) return;

    const state = {
        activeFilter: 'ALL',
        hoveredCable: null,
        selectedCable: null,
        mouse: new THREE.Vector2(),
        raycaster: new THREE.Raycaster(),
        pointer: { x: 0, y: 0 }
    };

    prepareCableVisualState(cableMeshes, cableLabels, cableEndpointMarkers);
    injectCableInteractionStyles();

    const tooltip = createTooltipElement();
    const detailPanel = createCableDetailPanel();
    const filterPanel = createCableFilterPanel({
        cableMeshes,
        onFilterChange: (category) => {
            state.activeFilter = category;
            if (state.selectedCable && !isCableAllowedByFilter(state.selectedCable, category)) {
                state.selectedCable = null;
                updateCableDetail(detailPanel, null);
            }
            applyCableVisibility(state, cableMeshes, cableLabels, cableEndpointMarkers);
            updateCableVisuals(state, cableMeshes, cableLabels, cableEndpointMarkers);
        },
        onResetTrace: () => {
            state.selectedCable = null;
            updateCableDetail(detailPanel, null);
            updateCableVisuals(state, cableMeshes, cableLabels, cableEndpointMarkers);
        }
    });

    attachPanelToLegend(filterPanel, detailPanel);
    updateCableDetail(detailPanel, null);
    applyCableVisibility(state, cableMeshes, cableLabels, cableEndpointMarkers);
    updateCableVisuals(state, cableMeshes, cableLabels, cableEndpointMarkers);

    renderer.domElement.addEventListener('pointermove', (event) => {
        state.pointer.x = event.clientX;
        state.pointer.y = event.clientY;

        updateMousePosition(event, renderer.domElement, state.mouse);
        state.raycaster.setFromCamera(state.mouse, camera);

        const visibleCables = cableMeshes.filter((mesh) => mesh.visible);
        const intersects = state.raycaster.intersectObjects(visibleCables, false);
        const cable = intersects.length > 0 ? intersects[0].object : null;

        if (state.hoveredCable !== cable) {
            state.hoveredCable = cable;
            updateCableVisuals(state, cableMeshes, cableLabels, cableEndpointMarkers);
        }

        if (cable) {
            renderer.domElement.style.cursor = 'pointer';
            updateTooltip(tooltip, cable, event.clientX, event.clientY);
        } else {
            renderer.domElement.style.cursor = 'default';
            hideTooltip(tooltip);
        }
    });

    renderer.domElement.addEventListener('pointerleave', () => {
        state.hoveredCable = null;
        renderer.domElement.style.cursor = 'default';
        hideTooltip(tooltip);
        updateCableVisuals(state, cableMeshes, cableLabels, cableEndpointMarkers);
    });

    renderer.domElement.addEventListener('click', () => {
        if (state.hoveredCable) {
            state.selectedCable = state.selectedCable === state.hoveredCable ? null : state.hoveredCable;
        } else {
            state.selectedCable = null;
        }

        updateCableDetail(detailPanel, state.selectedCable);
        updateCableVisuals(state, cableMeshes, cableLabels, cableEndpointMarkers);
    });

    const footer = document.getElementById('info-footer');
    if (footer) {
        footer.innerText = 'Klik kiri: Putar | Klik kanan: Geser | Scroll: Zoom | Hover kabel: Info | Klik kabel: Trace';
    }

    // scene dipakai sebagai sinyal bahwa fitur ini memang aktif di layer 3D.
    scene.userData.cableInteractionReady = true;
}

function prepareCableVisualState(cableMeshes, cableLabels, cableEndpointMarkers) {
    for (const mesh of cableMeshes) {
        if (!mesh.material) continue;
        mesh.userData.originalVisual = {
            color: mesh.material.color?.getHex?.() ?? 0xffffff,
            emissive: mesh.material.emissive?.getHex?.() ?? 0x000000,
            emissiveIntensity: mesh.material.emissiveIntensity ?? 0,
            opacity: mesh.material.opacity ?? 1,
            transparent: mesh.material.transparent ?? false,
            visible: mesh.visible
        };
    }

    for (const label of cableLabels) {
        label.userData.originalVisible = label.visible;
        if (label.material) {
            label.userData.originalOpacity = label.material.opacity ?? 1;
        }
    }

    for (const marker of cableEndpointMarkers) {
        marker.userData.originalVisible = marker.visible;
        if (marker.material) {
            marker.userData.originalOpacity = marker.material.opacity ?? 1;
            marker.userData.originalEmissiveIntensity = marker.material.emissiveIntensity ?? 0;
        }
    }
}

function updateMousePosition(event, domElement, mouse) {
    const rect = domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function isCableAllowedByFilter(cable, category) {
    return category === 'ALL' || cable.userData.category === category;
}

function applyCableVisibility(state, cableMeshes, cableLabels, cableEndpointMarkers) {
    for (const mesh of cableMeshes) {
        mesh.visible = isCableAllowedByFilter(mesh, state.activeFilter);
    }

    for (const label of cableLabels) {
        label.visible = false;
    }

    for (const marker of cableEndpointMarkers) {
        marker.visible = false;
    }
}

function isCableDataAllowedByFilter(data, category) {
    return category === 'ALL' || data.category === category;
}

function updateCableVisuals(state, cableMeshes, cableLabels, cableEndpointMarkers) {
    const hasSelection = Boolean(state.selectedCable);

    for (const mesh of cableMeshes) {
        if (!mesh.visible) continue;

        if (state.selectedCable === mesh) {
            setCableVisualMode(mesh, VISUAL_MODE.SELECTED);
        } else if (state.hoveredCable === mesh) {
            setCableVisualMode(mesh, VISUAL_MODE.HOVER);
        } else if (hasSelection) {
            setCableVisualMode(mesh, VISUAL_MODE.DIMMED);
        } else {
            setCableVisualMode(mesh, VISUAL_MODE.NORMAL);
        }
    }

    updateRelatedObjectVisuals(state, cableLabels, cableEndpointMarkers);
}

function setCableVisualMode(mesh, mode) {
    const mat = mesh.material;
    if (!mat) return;

    const original = mesh.userData.originalVisual ?? {};
    const category = CABLE_CATEGORIES[mesh.userData.category];
    const highlightColor = category?.highlightColor ?? mesh.userData.color ?? 0xffffff;

    mat.transparent = true;

    if (mode === VISUAL_MODE.NORMAL) {
        mat.color.setHex(original.color ?? mesh.userData.color ?? 0xffffff);
        mat.emissive.setHex(original.emissive ?? 0x000000);
        mat.emissiveIntensity = original.emissiveIntensity ?? 0.05;
        mat.opacity = original.opacity ?? 1;
    }

    if (mode === VISUAL_MODE.DIMMED) {
        mat.color.setHex(original.color ?? mesh.userData.color ?? 0xffffff);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        mat.opacity = 0.14;
    }

    if (mode === VISUAL_MODE.HOVER) {
        mat.color.setHex(original.color ?? mesh.userData.color ?? 0xffffff);
        mat.emissive.setHex(highlightColor);
        mat.emissiveIntensity = 0.75;
        mat.opacity = 1;
    }

    if (mode === VISUAL_MODE.SELECTED) {
        mat.color.setHex(mesh.userData.color ?? original.color ?? 0xffffff);
        mat.emissive.setHex(highlightColor);
        mat.emissiveIntensity = 1.35;
        mat.opacity = 1;
    }

    mat.needsUpdate = true;
}

function updateRelatedObjectVisuals(state, cableLabels, cableEndpointMarkers) {
    const selectedId = state.selectedCable?.userData?.id ?? null;
    const hoveredId = state.hoveredCable?.userData?.id ?? null;
    const hasSelection = Boolean(selectedId);

    for (const label of cableLabels) {
        const id = label.userData.id;
        const isActive = id === selectedId || id === hoveredId;
        const allowed = isCableDataAllowedByFilter(label.userData, state.activeFilter);

        if (!allowed) {
            label.visible = false;
            continue;
        }

        if (hasSelection) {
            label.visible = id === selectedId;
            setSpriteOpacity(label, id === selectedId ? 1 : 0.18);
        } else {
            label.visible = isActive;
            setSpriteOpacity(label, isActive ? 1 : 0.82);
        }
    }

    for (const marker of cableEndpointMarkers) {
        const id = marker.userData.cableId;
        const isActive = id === selectedId || id === hoveredId;
        const allowed = isCableDataAllowedByFilter(marker.userData, state.activeFilter);

        if (!allowed) {
            marker.visible = false;
            continue;
        }

        marker.visible = isActive;
        if (marker.material) {
            marker.material.opacity = hasSelection && !isActive ? 0.10 : marker.userData.originalOpacity ?? 0.88;
            marker.material.emissiveIntensity = isActive ? 0.85 : marker.userData.originalEmissiveIntensity ?? 0.25;
            marker.material.needsUpdate = true;
        }
    }
}

function setSpriteOpacity(sprite, opacity) {
    if (!sprite.material) return;
    sprite.material.opacity = opacity;
    sprite.material.needsUpdate = true;
}

function createTooltipElement() {
    let tooltip = document.getElementById('cable-tooltip');
    if (tooltip) return tooltip;

    tooltip = document.createElement('div');
    tooltip.id = 'cable-tooltip';
    document.body.appendChild(tooltip);
    return tooltip;
}

function updateTooltip(tooltip, cable, x, y) {
    const data = cable.userData;
    const category = CABLE_CATEGORIES[data.category];
    const statusLabel = data.status ?? 'active';
    const fromText = data.fromMarker
        ? `${data.fromComponent ?? 'source'} / ${data.fromMarker}`
        : data.fromPoint
            ? `External Source ${formatPoint(data.fromPoint)}`
            : '-';
    const toText = data.toMarker
        ? `${data.toComponent ?? 'target'} / ${data.toMarker}`
        : data.toPoint
            ? `External Target ${formatPoint(data.toPoint)}`
            : '-';

    tooltip.innerHTML = `
        <div class="tooltip-title">${category?.icon ?? ''} ${data.label ?? data.id}</div>
        <div class="tooltip-row"><b>Kategori</b><span>${category?.label ?? data.category}</span></div>
        <div class="tooltip-row"><b>Dari</b><span>${fromText}</span></div>
        <div class="tooltip-row"><b>Ke</b><span>${toText}</span></div>
        <div class="tooltip-row"><b>Status</b><span>${statusLabel}</span></div>
        <div class="tooltip-desc">${data.description ?? ''}</div>
        <div class="tooltip-hint">Klik kabel untuk trace jalur ini.</div>
    `;

    tooltip.style.display = 'block';
    tooltip.style.left = `${x + 16}px`;
    tooltip.style.top = `${y + 16}px`;
}

function hideTooltip(tooltip) {
    tooltip.style.display = 'none';
}

function createCableDetailPanel() {
    let panel = document.getElementById('cable-detail-panel');
    if (panel) return panel;

    panel = document.createElement('div');
    panel.id = 'cable-detail-panel';
    return panel;
}

function updateCableDetail(panel, cable) {
    if (!panel) return;

    if (!cable) {
        panel.innerHTML = `
            <div class="cable-detail-title">Trace Kabel</div>
            <div class="cable-detail-empty">Klik salah satu kabel untuk menampilkan asal, tujuan, fungsi, dan status jalurnya.</div>
        `;
        return;
    }

    const data = cable.userData;
    const category = CABLE_CATEGORIES[data.category];
    const fromText = data.fromMarker
        ? `${data.fromComponent ?? 'source'} / ${data.fromMarker}`
        : data.fromPoint
            ? `External Source ${formatPoint(data.fromPoint)}`
            : '-';
    const toText = data.toMarker
        ? `${data.toComponent ?? 'target'} / ${data.toMarker}`
        : data.toPoint
            ? `External Target ${formatPoint(data.toPoint)}`
            : '-';

    panel.innerHTML = `
        <div class="cable-detail-title">${category?.icon ?? ''} ${data.label ?? data.id}</div>
        <div class="cable-detail-row"><b>ID</b><span>${data.id}</span></div>
        <div class="cable-detail-row"><b>Kategori</b><span>${category?.label ?? data.category}</span></div>
        <div class="cable-detail-row"><b>Dari</b><span>${fromText}</span></div>
        <div class="cable-detail-row"><b>Ke</b><span>${toText}</span></div>
        <div class="cable-detail-row"><b>Status</b><span>${data.status ?? 'active'}</span></div>
        <div class="cable-detail-desc">${data.description ?? ''}</div>
    `;
}

function createCableFilterPanel({ cableMeshes, onFilterChange, onResetTrace }) {
    let panel = document.getElementById('cable-filter-panel');
    if (panel) panel.remove();

    panel = document.createElement('div');
    panel.id = 'cable-filter-panel';

    const categoriesUsed = [...new Set(cableMeshes.map((mesh) => mesh.userData.category))];
    const buttons = [
        { key: 'ALL', label: 'All' },
        ...categoriesUsed.map((key) => ({ key, label: CABLE_CATEGORIES[key]?.label ?? key }))
    ];

    const title = document.createElement('div');
    title.className = 'filter-title';
    title.textContent = 'Filter Jalur';
    panel.appendChild(title);

    const buttonWrap = document.createElement('div');
    buttonWrap.className = 'filter-buttons';

    for (const item of buttons) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `filter-btn ${item.key === 'ALL' ? 'active' : ''}`;
        button.dataset.category = item.key;
        button.textContent = item.label;
        button.addEventListener('click', () => {
            buttonWrap.querySelectorAll('.filter-btn').forEach((btn) => btn.classList.remove('active'));
            button.classList.add('active');
            onFilterChange(item.key);
        });
        buttonWrap.appendChild(button);
    }

    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'trace-reset-btn';
    reset.textContent = 'Reset Trace';
    reset.addEventListener('click', onResetTrace);

    panel.appendChild(buttonWrap);
    panel.appendChild(reset);
    return panel;
}

function attachPanelToLegend(filterPanel, detailPanel) {
    const legend = document.getElementById('cable-legend');
    if (!legend) {
        document.body.appendChild(filterPanel);
        document.body.appendChild(detailPanel);
        return;
    }

    const note = legend.querySelector('.legend-note');
    if (note) {
        note.textContent = 'Label kabel disembunyikan secara default agar tampilan lebih bersih. Label, marker, dan detail kabel hanya muncul saat kabel di-hover atau dipilih.';
    }

    const panelBody = legend.querySelector('.panel-body') || legend;
    panelBody.appendChild(filterPanel);
    panelBody.appendChild(detailPanel);
}

function injectCableInteractionStyles() {
    if (document.getElementById('cable-interaction-style')) return;

    const style = document.createElement('style');
    style.id = 'cable-interaction-style';
    style.textContent = `
        #cable-tooltip {
            position: fixed;
            display: none;
            z-index: 50;
            max-width: 310px;
            padding: 12px 14px;
            color: var(--text-color);
            background: rgba(12, 18, 24, 0.93);
            border: 1px solid var(--accent-color);
            border-radius: 8px;
            box-shadow: 0 8px 24px rgba(0,0,0,0.35);
            font-size: 12px;
            pointer-events: none;
            backdrop-filter: blur(8px);
        }

        body.light-mode #cable-tooltip {
            background: rgba(255, 255, 255, 0.96);
            color: #222;
        }

        .tooltip-title,
        .cable-detail-title,
        .filter-title {
            font-weight: 700;
            margin-bottom: 8px;
            color: var(--accent-color);
        }

        .tooltip-row,
        .cable-detail-row {
            display: grid;
            grid-template-columns: 72px 1fr;
            gap: 8px;
            margin: 4px 0;
        }

        .tooltip-row span,
        .cable-detail-row span {
            word-break: break-word;
        }

        .tooltip-desc,
        .cable-detail-desc,
        .cable-detail-empty {
            margin-top: 8px;
            opacity: 0.82;
            line-height: 1.35;
        }

        .tooltip-hint {
            margin-top: 8px;
            opacity: 0.64;
            font-style: italic;
        }

        #cable-filter-panel {
            margin-top: 12px;
            padding-top: 10px;
            border-top: 1px solid var(--border-color);
        }

        .filter-buttons {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            margin-top: 8px;
        }

        .filter-btn,
        .trace-reset-btn {
            border: 1px solid var(--border-color);
            color: var(--text-color);
            background: rgba(128, 128, 128, 0.12);
            border-radius: 999px;
            padding: 5px 9px;
            cursor: pointer;
            font-size: 11px;
            transition: 0.18s ease;
        }

        .filter-btn:hover,
        .trace-reset-btn:hover,
        .filter-btn.active {
            border-color: var(--accent-color);
            box-shadow: 0 0 8px rgba(0,210,255,0.25);
            color: var(--accent-color);
        }

        .trace-reset-btn {
            width: 100%;
            margin-top: 10px;
            border-radius: 6px;
        }

        #cable-detail-panel {
            margin-top: 12px;
            padding: 10px;
            border: 1px solid var(--border-color);
            border-radius: 8px;
            background: rgba(128, 128, 128, 0.10);
            font-size: 11px;
        }
    `;
    document.head.appendChild(style);
}

function formatPoint(point) {
    if (!Array.isArray(point)) return '-';
    return `[${point.map((value) => Number(value).toFixed(1)).join(', ')}]`;
}
