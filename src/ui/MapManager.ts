import * as THREE from 'three';
import { Enemy } from '../entities/Enemy';

export class MapManager {
    private minimapCanvas: HTMLCanvasElement;
    private minimapCtx: CanvasRenderingContext2D;
    
    private fullmapCanvas: HTMLCanvasElement;
    private fullmapCtx: CanvasRenderingContext2D;

    // Tamanho do mundo lógico que o mapa cobre (200x200)
    private worldSize = 200;

    constructor() {
        this.minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
        this.minimapCtx = this.minimapCanvas.getContext('2d')!;

        this.fullmapCanvas = document.getElementById('map-canvas') as HTMLCanvasElement;
        this.fullmapCtx = this.fullmapCanvas.getContext('2d')!;
    }

    public update(playerPos: THREE.Vector3, playerRot: THREE.Euler, enemies: Enemy[], isFullMapVisible: boolean) {
        this.drawMinimap(playerPos, playerRot, enemies);
        
        if (isFullMapVisible) {
            this.drawFullMap(playerPos, playerRot, enemies);
        }
    }

    private drawMinimap(playerPos: THREE.Vector3, playerRot: THREE.Euler, enemies: Enemy[]) {
        const ctx = this.minimapCtx;
        const width = this.minimapCanvas.width;
        const height = this.minimapCanvas.height;

        // Fundo limpo (transparente ou a cor de fundo do CSS já cuida disso)
        ctx.clearRect(0, 0, width, height);

        // Zoom do minimapa: quantos pixels representam 1 metro
        const scale = 3.0; // 1 metro = 3 pixels (mostra +- 33 metros pros lados)

        ctx.save();
        // Centraliza a câmera no meio do canvas do minimapa
        ctx.translate(width / 2, height / 2);

        // Se quiser que o mapa rotacione com o player, descomente a linha abaixo
        // ctx.rotate(playerRot.y);

        // Translação inversa para centralizar no player
        ctx.translate(-playerPos.x * scale, -playerPos.z * scale);

        // Desenha o limite do mundo (-100 a +100 no x e z)
        ctx.strokeStyle = '#222';
        ctx.lineWidth = 2;
        ctx.strokeRect(-100 * scale, -100 * scale, 200 * scale, 200 * scale);

        // Desenha celeiro (aproximado, usando os valores do FarmLevel.ts)
        ctx.fillStyle = '#8B4513';
        // Celeiro fica de -10 a 10 no X e -15 a 15 no Z
        ctx.fillRect(-10 * scale, -15 * scale, 20 * scale, 30 * scale);

        // Desenha inimigos
        ctx.fillStyle = 'red';
        for (const enemy of enemies) {
            if (!enemy.isDead) {
                const pos = enemy.mesh.position;
                ctx.beginPath();
                ctx.arc(pos.x * scale, pos.z * scale, 3, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.restore();

        // Desenha Player fixo no centro do minimapa
        ctx.save();
        ctx.translate(width / 2, height / 2);
        
        // Rotação da setinha indicando onde o player está olhando
        // No THREE.js, olhar para "frente" é olhar no eixo -Z. Então precisamos ajustar o ângulo.
        ctx.rotate(-playerRot.y + Math.PI); 

        ctx.fillStyle = '#00ff00';
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4, 4);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
    }

    private drawFullMap(playerPos: THREE.Vector3, playerRot: THREE.Euler, enemies: Enemy[]) {
        const ctx = this.fullmapCtx;
        const width = this.fullmapCanvas.width;
        const height = this.fullmapCanvas.height;

        ctx.clearRect(0, 0, width, height);

        // Fundo do mapa completo
        ctx.fillStyle = '#111811';
        ctx.fillRect(0, 0, width, height);

        // A proporção: Canvas 600px cobre Mundo 200m -> scale = 3
        const scale = width / this.worldSize;
        
        ctx.save();
        // Centraliza origem no meio do canvas (-100 a 100 mundo vira -300 a 300 tela centrada)
        ctx.translate(width / 2, height / 2);

        // Desenha base do mapa
        ctx.strokeStyle = '#334433';
        ctx.lineWidth = 2;
        // Desenha grades
        for (let i = -100; i <= 100; i += 20) {
            ctx.beginPath();
            ctx.moveTo(i * scale, -100 * scale);
            ctx.lineTo(i * scale, 100 * scale);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-100 * scale, i * scale);
            ctx.lineTo(100 * scale, i * scale);
            ctx.stroke();
        }

        // Celeiro principal
        ctx.fillStyle = '#8B4513';
        ctx.fillRect(-10 * scale, -15 * scale, 20 * scale, 30 * scale);

        // Desenha inimigos
        ctx.fillStyle = 'red';
        for (const enemy of enemies) {
            if (!enemy.isDead) {
                const pos = enemy.mesh.position;
                ctx.beginPath();
                ctx.arc(pos.x * scale, pos.z * scale, 4, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Desenha Player
        ctx.save();
        ctx.translate(playerPos.x * scale, playerPos.z * scale);
        ctx.rotate(-playerRot.y + Math.PI); 
        ctx.fillStyle = '#00ff00';
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(6, 6);
        ctx.lineTo(-6, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.restore();
    }
}
