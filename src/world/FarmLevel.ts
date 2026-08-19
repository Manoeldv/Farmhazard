import * as THREE from 'three';
import { TextureManager } from '../graphics/TextureManager';
import { Pathfinder } from '../utils/Pathfinder';

export class FarmLevel {
    public scene: THREE.Scene;
    public obstacles: THREE.Box3[] = [];
    public obstacleMeshes: THREE.Mesh[] = [];
    public walkableMeshes: THREE.Mesh[] = [];
    public pathfinder!: Pathfinder;
    private textureManager: TextureManager;
    
    // Lista de objetos interativos (portas, loot, etc.) para o GameManager usar depois
    public interactiveObjects: any[] = [];
    
    // Moinho para animar no update
    private windmillBlades?: THREE.Group;

    constructor(textureManager: TextureManager) {
        this.textureManager = textureManager;
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xd0e0e3); // Céu nublado 08:00 AM
        // Neblina mais densa nas bordas (400x400 = visão max ~200m do centro)
        this.scene.fog = new THREE.FogExp2(0xd0e0e3, 0.007); 

        this.setupLights();
        this.buildGround();
        
        this.buildEntrance();
        this.buildMainHouse();
        this.buildBarn();
        this.buildStable();
        this.buildSilos();
        this.buildCornField();
        this.buildLake();
        this.buildGarage();
        this.buildCaretakerCabin();
        this.buildWindmill();
        this.buildWatchtower();
        
        this.buildBordersAndVegetation();
        this.buildCovers();

