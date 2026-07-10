import * as THREE from 'three';
import { CABLE_CATEGORIES } from './cableRegistry.js';

export function renderCableRegistry(scene, components, cables) {
    const cableGroup = new THREE.Group();
    cableGroup.name = 'Cable_Group_Readable_Routing';
    scene.add(cableGroup);

    const labelGroup = new THREE.Group();
    labelGroup.name = 'Cable_Label_Group';
    scene.add(labelGroup);

    const cableMeshes = [];
    const cableLabels = [];
    const cableEndpointMarkers = [];

    for (const cableConfig of cables) {
        if (cableConfig.visibleDefault === false) continue;

        const cableResult = createCableFromConfig(components, cableConfig);
        if (!cableResult) continue;

        const { cableMesh, labelSprite, endpointMarkers } = cableResult;

        cableMesh.name = cableConfig.id;
        const generatedRoutePoints = cableMesh.userData.routePoints;
        cableMesh.userData = { ...cableConfig, isCable: true, routePoints: generatedRoutePoints };
        cableGroup.add(cableMesh);
        cableMeshes.push(cableMesh);

        for (const marker of endpointMarkers) {
            marker.userData = { ...marker.userData, ...cableConfig, cableId: cableConfig.id, isCableEndpoint: true };
            cableGroup.add(marker);
            cableEndpointMarkers.push(marker);
        }

        if (labelSprite) {
            labelSprite.name = `${cableConfig.id}_Label`;
            labelSprite.userData = { ...cableConfig, isCableLabel: true };
            labelGroup.add(labelSprite);
            cableLabels.push(labelSprite);
        }
    }

    return { cableGroup, labelGroup, cableMeshes, cableLabels, cableEndpointMarkers };
}

function createCableFromConfig(components, config) {
    let start;
    let end;

    if (config.type === 'marker-to-marker') {
        const markerA = getMarker(components[config.fromComponent], config.fromMarker);
        const markerB = getMarker(components[config.toComponent], config.toMarker);
        if (!markerA || !markerB) return null;

        start = getWorldPosition(markerA);
        end = getWorldPosition(markerB);
    }

    if (config.type === 'point-to-marker') {
        const markerB = getMarker(components[config.toComponent], config.toMarker);
        if (!markerB) return null;

        start = new THREE.Vector3(...config.fromPoint);
        end = getWorldPosition(markerB);
    }

    if (config.type === 'marker-to-point') {
        const markerA = getMarker(components[config.fromComponent], config.fromMarker);
        if (!markerA) return null;

        start = getWorldPosition(markerA);
        end = new THREE.Vector3(...config.toPoint);
    }

    if (config.type === 'point-to-point') {
        start = new THREE.Vector3(...config.fromPoint);
        end = new THREE.Vector3(...config.toPoint);
    }

    if (!start || !end) return null;

    return createCableMesh(start, end, config);
}

function getMarker(root, markerName) {
    if (!root) {
        console.warn('Root model tidak ditemukan untuk marker:', markerName);
        return null;
    }

    const marker = root.getObjectByName(markerName);

    if (!marker) {
        console.warn('Marker tidak ditemukan:', markerName);
        return null;
    }

    return marker;
}

function getWorldPosition(obj) {
    const pos = new THREE.Vector3();
    obj.getWorldPosition(pos);
    return pos;
}

function createCableMesh(start, end, config) {
    const points = buildReadableCablePath(start, end, config);
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.05);

    const materialOptions = getCableMaterialOptions(config);

    const geometry = new THREE.TubeGeometry(
        curve,
        config.segments ?? 96,
        config.radius ?? 0.035,
        config.radialSegments ?? 10,
        false
    );

    const material = new THREE.MeshStandardMaterial(materialOptions);
    const cableMesh = new THREE.Mesh(geometry, material);
    cableMesh.userData.routePoints = points.map((p) => p.toArray());

    const labelSprite = createCableLabelSprite(config, getLabelPosition(points));
    if (labelSprite) labelSprite.visible = false;

    const endpointMarkers = createEndpointMarkers(start, end, config);

    return { cableMesh, labelSprite, endpointMarkers };
}

function getCableMaterialOptions(config) {
    const category = CABLE_CATEGORIES[config.category];
    const isInactive = config.status === 'inactive';
    const isWarning = config.status === 'warning';

    const isSignal = ['MODBUS_RTU', 'ETHERNET', 'ENCODER_SIGNAL'].includes(config.category);
    const isPower = ['AC_POWER', 'DC_POWER', 'MOTOR_POWER'].includes(config.category);

    return {
        color: isWarning ? 0xffcc00 : config.color,
        roughness: isSignal ? 0.34 : isPower ? 0.48 : 0.42,
        metalness: isSignal ? 0.10 : 0.04,
        transparent: isInactive,
        opacity: isInactive ? 0.30 : 1,
        emissive: new THREE.Color(category?.highlightColor ?? 0x000000),
        emissiveIntensity: isInactive ? 0.015 : isSignal ? 0.075 : 0.035
    };
}

