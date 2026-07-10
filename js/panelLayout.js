import * as THREE from 'three';

export const PANEL_DIMENSIONS = {
    width: 8,
    height: 10,
    depth: 4,
    realSizeCm: '40 x 50 x 20 cm',
    backZ: -1.95,
    frontZ: 2.0
};

export function createPanelBox(scene) {
    const panelGroup = new THREE.Group();
    panelGroup.name = 'Electrical_Panel_40x50x20_Layout';
    scene.add(panelGroup);

    createBackPlate(panelGroup);
    createPanelWalls(panelGroup);
    createPanelEdges(panelGroup);
    createDinRails(panelGroup);
    createWireDucts(panelGroup);
    createTerminalBlock(panelGroup);

    const externalObjects = createExternalAccessories(scene);

    return { panelGroup, externalObjects };
}

function createBackPlate(parent) {
    addBox(parent, {
        name: 'Panel_Backplate',
        size: [7.55, 9.55, 0.08],
        position: [0, 0, PANEL_DIMENSIONS.backZ],
        color: 0xb8c0c8,
        roughness: 0.65,
        metalness: 0.15
    });
}

function createPanelWalls(parent) {
    const wallMaterial = {
        color: 0x2c3e50,
        roughness: 0.25,
        metalness: 0.25,
        transparent: true,
        opacity: 0.10
    };

    addBox(parent, {
        name: 'Panel_Left_Wall',
        size: [0.08, PANEL_DIMENSIONS.height, PANEL_DIMENSIONS.depth],
        position: [-PANEL_DIMENSIONS.width / 2, 0, 0],
        ...wallMaterial
    });
    addBox(parent, {
        name: 'Panel_Right_Wall',
        size: [0.08, PANEL_DIMENSIONS.height, PANEL_DIMENSIONS.depth],
        position: [PANEL_DIMENSIONS.width / 2, 0, 0],
        ...wallMaterial
    });
    addBox(parent, {
        name: 'Panel_Top_Wall',
        size: [PANEL_DIMENSIONS.width, 0.08, PANEL_DIMENSIONS.depth],
        position: [0, PANEL_DIMENSIONS.height / 2, 0],
        ...wallMaterial
    });
    addBox(parent, {
        name: 'Panel_Bottom_Wall',
        size: [PANEL_DIMENSIONS.width, 0.08, PANEL_DIMENSIONS.depth],
        position: [0, -PANEL_DIMENSIONS.height / 2, 0],
        ...wallMaterial
    });
}

function createPanelEdges(parent) {
    const geometry = new THREE.BoxGeometry(
        PANEL_DIMENSIONS.width,
        PANEL_DIMENSIONS.height,
        PANEL_DIMENSIONS.depth
    );
    const edges = new THREE.EdgesGeometry(geometry);
    const lines = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0x00d2ff, transparent: true, opacity: 0.48 })
    );
    lines.name = 'Panel_Outer_Edges_40x50x20';
    parent.add(lines);
}

function createDinRails(parent) {
    const railYPositions = [2.65, -1.15, -3.75];

    railYPositions.forEach((y, index) => {
        const rail = new THREE.Group();
        rail.name = `DIN_Rail_${index + 1}`;
        rail.position.set(0, y, -1.68);

        addBox(rail, {
            name: 'DIN_Rail_Main_Bar',
            size: [6.65, 0.13, 0.08],
            position: [0, 0, 0],
            color: 0xd0d4d8,
            roughness: 0.35,
            metalness: 0.65
        });
        addBox(rail, {
            name: 'DIN_Rail_Upper_Lip',
            size: [6.65, 0.035, 0.13],
            position: [0, 0.09, 0.015],
            color: 0xe2e5e8,
            roughness: 0.35,
            metalness: 0.75
        });
        addBox(rail, {
            name: 'DIN_Rail_Lower_Lip',
            size: [6.65, 0.035, 0.13],
            position: [0, -0.09, 0.015],
            color: 0xe2e5e8,
            roughness: 0.35,
            metalness: 0.75
        });

        parent.add(rail);
    });
}

function createWireDucts(parent) {
    createWireDuct(parent, 'Wire_Duct_Top', [7.0, 0.42, 0.28], [0, 4.18, -1.48], 'horizontal');
    createWireDuct(parent, 'Wire_Duct_Middle', [7.0, 0.42, 0.28], [0, 0.55, -1.48], 'horizontal');
    createWireDuct(parent, 'Wire_Duct_Bottom', [7.0, 0.42, 0.28], [0, -3.18, -1.48], 'horizontal');
    createWireDuct(parent, 'Wire_Duct_Left', [0.42, 8.2, 0.28], [-3.55, 0, -1.48], 'vertical');
    createWireDuct(parent, 'Wire_Duct_Right', [0.42, 8.2, 0.28], [3.55, 0, -1.48], 'vertical');
}

