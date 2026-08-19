import * as THREE from 'three';
import { TextureManager } from '../graphics/TextureManager';
import { Pathfinder } from '../utils/Pathfinder';

export class TrainingLevel {
    public scene: THREE.Scene;
    public obstacles: THREE.Box3[] = [];
    public obstacleMeshes: THREE.Mesh[] = [];
    public walkableMeshes: THREE.Mesh[] = [];
    public pathfinder!: Pathfinder;
    constructor(_textureManager: TextureManager) {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xAAAAAA); // Céu cinza
        this.scene.fog = new THREE.Fog(0xAAAAAA, 10, 100);

        this.setupLights();
        this.buildGround();
        this.buildShootingRange();

        // O pathfinder pode ficar vazio para o campo de treinamento,
        // já que os inimigos serão dummies parados.
        this.pathfinder = new Pathfinder(this as any);
    }

    private setupLights() {
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
        this.scene.add(ambientLight);

        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(50, 100, 50);
        dirLight.castShadow = true;
        dirLight.shadow.camera.near = 0.5;
        dirLight.shadow.camera.far = 200;
        dirLight.shadow.camera.left = -50;
        dirLight.shadow.camera.right = 50;
        dirLight.shadow.camera.top = 50;
        dirLight.shadow.camera.bottom = -50;
        this.scene.add(dirLight);
    }

    private buildGround() {
        const size = 100;
        const geometry = new THREE.PlaneGeometry(size, size);
        const material = new THREE.MeshStandardMaterial({ 
            color: 0x555555,
            roughness: 0.8,
            metalness: 0.2
        });
        
        const ground = new THREE.Mesh(geometry, material);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);
        this.walkableMeshes.push(ground);

        // Grade para ajudar na noção de distância
        const gridHelper = new THREE.GridHelper(size, size, 0x00ff00, 0x333333);
        gridHelper.position.y = 0.01;
        this.scene.add(gridHelper);
    }

    private buildShootingRange() {
        // Paredes laterais do estande
        const wallMat = new THREE.MeshStandardMaterial({ color: 0x444444 });
        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(2, 5, 100), wallMat);
        leftWall.position.set(-10, 2.5, 0);
        this.scene.add(leftWall);
        this.addObstacle(leftWall);

        const rightWall = new THREE.Mesh(new THREE.BoxGeometry(2, 5, 100), wallMat);
        rightWall.position.set(10, 2.5, 0);
        this.scene.add(rightWall);
        this.addObstacle(rightWall);

        const backWall = new THREE.Mesh(new THREE.BoxGeometry(20, 5, 2), wallMat);
        backWall.position.set(0, 2.5, -45);
        this.scene.add(backWall);
        this.addObstacle(backWall);

        // Marcações de distância
        const distances = [5, 10, 20, 30, 40];
        distances.forEach(d => {
            const markerMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
            const marker = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 20), markerMat);
            marker.position.set(0, 0.05, -d);
            marker.rotation.y = Math.PI / 2;
            this.scene.add(marker);
        });
    }

    private addObstacle(mesh: THREE.Mesh) {
        mesh.geometry.computeBoundingBox();
        const box = mesh.geometry.boundingBox!.clone();
        box.applyMatrix4(mesh.matrixWorld);
        this.obstacles.push(box);
        this.obstacleMeshes.push(mesh);
    }
}
