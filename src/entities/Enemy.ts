import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Player } from './Player';
import { SoundManager } from '../audio/SoundManager';
import { TextureManager } from '../graphics/TextureManager';
import { AssetManager } from '../graphics/AssetManager';


export class Enemy {
    public mesh: THREE.Group;
    public hitboxes: THREE.Mesh[] = [];
    public boundingBox = new THREE.Box3();
    public health = 100;
    public isDead = false;

    public state: 'patrol' | 'chase' | 'attack' | 'take_cover' | 'investigate' | 'hit' = 'patrol';
    private startPos: THREE.Vector3;
    private patrolTarget = new THREE.Vector3();
    private coverTarget = new THREE.Vector3();
    private currentPath: THREE.Vector3[] = [];
    private pathUpdateTimer = 0;

    private shootTimer = 0;

    private soundManager: SoundManager;
    private footstepSound: THREE.PositionalAudio;
    private shootSound: THREE.PositionalAudio;
    private footstepTimer = 0;

    private mixer?: THREE.AnimationMixer;
    private currentAction?: THREE.AnimationAction;
    private currentAnimName: string = '';
    private assetManager: AssetManager;
    private level: any;
    public isDummy: boolean = false;

    constructor(position: THREE.Vector3, soundManager: SoundManager, _textureManager: TextureManager, assetManager: AssetManager, level: any, isDummy: boolean = false) {
        this.startPos = position.clone();
        this.soundManager = soundManager;
        this.assetManager = assetManager;
        this.level = level;
        this.isDummy = isDummy;
        
        this.mesh = new THREE.Group();
        this.mesh.position.copy(position);

        // Hitboxes exatos para o tamanho do boneco
        const headMat = new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.5, wireframe: false, visible: this.isDummy });
        const torsoMat = new THREE.MeshBasicMaterial({ color: 0x00ff00, transparent: true, opacity: 0.5, wireframe: false, visible: this.isDummy });
        const legsMat = new THREE.MeshBasicMaterial({ color: 0x0000ff, transparent: true, opacity: 0.5, wireframe: false, visible: this.isDummy });

        const headHitbox = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.25), headMat);
        headHitbox.position.y = 1.55; // Altura real da cabeça
        headHitbox.userData = { type: 'head', damageMultiplier: 3.0, enemy: this };
        this.mesh.add(headHitbox);
        this.hitboxes.push(headHitbox);

        const torsoHitbox = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.3), torsoMat);
        torsoHitbox.position.y = 0.95; // Tronco
        torsoHitbox.userData = { type: 'torso', damageMultiplier: 1.0, enemy: this };
        this.mesh.add(torsoHitbox);
        this.hitboxes.push(torsoHitbox);

        const legsHitbox = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.3), legsMat);
        legsHitbox.position.y = 0.35;
        legsHitbox.userData = { type: 'legs', damageMultiplier: 0.5, enemy: this };
        this.mesh.add(legsHitbox);
        this.hitboxes.push(legsHitbox);

        // Placeholder visual vermelho translúcido
        const placeholder = new THREE.Mesh(
            new THREE.CylinderGeometry(0.4, 0.4, 1.8),
            new THREE.MeshStandardMaterial({ color: 0xFF0000, transparent: true, opacity: 0.5, wireframe: true })
        );
        placeholder.position.y = 0.9;
        this.mesh.add(placeholder);

        // Arma simplificada invisivel só pra ter o som ancorado
        const gunAnchor = new THREE.Object3D();
        gunAnchor.position.set(0, 1.0, 0.5);
        this.mesh.add(gunAnchor);

        this.footstepSound = this.soundManager.attachEnemyFootstepSound(this.mesh);
        this.shootSound = this.soundManager.attachEnemyShootSound(gunAnchor);

        const model = this.assetManager.cloneModel('enemy');
        if (model) {
            this.mesh.remove(placeholder);
            this.mesh.add(model);
            
            // Adicionar uma arma na mão do modelo
            let rightHand: THREE.Object3D | null = null;
            model.traverse((child) => {
                if (!rightHand && child.name.toLowerCase().includes('righthand')) {
                    rightHand = child;
                }
            });
            
            let enemyGun: THREE.Object3D;
            if (this.assetManager.models['ak47']) {
                enemyGun = SkeletonUtils.clone(this.assetManager.models['ak47']) as THREE.Group;
                enemyGun.rotation.set(Math.PI, 0, -Math.PI / 2);
            } else {
                const gunGeo = new THREE.BoxGeometry(0.08, 0.15, 0.6);
                const gunMat = new THREE.MeshLambertMaterial({ color: 0x111111 });
                enemyGun = new THREE.Mesh(gunGeo, gunMat);
            }
            
            if (rightHand) {
                // Cancela a escala do modelo pai (enemy.fbx)
                const invScale = 1 / model.scale.x;
                enemyGun.scale.set(invScale, invScale, invScale);

                // Ajusta rotação e posição pra ficar na mão
                if (this.assetManager.models['ak47']) {
                    // Mudado X para 0.005 (0.5cm para cima) e Z para 0.02 (1cm para esquerda)
                    enemyGun.position.set(0.005 * invScale, 0.14 * invScale, 0.02 * invScale);
                } else {
                    enemyGun.position.set(0, 0.1 * invScale, 0.1 * invScale);
                    enemyGun.rotation.x = Math.PI / 2;
                }
                (rightHand as THREE.Object3D).add(enemyGun);
            } else {
                enemyGun.position.set(0.3, 1.2, 0.5);
                this.mesh.add(enemyGun);
            }
            
            this.mixer = new THREE.AnimationMixer(model);
            this.playAnimation('idle'); // Toca idle por padrão
        }

        this.setNewPatrolTarget();
        this.updateBoundingBox();
    }

    private playAnimation(name: string, loop: boolean = true) {
        if (!this.mixer || this.currentAnimName === name) return;
        
        const clip = this.assetManager.animations[name];
        if (!clip) return;

        const action = this.mixer.clipAction(clip);
        action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
        action.clampWhenFinished = !loop;

        if (name === 'die' || name === 'walk_die') {
            action.timeScale = 1.2; // Velocidade mais natural
        } else {
            action.timeScale = 1.0;
        }

        if (this.currentAction) {
            if (name === 'die' || name === 'walk_die') {
                this.currentAction.stop(); // Para instantaneamente a animação de correr
                action.play();
            } else {
                action.reset();
                action.play();
                action.crossFadeFrom(this.currentAction, 0.3, true);
            }
        } else {
            action.play();
        }

        this.currentAction = action;
        this.currentAnimName = name;
    }

    private setNewPatrolTarget() {
        this.patrolTarget.set(
            this.startPos.x + (Math.random() * 20 - 10),
            this.mesh.position.y,
            this.startPos.z + (Math.random() * 20 - 10)
        );
    }

    public update(delta: number, player: Player, smokes?: { mesh: THREE.Group, timer: number, maxTimer: number }[], onShoot?: (start: THREE.Vector3, end: THREE.Vector3) => void, allEnemies?: Enemy[]) {
        if (this.isDead) {
            if (this.mixer) this.mixer.update(delta);
            return;
        }

        if (this.isDummy) {
            this.state = 'patrol'; // Just stay idle
            this.playAnimation('idle');
            if (this.mixer) this.mixer.update(delta);
            return;
        }

        this.updateBoundingBox();
        const playerPos = player.controls.object.position;
        const distanceToPlayer = this.mesh.position.distanceTo(playerPos);

        // Raycast Ocular para Visão
        let canSeePlayer = false;
        if (distanceToPlayer < 40) {
            const origin = this.mesh.position.clone();
            origin.y += 1.6; // Altura dos olhos
            const target = playerPos.clone(); // playerPos.y já é a câmera (altura dos olhos)
            
            const rayDirection = new THREE.Vector3().subVectors(target, origin).normalize();
            const ray = new THREE.Ray(origin, rayDirection);
            
            let blocked = false;
            
            // Usar Raycaster Real para visão perfeita, otimizado para não travar
            const raycaster = new THREE.Raycaster(origin, rayDirection);
            
            // Intersecta obstáculos e superfícies andáveis (como o mezanino/teto)
            const allMeshes = [...this.level.obstacleMeshes, ...this.level.walkableMeshes];
            const intersects = raycaster.intersectObjects(allMeshes, false);
            if (intersects.length > 0) {
                if (intersects[0].distance < distanceToPlayer) {
                    blocked = true;
                }
            }

            // Verifica se a fumaça está bloqueando a visão
            if (!blocked && smokes) {
                for (const smoke of smokes) {
                    // O raio da fumaça baseia-se no scale (máx ~1.5) multiplicado pela dispersão das partículas
                    const smokeRadius = smoke.mesh.scale.x * 2.5; 
                    const distToSmokeCenter = ray.distanceSqToPoint(smoke.mesh.position);
                    
                    if (distToSmokeCenter < smokeRadius * smokeRadius) {
                        const distOriginToSmoke = origin.distanceTo(smoke.mesh.position);
                        // Confirma se a fumaça está ENTRE o inimigo e o player
                        if (distOriginToSmoke < distanceToPlayer) {
                            blocked = true;
                            break;
                        }
                    }
                }
            }

            canSeePlayer = !blocked;
        }

        // Transição de estado baseada em visão
        if (canSeePlayer) {
            // Se está em take_cover, ele ignora a visão até chegar no cover
            if (this.state !== 'take_cover') {
                if (distanceToPlayer < 15) {
                    this.state = 'attack';
                } else if (distanceToPlayer >= 15 && distanceToPlayer < 40) {
                    this.state = 'chase';
                } else {
                    this.state = 'patrol'; 
                }
            }
        } else {
            // Se o inimigo não vê mais o jogador (escondido), fica parado de guarda
            // Se estiver investigando, continua investigando
            if (this.state !== 'patrol' && this.state !== 'investigate' && this.state !== 'take_cover') {
                this.state = 'investigate';
                this.patrolTarget.copy(playerPos);
            }
        }

        const direction = new THREE.Vector3();
        let moveDist = 0;
        let usePathfinding = false;
        let targetPos = new THREE.Vector3();

        if (this.state === 'attack') {
            // Fica parado (ou andaria muito devagar de lado), rotaciona para o player e atira
            targetPos.copy(playerPos);
            direction.subVectors(playerPos, this.mesh.position);
            direction.y = 0;
            direction.normalize();

            // Atirar apenas quando estiver em estado de ataque
            this.tryShoot(delta, player, playerPos, onShoot, 0.5, 2.0);
        } else if (this.state === 'chase') {
            // Correr na direção do jogador para chegar na distância de ataque (15m)
            targetPos.copy(playerPos);
            moveDist = 5.0 * delta;
            usePathfinding = true;
        } else if (this.state === 'take_cover') {
            // Correr para a posição de cover
            targetPos.copy(this.coverTarget);
            
            if (this.mesh.position.distanceTo(this.coverTarget) < 1.0) {
                // Chegou no cover, volta a atacar (vai atirar de trás da parede)
                this.state = 'attack';
                direction.subVectors(playerPos, this.mesh.position);
                direction.y = 0;
                direction.normalize();
                moveDist = 0;
            } else {
                moveDist = 6.0 * delta; // Sprint para o cover
                usePathfinding = true;
                
                // Tiro de supressão se o player ainda estiver visível
                if (canSeePlayer) {
                    this.tryShoot(delta, player, playerPos, onShoot, 1.0, 3.0); // Atira com menos frequência enquanto corre
                }
            }
        } else if (this.state === 'investigate') {
            // Andar investigar barulho ou última posição do jogador
            targetPos.copy(this.patrolTarget);
            const dist = this.mesh.position.distanceTo(player.controls.object.position);
            
            if (dist < 2.5) { // Atacar
                this.state = 'attack';
                this.playAnimation('enemy_run');
                this.currentPath = [];
            } else {
                moveDist = 2.5 * delta;
                usePathfinding = true;
            }
        } else if (this.state === 'patrol') {
            // Ficar de guarda parado (não se move mais)
            moveDist = 0;
        }

        if (usePathfinding && moveDist > 0) {
            this.pathUpdateTimer -= delta;
            if (this.pathUpdateTimer <= 0 || this.currentPath.length === 0) {
                if (this.level.pathfinder) {
                    this.currentPath = this.level.pathfinder.findPath(this.mesh.position, targetPos);
                }
                this.pathUpdateTimer = 0.5 + Math.random() * 0.5;
            }

            if (this.currentPath.length > 0) {
                let nextWaypoint = this.currentPath[0];
                // Remover waypoint se estiver muito perto
                while (this.currentPath.length > 0 && 
                       this.mesh.position.distanceToSquared(new THREE.Vector3(this.currentPath[0].x, this.mesh.position.y, this.currentPath[0].z)) < 1.0) {
                    this.currentPath.shift();
                    if (this.currentPath.length > 0) {
                        nextWaypoint = this.currentPath[0];
                    }
                }

                if (this.currentPath.length > 0) {
                    direction.subVectors(new THREE.Vector3(nextWaypoint.x, this.mesh.position.y, nextWaypoint.z), this.mesh.position);
                    direction.y = 0;
                    direction.normalize();
                } else {
                    direction.subVectors(targetPos, this.mesh.position);
                    direction.y = 0;
                    direction.normalize();
                }
            } else {
                direction.subVectors(targetPos, this.mesh.position);
                direction.y = 0;
                direction.normalize();
            }
        }

        // Aplicar Movimento com Colisão Física (Deslizamento Independente X/Z)
        if (moveDist > 0) {
            const currentPos = this.mesh.position;
            let nextPosX = currentPos.x + direction.x * moveDist;
            let nextPosZ = currentPos.z + direction.z * moveDist;

            let canMoveX = true;
            let canMoveZ = true;

            const boxX = new THREE.Box3().setFromCenterAndSize(
                new THREE.Vector3(nextPosX, currentPos.y + 0.9, currentPos.z),
                new THREE.Vector3(0.8, 1.8, 0.8)
            );
            
            const boxZ = new THREE.Box3().setFromCenterAndSize(
                new THREE.Vector3(currentPos.x, currentPos.y + 0.9, nextPosZ),
                new THREE.Vector3(0.8, 1.8, 0.8)
            );

            for (const box of this.level.obstacles) {
                if (boxX.intersectsBox(box)) canMoveX = false;
                if (boxZ.intersectsBox(box)) canMoveZ = false;
            }

            if (boxX.intersectsBox(player.boundingBox)) canMoveX = false;
            if (boxZ.intersectsBox(player.boundingBox)) canMoveZ = false;

            if (allEnemies) {
                for (const other of allEnemies) {
                    if (other !== this && !other.isDead) {
                        if (boxX.intersectsBox(other.boundingBox)) canMoveX = false;
                        if (boxZ.intersectsBox(other.boundingBox)) canMoveZ = false;
                    }
                }
            }

            if (canMoveX) this.mesh.position.x = nextPosX;
            if (canMoveZ) this.mesh.position.z = nextPosZ;

            if (!canMoveX && !canMoveZ) {
                moveDist = 0; // Totalmente bloqueado
                if (this.state === 'patrol') {
                    this.setNewPatrolTarget();
                } else {
                    // Força recálculo do caminho se ficou travado no obstáculo
                    this.pathUpdateTimer = 0;
                }
            }
        }

        // Faz o inimigo sempre olhar pra direção em que está indo ou atirando de forma suave
        if (direction.lengthSq() > 0.01) {
            const targetAngle = Math.atan2(direction.x, direction.z);
            let currentAngle = this.mesh.rotation.y;
            let diff = targetAngle - currentAngle;
            
            while (diff < -Math.PI) diff += Math.PI * 2;
            while (diff > Math.PI) diff -= Math.PI * 2;
            
            this.mesh.rotation.y += diff * 10.0 * delta;
        }

        // Escolhe animação baseada no estado
        if (this.state === 'attack') {
            this.playAnimation('shoot'); // Firing rifle
        } else if (this.state === 'chase' || this.state === 'take_cover') {
            this.playAnimation('run');  // Rifle run
        } else if (this.state === 'investigate' || this.state === 'patrol') {
            this.playAnimation('walk_forward'); // Andando pra investigar
        } else if (this.state === 'hit') {
            // Mantém tocando o hit reaction
        } else {
            this.playAnimation('idle'); // Parado de guarda
        }
        // Som de passos
        if (moveDist > 0) {
            this.footstepTimer -= delta;
            if (this.footstepTimer <= 0) {
                this.soundManager.playEnemyFootstep(this.footstepSound);
                this.footstepTimer = this.state === 'chase' ? 0.4 : 0.6; // Mais rápido correndo
            }
        }
        if (this.mixer) {
            this.mixer.update(delta); // Atualiza animações do modelo 3D
        }

        this.updateBoundingBox();
    }

    private updateBoundingBox() {
        this.boundingBox.setFromObject(this.mesh);
    }

    private tryShoot(delta: number, player: any, playerPos: THREE.Vector3, onShoot: ((start: THREE.Vector3, end: THREE.Vector3) => void) | undefined, minWait: number, maxWait: number) {
        this.shootTimer -= delta;
        if (this.shootTimer <= 0) {
            this.shootTimer = minWait + Math.random() * (maxWait - minWait);
            
            // Se está correndo pro cover, precisão cai muito (20% vs 50%)
            const baseChance = this.state === 'take_cover' ? 0.2 : 0.5;
            const hit = Math.random() < baseChance;
            
            if (hit) {
                player.health -= 10;
            }

            if (onShoot) {
                const start = this.mesh.position.clone();
                start.y += 1.0; // Sai da altura da arma
                const end = playerPos.clone();
                end.y -= 0.3; // Atira no peito (câmera - 0.3)
                
                if (!hit) {
                    end.x += (Math.random() - 0.5) * 6;
                    end.y += (Math.random() - 0.5) * 6;
                    end.z += (Math.random() - 0.5) * 6;
                }

                // Faz raycast para o tiro visual parar na parede perfeitamente
                const rayDir = new THREE.Vector3().subVectors(end, start).normalize();
                const raycaster = new THREE.Raycaster(start, rayDir);
                
                // Otimização: testa contra obstacleMeshes e walkableMeshes
                const allMeshes = [...this.level.obstacleMeshes, ...this.level.walkableMeshes];
                const intersects = raycaster.intersectObjects(allMeshes, false);
                if (intersects.length > 0) {
                    const d = intersects[0].distance;
                    if (d < start.distanceTo(end)) {
                        end.copy(intersects[0].point);
                    }
                }

                onShoot(start, end);
            }
            
            this.soundManager.playEnemyShoot(this.shootSound);
        }
    }

    public takeDamage(amount: number, attackerPos: THREE.Vector3) {
        if (this.isDead) return;
        this.health -= amount;
        
        if (this.health <= 0) {
            this.isDead = true;
            
            // Toca a animação de morte baseada no AssetManager do player! (O AssetManager carrega na var global)
            // Na verdade, o inimigo tem seu próprio mixer, mas usa os clips do AssetManager
            this.playAnimation('walk_die', false);
            
            // Deixa a animação lidar com a queda até o chão.
            // O fallback que forçava a rotação em 90 graus foi removido para não quebrar a animação.
            
        } else {
            // Tomou tiro de longe e sobreviveu, busca cover IMEDIATAMENTE!
            this.playAnimation('hit_reaction', false);
            
            // Pausa a IA por 0.5s enquanto reage
            this.state = 'hit';
            setTimeout(() => {
                if (!this.isDead) {
                    this.state = 'take_cover';
                    this.findCoverFrom(attackerPos);
                }
            }, 500);
        }
    }

    public hearSound(soundOrigin: THREE.Vector3) {
        if (this.state === 'patrol') {
            this.state = 'investigate';
            this.patrolTarget.copy(soundOrigin);
            this.patrolTarget.x += (Math.random() - 0.5) * 5;
            this.patrolTarget.z += (Math.random() - 0.5) * 5;
        }
    }

    private findCoverFrom(threatPos: THREE.Vector3) {
        let bestCover = null;
        let bestDist = Infinity;
        
        for (const box of this.level.obstacles) {
            const boxCenter = new THREE.Vector3();
            box.getCenter(boxCenter);
            
            const distToEnemy = this.mesh.position.distanceTo(boxCenter);
            // Acha o cover mais próximo num raio de 40m
            if (distToEnemy < 40 && distToEnemy < bestDist) {
                bestDist = distToEnemy;
                bestCover = box;
            }
        }
        
        if (bestCover) {
            const boxCenter = new THREE.Vector3();
            bestCover.getCenter(boxCenter);
            
            // Calcula o ponto diretamente "atrás" do obstáculo em relação à ameaça
            const directionFromThreat = new THREE.Vector3().subVectors(boxCenter, threatPos);
            directionFromThreat.y = 0;
            directionFromThreat.normalize();
            
            const boxSize = new THREE.Vector3();
            bestCover.getSize(boxSize);
            const coverOffset = Math.max(boxSize.x, boxSize.z) * 0.6 + 1.0;
            
            this.coverTarget.copy(boxCenter).addScaledVector(directionFromThreat, coverOffset);
        } else {
            // Se não tem cover, vai pra cima atacar!
            this.state = 'chase';
        }
    }
}
