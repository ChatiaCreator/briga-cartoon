// Biblioteca de golpes: cada movimento de luta é descrito uma vez aqui, e os lutadores só dizem qual usam.
// Guia, regras e verificador: tools/golpes/README.md.
//
// Um golpe da biblioteca:
//   nome     como ele se chama
//   arte     boxe | muaythai | taekwondo | capoeira | mma | futebol | rua | arma | poder | movimento
//   parte    o que acerta: maoE, maoD, cotoveloE, cotoveloD, joelhoE, joelhoD, peE, peD, cabeca, maos (as duas);
//            null quando o corpo não acerta ninguém (esquiva, guarda, gesto)
//   sentido  para onde a parte vai no acerto: frente (padrão), cima ou baixo
//   clip     animação em assets/models/anims.glb
//   tempos   segundos da animação: [começo, primeiro quadro que acerta, último quadro que acerta, fim]
//   base     como o corpo toca a animação (ver BASES)
//   giro     radianos que a animação é virada (negativo = para a câmera)
//   vira     true: só vira até o acerto e desvira na volta, para quem começa e termina de frente

// parado: o jogo move o lutador, o deslocamento da animação é tirado. livre: a animação anda por conta própria.
// aereo: só a parte no ar, sem subir além do salto. socoAereo e socoAgachado: pernas do salto ou do agachamento,
// tronco do soco. chuteAgachado: pernas do agachamento, pé da frente esticado pelo chão.
const BASES = {
  parado: { lockXZ: true },
  livre: null,
  aereo: { lockXZ: true, clampUp: true },
  socoAereo: { airUpper: true },
  socoAgachado: { crouchUpper: true },
  chuteAgachado: { crouchKick: { reach: 0.27, lean: -0.04 } },
};

