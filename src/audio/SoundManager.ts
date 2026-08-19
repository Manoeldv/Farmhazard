import * as THREE from 'three';

export class SoundManager {
    public listener: THREE.AudioListener;
    private audioLoader = new THREE.AudioLoader();
    
    // Buffers globais carregados
    private buffers: { [key: string]: AudioBuffer } = {};
    
    // Canais globais
    private ambientSound: THREE.Audio;
    private reloadSound: THREE.Audio;
    private footstepSound: THREE.Audio;
    private uiSound: THREE.Audio;
    
    public musicVolume = 1.0;
    public sfxVolume = 1.0;

    // Pool de áudio para tiros (permite sobreposição sem cortar)
    private shootPool: THREE.Audio[] = [];
    private shootPoolIndex = 0;

    constructor(camera: THREE.PerspectiveCamera) {
        this.listener = new THREE.AudioListener();
        camera.add(this.listener);

        this.ambientSound = new THREE.Audio(this.listener);
        this.reloadSound = new THREE.Audio(this.listener);
        this.footstepSound = new THREE.Audio(this.listener);
        this.uiSound = new THREE.Audio(this.listener);

        for (let i = 0; i < 10; i++) {
            this.shootPool.push(new THREE.Audio(this.listener));
        }

        this.loadSounds();
    }

    private loadSounds() {
        const load = (name: string, file: string) => {
            this.audioLoader.load(file, (buffer) => {
                this.buffers[name] = buffer;
            }, undefined, () => {
                console.warn(`Erro ao carregar áudio: ${file}`);
            });
        };

        load('ambient', '/sounds/music durante jogo.mp3');
        load('shoot_rifle', '/sounds/som de rifle automantico atirando.mp3');
        load('shoot_pistol', '/sounds/som do tiro pistola.mp3');
        load('shoot_sniper', '/sounds/som sniper.mp3');
        load('shoot_shotgun', '/sounds/som shotgun.mp3');
        load('shoot_carbine', '/sounds/tiro carabina.mp3');
        load('machete_swing', '/sounds/som de quando puxa o facao para mão ou quando ele esta na mão e clica sem acertar um adversário.mp3');
        load('machete_hit', '/sounds/som de quando facao acerta o alvo.mp3');
        load('reload', '/sounds/som de recarregar armar.mp3');
        load('explosion', '/sounds/explosion.wav'); // Som original mantido
        load('footstep', '/sounds/som de passo.mp3');
        load('victory', '/sounds/som de quando ganha a partida.mp3');
        load('gameover', '/sounds/som quando perde.mp3');
    }

    public init() {
        if (this.listener.context.state === 'suspended') {
            this.listener.context.resume();
        }
    }

    public resume() {
        if (this.listener.context.state === 'suspended') {
            this.listener.context.resume();
        }
    }

    public playAmbient() {
        if (this.buffers['ambient'] && !this.ambientSound.isPlaying) {
            this.ambientSound.setBuffer(this.buffers['ambient']);
            this.ambientSound.setLoop(true);
            this.ambientSound.setVolume(0.3 * this.musicVolume); // Aplica volume de música
            this.ambientSound.play();
        }
    }

    public setMasterVolume(vol: number) {
        this.listener.setMasterVolume(vol);
    }

    public setMusicVolume(vol: number) {
        this.musicVolume = vol;
        if (this.ambientSound.isPlaying) {
            this.ambientSound.setVolume(0.3 * this.musicVolume);
        }
    }

    public setSFXVolume(vol: number) {
        this.sfxVolume = vol;
    }

    public stopAmbient() {
        if (this.ambientSound.isPlaying) {
            this.ambientSound.stop();
        }
    }

    public playShoot(weaponType: string) {
        let soundKey = 'shoot_rifle';
        if (weaponType === 'pistol' || weaponType === 'colt' || weaponType === 'revolver') soundKey = 'shoot_pistol';
        else if (weaponType === 'sniper') soundKey = 'shoot_sniper';
        else if (weaponType === 'shotgun') soundKey = 'shoot_shotgun';
        else if (weaponType === 'carbine') soundKey = 'shoot_carbine';
        else if (weaponType === 'machete' || weaponType === 'facao') soundKey = 'machete_swing';
        
        if (this.buffers[soundKey]) {
            const sound = this.shootPool[this.shootPoolIndex];
            if (sound.isPlaying) sound.stop();
            sound.setBuffer(this.buffers[soundKey]);
            sound.setVolume(0.5 * this.sfxVolume);
            sound.play();
            
            // Corta o áudio da sniper pela metade do tempo
            if (weaponType === 'sniper') {
                setTimeout(() => {
                    if (sound.isPlaying) sound.stop();
                }, (this.buffers[soundKey].duration * 1000) / 2);
            }
            
            // Avança no pool circular
            this.shootPoolIndex = (this.shootPoolIndex + 1) % this.shootPool.length;
        }
    }