function buildReadableCablePath(start, end, config) {
    if (Array.isArray(config.pathPoints) && config.pathPoints.length > 0) {
        const manualPoints = config.pathPoints.map((point) => Array.isArray(point)
            ? new THREE.Vector3(...point)
            : point.clone());
        return removeDuplicatePoints([start.clone(), ...manualPoints, end.clone()]);
    }

    const routeZ = config.routeZ ?? 1.18;
    const laneOffset = config.laneOffset ?? 0;
    const routeY = (config.routeY ?? getRouteY(start, end, config.category)) + laneOffset * 0.075;
    const entryZ = Math.max(routeZ - 0.04, 0.62);

    const startExit = new THREE.Vector3(start.x, start.y, entryZ);
    const endExit = new THREE.Vector3(end.x, end.y, entryZ);

    const trunkX = config.routeX ?? chooseTrunkX(start, end, config.category);

    const points = [
        start.clone(),
        startExit,
        new THREE.Vector3(start.x, routeY, routeZ),
        new THREE.Vector3(trunkX, routeY, routeZ),
        new THREE.Vector3(end.x, routeY, routeZ),
        endExit,
        end.clone()
    ];

    return removeDuplicatePoints(points);
}

function chooseTrunkX(start, end, category) {
    if (category === 'AC_POWER') return -3.20;
    if (category === 'MOTOR_POWER') return 3.10;
    if (category === 'ENCODER_SIGNAL' || category === 'DC_POWER') {
        if (start.x > 4 || end.x > 4) return 3.55;
        return -3.10;
    }
    if (category === 'MODBUS_RTU' || category === 'ETHERNET') return 2.85;
    if (category === 'PANEL_INTERNAL') return -2.80;
    return (start.x + end.x) / 2;
}

function getRouteY(start, end, category) {
    if (category === 'MOTOR_POWER') return -3.18;
    if (category === 'ENCODER_SIGNAL') return -3.18;
    if (category === 'MODBUS_RTU') return 0.55;
    if (category === 'ETHERNET') return 0.55;
    if (category === 'DC_POWER') return -3.18;
    if (category === 'PANEL_INTERNAL') return -4.18;
    return Math.min(start.y, end.y) - 0.65;
}

function removeDuplicatePoints(points) {
    const result = [];
    for (const point of points) {
        const last = result[result.length - 1];
        if (!last || last.distanceTo(point) > 0.001) {
            result.push(point);
        }
    }
    return result;
}

function getLabelPosition(points) {
    const middleIndex = Math.floor(points.length / 2);
    const base = points[middleIndex].clone();
    return new THREE.Vector3(base.x, base.y + 0.16, base.z + 0.08);
}

function createCableLabelSprite(config, position) {
    const category = CABLE_CATEGORIES[config.category];
    const text = `${category?.icon ?? ''} ${config.label}`;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const bgColor = config.status === 'inactive'
        ? 'rgba(80,80,80,0.74)'
        : 'rgba(12,18,24,0.78)';
    const borderColor = category?.legendColor ?? '#ffffff';

    roundRect(ctx, 8, 14, 496, 92, 18, bgColor, borderColor);

    ctx.font = 'bold 30px Segoe UI, Arial';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 61);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false
    });

    const sprite = new THREE.Sprite(material);
    sprite.position.copy(position);
    sprite.scale.set(1.85, 0.46, 1);
    sprite.renderOrder = 999;
    return sprite;
}

function roundRect(ctx, x, y, width, height, radius, fillStyle, strokeStyle) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = strokeStyle;
    ctx.stroke();
}

function createEndpointMarkers(start, end, config) {
    const category = CABLE_CATEGORIES[config.category];
    const color = category?.highlightColor ?? config.color;
    const markers = [];

    const startMarker = createSmallMarker(start, color, 0.045, `${config.id}_StartMarker`);
    const endMarker = createSmallMarker(end, color, 0.052, `${config.id}_EndMarker`);
    markers.push(startMarker, endMarker);

    if (config.directional) {
        const arrow = createDirectionArrow(start, end, color, `${config.id}_DirectionArrow`);
        if (arrow) markers.push(arrow);
    }

    return markers;
}

function createSmallMarker(position, color, radius, name) {
    const geometry = new THREE.SphereGeometry(radius, 12, 12);
    const material = new THREE.MeshStandardMaterial({
        color,
        emissive: new THREE.Color(color),
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.88
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.copy(position);
    mesh.visible = false;
    return mesh;
}

function createDirectionArrow(start, end, color, name) {
    const direction = new THREE.Vector3().subVectors(end, start);
    if (direction.length() < 0.001) return null;

    const geometry = new THREE.ConeGeometry(0.06, 0.18, 14);
    const material = new THREE.MeshStandardMaterial({
        color,
        emissive: new THREE.Color(color),
        emissiveIntensity: 0.18
    });

    const arrow = new THREE.Mesh(geometry, material);
    arrow.name = name;

    const position = new THREE.Vector3().lerpVectors(start, end, 0.78);
    position.z = Math.max(start.z, end.z, 2.1) + 0.12;
    arrow.position.copy(position);
    arrow.visible = false;

    const planarDirection = new THREE.Vector3(direction.x, direction.y, 0).normalize();
    if (planarDirection.length() > 0.001) {
        const quaternion = new THREE.Quaternion();
        quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), planarDirection);
        arrow.quaternion.copy(quaternion);
    }

    return arrow;
}
