import * as THREE from 'three';
import { FarmLevel } from '../world/FarmLevel';

interface Node {
    x: number;
    z: number;
    g: number;
    h: number;
    f: number;
    parent: Node | null;
}

export class Pathfinder {
    private grid: boolean[][] = [];
    private cellSize: number = 1.0;
    private minX: number = -100;
    private minZ: number = -100;
    private width: number = 200;
    private depth: number = 200;

    constructor(level: FarmLevel) {
        this.buildGrid(level);
    }

    private buildGrid(level: FarmLevel) {
        this.grid = [];
        for (let x = 0; x < this.width; x++) {
            this.grid[x] = [];
            for (let z = 0; z < this.depth; z++) {
                // Determine the world position of the center of this cell
                const worldX = this.minX + x * this.cellSize + this.cellSize / 2;
                const worldZ = this.minZ + z * this.cellSize + this.cellSize / 2;
                
                // Create a box for the cell, simulating enemy size
                const cellBox = new THREE.Box3().setFromCenterAndSize(
                    new THREE.Vector3(worldX, 1.0, worldZ),
                    new THREE.Vector3(this.cellSize, 2.0, this.cellSize)
                );

                let isWalkable = true;
                for (const box of level.obstacles) {
                    if (cellBox.intersectsBox(box)) {
                        isWalkable = false;
                        break;
                    }
                }
                this.grid[x][z] = isWalkable;
            }
        }
    }

    private worldToGrid(x: number, z: number) {
        const gridX = Math.floor((x - this.minX) / this.cellSize);
        const gridZ = Math.floor((z - this.minZ) / this.cellSize);
        return { x: gridX, z: gridZ };
    }

    private gridToWorld(x: number, z: number) {
        return new THREE.Vector3(
            this.minX + x * this.cellSize + this.cellSize / 2,
            0,
            this.minZ + z * this.cellSize + this.cellSize / 2
        );
    }

    public findPath(startPos: THREE.Vector3, targetPos: THREE.Vector3): THREE.Vector3[] {
        const start = this.worldToGrid(startPos.x, startPos.z);
        const target = this.worldToGrid(targetPos.x, targetPos.z);

        // Clamping to grid
        start.x = Math.max(0, Math.min(this.width - 1, start.x));
        start.z = Math.max(0, Math.min(this.depth - 1, start.z));
        target.x = Math.max(0, Math.min(this.width - 1, target.x));
        target.z = Math.max(0, Math.min(this.depth - 1, target.z));

        let openList: Node[] = [];
        let closedList: boolean[][] = Array.from({ length: this.width }, () => Array(this.depth).fill(false));

        const startNode: Node = { x: start.x, z: start.z, g: 0, h: 0, f: 0, parent: null };
        openList.push(startNode);

        const maxIterations = 2000;
        let iterations = 0;

        while (openList.length > 0 && iterations < maxIterations) {
            iterations++;
            // Find node with lowest f
            let currentIndex = 0;
            for (let i = 1; i < openList.length; i++) {
                if (openList[i].f < openList[currentIndex].f) {
                    currentIndex = i;
                }
            }

            const current = openList[currentIndex];

            // Reached target?
            if (current.x === target.x && current.z === target.z) {
                const path: THREE.Vector3[] = [];
                let curr: Node | null = current;
                while (curr !== null) {
                    path.push(this.gridToWorld(curr.x, curr.z));
                    curr = curr.parent;
                }
                path.reverse();
                return path;
            }

            // Move current to closed
            openList.splice(currentIndex, 1);
            closedList[current.x][current.z] = true;

            // Check neighbors
            const neighbors = [
                { x: current.x - 1, z: current.z },
                { x: current.x + 1, z: current.z },
                { x: current.x, z: current.z - 1 },
                { x: current.x, z: current.z + 1 },
                { x: current.x - 1, z: current.z - 1 },
                { x: current.x + 1, z: current.z - 1 },
                { x: current.x - 1, z: current.z + 1 },
                { x: current.x + 1, z: current.z + 1 }
            ];

            for (const neighborPos of neighbors) {
                const nx = neighborPos.x;
                const nz = neighborPos.z;

                if (nx < 0 || nx >= this.width || nz < 0 || nz >= this.depth) continue;
                if (!this.grid[nx][nz]) continue; // Wall
                if (closedList[nx][nz]) continue; // Already evaluated

                const isDiagonal = (nx !== current.x && nz !== current.z);
                const gCost = current.g + (isDiagonal ? 1.414 : 1.0);

                let neighborNode = openList.find(n => n.x === nx && n.z === nz);

                if (!neighborNode) {
                    const hCost = Math.sqrt(Math.pow(nx - target.x, 2) + Math.pow(nz - target.z, 2));
                    neighborNode = { x: nx, z: nz, g: gCost, h: hCost, f: gCost + hCost, parent: current };
                    openList.push(neighborNode);
                } else if (gCost < neighborNode.g) {
                    neighborNode.g = gCost;
                    neighborNode.f = gCost + neighborNode.h;
                    neighborNode.parent = current;
                }
            }
        }

        return []; // No path found
    }
}