export const GOLPES = {
  // Boxe
  jab: { nome: 'Jab', arte: 'boxe', parte: 'maoE', clip: 'Quad_Punch', tempos: [0.36, 0.5, 0.56, 0.66], base: 'livre' },
  direto_curto: { nome: 'Direto curto', arte: 'boxe', parte: 'maoD', clip: 'Quad_Punch', tempos: [0.58, 0.7, 0.75, 0.86], base: 'livre' },
  jab_duplo: { nome: 'Segundo jab', arte: 'boxe', parte: 'maoE', clip: 'Quad_Punch', tempos: [0.8, 0.92, 0.98, 1.06], base: 'livre' },
  direto_final: { nome: 'Direto que fecha a sequência', arte: 'boxe', parte: 'maoD', clip: 'Quad_Punch', tempos: [1.04, 1.2, 1.26, 1.5], base: 'livre' },
  direto_rapido: { nome: 'Direto rápido', arte: 'boxe', parte: 'maoD', clip: 'Punching', tempos: [0.2, 0.4, 0.46, 0.7], base: 'livre' },
  jab_longo: { nome: 'Jab longo', arte: 'boxe', parte: 'maoE', clip: 'G_Lead_Jab', tempos: [0.15, 0.33, 0.42, 0.85], base: 'parado' },
  jab_com_passo: { nome: 'Jab com passo', arte: 'boxe', parte: 'maoE', clip: 'Boxing_Guard_A', tempos: [0.15, 0.4, 0.5, 0.9], base: 'parado' },
  direto_tecnico: { nome: 'Direto técnico', arte: 'boxe', parte: 'maoD', clip: 'G_Jab_Cross', tempos: [0.5, 0.68, 0.76, 1.1], base: 'parado' },
  direto_forte: { nome: 'Direto forte', arte: 'boxe', parte: 'maoD', clip: 'G_Cross_Punch', tempos: [0.75, 1.1, 1.2, 1.6], base: 'parado' },
  direto_longo: { nome: 'Direto longo', arte: 'boxe', parte: 'maoD', clip: 'Uppercut_Jab', tempos: [1.7, 1.98, 2.06, 2.45], base: 'parado' },
  direto_reto: { nome: 'Direto reto', arte: 'boxe', parte: 'maoD', clip: 'UAL_Punch_Cross', tempos: [0.1, 0.27, 0.36, 0.85], base: 'parado' },
  direto_avancando: { nome: 'Direto avançando', arte: 'boxe', parte: 'maoD', clip: 'Boxing', tempos: [0.2, 0.6, 0.72, 1.5], base: 'parado' },
  direto_corpo: { nome: 'Direto no corpo', arte: 'boxe', parte: 'maoD', clip: 'G_Body_Jab_Cross', tempos: [0.3, 0.7, 0.8, 1.1], base: 'parado' },
  cruzado: { nome: 'Cruzado', arte: 'boxe', parte: 'maoE', clip: 'Fist_Fight_A', tempos: [1.35, 1.55, 1.62, 1.85], base: 'parado' },
  cruzado_direito: { nome: 'Cruzado de direita', arte: 'boxe', parte: 'maoD', clip: 'Fist_Fight_A_Mirror', tempos: [1.35, 1.55, 1.62, 1.85], base: 'parado', pose: { plantSoles: true } },
  cruzado_aberto: { nome: 'Cruzado aberto', arte: 'boxe', parte: 'maoE', clip: 'Fist_Fight_A', tempos: [2.45, 2.7, 2.76, 3.05], base: 'parado' },
  cruzado_cabeca: { nome: 'Cruzado na cabeça', arte: 'boxe', parte: 'maoE', clip: 'G_Hook_Head', tempos: [0.25, 0.48, 0.56, 0.95], base: 'parado' },
  cruzado_forte: { nome: 'Cruzado forte de direita', arte: 'boxe', parte: 'maoD', clip: 'G_Hook_Punch', tempos: [0.85, 1.1, 1.2, 1.6], base: 'parado' },
  cruzado_pesado: { nome: 'Cruzado pesado na cabeça', arte: 'boxe', parte: 'maoD', clip: 'FA_HookHead_R_M', tempos: [0.08, 0.32, 0.38, 0.7], base: 'parado' },
  gancho_corpo: { nome: 'Gancho no corpo', arte: 'boxe', parte: 'maoD', clip: 'FA_HookBody_R_M', tempos: [0.08, 0.3, 0.36, 0.65], base: 'parado' },
  upper: { nome: 'Upper', arte: 'boxe', parte: 'maoE', sentido: 'cima', clip: 'Uppercut_Jab', tempos: [0.5, 0.86, 0.95, 1.3], base: 'parado' },
  upper_alto: { nome: 'Upper alto', arte: 'boxe', parte: 'maoE', sentido: 'cima', clip: 'G_Uppercut', tempos: [0.3, 0.46, 0.53, 1.2], base: 'parado' },
  upper_fechado: { nome: 'Upper fechado', arte: 'boxe', parte: 'maoD', sentido: 'cima', clip: 'Elbow_Uppercut_Combo', tempos: [1.0, 1.33, 1.43, 1.9], base: 'parado' },
  gancho_levantando: { nome: 'Gancho saindo do agachamento', arte: 'boxe', parte: 'maoD', clip: 'box_02', tempos: [1.0, 1.75, 1.95, 2.35], base: 'livre' },
  upper_giro: { nome: 'Upper girando o corpo', arte: 'boxe', parte: 'maoD', sentido: 'cima', clip: 'FA_90R_UpperCut', tempos: [0.2, 0.4, 0.48, 0.8], base: 'parado' },

  // Muay thai
  cotovelada: { nome: 'Cotovelada', arte: 'muaythai', parte: 'cotoveloE', clip: 'Elbow_Uppercut_Combo', tempos: [0.35, 0.7, 0.8, 1.05], base: 'parado' },
  cotovelada_subindo: { nome: 'Cotovelada subindo', arte: 'muaythai', parte: 'cotoveloD', sentido: 'cima', clip: 'G_Elbow_Uppercut', tempos: [0.4, 0.68, 0.78, 1.3], base: 'parado' },
  upper_curto: { nome: 'Upper curto', arte: 'muaythai', parte: 'maoD', sentido: 'cima', clip: 'Punch_To_Elbow_Combo', tempos: [0.85, 1.08, 1.14, 1.4], base: 'parado' },
  soco_curto: { nome: 'Soco curto', arte: 'muaythai', parte: 'maoD', clip: 'Punch_To_Elbow_Combo', tempos: [1.6, 1.86, 1.92, 2.1], base: 'parado' },
  soco_curto_2: { nome: 'Segundo soco curto', arte: 'muaythai', parte: 'maoD', clip: 'Punch_To_Elbow_Combo', tempos: [2.1, 2.34, 2.4, 2.6], base: 'parado' },
  soco_aberto: { nome: 'Soco aberto', arte: 'muaythai', parte: 'maoD', clip: 'Punch_To_Elbow_Combo', tempos: [2.65, 2.94, 3.02, 3.4], base: 'parado' },
  joelhada: { nome: 'Joelhada', arte: 'muaythai', parte: 'joelhoD', sentido: 'cima', clip: 'G_Muay_Thai_Knee', tempos: [0.35, 0.7, 0.8, 1.4], base: 'parado' },
  joelhada_clinch: { nome: 'Joelhada no clinch', arte: 'muaythai', parte: 'joelhoD', sentido: 'cima', clip: 'Knee_Jabs_To_Uppercut', tempos: [1.3, 1.68, 1.78, 2.05], base: 'parado' },
  teep: { nome: 'Teep', arte: 'muaythai', parte: 'peD', clip: 'MA_Muay_Thai_Teep', tempos: [0.45, 0.85, 0.95, 1.5], base: 'parado' },
  chute_circular_thai: { nome: 'Chute circular', arte: 'muaythai', parte: 'peD', clip: 'MA_Muay_Thai_Roundhouse', tempos: [2.25, 2.6, 2.7, 3.3], base: 'parado' },
  chute_corpo: { nome: 'Chute no corpo', arte: 'muaythai', parte: 'peD', clip: 'MA_Muay_Thai_Body_Kick', tempos: [0.6, 1.0, 1.08, 1.6], base: 'parado' },

  // Taekwondo
  chute_frontal: { nome: 'Chute frontal', arte: 'taekwondo', parte: 'peE', clip: 'Front_Kick', tempos: [0.9, 1.2, 1.28, 1.6], base: 'parado' },
  chute_frontal_direito: { nome: 'Chute frontal de direita', arte: 'taekwondo', parte: 'peD', clip: 'Front_Kick_Mirror', tempos: [0.9, 1.2, 1.28, 1.6], base: 'parado' },
  chute_frontal_alto: { nome: 'Chute frontal alto', arte: 'taekwondo', parte: 'peE', clip: 'MA_Tkd_Front_Kick_High', tempos: [0.3, 0.6, 0.68, 1.0], base: 'parado' },
  chute_frontal_saltando: { nome: 'Chute frontal saltando', arte: 'taekwondo', parte: 'peE', clip: 'MA_Tkd_Jump_Front_Kick', tempos: [0.9, 1.56, 1.65, 2.1], base: 'parado', pose: { clipRot: -0.6 } },
  chute_lateral: { nome: 'Chute lateral', arte: 'taekwondo', parte: 'peD', clip: 'MA_Tkd_Side_Kick', tempos: [0.5, 0.82, 0.92, 1.4], base: 'parado' },
  chute_circular_alto: { nome: 'Chute circular alto', arte: 'taekwondo', parte: 'peD', clip: 'MA_Tkd_Roundhouse_High', tempos: [0.7, 1.0, 1.08, 1.6], base: 'parado' },
  chute_para_tras: { nome: 'Chute girando de costas', arte: 'taekwondo', parte: 'peD', clip: 'MA_Tkd_Back_Kick', tempos: [0.8, 1.18, 1.26, 1.7], base: 'parado' },
  chute_machado: { nome: 'Chute machado', arte: 'taekwondo', parte: 'peE', sentido: 'baixo', clip: 'MA_Tkd_Axe_Kick', tempos: [0.9, 1.3, 1.42, 1.65], base: 'parado' },
  chute_machado_saltando: { nome: 'Chute machado saltando', arte: 'taekwondo', parte: 'peE', sentido: 'baixo', clip: 'FA_AxeKick_Jump', tempos: [0.15, 0.73, 0.84, 1.05], base: 'parado' },
  chute_giratorio: { nome: 'Chute giratório de calcanhar', arte: 'taekwondo', parte: 'peD', clip: 'MA_Tkd_Spinning_Heel_Kick', tempos: [1.4, 1.95, 2.05, 2.5], base: 'parado', pose: { body: [0.075, 0, 0, 0, 0], floor: 'plant' } },
  chute_giratorio_saltando: { nome: 'Chute giratório saltando', arte: 'taekwondo', parte: 'peE', clip: 'MA_Tkd_Jump_Spinning_Kick', tempos: [1.5, 2.195, 2.25, 2.8], base: 'parado' },
  gancho_giratorio: { nome: 'Gancho giratório', arte: 'taekwondo', parte: 'peE', clip: 'FA_SpiningHookKick', tempos: [0.25, 0.65, 0.72, 1.1], base: 'parado' },
  crescente_saltando: { nome: 'Crescente saltando', arte: 'taekwondo', parte: 'peD', clip: 'Inside_Crescent_Kick', tempos: [0.95, 1.32, 1.45, 2.3], base: 'livre' },
  furacao: { nome: 'Furacão', arte: 'taekwondo', parte: 'peE', clip: 'Hurricane_Kick', tempos: [0.35, 0.6, 1.25, 1.83], base: 'parado' },
  tornado_720: { nome: 'Tornado 720', arte: 'taekwondo', parte: 'peE', clip: 'FA_Tornado720_R', tempos: [0.1, 0.55, 1.0, 1.45], base: 'parado' },
  chute_tornado: { nome: 'Chute tornado', arte: 'taekwondo', parte: 'peD', clip: 'RK_RoundHouseKick', tempos: [7.0, 7.83, 7.92, 8.4], base: 'parado', giro: 1.5 },
  voadora: { nome: 'Voadora com corrida', arte: 'taekwondo', parte: 'peD', clip: 'Kicking', tempos: [0.45, 1.18, 1.36, 1.75], base: 'parado' },
  voadora_alta: { nome: 'Voadora alta', arte: 'taekwondo', parte: 'peE', clip: 'Flying_Kick', tempos: [0.0, 0.42, 0.56, 1.1], base: 'parado' },

  // Capoeira
  bencao: { nome: 'Bênção', arte: 'capoeira', parte: 'peD', clip: 'Bencao', tempos: [0.25, 0.55, 0.65, 1.3], base: 'parado' },
  ponteira: { nome: 'Ponteira', arte: 'capoeira', parte: 'peD', clip: 'Pontera', tempos: [0.2, 0.52, 0.68, 1.05], base: 'parado' },
  martelo: { nome: 'Martelo', arte: 'capoeira', parte: 'peE', clip: 'Martelo_2', tempos: [0.22, 0.45, 0.58, 1.25], base: 'livre' },
  chapa: { nome: 'Chapa', arte: 'capoeira', parte: 'peD', clip: 'Chapa_2', tempos: [0.2, 0.55, 0.65, 1.2], base: 'parado' },
  chapa_giratoria: { nome: 'Chapa giratória', arte: 'capoeira', parte: 'peD', clip: 'Chapa_Giratoria', tempos: [1.0, 1.76, 1.92, 2.3], base: 'parado' },
  queixada: { nome: 'Queixada', arte: 'capoeira', parte: 'peE', clip: 'Queshada_1', tempos: [1.75, 2.05, 2.15, 2.6], base: 'parado' },
  armada: { nome: 'Armada', arte: 'capoeira', parte: 'peE', clip: 'Armada', tempos: [0.3, 1.22, 1.32, 1.63], base: 'parado' },
  meia_lua_frente: { nome: 'Meia-lua de frente', arte: 'capoeira', parte: 'peE', clip: 'Meia_Lua_De_Frente', tempos: [0.6, 0.95, 1.05, 1.6], base: 'parado' },
  meia_lua_compasso: { nome: 'Meia-lua de compasso', arte: 'capoeira', parte: 'peD', clip: 'Meia_Lua_De_Compasso', tempos: [0.5, 1.18, 1.28, 1.73], base: 'parado' },
  chapeu_de_couro: { nome: 'Chapéu de couro', arte: 'capoeira', parte: 'peE', clip: 'Chapeu_De_Couro', tempos: [0.4, 1.5, 1.6, 2.2], base: 'parado' },
  estrela: { nome: 'Martelo do chão sem mão (estrela)', arte: 'capoeira', parte: 'peD', clip: 'Martelo_Do_Chau_Sem_Mao', tempos: [0.3, 1.12, 1.3, 2.1], base: 'parado' },
  au_batido: { nome: 'Aú batido', arte: 'capoeira', parte: 'peD', clip: 'Flip_Kick_Back', tempos: [0.5, 0.95, 1.1, 1.9], base: 'parado' },
  mortal_frente: { nome: 'Mortal para a frente', arte: 'capoeira', parte: 'peD', clip: 'Flip_Kick_Front', tempos: [0.4, 1.25, 1.45, 1.55], base: 'parado' },
  parafuso: { nome: 'Parafuso', arte: 'capoeira', parte: 'peD', clip: 'FA_BTwist_Kick', tempos: [0.2, 0.58, 0.74, 1.1], base: 'parado' },

  // MMA
  chute_baixo: { nome: 'Chute baixo na perna', arte: 'mma', parte: 'peD', clip: 'Mma_Low_Kick', tempos: [0.3, 0.56, 0.64, 1.1], base: 'parado' },
  chute_medio: { nome: 'Chute médio', arte: 'mma', parte: 'peE', clip: 'G_Roundhouse_Front', tempos: [0.6, 0.97, 1.07, 1.5], base: 'parado' },
  chute_alto: { nome: 'Chute alto', arte: 'mma', parte: 'peD', clip: 'G_Roundhouse_Kick', tempos: [0.6, 1.03, 1.12, 1.7], base: 'parado' },
  chute_circular_mma: { nome: 'Chute circular com giro', arte: 'mma', parte: 'peD', clip: 'G_Mma_Roundhouse', tempos: [0.3, 0.73, 0.82, 1.5], base: 'parado' },
  rasteira: { nome: 'Rasteira girando', arte: 'mma', parte: 'peD', clip: 'Leg_Sweep_360', tempos: [0.8, 1.25, 1.4, 1.95], base: 'parado' },
  soco_superman: { nome: 'Soco Superman', arte: 'mma', parte: 'maoD', clip: 'FA_SuperMan_Punch_R', tempos: [0.15, 0.39, 0.45, 0.85], base: 'parado' },
  soco_invertido: { nome: 'Soco com as costas da mão', arte: 'mma', parte: 'maoD', clip: 'FA_BackFist_R', tempos: [0.05, 0.26, 0.32, 0.7], base: 'parado' },
  soco_invertido_giro: { nome: 'Soco girando com as costas da mão', arte: 'mma', parte: 'maoD', clip: 'FA_BackFist_180', tempos: [0.1, 0.36, 0.42, 0.75], base: 'parado', giro: 3.14, vira: true },

  // Futebol
  chute_duplo_1: { nome: 'Chute duplo, primeiro', arte: 'futebol', parte: 'peE', clip: 'G_Double_Front_Kick', tempos: [0.3, 0.62, 0.7, 1.4], base: 'parado' },
  chute_duplo_2: { nome: 'Chute duplo, segundo', arte: 'futebol', parte: 'peD', clip: 'G_Double_Front_Kick', tempos: [0.72, 0.87, 0.95, 1.5], base: 'parado' },
  voleio: { nome: 'Voleio', arte: 'futebol', parte: 'peE', clip: 'FA_FrontKick_Jump', tempos: [0.15, 0.57, 0.64, 0.9], base: 'parado' },
  tiro_de_meta: { nome: 'Tiro de meta', arte: 'futebol', parte: 'peD', clip: 'Goalkeeper_Drop_Kick', tempos: [1.3, 2.11, 2.2, 2.9], base: 'parado' },
  lateral: { nome: 'Cobrança de lateral', arte: 'futebol', parte: 'maos', clip: 'RK_Throw_In', tempos: [5.9, 6.68, 6.75, 7.5], base: 'parado' },

  // Rua
  cabecada: { nome: 'Cabeçada', arte: 'rua', parte: 'cabeca', clip: 'Illegal_Headbutt', tempos: [0.2, 0.84, 0.92, 1.45], base: 'parado' },
  chute_seco: { nome: 'Chute seco', arte: 'rua', parte: 'peE', clip: 'Fist_Fight_A', tempos: [3.38, 3.6, 3.72, 3.95], base: 'parado' },
  chute_de_pisao: { nome: 'Pisão de frente', arte: 'rua', parte: 'peD', clip: 'RK_BigFrontKick', tempos: [3.55, 3.98, 4.08, 4.5], base: 'parado' },
  empurrao: { nome: 'Empurrão de braço duro', arte: 'rua', parte: 'maoD', clip: 'MO_charge_forward_shoulder', tempos: [0.5, 1.1, 1.3, 1.8], base: 'parado' },
  martelada: { nome: 'Martelada de cima', arte: 'rua', parte: 'maoE', sentido: 'baixo', clip: 'MO_gravity_crush', tempos: [2.25, 2.98, 3.1, 3.6], base: 'parado' },
  bote: { nome: 'Bote no chão', arte: 'rua', parte: 'maos', sentido: 'baixo', clip: 'MO_beast_pounce', tempos: [1.5, 2.5, 2.62, 3.1], base: 'parado' },
  tapa_invertido: { nome: 'Tapa com as costas da mão', arte: 'rua', parte: 'maoE', clip: 'MO_shield_bash', tempos: [0.85, 1.2, 1.35, 1.9], base: 'parado' },
  deslizante: { nome: 'Carrinho', arte: 'rua', parte: 'peE', clip: 'Running_Slide', tempos: [0.05, 0.3, 0.75, 1.3], base: 'parado' },

  // No ar e agachado
  soco_aereo: { nome: 'Soco no ar', arte: 'boxe', parte: 'maoD', clip: 'Punching', tempos: [0.2, 0.4, 0.46, 0.7], base: 'socoAereo' },
  soco_aereo_forte: { nome: 'Soco forte no ar', arte: 'boxe', parte: 'maoD', clip: 'Boxing', tempos: [0.2, 0.6, 0.72, 1.0], base: 'socoAereo' },
  chute_aereo: { nome: 'Chute no ar', arte: 'taekwondo', parte: 'peD', clip: 'Kicking', tempos: [0.95, 1.2, 1.32, 1.42], base: 'aereo' },
  chute_aereo_forte: { nome: 'Chute forte no ar', arte: 'taekwondo', parte: 'peD', clip: 'Inside_Crescent_Kick', tempos: [1.12, 1.32, 1.45, 1.58], base: 'aereo' },
  bicicleta: { nome: 'Bicicleta no ar', arte: 'futebol', parte: 'peD', clip: 'Flying_Bicycle_Kick', tempos: [0.0, 0.3, 0.45, 0.66], base: 'aereo' },
  soco_agachado: { nome: 'Soco agachado', arte: 'boxe', parte: 'maoD', clip: 'Punching', tempos: [0.2, 0.4, 0.46, 0.7], base: 'socoAgachado' },
  soco_agachado_curto: { nome: 'Soco agachado curto', arte: 'boxe', parte: 'maoD', clip: 'Quad_Punch', tempos: [0.58, 0.7, 0.75, 0.86], base: 'socoAgachado' },
  jab_agachado: { nome: 'Jab agachado no corpo', arte: 'boxe', parte: 'maoE', clip: 'G_Body_Jab_Cross', tempos: [0.2, 0.42, 0.5, 0.8], base: 'socoAgachado' },
  chute_agachado: { nome: 'Chute agachado', arte: 'mma', parte: 'peE', clip: 'Crouch_Idle', tempos: [0.5, 0.5, 0.5, 0.5], base: 'chuteAgachado' },

  // Com arma ou objeto na mão
  corte_lado: { nome: 'Pancada de lado', arte: 'arma', parte: 'maoD', clip: 'UAL2_Sword_Regular_A', tempos: [0.0, 0.25, 0.3, 0.43], base: 'parado', giro: -0.7 },
  corte_avancando: { nome: 'Pancada avançando', arte: 'arma', parte: 'maoD', clip: 'UAL2_Sword_Regular_C', tempos: [0.0, 0.65, 0.72, 1.1], base: 'parado' },
  corte_de_cima: { nome: 'Pancada de cima', arte: 'arma', parte: 'maoD', sentido: 'baixo', clip: 'UAL2_Sword_Heavy_Combo', tempos: [2.0, 2.65, 2.8, 3.5], base: 'parado' },
  coronhada: { nome: 'Coronhada', arte: 'arma', parte: 'maoD', sentido: 'baixo', clip: 'MO_magic_sword_slash', tempos: [0.7, 1.6, 1.75, 2.3], base: 'parado' },

  // Poderes e gestos: quem acerta é o projétil ou o efeito
  empurrao_de_energia: { nome: 'Empurrão de energia', arte: 'poder', parte: 'maos', clip: 'Fireball', tempos: [0.9, 2.05, 2.15, 3.0], base: 'parado' },
  magia_duas_maos: { nome: 'Magia com as duas mãos', arte: 'poder', parte: 'maos', clip: 'Magic_Attack_2H', tempos: [0.3, 1.4, 1.5, 2.1], base: 'parado' },
  rajada: { nome: 'Rajada com as duas mãos', arte: 'poder', parte: 'maos', clip: 'MO_cast_wind_blast', tempos: [2.2, 2.75, 2.9, 3.4], base: 'parado' },
  raio_de_cima: { nome: 'Raio de cima', arte: 'poder', parte: 'maos', sentido: 'baixo', clip: 'MO_cast_lightning_bolt', tempos: [1.2, 2.15, 2.3, 2.9], base: 'parado' },
  apontar: { nome: 'Apontar para o adversário', arte: 'poder', parte: 'maoD', clip: 'MO_point_at_opponent', tempos: [0.6, 1.3, 1.5, 2.4], base: 'parado' },
  risada_apontando: { nome: 'Risada apontando', arte: 'poder', parte: 'maoE', clip: 'laugh_01', tempos: [1.6, 2.33, 2.45, 4.0], base: 'parado' },
  faz_o_l: { nome: 'Faz o L', arte: 'poder', parte: null, clip: 'Faz_o_L', tempos: [0.0, 0.6, 0.7, 1.8], base: 'parado', pose: { lHand: true } },

  // Movimento: não acerta ninguém
  esquiva: { nome: 'Esquiva abaixando', arte: 'movimento', parte: null, clip: 'Dodging', tempos: [0.05, 0.55, 0.55, 0.75], base: 'parado' },
  passo_lateral: { nome: 'Passo para o lado', arte: 'movimento', parte: null, clip: 'Long_Right_Side_Step', tempos: [0.05, 0.4, 0.4, 0.8], base: 'parado' },
  guarda_fechada: { nome: 'Guarda fechada', arte: 'movimento', parte: null, clip: 'FA_Block_Idle', tempos: [0.0, 0.9, 0.9, 1.0], base: 'parado' },
};