        this.pathfinder = new Pathfinder(this);
    }

    private setupLights() {
        const ambientLight = new THREE.AmbientLight(0xfff4e6, 0.55); // Luz do sol matinal
        this.scene.add(ambientLight);

        const dirLight = new THREE.DirectionalLight(0xfff4e6, 1.0);
        dirLight.position.set(150, 150, -100); // Leste/Nordeste (Manhã)
        dirLight.castShadow = true;
        
        dirLight.shadow.mapSize.width = 4096;
        dirLight.shadow.mapSize.height = 4096;
        dirLight.shadow.camera.near = 10;
        dirLight.shadow.camera.far = 500;
        dirLight.shadow.camera.left = -200;
        dirLight.shadow.camera.right = 200;
        dirLight.shadow.camera.top = 200;
        dirLight.shadow.camera.bottom = -200;
        dirLight.shadow.bias = -0.001;
        this.scene.add(dirLight);
    }

    private buildGround() {
        const size = 200;
        const segments = 64;
        const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
        
        // Simular relevo natural (pequenas elevações)
        const posAttribute = geometry.attributes.position;
        for (let i = 0; i < posAttribute.count; i++) {
            const x = posAttribute.getX(i);
            const y = posAttribute.getY(i);
            // Elevações suaves nas bordas, mais plano no centro
            const dist = Math.sqrt(x*x + y*y);
            let z = 0;
            if (dist > 30) {
                // Amplitude reduzida para 0.1m para evitar que o chão suba/desça além das paredes das casas (voando/enterradas)
                z = Math.sin(x / 10) * Math.cos(y / 10) * 0.1;
                // Deixa o milharal e construções relativamente planos
                if (x > -75 && x < 75 && y < -25) z *= 0.2; // Norte (Milho, Silos)
                if (x > -25 && x < 25 && y > -25 && y < 25) z *= 0.1; // Centro (Casa)
            }
            posAttribute.setZ(i, z);
        }
        geometry.computeVertexNormals();

        const material = new THREE.MeshStandardMaterial({ 
            map: this.textureManager.getTexture('ground'),
            roughness: 0.9,
            metalness: 0.05
        });
        const ground = new THREE.Mesh(geometry, material);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);
        this.walkableMeshes.push(ground);
        
        // Estradas de terra batida (Apenas visual com Decals/Planos)
        const roadGeom = new THREE.PlaneGeometry(10, 180);
        const roadMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 1.0, polygonOffset: true, polygonOffsetFactor: -1 });
        const road = new THREE.Mesh(roadGeom, roadMat);
        road.rotation.x = -Math.PI / 2;
        road.position.set(0, 0.05, 100);
        this.scene.add(road);
    }

    private addObstacle(mesh: THREE.Mesh | THREE.Group) {
        mesh.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
            }
        });
        this.scene.add(mesh);
        mesh.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(mesh);
        this.obstacles.push(box);
        if ((mesh as THREE.Mesh).isMesh) this.obstacleMeshes.push(mesh as THREE.Mesh);
    }

    private createWall(x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, rotX = 0, rotY = 0, rotZ = 0, isWalkable = false) {
        const geom = new THREE.BoxGeometry(w, h, d);
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(x, y, z);
        if (rotX) mesh.rotation.x = rotX;
        if (rotY) mesh.rotation.y = rotY;
        if (rotZ) mesh.rotation.z = rotZ;
        
        if (isWalkable) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            this.scene.add(mesh);
            mesh.updateMatrixWorld(true);
            this.walkableMeshes.push(mesh);
        } else {
            this.addObstacle(mesh);
        }
        return mesh;
    }

    private buildEntrance() {
        const matWood = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('wood'), roughness: 0.9 });
        
        // Portão Duplo
        this.createWall(-5, 2, 95, 10, 4, 0.5, matWood); // Esq
        this.createWall(5, 2, 95, 10, 4, 0.5, matWood);  // Dir
        
        // Placa
        this.createWall(12, 3, 95, 4, 1.5, 0.2, matWood);
        this.createWall(12, 1, 95, 0.5, 2, 0.5, matWood); // Poste da placa
        
        // Caixa de correio
        this.createWall(15, 1.5, 96, 0.8, 0.6, 1.2, matWood);
        this.createWall(15, 0.5, 96, 0.2, 1, 0.2, matWood);
        
        // Poste de luz rural
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.8 });
        this.createWall(-12, 3, 95, 0.4, 6, 0.4, poleMat);
        this.createWall(-11, 5.8, 95, 2, 0.2, 0.2, poleMat);
        // Luzinha
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3), new THREE.MeshBasicMaterial({ color: 0xffffee }));
        bulb.position.set(-10, 5.6, 95);
        this.scene.add(bulb);
    }

    private buildMainHouse() {
        const matWood = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('wood'), roughness: 0.9 });
        const matRoof = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('roof'), roughness: 0.8 });
        
        const cx = 0;
        const cz = 0;
        
        // Casa principal: 24x20. Dois andares de 5m cada (h=10).
        // Paredes externas
        this.createWall(cx, 5, cz - 10, 24, 10, 1, matWood); // Fundo
        this.createWall(cx - 12, 5, cz, 1, 10, 20, matWood); // Esquerda
        this.createWall(cx + 12, 5, cz, 1, 10, 20, matWood); // Direita
        
        // Frente (Varanda e porta)
        this.createWall(cx - 8, 5, cz + 10, 8, 10, 1, matWood); // Frente Esq
        this.createWall(cx + 8, 5, cz + 10, 8, 10, 1, matWood); // Frente Dir
        this.createWall(cx, 8, cz + 10, 8, 4, 1, matWood);      // Acima da porta

        // Piso 2o Andar (Deixando um buraco para a escada na esquerda)
        this.createWall(cx + 2, 5, cz, 20, 0.5, 20, matWood, 0, 0, 0, true); // Lado direito maior
        this.createWall(cx - 10, 5, cz - 6.5, 4, 0.5, 7, matWood, 0, 0, 0, true); // Fundo esquerdo
        
        // Teto plano (base do telhado)
        this.createWall(cx, 10.25, cz, 25, 0.5, 21, matWood);

        // Telhado de barro (Vermelho)
        const roofGeom = new THREE.ConeGeometry(20, 8, 4);
        const roof = new THREE.Mesh(roofGeom, matRoof);
        roof.position.set(cx, 14, cz);
        roof.rotation.y = Math.PI / 4;
        this.addObstacle(roof);
        
        // Chaminé
        const matBrick = new THREE.MeshStandardMaterial({ color: 0x8b3a3a, roughness: 0.9 });
        this.createWall(cx + 10, 12, cz - 5, 2, 8, 2, matBrick);

        // Varanda Frontal
        this.createWall(cx, 0.5, cz + 13, 20, 1, 6, matWood, 0, 0, 0, true); // Deck
        this.createWall(cx - 9, 3, cz + 15, 0.5, 5, 0.5, matWood); // Pilar 1
        this.createWall(cx + 9, 3, cz + 15, 0.5, 5, 0.5, matWood); // Pilar 2
        this.createWall(cx, 5.5, cz + 13, 20, 0.5, 6, matWood);    // Teto Varanda

        // Escada para a varanda (Rampa rotacionada suave). Aumentada a espessura para 1.5 para não ficar frestas.
        this.createWall(cx, 0.5, cz + 17, 6, 1.5, 3, matWood, -Math.atan2(1, 3), 0, 0, true);
        
        // Paredes internas (Térreo)
        // Sala e Cozinha
        this.createWall(cx - 6, 2.5, cz, 12, 5, 0.5, matWood); // Divisória esq
        this.createWall(cx + 6, 2.5, cz, 12, 5, 0.5, matWood); // Divisória dir (porta no meio)
        this.createWall(cx, 4, cz, 4, 2, 0.5, matWood); // Cima da porta
        
        this.createWall(cx + 4, 2.5, cz - 5, 0.5, 5, 10, matWood); // Quarto/Escritório

        // Escada Interna (Rampa suave indo para o fundo). Aumentada espessura para 1.5.
        this.createWall(cx - 8, 2.5, cz + 2, 3, 1.5, 10, matWood, Math.atan2(5, 10), 0, 0, true);
        
        // Adicionando interação (Loot de exemplo na casa)
        this.addInteractiveLoot(cx + 8, 1, cz - 8, 'Documento Antigo');
    }

    private buildBarn() {
        const matRedWood = new THREE.MeshStandardMaterial({ color: 0x8B0000, map: this.textureManager.getTexture('wood'), roughness: 0.9 });
        const cx = -40;
        const cz = -10;
        const h = 12;

        this.createWall(cx, h/2, cz - 15, 30, h, 1, matRedWood); // Fundo
        this.createWall(cx - 15, h/2, cz, 1, h, 30, matRedWood); // Esq
        this.createWall(cx + 15, h/2, cz, 1, h, 30, matRedWood); // Dir
        
        // Frente com portão grande
        this.createWall(cx - 10, h/2, cz + 15, 10, h, 1, matRedWood); 
        this.createWall(cx + 10, h/2, cz + 15, 10, h, 1, matRedWood); 
        this.createWall(cx, 10, cz + 15, 10, 4, 1, matRedWood); // Cima da porta

        // Mezanino interno (ocupando o fundo)
        this.createWall(cx, 6, cz - 10, 30, 0.5, 10, matRedWood, 0, 0, 0, true);
        // Escada do mezanino (virada para frente) - Espessura aumentada para 1.5
        this.createWall(cx - 10, 3, cz - 2, 3, 1.5, 10, matRedWood, Math.atan2(6, 10), 0, 0, true);

        // Teto
        const roofGeom = new THREE.ConeGeometry(24, 10, 4);
        const roof = new THREE.Mesh(roofGeom, matRedWood);
        roof.position.set(cx, 17, cz);
        roof.rotation.y = Math.PI / 4;
        this.addObstacle(roof);

        // Fardos de feno (Coberturas)
        const hayMat = new THREE.MeshStandardMaterial({ color: 0xDAA520, roughness: 1.0 });
        this.createWall(cx + 8, 1, cz - 10, 4, 2, 4, hayMat);
        this.createWall(cx + 8, 3, cz - 10, 2, 2, 2, hayMat);
        
        // Trator Antigo Genérico
        const tractorMat = new THREE.MeshStandardMaterial({ color: 0x228B22, roughness: 0.6 });
        this.createWall(cx, 1.5, cz, 4, 3, 8, tractorMat);
        this.createWall(cx, 4, cz - 2, 3, 2, 3, tractorMat); // Cabine
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
        this.createWall(cx - 2.5, 1.5, cz - 3, 1, 3, 3, wheelMat); // Roda tras esq
        this.createWall(cx + 2.5, 1.5, cz - 3, 1, 3, 3, wheelMat); // Roda tras dir
    }

    private buildStable() {
        const matWood = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('wood'), roughness: 0.9 });
        const cx = 40;
        const cz = 0;
        
        // Telhado longo apoiado em pilares
        this.createWall(cx, 6, cz, 20, 0.5, 40, matWood); // Teto
        
        // Pilares
        for(let i=0; i<5; i++) {
            this.createWall(cx - 9, 3, cz - 18 + (i * 9), 0.5, 6, 0.5, matWood);
            this.createWall(cx + 9, 3, cz - 18 + (i * 9), 0.5, 6, 0.5, matWood);
        }

        // Parede de fundo do estábulo
        this.createWall(cx + 10, 3, cz, 1, 6, 40, matWood);
        
        // Divisórias das baias
        for(let i=0; i<4; i++) {
            this.createWall(cx, 2, cz - 13.5 + (i * 9), 20, 4, 0.5, matWood);
        }
    }

    private buildSilos() {
        const matMetal = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.4, metalness: 0.6 });
        
        for (let i = 0; i < 2; i++) {
            const sx = -25 + (i * 12);
            const sz = -50;
            
            const geom = new THREE.CylinderGeometry(5, 5, 25, 16);
            const silo = new THREE.Mesh(geom, matMetal);
            silo.position.set(sx, 12.5, sz);
            this.addObstacle(silo);
            
            // Teto do silo
            const roofGeom = new THREE.ConeGeometry(5.5, 4, 16);
            const roof = new THREE.Mesh(roofGeom, matMetal);
            roof.position.set(sx, 27, sz);
            this.scene.add(roof);
            
            // Escada lateral (simplificada como uma rampa super íngreme para o jogador poder subir)
            this.createWall(sx + 5.5, 12.5, sz, 1, 0.5, 26, matMetal, Math.PI/2 - 0.1, 0, 0, true);
            // Plataforma no topo
            this.createWall(sx, 25, sz + 5, 4, 0.5, 4, matMetal, 0, 0, 0, true);
        }
    }

    private buildLake() {
        const geom = new THREE.CircleGeometry(15, 32);
        const mat = new THREE.MeshStandardMaterial({ color: 0x1E90FF, transparent: true, opacity: 0.7, roughness: 0.1 });
        const lake = new THREE.Mesh(geom, mat);
        lake.rotation.x = -Math.PI / 2;
        lake.position.set(30, 0.1, 60);
        this.scene.add(lake);
        
        // Píer
        const matWood = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('wood'), roughness: 0.9 });
        this.createWall(30, 0.5, 45, 4, 0.5, 15, matWood, 0, 0, 0, true); // Passarela
        
        // Barco
        this.createWall(30, 0.5, 55, 3, 1, 6, matWood); 
    }

    private buildGarage() {
        const matWood = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('wood'), roughness: 0.9 });
        const cx = -50;
        const cz = 50;
        
        this.createWall(cx, 4, cz - 10, 20, 8, 1, matWood); // Fundo
        this.createWall(cx - 10, 4, cz, 1, 8, 20, matWood); // Esq
        this.createWall(cx + 10, 4, cz, 1, 8, 20, matWood); // Dir
        this.createWall(cx, 8.5, cz, 22, 1, 22, matWood);   // Teto plano
        
        // Caixas e barris
        this.createWall(cx - 5, 1, cz - 5, 2, 2, 2, matWood);
        this.createWall(cx - 5, 3, cz - 5, 2, 2, 2, matWood);
        
        this.addInteractiveLoot(cx + 5, 1, cz - 5, 'Granadas');
    }

    private buildCaretakerCabin() {
        const matWood = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('wood'), roughness: 0.9 });
        const cx = 60;
        const cz = 70;
        
        this.createWall(cx, 3, cz - 6, 12, 6, 1, matWood);
        this.createWall(cx - 6, 3, cz, 1, 6, 12, matWood);
        this.createWall(cx + 6, 3, cz, 1, 6, 12, matWood);
        
        // Frente com porta vazada
        this.createWall(cx - 4, 3, cz + 6, 4, 6, 1, matWood);
        this.createWall(cx + 4, 3, cz + 6, 4, 6, 1, matWood);
        this.createWall(cx, 5, cz + 6, 4, 2, 1, matWood);
        
        const roof = new THREE.Mesh(new THREE.ConeGeometry(10, 4, 4), matWood);
        roof.position.set(cx, 8, cz);
        roof.rotation.y = Math.PI / 4;
        this.addObstacle(roof);
        
        this.addInteractiveLoot(cx, 1, cz - 3, 'Kit Médico');
    }

    private buildWindmill() {
        const matMetal = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.6 });
        const cx = 50;
        const cz = -50;
        
        // Torre
        this.createWall(cx, 15, cz, 2, 30, 2, matMetal);
        
        // Cabeça
        this.windmillBlades = new THREE.Group();
        this.windmillBlades.position.set(cx, 30, cz + 1.5);
        
        for (let i = 0; i < 4; i++) {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 12, 0.2), matMetal);
            blade.position.y = 6;
            
            const pivot = new THREE.Group();
            pivot.rotation.z = (Math.PI / 2) * i;
            pivot.add(blade);
            this.windmillBlades.add(pivot);
        }
        
        this.scene.add(this.windmillBlades);
    }

    private buildWatchtower() {
        const matWood = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('wood'), roughness: 0.9 });
        const cx = -75;
        const cz = 0;
        
        // Pernas
        this.createWall(cx - 3, 5, cz - 3, 0.5, 10, 0.5, matWood);
        this.createWall(cx + 3, 5, cz - 3, 0.5, 10, 0.5, matWood);
        this.createWall(cx - 3, 5, cz + 3, 0.5, 10, 0.5, matWood);
        this.createWall(cx + 3, 5, cz + 3, 0.5, 10, 0.5, matWood);
        
        // Plataforma
        this.createWall(cx, 10, cz, 8, 0.5, 8, matWood, 0, 0, 0, true);
        
        // Proteção
        this.createWall(cx, 11, cz - 4, 8, 1, 0.5, matWood);
        this.createWall(cx, 11, cz + 4, 8, 1, 0.5, matWood);
        this.createWall(cx - 4, 11, cz, 0.5, 1, 8, matWood);
        this.createWall(cx + 4, 11, cz, 0.5, 1, 8, matWood);
        
        // Escada (rampa longa) - Espessura aumentada para 1.5
        this.createWall(cx, 5, cz + 10, 2, 1.5, 20, matWood, -Math.atan2(10, 18), 0, 0, true);
    }

    private buildCornField() {
        const cx = 0;
        const cz = -75;
        // Área: 100x40
        const geom = new THREE.CylinderGeometry(0.1, 0.1, 2.5);
        const mat = new THREE.MeshStandardMaterial({ color: 0x9ACD32, roughness: 0.8 });
        
        const instanceCount = 1000;
        const instancedMesh = new THREE.InstancedMesh(geom, mat, instanceCount);
        
        const dummy = new THREE.Object3D();
        for (let i = 0; i < instanceCount; i++) {
            const x = (Math.random() - 0.5) * 100 + cx;
            const z = (Math.random() - 0.5) * 40 + cz;
            
            // Cria um corredor de passagem no meio
            if (x > -10 && x < 10) continue;
            
            dummy.position.set(x, 1.25, z);
            dummy.updateMatrix();
            instancedMesh.setMatrixAt(i, dummy.matrix);
        }
        
        this.scene.add(instancedMesh);
    }

    public isInsideStructure(x: number, z: number): boolean {
        // Zonas de bloqueio principais (limites precisos para não travar os bots nos vãos)
        if (x > -13 && x < 13 && z > -11 && z < 17) return true; // Casa
        if (x > -56 && x < -24 && z > -26 && z < 6) return true; // Celeiro
        if (x > 24 && x < 56 && z > -7 && z < 6) return true; // Estábulo
        if (x > -31 && x < -7 && z > -56 && z < -44) return true; // Silos
        if (x > -61 && x < -39 && z > 39 && z < 61) return true; // Garagem
        if (x > 53 && x < 67 && z > 63 && z < 77) return true; // Cabana do caseiro
        if (x > 48 && x < 52 && z > -52 && z < -48) return true; // Moinho
        if (x > -80 && x < -70 && z > -5 && z < 20) return true; // Torre de vigia
        return false;
    }

    // Usado pela IA para saber se pode ver através/andar no milharal
    public isInsideCornField(x: number, z: number): boolean {
        // cx = 0, cz = -75, tamanho 100x40
        if (x > -50 && x < 50 && z > -95 && z < -55) return true;
        return false;
    }

    private buildBordersAndVegetation() {
        const trunkGeom = new THREE.CylinderGeometry(0.8, 1.2, 8);
        const trunkMat = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('wood'), roughness: 1.0 });
        const leavesGeom = new THREE.ConeGeometry(5, 12, 8);
        const leavesMat = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('leaves'), roughness: 0.8 });

        // InstancedMesh para performance
        const treeCount = 500;
        const iTrunks = new THREE.InstancedMesh(trunkGeom, trunkMat, treeCount);
        const iLeaves = new THREE.InstancedMesh(leavesGeom, leavesMat, treeCount);
        
        const dummy = new THREE.Object3D();
        let idx = 0;
        
        // Espalha árvores pelas bordas formando o limite do mapa
        for (let i = 0; i < treeCount; i++) {
            let x = (Math.random() - 0.5) * 200;
            let z = (Math.random() - 0.5) * 200;
            
            // Empurra para as bordas (se cair no meio, joga para a borda)
            if (Math.abs(x) < 80 && Math.abs(z) < 80) {
                if (Math.random() > 0.5) {
                    x = (x > 0 ? 1 : -1) * (80 + Math.random() * 20);
                } else {
                    z = (z > 0 ? 1 : -1) * (80 + Math.random() * 20);
                }
            }
            
            // Deixa a entrada sul livre
            if (z > 80 && Math.abs(x) < 20) continue;
            // Previne surgir dentro de construções (caso caia no meio)
            if (this.isInsideStructure(x, z)) continue;

            dummy.position.set(x, 4, z);
            dummy.updateMatrix();
            iTrunks.setMatrixAt(idx, dummy.matrix);
            
            dummy.position.set(x, 12, z);
            dummy.updateMatrix();
            iLeaves.setMatrixAt(idx, dummy.matrix);
            
            // Colisão da árvore
            const treeBox = new THREE.Box3();
            treeBox.min.set(x - 1.0, 0, z - 1.0); // Raio de bloqueio de 1 metro
            treeBox.max.set(x + 1.0, 15, z + 1.0);
            this.obstacles.push(treeBox);
            
            idx++;
        }
        
        this.scene.add(iTrunks);
        this.scene.add(iLeaves);
        
        // Paredão/Horizonte para tampar o limbo (estrutura levíssima)
        const bgGeom = new THREE.CylinderGeometry(140, 140, 60, 32, 1, true);
        const bgMat = new THREE.MeshBasicMaterial({ color: 0x4a6b4a, side: THREE.BackSide, fog: true }); // Verde escuro floresta
        const horizon = new THREE.Mesh(bgGeom, bgMat);
        horizon.position.y = 20;
        this.scene.add(horizon);
        
        // Paredes invisíveis físicas nas bordas
        const invMat = new THREE.MeshBasicMaterial({ visible: false });
        this.createWall(0, 10, -100, 200, 20, 5, invMat); // Norte
        this.createWall(0, 10, 100, 200, 20, 5, invMat);  // Sul
        this.createWall(-100, 10, 0, 5, 20, 200, invMat); // Esq
        this.createWall(100, 10, 0, 5, 20, 200, invMat);  // Dir
    }

    private buildCovers() {
        const mat = new THREE.MeshStandardMaterial({ map: this.textureManager.getTexture('wood'), roughness: 1.0 });
        
        // Coberturas aleatórias para tiroteio
        for (let i = 0; i < 20; i++) {
            const x = (Math.random() - 0.5) * 150;
            const z = (Math.random() - 0.5) * 150;
            if (this.isInsideStructure(x, z)) continue;
            this.createWall(x, 1, z, 2, 2, 2, mat);
        }
    }

    private addInteractiveLoot(x: number, y: number, z: number, id: string) {
        const geom = new THREE.BoxGeometry(1, 1, 1);
        const mat = new THREE.MeshStandardMaterial({ color: 0xffd700 });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { interactive: true, lootId: id };
        this.scene.add(mesh);
        this.interactiveObjects.push(mesh);
    }

    public update(delta: number) {
        if (this.windmillBlades) {
            this.windmillBlades.rotation.z += 0.5 * delta;
        }
    }
}
