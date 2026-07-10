export const CABLE_CATEGORIES = {
    AC_POWER: { label: 'AC Power', icon: '⚡', highlightColor: 0xffa000, legendColor: '#ffa000', description: 'Jalur sumber listrik AC: line dan neutral untuk input perangkat.' },
    DC_POWER: { label: 'DC 24V Power', icon: '⎓', highlightColor: 0x38ef7d, legendColor: '#38ef7d', description: 'Jalur catu daya DC 24V dan 0V dari PSU ke PLC dan encoder.' },
    MODBUS_RTU: { label: 'Modbus RTU / RS485', icon: 'RS485', highlightColor: 0xb26cff, legendColor: '#b26cff', description: 'Komunikasi PLC ke VFD melalui serial RS485 / Modbus RTU.' },
    ETHERNET: { label: 'Ethernet / Modbus TCP', icon: 'LAN', highlightColor: 0x00a6ff, legendColor: '#00a6ff', description: 'Koneksi jaringan PLC ke laptop/server/web.' },
    MOTOR_POWER: { label: 'Motor 3 Phase Power', icon: '3Φ', highlightColor: 0xff5555, legendColor: '#ff5555', description: 'Output daya tiga fasa dari VFD ke motor.' },
    ENCODER_SIGNAL: { label: 'Encoder Signal', icon: '⟳', highlightColor: 0x00d2ff, legendColor: '#00d2ff', description: 'Sinyal pulsa encoder menuju input cepat PLC.' },
    PANEL_INTERNAL: { label: 'Panel Internal / Terminal', icon: 'TB', highlightColor: 0xd6a252, legendColor: '#d6a252', description: 'Jalur internal terminal block / distribusi di dalam panel.' }
};

const Z = 1.02;
const Z2 = 1.18;
const Y_TOP = 4.18;
const Y_MID = 0.55;
const Y_BOT = -3.18;
const X_LEFT = -3.18;
const X_RIGHT = 3.18;

const p = (x, y, z = Z) => [x, y, z];

