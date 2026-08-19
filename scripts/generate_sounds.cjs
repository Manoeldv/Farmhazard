const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, '..', 'public', 'sounds');
if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
}

function writeWav(filename, samples, sampleRate = 44100) {
    const buffer = Buffer.alloc(44 + samples.length * 2);
    buffer.write('RIFF', 0);
    buffer.writeUInt32LE(36 + samples.length * 2, 4);
    buffer.write('WAVE', 8);
    buffer.write('fmt ', 12);
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20); // 1 channel
    buffer.writeUInt16LE(1, 22);
    buffer.writeUInt32LE(sampleRate, 24);
    buffer.writeUInt32LE(sampleRate * 2, 28);
    buffer.writeUInt16LE(2, 32);
    buffer.writeUInt16LE(16, 34);
    buffer.write('data', 36);
    buffer.writeUInt32LE(samples.length * 2, 40);

    for (let i = 0; i < samples.length; i++) {
        let s = Math.max(-1, Math.min(1, samples[i]));
        buffer.writeInt16LE(s * 32767, 44 + i * 2);
    }
    fs.writeFileSync(path.join(outDir, filename), buffer);
    console.log('Created', filename);
}

const sr = 44100;

// 1. Shoot (0.3s)
let shoot = new Float32Array(sr * 0.3);
for(let i=0; i<shoot.length; i++) {
    shoot[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.05));
}
writeWav('shoot.wav', shoot);

// 2. Explosion (1.5s)
let explosion = new Float32Array(sr * 1.5);
let lastOut = 0;
for(let i=0; i<explosion.length; i++) {
    let white = Math.random() * 2 - 1;
    lastOut = (lastOut * 0.95) + (white * 0.05); // lowpass
    explosion[i] = lastOut * Math.exp(-i / (sr * 0.4)) * 3;
}
writeWav('explosion.wav', explosion);

// 3. Footstep (0.15s)
let foot = new Float32Array(sr * 0.15);
let lastFoot = 0;
for(let i=0; i<foot.length; i++) {
    let white = Math.random() * 2 - 1;
    lastFoot = (lastFoot * 0.8) + (white * 0.2); // lowpass
    foot[i] = lastFoot * Math.exp(-i / (sr * 0.02)) * 0.5;
}
writeWav('footstep.wav', foot);

// 4. Reload (0.5s)
let reload = new Float32Array(sr * 0.5);
for(let i=0; i<reload.length; i++) {
    const t = i / sr;
    if ((t > 0 && t < 0.05) || (t > 0.2 && t < 0.25) || (t > 0.4 && t < 0.45)) {
        reload[i] = (Math.sin(t * Math.PI * 2 * 800) > 0 ? 1 : -1) * 0.2;
    } else {
        reload[i] = 0;
    }
}
writeWav('reload.wav', reload);

// 5. Switch (0.2s)
let sw = new Float32Array(sr * 0.2);
for(let i=0; i<sw.length; i++) {
    let t = i / sr;
    let freq = 200 + t * 2000;
    sw[i] = Math.sin(t * Math.PI * 2 * freq) * Math.exp(-i / (sr * 0.1)) * 0.3;
}
writeWav('switch.wav', sw);

// 6. Ambient (2.0s looping)
let ambient = new Float32Array(sr * 2.0);
let lastAmb = 0;
for(let i=0; i<ambient.length; i++) {
    let white = Math.random() * 2 - 1;
    lastAmb = (lastAmb * 0.98) + (white * 0.02);
    ambient[i] = lastAmb * 0.3;
}
writeWav('ambient.wav', ambient);
