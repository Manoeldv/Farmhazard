import * as THREE from 'three';

export class TextureManager {
    private textureLoader = new THREE.TextureLoader();
    private textures: { [key: string]: THREE.Texture } = {};

    constructor() {
        this.textures['ground'] = this.loadOrGenerate('/textures/ground.jpg', this.generateGrassTexture.bind(this));
        this.textures['wood'] = this.loadOrGenerate('/textures/wood.jpg', this.generateWoodTexture.bind(this));
        this.textures['skin'] = this.loadOrGenerate('/textures/skin.jpg', () => this.generateSolidTexture('#FAD6B1'));
        this.textures['clothes'] = this.loadOrGenerate('/textures/clothes.jpg', () => this.generateSolidTexture('#2E8B57'));
        this.textures['roof'] = this.loadOrGenerate('/textures/roof.jpg', () => this.generateSolidTexture('#8B0000'));
        this.textures['leaves'] = this.loadOrGenerate('/textures/leaves.jpg', () => this.generateSolidTexture('#006400'));
    }

    public getTexture(name: string): THREE.Texture {
        return this.textures[name];
    }

    private loadOrGenerate(url: string, fallbackGenerator: () => THREE.CanvasTexture): THREE.Texture {
        const texture = fallbackGenerator();
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;

        this.textureLoader.load(
            url,
            (loadedTex) => {
                const canvas = texture.image;
                const ctx = canvas.getContext('2d');
                if (ctx && loadedTex.image) {
                    ctx.drawImage(loadedTex.image, 0, 0, canvas.width, canvas.height);
                }
                texture.needsUpdate = true;
            },
            undefined,
            () => {
                // Mantém o fallback
            }
        );

        return texture;
    }

    private generateGrassTexture(): THREE.CanvasTexture {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d')!;
        
        ctx.fillStyle = '#228B22'; // Forest Green
        ctx.fillRect(0, 0, 256, 256);
        
        // Ruído simples
        for (let i = 0; i < 5000; i++) {
            const x = Math.random() * 256;
            const y = Math.random() * 256;
            ctx.fillStyle = Math.random() > 0.5 ? '#006400' : '#32CD32'; // Dark green ou Lime green
            ctx.fillRect(x, y, 2, 2);
        }
        
        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        return texture;
    }

    private generateWoodTexture(): THREE.CanvasTexture {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d')!;
        
        ctx.fillStyle = '#8B4513'; // Saddle Brown
        ctx.fillRect(0, 0, 256, 256);
        
        // Listras horizontais
        for (let y = 0; y < 256; y += 4) {
            ctx.fillStyle = Math.random() > 0.5 ? '#A0522D' : '#654321';
            ctx.fillRect(0, y, 256, 2);
        }
        
        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        return texture;
    }

    private generateSolidTexture(colorStr: string): THREE.CanvasTexture {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = colorStr;
        ctx.fillRect(0, 0, 16, 16);
        
        // Adiciona um micro-ruído para a luz funcionar melhor
        ctx.fillStyle = 'rgba(0,0,0,0.05)';
        for (let i=0; i<10; i++) ctx.fillRect(Math.random()*16, Math.random()*16, 2, 2);

        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        return texture;
    }
}