export const CABLES = [
    {
        id: 'PLUG_L_TO_TB_L', name: 'Plug Line to Terminal Block L', category: 'AC_POWER', type: 'marker-to-point',
        fromComponent: 'mainsPlug', fromMarker: 'PLUG_L', toPoint: [-2.66, -4.18, 1.12],
        pathPoints: [p(-4.67, -4.93, 1.58), p(-4.67, -4.45, 1.50), p(-2.66, -4.45, 1.36)],
        color: 0x6b4a2b, radius: 0.054, label: 'Plug L → TB', description: 'Kabel line dari colokan utama menuju terminal block panel.', directional: true, showLabelDefault: false
    },
    {
        id: 'PLUG_N_TO_TB_N', name: 'Plug Neutral to Terminal Block N', category: 'AC_POWER', type: 'marker-to-point',
        fromComponent: 'mainsPlug', fromMarker: 'PLUG_N', toPoint: [-2.34, -4.18, 1.12],
        pathPoints: [p(-4.43, -4.93, 1.58), p(-4.43, -4.45, 1.50), p(-2.34, -4.45, 1.36)],
        color: 0x1768ff, radius: 0.050, label: 'Plug N → TB', description: 'Kabel neutral dari colokan utama menuju terminal block panel.', directional: true, showLabelDefault: false
    },

    {
        id: 'TB_L_TO_MCB_CONTROL', name: 'Terminal Block L to Control MCB', category: 'AC_POWER', type: 'point-to-marker',
        fromPoint: [-1.72, -4.18, 1.12], toComponent: 'mcb', toMarker: 'MCB_CONTROL_IN',
        pathPoints: [p(-1.72, -4.18, 1.18), p(-2.92, -4.18, 1.18), p(-2.92, -1.71, 1.26), p(-2.92, -1.25, 1.26)],
        color: 0x6b4a2b, radius: 0.050, label: 'TB L → MCB CTRL', description: 'Jalur line dari terminal block ke MCB kiri untuk cabang PSU dan PLC.', directional: true, showLabelDefault: false
    },
    {
        id: 'TB_L_TO_MCB_VFD', name: 'Terminal Block L to VFD MCB', category: 'AC_POWER', type: 'point-to-marker',
        fromPoint: [0.86, -4.18, 1.12], toComponent: 'mcb', toMarker: 'MCB_VFD_IN',
        pathPoints: [p(0.86, -4.18, 1.18), p(-2.38, -4.18, 1.18), p(-2.38, -1.71, 1.26), p(-2.38, -1.25, 1.26)],
        color: 0x6b4a2b, radius: 0.050, label: 'TB L → MCB VFD', description: 'Jalur line dari terminal block ke MCB kanan khusus supply VFD.', directional: true, showLabelDefault: false
    },
    {
        id: 'MCB_CONTROL_TO_PLC_L', name: 'MCB Control Output to PLC L', category: 'AC_POWER', type: 'marker-to-marker',
        fromComponent: 'mcb', fromMarker: 'MCB_CONTROL_OUT', toComponent: 'plc', toMarker: 'PLC_L',
        pathPoints: [p(-2.91, -0.99, 1.22), p(X_LEFT, -0.99, 1.22), p(X_LEFT, Y_TOP, 1.22), p(0.97, Y_TOP, 1.22), p(0.97, 1.48, 1.22), p(0.97, 1.48, 0.88)],
        color: 0x6b4a2b, radius: 0.047, label: 'MCB CTRL → PLC L', description: 'Supply AC line dari MCB kontrol ke terminal L PLC.', directional: true, showLabelDefault: false
    },
    {
        id: 'MCB_CONTROL_TO_PSU_L', name: 'MCB Control Output to PSU L', category: 'AC_POWER', type: 'marker-to-marker',
        fromComponent: 'mcb', fromMarker: 'MCB_CONTROL_OUT', toComponent: 'psu', toMarker: 'PSU_L',
        pathPoints: [p(-2.91, -0.99, 1.22), p(X_LEFT, -0.99, 1.22), p(X_LEFT, Y_TOP, 1.22), p(-2.25, Y_TOP, 1.22), p(-2.25, 1.50, 1.22), p(-2.25, 1.50, 0.86)],
        color: 0x6b4a2b, radius: 0.047, label: 'MCB CTRL → PSU L', description: 'Supply AC line dari MCB kontrol ke terminal L PSU.', directional: true, showLabelDefault: false
    },
    {
        id: 'MCB_VFD_TO_VFD_L', name: 'MCB VFD Output to VFD L', category: 'AC_POWER', type: 'marker-to-marker',
        fromComponent: 'mcb', fromMarker: 'MCB_VFD_OUT', toComponent: 'vfd', toMarker: 'VFD_L',
        pathPoints: [p(-2.39, -0.99, Z2), p(-2.39, Y_MID, Z2), p(X_RIGHT, Y_MID, Z2), p(2.63, Y_MID, Z2), p(2.63, -1.88, Z2)],
        color: 0x6b4a2b, radius: 0.050, label: 'MCB VFD → VFD L', description: 'Supply AC line dari MCB kanan ke terminal L VFD.', directional: true, showLabelDefault: false
    },
    {
        id: 'TB_N_TO_PLC_N', name: 'Terminal Block Neutral to PLC N', category: 'AC_POWER', type: 'point-to-marker',
        fromPoint: [-0.42, -4.18, 1.12], toComponent: 'plc', toMarker: 'PLC_N',
        pathPoints: [p(-0.42, -4.18, 1.22), p(X_LEFT, -4.18, 1.22), p(X_LEFT, Y_TOP, 1.22), p(1.17, Y_TOP, 1.22), p(1.17, 1.48, 1.22), p(1.17, 1.48, 0.88)],
        color: 0x1768ff, radius: 0.043, label: 'TB N → PLC', description: 'Jalur neutral dari terminal block ke PLC.', directional: true, showLabelDefault: false
    },
    {
        id: 'TB_N_TO_PSU_N', name: 'Terminal Block Neutral to PSU N', category: 'AC_POWER', type: 'point-to-marker',
        fromPoint: [-0.10, -4.18, 1.12], toComponent: 'psu', toMarker: 'PSU_N',
        pathPoints: [p(-0.10, -4.18, 1.22), p(X_LEFT, -4.18, 1.22), p(X_LEFT, Y_TOP, 1.22), p(-2.65, Y_TOP, 1.22), p(-2.65, 1.50, 1.22), p(-2.65, 1.50, 0.86)],
        color: 0x1768ff, radius: 0.043, label: 'TB N → PSU', description: 'Jalur neutral dari terminal block ke PSU.', directional: true, showLabelDefault: false
    },
    {
        id: 'TB_N_TO_VFD_N', name: 'Terminal Block Neutral to VFD N', category: 'AC_POWER', type: 'point-to-marker',
        fromPoint: [1.22, -4.18, 1.12], toComponent: 'vfd', toMarker: 'VFD_N',
        pathPoints: [p(1.22, -4.18, 1.22), p(X_RIGHT, -4.18, 1.22), p(X_RIGHT, Y_MID, 1.22), p(2.87, Y_MID, 1.22), p(2.87, -1.88, 1.22), p(2.87, -1.88, 0.86)],
        color: 0x1768ff, radius: 0.043, label: 'TB N → VFD', description: 'Jalur neutral dari terminal block ke VFD.', directional: true, showLabelDefault: false
    },

    {
        id: 'PSU_24V_TO_PLC_24V', name: 'PSU +24V to PLC 24V', category: 'DC_POWER', type: 'marker-to-marker',
        fromComponent: 'psu', fromMarker: 'PSU_24V', toComponent: 'plc', toMarker: 'PLC_24V',
        pathPoints: [p(-2.23, 3.56, Z2), p(-2.23, Y_TOP, Z2), p(-0.43, Y_TOP, Z2), p(-0.43, 3.24, Z2)],
        color: 0xff4338, radius: 0.035, label: '+24V → PLC', description: 'Jalur catu daya +24V dari PSU ke PLC.', directional: true, showLabelDefault: false
    },
    {
        id: 'PSU_0V_TO_PLC_0V', name: 'PSU 0V to PLC 0V', category: 'DC_POWER', type: 'marker-to-marker',
        fromComponent: 'psu', fromMarker: 'PSU_0V', toComponent: 'plc', toMarker: 'PLC_0V',
        pathPoints: [p(-2.67, 3.56, Z2), p(-2.67, Y_TOP, Z2), p(-0.23, Y_TOP, Z2), p(-0.23, 3.24, Z2)],
        color: 0x266dff, radius: 0.034, label: '0V → PLC', description: 'Jalur referensi 0V dari PSU ke PLC.', directional: true, showLabelDefault: false
    },
    {
        id: 'PLC_24V_TO_PLC_COM', name: 'PLC 24V Parallel to PLC COM', category: 'DC_POWER', type: 'marker-to-marker',
        fromComponent: 'plc', fromMarker: 'PLC_24V', toComponent: 'plc', toMarker: 'PLC_COM',
        pathPoints: [p(-0.43, 3.24, Z2), p(-0.01, 3.24, Z2)],
        color: 0xff6b4a, radius: 0.030, label: '24V → COM', description: 'Jumper paralel dari 24V PLC ke terminal COM PLC.', directional: true, showLabelDefault: false
    },
    {
        id: 'PLC_24V_TO_ENCODER_BROWN', name: 'PLC 24V to Encoder Brown Wire', category: 'DC_POWER', type: 'marker-to-marker',
        fromComponent: 'plc', fromMarker: 'PLC_24V', toComponent: 'encoder', toMarker: 'ENC_24V',
        pathPoints: [p(-0.43, 3.24, Z2), p(-0.43, Y_TOP, Z2), p(X_RIGHT, Y_TOP, Z2), p(X_RIGHT, Y_BOT, Z2), p(8.67, Y_BOT, Z2), p(8.67, -2.66, Z2)],
        color: 0x8b4513, radius: 0.029, label: 'Brown +24V', description: 'Supply +24V untuk encoder, diteruskan dari jalur 24V PLC.', directional: true, showLabelDefault: false
    },
    {
        id: 'PLC_0V_TO_ENCODER_BLUE', name: 'PLC 0V to Encoder Blue Wire', category: 'DC_POWER', type: 'marker-to-marker',
        fromComponent: 'plc', fromMarker: 'PLC_0V', toComponent: 'encoder', toMarker: 'ENC_0V',
        pathPoints: [p(-0.23, 3.24, Z2), p(-0.23, Y_TOP, Z2), p(X_RIGHT + 0.12, Y_TOP, Z2), p(X_RIGHT + 0.12, Y_BOT, Z2), p(8.81, Y_BOT, Z2), p(8.81, -2.66, Z2)],
        color: 0x1e5eff, radius: 0.029, label: 'Blue 0V', description: 'Referensi 0V encoder, diambil dari jalur 0V PLC.', directional: true, showLabelDefault: false
    },
    {
        id: 'ENC_B_WHITE_TO_PLC_I0', name: 'Encoder Channel B White Wire to PLC I0.0', category: 'ENCODER_SIGNAL', type: 'marker-to-marker',
        fromComponent: 'encoder', fromMarker: 'ENC_B', toComponent: 'plc', toMarker: 'PLC_I0',
        pathPoints: [p(8.97, -2.66, Z2), p(8.97, Y_BOT, Z2), p(X_RIGHT + 0.24, Y_BOT, Z2), p(X_RIGHT + 0.24, Y_TOP, Z2), p(0.21, Y_TOP, Z2), p(0.21, 3.24, Z2)],
        color: 0xffffff, radius: 0.026, label: 'White B → I0.0', description: 'Sinyal encoder Channel B (kabel putih) ke input cepat PLC I0.0.', status: 'active', directional: true, showLabelDefault: false
    },

    {
        id: 'PLC_TO_VFD_RS485_MODBUS', name: 'PLC to VFD Modbus RTU RS485', category: 'MODBUS_RTU', type: 'marker-to-marker',
        fromComponent: 'plc', fromMarker: 'PLC_Serial', toComponent: 'vfd', toMarker: 'VFD_RS485',
        pathPoints: [p(1.10, 2.42, 0.96), p(1.10, Y_MID, 1.18), p(3.15, Y_MID, 1.18), p(3.15, -1.88, 1.18), p(3.15, -1.88, 0.92)],
        color: 0x8a4cff, radius: 0.041, label: 'RS485 Modbus RTU', description: 'Komunikasi Modbus RTU antara PLC dan VFD melalui RS485.', directional: true, bidirectional: true, showLabelDefault: false
    },
    {
        id: 'ETH_PLC_TO_LAPTOP', name: 'PLC Ethernet to Laptop', category: 'ETHERNET', type: 'marker-to-marker',
        fromComponent: 'plc', fromMarker: 'PLC_Ethernet', toComponent: 'laptop', toMarker: 'LAPTOP_ETH',
        pathPoints: [p(1.00, 1.80, 0.96), p(1.00, Y_MID, 1.18), p(X_RIGHT + 0.40, Y_MID, 1.18), p(X_RIGHT + 0.40, 1.55, 1.18), p(5.90, 1.55, 1.18), p(6.02, 1.53, 1.28)],
        color: 0x008cff, radius: 0.045, label: 'Ethernet / Modbus TCP', description: 'Kabel Ethernet dari port PLC menuju laptop / server di luar panel.', directional: true, bidirectional: true, showLabelDefault: false
    },

    {
        id: 'VFD_U_TO_MOTOR_U', name: 'VFD U to Motor U', category: 'MOTOR_POWER', type: 'marker-to-marker',
        fromComponent: 'vfd', fromMarker: 'VFD_U', toComponent: 'motor', toMarker: 'MOTOR_U',
        pathPoints: [p(2.19, -1.88, Z2), p(2.19, Y_BOT, Z2), p(7.55, Y_BOT, Z2), p(7.55, -2.66, Z2)],
        color: 0xaa0000, radius: 0.052, label: 'U', description: 'Fasa U dari output VFD ke motor.', directional: true, showLabelDefault: false
    },
    {
        id: 'VFD_V_TO_MOTOR_V', name: 'VFD V to Motor V', category: 'MOTOR_POWER', type: 'marker-to-marker',
        fromComponent: 'vfd', fromMarker: 'VFD_V', toComponent: 'motor', toMarker: 'MOTOR_V',
        pathPoints: [p(2.45, -1.88, Z2), p(2.45, Y_BOT + 0.12, Z2), p(7.55, Y_BOT + 0.12, Z2), p(7.55, -2.82, Z2)],
        color: 0x00aa00, radius: 0.052, label: 'V', description: 'Fasa V dari output VFD ke motor.', directional: true, showLabelDefault: false
    },
    {
        id: 'VFD_W_TO_MOTOR_W', name: 'VFD W to Motor W', category: 'MOTOR_POWER', type: 'marker-to-marker',
        fromComponent: 'vfd', fromMarker: 'VFD_W', toComponent: 'motor', toMarker: 'MOTOR_W',
        pathPoints: [p(2.71, -1.88, Z2), p(2.71, Y_BOT + 0.24, Z2), p(7.55, Y_BOT + 0.24, Z2), p(7.55, -2.98, Z2)],
        color: 0x0040ff, radius: 0.052, label: 'W', description: 'Fasa W dari output VFD ke motor.', directional: true, showLabelDefault: false
    }
];
