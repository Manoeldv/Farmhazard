import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { SoundManager } from '../audio/SoundManager';

export type WeaponType = 'ak47' | 'stg44' | 'carbine' | 'colt' | 'machete' | 'mp40' | 'revolver' | 'shotgun' | 'sniper' | 'thompson';

export interface WeaponState {
    type: WeaponType;
    clip: number;
    reserve: number;
}

export const WEAPON_CONFIG = {
    'ak47':     { clipSize: 30, reserveSize: 180, damage: 40, scopes: [1], isAutomatic: true, type: 'primary' },
    'stg44':    { clipSize: 30, reserveSize: 180, damage: 40, scopes: [1], isAutomatic: true, type: 'primary' },
    'carbine':  { clipSize: 1, reserveSize: 36, damage: 80, scopes: [1, 2, 4], isAutomatic: false, type: 'primary' },
    'colt':     { clipSize: 12, reserveSize: 72, damage: 20, scopes: [1], isAutomatic: false, type: 'secondary' },
    'revolver': { clipSize: 6, reserveSize: 36, damage: 45, scopes: [1], isAutomatic: false, type: 'secondary' },
    'mp40':     { clipSize: 20, reserveSize: 120, damage: 25, scopes: [1], isAutomatic: true, type: 'primary' },
    'thompson': { clipSize: 40, reserveSize: 240, damage: 30, scopes: [1], isAutomatic: true, type: 'primary' },
    'sniper':   { clipSize: 6, reserveSize: 36, damage: 100, scopes: [1, 2, 4, 8], isAutomatic: false, type: 'primary' },
    'shotgun':  { clipSize: 2, reserveSize: 12, damage: 15, scopes: [1], isAutomatic: false, type: 'primary' }, // 15x8 pellets
    'machete':  { clipSize: 0, reserveSize: 0, damage: 50, scopes: [1], isAutomatic: false, type: 'melee' }
};

export class Player {
    public health: number = 100;
    public controls: PointerLockControls;
    public camera: THREE.PerspectiveCamera;
    public weaponMesh!: THREE.Mesh;
    private weaponGroup: THREE.Group;
    private soundManager: SoundManager;
    private assetManager?: any; // any to avoid circular import if needed, or we can just import AssetManager
    
    // Movimento
    private velocity = new THREE.Vector3();
    private moveForward = false;
    private moveBackward = false;
    private moveLeft = false;
    private moveRight = false;
    private canJump = false;

    // Estado das armas e inventário
    public currentSlot: 'primary' | 'secondary' | 'melee' = 'primary';
    public currentScopeIndex: number = 0;
    public isAiming: boolean = false;
    
    // Configurações
    public keyMap: { [action: string]: string } = {
        forward: 'KeyW', backward: 'KeyS', left: 'KeyA', right: 'KeyD',
        jump: 'Space', reload: 'KeyR', medkit: 'KeyC', interact: 'KeyF',
        grenade: 'Digit4', smoke: 'Digit5', mine: 'KeyH', crouch: 'ControlLeft',
        inventory: 'Tab', map: 'KeyM', sprint: 'ShiftLeft'
    };
    public isSprinting: boolean = false;
    
    public inventory = {
        medkits: 2,
        grenades: 3,
        smokes: 2,
        mines: 2,
        weapons: {
            primary: { type: 'ak47', clip: 30, reserve: 180 } as WeaponState | null,
            secondary: { type: 'colt', clip: 12, reserve: 72 } as WeaponState | null,
            melee: { type: 'machete', clip: 0, reserve: 0 } as WeaponState
        }
    };

    // Físicas básicas (AABB)
    public boundingBox = new THREE.Box3();
    private playerHeight = 1.7;
    private footstepTimer = 0;
    private shootTimer = 0;
    private reloadTimer = 0;
    private isReloading = false;
    public isCrouching = false;
    private currentHeight = 1.7;

    // @ts-ignore
    private playerModel?: THREE.Group;
    private rightHandBone?: THREE.Object3D;
    private mixer?: THREE.AnimationMixer;
    private currentAction?: THREE.AnimationAction;
    private currentAnimName: string = '';

    private dummyCamera: THREE.PerspectiveCamera;

    constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement, soundManager: SoundManager, assetManager?: any) {
        this.camera = camera;
        this.dummyCamera = new THREE.PerspectiveCamera(); // Usado para físicas e controle
        this.soundManager = soundManager;
        this.assetManager = assetManager;
        this.controls = new PointerLockControls(this.dummyCamera, domElement);
        
        // Posição inicial (Entrada da Fazenda)
        this.controls.object.position.set(0, this.playerHeight, 90);
        
        this.weaponGroup = new THREE.Group();
        this.isThirdPerson = false;
        
        this.setupInputs();
    }

    public initModels() {
        let loadedCustomModel = false;
        if (this.assetManager && this.assetManager.models['player']) {
            const playerModel = this.assetManager.cloneModel('player');
            if (playerModel) {
                // Adicionamos no this.playerGroup (que a cena vai pegar depois)
                // Não é mais filho da câmera!
                this.playerModel = playerModel;
                
                this.mixer = new THREE.AnimationMixer(playerModel);
                this.playAnimation('idle');
                
                playerModel.traverse((child: any) => {
                    if (!this.rightHandBone && child.name.toLowerCase().includes('righthand')) {
                        this.rightHandBone = child as THREE.Object3D;
                    }
                });

                if (this.rightHandBone) {
                    this.rightHandBone.add(this.weaponGroup);
                    // Cancela a escala do modelo pai (Y Bot.fbx)
                    const invScale = 1 / playerModel.scale.x;
                    this.weaponGroup.scale.set(invScale, invScale, invScale);
                    this.weaponGroup.rotation.set(0, 0, 0);
                } else {
                    this.camera.add(this.weaponGroup);
                    this.weaponGroup.position.set(0.3, -0.3, -0.5);
                }

                loadedCustomModel = true;
            }
        }

        // Fallback geométrico se falhar
        if (!loadedCustomModel) {
            this.camera.add(this.weaponGroup);
            this.weaponGroup.position.set(0.3, -0.3, -0.5);
            const gunGeo = new THREE.BoxGeometry(0.05, 0.12, 0.5);
            const gunMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
            this.weaponMesh = new THREE.Mesh(gunGeo, gunMat);
            this.weaponGroup.add(this.weaponMesh);
        }
        
        this.updateWeaponModel(loadedCustomModel);
    }

    public isThirdPerson: boolean = false;

    public getMesh(): THREE.Group | undefined {
        return this.playerModel as THREE.Group | undefined;
    }

    public toggleCameraView() {
        if (this.isAiming) {
            this.wasThirdPersonBeforeAim = !this.wasThirdPersonBeforeAim;
        } else {
            this.isThirdPerson = !this.isThirdPerson;
        }
    }
    
    private wasThirdPersonBeforeAim: boolean = false;

    public isThrowingGrenade: boolean = false;
    private grenadeAnimTimer: number = 0;
    
    private wasCrouching: boolean = false;
    private crouchTransitionTimer: number = 0;
    private attackAnimTimer: number = 0;

    private playAnimation(name: string, loop: boolean = true) {
        if (!this.mixer) return;
        
        // Mapeamento dinâmico para animações de pistola
        let actualName = name;
        const w = this.getActiveWeapon();
        if (w && (w.type === 'colt' || w.type === 'revolver')) {
            const pistolVariant = `pistol_${name}`;
            if (this.assetManager && this.assetManager.animations[pistolVariant]) {
                actualName = pistolVariant;
            }
        }
        
        if (this.currentAnimName === actualName) return;
        if (!this.assetManager || !this.assetManager.animations[actualName]) return;
        
        const clip = this.assetManager.animations[actualName];
        const action = this.mixer.clipAction(clip);
        action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
        action.clampWhenFinished = !loop;

        // Ajuste específico para Jump Up (Pular o wind-up e acelerar)
        if (name === 'jump') {
            action.timeScale = 2.0; // Toca 2x mais rápido para caber no tempo de voo
        } else {
            action.timeScale = 1.0;
        }

        if (this.currentAction) {
            action.reset();
            action.play();
            action.crossFadeFrom(this.currentAction, 0.3, true);
        } else {
            action.play();
        }

        this.currentAction = action;
        this.currentAnimName = actualName;
    }

    private setupInputs() {
        document.addEventListener('keydown', (e) => this.onKeyDown(e));
        document.addEventListener('keyup', (e) => this.onKeyUp(e));
        document.addEventListener('mousedown', (e) => this.onMouseDown(e));
        document.addEventListener('mouseup', (e) => this.onMouseUp(e));
        document.addEventListener('wheel', (e) => this.onWheel(e));
    }

    public getActiveWeapon(): WeaponState | null {
        return this.inventory.weapons[this.currentSlot];
    }

    private switchSlot(slot: 'primary' | 'secondary' | 'melee') {
        if (this.currentSlot === slot || !this.inventory.weapons[slot]) return;
        this.currentSlot = slot;
        this.updateWeaponModel();
        this.soundManager.playSwitchWeapon();
        this.resetAim();
    }

    public forceUpdateWeapon() {
        this.updateWeaponModel();
    }

    private onKeyDown(event: KeyboardEvent) {
        if (!this.controls.isLocked) return;

        if (event.code === 'Digit1') { this.switchSlot('primary'); return; }
        if (event.code === 'Digit2') { this.switchSlot('secondary'); return; }
        if (event.code === 'Digit3') { this.switchSlot('melee'); return; }

        switch (event.code) {
            case this.keyMap.forward: this.moveForward = true; break;
            case this.keyMap.left: this.moveLeft = true; break;
            case this.keyMap.backward: this.moveBackward = true; break;
            case this.keyMap.right: this.moveRight = true; break;
            case this.keyMap.jump: 
                if (this.canJump && !this.isCrouching) {
                    this.velocity.y = 9.0;
                    this.canJump = false;
                }
                break;
            case this.keyMap.medkit: this.useMedkit(); break;
            case this.keyMap.reload: this.reload(); break;
            case this.keyMap.crouch: this.isCrouching = true; break;
            case this.keyMap.sprint: this.isSprinting = true; break;
        }
    }

    private onKeyUp(event: KeyboardEvent) {
        switch (event.code) {
            case this.keyMap.forward: this.moveForward = false; break;
            case this.keyMap.left: this.moveLeft = false; break;
            case this.keyMap.backward: this.moveBackward = false; break;
            case this.keyMap.right: this.moveRight = false; break;
            case this.keyMap.crouch: this.isCrouching = false; break;
            case this.keyMap.sprint: this.isSprinting = false; break;
        }
    }

    public isMoving(): boolean {
        return this.moveForward || this.moveBackward || this.moveLeft || this.moveRight;
    }

    private onMouseDown(event: MouseEvent) {
        if (!this.controls.isLocked) return;
        if (event.button === 2) {
            const w = this.getActiveWeapon();
            if (w && w.type !== 'machete') {
                this.isAiming = true;
                if (this.isThirdPerson) {
                    this.wasThirdPersonBeforeAim = true;
                    this.isThirdPerson = false;
                } else {
                    this.wasThirdPersonBeforeAim = false;
                }
                this.currentScopeIndex = 0;
                this.applyScopeFOV();
            }
        }
    }

    private onMouseUp(event: MouseEvent) {
        if (event.button === 2) {
            this.resetAim();
        }
    }

    private onWheel(event: WheelEvent) {
        if (!this.controls.isLocked || !this.isAiming) return;
        const w = this.getActiveWeapon();
        if (!w) return;
        const scopes = WEAPON_CONFIG[w.type].scopes;
        if (scopes.length <= 1) return;

        if (event.deltaY > 0) {
            this.currentScopeIndex = Math.max(0, this.currentScopeIndex - 1);
        } else {
            this.currentScopeIndex = Math.min(scopes.length - 1, this.currentScopeIndex + 1);
        }
        this.applyScopeFOV();
    }

    private applyScopeFOV() {
        const w = this.getActiveWeapon();
        const scopeOverlay = document.getElementById('scope-overlay');
        const crosshair = document.getElementById('crosshair');
        
        if (!w || !this.isAiming) {
            this.camera.fov = 75;
            if (scopeOverlay) scopeOverlay.style.display = 'none';
            if (crosshair) crosshair.style.display = 'block';
            if (this.weaponGroup) this.weaponGroup.visible = true;
        } else {
            const zoomMultiplier = WEAPON_CONFIG[w.type].scopes[this.currentScopeIndex];
            this.camera.fov = zoomMultiplier > 1 ? 75 / zoomMultiplier : 40;
            
            if (crosshair) {
                if (w.type === 'shotgun' || w.type === 'colt' || w.type === 'revolver' || w.type === 'machete') {
                    crosshair.style.display = 'block';
                } else {
                    crosshair.style.display = 'none';
                }
            }
            
            if (scopeOverlay) {
                if (w.type === 'machete') {
                    scopeOverlay.style.display = 'none';
                } else {
                    scopeOverlay.style.display = 'block';
                    if (w.type === 'sniper' || w.type === 'carbine') {
                        scopeOverlay.style.backgroundImage = 'url("/models/models armas/mira-sniper-corrigida.svg")';
                        if (this.weaponGroup) this.weaponGroup.visible = false; // Esconde arma no modo sniper
                    } else if (w.type === 'shotgun' || w.type === 'colt' || w.type === 'revolver') {
                        scopeOverlay.style.backgroundImage = 'none'; // Sem imagem de mira na tela
                        if (this.weaponGroup) this.weaponGroup.visible = true;
                    } else {
                        scopeOverlay.style.backgroundImage = 'url("/models/models armas/mira-geral.png")';
                        if (this.weaponGroup) this.weaponGroup.visible = true;
                    }
                }
            }
        }
        this.camera.updateProjectionMatrix();
    }

    private resetAim() {
        if (this.isAiming) {
            this.isAiming = false;
            this.currentScopeIndex = 0;
            if (this.wasThirdPersonBeforeAim) {
                this.isThirdPerson = true;
                this.wasThirdPersonBeforeAim = false;
            }
            this.applyScopeFOV();
        }
    }

    public shoot(isHold: boolean = false): boolean {
        if (this.shootTimer > 0 || this.isReloading) return false;
        
        const w = this.getActiveWeapon();
        if (!w) return false;
        
        const config = WEAPON_CONFIG[w.type];

        if (w.type === 'machete') {
            if (isHold) return false;
            this.soundManager.playSwitchWeapon(true); // true = tocar som do facão
            this.shootTimer = 0.6; // Tempo de cooldown
            
            this.playAnimation('knife_attack', false);
            const clip = this.assetManager?.animations['knife_attack'];
            const duration = clip ? clip.duration * 0.8 : 0.6; // Corta 20% do fim
            this.shootTimer = duration; 
            this.attackAnimTimer = duration;
            return true;
        }

        if (isHold && !config.isAutomatic) return false;

        if (w.clip > 0) {
            w.clip--;
            
            // Sons baseados no tipo da arma
            this.soundManager.playShoot(w.type);
            
            if (w.type === 'ak47' || w.type === 'stg44') this.shootTimer = 0.12;
            else if (w.type === 'mp40') this.shootTimer = 0.08;
            else if (w.type === 'thompson') this.shootTimer = 0.10;
            else if (w.type === 'colt' || w.type === 'revolver') this.shootTimer = 0.3;
            else if (w.type === 'shotgun') this.shootTimer = 0.8;
            else if (w.type === 'sniper') this.shootTimer = 1.2;
            else if (w.type === 'carbine') this.shootTimer = 1.0;
            
            if (w.clip === 0 && w.reserve > 0) {
                this.startReload();
            } else {
                this.playAnimation('shoot', false);
                const clip = this.assetManager?.animations['shoot'];
                this.attackAnimTimer = clip ? clip.duration : 0.1;
            }
            return true;
        } else {
            if (w.reserve > 0) {
                this.startReload();
                return false;
            } else if (!isHold) {
                // Tenta trocar para secundária se primária secar
                if (this.currentSlot === 'primary' && this.inventory.weapons.secondary) {
                    this.switchSlot('secondary');
                } else if (this.currentSlot === 'secondary') {
                    this.switchSlot('melee');
                }
                return false;
            }
        }
        return false;
    }

    public reload() {
        if (!this.isReloading) {
            this.startReload();
        }
    }

    private startReload() {
        if (this.isReloading) return;
        
        const w = this.getActiveWeapon();
        if (!w || w.type === 'machete') return;
        
        const config = WEAPON_CONFIG[w.type];
        if (w.clip < config.clipSize && w.reserve > 0) {
            this.isReloading = true;
            this.reloadTimer = Math.min(1.5, this.soundManager.playReload());
            this.resetAim(); // Sai da mira ao recarregar
            
            if (this.isCrouching) {
                this.playAnimation('reload_crouch', false);
                const clip = this.assetManager?.animations['reload_crouch'];
                this.attackAnimTimer = clip ? clip.duration : 1.5;
            } else {
                this.playAnimation('reload_idle', false);
                const clip = this.assetManager?.animations['reload_idle'];
                this.attackAnimTimer = clip ? clip.duration : 1.5;
            }
        }
    }

    public startGrenadeAnimation() {
        this.isThrowingGrenade = true;
        this.grenadeAnimTimer = 1.0; // Fallback se clip não existir
        
        this.playAnimation('grenade', false);
        const clip = this.assetManager?.animations['grenade'];
        if (clip) {
            this.grenadeAnimTimer = clip.duration;
            this.attackAnimTimer = clip.duration;
        } else {
            this.attackAnimTimer = 1.0;
        }
    }

    public finishReload() {
        this.isReloading = false;
        const w = this.getActiveWeapon();
        if (!w || w.type === 'machete') return;
        
        const config = WEAPON_CONFIG[w.type];
        const needed = config.clipSize - w.clip;
        const toLoad = Math.min(needed, w.reserve);
        w.clip += toLoad;
        w.reserve -= toLoad;
    }

    private useMedkit() {
        if (this.inventory.medkits > 0 && this.health < 100) {
            this.inventory.medkits--;
            this.health = Math.min(100, this.health + 50);
            console.log('Usou Kit Médico!');
        }
    }

    private updateWeaponModel(skipGeometryUpdate: boolean = false) {
        this.isReloading = false; // Cancela recarga se trocar de arma
        this.reloadTimer = 0;

        const w = this.getActiveWeapon();
        if (!w) return;

        // Tenta usar modelo .glb do AssetManager
        if (this.assetManager && this.assetManager.models[w.type]) {
            // Remove a arma antiga do grupo
            while(this.weaponGroup.children.length > 0) { 
                this.weaponGroup.remove(this.weaponGroup.children[0]); 
            }
            
            const gunModel = SkeletonUtils.clone(this.assetManager.models[w.type]) as THREE.Group;
            
            // Ajusta a rotação específica para cada arma com base no modelo
            const rot = new THREE.Euler(0, 0, 0);
            switch(w.type) {
                case 'ak47':
                case 'stg44':
                case 'thompson':
                case 'shotgun':
                    // Invertendo 180 graus (Math.PI no eixo X) para consertar "apontando pra mim e de cabeça pra baixo"
                    rot.set(Math.PI, 0, -Math.PI / 2);
                    break;
                case 'revolver':
                    // Estava de cabeça para baixo; invertendo eixo Z
                    rot.set(Math.PI / 2, Math.PI, Math.PI / 2);
                    break;
                case 'colt':
                    // Estava de cabeça para baixo; invertendo eixo Z
                    rot.set(Math.PI / 2, Math.PI, Math.PI / 2);
                    break;
                case 'mp40':
                    // Estava de cabeça para baixo; invertendo o eixo Z (girando 180 graus de -90 para +90)
                    rot.set(Math.PI / 2, Math.PI, Math.PI / 2);
                    break;
                case 'carbine':
                    // "virada para mim deitada" -> Inverter o X para apontar pra frente, e rolar com Z
                    rot.set(Math.PI / 2, 0, -Math.PI / 2);
                    break;
                case 'sniper':
                    // Tentando a rotação padrão da AK47 para resolver o "cabeça para baixo e virada pra mim"
                    rot.set(0, 0, -Math.PI / 2);
                    break;
                case 'machete':
                    rot.set(0, 0, Math.PI / 2); // Rotação original (lâmina deitada)
                    break;
            }
            
            gunModel.rotation.copy(rot);
            
            // Correções extras usando rotação local (para ignorar a rotação distorcida do osso da mão)
            if (w.type === 'machete') {
                gunModel.rotateY(Math.PI); // Gira 180 graus no próprio eixo!
            }
            if (w.type === 'stg44') {
                // Rotaciona 90 graus em torno do próprio eixo Y da arma
                gunModel.rotateY(-Math.PI / 2);
            }
            if (w.type === 'shotgun') {
                // Estava apontando para o player, girando 180 graus
                gunModel.rotateY(Math.PI);
            }
            if (w.type === 'revolver') {
                // Estava apontando para a direita, girando 90 graus para a esquerda
                gunModel.rotateY(Math.PI / 2);
            }
            
            // Corrige modelos que vieram duplicados nos arquivos .glb
            if (w.type === 'shotgun' || w.type === 'revolver') {
                gunModel.traverse((child) => {
                    if (child.name.includes('001') || child.name.includes('002') || child.name.includes('003')) {
                        child.visible = false;
                    }
                });
            }
            if (w.type === 'colt') {
                // Diminuindo o tamanho da pistola para 95%
                gunModel.scale.set(0.95, 0.95, 0.95);
            }
            if (w.type === 'revolver') {
                // Aumentando o tamanho do revólver
                gunModel.scale.set(1.5, 1.5, 1.5);
            }
            
            // Aplica posição da arma ao weaponGroup
            if (this.playerModel) {
                const invScale = 1 / this.playerModel.scale.x;
                const pos = new THREE.Vector3(0.005, 0.14, 0.02); // Fallback
                switch(w.type) {
                    case 'ak47':
                        pos.set(0.005, 0.14, 0.02);
                        break;
                    case 'stg44':
                        // 3cm para baixo, 3cm para direita (Z = 0.02 + 0.03)
                        pos.set(-0.025, 0.14, 0.05);
                        break;
                    case 'sniper':
                        // 4cm pra frente (+0.04 no Y)
                        pos.set(0.045, 0.18, 0.04);
                        break;
                    case 'carbine':
                        pos.set(0.025, 0.16, -0.01);
                        break;
                    case 'mp40':
                        // 1cm esquerda, 1cm baixo
                        pos.set(-0.005, 0.14, 0.03);
                        break;
                    case 'thompson':
                        // 2cm frente, 1cm cima, 2cm direita
                        pos.set(0.015, 0.16, 0.04);
                        break;
                    case 'shotgun':
                        // Teste extremo: 30cm para a frente (Y = 0.30) para provar o eixo
                        pos.set(0.025, 0.30, 0.12);
                        break;
                    case 'colt':
                        // 3cm para cima, mais 2cm para frente
                        pos.set(0.035, 0.19, 0.02);
                        break;
                    case 'revolver':
                        // 0.5cm para baixo (X = 0.005 - 0.005)
                        pos.set(0.000, 0.14, 0.02);
                        break;
                    case 'machete':
                        // 10cm para a frente (+0.10 no eixo Y)
                        pos.set(0.005, 0.24, 0.02);
                        break;
                }
                this.weaponGroup.position.set(pos.x * invScale, pos.y * invScale, pos.z * invScale);
            }
            
            this.weaponMesh = gunModel as any;
            this.weaponGroup.add(gunModel);
            return;
        }

        // Fallback para geometria base
        if (!this.weaponMesh || skipGeometryUpdate) return;
        
        let geom;
        let color;
        
        if (w.type === 'ak47' || w.type === 'stg44' || w.type === 'sniper' || w.type === 'shotgun' || w.type === 'carbine' || w.type === 'mp40' || w.type === 'thompson') { 
            geom = new THREE.BoxGeometry(0.1, 0.1, 0.8);
            color = 0x8B4513; 
        } else if (w.type === 'colt' || w.type === 'revolver') {
            geom = new THREE.BoxGeometry(0.08, 0.1, 0.3);
            color = 0x333333; 
        } else { // Facão
            geom = new THREE.BoxGeometry(0.02, 0.2, 0.5);
            color = 0xC0C0C0;
        }
        if (this.weaponMesh.geometry) this.weaponMesh.geometry.dispose();
        this.weaponMesh.geometry = geom;
        if (this.weaponMesh.material) (this.weaponMesh.material as THREE.MeshLambertMaterial).color.setHex(color);
    }

    public update(delta: number, obstacles: THREE.Box3[], walkableMeshes: THREE.Mesh[], enemies?: any[]) {
        if (!this.controls.isLocked) return;

        // Auto-reload passivo: se está com a arma na mão, vazia, e tem munição, recarrega
        if (!this.isReloading) {
            const w = this.getActiveWeapon();
            if (w && w.type !== 'machete' && w.clip === 0 && w.reserve > 0) {
                this.startReload();
            }
        }

        if (this.isThrowingGrenade) {
            this.grenadeAnimTimer -= delta;
            if (this.grenadeAnimTimer <= 0) {
                this.isThrowingGrenade = false;
            }
        }

        // (Lógica de animação unificada mais abaixo)

        if (this.isReloading) {
            this.reloadTimer -= delta;
            if (this.reloadTimer <= 0) {
                this.finishReload();
            }
        }

        if (this.shootTimer > 0) {
            this.shootTimer -= delta;
            // A animação do braço (faca balançando) foi substituída pela animação mixamo do corpo!
        } else {
            this.weaponGroup.rotation.x = 0;
        }

        if (this.attackAnimTimer > 0) {
            this.attackAnimTimer -= delta;
        }

        if (!this.controls.isLocked) return;

        // Fricção (decaimento exponencial para evitar bug do 180)
        const damping = Math.exp(-10.0 * delta);
        this.velocity.x *= damping;
        // Apenas o eixo Y (Gravidade e Pulo) usa momentum
        this.velocity.y -= 30.0 * delta;

        // Extrair o Yaw da câmera de forma segura (ignora pitch completamente)
        const euler = new THREE.Euler(0, 0, 0, 'YXZ');
        euler.setFromQuaternion(this.camera.quaternion);

        const forward = new THREE.Vector3(0, 0, -1);
        forward.applyAxisAngle(new THREE.Vector3(0, 1, 0), euler.y);
        
        const right = new THREE.Vector3(1, 0, 0);
        right.applyAxisAngle(new THREE.Vector3(0, 1, 0), euler.y);

        const inputDir = new THREE.Vector3();
        if (this.moveForward) inputDir.add(forward);
        if (this.moveBackward) inputDir.sub(forward);
        if (this.moveRight) inputDir.add(right);
        if (this.moveLeft) inputDir.sub(right);
        
        if (inputDir.lengthSq() > 0) {
            inputDir.normalize();
        }

        // Movimentação Crisp (sem gelo/escorregar)
        let walkSpeed = this.isCrouching ? 3.0 : 6.0;
        if (!this.isCrouching && this.isSprinting && this.moveForward) {
            walkSpeed = 10.0;
        }
        const moveX = inputDir.x * walkSpeed * delta;
        const moveZ = inputDir.z * walkSpeed * delta;

        // Lógica de Animações
        if (this.isCrouching && !this.wasCrouching) {
            // Pega o tempo real da animação stand_to_crouch se existir
            const stcClip = this.assetManager?.animations['stand_to_crouch'];
            this.crouchTransitionTimer = stcClip ? stcClip.duration : 0.5;
        }
        
        if (this.crouchTransitionTimer > 0) {
            this.crouchTransitionTimer -= delta;
        }

        this.wasCrouching = this.isCrouching;

        const isMovingXY = Math.abs(moveX) > 0 || Math.abs(moveZ) > 0;
        const weapon = this.getActiveWeapon();
        const isMelee = weapon?.type === 'machete';

        if (this.attackAnimTimer > 0) {
            // Deixa a animação de ataque/recarga/granada terminar
        } else if (!this.canJump) {
            this.playAnimation('jump', false); // Toca uma vez
        } else if (this.isCrouching) {
            if (this.crouchTransitionTimer > 0) {
                this.playAnimation('stand_to_crouch', false);
            } else if (isMovingXY) {
                if (this.moveBackward) {
                    this.playAnimation('crouch_walk_back');
                } else if (this.moveLeft) {
                    this.playAnimation('crouch_walk_left');
                } else if (this.moveRight) {
                    this.playAnimation('crouch_walk_right');
                } else {
                    this.playAnimation('crouch_walk');
                }
            } else {
                this.playAnimation('crouch_idle');
            }
        } else {
            if (isMovingXY) {
                if (this.isSprinting && this.moveForward) {
                    this.playAnimation('run');
                } else if (this.moveBackward) {
                    this.playAnimation(this.isSprinting ? 'run_backward' : 'walk_backward');
                } else if (this.moveLeft) {
                    this.playAnimation('strafe_left');
                } else if (this.moveRight) {
                    this.playAnimation('strafe_right');
                } else {
                    this.playAnimation('walk_forward');
                }
            } else {
                if (isMelee) {
                    this.playAnimation('knife_idle');
                } else {
                    this.playAnimation('idle');
                }
            }
        }

        // Atualiza o mixer uma única vez por frame
        if (this.mixer) this.mixer.update(delta);

        // Som de passos (independente da animação para manter o ritmo)
        if (isMovingXY && this.canJump) {
            this.footstepTimer -= delta;
            if (this.footstepTimer <= 0) {
                this.soundManager.playFootstep();
                this.footstepTimer = this.isCrouching ? 0.6 : 0.4;
            }
        } else {
            this.footstepTimer = 0;
        }

        if (this.mixer) this.mixer.update(delta);

        const controlObj = this.controls.object;

        if (this.playerModel) {
            // O modelo segue o dummyCamera (física real)
            this.playerModel.position.copy(controlObj.position);
            this.playerModel.position.y -= this.currentHeight; // Ajusta perfeitamente baseado na altura atual da câmera
            
            // Pega o Yaw (rotação Y) do dummyCamera
            const euler = new THREE.Euler(0, 0, 0, 'YXZ');
            euler.setFromQuaternion(this.dummyCamera.quaternion);
            
            // Se estiver em primeira pessoa, centraliza o modelo (deslocando um pouco para a esquerda/frente para compensar a pose da animação)
            if (!this.isThirdPerson) {
                const modelOffset = new THREE.Vector3(-0.15, 0, 0.1);
                modelOffset.applyEuler(euler);
                this.playerModel.position.add(modelOffset);
            }

            this.playerModel.rotation.y = euler.y + Math.PI; // Roda 180 porque Y Bot olha para Z+

            // Gerencia visibilidade da cabeça em FPS/TPS
            this.playerModel.traverse((_child: any) => {
                // Mixamo model usa nomes como Alpha_Surface, vamos esconder seções superiores se for FPS
                // A cabeça costuma ficar no topo. Em Y-Bot, o Mesh inteiro se chama Alpha_Surface.
                // Como não podemos esconder a cabeça facilmente em Y Bot se for um mesh único,
                // vamos confiar que na câmera FPS ele não bloqueie totalmente a visão,
                // ou nós damos um leve offset para não cortar a câmera.
            });
        }

        // Eixo X
        controlObj.position.x += moveX;
        this.updateAABB();
        if (this.checkCollision(obstacles, enemies)) {
            controlObj.position.x -= moveX;
        }

        // Eixo Z
        controlObj.position.z += moveZ;
        this.updateAABB();
        if (this.checkCollision(obstacles, enemies)) {
            controlObj.position.z -= moveZ;
        }

        // Eixo Y
        controlObj.position.y += this.velocity.y * delta;
        
        // Verifica o chão via Raycast
        const raycaster = new THREE.Raycaster(
            new THREE.Vector3(controlObj.position.x, controlObj.position.y, controlObj.position.z),
            new THREE.Vector3(0, -1, 0),
            0,
            this.playerHeight + 1.0 // Alcança até os pés + folga
        );
        const intersects = raycaster.intersectObjects(walkableMeshes, false);

        let groundY = 0;
        if (intersects.length > 0) {
            groundY = intersects[0].point.y;
        }

        // Suaviza a altura da câmera
        const targetHeight = this.isCrouching ? this.playerHeight * 0.75 : this.playerHeight;
        this.currentHeight += (targetHeight - this.currentHeight) * 10 * delta;

        if (controlObj.position.y < groundY + this.currentHeight) {
            controlObj.position.y = groundY + this.currentHeight;
            this.velocity.y = 0;
            this.canJump = true;
        }

        // Atualiza a câmera REAL baseada na dummyCamera
        this.camera.quaternion.copy(this.dummyCamera.quaternion);
        
        if (this.isThirdPerson) {
            // Câmera verdadeira sobre o ombro (agora que o hack visual foi removido)
            // X = 0.5 (direita), Y = -0.2 (altura do pescoço), Z = 1.2 (1.2 metros atrás)
            const offset = new THREE.Vector3(0.5, -0.2, 1.2);
            offset.applyQuaternion(this.dummyCamera.quaternion);
            this.camera.position.copy(controlObj.position).add(offset);
            
            // Garante que o player está visível
            if (this.playerModel) this.playerModel.visible = true;
        } else {
            // Primeira pessoa: câmera levemente à frente do rosto
            let offsetZ = -0.1;
            let offsetY = -0.1;
            
            if (this.isCrouching && this.isAiming) {
                // A mão do personagem tampa a visão ao mirar agachado com algumas armas
                // Empurramos a câmera mais para frente e levemente para cima para passar a mão
                offsetZ = -0.4;
                offsetY = 0.0;
            }

            const offset = new THREE.Vector3(0, offsetY, offsetZ);
            offset.applyQuaternion(this.dummyCamera.quaternion);
            this.camera.position.copy(controlObj.position).add(offset);
            
            // Mantém o player visível para o jogador poder ver o próprio corpo/mãos
            if (this.playerModel) this.playerModel.visible = true;
        }
    }

    private updateAABB() {
        this.boundingBox.setFromCenterAndSize(
            new THREE.Vector3(this.controls.object.position.x, this.controls.object.position.y - this.playerHeight / 2, this.controls.object.position.z),
            new THREE.Vector3(1, this.playerHeight, 1)
        );
    }

    private checkCollision(obstacles: THREE.Box3[], enemies?: any[]): boolean {
        for (const box of obstacles) {
            if (this.boundingBox.intersectsBox(box)) return true;
        }
        if (enemies) {
            for (const enemy of enemies) {
                if (!enemy.isDead && this.boundingBox.intersectsBox(enemy.boundingBox)) return true;
            }
        }
        return false;
    }
}