// Golpes que todo lutador tem, se não escolher outro.
// Uma lista é uma sequência: apertar de novo o mesmo botão passa para o próximo.
const COMUNS = {
  lp: ['jab', 'direto_curto', 'jab_duplo', 'direto_final'],
  fk: 'voadora',
  cw: 'estrela',
  chp: 'gancho_levantando',
  clp: ['soco_agachado', 'soco_agachado_curto'],
  clk: 'chute_agachado',
  chk: 'rasteira',
  low: 'chute_baixo',
  dodge: 'esquiva',
  slide: 'deslizante',
  jlk: 'chute_aereo',
  jhk: 'chute_aereo_forte',
  jlp: 'soco_aereo',
  jhp: 'soco_aereo_forte',
  cross: 'jab_com_passo',
  upper: 'upper_fechado',
  over: 'chute_machado',
};

// O que cada lutador faz de diferente dos golpes comuns, por botão (os botões estão em src/sim/moves.js).
// Um golpe pode ser ajustado sem virar outro: { golpe, de, acerto: [a, b], ate, base, mao (objeto na mão), pegada }.
const DIFERENTES = {
  hotmonster: {
    lp: ['jab', 'cruzado', { golpe: 'cruzado_aberto', de: 2.55, ate: 2.95 }, 'direto_final'],
    hp: ['direto_longo', 'cruzado', 'cruzado_direito'],
    lk: 'chute_seco',
    hk: { golpe: 'martelo', de: 0.1, acerto: [0.45, 0.62], ate: 1.3 },
    chp: 'upper',
    sp4: 'cruzado_pesado', // PATADA DO MONSTRO
    sp2: 'upper_alto', // MORDIDA DO MONSTRO
    sp3: 'rasteira', // PATADA RASTEIRA
    tc3: 'upper_alto', // PATADA DO MONSTRO
    tc: 'direto_avancando', // FÚRIA DO MONSTRO
    tc2: 'chute_giratorio',
    q1: 'martelada', // MARTELADA
    q2: 'bote', // TERREMOTO
  },
  flash: {
    hp: 'cotovelada',
    lk: 'chute_lateral',
    hk: 'chute_circular_alto',
    fk: 'voadora_alta',
    chp: 'upper_fechado',
    sp4: 'soco_superman', // SUPERMAN
    sp2: 'cotovelada_subindo', // RAIO SUBINDO
    sp3: 'furacao', // CHUTE RELÂMPAGO
    tc3: 'cotovelada_subindo', // RAIO
    tc: { golpe: 'upper_fechado', de: 0.95 }, // UPPER RELÂMPAGO
    tc2: { golpe: 'furacao', acerto: [0.85, 1.02] },
    q1: 'chute_para_tras', // COICE ELÉTRICO
    q2: 'chute_giratorio_saltando', // PIRUETA ELÉTRICA
  },
  hgl: {
    hp: { golpe: 'cabecada', de: 0.4, ate: 1.4 },
    lk: ['chute_frontal', 'chute_frontal_direito'],
    hk: 'chute_circular_thai',
    dodge: 'passo_lateral',
    jhk: 'bicicleta',
    sp4: 'guarda_fechada', // GARANTIA
    sp4c: 'upper_giro', // GARANTIA
    sp2: 'cabecada', // MACACO HIDRÁULICO
    sp3: 'empurrao_de_energia', // PNEU
    tc3: 'cruzado_forte', // PARAFUSADA
    tc: 'cabecada', // CABEÇADA ILEGAL
    tc2: 'chute_machado',
    special: 'deslizante',
    q1: { golpe: 'direto_tecnico', acerto: [0.71, 0.8], mao: 'screwdriver' }, // APERTO
    q2: { golpe: 'direto_avancando', acerto: [0.68, 0.78], mao: 'screwdriver' }, // REVISÃO COMPLETA
  },
  davidson: {
    hp: [{ golpe: 'direto_avancando', ate: 1.6, base: 'livre' }, 'cruzado', 'cruzado_direito'],
    lk: 'ponteira',
    hk: { golpe: 'chapa_giratoria', de: 1.2 },
    sp4: 'parafuso', // PARAFUSO
    sp2: 'chute_giratorio', // MEIA-LUA
    sp3: 'rasteira', // RASTEIRA
    tc3: 'upper_fechado', // BOLADÃO
    tc: 'chapa_giratoria', // GINGA DO DAVIDSON
    tc2: 'chute_giratorio_saltando',
    special: { golpe: 'chapa_giratoria', de: 0.9 },
    q1: { golpe: 'queixada', acerto: [2.1, 2.2] }, // QUEIXADA
    q2: 'armada', // MALANDRAGEM
  },
  anderon: {
    lp: ['direto_rapido', 'upper_curto', 'soco_curto', 'soco_curto_2'],
    hp: 'soco_aberto',
    lk: 'martelo',
    hk: { golpe: 'armada', de: 0.55 },
    sp2: { golpe: 'chute_frontal_saltando', de: 1.21 }, // JOELHADA VOADORA
    sp3: { golpe: 'martelo', de: 0.1, acerto: [0.45, 0.62], ate: 1.3, base: 'parado' }, // MARTELO
    super: 'chute_giratorio',
    sp4: 'chute_tornado', // CHUTE TORNADO
    tc3: 'upper_alto', // SAIDEIRA
    tc: 'armada', // ARMADA DO ANDERSON
    special: { golpe: 'armada', de: 0.25 },
    tc2: 'chute_circular_thai',
    q1: 'meia_lua_frente', // MEIA-LUA DE FRENTE
    q2: 'meia_lua_compasso', // MEIA-LUA DE COMPASSO
  },
  genildo: {
    lp: ['jab_longo', 'direto_tecnico', 'cruzado_cabeca', 'direto_tecnico'],
    hp: [{ golpe: 'direto_forte', de: 0.95 }, 'cruzado_forte'],
    lk: 'chute_medio',
    hk: 'chute_alto',
    fk: 'chute_frontal_saltando',
    chp: 'upper_alto',
    clp: ['jab_agachado', 'soco_agachado_curto'],
    sp4: 'gancho_giratorio', // GIRO DA VIATURA
    sp2: 'cotovelada_subindo', // ENQUADRO NO ALTO
    tc3: 'upper', // ABORDAGEM
    tc: 'cotovelada_subindo', // ENQUADRO
    tc2: 'joelhada',
    q1: 'joelhada_clinch', // JOELHADA NO CLINCH
    q2: { golpe: 'coronhada', de: 0.89, mao: 'gun', pegada: true }, // CORONHADA
  },
  hallsmonster: {
    hp: ['direto_longo', 'cruzado', 'cruzado_direito'],
    lk: 'martelo',
    hk: 'crescente_saltando',
    sp4: 'tornado_720', // FURACÃO MENTOLADO
    sp2: 'upper_alto', // PIRULITO
    sp3: 'empurrao_de_energia', // BALA DE GOMA
    tc3: 'direto_forte', // HEADSHOT
    tc: 'cruzado_aberto', // DOCE PANCADA
    tc2: 'chute_giratorio',
    special: 'direto_avancando',
    q1: { golpe: 'corte_lado', mao: 'pirulito' }, // PIRULITADA
    q2: { golpe: 'corte_de_cima', mao: 'pirulito' }, // PIRULITÃO
  },
  gustavo: {
    hp: { golpe: 'direto_avancando', ate: 1.6, base: 'livre' },
    lk: ['chute_duplo_1', 'chute_duplo_2'],
    hk: 'crescente_saltando',
    sp4: 'voleio', // VOLEIO
    sp2: 'chute_frontal_saltando', // BICICLETA
    sp3: 'deslizante', // CANETA
    tc3: { golpe: 'cabecada', de: 0.4, ate: 1.4 }, // CABEÇADA
    tc: 'chute_alto', // GOLAÇO
    tc2: 'chute_frontal',
    special: 'chute_circular_mma',
    q1: 'chapa', // CHAPA
    q2: 'tiro_de_meta', // TIRO DE META
  },
  arthur: {
    hp: { golpe: 'direto_avancando', ate: 1.6, base: 'livre' },
    lk: ['chute_duplo_1', 'chute_duplo_2'],
    hk: 'crescente_saltando',
    sp2: 'cabecada', // CABECEIO
    sp3: 'rasteira', // CHUTE RASTEIRO
    tc3: 'chute_frontal_alto', // CHAPÉU
    tc: 'chute_alto', // TABELINHA
    tc2: 'teep', // LANÇAMENTO
    special: 'chute_giratorio_saltando',
    super: { golpe: 'voadora_alta', acerto: [0.42, 0.62] },
    q1: 'chute_corpo', // TABELA
    q2: 'chute_circular_mma', // CHUTE DE PRIMEIRA
    sp4: 'lateral', // LATERAL
  },
  kazaa: {
    hp: [{ golpe: 'direto_forte', de: 0.95 }, 'cruzado_forte'],
    lk: 'martelo',
    hk: 'crescente_saltando',
    sp4: 'soco_invertido', // P2P
    sp2: 'upper', // OVERCLOCK
    sp3: 'apontar', // POP-UP
    tc3: 'upper_alto', // DEBUG
    tc: 'cruzado_aberto', // CTRL+ALT+DEL
    tc2: 'chute_circular_alto', // REINICIAR
    special: { golpe: 'direto_longo', de: 1.5 },
    super: 'magia_duas_maos',
    q1: 'rajada', // DOWNLOAD
    q2: 'raio_de_cima', // TRAVAMENTO
  },
  jorge: {
    hp: { golpe: 'direto_avancando', ate: 1.6, base: 'livre' },
    lk: 'bencao',
    hk: 'queixada',
    sp4: 'chute_machado_saltando', // MARTELO PUNK
    tc: 'meia_lua_compasso', // RODA PUNK
    tc2: 'chapeu_de_couro', // CHAPÉU DE COURO
    tc3: 'meia_lua_frente', // RABO DE ARRAIA
    sp2: 'au_batido', // AÚ BATIDO
    sp3: 'mortal_frente', // STAGE DIVE
    gt1: { golpe: 'corte_lado', mao: 'guitarra_bat' }, // GUITARRADA
    gt2: { golpe: 'corte_avancando', mao: 'guitarra_bat' }, // SOLO FINAL
  },
  lula: {
    hp: ['direto_longo', 'cruzado', 'cruzado_direito'],
    lk: 'martelo',
    hk: 'chute_de_pisao',
    sp4: 'gancho_corpo', // FAZ O PIX
    sp2: 'upper', // PICANHA NO ALTO
    sp3: 'apontar', // DISCURSO
    tc3: 'cruzado_forte', // SOCO DO POVÃO
    tc: 'cruzado_aberto', // COMPANHEIRADA
    tc2: 'chute_circular_thai',
    special: 'direto_avancando',
    super: 'faz_o_l',
    q1: 'direto_corpo', // COMÍCIO
    q2: 'upper_alto', // PALANQUE
  },
  trump: {
    hp: ['direto_reto', 'cruzado', 'cruzado_direito'],
    lk: 'martelo',
    hk: 'chute_de_pisao',
    sp4: 'soco_invertido_giro', // DECRETO
    sp2: 'upper', // VETO
    sp3: 'empurrao_de_energia', // TACADA DE GOLFE
    tc3: 'cruzado_cabeca', // TARIFA EXTRA
    tc: 'direto_avancando', // ACORDO FECHADO
    tc2: 'chute_circular_thai',
    special: { golpe: 'direto_longo', de: 1.5 },
    super: 'risada_apontando',
    q1: 'empurrao', // OMBRADA
    q2: 'tapa_invertido', // NEGOCIAÇÃO
  },
};

