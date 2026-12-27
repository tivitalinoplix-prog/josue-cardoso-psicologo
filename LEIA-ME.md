# Site Josué Cardoso Reis — Versão Editorial com Árvore em Scrollytelling

Abra `index.html` diretamente no navegador (duplo clique). Não exige servidor local, framework nem etapa de build.

## Estrutura do Projeto
- `index.html`: Página institucional completa em HTML puro com SEO Local (Macaé — RJ / Imbetiba), psicoterapia online, Schema.org (`Psychologist`), Open Graph / Twitter Cards (`1200x630`), favicon botânico e WhatsApp oficial configurado (`+55 21 99283-3597`) com mensagens específicas por seção.
- `styles.css`: Sistema editorial sóbrio (marfim `#FAF8F4`, azul-marinho `#0B2D57`, azul-sereno `#7A9EC2`, verde-sálvia `#4B735E` no desfecho), filetes finos sem excesso de caixas, superfícies translúcidas dosadas e layout mobile dedicado (testado em `1440x900`, `390x844` e `360x800`).
- `tree-scroll.js`: Árvore botânica editorial em Canvas 2D puro, sincronizada com as seções reais da página:
  - **Hero (`#inicio`):** raízes firmadas com sombra no solo e tronco com textura de casca respirando ao lado do texto.
  - **Quando buscar (`#identificacao`) & Abordagem TCC (`#abordagem`):** crescimento do tronco, galhos primários, secundários e brotos delicados nas pontas.
  - **Sobre (`#sobre`) & Atendimento (`#atendimento`):** folhas agrupadas em cachos naturais com 3 camadas de profundidade e nervura discreta, evoluindo do azul-sereno para tons verdes luminosos.
  - **Dúvidas (`#duvidas`) & Convite final:** a copa converge suavemente para o centro, emoldurando o convite final com luz suave e poucas folhas caindo lentamente.
  - **Rolar para cima:** reverte todo o crescimento e a posição suavemente.
  - **Performance e acessibilidade:** DPR limitado, `requestAnimationFrame` interrompido automaticamente quando ocioso ou com aba oculta, e suporte total a `prefers-reduced-motion: reduce` (árvore completa e estática).
- `script.js`: Barra de progresso de leitura, scroll reveal escalonado, abas acessíveis da TCC (setas/Home/End), acordeão de FAQ, menu mobile com `Escape` e clique fora, fallback elegante de monograma para o retrato e recolhimento coordenado do botão flutuante e do indicador da árvore no rodapé ético.
- `assets/josue-perfil.png`: Foto oficial do psicólogo (mantenha seu arquivo original nesta pasta).
- `assets/favicon.svg`: Favicon vetorial derivado do ornamento botânico da marca.
- `assets/og-share.png`: Imagem de compartilhamento social (`1200x630`) coerente com a identidade editorial da marca.

## Como Ajustar Posição, Tamanho, Opacidade e Ritmo da Árvore
No topo de `tree-scroll.js`, edite apenas o objeto `CONFIG`:
- `CONFIG.desktop` / `CONFIG.mobile`:
  - `xBase`: posição horizontal no Hero e seções (`0` = esquerda, `1` = direita; padrão desktop `0.785`, mobile `0.66`).
  - `xFinal`: posição horizontal no convite final (`0.50` = centralizada emoldurando o CTA).
  - `yBase` e `yFinal`: altura da linha do solo na janela (`0.905` = próximo à base com respiro para as raízes).
  - `scale` e `finalScale`: escala geral da árvore.
  - `opacity`: transparência da árvore (`1.0` no desktop; `0.52` no mobile para manter leitura confortável).
- `CONFIG.rhythm`:
  - `heroInitialProgress`: quanto da árvore já aparece no topo da página (`0.21` exibe raízes e base do tronco).
  - `smoothness`: velocidade de suavização da rolagem (valores maiores respondem mais rápido; padrão `7.5`).
- `CONFIG.milestones`:
  - Ajusta o progresso exato (`0..1`) de cada seção (`hero`, `identificacao`, `abordagem`, `sobre`, `atendimento`, `duvidas`, `convite`).
- `CONFIG.finale`:
  - Controla a partir de qual progresso surgem as poucas folhas caindo (`fallingLeaves`) e motas sutis de luz (`lightMotes`).

## Pendências antes da publicação em domínio definitivo
1. **Domínio oficial (`index.html`)**: substitua o placeholder `https://SEU-DOMINIO-OFICIAL.com.br` nas tags `og:url`, `og:image` e `twitter:image` pelo domínio definitivo registrado no Registro.br.
2. **Foto oficial (`assets/josue-perfil.png`)**: mantenha o arquivo original `assets/josue-perfil.png` na pasta `assets/` (caso o arquivo não esteja presente localmente, o site exibe automaticamente um monograma editorial `JC` sem quebrar o layout).
