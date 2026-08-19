import './style.css'
import { GameManager } from './game/GameManager'

// Inicia o jogo quando a página carrega
window.addEventListener('error', (e) => {
    const errDiv = document.createElement('div');
    errDiv.style.position = 'fixed';
    errDiv.style.top = '0';
    errDiv.style.left = '0';
    errDiv.style.background = 'red';
    errDiv.style.color = 'white';
    errDiv.style.zIndex = '999999';
    errDiv.innerText = `Error: ${e.message} at ${e.filename}:${e.lineno}`;
    document.body.appendChild(errDiv);
});

window.addEventListener('DOMContentLoaded', () => {
  const gameManager = new GameManager();
  gameManager.init();
});
