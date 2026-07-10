export const COMPONENT_CONFIG = {
    plc: {
        label: 'PLC Schneider TM221CE16R',
        path: './assets/models/PLC_TM221CE16R.glb',
        targetSize: 2.2,
        position: [0.35, 2.52, -0.35],
        rotation: [0, Math.PI, 0],
        realDimensionsMm: [95, 90, 70],
        deviceType: 'plc',
        anchors: {
            PLC_24V: [0.78, 0.72, 0.58],
            PLC_0V: [0.58, 0.72, 0.58],
            PLC_COM: [0.36, 0.72, 0.58],
            PLC_I0: [0.14, 0.72, 0.58],
            PLC_N: [-0.82, -1.04, 0.52],
            PLC_L: [-0.62, -1.04, 0.52],
            PLC_Serial: [-0.88, -0.10, 0.68],
            PLC_Ethernet: [-0.86, -0.72, 0.68]
        }
    },
    vfd: {
        label: 'VFD Schneider ATV12',
        path: './assets/models/VFD_ATV12.glb',
        targetSize: 2.85,
        position: [2.45, -1.32, -0.32],
        rotation: [Math.PI / 2, 0, 0],
        realDimensionsMm: [72, 143, 131.2],
        deviceType: 'vfd',
        anchors: {
            VFD_L: [0.18, 1.16, 0.56],
            VFD_N: [0.42, 1.16, 0.56],
            VFD_RS485: [0.70, 1.16, 0.56],
            VFD_U: [-0.26, -1.16, 0.56],
            VFD_V: [0.00, -1.16, 0.56],
            VFD_W: [0.26, -1.16, 0.56]
        }
    },
    psu: {
        label: 'Mean Well NDR-120-24 PSU',
        path: './assets/models/PSU.glb',
        targetSize: 2.45,
        position: [-2.45, 2.58, -0.32],
        rotation: [0, 0, 0],
        note: 'Part 8.4.1: orientasi PSU dikunci manual pada [0, 0, 0].',
        realDimensionsMm: [40, 125.2, 113.5],
        deviceType: 'psu',
        anchors: {
            PSU_0V: [-0.22, 0.98, 0.52],
            PSU_24V: [0.22, 0.98, 0.52],
            PSU_N: [-0.20, -1.08, 0.48],
            PSU_L: [0.20, -1.08, 0.48]
        }
    },
    mcb: {
        label: 'Schneider Domae MCB',
        path: './assets/models/MCB.glb',
        targetSize: 1.55,
        position: [-2.65, -1.35, -0.32],
        rotation: [0, 0, 0],
        realDimensionsMm: [18, 81, 71.5],
        anchors: {
            MCB_CONTROL_IN: [-0.26, -0.36, 0.44],
            MCB_CONTROL_OUT: [-0.26, 0.36, 0.44],
            MCB_VFD_IN: [0.26, -0.36, 0.44],
            MCB_VFD_OUT: [0.26, 0.36, 0.44]
        }
    },
    motor: {
        label: 'Motor 3 Phase',
        path: './assets/models/MOTOR_3_FASA.glb',
        targetSize: 2.45,
        position: [6.55, -2.72, 0.45],
        rotation: [0, -Math.PI / 2, 0],
        note: 'Arah final 8.1.3: shaft menghadap encoder dengan rotasi Y -90 derajat.',
        anchors: {
            MOTOR_U: [-1.00, 0.06, 0.28],
            MOTOR_V: [-1.00, -0.10, 0.18],
            MOTOR_W: [-1.00, -0.26, 0.08]
        }
    },
    encoder: {
        label: 'Omron E6B2-CWZ6C Encoder',
        path: './assets/models/ENCODER_E6B2_CWZ6C.glb',
        targetSize: 0.95,
        position: [8.85, -2.72, 0.45],
        rotation: [0, 0, Math.PI / 2],
        realDimensionsMm: [40, 40, 40],
        anchors: {
            ENC_24V: [0.06, 0.18, 0.20],
            ENC_0V: [0.06, 0.04, 0.20],
            ENC_B: [0.06, -0.12, 0.20]
        }
    }
};
