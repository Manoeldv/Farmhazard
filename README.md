# FARMHAZARD (Em Obra)

FARMHAZARD é um jogo de tiro em primeira pessoa (FPS) 3D desenvolvido para rodar diretamente no navegador, focado na sobrevivência em um ambiente de fazenda com zumbis/inimigos. O projeto foi construído utilizando TypeScript e [Three.js](https://threejs.org/), empacotado com [Vite](https://vitejs.dev/).

## Funcionalidades Principais

* **Gráficos 3D no Navegador**: Renderização através de WebGL usando Three.js.
* **Sistema de HUD Completo**: Interface do usuário incluindo minimapa, barra de vida, munição, inventário e mira.
* **Sistema de Armas e Inventário**: Múltiplas armas (Rifle, Pistolas, Shotguns, Snipers, etc.) com sistema de munição e recarregamento.
* **Equipamentos Secundários**: Kits médicos, granadas, granadas de fumaça e minas terrestres.
* **Menus Dinâmicos**: Telas de configuração (sensibilidade, áudio, controles), inventário, mapa interativo, e tela de fim de jogo.
* **Dificuldade Escalável**: Diferentes modos de dificuldade (Fácil, Médio, Difícil e "PROPRAY").
* **Campo de Treinamento**: Modo dedicado para praticar mecânicas do jogo.

## Estrutura do Projeto

* `index.html`: Arquivo de entrada e estrutura principal da Interface (HUD e Menus).
* `src/`: Diretório contendo todo o código-fonte em TypeScript.
  * `main.ts`: Ponto de entrada do código da aplicação.
  * `game/`: Lógica central do jogo (loop principal, instâncias).
  * `entities/`: Entidades do jogo (Jogador, Inimigos, Armas, Itens).
  * `world/`: Lógica de níveis e mapas (Campo de treinamento, Fazenda).
  * `ui/`: Gerenciamento da interface de usuário e HUD.
  * `graphics/`: Integrações com a engine do Three.js e gerenciamento de câmera/cenários.
  * `utils/`: Funções utilitárias e auxílio.
  * `assets/` e `audio/`: Gerenciamento de recursos de mídia.

## Requisitos e Como Executar

Para rodar este projeto localmente você precisará ter o [Node.js](https://nodejs.org/) instalado em seu sistema.

1. Instale as dependências:
```bash
npm install
```

2. Inicie o servidor de desenvolvimento:
```bash
npm run dev
```

A aplicação será aberta na porta 5173 por padrão (ex: `http://localhost:5173`). O projeto também inclui scripts para expor a porta com `localtunnel` ou `localhost.run`.

## Controles Padrão

* **Movimentação**: WASD
* **Pular**: Espaço
* **Agachar**: Control (Esquerdo)
* **Atirar / Mirar**: Botão Esquerdo / Direito do Mouse
* **Recarregar**: R
* **Pegar Itens/Interagir**: F
* **Armas**: 1 (Primária), 2 (Secundária), 3 (Facão)
* **Equipamentos**: C (Curar), 4 (Granada), 5 (Smoke), H (Mina)
* **Mochila (Inventário)**: Tab
* **Mapa**: M