export const GOLPES_DE = Object.fromEntries(Object.entries(DIFERENTES).map(([id, d]) => [id, { ...COMUNS, ...d }]));

// De onde veio a animação. Os pacotes licenciados podem ir dentro do jogo, mas os arquivos brutos não vão para o git.
export function fonteDe(clip) {
  if (clip.startsWith('FA_')) return 'Fight Animations';
  if (clip.startsWith('MA_') || clip.startsWith('MO_')) return 'Motifect';
  if (clip.startsWith('RK_')) return 'Rokoko';
  if (clip.startsWith('UAL')) return 'Quaternius (CC0)';
  if (clip === 'Faz_o_L') return 'Blender';
  if (/^(box_02|laugh_01)$/.test(clip)) return 'modelo original';
  return 'Mixamo';
}

// Junta o golpe da biblioteca com o ajuste do lutador, no formato que poses.js toca:
// [clip, começo, acerta de, acerta até, fim, giro, vira, opções].
export function tocar(ref) {
  const { golpe, de, acerto, ate, base, mao, pegada } = typeof ref === 'string' ? { golpe: ref } : ref;
  const g = GOLPES[golpe];
  if (!g) throw new Error(`Golpe fora da biblioteca: ${golpe}`);
  const [t0, t1, t2, t3] = g.tempos;
  const [a0, a1] = acerto || [t1, t2];
  const corpo = BASES[base || g.base];
  const extra = { ...g.pose, ...(mao && { hand: mao }), ...(pegada && { grip: true }) };
  const opcoes = corpo || Object.keys(extra).length ? { ...corpo, ...extra } : null;
  return [g.clip, de ?? t0, a0, a1, ate ?? t3, g.giro || 0, !!g.vira, opcoes];
}

// Todos os golpes de um lutador, prontos para tocar: botão -> lista (a sequência de repetições do botão).
export function golpesDe(id) {
  const lista = (ref) => (Array.isArray(ref) ? ref : [ref]).map(tocar);
  return Object.fromEntries(Object.entries(GOLPES_DE[id]).map(([botao, ref]) => [botao, lista(ref)]));
}
