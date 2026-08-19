import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export class AssetManager {
    public models: { [key: string]: THREE.Group } = {};
    public animations: { [key: string]: THREE.AnimationClip } = {};
    
    private loader = new FBXLoader();
    private gltfLoader = new GLTFLoader();

    // Carrega tudo que é necessário para iniciar o jogo
    public async loadAll(onProgress?: (percent: number) => void): Promise<void> {
        console.log("Iniciando carregamento de Assets pesados...");
        
        THREE.DefaultLoadingManager.onProgress = (url, itemsLoaded, itemsTotal) => {
            const percent = (itemsLoaded / itemsTotal) * 100;
            if (onProgress) onProgress(percent);
        };
        
        const allPromises: Promise<void>[] = [];

        // 1. Carregar Modelos Base
        allPromises.push(this.loadModel('enemy', '/models/enemy.fbx')); // Volta para o enemy original
        allPromises.push(this.loadModel('player', '/models/Y Bot.fbx')); // Agora o player é FBX na pasta raiz

        // 2. Carregar Animações
        const animFiles = [
            // Animações do Inimigo (novas adicionadas na pasta models)
            { name: 'enemy_idle', path: '/models/rifle aiming idle.fbx' },
            { name: 'enemy_walk', path: '/models/walking.fbx' },
            { name: 'enemy_run', path: '/models/rifle run.fbx' },
            { name: 'die', file: 'Dying.fbx' }, // Dying ficou na raiz
            { name: 'walk_die', file: 'Dying.fbx' }, // Reutilizando Dying
            
            // Animações do Player (novas)
            { name: 'idle', path: '/models/rifle aiming idle.fbx' },
            { name: 'walk_forward', path: '/models/walking.fbx' },
            { name: 'walk_backward', path: '/models/walking backwards.fbx' },
            { name: 'strafe_left', path: '/models/strafe left.fbx' },
            { name: 'strafe_right', path: '/models/strafe right.fbx' },
            { name: 'run', path: '/models/rifle run.fbx' },
            { name: 'reload_walk', path: '/models/reloading.fbx' },
            { name: 'reload_idle', path: '/models/reloading.fbx' },
            { name: 'reload_crouch', path: '/models/reloading.fbx' },
            { name: 'shoot', path: '/models/firing rifle.fbx' },
            { name: 'grenade', path: '/models/toss grenade.fbx' },
            { name: 'jump', path: '/models/Jump Up.fbx' },
            { name: 'stand_to_crouch', path: '/models/Stand To Crouch.fbx' },
            { name: 'crouch_idle', path: '/models/Crouch Idle.fbx' },
            { name: 'crouch_walk', path: '/models/Walk Crouching Forward.fbx' },
            { name: 'crouch_walk_back', path: '/models/Walk Crouching Backward Right.fbx' },
            { name: 'crouch_walk_left', path: '/models/Walk Crouching Forward Left.fbx' },
            { name: 'crouch_walk_right', path: '/models/Walk Crouching Right.fbx' },
            { name: 'knife_idle', path: '/models/Knife Idle.fbx' },
            { name: 'knife_attack', path: '/models/quando dar facada.fbx' },
            
            // Animações de Pistola
            { name: 'pistol_idle', path: '/models/pistol idle.fbx' },
            { name: 'pistol_walk_forward', path: '/models/pistol walk.fbx' },
            { name: 'pistol_walk_backward', path: '/models/pistol walk backward.fbx' },
            { name: 'pistol_strafe_left', path: '/models/pistol strafe.fbx' },
            { name: 'pistol_strafe_right', path: '/models/pistol strafe (2).fbx' },
            { name: 'pistol_run', path: '/models/pistol run.fbx' },
            { name: 'pistol_run_backward', path: '/models/pistol run backward.fbx' },
            { name: 'pistol_jump', path: '/models/pistol jump.fbx' },
            { name: 'pistol_stand_to_crouch', path: '/models/pistol stand to kneel.fbx' },
            { name: 'pistol_crouch_to_stand', path: '/models/pistol kneel to stand.fbx' },
            { name: 'pistol_crouch_idle', path: '/models/pistol kneeling idle.fbx' },
            { name: 'pistol_crouch_walk', path: '/models/pistol walk arc.fbx' },
            { name: 'pistol_crouch_walk_back', path: '/models/pistol walk backward arc.fbx' },
            { name: 'pistol_crouch_walk_left', path: '/models/pistol strafe.fbx' }, // fallback for now
            { name: 'pistol_crouch_walk_right', path: '/models/pistol strafe (2).fbx' }, // fallback for now
            
            // Outras animações adicionadas pelo usuário
            { name: 'run_backward', path: '/models/run backwards.fbx' },
            { name: 'hit_reaction', path: '/models/hit reaction.fbx' },
            { name: 'turn_left', path: '/models/turn left.fbx' },
            { name: 'turn_right', path: '/models/turning right 45 degrees.fbx' },
            { name: 'strafe_generic', path: '/models/strafe.fbx' },
            { name: 'strafe_2', path: '/models/strafe (2).fbx' },
            { name: 'rifle_jump', path: '/models/rifle jump.fbx' }
        ];

        for (const anim of animFiles) {
            if (anim.path) {
                allPromises.push(this.loadAnimation(anim.name, anim.path));
            } else if (anim.file) {
                allPromises.push(this.loadAnimation(anim.name, `/models/${anim.file}`));
            }
        }
        
        // 3. Carregar Armas (.glb)
        const weaponFiles = [
            { name: 'ak47', file: 'Ak 47 - rifle.glb' },
            { name: 'stg44', file: 'Sturmgewehr 44 - rifle.glb' },
            { name: 'carbine', file: 'carabina.glb' },
            { name: 'colt', file: 'colt-pistola.glb' },
            { name: 'machete', file: 'facao.glb' },
            { name: 'mp40', file: 'mp_40 - submetralhadora.glb' },
            { name: 'revolver', file: 'revolver-pistola.glb' },
            { name: 'shotgun', file: 'shotgun.glb' },
            { name: 'sniper', file: 'sniper.glb' },
            { name: 'thompson', file: 'thompson-submetralhadora.glb' },
            { name: 'granada', file: 'granada.glb' },
            { name: 'smoke_grenade', file: 'smoke_grenade.glb' },
            { name: 'medkit', file: 'medkit_2.glb' }
        ];

        for (const wpn of weaponFiles) {
            allPromises.push(this.loadGLTF(wpn.name, `/models/models armas/${wpn.file}`));
        }
        
        // Aguarda todos carregarem em paralelo
        await Promise.all(allPromises);
        
        console.log("Assets carregados!");
    }

    private loadModel(key: string, path: string): Promise<void> {
        return new Promise((resolve) => {
            this.loader.load(path, (fbx) => {
                // Remove scaling fixo e calcula o tamanho real do modelo
                // Mixamo models vêm com tamanhos malucos
                const box = new THREE.Box3().setFromObject(fbx);
                const size = new THREE.Vector3();
                box.getSize(size);
                
                // Se o tamanho Y for muito pequeno ou muito grande, ajustamos para ficar com 1.8m
                if (size.y > 0) {
                    const scaleFactor = 1.8 / size.y;
                    fbx.scale.set(scaleFactor, scaleFactor, scaleFactor);
                } else {
                    fbx.scale.set(0.01, 0.01, 0.01); // Fallback
                }
                
                fbx.traverse((child) => {
                    if ((child as THREE.Mesh).isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                    }
                });
                
                this.models[key] = fbx;
                resolve();
            }, undefined, () => {
                console.error(`Erro ao carregar modelo ${path}`);
                resolve(); // resolve pra não travar o jogo
            });
        });
    }

    private loadAnimation(key: string, path: string): Promise<void> {
        return new Promise((resolve) => {
            this.loader.load(path, (fbx) => {
                if (fbx.animations && fbx.animations.length > 0) {
                    const clip = fbx.animations[0];
                    // HACK GENIAL 2.0: Anular o Root Motion (X e Z) mas manter o agachar/pular (Y)
                    for (const track of clip.tracks) {
                        if (track.name.toLowerCase().includes('hips.position')) {
                            const values = track.values;
                            const startX = values[0];
                            const startZ = values[2];
                            for (let i = 0; i < values.length; i += 3) {
                                values[i] = startX;     // Trava o X
                                // values[i+1] (Y) não é modificado!
                                values[i+2] = startZ;   // Trava o Z
                            }
                        }
                    }
                    this.animations[key] = clip;
                }
                resolve();
            }, undefined, () => {
                console.warn(`Animação ${path} não encontrada. Ignorando...`);
                resolve(); // resolve silenciosamente
            });
        });
    }

    // Cria uma cópia independente do modelo com seu próprio esqueleto
    public cloneModel(key: string): THREE.Group | null {
        const model = this.models[key];
        if (!model) return null;
        
        // Usa SkeletonUtils para clonar SkinnedMeshes corretamente
        return SkeletonUtils.clone(model) as THREE.Group;
    }

    private loadGLTF(key: string, path: string): Promise<void> {
        return new Promise((resolve) => {
            this.gltfLoader.load(path, (gltf) => {
                const model = gltf.scene;
                
                const box = new THREE.Box3().setFromObject(model);
                const center = new THREE.Vector3();
                box.getCenter(center);
                
                // Centraliza a arma subtraindo o centro
                model.position.sub(center);
                
                const wrapper = new THREE.Group();
                wrapper.add(model);
                
                const size = new THREE.Vector3();
                box.getSize(size);
                
                const maxDim = Math.max(size.x, size.y, size.z);
                if (maxDim > 0) {
                    const scaleFactor = 0.8 / maxDim; // As armas ficarão com 80cm na maior dimensão
                    wrapper.scale.set(scaleFactor, scaleFactor, scaleFactor);
                }

                wrapper.traverse((child) => {
                    if ((child as THREE.Mesh).isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                    }
                });
                
                this.models[key] = wrapper;
                resolve();
            }, undefined, () => {
                console.error(`Erro ao carregar modelo ${path}`);
                resolve(); // resolve pra não travar o jogo
            });
        });
    }
}
