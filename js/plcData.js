export function startQosSimulation() {
    let lastLatency = 0;

    setInterval(() => {
        const currentLatency = Math.floor(Math.random() * 44) + 22;
        const jitter = lastLatency === 0 ? 0 : Math.abs(currentLatency - lastLatency);

        lastLatency = currentLatency;

        const latencyEl = document.getElementById('latencyVal');
        const jitterEl = document.getElementById('jitterVal');
        const csrEl = document.getElementById('csrVal');

        if (latencyEl) latencyEl.innerText = `${currentLatency} ms`;
        if (jitterEl) jitterEl.innerText = `${jitter} ms`;
        if (csrEl) csrEl.innerText = '100%';
    }, 1000);
}

export const PLC_ADDRESS_MAP = {
    commandWord: '%MW100',
    frequencySetpoint: '%MW101',
    vfdStatusWord: '%MW200',
    actualFrequency: '%MW201',
    referenceFrequency: '%MW202',
    inputVoltage: '%MW206',
    encoderRpm: '%MD8'
};