function createWireDuct(parent, name, size, position, orientation) {
    const duct = new THREE.Group();
    duct.name = name;
    duct.position.set(...position);

    addBox(duct, {
        name: `${name}_Body`,
        size,
        position: [0, 0, 0],
        color: 0xf2f2e8,
        roughness: 0.7,
        metalness: 0.02
    });

    addBox(duct, {
        name: `${name}_Cover_Line`,
        size: orientation === 'horizontal'
            ? [size[0] * 0.96, 0.035, size[2] + 0.012]
            : [0.035, size[1] * 0.96, size[2] + 0.012],
        position: [0, 0, 0.155],
        color: 0xdedecf,
        roughness: 0.75,
        metalness: 0.01
    });

    addDuctSlots(duct, size, orientation);
    parent.add(duct);
}

function addDuctSlots(parent, size, orientation) {
    const slotMaterialColor = 0xb8b8aa;

    if (orientation === 'horizontal') {
        const count = Math.floor(size[0] / 0.35);
        for (let i = 0; i < count; i++) {
            const x = -size[0] / 2 + 0.25 + i * 0.35;
            addBox(parent, {
                name: 'Duct_Slot',
                size: [0.055, size[1] * 0.62, 0.018],
                position: [x, 0, 0.172],
                color: slotMaterialColor,
                roughness: 0.9,
                metalness: 0
            });
        }
    } else {
        const count = Math.floor(size[1] / 0.35);
        for (let i = 0; i < count; i++) {
            const y = -size[1] / 2 + 0.25 + i * 0.35;
            addBox(parent, {
                name: 'Duct_Slot',
                size: [size[0] * 0.62, 0.055, 0.018],
                position: [0, y, 0.172],
                color: slotMaterialColor,
                roughness: 0.9,
                metalness: 0
            });
        }
    }
}

function createTerminalBlock(parent) {
    const terminalGroup = new THREE.Group();
    terminalGroup.name = 'Terminal_Block_Double_Row';
    terminalGroup.position.set(0, -4.18, 1.08);

    addBox(terminalGroup, {
        name: 'Terminal_Block_Base',
        size: [6.5, 1.02, 0.38],
        position: [0, 0, 0],
        color: 0x111111,
        roughness: 0.86,
        metalness: 0.02
    });

    addBox(terminalGroup, {
        name: 'Terminal_Block_Cover',
        size: [6.62, 1.12, 0.18],
        position: [0, 0.02, 0.18],
        color: 0xdfe6ef,
        roughness: 0.18,
        metalness: 0.02,
        transparent: true,
        opacity: 0.22
    });

    addBox(terminalGroup, {
        name: 'Terminal_Block_Row_Split',
        size: [6.18, 0.03, 0.02],
        position: [0, 0, 0.205],
        color: 0x7d8791,
        roughness: 0.4,
        metalness: 0.1,
        transparent: true,
        opacity: 0.55
    });

    const terminalCount = 10;
    const spacing = 0.58;
    const startX = -((terminalCount - 1) * spacing) / 2;
    const rowYs = [0.24, -0.24];

    for (let i = 0; i < terminalCount; i++) {
        const x = startX + i * spacing;

        addBox(terminalGroup, {
            name: `Terminal_Cell_${i + 1}`,
            size: [0.48, 0.88, 0.22],
            position: [x, 0, 0.02],
            color: 0x1b1b1b,
            roughness: 0.78,
            metalness: 0.02
        });

        rowYs.forEach((rowY, rowIndex) => {
            addBox(terminalGroup, {
                name: `Terminal_Screw_${i + 1}_${rowIndex + 1}`,
                size: [0.18, 0.18, 0.05],
                position: [x, rowY, 0.20],
                color: 0x8a8f96,
                roughness: 0.28,
                metalness: 0.82
            });

            addBox(terminalGroup, {
                name: `Terminal_Hole_${i + 1}_${rowIndex + 1}`,
                size: [0.30, 0.14, 0.06],
                position: [x, rowY, 0.09],
                color: 0x2c2c2c,
                roughness: 0.8,
                metalness: 0.05
            });
        });
    }

    addBox(terminalGroup, {
        name: 'Terminal_Block_End_Left',
        size: [0.24, 1.02, 0.26],
        position: [-3.33, 0, 0.02],
        color: 0x0d0d0d,
        roughness: 0.85,
        metalness: 0.04
    });
    addBox(terminalGroup, {
        name: 'Terminal_Block_End_Right',
        size: [0.24, 1.02, 0.26],
        position: [3.33, 0, 0.02],
        color: 0x0d0d0d,
        roughness: 0.85,
        metalness: 0.04
    });

    parent.add(terminalGroup);
}

