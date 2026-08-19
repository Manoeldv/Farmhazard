import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Renderer } from '../graphics/Renderer';
import { FarmLevel } from '../world/FarmLevel';
import { Player } from '../entities/Player';
import { Enemy } from '../entities/Enemy';
import { UIManager } from '../ui/UIManager';
import { SoundManager } from '../audio/SoundManager';
import { TextureManager } from '../graphics/TextureManager';
import { AssetManager } from '../graphics/AssetManager';
import { MapManager } from '../ui/MapManager';
import { WEAPON_CONFIG } from '../entities/Player';
import type { WeaponType } from '../entities/Player';

type GameState = 'START' | 'PLAYING' | 'INVENTORY' | 'MAP' | 'SETTINGS' | 'GAMEOVER' | 'VICTORY';

type PickupType = WeaponType | 'ammo_rifle' | 'ammo_pistol' | 'ammo_sniper' | 'ammo_shotgun' | 'ammo_carbine' | 'ammo_smg' | 'medkit';

interface Pickup {
    mesh: THREE.Mesh;
    type: PickupType;
    amount?: number;
}

export class GameManager {
    private renderer: Renderer;
    private level: FarmLevel;
    private player: Player;
    private enemies: Enemy[] = [];
    private ui: UIManager;
    private mapManager: MapManager;
    private soundManager: SoundManager;
    private textureManager: TextureManager;
    private assetManager: AssetManager;
    
    private state: GameState = 'START';
    private clock = new THREE.Clock();
    private isShooting: boolean = false;
    
    // Trilhas de tiro
    private trails: { line: THREE.Line, timer: number }[] = [];
    private grenades: { mesh: THREE.Mesh | THREE.Group, velocity: THREE.Vector3, timer: number, type?: 'explosive' | 'smoke' }[] = [];
    private smokes: { mesh: THREE.Group, timer: number, maxTimer: number }[] = [];
    private mines: { mesh: THREE.Mesh }[] = [];
    private pickups: Pickup[] = [];
    
    private isTrainingMode = false;

    constructor() {
        this.textureManager = new TextureManager();
        this.assetManager = new AssetManager();
        this.renderer = new Renderer();
        this.level = new FarmLevel(this.textureManager); // Default level
        this.soundManager = new SoundManager(this.renderer.camera);
        this.mapManager = new MapManager();
        this.player = new Player(this.renderer.camera, document.body, this.soundManager, this.assetManager);
        this.ui = new UIManager();

        this.setupEventListeners();
        this.loadSettings();
    }

    public async init() {
        this.ui.showLoadingScreen();
        
        const startBtn = document.getElementById('start-game-btn') as HTMLButtonElement;
        if (startBtn) {
            startBtn.innerText = "CARREGANDO...";
            startBtn.disabled = true;
        }

        // Carrega modelos pesados antes de instanciar os inimigos
        await this.assetManager.loadAll((percent) => {
            this.ui.updateLoadingProgress(percent);
        });
        
        // Inicializa o modelo do player após o carregamento dos assets!
        this.player.initModels();

        // Agora que os assets carregaram, pegamos o mesh do Player e adicionamos à cena
        const playerMesh = this.player.getMesh();
        if (playerMesh) {
            this.level.scene.add(playerMesh);
        }

        if (startBtn) {
            startBtn.innerText = "INICIAR";
            startBtn.disabled = false;
        }

        this.ui.hideLoadingScreen();
        this.ui.showStartScreen();

        this.spawnPickups();
        this.renderer.webglRenderer.setAnimationLoop(() => this.update());
    }

    private spawnEnemies(amount: number, isPropray: boolean) {
        const numEnemies = amount;
        let spawned = 0;
        let attempts = 0;

        while (spawned < numEnemies && attempts < 100) {
            attempts++;
            
            // O mapa tem 100x100, então nascem em uma área de -45 a 45
            const randomX = (Math.random() - 0.5) * 90;
            const randomZ = (Math.random() - 0.5) * 90;
            
            // Nao nascer muito perto do player (centro 0,0)
            if (Math.abs(randomX) < 15 && Math.abs(randomZ) < 15) continue;

            const pos = new THREE.Vector3(randomX, 0, randomZ);
            
            // Criar caixa de colisão virtual para checar obstáculos
            const enemyBox = new THREE.Box3().setFromCenterAndSize(
                new THREE.Vector3(pos.x, pos.y + 0.9, pos.z),
                new THREE.Vector3(0.8, 1.8, 0.8)
            );

            let hasCollision = false;
            for (const box of this.level.obstacles) {
                if (enemyBox.intersectsBox(box)) {
                    hasCollision = true;
                    break;
                }
            }

            if (!hasCollision) {
                const enemy = new Enemy(pos, this.soundManager, this.textureManager, this.assetManager, this.level);
                if (isPropray) {
                    enemy.health = 200; // Dobro de vida
                    // (Lógica adicional de dano do inimigo pode ser feita no Enemy.ts)
                }
                this.enemies.push(enemy);
                this.level.scene.add(enemy.mesh);
                spawned++;
            }
        }
    }

    public makeNoise(origin: THREE.Vector3, radius: number) {
        // Alerta todos os inimigos próximos sobre o som
        for (const enemy of this.enemies) {
            if (!enemy.isDead) {
                const dist = enemy.mesh.position.distanceTo(origin);
                if (dist <= radius) {
                    enemy.hearSound(origin);
                }
            }
        }
    }

