const {latest} = require('../../shared/show-series');
const copy = {
 en: {
  title:'V6 at gate seven',
  intro:'A compact move-ordering network, tested against the Stockfish build it came from.',
  size:'A smaller policy',
  architecture:'The policy file went from 11.01 MiB to 3.33 MiB, about 70% smaller. V6 uses compact 8-bit weights and gives scoring rows only to move shapes that occur in chess. It keeps separate scoring heads for four ranges of remaining material. The job is to suggest which moves to try first. Stockfish’s own evaluation network still judges the resulting positions.',
  trainingTitle:'How V6 learned',
  training:'We first taught V6 to reproduce V5’s preferences across legal moves, including when the teacher liked several moves. We then refined it with fresh Leela Chess Zero test91 games. Opening targets came from BT4 policy, later targets from cleaned Leela search distributions, and covered endgames used exact tablebase moves. Small updates to the move-scoring weights blended the fresh targets with the frozen model’s distribution. A separate validation set selected the checkpoint.',
  gateTitle:'What gate seven changes',
  gate:'Stockfish still tries its cached move and strong captures first. When a qualifying interior search has at least seven plies of depth remaining, V6 can reorder a short list of quiet moves. This is the depth remaining at that point in the search tree. The comparison uses the Stockfish parent and its evaluation network, with policy used for move ordering and Stockfish’s standard reductions left in place.',
  liveTitle:'The live STC series',
  hybridSource:'Hybrid V6 source on GitHub', policySource:'Test91 policy checkpoint',
  live:'The benchmark gave each move 50 ms. The live series uses a 10-second clock plus 0.1 seconds per move, one thread, 16 MiB of hash, five-piece Syzygy, and color-reversed opening pairs. The live games use the exact binaries and V6 checkpoint from the benchmark. Their results are tracked in the series archive.',
  conclusion:'The paired interval was above zero under these match conditions.',
  evidenceNote:'The downloadable results identify each opening, color assignment, and engine build. The confidence interval uses the variance across the 800 opening pairs.'
 },
 es: {
  title:'V6 con umbral siete',
  intro:'Una red compacta de ordenación, probada frente a la versión de Stockfish de la que partió.',
  size:'Una política más pequeña',
  architecture:'El archivo de política pasó de 11,01 MiB a 3,33 MiB, una reducción cercana al 70 %. V6 usa pesos de 8 bits y reserva filas para las formas de movimiento que existen en ajedrez. Mantiene cuatro cabezas según el material restante. La política propone qué jugadas probar primero. La red de evaluación de Stockfish sigue juzgando las posiciones.',
  trainingTitle:'Cómo aprendió V6',
  training:'Primero enseñamos a V6 las preferencias de V5 entre las jugadas legales, incluidos los casos con varias buenas opciones. Después la refinamos con partidas nuevas de test91 de Leela Chess Zero. Las aperturas se etiquetaron con BT4, las posiciones posteriores con distribuciones de búsqueda de Leela depuradas, y los finales cubiertos con jugadas exactas de tablas. Actualizamos ligeramente los pesos de ordenación mezclando las nuevas etiquetas con la distribución del modelo congelado. Un conjunto de validación separado seleccionó el resultado.',
  gateTitle:'Qué cambia el umbral siete',
  gate:'Stockfish sigue probando primero la jugada en caché y las capturas fuertes. En nodos internos aptos con al menos siete medias jugadas de profundidad restante, V6 puede reordenar una lista corta de jugadas tranquilas. El umbral se mide en ese nodo del árbol de búsqueda. La comparación usa el Stockfish original y su red de evaluación, con la política limitada a ordenar jugadas y las reducciones estándar de Stockfish.',
  liveTitle:'La serie STC en directo',
  hybridSource:'Código del híbrido V6 en GitHub', policySource:'Punto de control Test91',
  live:'La prueba dio 50 ms por jugada. La serie en directo usa 10 segundos más 0,1 segundos por jugada, un hilo, 16 MiB de hash, Syzygy de hasta cinco piezas y aperturas con colores invertidos. Los binarios y el punto de control V6 son los mismos que en la prueba. Los resultados se actualizan en el archivo de la serie.',
  conclusion:'El intervalo por pares quedó por encima de cero en estas condiciones.',
  evidenceNote:'Los resultados descargables identifican cada apertura, la asignación de colores y los binarios. El intervalo de confianza se calcula a partir de la variación entre los 800 pares.'
 },
 zh: {
  title:'采用七层门槛的 V6',
  intro:'一款紧凑的走法排序网络，与它基于的 Stockfish 版本进行了对比。',
  size:'更小的策略网络',
  architecture:'策略文件从 11.01 MiB 缩至 3.33 MiB，减少约 70%。V6 使用 8 位权重，只为国际象棋中实际存在的走法形状分配评分行，并按剩余子力设置四个评分头。策略负责建议先搜索哪些走法，局面仍由 Stockfish 自己的评估网络判断。',
  trainingTitle:'V6 如何学习',
  training:'我们先让 V6 学习 V5 对所有合法走法的偏好，包括多个走法都值得考虑的局面。随后用 Leela Chess Zero test91 的新对局微调。开局使用 BT4 策略标签，后续局面使用清洗后的 Leela 搜索分布，残局库覆盖的局面使用精确走法。我们在融合新标签与冻结模型分布后小幅更新走法评分权重，再用独立验证集选择检查点。',
  gateTitle:'七层门槛的作用',
  gate:'Stockfish 仍优先搜索缓存中的走法和强吃子。符合条件的内部节点若还剩至少七个半回合的搜索深度，V6 可以重排少量非吃子走法。深度由该搜索节点起算。对照使用原版 Stockfish 及其评估网络，策略仅负责走法排序，沿用 Stockfish 的标准搜索缩减。',
  liveTitle:'STC 直播系列',
  hybridSource:'GitHub 上的 V6 混合引擎源码', policySource:'Test91 策略检查点',
  live:'基准测试每步限时 50 毫秒。直播采用 10 秒加每步 0.1 秒、单线程、16 MiB 哈希、五子 Syzygy 残局库，并为每个开局交换双方颜色。直播使用与基准测试完全相同的可执行文件和 V6 检查点。系列档案会更新结果。',
  conclusion:'在这些对局条件下，按开局配对计算的区间高于零。',
  evidenceNote:'可下载的结果记录每个开局、颜色分配及引擎版本。置信区间根据 800 个开局对的方差估算。'
 }
};
const match = {
 elo:11.1,low:3.4,high:18.8,games:1600,pairs:800,wins:453,draws:745,losses:402,
 milliseconds:50,threads:1,hash:16,seed:1795532238,
 hybrid:'dev-20261127-m-'+latest.hybrid,baseline:'dev-20261126-'+latest.parent,
 hybridSha256:latest.builds[0].split(':')[1],baselineSha256:latest.builds[1].split(':')[1],
 network:latest.policy,hybridSource:latest.sources.hybrid,baselineSource:latest.sources.parent,
 policySource:latest.sources.policy,results:'/research-data/v6-gate7-2026-11-28.csv'
};
module.exports = {id:latest.id,date:'2026-11-28',copy,match};
