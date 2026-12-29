/**
 * Limites do teste guiado. Não há tabela pública da Sony: os valores partem da
 * resolução do controle (analógicos e gatilhos têm 8 bits, um degrau ≈ 0,008)
 * e da folga que os jogos costumam tolerar.
 */

// Relógio

/** O servidor manda ao menos um quadro a cada 100 ms. Um salto maior que este é
 *  falha na transmissão: o tempo do teste não corre durante ela. */
export const MAX_FRAME_GAP_MS = 500;

// Repouso

export const REST_MS = 3000;
/** Mexer no controle recomeça a medição, até este total. A última vai até o fim
 *  mesmo com movimento, para um botão que dispara sozinho não prender o teste. */
export const REST_LIMIT_MS = 10_000;
/** Analógico além disto em repouso é mão, não desvio. */
export const REST_HAND_DEFLECTION = 0.5;

// Botões

export const ASKS_PER_BUTTON = 3;
export const ASK_MS = 5000;
/** Um dedo leva mais de 60 ms para soltar e apertar de novo. Um contato ruim
 *  repica em poucos ms. */
export const BOUNCE_MS = 40;
/** Tudo solto por este tempo antes de pedir de novo. É maior que BOUNCE_MS, para
 *  um repique ao soltar não valer como resposta ao pedido seguinte. */
export const RELEASE_SETTLE_MS = 150;
/** Espera máxima por soltar. Depois disso o botão preso deixa de ser esperado. */
export const RELEASE_LIMIT_MS = 5000;

// Gatilhos, sticks e touchpad

/** Sem nenhum movimento neste prazo, a entrada não responde. */
export const START_LIMIT_MS = 8000;
/** Movimento menor que isto é tremor, não uso. */
export const MOVEMENT_MIN = 0.1;

export const TRIGGER_LIMIT_MS = 15_000;
/** Fundo do curso: abaixo disto um jogo de corrida não acelera por inteiro. */
export const TRIGGER_FULL_MIN = 0.95;
/** Solto: acima disto o jogo já pode ler um toque leve. */
export const TRIGGER_REST_MAX = 0.05;

export const STICK_LIMIT_MS = 20_000;
/** Folga do centro. As zonas mortas comuns começam perto de 0,12: desvio maior
 *  vira movimento sozinho na tela. */
export const STICK_CENTER_MAX = 0.12;
/** Metade da variação em repouso. Um a dois degraus é normal, cinco não é. */
export const STICK_NOISE_MAX = 0.04;
/** Alcance nas quatro direções. Um controle são chega a 1,0. */
export const STICK_RANGE_MIN = 0.92;
/** O círculo é dividido em setores, cada um visitado perto da borda. */
export const STICK_SECTORS = 16;
export const STICK_EDGE_RADIUS = 0.85;
export const STICK_LAPS = 2;

export const TOUCHPAD_LIMIT_MS = 30_000;
/** Células quase quadradas, da largura de um dedo. */
export const TOUCHPAD_COLUMNS = 12;
export const TOUCHPAD_ROWS = 6;
/** Cantos são difíceis de alcançar, por isso não se exige tudo. */
export const TOUCHPAD_COVERAGE_MIN = 0.85;