    private setupEventListeners() {
        let selectedDiff = 'easy';
        let selectedWpn = 'ak47';

        document.querySelectorAll('.diff-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
                const target = e.target as HTMLElement;
                target.classList.add('active');
                selectedDiff = target.getAttribute('data-diff') || 'easy';
            });
        });

        document.querySelectorAll('.wpn-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.wpn-btn').forEach(b => b.classList.remove('active'));
                const target = e.target as HTMLElement;
                target.classList.add('active');
                selectedWpn = target.getAttribute('data-wpn') || 'ak47';
            });
        });

        document.getElementById('start-game-btn')?.addEventListener('click', () => {
            if (this.state === 'START') {
                this.startGame(selectedDiff, selectedWpn);
            }
        });

        document.getElementById('training-camp-btn')?.addEventListener('click', () => {
            if (this.state === 'START') {
                this.startGame('training', selectedWpn);
            }
        });

        // Eventos do PointerLock (pausar quando sair)
        this.player.controls.addEventListener('lock', () => {
            if (this.state !== 'GAMEOVER' && this.state !== 'VICTORY') {
                this.state = 'PLAYING';
                this.soundManager.init();
                this.soundManager.resume();
                this.soundManager.playAmbient();
                this.ui.showHUD();
            }
        });

        this.player.controls.addEventListener('unlock', () => {
            if (this.state === 'PLAYING') {
                this.state = 'SETTINGS';
                this.ui.showSettingsScreen();
            }
        });

        document.getElementById('btn-resume')?.addEventListener('click', () => {
            if (this.state === 'SETTINGS') {
                this.player.controls.lock();
            }
        });

        // Configurações de Sensibilidade
        const sensSlider = document.getElementById('sens-slider') as HTMLInputElement;
        const sensValue = document.getElementById('sens-value')!;
        sensSlider?.addEventListener('input', (e) => {
            const val = parseFloat((e.target as HTMLInputElement).value);
            sensValue.innerText = val.toFixed(1);
            this.player.controls.pointerSpeed = val;
            localStorage.setItem('game_sens', val.toString());
        });

        // Configurações de Áudio
        const masterVolSlider = document.getElementById('master-vol-slider') as HTMLInputElement;
        const masterVolValue = document.getElementById('master-vol-value')!;
        masterVolSlider?.addEventListener('input', (e) => {
            const val = parseFloat((e.target as HTMLInputElement).value);
            masterVolValue.innerText = `${Math.round(val * 100)}%`;
            this.soundManager.setMasterVolume(val);
            localStorage.setItem('game_master_vol', val.toString());
        });

        const musicVolSlider = document.getElementById('music-vol-slider') as HTMLInputElement;
        const musicVolValue = document.getElementById('music-vol-value')!;
        musicVolSlider?.addEventListener('input', (e) => {
            const val = parseFloat((e.target as HTMLInputElement).value);
            musicVolValue.innerText = `${Math.round(val * 100)}%`;
            this.soundManager.setMusicVolume(val);
            localStorage.setItem('game_music_vol', val.toString());
        });

        const sfxVolSlider = document.getElementById('sfx-vol-slider') as HTMLInputElement;
        const sfxVolValue = document.getElementById('sfx-vol-value')!;
        sfxVolSlider?.addEventListener('input', (e) => {
            const val = parseFloat((e.target as HTMLInputElement).value);
            sfxVolValue.innerText = `${Math.round(val * 100)}%`;
            this.soundManager.setSFXVolume(val);
            localStorage.setItem('game_sfx_vol', val.toString());
        });

        // Configuração de Teclas
        const keyBtns = document.querySelectorAll('.key-btn');
        let listeningBtn: HTMLElement | null = null;
        let listeningAction: string | null = null;

        keyBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = e.target as HTMLElement;
                const action = target.id.replace('btn-', '');
                if (listeningBtn) listeningBtn.classList.remove('listening');
                target.classList.add('listening');
                target.innerText = '...';
                listeningBtn = target;
                listeningAction = action;
            });
        });

        // Teclado geral
        document.addEventListener('keydown', (e) => {
            // Evita que teclas como Ctrl, Alt, F10 ou atalhos do navegador atrapalhem no menu
            if (this.state === 'SETTINGS' && e.code !== 'F5' && e.code !== 'F12') {
                e.preventDefault();
            }

            // Se estamos configurando uma tecla:
            if (listeningBtn && listeningAction) {
                e.preventDefault();
                if (e.code === 'Escape') {
                    // Cancela
                    listeningBtn.innerText = this.player.keyMap[listeningAction];
                } else {
                    this.player.keyMap[listeningAction] = e.code;
                    listeningBtn.innerText = e.code;
                    localStorage.setItem('game_keys', JSON.stringify(this.player.keyMap));
                }
                listeningBtn.classList.remove('listening');
                listeningBtn = null;
                listeningAction = null;
                return;
            }

            if (e.code === 'Escape' && this.state === 'SETTINGS') {
                e.preventDefault();
                this.player.controls.lock();
            } else if (e.code === this.player.keyMap.inventory) {
                e.preventDefault();
                if (this.state === 'PLAYING') {
                    this.state = 'INVENTORY';
                    this.player.controls.unlock();
                    this.ui.showInventory(this.player);
                } else if (this.state === 'INVENTORY') {
                    this.player.controls.lock();
                }
            } else if (e.code === this.player.keyMap.map) {
                e.preventDefault();
                if (this.state === 'PLAYING') {
                    this.state = 'MAP';
                    this.player.controls.unlock();
                    this.ui.showMap();
                } else if (this.state === 'MAP') {
                    this.player.controls.lock();
                }
            } else if (e.code === this.player.keyMap.grenade && this.state === 'PLAYING') {
                this.throwGrenade('explosive');
            } else if (e.code === this.player.keyMap.smoke && this.state === 'PLAYING') {
                this.throwGrenade('smoke');
            } else if (e.code === 'Enter' && (this.state === 'GAMEOVER' || this.state === 'VICTORY')) {
                location.reload(); // Reinicia o jogo
            } else if (e.code === this.player.keyMap.interact) {
                this.interact();
            } else if (e.code === 'KeyV' && this.state === 'PLAYING') {
                this.player.toggleCameraView();
                // Mostra notificação na UI
                this.ui.showInteraction(this.player.isThirdPerson ? "Câmera: Terceira Pessoa" : "Câmera: Primeira Pessoa");
                setTimeout(() => this.ui.showInteraction(null), 2000);
            }
        });
        
        // Atirar interceptado no PLAYING
        document.addEventListener('mousedown', (e) => {
            if (this.state === 'PLAYING' && e.button === 0) {
                this.isShooting = true;
                const actuallyShot = this.player.shoot(false); // Clique inicial
                if (actuallyShot) {
                    this.handleShooting();
                }
            }
        });

        document.addEventListener('mouseup', (e) => {
            if (e.button === 0) {
                this.isShooting = false;
            }
        });
    }

    private spawnTrainingDummies() {
        const distances = [5, 10, 20, 30, 40];
        distances.forEach(d => {
            const pos = new THREE.Vector3(0, 0, -d);
            const dummy = new Enemy(pos, this.soundManager, this.textureManager, this.assetManager, this.level, true);
            dummy.mesh.rotation.y = Math.PI; // Ficam de frente para a origem
            this.enemies.push(dummy);
            this.level.scene.add(dummy.mesh);
        });
    }

    private startGame(diff: string, wpnType: string) {
        // Limpa estado anterior se houver
        this.enemies = [];
        this.pickups = [];
        this.trails = [];
        
        let amount = 30;
        let isPropray = false;

        if (diff === 'training') {
            this.isTrainingMode = true;
            import('../world/TrainingLevel').then(module => {
                this.level = new module.TrainingLevel(this.textureManager) as any;
                this.level.scene.add(this.renderer.camera);
                
                const playerMesh = this.player.getMesh();
                if (playerMesh) this.level.scene.add(playerMesh);
                
                // O player não tem setLevel, então atualizamos manualmente se necessário,
                // mas as colisões de update() são passadas por parâmetro em GameManger.ts!
                
                this.spawnTrainingDummies();
                this.finishStartGame(wpnType);
            });
            return; // Assíncrono
        }

        // Modo normal
        this.isTrainingMode = false;
        this.level = new FarmLevel(this.textureManager);
        this.level.scene.add(this.renderer.camera);
        const playerMesh = this.player.getMesh();
        if (playerMesh) this.level.scene.add(playerMesh);

        if (diff === 'easy') amount = 30;
        else if (diff === 'medium') amount = 50;
        else if (diff === 'hard') amount = 80;
        else if (diff === 'propray') { amount = 120; isPropray = true; }

        this.spawnEnemies(amount, isPropray);
        this.spawnPickups();
        this.finishStartGame(wpnType);
    }

    private finishStartGame(wpnType: string) {
        // Se não for modo de treinamento, spawn aleatório pelo mapa
        if (!this.isTrainingMode && this.level && typeof (this.level as FarmLevel).isInsideStructure === 'function') {
            let spawnFound = false;
            let attempts = 0;
            while (!spawnFound && attempts < 100) {
                attempts++;
                // Mapa encolhido: X e Z de -90 a 90
                const rx = (Math.random() - 0.5) * 180;
                const rz = (Math.random() - 0.5) * 180;
                
                // Não nascer dentro de paredes
                if (!(this.level as FarmLevel).isInsideStructure(rx, rz)) {
                    this.player.controls.object.position.set(rx, 1.7, rz);
                    spawnFound = true;
                }
            }
        }

        // Configura Arma Inicial
        const wType = wpnType as WeaponType;
        const config = WEAPON_CONFIG[wType];
        if (config) {
            const slot = config.type as 'primary' | 'secondary' | 'melee';
            this.player.inventory.weapons[slot] = { type: wType, clip: config.clipSize, reserve: config.reserveSize * 20 }; // Mais munição
            this.player.currentSlot = slot;
            this.player.forceUpdateWeapon();
            this.soundManager.playSwitchWeapon();
        }

        this.player.controls.lock();
        this.ui.updateHUD(this.player);
    }

    private loadSettings() {
        const savedSens = localStorage.getItem('game_sens');
        if (savedSens) {
            const val = parseFloat(savedSens);
            this.player.controls.pointerSpeed = val;
            (document.getElementById('sens-slider') as HTMLInputElement).value = val.toString();
            document.getElementById('sens-value')!.innerText = val.toFixed(1);
        }

        const masterVol = localStorage.getItem('game_master_vol');
        if (masterVol) {
            const val = parseFloat(masterVol);
            this.soundManager.setMasterVolume(val);
            (document.getElementById('master-vol-slider') as HTMLInputElement).value = val.toString();
            document.getElementById('master-vol-value')!.innerText = `${Math.round(val * 100)}%`;
        }

        const musicVol = localStorage.getItem('game_music_vol');
        if (musicVol) {
            const val = parseFloat(musicVol);
            this.soundManager.setMusicVolume(val);
            (document.getElementById('music-vol-slider') as HTMLInputElement).value = val.toString();
            document.getElementById('music-vol-value')!.innerText = `${Math.round(val * 100)}%`;
        }

        const sfxVol = localStorage.getItem('game_sfx_vol');
        if (sfxVol) {
            const val = parseFloat(sfxVol);
            this.soundManager.setSFXVolume(val);
            (document.getElementById('sfx-vol-slider') as HTMLInputElement).value = val.toString();
            document.getElementById('sfx-vol-value')!.innerText = `${Math.round(val * 100)}%`;
        }

        const savedKeys = localStorage.getItem('game_keys');
        if (savedKeys) {
            this.player.keyMap = { ...this.player.keyMap, ...JSON.parse(savedKeys) };
            // Atualiza os botões visuais
            document.querySelectorAll('.key-btn').forEach(btn => {
                const action = btn.id.replace('btn-', '');
                if (this.player.keyMap[action]) {
                    (btn as HTMLElement).innerText = this.player.keyMap[action];
                }
            });
        }
    }

    private handleShooting() {
        const w = this.player.getActiveWeapon();
        if (!w) return;
        
        const config = WEAPON_CONFIG[w.type];

        if (w.type === 'machete') {
            const raycaster = new THREE.Raycaster();
            raycaster.setFromCamera(new THREE.Vector2(0, 0), this.renderer.camera);
            const hitboxes = this.enemies.filter(e => !e.isDead).flatMap(e => e.hitboxes);
            const intersects = raycaster.intersectObjects(hitboxes);

            if (intersects.length > 0 && intersects[0].distance < 3) {
                const enemy = intersects[0].object.userData.enemy;
                const multiplier = intersects[0].object.userData.damageMultiplier || 1.0;
                if (enemy) {
                    const totalDamage = config.damage * multiplier;
                    enemy.takeDamage(totalDamage, this.player.controls.object.position);
                    this.showDamageText(intersects[0].point, totalDamage, multiplier > 1.0);
                }
            }
            return;
        }

        // Armas de Fogo
        const noiseRadius = config.damage * 2;
        this.makeNoise(this.player.controls.object.position.clone(), noiseRadius);


        const hitboxes = this.enemies.filter(e => !e.isDead).flatMap(e => e.hitboxes);
        
        // Otimização Extrema: Usamos obstacleMeshes e walkableMeshes para bloqueio de tiro (chão, tetos, paredes)
        const collidables = [...hitboxes, ...this.level.obstacleMeshes, ...this.level.walkableMeshes];

        const startPoint = new THREE.Vector3();
        this.player.weaponMesh.getWorldPosition(startPoint);

        // Ajusta a origem do tiro para a ponta do cano (aprox 60cm a frente da empunhadura)
        const camDir = new THREE.Vector3(0, 0, -1);
        camDir.applyQuaternion(this.renderer.camera.quaternion);
        startPoint.add(camDir.clone().multiplyScalar(0.6));
        // Ajuste fino pra abaixar um pouquinho pro nível do cano real
        startPoint.y -= 0.05;

        const isMoving = this.player.isMoving();
        const baseSpread = isMoving ? (this.player.isAiming ? 0.02 : 0.08) : (this.player.isAiming ? 0 : 0.02);
        const weaponSpread = w.type === 'shotgun' ? 0.08 : 0;
        const totalSpread = baseSpread + weaponSpread;
        
        const pellets = w.type === 'shotgun' ? 8 : 1;

        for (let i = 0; i < pellets; i++) {
            // Passo 1: Onde a câmera está olhando? (Target Point)
            const camRaycaster = new THREE.Raycaster();
            const camDir = new THREE.Vector3(0, 0, -1);
            camDir.applyQuaternion(this.renderer.camera.quaternion);
            camRaycaster.set(this.renderer.camera.getWorldPosition(new THREE.Vector3()), camDir);
            
            const camIntersects = camRaycaster.intersectObjects(collidables, false);
            const targetPoint = new THREE.Vector3();
            if (camIntersects.length > 0) {
                targetPoint.copy(camIntersects[0].point);
            } else {
                targetPoint.copy(camDir).multiplyScalar(100).add(camRaycaster.ray.origin);
            }

            // Passo 2: O tiro real (visual) e Spread
            const realDir = new THREE.Vector3().subVectors(targetPoint, startPoint).normalize();
            
            if (totalSpread > 0) {
                // Aplica spread no tiro visual E na detecção da câmera para ser justo
                const sx = (Math.random() - 0.5) * totalSpread;
                const sy = (Math.random() - 0.5) * totalSpread;
                const sz = (Math.random() - 0.5) * totalSpread;
                
                realDir.x += sx; realDir.y += sy; realDir.z += sz;
                realDir.normalize();

                camDir.x += sx; camDir.y += sy; camDir.z += sz;
                camDir.normalize();
                camRaycaster.set(this.renderer.camera.getWorldPosition(new THREE.Vector3()), camDir);
            }

            // HIT DETECTION OFICIAL É SEMPRE DA CÂMERA (Elimina Paralax 100%)
            const finalIntersects = camRaycaster.intersectObjects(collidables, false);
            let endPoint = new THREE.Vector3();

            if (finalIntersects.length > 0) {
                const hitMesh = finalIntersects[0].object;
                endPoint.copy(finalIntersects[0].point);
                
                const enemy = hitMesh.userData.enemy;
                const multiplier = hitMesh.userData.damageMultiplier || 1.0;

                if (enemy) {
                    const distance = finalIntersects[0].distance;
                    let distanceMultiplier = 1.0;
                    
                    // Shotgun perde dano rápido
                    const dropoffStart = w.type === 'shotgun' ? 5 : 20;
                    const dropoffEnd = w.type === 'shotgun' ? 15 : 60;
                    
                    const isSniperHeadshot = w.type === 'sniper' && hitMesh.userData.type === 'head';
                    
                    if (isSniperHeadshot) {
                        distanceMultiplier = 1.0;
                    } else if (distance > dropoffStart) {
                        distanceMultiplier = Math.max(0.1, 1.0 - ((distance - dropoffStart) / (dropoffEnd - dropoffStart))); 
                    }
                    
                    const totalDamage = isSniperHeadshot ? 9999 : Math.round(config.damage * multiplier * distanceMultiplier);
                    enemy.takeDamage(totalDamage, this.player.controls.object.position);
                    this.showDamageText(finalIntersects[0].point, totalDamage, multiplier > 1.0);
                }
            } else {
                endPoint.copy(realDir).multiplyScalar(50).add(startPoint);
            }
            
            this.createTrail(startPoint, endPoint);
        }
    }

    private showDamageText(point: THREE.Vector3, damage: number, isCrit: boolean) {
        const screenPos = point.clone();
        screenPos.project(this.renderer.camera);
        const x = (screenPos.x * 0.5 + 0.5) * window.innerWidth;
        const y = (screenPos.y * -0.5 + 0.5) * window.innerHeight;
        this.ui.showFloatingDamage(damage, x, y, isCrit);
    }

    private createTrail(start: THREE.Vector3, end: THREE.Vector3) {
        const material = new THREE.LineBasicMaterial({ color: 0xFFD700, transparent: true, opacity: 0.8 }); // Amarelo
        const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
        const line = new THREE.Line(geometry, material);
        this.level.scene.add(line);
        this.trails.push({ line, timer: this.isTrainingMode ? 2.0 : 0.1 }); // visível por 2.0s no treino
    }

    private createEnemyTrail(start: THREE.Vector3, end: THREE.Vector3) {
        const material = new THREE.LineBasicMaterial({ color: 0xFF0000, transparent: true, opacity: 0.8 }); // Vermelho
        const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
        const line = new THREE.Line(geometry, material);
        this.level.scene.add(line);
        this.trails.push({ line, timer: 0.1 });
    }

    private throwGrenade(type: 'explosive' | 'smoke') {
        const hasAmmo = type === 'explosive' ? this.player.inventory.grenades > 0 : this.player.inventory.smokes > 0;
        
        if (hasAmmo) {
            if (type === 'explosive') this.player.inventory.grenades--;
            else this.player.inventory.smokes--;
            
            this.player.startGrenadeAnimation();
            
            setTimeout(() => {
                const modelName = type === 'explosive' ? 'granada' : 'smoke_grenade';
                const baseModel = this.assetManager.models[modelName];
                const grenadeModel = baseModel ? baseModel.clone() : new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshLambertMaterial({ color: 0x006400 }));
                
                if (baseModel) {
                    // Tamanho real da granada e smoke
                    const scale = type === 'explosive' ? 0.05 : 0.02; // Smoke ainda menor
                    grenadeModel.scale.set(scale, scale, scale);
                }
                
                // Posição inicial: na frente da câmera
                const pos = this.player.controls.object.position.clone();
                grenadeModel.position.copy(pos);
                this.level.scene.add(grenadeModel);
                
                const direction = new THREE.Vector3();
                this.renderer.camera.getWorldDirection(direction);
                
                const velocity = direction.multiplyScalar(15).add(new THREE.Vector3(0, 5, 0)); // Joga pra frente e pra cima
                
                // @ts-ignore: adicionando type
                this.grenades.push({ mesh: grenadeModel as any, velocity, timer: 3.0, type });
                console.log(type === 'explosive' ? "Granada lançada!" : "Smoke lançada!");
            }, 400); // delay para sincronizar com a animação
        }
    }

    private placeMine() {
        if (this.player.inventory.mines > 0) {
            this.player.inventory.mines--;
            
            const geometry = new THREE.CylinderGeometry(0.4, 0.4, 0.1, 16);
            const material = new THREE.MeshLambertMaterial({ color: 0x2F4F4F }); // DarkSlateGray
            const mineMesh = new THREE.Mesh(geometry, material);
            
            const pos = this.player.controls.object.position.clone();
            mineMesh.position.set(pos.x, 0.05, pos.z); // No chão
            this.level.scene.add(mineMesh);
            
            this.mines.push({ mesh: mineMesh });
            console.log("Mina plantada!");
        }
    }

    // Removido interact antigo


    private update() {
        const delta = this.clock.getDelta();

        if (this.state === 'PLAYING') {
            if (this.isShooting) {
                const actuallyShot = this.player.shoot(true); // Tiro segurando
                if (actuallyShot) {
                    this.handleShooting();
                }
            }

            this.player.update(delta, this.level.obstacles, this.level.walkableMeshes, this.enemies);
            if (this.level.update) this.level.update(delta);
            
            let allDead = true;
            for (const enemy of this.enemies) {
                enemy.update(delta, this.player, this.smokes, (start, end) => {
                    this.createEnemyTrail(start, end);
                }, this.enemies);
                
                if (!enemy.isDead) {
                    allDead = false;
                }
            }

            this.ui.updateHUD(this.player);

            this.updatePickups(delta);

            // Atualiza trilhas de tiro
            for (let i = this.trails.length - 1; i >= 0; i--) {
                const trail = this.trails[i];
                trail.timer -= delta;
                if (trail.timer <= 0) {
                    this.level.scene.remove(trail.line);
                    trail.line.geometry.dispose();
                    (trail.line.material as THREE.Material).dispose();
                    this.trails.splice(i, 1);
                } else {
                    (trail.line.material as THREE.Material).opacity = trail.timer / 0.1;
                }
            }

            // Atualiza fumaças
            for (let i = this.smokes.length - 1; i >= 0; i--) {
                const s = this.smokes[i];
                s.timer -= delta;
                
                // Expansão inicial
                if (s.maxTimer - s.timer < 2.0) {
                    s.mesh.scale.addScalar(1.0 * delta); // Aumenta de tamanho (metade da velocidade anterior)
                }
                
                // Efeito de subir e espalhar devagar
                s.mesh.position.y += 0.5 * delta;
                s.mesh.rotation.y += 0.2 * delta;

                // Fading no final
                if (s.timer < 3.0) {
                    const opacity = (s.timer / 3.0) * 0.95; // 0.95 é a opacidade máxima original
                    s.mesh.traverse((child) => {
                        if ((child as THREE.Mesh).isMesh) {
                            ((child as THREE.Mesh).material as THREE.Material).opacity = opacity;
                        }
                    });
                }
                
                if (s.timer <= 0) {
                    this.level.scene.remove(s.mesh);
                    s.mesh.traverse((child) => {
                        if ((child as THREE.Mesh).isMesh) {
                            const mesh = child as THREE.Mesh;
                            mesh.geometry.dispose();
                            (mesh.material as THREE.Material).dispose();
                        }
                    });
                    this.smokes.splice(i, 1);
                }
            }

            // Atualiza granadas
            for (let i = this.grenades.length - 1; i >= 0; i--) {
                const g = this.grenades[i];
                g.timer -= delta;
                
                // Física simples
                g.velocity.y -= 9.8 * 2 * delta; // gravidade
                g.mesh.position.addScaledVector(g.velocity, delta);
                
                // Colisão com o chão
                if (g.mesh.position.y < 0.2) {
                    g.mesh.position.y = 0.2;
                    g.velocity.set(0, 0, 0); // Para de quicar
                }
                
                // Explosão
                if (g.timer <= 0) {
                    // Explode ou cria fumaça
                    // @ts-ignore
                    if (g.type === 'explosive') {
                        this.explodeAt(g.mesh.position, 5.0, 50); // Raio 5, Dano 50
                    } else {
                        // Smoke grenade effect
                        this.soundManager.playExplosion(g.mesh.position, this.level.scene); // Toca o som no local
                        this.createSmokeCloud(g.mesh.position);
                        console.log("Smoke estourou!");
                    }
                    
                    this.level.scene.remove(g.mesh);
                    this.grenades.splice(i, 1);
                }
            }

            // Checa minas
            for (let i = this.mines.length - 1; i >= 0; i--) {
                const m = this.mines[i];
                let triggered = false;
                
                for (const enemy of this.enemies) {
                    if (!enemy.isDead && m.mesh.position.distanceTo(enemy.mesh.position) < 3) {
                        triggered = true;
                        break;
                    }
                }
                
                if (triggered) {
                    this.explodeAt(m.mesh.position, 10, 100); // Raio 10, dano letal
                    this.level.scene.remove(m.mesh);
                    this.mines.splice(i, 1);
                }
            }

            // Condições de fim de jogo
            if (this.player.health <= 0) {
                this.state = 'GAMEOVER';
                this.soundManager.playGameOver();
                this.player.controls.unlock();
                this.ui.showGameOver(false);
            } else if (allDead && this.enemies.length > 0) {
                this.state = 'VICTORY';
                this.soundManager.playVictory();
                this.player.controls.unlock();
                this.ui.showGameOver(true);
            }
        }

        this.ui.updateHUD(this.player);

        // Atualiza mapas
        if (this.state === 'PLAYING' || this.state === 'MAP') {
            const isFullMapVisible = document.getElementById('map-screen')?.style.display === 'block';
            const playerRot = new THREE.Euler(0, this.player.controls.object.rotation.y, 0);
            this.mapManager.update(
                this.player.controls.object.position,
                playerRot,
                this.enemies,
                isFullMapVisible
            );
        }

        this.renderer.render(this.level.scene);
    }

    private explodeAt(position: THREE.Vector3, radius: number, damage: number) {
        console.log(`BUM! Explosão em ${position.x.toFixed(1)}, ${position.z.toFixed(1)}`);
        this.soundManager.playExplosion(position, this.level.scene);
        
        // Dano aos inimigos
        for (const enemy of this.enemies) {
            if (!enemy.isDead && enemy.mesh.position.distanceTo(position) < radius) {
                enemy.takeDamage(damage, position);
            }
        }
        
        // Dano ao player (se quiser que seja perigoso para ele também)
        const playerPos = this.player.controls.object.position;
        if (playerPos.distanceTo(position) < radius) {
            this.player.health -= damage / 2; // Dano menor no player
        }
        
        // Efeito visual (simplificado, um flash amarelo)
        const flashGeometry = new THREE.SphereGeometry(radius, 16, 16);
        const flashMaterial = new THREE.MeshBasicMaterial({ color: 0xFFD700, transparent: true, opacity: 0.8 });
        const flash = new THREE.Mesh(flashGeometry, flashMaterial);
        flash.position.copy(position);
        this.level.scene.add(flash);
        
        setTimeout(() => {
            this.level.scene.remove(flash);
        }, 200);
    }

    private createSmokeCloud(position: THREE.Vector3) {
        const smokeGroup = new THREE.Group();
        smokeGroup.position.copy(position);
        
        // Criar uma nuvem densa de esferas cinzas sobrepostas
        const numParticles = 12;
        const geo = new THREE.IcosahedronGeometry(2.0, 1); // Esferas grandes
        const mat = new THREE.MeshLambertMaterial({ 
            color: 0xAAAAAA, // Mais clara
            transparent: true, 
            opacity: 0.95, // Bem densa
            depthWrite: false // Evita bugs visuais de sobreposição de transparência
        });

        for (let i = 0; i < numParticles; i++) {
            const mesh = new THREE.Mesh(geo, mat);
            // Espalha as partículas em um raio
            mesh.position.set(
                (Math.random() - 0.5) * 3,
                (Math.random() - 0.5) * 2 + 1, // Levemente pra cima
                (Math.random() - 0.5) * 3
            );
            mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
            smokeGroup.add(mesh);
        }

        smokeGroup.scale.set(0.1, 0.1, 0.1); // Começa pequena
        this.level.scene.add(smokeGroup);
        
        this.smokes.push({ mesh: smokeGroup, timer: 15.0, maxTimer: 15.0 });
    }

    private spawnPickups() {
        this.spawnPickup('revolver', new THREE.Vector3(-3, 1.0, -2));
        this.spawnPickup('colt', new THREE.Vector3(2, 1.0, -2));
        this.spawnPickup('ammo_pistol', new THREE.Vector3(-4, 1.0, -2), 36);
        this.spawnPickup('ammo_pistol', new THREE.Vector3(3, 1.0, -2), 36);

        // Varanda da Casa (Deck é y=0.5)
        this.spawnPickup('shotgun', new THREE.Vector3(0, 1.0, 13));
        this.spawnPickup('ammo_shotgun', new THREE.Vector3(2, 1.0, 13), 24);

        // Celeiro (-40, -10) - Mezanino interno fica em z=-20, y=6
        this.spawnPickup('stg44', new THREE.Vector3(-40, 6.5, -20));
        this.spawnPickup('ammo_rifle', new THREE.Vector3(-38, 6.5, -20), 120);
        // Celeiro - Chão (dentro, longe das portas)
        this.spawnPickup('shotgun', new THREE.Vector3(-40, 1.0, 0));
        this.spawnPickup('ammo_shotgun', new THREE.Vector3(-38, 1.0, 0), 24);

        // Garagem (-50, 50)
        this.spawnPickup('thompson', new THREE.Vector3(-55, 1.0, 45));
        this.spawnPickup('mp40', new THREE.Vector3(-45, 1.0, 45));
        this.spawnPickup('ammo_smg', new THREE.Vector3(-53, 1.0, 45), 100);
        this.spawnPickup('ammo_smg', new THREE.Vector3(-47, 1.0, 45), 100);

        // Torre de Vigia (-75, 0) - Plataforma Y=10
        this.spawnPickup('sniper', new THREE.Vector3(-75, 10.5, 0));
        this.spawnPickup('ammo_sniper', new THREE.Vector3(-73, 10.5, 0), 20);

        // Silos (-25, -50) - Passarela Y=20, entre os silos (X=-20)
        this.spawnPickup('sniper', new THREE.Vector3(-20, 20.5, -50));
        this.spawnPickup('ammo_sniper', new THREE.Vector3(-18, 20.5, -50), 30);

        // Cabana do Caseiro (60, 70)
        this.spawnPickup('carbine', new THREE.Vector3(60, 1.0, 68));
        this.spawnPickup('ammo_carbine', new THREE.Vector3(62, 1.0, 68), 60);

        // Estábulo (40, 0)
        this.spawnPickup('ak47', new THREE.Vector3(40, 1.0, -10));
        this.spawnPickup('ammo_rifle', new THREE.Vector3(42, 1.0, -10), 90);
        
        // Mais armas espalhadas pelo campo
        this.spawnPickup('shotgun', new THREE.Vector3(10, 1.0, 15));
        this.spawnPickup('ammo_shotgun', new THREE.Vector3(12, 1.0, 15), 12);
        this.spawnPickup('thompson', new THREE.Vector3(-15, 1.0, 25));
        this.spawnPickup('ammo_smg', new THREE.Vector3(-13, 1.0, 25), 80);
        this.spawnPickup('sniper', new THREE.Vector3(30, 1.0, -20));
        this.spawnPickup('ammo_sniper', new THREE.Vector3(32, 1.0, -20), 15);
        this.spawnPickup('mp40', new THREE.Vector3(-35, 1.0, -30));
        this.spawnPickup('machete', new THREE.Vector3(45, 1.0, -10));

        // NOVAS ARMAS ESPALHADAS ALEATORIAMENTE PELO MAPA
        const weaponTypes: PickupType[] = ['ak47', 'stg44', 'carbine', 'mp40', 'thompson', 'shotgun', 'sniper'];
        const ammoTypes: PickupType[] = ['ammo_rifle', 'ammo_pistol', 'ammo_sniper', 'ammo_shotgun', 'ammo_smg'];
        
        for (let i = 0; i < 100; i++) {
            let rx = (Math.random() - 0.5) * 180;
            let rz = (Math.random() - 0.5) * 180;
            
            // Verifica se está dentro de uma estrutura, se sim, não spawna aí para não bugar
            if (!(this.level as FarmLevel).isInsideStructure(rx, rz)) {
                // 40% arma, 40% munição, 20% medkit
                const rnd = Math.random();
                if (rnd < 0.4) {
                    const wt = weaponTypes[Math.floor(Math.random() * weaponTypes.length)];
                    this.spawnPickup(wt, new THREE.Vector3(rx, 1.0, rz));
                } else if (rnd < 0.8) {
                    const am = ammoTypes[Math.floor(Math.random() * ammoTypes.length)];
                    this.spawnPickup(am, new THREE.Vector3(rx, 1.0, rz), 60);
                } else {
                    this.spawnPickup('medkit', new THREE.Vector3(rx, 1.0, rz));
                }
            }
        }

        // Cargas extras no meio da rua (para iniciar rápido)
        this.spawnPickup('ak47', new THREE.Vector3(0, 1.0, 85));
        this.spawnPickup('ammo_rifle', new THREE.Vector3(2, 1.0, 85), 60);
    }

    private spawnPickup(type: PickupType, position: THREE.Vector3, amount?: number) {
        let mesh: THREE.Mesh;
        
        if (type.startsWith('ammo')) {
            const geo = new THREE.BoxGeometry(0.4, 0.3, 0.4);
            const mat = new THREE.MeshStandardMaterial({ color: 0x00ff00 }); // verde munição
            mesh = new THREE.Mesh(geo, mat);
        } else {
            // Caixa de colisão invisível para o raycaster (simplifica o alvo para pegar)
            const boxGeo = new THREE.BoxGeometry(1.5, 0.8, 1.5);
            const boxMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }); // 100% transparente mas detectável!
            mesh = new THREE.Mesh(boxGeo, boxMat);

            if (this.assetManager.models[type]) {
                const model = SkeletonUtils.clone(this.assetManager.models[type]);
                
                // Rotaciona para ficar deitada de lado (bonito no chão)
                model.rotation.z = Math.PI / 2;
                model.rotation.y = Math.random() * Math.PI; // Rotação aleatória no chão
                
                // Habilita sombras
                model.traverse((child) => {
                    if ((child as THREE.Mesh).isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                    }
                });
                
                mesh.add(model);
            } else {
                const fbGeo = new THREE.BoxGeometry(0.8, 0.2, 0.2); // arma fallback
                const fbMat = new THREE.MeshStandardMaterial({ color: 0x0000ff }); // azul arma
                const fbMesh = new THREE.Mesh(fbGeo, fbMat);
                mesh.add(fbMesh);
            }
        }
        
        mesh.position.copy(position);
        mesh.position.y = 0.5;
        this.level.scene.add(mesh);
        
        this.pickups.push({ mesh: mesh as THREE.Mesh, type, amount });
    }

    private updatePickups(delta: number) {
        const playerPos = this.player.controls.object.position;
        let lookingAtWeapon: string | null = null;

        // Raycast para ver se está olhando para alguma arma
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(0, 0), this.renderer.camera);
        const pickupMeshes = this.pickups.map(p => p.mesh);
        const intersects = raycaster.intersectObjects(pickupMeshes);

        for (let i = this.pickups.length - 1; i >= 0; i--) {
            const p = this.pickups[i];
            
            // Animação de flutuação e rotação
            p.mesh.rotation.y += delta;
            p.mesh.position.y = 0.5 + Math.sin(Date.now() * 0.003 + i) * 0.1;

            if (p.type.startsWith('ammo')) {
                // Coleta automática de munição por proximidade
                if (playerPos.distanceTo(p.mesh.position) < 2.0) {
                    this.collectAmmo(p);
                    this.level.scene.remove(p.mesh);
                    this.pickups.splice(i, 1);
                }
            } else if (p.type === 'medkit' || p.type === 'medkit_2') {
                if (playerPos.distanceTo(p.mesh.position) < 2.0 && this.player.inventory.medkits < 5) {
                    this.player.inventory.medkits += (p.type === 'medkit_2' ? 2 : 1);
                    this.ui.updateHUD(this.player);
                    this.level.scene.remove(p.mesh);
                    this.pickups.splice(i, 1);
                }
            } else {
                // Checa se está olhando para uma arma para trocar
                if (intersects.length > 0 && intersects[0].object === p.mesh && intersects[0].distance < 3.0) {
                    lookingAtWeapon = `Pegar ${p.type.toUpperCase()}`;
                    this.targetPickup = p; // Guarda referência para o botão F
                }
            }
        }

        if (!intersects.length || intersects[0].distance >= 3.0) {
            this.targetPickup = null;
        }

        this.ui.showInteraction(lookingAtWeapon);
    }

    private targetPickup: Pickup | null = null;

    private interact() {
        if (this.targetPickup && !this.targetPickup.type.startsWith('ammo') && this.targetPickup.type !== 'medkit') {
            const wpnType = this.targetPickup.type as WeaponType;
            const config = WEAPON_CONFIG[wpnType];
            if (!config) return;

            const slot = config.type as 'primary' | 'secondary' | 'melee';
            
            // Dropa a arma atual se houver
            const current = this.player.inventory.weapons[slot];
            if (current) {
                this.spawnPickup(current.type, this.player.controls.object.position.clone());
            }

            // Pega a nova
            this.player.inventory.weapons[slot] = { type: wpnType, clip: config.clipSize, reserve: config.reserveSize };
            this.player.inventory.currentWeaponSlot = slot;
            
            // Remove do chão
            this.level.scene.remove(this.targetPickup.mesh);
            this.pickups = this.pickups.filter(p => p !== this.targetPickup);
            this.targetPickup = null;
            
            // Força a atualização visual 
            this.player.forceUpdateWeapon();
            this.soundManager.playSwitchWeapon();
        }
    }

    private collectAmmo(p: Pickup) {
        const amount = p.amount || 12;
        const wType = p.type.replace('ammo_', '') as WeaponType;
        
        // Verifica se o player tem a arma compatível com a munição
        let found = false;
        Object.values(this.player.inventory.weapons).forEach(w => {
            if (!w) return;
            let match = false;
            if (wType as string === 'smg' && (w.type === 'mp40' || w.type === 'thompson')) match = true;
            else if (wType as string === 'rifle' && (w.type === 'ak47' || w.type === 'stg44')) match = true;
            else if (wType as string === 'pistol' && (w.type === 'colt' || w.type === 'revolver')) match = true;
            else if (w.type === wType) match = true;
            
            if (match) {
                w.reserve += amount;
                found = true;
            }
        });
        if (!found) console.log(`Munição coletada, mas você não tem a arma.`);
    }
}
