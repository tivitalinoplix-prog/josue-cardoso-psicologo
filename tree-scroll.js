/**
 * Josué Cardoso Reis — Psicólogo Clínico (CRP 05/28223)
 * Motor Editorial de Árvore Botânica em Scrollytelling (Canvas 2D puro, 60fps)
 *
 * OTIMIZAÇÕES DE PERFORMANCE (60FPS):
 * - Normais geométricas dos galhos pré-calculadas uma única vez na inicialização.
 * - Paleta cromática das 3 camadas de folhas pré-computada 1x por quadro (6 cálculos em vez de 500+).
 * - Sprites radiais offscreen pré-renderizados para aguadas atmosféricas e motas de luz
 *   (zero criação de createRadialGradient dentro de loops por quadro).
 * - Cache estático offscreen quando a rolagem estabiliza no convite final (< 1ms/quadro).
 * - requestAnimationFrame pausado automaticamente quando ocioso ou com aba oculta.
 *
 * COMO AJUSTAR RAPIDAMENTE:
 * Altere apenas o objeto `CONFIG` abaixo para calibrar posição, escala, opacidade,
 * ritmo de suavização, transição cromática e marcos por seção.
 */
(function (global) {
  'use strict';

  /* ==========================================================================
     CONFIGURAÇÃO PRINCIPAL
     ========================================================================== */
  var CONFIG = {
    /* Posição e escala no Desktop (> 960px) */
    desktop: {
      xBase: 0.77,       // Posição horizontal no Hero e seções (palco aberto à direita)
      xFinal: 0.50,      // Posição horizontal no convite final (centraliza emoldurando o CTA)
      yBase: 0.875,      // Linha do solo no Hero e seções (raízes e sombra com folga)
      yFinal: 0.985,     // Linha do solo no convite final (copa inteira respira abaixo do header)
      scale: 0.90,       // Escala base
      finalScale: 1.00,  // Escala no convite final
      opacity: 1.0
    },

    /* Posição e escala no Mobile (<= 960px) */
    mobile: {
      xBase: 0.74,       // Lateral direita no Hero para tronco e raízes aparecerem ao lado do conteúdo
      xFinal: 0.50,      // Centralizada no convite final
      yBase: 0.86,       // Acima dos controles inferiores
      yFinal: 0.92,
      scale: 0.92,
      finalScale: 1.02,
      opacity: 0.64      // Presença nítida e delicada sem prejudicar leitura
    },

    /* Ritmo da rolagem e orçamento de quadros */
    rhythm: {
      heroInitialProgress: 0.255, // Topo da página: raízes firmadas + tronco escultórico visíveis
      smoothness: 8.2,            // Suavização independente da taxa de atualização (60Hz/120Hz)
      settleEpsilon: 0.00045,     // Pausa RAF automaticamente ao estabilizar
      ambientFpsInterval: 0.042,  // ~24fps no ambiente final sobre cache estático (< 1ms/quadro)
      desktopMaxDpr: 2,
      mobileMaxDpr: 1.5
    },

    /* Marcos reais sincronizados às seções da página (0..1) */
    milestones: {
      hero: 0.255,         // #inicio: raízes firmadas e tronco com textura de casca
      identificacao: 0.40, // #identificacao: tronco pleno e galhos primários
      abordagem: 0.55,     // #abordagem: galhos secundários, ramos e brotos
      sobre: 0.71,         // #sobre: camadas 1 e 2 de folhas surgindo
      atendimento: 0.85,   // #atendimento: 3 camadas de profundidade + transição verde-luminosa
      duvidas: 0.94,       // #duvidas: copa exuberante
      convite: 1.00        // .closing-panel: copa completa emoldurando o convite
    },

    /* Camadas de profundidade das folhas (atraso escalonado suave baseado na rolagem) */
    leafDepth: {
      backDelay: 0.00,     // Camada 0 (fundo etéreo/desfocado): surge primeiro
      midDelay: 0.036,     // Camada 1 (plano médio estrutural): preenche o volume
      frontDelay: 0.072    // Camada 2 (primeiro plano nítido com nervura): fecha o relevo
    },

    /* Detalhe final sutil (somente com copa completa) */
    finale: {
      activeThreshold: 0.90,
      fallingLeaves: 5,
      lightMotes: 10
    }
  };

  /* ==========================================================================
     1. FUNÇÕES PURAS DE MATEMÁTICA, COR E COREOGRAFIA (testáveis isoladamente)
     ========================================================================== */
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    var u = clamp(t, 0, 1);
    return 1 - Math.pow(1 - u, 3);
  }

  function easeInOutSine(t) {
    var u = clamp(t, 0, 1);
    return -(Math.cos(Math.PI * u) - 1) / 2;
  }

  function smoothstep(edge0, edge1, x) {
    if (edge1 === edge0) return x < edge0 ? 0 : 1;
    var t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function mixRgb(colorA, colorB, t) {
    var k = clamp(t, 0, 1);
    return {
      r: Math.round(lerp(colorA.r, colorB.r, k)),
      g: Math.round(lerp(colorA.g, colorB.g, k)),
      b: Math.round(lerp(colorA.b, colorB.b, k))
    };
  }

  function rgbString(c) {
    return 'rgb(' + c.r + ',' + c.g + ',' + c.b + ')';
  }

  function normalizeAnchors(rawStops) {
    if (!rawStops || !rawStops.length) return [];
    var stops = rawStops.map(function (s) {
      return { y: Math.max(0, s.y), p: clamp(s.p, 0, 1) };
    });
    for (var i = 1; i < stops.length; i++) {
      if (stops[i].y < stops[i - 1].y) stops[i].y = stops[i - 1].y;
      if (stops[i].p < stops[i - 1].p) stops[i].p = stops[i - 1].p;
    }
    return stops;
  }

  function interpolateProgress(y, anchors) {
    if (!anchors || !anchors.length) return 1;
    var first = anchors[0];
    var last = anchors[anchors.length - 1];
    if (y <= first.y) return first.p;
    if (y >= last.y) return last.p;

    for (var i = 0; i < anchors.length - 1; i++) {
      var a = anchors[i];
      var b = anchors[i + 1];
      if (y >= a.y && y <= b.y) {
        var span = b.y - a.y;
        if (span <= 0.5) return b.p;
        var localT = (y - a.y) / span;
        var easedT = lerp(localT, easeInOutSine(localT), 0.35);
        return lerp(a.p, b.p, easedT);
      }
    }
    return last.p;
  }

  function computeCenterBlend(progress) {
    return smoothstep(0.86, 0.985, progress);
  }

  /**
   * Calcula o avanço suave de uma camada específica de folhas (0 = fundo, 1 = meio, 2 = frente).
   */
  function leafLayerReveal(progress, birth, duration) {
    var raw = clamp((progress - birth) / duration, 0, 1);
    if (raw <= 0) return { raw: 0, scale: 0, alpha: 0 };
    return {
      raw: raw,
      scale: 0.20 + 0.80 * easeOutCubic(raw),
      alpha: easeInOutSine(raw)
    };
  }

  function stageNameFor(progress) {
    if (progress < 0.33) return 'Raízes e tronco';
    if (progress < 0.48) return 'Tronco e galhos';
    if (progress < 0.64) return 'Galhos e brotos';
    if (progress < 0.78) return 'Primeiras folhas';
    if (progress < 0.93) return 'Copa em formação';
    return 'Copa completa';
  }

  var PureMath = {
    CONFIG: CONFIG,
    clamp: clamp,
    lerp: lerp,
    easeOutCubic: easeOutCubic,
    easeInOutSine: easeInOutSine,
    smoothstep: smoothstep,
    mixRgb: mixRgb,
    rgbString: rgbString,
    normalizeAnchors: normalizeAnchors,
    interpolateProgress: interpolateProgress,
    computeCenterBlend: computeCenterBlend,
    leafLayerReveal: leafLayerReveal,
    stageNameFor: stageNameFor
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PureMath;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  global.TreeScrollMath = PureMath;

  /* ==========================================================================
     2. INICIALIZAÇÃO DO CANVAS, SPRITES PRÉ-RENDERIZADOS E CACHE OFFSCREEN
     ========================================================================== */
  var canvas = document.getElementById('treeCanvas');
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  var cacheCanvas = document.createElement('canvas');
  var cacheCtx = cacheCanvas.getContext('2d', { alpha: true });
  var cacheValid = false;
  var cachedProgress = -1;

  /* Sprites offscreen pré-renderizados: eliminam 100% dos createRadialGradient em loop */
  function createRadialSprite(size, r, g, b, innerAlpha, midAlpha) {
    var sp = document.createElement('canvas');
    sp.width = size;
    sp.height = size;
    var sctx = sp.getContext('2d');
    var half = size * 0.5;
    var grad = sctx.createRadialGradient(half, half, size * 0.04, half, half, half);
    grad.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',' + innerAlpha + ')');
    grad.addColorStop(0.52, 'rgba(' + r + ',' + g + ',' + b + ',' + midAlpha + ')');
    grad.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, size, size);
    return sp;
  }

  var spriteMote = createRadialSprite(32, 255, 250, 232, 0.95, 0.35);
  var spriteWashCool = createRadialSprite(64, 122, 158, 194, 0.85, 0.28);
  var spriteWashSage = createRadialSprite(64, 102, 152, 118, 0.85, 0.28);
  var spriteShadowCool = createRadialSprite(96, 11, 45, 87, 0.9, 0.32);
  var spriteShadowWarm = createRadialSprite(96, 44, 76, 62, 0.9, 0.32);

  var stageLabel = document.getElementById('treeStageLabel');
  var stageBar = document.getElementById('treeStageBar');

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var prefersReducedMotion = motionQuery.matches;

  var seed = 20260528;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function range(min, max) {
    return min + rand() * (max - min);
  }

  /* ==========================================================================
     3. PALETA CROMÁTICA EVOLUTIVA (pré-computada 1x por quadro)
     ========================================================================== */
  var LEAF_COLOR_PAIRS = [
    { start: { r: 122, g: 158, b: 194 }, end: { r: 88,  g: 142, b: 112 } }, // Azul-sereno -> Sálvia luminosa
    { start: { r: 58,  g: 94,  b: 132 }, end: { r: 56,  g: 106, b: 82  } }, // Marinho suave -> Verde-bosque sóbrio
    { start: { r: 94,  g: 126, b: 144 }, end: { r: 122, g: 166, b: 120 } }, // Ardósia mineral -> Folha oliva clara
    { start: { r: 148, g: 178, b: 204 }, end: { r: 154, g: 188, b: 142 } }, // Celeste névoa -> Celadon iluminado
    { start: { r: 42,  g: 74,  b: 110 }, end: { r: 70,  g: 118, b: 96  } }, // Azul-profundo -> Eucalipto sereno
    { start: { r: 110, g: 146, b: 172 }, end: { r: 112, g: 154, b: 140 } }  // Ponte azul-sereno/verde
  ];

  /* Buffers reutilizáveis de cor por quadro (zero alocação dentro do loop de folhas) */
  var frameLeafMidColors = new Array(LEAF_COLOR_PAIRS.length);
  var frameLeafBackColors = new Array(LEAF_COLOR_PAIRS.length);
  var frameLeafFrontColors = new Array(LEAF_COLOR_PAIRS.length);
  var frameVeinStroke = 'rgb(11,45,87)';
  var frameTwigFill = 'rgb(44,54,68)';
  var frameBudFill = 'rgb(122,158,194)';

  function updateFramePalette(lightShift) {
    for (var i = 0; i < LEAF_COLOR_PAIRS.length; i++) {
      var pair = LEAF_COLOR_PAIRS[i];
      var base = mixRgb(pair.start, pair.end, lightShift);
      /* Camada 0 (fundo): mais clara e atmosférica para profundidade */
      var back = mixRgb(base, { r: 232, g: 240, b: 232 }, 0.34);
      /* Camada 2 (frente): contraste ligeiramente mais nítido e saturado */
      var front = mixRgb(base, { r: 28, g: 64, b: 52 }, 0.12 * lightShift);

      frameLeafBackColors[i] = rgbString(back);
      frameLeafMidColors[i] = rgbString(base);
      frameLeafFrontColors[i] = rgbString(front);
    }
    frameVeinStroke = rgbString(mixRgb({ r: 11, g: 45, b: 87 }, { r: 30, g: 64, b: 48 }, lightShift));
    frameTwigFill = rgbString(mixRgb({ r: 44, g: 54, b: 68 }, { r: 54, g: 58, b: 52 }, lightShift));
    frameBudFill = rgbString(mixRgb({ r: 122, g: 158, b: 194 }, { r: 112, g: 158, b: 114 }, lightShift));
  }

  /* ==========================================================================
     4. GEOMETRIA BOTÂNICA PRÉ-CALCULADA (com normais fixas para 60fps)
     ========================================================================== */
  var roots = [];
  var branches = [];
  var buds = [];
  var canopyWash = [];
  var leafLayers = [[], [], []]; // 0 = fundo suave, 1 = meio estrutural, 2 = frente nítida com nervura
  var fallingLeaves = [];
  var lightMotes = [];

  /**
   * Constrói polilinha orgânica já com vetores normais (nx, ny) pré-calculados,
   * evitando Math.hypot() a cada quadro durante a rolagem.
   */
  function attachNormals(pts) {
    var m = pts.length - 1;
    for (var i = 0; i <= m; i++) {
      var prev = pts[Math.max(0, i - 1)];
      var next = pts[Math.min(m, i + 1)];
      var dx = next.x - prev.x;
      var dy = next.y - prev.y;
      var len = Math.hypot(dx, dy) || 1;
      pts[i].nx = -dy / len;
      pts[i].ny = dx / len;
    }
    return pts;
  }

  function buildOrganicPolyline(x, y, angle, length, bend, wave, steps) {
    var pts = [{ x: x, y: y, angle: angle, nx: 1, ny: 0 }];
    var cx = x;
    var cy = y;
    var a = angle;
    var stepLen = length / steps;
    for (var i = 1; i <= steps; i++) {
      var u = i / steps;
      var harmonic = Math.sin(u * Math.PI * 1.6) * (wave / steps);
      a += (bend / steps) * (0.7 + 0.6 * u) + harmonic;
      cx += Math.sin(a) * stepLen;
      cy -= Math.cos(a) * stepLen;
      pts.push({ x: cx, y: cy, angle: a, nx: 1, ny: 0 });
    }
    return attachNormals(pts);
  }

  function generateBarkStrokes(depth) {
    if (depth > 2) return [];
    var strokes = [];
    var count = depth === 0 ? 14 : depth === 1 ? 6 : 3;
    for (var i = 0; i < count; i++) {
      var uStart = range(0.06, 0.76);
      var uSpan = range(0.09, 0.21);
      strokes.push({
        u0: uStart,
        u1: Math.min(0.95, uStart + uSpan),
        lateral: range(-0.62, 0.62),
        isHighlight: rand() < 0.46,
        weight: depth === 0 ? range(0.70, 1.25) : range(0.50, 0.85)
      });
    }
    return strokes;
  }

  /**
   * Agrupa folhas em cachos orgânicos distribuídos em 3 camadas de profundidade:
   * - Camada 0 (fundo desfocado/etéreo): maior, mais clara, nasce primeiro
   * - Camada 1 (meio estrutural): corpo e volume botânico
   * - Camada 2 (frente definida): menor, nítida, com nervura central e luz
   */
  function spawnLeafCluster(cx, cy, branchAngle, birthMin, birthMax, count, scaleMul, addWash) {
    if (addWash) {
      canopyWash.push({
        x: cx + range(-0.012, 0.012),
        y: cy - range(0.004, 0.020),
        radius: range(0.062, 0.098) * scaleMul,
        birth: clamp(birthMin, 0.56, 0.86),
        duration: range(0.12, 0.17)
      });
    }

    var D = CONFIG.leafDepth;
    for (var j = 0; j < count; j++) {
      var layerRoll = rand();
      var layer = layerRoll < 0.30 ? 0 : layerRoll < 0.67 ? 1 : 2;

      var theta = range(0, Math.PI * 2);
      var radial = Math.pow(rand(), 0.64) * range(0.008, 0.052) * scaleMul;
      var lx = cx + Math.cos(theta) * radial * 1.22;
      var ly = cy + Math.sin(theta) * radial * 0.80 - range(0, 0.014);

      var outwardAngle = Math.atan2(ly - cy, lx - cx);
      var leafAngle = lerp(branchAngle - Math.PI * 0.5, outwardAngle, 0.52) + range(-0.46, 0.46);

      var sizeBase = layer === 0 ? range(0.030, 0.046) : layer === 1 ? range(0.021, 0.034) : range(0.016, 0.026);
      var alphaBase = layer === 0 ? range(0.20, 0.31) : layer === 1 ? range(0.48, 0.68) : range(0.76, 0.92);
      var layerDelay = layer === 0 ? D.backDelay : layer === 1 ? D.midDelay : D.frontDelay;
      var birth = clamp(range(birthMin, birthMax) + layerDelay, 0.56, 0.94);

      leafLayers[layer].push({
        x: lx,
        y: ly,
        angle: leafAngle,
        size: sizeBase * scaleMul,
        aspect: range(0.34, 0.45),
        curve: range(-0.15, 0.15),
        birth: birth,
        duration: range(0.08, 0.125),
        colorIdx: Math.floor(rand() * LEAF_COLOR_PAIRS.length),
        alpha: alphaBase,
        layer: layer
      });
    }
  }

  var clusterCounter = 0;

  function growBranch(x, y, angle, length, wStart, depth, birth, duration, bendHint) {
    var steps = depth === 0 ? 14 : depth === 1 ? 10 : 7;
    var bend = bendHint !== undefined ? bendHint : (angle < 0 ? range(-0.28, 0.08) : range(-0.08, 0.28));
    var wave = depth === 0 ? -0.14 : range(-0.14, 0.14);
    var wEnd = depth === 0 ? wStart * 0.56 : Math.max(0.75, wStart * 0.62);

    var pts = buildOrganicPolyline(x, y, angle, length, bend, wave, steps);
    var tip = pts[pts.length - 1];
    var endAngle = tip.angle;

    branches.push({
      points: pts,
      wStart: wStart,
      wEnd: wEnd,
      depth: depth,
      birth: birth,
      duration: duration,
      flare: depth === 0 ? 1.62 : depth === 1 ? 1.15 : 1.0,
      bark: generateBarkStrokes(depth)
    });

    if (depth === 0) {
      var leftLow = pts[Math.floor(pts.length * 0.66)];
      growBranch(leftLow.x, leftLow.y, endAngle - 0.72, length * 0.52, wEnd * 0.56, 2, 0.275, 0.13, 0.26);

      var rightLow = pts[Math.floor(pts.length * 0.78)];
      growBranch(rightLow.x, rightLow.y, endAngle + 0.66, length * 0.48, wEnd * 0.52, 2, 0.295, 0.13, -0.24);
    }

    if (depth >= 4 || length < 0.054) {
      var budBirth = clamp(birth + duration * 0.70, 0.44, 0.61);
      buds.push({
        x: tip.x,
        y: tip.y,
        angle: endAngle,
        size: range(0.0088, 0.0135),
        birth: budBirth,
        duration: 0.08
      });
      clusterCounter++;
      spawnLeafCluster(tip.x, tip.y, endAngle, 0.57, 0.85, 7 + Math.floor(rand() * 3), 1.08, clusterCounter % 2 === 0);
      return;
    }

    if (depth >= 2) {
      var midPt = pts[Math.floor(pts.length * 0.55)];
      clusterCounter++;
      spawnLeafCluster(midPt.x, midPt.y, endAngle, 0.60, 0.88, 4 + Math.floor(rand() * 3), 0.96, depth === 2);
    }
    if (depth === 1) {
      var innerPt = pts[Math.floor(pts.length * 0.76)];
      spawnLeafCluster(innerPt.x, innerPt.y, endAngle, 0.64, 0.89, 5, 1.04, true);
    }

    if (depth === 0) {
      var primarySpecs = [
        { dAngle: -0.66, lenMul: 0.72, wMul: 0.70, delay: 0.285, bend:  0.22 },
        { dAngle: -0.22, lenMul: 0.82, wMul: 0.78, delay: 0.295, bend: -0.06 },
        { dAngle:  0.22, lenMul: 0.80, wMul: 0.76, delay: 0.300, bend:  0.08 },
        { dAngle:  0.64, lenMul: 0.70, wMul: 0.68, delay: 0.310, bend: -0.22 }
      ];
      primarySpecs.forEach(function (spec) {
        growBranch(
          tip.x,
          tip.y,
          endAngle + spec.dAngle,
          length * spec.lenMul,
          wEnd * spec.wMul,
          1,
          spec.delay,
          0.15,
          spec.bend
        );
      });
      return;
    }

    var childCount = depth === 1 ? 3 : (rand() < 0.64 ? 2 : 3);
    for (var k = 0; k < childCount; k++) {
      var norm = childCount === 1 ? 0 : k / (childCount - 1) - 0.5;
      var spread = norm * range(0.64, 0.92) + range(-0.08, 0.08);
      var nextAngle = clamp(endAngle + spread, -1.24, 1.24);
      var nextBirth = clamp(birth + duration * range(0.48, 0.74), 0.24, 0.49);
      var nextDur = clamp(0.59 - nextBirth, 0.10, 0.15);
      var curveBias = nextAngle < 0 ? range(-0.14, 0.22) : range(-0.22, 0.14);

      growBranch(
        tip.x,
        tip.y,
        nextAngle,
        length * range(0.64, 0.76),
        wEnd * (childCount === 3 ? 0.68 : 0.75),
        depth + 1,
        nextBirth,
        nextDur,
        curveBias
      );
    }
  }

  growBranch(0, 0, -0.05, 0.31, 24.0, 0, 0.0, 0.29, 0.14);
  branches.sort(function (a, b) {
    return a.depth - b.depth;
  });

  var rootSpecs = [
    { ang: -1.42, len: 0.21, w: 6.8 },
    { ang: -1.18, len: 0.17, w: 5.8 },
    { ang: -0.92, len: 0.13, w: 4.0 },
    { ang: -0.58, len: 0.095, w: 3.2 },
    { ang: -0.18, len: 0.065, w: 2.5 },
    { ang:  0.22, len: 0.065, w: 2.5 },
    { ang:  0.60, len: 0.105, w: 3.4 },
    { ang:  0.96, len: 0.15, w: 5.2 },
    { ang:  1.24, len: 0.20, w: 6.4 },
    { ang:  1.43, len: 0.14, w: 3.8 }
  ];

  rootSpecs.forEach(function (spec) {
    var rPts = [];
    var steps = 8;
    var side = spec.ang < 0 ? -1 : 1;
    var startX = side * range(0.003, 0.012);
    var startY = -0.008;
    var wiggle = range(-0.009, 0.009);
    for (var s = 0; s <= steps; s++) {
      var u = s / steps;
      var rx = startX + Math.sin(spec.ang) * spec.len * u * (1 + u * 0.20);
      var ry = startY + Math.cos(spec.ang * 0.68) * (spec.len * 0.25) * Math.pow(u, 0.78) + Math.sin(u * Math.PI) * wiggle;
      rPts.push({ x: rx, y: Math.min(0.048, ry), nx: 0, ny: 1 });
    }
    roots.push({
      points: attachNormals(rPts),
      wStart: spec.w,
      wEnd: 0.55,
      birth: range(0.0, 0.04),
      duration: 0.15
    });
  });

  for (var f = 0; f < CONFIG.finale.fallingLeaves; f++) {
    fallingLeaves.push({
      originX: range(-0.36, 0.36),
      originY: range(-0.78, -0.46),
      speed: range(0.025, 0.040),
      swayAmp: range(0.028, 0.055),
      swayFreq: range(0.75, 1.30),
      phase: range(0, 1),
      spinOffset: range(0, Math.PI * 2),
      size: range(0.014, 0.021),
      colorIdx: f % LEAF_COLOR_PAIRS.length
    });
  }

  for (var m = 0; m < CONFIG.finale.lightMotes; m++) {
    lightMotes.push({
      x: range(-0.44, 0.44),
      y: range(-0.84, -0.34),
      radius: range(1.5, 3.2),
      phase: range(0, Math.PI * 2),
      speed: range(0.55, 1.10)
    });
  }

  /* ==========================================================================
     5. MARCOS REAIS DAS SEÇÕES E LAYOUT RESPONSIVO
     ========================================================================== */
  var W = 0;
  var H = 0;
  var currentDpr = 1;
  var isMobile = false;
  var sectionAnchors = [];

  var frameBaseX = 0;
  var frameBaseY = 0;
  var frameUnit = 0;
  var frameScaleW = 1;

  function computeSectionAnchors() {
    var doc = document.documentElement;
    var maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);

    function scrollFor(selector, viewportOffset, fallbackRatio) {
      var el = document.querySelector(selector);
      if (!el) return maxScroll * fallbackRatio;
      var rect = el.getBoundingClientRect();
      var absTop = rect.top + window.scrollY;
      return clamp(absTop - window.innerHeight * viewportOffset, 0, maxScroll);
    }

    var M = CONFIG.milestones;
    var sIdent = scrollFor('#identificacao', 0.62, 0.16);
    var sAbord = scrollFor('#abordagem', 0.42, 0.36);
    var sSobre = scrollFor('#sobre', 0.48, 0.55);
    var sAtend = scrollFor('#atendimento', 0.45, 0.72);
    var sDuvid = scrollFor('#duvidas', 0.45, 0.85);
    var sClose = scrollFor('.closing-panel', 0.62, 0.94);

    sectionAnchors = normalizeAnchors([
      { y: 0,      p: M.hero },
      { y: sIdent, p: M.identificacao },
      { y: sAbord, p: M.abordagem },
      { y: sSobre, p: M.sobre },
      { y: sAtend, p: M.atendimento },
      { y: sDuvid, p: M.duvidas },
      { y: Math.min(maxScroll, Math.max(sClose, maxScroll * 0.88)), p: M.convite },
      { y: maxScroll, p: M.convite }
    ]);
  }

  function getTargetProgress() {
    if (prefersReducedMotion) return 1;
    var doc = document.documentElement;
    var maxScroll = doc.scrollHeight - window.innerHeight;
    if (maxScroll <= 0) return 1;
    if (!sectionAnchors.length) computeSectionAnchors();
    var y = clamp(window.scrollY || doc.scrollTop || 0, 0, maxScroll);
    return interpolateProgress(y, sectionAnchors);
  }

  function updateFrameTransform(progress) {
    var profile = isMobile ? CONFIG.mobile : CONFIG.desktop;
    var centerBlend = prefersReducedMotion ? 0 : computeCenterBlend(progress);

    var baseDim = isMobile ? Math.min(H * 0.84, W * 1.18) : Math.min(H * 0.92, W * 0.68);
    var scaleMul = lerp(profile.scale, profile.finalScale, centerBlend);

    frameUnit = baseDim * scaleMul;
    frameBaseX = W * lerp(profile.xBase, profile.xFinal, centerBlend);
    frameBaseY = H * lerp(profile.yBase, profile.yFinal, centerBlend);
    frameScaleW = clamp(frameUnit / 760, 0.56, 1.18);
  }

  /* ==========================================================================
     6. MOTOR DE RENDERIZAÇÃO EDITORIAL 60FPS (zero gradientes em loop)
     ========================================================================== */
  /* Buffers pré-alocados para polilinhas de galhos (reduz pressão no Garbage Collector) */
  var maxPts = 18;
  var bufX = new Float32Array(maxPts);
  var bufY = new Float32Array(maxPts);
  var bufLeftX = new Float32Array(maxPts);
  var bufLeftY = new Float32Array(maxPts);
  var bufRightX = new Float32Array(maxPts);
  var bufRightY = new Float32Array(maxPts);

  function drawAtmosphericGlow(targetCtx, progress, lightShift, baseAlpha) {
    var radius = frameUnit * lerp(0.56, 0.90, lightShift);
    var cx = frameBaseX;
    var cy = frameBaseY - frameUnit * 0.56;
    var peak = lerp(0.06, 0.18, lightShift) * clamp(progress / 0.3, 0.45, 1) * baseAlpha;

    if (1 - lightShift > 0.02) {
      targetCtx.globalAlpha = peak * (1 - lightShift);
      targetCtx.drawImage(spriteWashCool, cx - radius, cy - radius, radius * 2, radius * 2);
    }
    if (lightShift > 0.02) {
      targetCtx.globalAlpha = peak * lightShift;
      targetCtx.drawImage(spriteWashSage, cx - radius, cy - radius, radius * 2, radius * 2);
    }
    targetCtx.globalAlpha = baseAlpha;
  }

  function drawGroundAndShadow(targetCtx, progress, lightShift, baseAlpha) {
    var groundT = easeOutCubic(clamp(progress / 0.22, 0, 1));
    if (groundT <= 0.01) return;

    var rx = frameUnit * 0.31 * groundT;
    var ry = frameUnit * 0.042 * groundT;

    if (1 - lightShift > 0.02) {
      targetCtx.globalAlpha = 0.18 * (1 - lightShift) * baseAlpha;
      targetCtx.drawImage(spriteShadowCool, frameBaseX - rx, frameBaseY + 5 - ry, rx * 2, ry * 2);
    }
    if (lightShift > 0.02) {
      targetCtx.globalAlpha = 0.18 * lightShift * baseAlpha;
      targetCtx.drawImage(spriteShadowWarm, frameBaseX - rx, frameBaseY + 5 - ry, rx * 2, ry * 2);
    }

    targetCtx.globalAlpha = baseAlpha;
    targetCtx.strokeStyle = 'rgba(11, 45, 87, 0.17)';
    targetCtx.lineWidth = 1.05;
    targetCtx.beginPath();
    targetCtx.moveTo(frameBaseX - frameUnit * 0.27 * groundT, frameBaseY + 3);
    targetCtx.quadraticCurveTo(frameBaseX, frameBaseY - frameUnit * 0.008, frameBaseX + frameUnit * 0.27 * groundT, frameBaseY + 3);
    targetCtx.stroke();

    targetCtx.strokeStyle = 'rgba(122, 158, 194, 0.24)';
    targetCtx.lineWidth = 0.8;
    targetCtx.beginPath();
    targetCtx.moveTo(frameBaseX - frameUnit * 0.18 * groundT, frameBaseY + 9);
    targetCtx.quadraticCurveTo(frameBaseX + frameUnit * 0.02, frameBaseY + 4, frameBaseX + frameUnit * 0.19 * groundT, frameBaseY + 9);
    targetCtx.stroke();
  }

  function drawTaperedLimb(targetCtx, points, wStart, wEnd, flare, t, depth, barkStrokes, lightShift, baseAlpha) {
    var n = points.length - 1;
    var maxPos = clamp(t, 0, 1) * n;
    var count = Math.floor(maxPos);
    var frac = maxPos - count;
    var lenPts = count + 1;

    for (var i = 0; i <= count; i++) {
      bufX[i] = frameBaseX + points[i].x * frameUnit;
      bufY[i] = frameBaseY + points[i].y * frameUnit;
    }
    if (frac > 0.001 && count < n) {
      var p1 = points[count];
      var p2 = points[count + 1];
      bufX[lenPts] = frameBaseX + (p1.x + (p2.x - p1.x) * frac) * frameUnit;
      bufY[lenPts] = frameBaseY + (p1.y + (p2.y - p1.y) * frac) * frameUnit;
      lenPts++;
    }
    if (lenPts < 2) return;

    var m = lenPts - 1;
    var growing = t < 0.995;

    for (var j = 0; j <= m; j++) {
      var srcIdx = Math.min(n, j);
      var nx = points[srcIdx].nx;
      var ny = points[srcIdx].ny;

      var uGlobal = (j / m) * t;
      var w = wStart + (wEnd - wStart) * Math.pow(uGlobal, 0.88);
      if (flare > 1 && uGlobal < 0.28) {
        var f = 1 - uGlobal / 0.28;
        w *= 1 + (flare - 1) * f * f;
      }
      if (growing) {
        var uLocal = j / m;
        if (uLocal > 0.70) {
          w *= Math.max(0.18, 1 - (uLocal - 0.70) / 0.30);
        }
      }

      var half = Math.max(0.36, w * frameScaleW * 0.5);
      bufLeftX[j] = bufX[j] + nx * half;
      bufLeftY[j] = bufY[j] + ny * half;
      bufRightX[j] = bufX[j] - nx * half;
      bufRightY[j] = bufY[j] - ny * half;
    }

    var limbAlpha = (depth < 0 ? 0.68 : clamp(0.94 - depth * 0.085, 0.50, 0.94)) * baseAlpha;
    targetCtx.globalAlpha = limbAlpha;

    if (depth <= 1 && lenPts >= 3) {
      var midIdx = m >> 1;
      var grad = targetCtx.createLinearGradient(
        bufLeftX[midIdx] - 2,
        bufLeftY[midIdx],
        bufRightX[midIdx] + 2,
        bufRightY[midIdx]
      );
      var lit = mixRgb({ r: 108, g: 116, b: 128 }, { r: 118, g: 116, b: 100 }, lightShift);
      var mid = mixRgb({ r: 60,  g: 62,  b: 70  }, { r: 66,  g: 60,  b: 52  }, lightShift);
      var shd = mixRgb({ r: 22,  g: 36,  b: 56  }, { r: 34,  g: 42,  b: 44  }, lightShift);
      grad.addColorStop(0, rgbString(lit));
      grad.addColorStop(0.45, rgbString(mid));
      grad.addColorStop(1, rgbString(shd));
      targetCtx.fillStyle = grad;
    } else {
      targetCtx.fillStyle = frameTwigFill;
    }

    targetCtx.beginPath();
    targetCtx.moveTo(bufLeftX[0], bufLeftY[0]);
    for (var l = 1; l <= m; l++) {
      targetCtx.lineTo(bufLeftX[l], bufLeftY[l]);
    }
    targetCtx.quadraticCurveTo(bufX[m], bufY[m], bufRightX[m], bufRightY[m]);
    for (var r = m - 1; r >= 0; r--) {
      targetCtx.lineTo(bufRightX[r], bufRightY[r]);
    }
    targetCtx.closePath();
    targetCtx.fill();

    if (barkStrokes && barkStrokes.length && lenPts >= 4) {
      targetCtx.globalAlpha = baseAlpha;
      for (var s = 0; s < barkStrokes.length; s++) {
        var st = barkStrokes[s];
        if (st.u0 >= t * 0.94) continue;
        var uEnd = Math.min(st.u1, t * 0.96);
        var local0 = st.u0 / t;
        var local1 = uEnd / t;
        if (local1 - local0 < 0.04) continue;

        var pos0 = clamp(local0, 0, 1) * m;
        var i0 = Math.floor(pos0);
        var f0 = pos0 - i0;
        var i0n = Math.min(m, i0 + 1);

        var pos1 = clamp(local1, 0, 1) * m;
        var i1 = Math.floor(pos1);
        var f1 = pos1 - i1;
        var i1n = Math.min(m, i1 + 1);

        var c0x = bufX[i0] + (bufX[i0n] - bufX[i0]) * f0;
        var c0y = bufY[i0] + (bufY[i0n] - bufY[i0]) * f0;
        var c1x = bufX[i1] + (bufX[i1n] - bufX[i1]) * f1;
        var c1y = bufY[i1] + (bufY[i1n] - bufY[i1]) * f1;

        var eArrX = st.lateral < 0 ? bufLeftX : bufRightX;
        var eArrY = st.lateral < 0 ? bufLeftY : bufRightY;
        var e0x = eArrX[i0] + (eArrX[i0n] - eArrX[i0]) * f0;
        var e0y = eArrY[i0] + (eArrY[i0n] - eArrY[i0]) * f0;
        var e1x = eArrX[i1] + (eArrX[i1n] - eArrX[i1]) * f1;
        var e1y = eArrY[i1] + (eArrY[i1n] - eArrY[i1]) * f1;
        var wMix = Math.abs(st.lateral);

        var sx0 = lerp(c0x, e0x, wMix);
        var sy0 = lerp(c0y, e0y, wMix);
        var sx1 = lerp(c1x, e1x, wMix);
        var sy1 = lerp(c1y, e1y, wMix);

        targetCtx.strokeStyle = st.isHighlight
          ? 'rgba(250, 248, 244, 0.25)'
          : 'rgba(11, 45, 87, 0.26)';
        targetCtx.lineWidth = Math.max(0.6, st.weight * frameScaleW);
        targetCtx.beginPath();
        targetCtx.moveTo(sx0, sy0);
        targetCtx.quadraticCurveTo(
          (sx0 + sx1) * 0.5 + (st.isHighlight ? -1.4 : 1.4),
          (sy0 + sy1) * 0.5,
          sx1,
          sy1
        );
        targetCtx.stroke();
      }
    }
  }

  function drawBuds(targetCtx, progress, baseAlpha) {
    var fadeOut = 1 - smoothstep(0.76, 0.92, progress) * 0.65;
    targetCtx.fillStyle = frameBudFill;
    for (var d = 0; d < buds.length; d++) {
      var bud = buds[d];
      var raw = clamp((progress - bud.birth) / bud.duration, 0, 1);
      if (raw <= 0) continue;
      var t = easeOutCubic(raw);
      var px = frameBaseX + bud.x * frameUnit;
      var py = frameBaseY + bud.y * frameUnit;
      var len = bud.size * frameUnit * (0.35 + 0.65 * t);

      targetCtx.save();
      targetCtx.globalAlpha = 0.78 * t * fadeOut * baseAlpha;
      targetCtx.translate(px, py);
      targetCtx.rotate(bud.angle - Math.PI * 0.5);
      targetCtx.beginPath();
      targetCtx.moveTo(0, 0);
      targetCtx.bezierCurveTo(len * 0.4, -len * 0.42, len * 0.85, -len * 0.24, len, 0);
      targetCtx.bezierCurveTo(len * 0.85, len * 0.24, len * 0.4, len * 0.42, 0, 0);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.restore();
    }
  }

  function drawCanopyWash(targetCtx, progress, lightShift, baseAlpha) {
    var coolWeight = 1 - lightShift;
    for (var i = 0; i < canopyWash.length; i++) {
      var w = canopyWash[i];
      var raw = clamp((progress - w.birth) / w.duration, 0, 1);
      if (raw <= 0) continue;

      var t = easeOutCubic(raw);
      var px = frameBaseX + w.x * frameUnit;
      var py = frameBaseY + w.y * frameUnit;
      var r = w.radius * frameUnit * (0.45 + 0.55 * t);
      var alpha = 0.14 * t * baseAlpha;

      if (coolWeight > 0.02) {
        targetCtx.globalAlpha = alpha * coolWeight;
        targetCtx.drawImage(spriteWashCool, px - r, py - r, r * 2, r * 2);
      }
      if (lightShift > 0.02) {
        targetCtx.globalAlpha = alpha * lightShift;
        targetCtx.drawImage(spriteWashSage, px - r, py - r, r * 2, r * 2);
      }
    }
    targetCtx.globalAlpha = baseAlpha;
  }

  function drawLeafLayer(targetCtx, leaves, layerIndex, progress, baseAlpha) {
    var palette = layerIndex === 0
      ? frameLeafBackColors
      : layerIndex === 1
        ? frameLeafMidColors
        : frameLeafFrontColors;

    for (var i = 0; i < leaves.length; i++) {
      var leaf = leaves[i];
      var rev = leafLayerReveal(progress, leaf.birth, leaf.duration);
      if (rev.raw <= 0) continue;

      var len = leaf.size * frameUnit * rev.scale;
      if (len < 1.1) continue;

      var wid = len * leaf.aspect;
      var bend = len * leaf.curve;
      var px = frameBaseX + leaf.x * frameUnit;
      var py = frameBaseY + leaf.y * frameUnit;
      var leafAlpha = leaf.alpha * rev.alpha * baseAlpha;

      targetCtx.save();
      targetCtx.translate(px, py);
      targetCtx.rotate(leaf.angle + (1 - rev.scale) * 0.26);
      targetCtx.globalAlpha = leafAlpha;
      targetCtx.fillStyle = palette[leaf.colorIdx];

      targetCtx.beginPath();
      targetCtx.moveTo(0, 0);
      targetCtx.bezierCurveTo(len * 0.34, -wid + bend * 0.4, len * 0.76, -wid * 0.65 + bend, len, bend);
      targetCtx.bezierCurveTo(len * 0.74, wid * 0.70 + bend, len * 0.32, wid + bend * 0.4, 0, 0);
      targetCtx.closePath();
      targetCtx.fill();

      /* Camada da frente (layer 2): nervura central discreta + contorno suave */
      if (layerIndex === 2 && rev.scale > 0.45) {
        targetCtx.globalAlpha = 0.26 * rev.scale * baseAlpha;
        targetCtx.strokeStyle = frameVeinStroke;
        targetCtx.lineWidth = 0.68;
        targetCtx.stroke();

        targetCtx.globalAlpha = 0.36 * rev.scale * baseAlpha;
        targetCtx.strokeStyle = '#FAF8F4';
        targetCtx.lineWidth = 0.62;
        targetCtx.beginPath();
        targetCtx.moveTo(len * 0.07, 0);
        targetCtx.quadraticCurveTo(len * 0.50, bend * 0.42, len * 0.86, bend * 0.88);
        targetCtx.stroke();
      }

      targetCtx.restore();
    }
  }

  function renderStaticTree(targetCtx, progress) {
    updateFrameTransform(progress);
    var profile = isMobile ? CONFIG.mobile : CONFIG.desktop;
    var baseAlpha = prefersReducedMotion ? (isMobile ? 0.42 : 0.84) : profile.opacity;
    var lightShift = smoothstep(0.36, 0.96, progress);
    updateFramePalette(lightShift);

    targetCtx.clearRect(0, 0, W, H);
    targetCtx.save();
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';

    /* 1. Atmosfera luminosa + solo e sombra suave */
    drawAtmosphericGlow(targetCtx, progress, lightShift, baseAlpha);
    drawGroundAndShadow(targetCtx, progress, lightShift, baseAlpha);

    /* 2. Aguada profunda + Folhas camada 0 (fundo desfocado/etéreo) */
    drawCanopyWash(targetCtx, progress, lightShift, baseAlpha);
    drawLeafLayer(targetCtx, leafLayers[0], 0, progress, baseAlpha);

    /* 3. Raízes firmadas e tronco/galhos com luz lateral e textura de casca */
    for (var r = 0; r < roots.length; r++) {
      var root = roots[r];
      var rt = easeOutCubic(clamp((progress - root.birth) / root.duration, 0, 1));
      if (rt <= 0) continue;
      drawTaperedLimb(targetCtx, root.points, root.wStart, root.wEnd, 1.0, rt, -1, null, lightShift, baseAlpha);
    }

    for (var b = 0; b < branches.length; b++) {
      var br = branches[b];
      var raw = clamp((progress - br.birth) / br.duration, 0, 1);
      if (raw <= 0) continue;
      var bt = easeOutCubic(raw);
      drawTaperedLimb(targetCtx, br.points, br.wStart, br.wEnd, br.flare, bt, br.depth, br.bark, lightShift, baseAlpha);
    }

    /* 4. Brotos nas pontas */
    drawBuds(targetCtx, progress, baseAlpha);

    /* 5. Folhas camada 1 (meio) e camada 2 (frente definida com nervura) */
    drawLeafLayer(targetCtx, leafLayers[1], 1, progress, baseAlpha);
    drawLeafLayer(targetCtx, leafLayers[2], 2, progress, baseAlpha);

    targetCtx.restore();
  }

  /**
   * Detalhe final sutil (< 1ms/quadro usando sprite pré-renderizado de luz).
   */
  function drawFinaleAtmosphere(targetCtx, progress, timeSec) {
    if (prefersReducedMotion) return;
    var intensity = smoothstep(CONFIG.finale.activeThreshold, 0.99, progress);
    if (intensity <= 0.01) return;

    var profile = isMobile ? CONFIG.mobile : CONFIG.desktop;
    var baseAlpha = profile.opacity;
    var lightShift = smoothstep(0.36, 0.96, progress);
    updateFrameTransform(progress);
    updateFramePalette(lightShift);

    targetCtx.save();

    for (var m = 0; m < lightMotes.length; m++) {
      var mote = lightMotes[m];
      var pulse = 0.5 + 0.5 * Math.sin(timeSec * mote.speed + mote.phase);
      var mx = frameBaseX + (mote.x + Math.sin(timeSec * 0.24 + mote.phase) * 0.012) * frameUnit;
      var my = frameBaseY + (mote.y + Math.cos(timeSec * 0.22 + mote.phase) * 0.010) * frameUnit;
      var r = mote.radius * (0.85 + 0.35 * pulse) * 3.2;

      targetCtx.globalAlpha = intensity * (0.14 + 0.24 * pulse) * baseAlpha;
      targetCtx.drawImage(spriteMote, mx - r, my - r, r * 2, r * 2);
    }

    for (var f = 0; f < fallingLeaves.length; f++) {
      var fl = fallingLeaves[f];
      var cycle = (fl.phase + timeSec * fl.speed) % 1;
      var fadeEnv = Math.sin(cycle * Math.PI);
      var alpha = intensity * fadeEnv * 0.46 * baseAlpha;
      if (alpha < 0.02) continue;

      var fx = frameBaseX + (fl.originX + Math.sin(cycle * Math.PI * 2 * fl.swayFreq + fl.spinOffset) * fl.swayAmp + cycle * 0.04) * frameUnit;
      var fy = frameBaseY + (fl.originY + cycle * 0.52) * frameUnit;
      var len = fl.size * frameUnit;
      var wid = len * 0.38;

      targetCtx.save();
      targetCtx.globalAlpha = alpha;
      targetCtx.fillStyle = frameLeafMidColors[fl.colorIdx];
      targetCtx.translate(fx, fy);
      targetCtx.rotate(fl.spinOffset + Math.sin(cycle * Math.PI * 2 + fl.spinOffset) * 0.78);
      targetCtx.beginPath();
      targetCtx.moveTo(0, 0);
      targetCtx.bezierCurveTo(len * 0.35, -wid, len * 0.78, -wid * 0.6, len, 0);
      targetCtx.bezierCurveTo(len * 0.78, wid * 0.6, len * 0.35, wid, 0, 0);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.restore();
    }

    targetCtx.restore();
  }

  function drawFrame(progress, timeSec, useCache) {
    if (!W || !H) return;
    if (useCache) {
      if (!cacheValid || Math.abs(cachedProgress - progress) > 0.0005) {
        renderStaticTree(cacheCtx, progress);
        cachedProgress = progress;
        cacheValid = true;
      }
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(cacheCanvas, 0, 0, W, H);
      drawFinaleAtmosphere(ctx, progress, timeSec);
    } else {
      cacheValid = false;
      renderStaticTree(ctx, progress);
      if (progress > CONFIG.finale.activeThreshold) {
        drawFinaleAtmosphere(ctx, progress, timeSec);
      }
    }
  }

  /* ==========================================================================
     7. INDICADOR DE ETAPA & LOOP DE ANIMAÇÃO EFICIENTE (60fps / 0% CPU parado)
     ========================================================================== */
  var lastStageText = '';

  function updateStageUI(progress) {
    var stage = stageNameFor(progress);
    if (stageLabel && stage !== lastStageText) {
      stageLabel.textContent = stage;
      lastStageText = stage;
    }
    if (stageBar) {
      var baseMin = CONFIG.milestones.hero;
      var pct = clamp((progress - baseMin) / (1 - baseMin), 0, 1) * 100;
      stageBar.style.width = pct.toFixed(1) + '%';
    }
    canvas.setAttribute('data-stage', stage);
    canvas.setAttribute('data-progress', progress.toFixed(3));
  }

  var current = prefersReducedMotion ? 1 : CONFIG.rhythm.heroInitialProgress;
  var target = current;
  var rafId = null;
  var resizeRafId = null;
  var bodyResizeRafId = null;
  var lastFrameTs = 0;
  var lastAmbientTs = 0;

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameTs = 0;
  }

  function needsAmbientLoop(progress) {
    return !prefersReducedMotion && !document.hidden && progress > CONFIG.finale.activeThreshold;
  }

  function animate(ts) {
    if (document.hidden) {
      stopLoop();
      return;
    }

    var dt = lastFrameTs ? Math.min(0.05, (ts - lastFrameTs) / 1000) : 0.016;
    lastFrameTs = ts;

    var diff = target - current;
    var settled = Math.abs(diff) < CONFIG.rhythm.settleEpsilon;

    if (!settled) {
      var factor = 1 - Math.exp(-CONFIG.rhythm.smoothness * dt);
      current += diff * factor;
      drawFrame(current, ts * 0.001, false);
      updateStageUI(current);
      rafId = window.requestAnimationFrame(animate);
      return;
    }

    current = target;
    updateStageUI(current);

    if (needsAmbientLoop(current)) {
      if (!cacheValid || (ts - lastAmbientTs) * 0.001 >= CONFIG.rhythm.ambientFpsInterval) {
        lastAmbientTs = ts;
        drawFrame(current, ts * 0.001, true);
      }
      rafId = window.requestAnimationFrame(animate);
    } else {
      drawFrame(current, ts * 0.001, false);
      stopLoop();
    }
  }

  function requestRender() {
    if (document.hidden) return;
    if (prefersReducedMotion) {
      stopLoop();
      current = 1;
      target = 1;
      drawFrame(1, 0, false);
      updateStageUI(1);
      return;
    }
    if (rafId === null) {
      lastFrameTs = 0;
      rafId = window.requestAnimationFrame(animate);
    }
  }

  function syncScroll() {
    target = getTargetProgress();
    requestRender();
  }

  function applyResize() {
    resizeRafId = null;
    var nextW = Math.round(window.innerWidth);
    var nextH = Math.round(window.innerHeight);
    if (!nextW || !nextH) return;

    isMobile = nextW <= 960;
    var maxDpr = isMobile ? CONFIG.rhythm.mobileMaxDpr : CONFIG.rhythm.desktopMaxDpr;
    currentDpr = Math.min(maxDpr, window.devicePixelRatio || 1);

    W = nextW;
    H = nextH;
    var pixelW = Math.round(W * currentDpr);
    var pixelH = Math.round(H * currentDpr);

    canvas.width = pixelW;
    canvas.height = pixelH;
    ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);

    cacheCanvas.width = pixelW;
    cacheCanvas.height = pixelH;
    cacheCtx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
    cacheValid = false;

    computeSectionAnchors();
    target = getTargetProgress();
    if (prefersReducedMotion) {
      current = 1;
    }
    drawFrame(current, performance.now() * 0.001, false);
    updateStageUI(current);
    if (needsAmbientLoop(current)) {
      requestRender();
    }
  }

  function onResize() {
    if (resizeRafId === null) {
      resizeRafId = window.requestAnimationFrame(applyResize);
    }
  }

  function onVisibilityChange() {
    if (document.hidden) {
      stopLoop();
    } else {
      syncScroll();
    }
  }

  function onMotionChange(e) {
    prefersReducedMotion = e.matches;
    cacheValid = false;
    if (prefersReducedMotion) {
      stopLoop();
      current = 1;
      target = 1;
      drawFrame(1, 0, false);
      updateStageUI(1);
    } else {
      current = getTargetProgress();
      target = current;
      syncScroll();
    }
  }

  window.addEventListener('scroll', syncScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);

  if (motionQuery.addEventListener) {
    motionQuery.addEventListener('change', onMotionChange);
  } else if (motionQuery.addListener) {
    motionQuery.addListener(onMotionChange);
  }

  if ('ResizeObserver' in window) {
    var bodyObserver = new ResizeObserver(function () {
      if (bodyResizeRafId !== null) return;
      bodyResizeRafId = window.requestAnimationFrame(function () {
        bodyResizeRafId = null;
        computeSectionAnchors();
        target = getTargetProgress();
        if (!prefersReducedMotion && Math.abs(target - current) > CONFIG.rhythm.settleEpsilon) {
          requestRender();
        }
      });
    });
    bodyObserver.observe(document.body);
  }

  applyResize();
  current = target;
  drawFrame(current, 0, false);
  updateStageUI(current);
})(typeof window !== 'undefined' ? window : globalThis);
