import { Player } from '../entities/Player';

export class UIManager {
    private hud: HTMLElement;
    private loadingScreen: HTMLElement;
    private loadingProgress: HTMLElement;
    private loadingPercent: HTMLElement;
    private startScreen: HTMLElement;
    private inventoryScreen: HTMLElement;
    private mapScreen: HTMLElement;
    private endScreen: HTMLElement;
    private settingsScreen: HTMLElement;
    private menuOverlay: HTMLElement;

    private healthBar: HTMLElement;
    private healthText: HTMLElement;
    private currentWeapon: HTMLElement;
    private currentAmmo: HTMLElement;
    private medkitCount: HTMLElement;
    private grenadeCount: HTMLElement;
    private smokeCount: HTMLElement;
    private mineCount: HTMLElement;
    private interactionText: HTMLElement;

    constructor() {
        this.hud = document.getElementById('hud')!;
        this.loadingScreen = document.getElementById('loading-screen')!;
        this.loadingProgress = document.getElementById('loading-progress')!;
        this.loadingPercent = document.getElementById('loading-percent')!;
        this.startScreen = document.getElementById('start-screen')!;
        this.inventoryScreen = document.getElementById('inventory-screen')!;
        this.mapScreen = document.getElementById('map-screen')!;
        this.endScreen = document.getElementById('end-screen')!;
        this.settingsScreen = document.getElementById('settings-screen')!;
        this.menuOverlay = document.getElementById('menu-overlay')!;

        this.healthBar = document.getElementById('health-bar')!;
        this.healthText = document.getElementById('health-text')!;
        this.currentWeapon = document.getElementById('current-weapon')!;
        this.currentAmmo = document.getElementById('current-ammo')!;
        this.medkitCount = document.getElementById('medkit-count')!;
        this.grenadeCount = document.getElementById('grenade-count')!;
        this.smokeCount = document.getElementById('smoke-count')!;
        this.mineCount = document.getElementById('mine-count')!;
        this.interactionText = document.getElementById('interaction-text')!;
    }

    showLoadingScreen() {
        this.loadingScreen.style.display = 'flex';
        this.menuOverlay.style.display = 'none';
        this.hud.style.display = 'none';
    }

    updateLoadingProgress(percent: number) {
        this.loadingProgress.style.width = `${percent}%`;
        this.loadingPercent.innerText = `${Math.floor(percent)}%`;
    }

    hideLoadingScreen() {
        this.loadingScreen.style.display = 'none';
    }

    showStartScreen() {
        this.menuOverlay.style.display = 'flex';
        this.startScreen.style.display = 'block';
        this.inventoryScreen.style.display = 'none';
        this.mapScreen.style.display = 'none';
        this.endScreen.style.display = 'none';
        this.settingsScreen.style.display = 'none';
        this.hud.style.display = 'none';
    }

    showSettingsScreen() {
        this.menuOverlay.style.display = 'flex';
        this.startScreen.style.display = 'none';
        this.inventoryScreen.style.display = 'none';
        this.mapScreen.style.display = 'none';
        this.endScreen.style.display = 'none';
        this.settingsScreen.style.display = 'block';
        this.hud.style.display = 'none';
    }

    showHUD() {
        this.menuOverlay.style.display = 'none';
        this.startScreen.style.display = 'none';
        this.inventoryScreen.style.display = 'none';
        this.mapScreen.style.display = 'none';
        this.endScreen.style.display = 'none';
        this.settingsScreen.style.display = 'none';
        this.hud.style.display = 'block';
    }

    showInventory(player: Player) {
        this.menuOverlay.style.display = 'flex';
        this.inventoryScreen.style.display = 'block';
        this.hud.style.display = 'none';

        document.getElementById('inv-health')!.innerText = player.health.toString();
        document.getElementById('inv-medkits')!.innerText = player.inventory.medkits.toString();
        document.getElementById('inv-grenades')!.innerText = player.inventory.grenades.toString();
        document.getElementById('inv-mines')!.innerText = player.inventory.mines.toString();
        const primary = player.inventory.weapons.primary;
        const secondary = player.inventory.weapons.secondary;
        document.getElementById('inv-rifle-ammo')!.innerText = primary ? `${primary.type.toUpperCase()}: ${primary.clip} / ${primary.reserve}` : 'Primária: Vazia';
        document.getElementById('inv-pistol-ammo')!.innerText = secondary ? `${secondary.type.toUpperCase()}: ${secondary.clip} / ${secondary.reserve}` : 'Secundária: Vazia';
        
        let weaponName = '-';
        const active = player.getActiveWeapon();
        if (active) weaponName = active.type.toUpperCase();
        document.getElementById('inv-weapon')!.innerText = weaponName;
    }

    showMap() {
        this.menuOverlay.style.display = 'flex';
        this.mapScreen.style.display = 'block';
        this.hud.style.display = 'none';
    }

    showGameOver(won: boolean) {
        this.menuOverlay.style.display = 'flex';
        this.endScreen.style.display = 'block';
        this.hud.style.display = 'none';
        
        const title = document.getElementById('end-title')!;
        const subtitle = document.getElementById('end-subtitle')!;
        
        if (won) {
            title.innerText = 'MISSÃO CONCLUÍDA';
            subtitle.innerText = 'Você recuperou a fazenda.';
        } else {
            title.innerText = 'VOCÊ MORREU';
            subtitle.innerText = 'Pressione ENTER para tentar novamente.';
        }
    }

    updateHUD(player: Player) {
        this.healthBar.style.width = `${player.health}%`;
        this.healthText.innerText = `Vida: ${player.health}`;
        
        let weaponName = '-';
        let ammoText = '-';
        
        const w = player.getActiveWeapon();
        if (w) {
            weaponName = w.type.toUpperCase();
            if (w.type === 'machete') {
                ammoText = 'INF';
            } else {
                ammoText = `${w.clip} / ${w.reserve}`;
            }
        }
        
        this.currentWeapon.innerText = weaponName;
        this.currentAmmo.innerText = ammoText;
        
        if (this.medkitCount) this.medkitCount.innerText = player.inventory.medkits.toString();
        this.grenadeCount.innerText = player.inventory.grenades.toString();
        this.smokeCount.innerText = player.inventory.smokes.toString();
        this.mineCount.innerText = player.inventory.mines.toString();
    }

    showInteraction(text: string | null) {
        if (text) {
            this.interactionText.style.display = 'block';
            this.interactionText.innerText = `[F] ${text}`;
        } else {
            this.interactionText.style.display = 'none';
        }
    }

    showFloatingDamage(damage: number, x: number, y: number, isCrit: boolean) {
        const damageEl = document.createElement('div');
        damageEl.innerText = isCrit ? `HEADSHOT! ${Math.floor(damage)}` : `${Math.floor(damage)}`;
        damageEl.className = 'floating-damage';
        if (isCrit) damageEl.classList.add('crit');

        damageEl.style.left = `${x}px`;
        damageEl.style.top = `${y}px`;

        this.hud.appendChild(damageEl);

        // Remove após a animação (1 segundo)
        setTimeout(() => {
            damageEl.remove();
        }, 1000);
    }
}