function createExternalAccessories(scene) {
    const externalObjects = {};

    const laptop = new THREE.Group();
    laptop.name = 'External_Laptop';
    laptop.position.set(7.05, 1.55, 2.10);

    addBox(laptop, {
        name: 'Laptop_Base',
        size: [1.65, 0.10, 1.05],
        position: [0, -0.25, 0],
        color: 0x2c2f35,
        roughness: 0.55,
        metalness: 0.18
    });
    addBox(laptop, {
        name: 'Laptop_Screen_Frame',
        size: [1.55, 0.95, 0.08],
        position: [0, 0.33, -0.42],
        color: 0x1f2328,
        roughness: 0.45,
        metalness: 0.12
    });
    addBox(laptop, {
        name: 'Laptop_Screen',
        size: [1.35, 0.75, 0.02],
        position: [0, 0.33, -0.37],
        color: 0x2b5cff,
        roughness: 0.15,
        metalness: 0.02,
        transparent: true,
        opacity: 0.82
    });
    const laptopEth = new THREE.Object3D();
    laptopEth.name = 'LAPTOP_ETH';
    laptopEth.position.set(-0.83, -0.02, 0.22);
    laptop.add(laptopEth);
    const laptopEthDir = new THREE.Object3D();
    laptopEthDir.name = 'LAPTOP_ETH_DIR';
    laptopEthDir.position.set(-1.06, -0.02, 0.22);
    laptop.add(laptopEthDir);
    scene.add(laptop);
    externalObjects.laptop = laptop;

    const mainsPlug = new THREE.Group();
    mainsPlug.name = 'External_Mains_Plug';
    mainsPlug.position.set(-4.55, -5.05, 1.65);

    addBox(mainsPlug, {
        name: 'Plug_Body',
        size: [0.95, 0.56, 0.36],
        position: [0, 0, 0],
        color: 0xf1f1ea,
        roughness: 0.72,
        metalness: 0.02
    });
    addBox(mainsPlug, {
        name: 'Plug_Cap',
        size: [0.42, 0.16, 0.14],
        position: [0, -0.15, -0.25],
        color: 0x2b2b2b,
        roughness: 0.85,
        metalness: 0.02
    });
    addBox(mainsPlug, {
        name: 'Pin_L',
        size: [0.04, 0.18, 0.04],
        position: [-0.12, 0.12, 0.20],
        color: 0xcaa54a,
        roughness: 0.24,
        metalness: 0.78
    });
    addBox(mainsPlug, {
        name: 'Pin_N',
        size: [0.04, 0.18, 0.04],
        position: [0.12, 0.12, 0.20],
        color: 0xcaa54a,
        roughness: 0.24,
        metalness: 0.78
    });
    const pinL = new THREE.Object3D();
    pinL.name = 'PLUG_L';
    pinL.position.set(-0.12, 0.12, 0.24);
    mainsPlug.add(pinL);
    const pinN = new THREE.Object3D();
    pinN.name = 'PLUG_N';
    pinN.position.set(0.12, 0.12, 0.24);
    mainsPlug.add(pinN);
    const pinLDir = new THREE.Object3D();
    pinLDir.name = 'PLUG_L_DIR';
    pinLDir.position.set(-0.12, 0.12, 0.42);
    mainsPlug.add(pinLDir);
    const pinNDir = new THREE.Object3D();
    pinNDir.name = 'PLUG_N_DIR';
    pinNDir.position.set(0.12, 0.12, 0.42);
    mainsPlug.add(pinNDir);
    scene.add(mainsPlug);
    externalObjects.mainsPlug = mainsPlug;

    return externalObjects;
}

function addBox(parent, options) {
    const {
        name,
        size,
        position,
        color,
        roughness = 0.5,
        metalness = 0.1,
        transparent = false,
        opacity = 1
    } = options;

    const geometry = new THREE.BoxGeometry(...size);
    const material = new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        transparent,
        opacity
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(...position);
    parent.add(mesh);
    return mesh;
}
