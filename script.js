const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');

let width, height;
let audioContext, analyser, dataArray;
let isRunning = false;
let time = 0;
let particles = [];

// キー入力管理
const keys = {
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false
};

window.addEventListener('keydown', (e) => {
    if (keys.hasOwnProperty(e.code)) keys[e.code] = true;
});
window.addEventListener('keyup', (e) => {
    if (keys.hasOwnProperty(e.code)) keys[e.code] = false;
});

// リサイズ処理
function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// パーティクルクラス
class Particle {
    constructor() {
        this.init();
    }

    init() {
        this.x = (Math.random() - 0.5) * width;
        this.y = (Math.random() - 0.5) * height;
        this.z = Math.random() * width + 500; // 奥行き
        this.size = Math.random() * 5 + 1;
        this.color = `hsl(${Math.random() * 360}, 70%, 50%)`;
        this.velZ = Math.random() * 5 + 2;
    }

    update(audioHigh, speedMultiplier) {
        this.z -= (this.velZ + audioHigh * 0.2) * speedMultiplier;
        if (this.z <= 0) {
            this.init();
            this.z = width;
        }
    }

    draw(cx, cy) {
        const perspective = 300;
        const scale = perspective / (perspective + this.z);
        const px = cx + this.x * scale;
        const py = cy + this.y * scale;
        const s = this.size * scale;

        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(px, py, s, 0, Math.PI * 2);
        ctx.fill();
    }
}

// オーディオセットアップ
async function setupAudio() {
    try {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const source = audioContext.createMediaStreamSource(stream);
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        dataArray = new Uint8Array(analyser.frequencyBinCount);
        
        // パーティクル生成
        particles = [];
        for(let i=0; i<300; i++) {
            particles.push(new Particle());
        }

        overlay.classList.add('hidden');
        isRunning = true;
        animate();
    } catch (err) {
        console.error('Audio setup failed:', err);
        alert('マイクの使用が許可されませんでした。');
    }
}

overlay.addEventListener('click', () => {
    if (!audioContext) { setupAudio(); }
});

function getFrequencyRangeValue(data, minIndex, maxIndex) {
    let sum = 0;
    for (let i = minIndex; i < maxIndex; i++) { sum += data[i]; }
    return sum / (maxIndex - minIndex);
}

let cameraRotation = 0;
let autoRotationVelocity = 0;
let lastBass = 0;

function animate() {
    if (!isRunning) return;
    requestAnimationFrame(animate);
    analyser.getByteFrequencyData(dataArray);
    
    const bass = getFrequencyRangeValue(dataArray, 0, 10);
    const mid = getFrequencyRangeValue(dataArray, 10, 100);
    const high = getFrequencyRangeValue(dataArray, 100, 200);

    // ビート検知と回転
    if (bass - lastBass > 30) {
        autoRotationVelocity += (Math.random() - 0.5) * 0.2;
    }
    lastBass = bass;
    autoRotationVelocity *= 0.95;
    cameraRotation += autoRotationVelocity + 0.002;

    // キー入力
    let speedMultiplier = 1.0;
    if (keys.ArrowUp) speedMultiplier = 5.0;
    if (keys.ArrowDown) speedMultiplier = 0.2;
    if (keys.ArrowLeft) cameraRotation -= 0.05;
    if (keys.ArrowRight) cameraRotation += 0.05;

    // 背景
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0, 0, 0, ${0.1 + bass * 0.001})`;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(cameraRotation);
    ctx.globalCompositeOperation = 'lighter';

    // 1. パーティクル
    for (const p of particles) {
        p.update(high, speedMultiplier);
        p.draw(0, 0);
    }

    // 2. 巨大な外郭リング（外側で重なるオブジェクト）
    ctx.save();
    for (let k = 0; k < 2; k++) {
        ctx.rotate(time * 0.1 * (k === 0 ? 1 : -1));
        ctx.beginPath();
        ctx.strokeStyle = `hsla(${(time * 30 + 180) % 360}, 100%, 50%, 0.3)`;
        ctx.lineWidth = 1;
        // 斜めに傾いた巨大な楕円
        const rx = width * 0.4 + mid;
        const ry = height * 0.2 + bass;
        ctx.ellipse(0, 0, rx, ry, (k * Math.PI) / 2, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.restore();

    // 3. 中心図形（規則的な多角形の多層構造）
    const baseScale = 1 + bass * 0.005;
    ctx.scale(baseScale, baseScale);
    
    for (let j = 1; j <= 5; j++) {
        ctx.save();
        // 内側と外側で回転方向を互い違いにする
        const dir = j % 2 === 0 ? 1 : -1;
        ctx.rotate(time * (0.15 * j) * dir + (bass * 0.02));
        
        const sides = j === 1 ? 3 : (j === 2 ? 4 : (j === 3 ? 6 : (j === 4 ? 8 : 16)));
        const radius = (40 * j) + mid * (0.2 * j);
        const colorHue = (time * 40 + j * 40) % 360;
        
        // 塗りつぶしも少し混ぜて重なりを強調
        ctx.beginPath();
        ctx.strokeStyle = `hsl(${colorHue}, 80%, 60%)`;
        ctx.fillStyle = `hsla(${colorHue}, 80%, 60%, 0.05)`; // 非常に薄い塗り
        ctx.lineWidth = 5 - j * 0.8;
        
        for (let i = 0; i <= sides; i++) {
            const angle = (i / sides) * Math.PI * 2;
            const pulse = Math.sin(time * 3 + j) * (5 + bass * 0.05);
            const r = radius + pulse;
            const x = Math.cos(angle) * r;
            const y = Math.sin(angle) * r;
            
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    // 4. 高音スパイク（規則的な放射状）
    if (high > 50) {
        ctx.rotate(-time * 0.4);
        ctx.beginPath();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        for (let i = 0; i < 360; i += 5) {
            const rad = i * Math.PI / 180;
            const r = 50 + high + Math.random() * 50;
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(rad) * r, Math.sin(rad) * r);
        }
        ctx.stroke();
    }

    ctx.restore();
    time += 0.02;
}