    public playMacheteHit() {
        if (this.buffers['machete_hit']) {
            const sound = this.shootPool[this.shootPoolIndex];
            if (sound.isPlaying) sound.stop();
            sound.setBuffer(this.buffers['machete_hit']);
            sound.setVolume(0.8 * this.sfxVolume);
            sound.play();
            this.shootPoolIndex = (this.shootPoolIndex + 1) % this.shootPool.length;
        }
    }

    public playFootstep() {
        if (this.buffers['footstep']) {
            if (this.footstepSound.isPlaying) this.footstepSound.stop();
            this.footstepSound.setBuffer(this.buffers['footstep']);
            this.footstepSound.setVolume(0.5 * this.sfxVolume);
            this.footstepSound.play();
        }
    }

    public playReload(): number {
        if (this.buffers['reload']) {
            if (this.reloadSound.isPlaying) this.reloadSound.stop();
            this.reloadSound.setBuffer(this.buffers['reload']);
            this.reloadSound.setVolume(0.5 * this.sfxVolume);
            this.reloadSound.play();
            return this.buffers['reload'].duration;
        }
        return 2.0; // tempo padrão se o som falhar
    }

    public playSwitchWeapon(isMachete: boolean = false) {
        if (isMachete && this.buffers['machete_swing']) {
            const sound = this.shootPool[this.shootPoolIndex];
            if (sound.isPlaying) sound.stop();
            sound.setBuffer(this.buffers['machete_swing']);
            sound.setVolume(0.5 * this.sfxVolume);
            sound.play();
            this.shootPoolIndex = (this.shootPoolIndex + 1) % this.shootPool.length;
        }
    }

    public playVictory() {
        this.stopAmbient();
        if (this.buffers['victory']) {
            this.uiSound.setBuffer(this.buffers['victory']);
            this.uiSound.setVolume(0.8 * this.musicVolume); // Usa music volume porque é uma música de fundo
            this.uiSound.play();
        }
    }

    public playGameOver() {
        this.stopAmbient();
        if (this.buffers['gameover']) {
            this.uiSound.setBuffer(this.buffers['gameover']);
            this.uiSound.setVolume(0.8 * this.musicVolume);
            this.uiSound.play();
        }
    }

    // Usado pelo inimigo para atirar com PositionalAudio
    public attachEnemyShootSound(mesh: THREE.Object3D): THREE.PositionalAudio {
        const sound = new THREE.PositionalAudio(this.listener);
        mesh.add(sound);
        return sound;
    }

    public playEnemyShoot(soundNode: THREE.PositionalAudio) {
        if (this.buffers['shoot_pistol']) {
            if (soundNode.isPlaying) soundNode.stop();
            soundNode.setBuffer(this.buffers['shoot_pistol']);
            soundNode.setRefDistance(10);
            soundNode.setVolume(0.8 * this.sfxVolume);
            soundNode.play();
        }
    }

    // Usado pelo inimigo para os passos com PositionalAudio
    public attachEnemyFootstepSound(mesh: THREE.Object3D): THREE.PositionalAudio {
        const sound = new THREE.PositionalAudio(this.listener);
        mesh.add(sound);
        return sound;
    }

    public playEnemyFootstep(soundNode: THREE.PositionalAudio) {
        if (this.buffers['footstep']) {
            if (soundNode.isPlaying) soundNode.stop();
            soundNode.setBuffer(this.buffers['footstep']);
            soundNode.setRefDistance(5);
            soundNode.setVolume(0.8 * this.sfxVolume);
            soundNode.play();
        }
    }

    // Explosão 3D instanciada no local
    public playExplosion(position: THREE.Vector3, scene: THREE.Scene) {
        if (this.buffers['explosion']) {
            const sound = new THREE.PositionalAudio(this.listener);
            sound.setBuffer(this.buffers['explosion']);
            sound.setRefDistance(20);
            sound.setVolume(1.0 * this.sfxVolume);
            
            const dummy = new THREE.Object3D();
            dummy.position.copy(position);
            scene.add(dummy);
            dummy.add(sound);
            
            sound.play();

            // Limpa o nó de áudio após a explosão
            setTimeout(() => {
                if (sound.isPlaying) sound.stop();
                dummy.remove(sound);
                scene.remove(dummy);
            }, 3000);
        }
    }
}
