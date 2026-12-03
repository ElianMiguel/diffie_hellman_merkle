# DHM Lab — Fase 3: especificação técnica

**Versão:** 1.0 · 03/12/2026  
**Estado:** especificação para implementação; código e benchmarks ainda inexistentes.  
**Base normativa:** Fase 1 (requisitos matemáticos) e Fase 2 v1.1 (experiência visual). Em conflito, prevalece o rigor científico da Fase 1; este documento define detalhes de implementação. Não ampliar escopo sem aprovação. A aplicação é um laboratório local, exclusivamente para sessões e parâmetros sintéticos, não um produto criptográfico seguro para produção.

## 1. Objetivo e decisões de engenharia

Uma aplicação estática em HTML, CSS e JavaScript modular (ES modules), sem framework de interface, backend, banco de dados, CDN ou rede de comunicação real. BigInt para inteiros matemáticos; Web Crypto nativa para HKDF e AES-GCM; SVG/HTML para diagramas e gráficos. Usar Node.js 22 ou superior no desenvolvimento, `node:test` e `node:assert/strict` nos testes; esbuild como única dependência de build proposta, versão fixada no lockfile. Não exigir Node/npm para executar a entrega HTML. Se houver restrição de instalação, registrar e usar alternativa de empacotamento equivalente sem sacrificar modularidade. Não implementar criptografia própria além das operações matemáticas DHM/DLP. Não implementar TLS, Logjam real, NFS, captura de rede ou ataques contra alvos externos.

A divisão em duas entregas de código é obrigatória: Fase 4, núcleo matemático/criptográfico e testes; Fase 5, interface e integração. Fases 6–8 auditam, medem e finalizam. Não confundir uma prova de conceito visual com aplicação validada.

## 2. Organização mínima do repositório

```text
dhm-lab/
  README.md                  # como desenvolver, testar, abrir offline; limitações
  AGENTS.md                  # instruções permanentes ao Codex
  docs/
    01_PROJETO_MATEMATICO_EXPERIMENTAL.md
    02_PROJETO_VISUAL_INTERATIVO.md
    03_ESPECIFICACAO_TECNICA.md
  package.json
  package-lock.json
  src/
    math.js                  # aritmética, parâmetros, ordens, amostragem
    presets.js               # D1, D2a/b, X, X-fraco, família E1, R
    dhm.js                   # troca, dados públicos e estados privados
    crypto.js                # serialização, HKDF e AES-GCM
    attacks.js               # busca incremental, BSGS, recuperação local
    experiments.js           # E1–E4 e agregação; sem DOM
    worker.js                # execução de tarefas matemáticas e lotes
    app.js                   # controlador, estado e despacho de ações
    ui.js                    # renderização, cinco capítulos, gráficos
    index.html
    styles.css
  scripts/
    build.mjs                # gera HTML autônomo + worker incorporado
  tests/                     # testes unitários e integração
  results/                   # apenas dados efetivamente medidos e manifesto
  dist/
    DHM-Lab.html             # artefato gerado, não editar manualmente
```

A estrutura é uma referência, não uma obrigação de criar arquivos vazios. Separar módulos adicionais somente se necessário. Evitar duplicar código, documentos e resultados; não versionar node_modules, caches ou temporários. Não criar resultados ilustrativos em `results/`. `README.md` raiz futuro é operacional; os três documentos em `docs/` são normativos. Os arquivos de planejamento fornecidos não são o projeto executável.

## 3. Contratos do núcleo matemático

Funções puras, sem DOM, relógio ou aleatoriedade implícita. Assinaturas conceituais abaixo; usar objetos de retorno consistentes, JSDoc e testes. Internamente p,g,n,a,b,Y e resíduos são BigInt; contadores também BigInt (serializar como string decimal). Limites de laços/tamanhos convertidos para Number apenas após verificação de faixa. Tempos e índices pequenos podem ser Number. Não converter inteiros grandes para ponto flutuante nem usar `Math.sqrt(Number(n))` para ordem arbitrária.

| API | Contrato |
|---|---|
| `mod(x,p)` | representante 0..p−1; p>0 |
| `powMod(base,e,p,options)` | e≥0; resultado e métricas opcionais; traço limitado |
| `invMod(x,p)` | inverso via Euclides estendido; erro se não invertível |
| `ceilSqrt(n)` | raiz inteira superior exata; n≥0 |
| `factorSmall(x)` | fatoração exata por divisão tentativa, apenas faixa customizada |
| `validateGroup({p,g,n?})` | valida primalidade, fatoração/ordem exata; retorna parâmetros e fatores; nunca confiar em n informado |
| `validatePublic(Y,group,{allowIdentity})` | 1≤Y<p e Y^n=1; rejeitar identidade em troca normal, aceitar em DLP |
| `sampleExponent(n,policy,rng)` | amostragem uniforme por rejeição em intervalo inclusive, CSPRNG ou fonte determinística explícita |

Validação personalizada: aceitar p ímpar primo ≥3, p com até 40 bits e 2≤g<p, ordem ≥2. Limitar texto antes de parsear BigInt (até 13 dígitos para customizado; presets grandes selecionados por ID); aceitar apenas inteiro decimal canônico não negativo, sem expoentes, sinais ou frações. Teste de primalidade por divisão tentativa (2 e ímpares até sqrt(p)); fatorar p−1 na mesma faixa, calcular ordem reduzindo sucessivamente pelos fatores primos quando g^(n/r)=1. Operações de validação não entram nas métricas DLP. Executar validações customizadas pesadas no Worker. R é preset fixo, literal da RFC 7919 apêndice A.1, com p de 2048 bits, g=2 e q=(p−1)/2; comparar literal integral com fonte normativa e verificar tamanho e g^q mod p=1; não tentar fatorar p−1. Não oferecer p arbitrário de 2048 bits.

`powMod`: algoritmo binário da esquerda para a direita; e=0 retorna 1 mod p sem multiplicar. Para e>0, iniciar acumulador na base reduzida, percorrer bits após o primeiro: quadrar uma vez a cada bit; multiplicar pela base apenas quando o bit for 1. Contagem exata = bitlen(e)−1 + popcount(e)−1. Quadraturas são subconjunto das multiplicações. Não contar redução inicial, validações nem passos omitidos. A versão de traço deve registrar as mesmas operações da versão sem traço; benchmark sem traço.

## 4. Presets e casos demonstrativos

Preservar todos os valores da Fase 1. Acrescentar fixtures determinísticas apenas para a apresentação (não utilizar para amostra científica): D1 a=6,b=15,A=8,B=19,S=2; X a=314159,b=271828,A=4204301,B=10502970,S=7522834; X-fraco a=7,b=11,A=1862497,B=1103175,S=5519463. Nos três casos derivar chaves com novo salt e identificador em cada sessão. Mostrar etiqueta “expoentes de demonstração”; no laboratório usar geração aleatória por padrão. Os valores acima são verificações aritméticas, não resultados de desempenho. Em R usar expoentes uniformes 1..q−1; não chamar isso implementação de TLS nem afirmar nível de segurança a partir do tamanho de p.

## 5. Dados, sessão e fronteira de Eva

Cada sessão normal tem `id` aleatório (16 bytes hex minúsculo), grupo imutável, política pública de a/b, A, B, salt público (32 bytes), versão, registros de pacotes e estado. O controlador cria participantes independentes. `privateAlice` contém somente a, segredo calculado, chaves e mensagens locais; `privateBob` contém b e seus próprios dados. Guardar CryptoKey não extraível; não exibir bytes de chave, mostrar identificação/direção e status de derivação. Observador pode inspecionar a,b,S conforme Fase 2, não entrega esses dados a Eva. A UI não é fronteira de segurança real.

O contrato de ataque recebe uma cópia explícita do registro público e da política conhecida, nunca o objeto de sessão completo, fixture privada ou referência ao controlador. Construir projeções por lista permitida de campos (não por excluir alguns campos conhecidos). Testar recursivamente ausência de a,b,S,chaves, plaintext e sementes privadas no input público, incluindo exportações e mensagem ao Worker. Resultados de Eva são separados dos dados privados legítimos. Em modo Eva não renderizar privados nem em DOM oculto, tooltips ou árvore acessível. A chave recuperada ou mensagem decifrada só aparece após o cálculo e verificação adequados.

Estados de sessão: `configured → exchanged → ready → closed` (ou `error`). `ready` exige dois cálculos de S independentes, derivação bem-sucedida; sinalizar S=1 como degenerado, permitido para cenário deliberadamente fraco. Criar nova sessão para alterar parâmetros. Estado da recuperação por sessão e algoritmo é independente: `idle/running/solved/invalid/limit/cancelled/error`. `solved` do DLP não implica que todos os pacotes foram decifrados; guardar status por mensagem. Navegar/trocar modo não muda a sessão. Reinício explícito apaga estado e encerra workers. Não persistir chaves, segredos ou mensagens em localStorage. Sessões e resultados em memória, exportação explícita.

## 6. Protocolo de mensagens: convenção canônica v1

Protocolo interno educacional, não interoperável com TLS. Serialização usa `TextEncoder` (UTF-8), arrays JSON com ordem fixa, sem espaços adicionais e todos os campos numéricos grandes como strings decimais canônicas. Hex minúsculo de comprimento par, sem prefixo. Nunca serializar CryptoKey ou BigInt diretamente em JSON.

Transcrição T = `JSON.stringify(["DHM-LAB/v1", sessionId, pDec, gDec, nDec, ADec, BDec, saltHex])`. Cada campo é string; A é valor público do papel iniciador, B do respondente. `info` de HKDF = UTF-8 de `JSON.stringify(["DHM-LAB/key/v1", T, direction])`. Direções canônicas `A>B` e `B>A` referem-se aos papéis da perna, não à identidade verificada. IKM = representação unsigned big-endian de S com ceil(bitlen(p)/8) bytes; salt é bytes decodificados de saltHex. Usar importKey raw HKDF, deriveKey SHA-256 para AES-GCM 128, `extractable:false`, usos encrypt/decrypt estritamente necessários. Cada participante deriva de seu próprio S e T; não compartilhar objetos de chave entre atores. AAD = UTF-8 de `JSON.stringify(["DHM-LAB/msg/v1", T, direction, seqDec])`.

Nonce = contador de 96 bits big-endian por direção, começando em zero; reservar contador atomicamente antes de chamar encrypt, nunca reutilizar mesmo se falhar; proibir overflow. Em uma nova sessão, ID e salt novos e contadores reiniciados. Pacote público: `{sessionId,direction,seqDec,nonceHex,ciphertextTagHex}`; AAD é reconstruído de T e metadados, não confiado como campo fornecido pelo remetente. `ciphertextTagHex` inclui tag final de 128 bits conforme retorno da Web Crypto. Na interface pode dividir visualmente ciphertext e tag. Validar sessão, direção, sequência, comprimento e coerência do nonce; receptor não renderiza mensagem quando decrypt rejeita. Duplicatas de sequência por direção não são novas mensagens. Não prometer autenticação de identidade, proteção completa contra replay ou segurança de protocolo de produção.

API proposta: `encodeSecret`, `makeTranscript`, `deriveDirectionalKeys`, `encryptPacket`, `decryptPacket`, `createSession`, `publicSnapshot`, `sendMessage`, `recoverSession`. Mensagens didáticas UTF-8, limite inicial 4 KiB de bytes, no máximo 20 mensagens por sessão; tratar como texto (textContent, nunca innerHTML com dados do usuário). Derivação e cifragem no contexto suportado do navegador; injetar Web Crypto de Node para testes. Não substituir falha de API por cifra fictícia. Fixtures de benchmark são privadas/opt-in; ataques usam apenas valores públicos. Dados aleatórios de sessão não entram nos cronômetros DLP.

MITM V: modelar duas pernas locais com transcrições próprias, valores substituídos e estados/chaves separados, usando papéis consistentes em cada perna; o canal simulado mostra as substituições, Eva não recebe os estados privados de Alice/Bob. Demonstrar leitura e retransmissão da mensagem pela composição real de primitivas em duas sessões locais. Nenhuma chamada a DLP neste cenário; contador deve vir da execução, não de texto fixo sem teste. Não implementar tráfego ou ferramentas de interceptação externas.

## 7. Algoritmos, métricas e limites

Busca e BSGS retornam objeto `status`, `x` (apenas se solução), `metrics`, `trace` limitado e `reason` quando aplicável. Busca incremental começa em g^0, testa candidatos 0..n−1; no caso de domínio conhecido 1..L, avança a partir de 1=g^0, testa 1..L e conta as L possíveis multiplicações (não testar x=0 como candidato da política). Não criar lista de todas as potências. Custo de sucesso x multiplicações e x+1 comparações na busca padrão, x comparações na restrita. Alvos fora do grupo rejeitados antes de iniciar.

BSGS: `prepareBsgs(group)` cria Map de resíduo BigInt para índice, m=ceilSqrt(n), fator inverso de g^m. `solveBsgs(prepared,Y)` usa exatamente a convenção da Fase 1. Não mutar tabela após preparo. Na colisão, verificar x∈[0,n−1] e reproduzir Y fora da métrica de busca. Registrar preparação e consulta separadamente, incluindo inserções, consultas, inversão e pico de entradas. Não misturar cache entre experimentos; identificar por (p,g,n,m) e versão do algoritmo. Cache de demonstração em memória limitado a um grupo por vez; E4 recria explicitamente por estratégia/repetição; descartar cache incompleto. Fase 1 define o custo P=m multiplicações e uma inversão; Q_i=i multiplicações; recuperação do segredo separada. Para comparar estratégias, mesmo conjunto e ordem de alvos.

Métricas por fase: `mul`, `square` (subconjunto de mul), `inverse`, `compare`, `lookup`, `insert`, `peakEntries`, `elapsedMs`, `timingScope`, `traceTruncated`. Contadores não aplicáveis podem ser zero quando a execução ocorreu; resultados não executados têm métricas nulas. Verificação de solução e custo de derivar S em campos separados. Contar consultas Map sem alegar contagem exata de comparações internas. Benchmark inclui instrumentação do algoritmo, não UI, validação, exportação, inicialização do Worker ou verificação independente. Usar performance.now; registrar resolução/agrupamento quando necessário.

Limites iniciais Fase 1: traço 200 operações, ciclo 100 elementos, busca 1.000.000 multiplicações, tabela BSGS 150.000 entradas, lotes 100 sessões. E1 não iniciar busca cujo pior caso exceda limite; para execução avulsa pode limitar explicitamente o orçamento, sem afirmar falha matemática ao parar. R não é alvo de busca completa. 36 bits BSGS condicionado ao benchmark; 40 bits apenas exponenciação. Definir watchdog de 10 s por tarefa individual e 120 s por lote como ponto de partida ajustável depois de medir; informar e permitir reduzir escopo se exceder. Não diminuir instância silenciosamente. Traços parciais claramente rotulados. Limites de memória em entradas, não bytes; limpar estruturas grandes ao terminar/resetar.

## 8. Worker e controlador

Um Worker dedicado a tarefas pesadas por vez, para reduzir complexidade; UI e operações criptográficas assíncronas ficam no controlador. Worker recebe apenas dados necessários. Mensagens estruturadas: `{version:1,jobId,type,payload}`; comandos `validateGroup`, `solveDlp`, `runExperiment` e `cancel` (se cancelamento cooperativo for usado). Respostas `started`, `progress`, `completed`, `cancelled`, `error`; incluir jobId, fase, status, métricas e dados resultantes validados. BigInt pode ser enviado por structured clone; persistência exige strings. Não enviar chaves ou funções; snapshots públicos explícitos. IDs monotônicos/únicos por tarefa; ignorar respostas antigas após reinício/cancelamento.

Executar laços em Worker; publicar progresso agregado em frequência limitada (aprox. 5–10 Hz) fora do cronômetro de benchmark. Para simplicidade, cancelamento obrigatório por `Worker.terminate()` e recriação no próximo trabalho. UI preserva último snapshot recebido, identificado como “até o último progresso”; não inventa contagem final, não declara sucesso, descarta cache inacabado e resultados sem validação. Benchmark em lote preserva somente linhas concluídas e verificadas; manifesto `cancelled` e itens pendentes marcados. Se usar cancelamento cooperativo, garantir pontos reais de yield; não depender de mensagem cancel em laço síncrono. Watchdog e mensagens de erro restauram controles. Não bloquear navegação; bloquear apenas tarefas incompatíveis. Nenhum cálculo pesado no thread principal.

## 9. Experimentos E1–E4 e dados reprodutíveis

Preservar matriz e tamanhos da Fase 1. Definir antes das medições fixtures determinísticas com gerador exclusivamente experimental (ex.: SHA-256 de semente pública de fixture + identificador + contador, amostragem por rejeição); publicar semente e lista de expoentes no arquivo de fixtures separado, nunca entregar ao algoritmo de Eva. Se preferir, fixar diretamente listas geradas e versionadas. Não usar RNG de benchmark em sessões aleatórias. E1: 12 casos por grupo; E2: 30 por grupo; E3: 30 por política, b uniforme completo; E4: 30 sessões, prefixos 1,5,10,20,30. Amostras não selecionadas por desempenho. E2 e E3 usam amostragem independente dentro de cada política; comparar distribuições sem prometer pareamento entre grupos. Para E4, criar sessões uma vez, comparar estratégias sobre mesmos alvos; DLP por alvo e decriptação selecionada fora da métrica DLP.

Três repetições temporais após aquecimento documentado; alternar ordem de estratégias quando aplicável. Para custo em operações, amostras por instância, não contar as três repetições como observações independentes. Para tempos, mediana das repetições, depois sumarizar entre instâncias; registrar min–max ou IQR com método explicitado. Agrupar chamadas muito rápidas e reportar tempo por chamada + tamanho do lote; não incluir custo de geração dos casos. Separar P/Q e comparar acumulados; fórmula de diferença exata para operações, não exigir igualdade em tempos. Registrar ambiente real (userAgent, navegador/versão/SO, CPU se conhecida, versão do código, data). Não inferir CPU ou gerar benchmarks fictícios. No modo apresentação carregar resultados medidos reais; se faltarem, mostrar ausência ou executar caso permitido, nunca preencher com ilustração.

## 10. Formatos de saída e importação

JSON de resultados v1: `{schemaVersion:1,appVersion,runId,experimentId,createdAt,environment,config,runStatus,rows}`. `config` inclui grupo/política, amostragem, repetição, limites, origem das fixtures e convenções. Cada row: `caseId,groupId,p,g,n,target,algorithm,strategy,phase,repetition,status,metrics,recoveredValid,reason`. Algoritmos e fases identificam custo legítimo (uma exponenciação/quatro DHM), DLP busca, BSGS preparação/consulta, recuperação de S; não somar fases sobrepostas. Usar strings decimais para inteiros e contadores, Number finito para tempos, boolean/null para validação. `status` enum `solved/invalid/limit/cancelled/error/not_run`; para fase de preparação bem-sucedida usar `completed` (não implica solução de DLP). `reason` obrigatório quando não concluído. Uma linha por fase/instância/repetição; preparo reutilizado uma vez por repetição, não replicar P a cada alvo. CSV com mesmos campos achatados, UTF-8, cabeçalho explícito, escape de aspas e quebras; células textuais fornecidas pelo usuário não executáveis como fórmulas ao abrir em planilha. Não exportar mensagens originais, segredos ou chaves junto das métricas. Exportação pública de sessões separada do JSON de resultados; fixtures privadas separadas e claramente rotuladas. Sem dados pessoais reais.

Importação local somente de resultados v1 produzidos pelo laboratório, validar esquema, tipos, limites de arquivo (10 MiB inicial), número de linhas (20.000 inicial), enums, números finitos e consistência entre status e métricas. Rejeitar versão não suportada; não executar strings nem inserir HTML; não recalcular automaticamente ataques a partir do arquivo. Mostrar como “medido anteriormente — arquivo importado”, com metadados e origem declarada, sem alegar autenticidade garantida. Preservar dados ao vivo separadamente. Gráficos G1–G4 derivados das rows válidas, com legenda, unidades, escala, ausência por limite e separação teoria/medição. Exportação SVG desejável, não bloqueia núcleo.

## 11. Interface e build

Usar a Fase 2 v1.1 como referência direta. Um único estado central: `mode,chapter,sessionId,selectedPreset,view,lessonStep,jobs,results`. Ações explícitas alteram estado; renderizar a partir de estado, sem iniciar cálculo no render. Separar lógica de gráfico/DOM de matemática. Interface em português, fundo claro, Alice #1D4ED8, Bob #047857, Eva #B45309, canal público #CBD5E1 com texto #1E293B e contornos #64748B. Garantir contraste e rótulos; testar 1366×768 e 1920×1080. Ações, estados de erro e cinco capítulos conforme Fase 2; animar somente dados reais ou ilustração rotulada. Modo apresentação ≤5 min, sem lotes pesados ao vivo.

Build com esbuild: empacotar app e worker separadamente em IIFE sem imports externos; incorporar código e CSS no HTML; iniciar Worker por Blob URL gerada a partir do bundle local e revogar URL após início confirmado/encerramento. Tratar sequências de fechamento de script durante incorporação para HTML válido. Sem fetch externo, CDN, fontes remotas, import dinâmico de arquivos ou serviço obrigatório. Testar `file://` em navegador-alvo; se falhar, fallback oficial `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist` e `http://localhost:8000/DHM-Lab.html` (ou equivalente). Disponibilizar ambos, sem internet. Verificar `isSecureContext`, `crypto.subtle`, BigInt, Worker no diagnóstico inicial; se ausentes, orientar usuário. Não prometer funcionamento em todos os browsers. Durante desenvolvimento usar `npm ci`, `npm test`, `npm run build`; lockfile e versões registrados. Testes e build não devem depender de rede após instalação inicial.

## 12. Testes e critérios de aceitação por fase

| Grupo | Critério obrigatório |
|---|---|
| Aritmética | mod negativo; inverso válido/inválido; e=0,1; ceilSqrt exato/não quadrado; comparação powMod com referência pequena; contagens conforme fórmula |
| Grupos | todos os presets; p composto, g=0/1/p, ordem incorreta, alvo externo, identidade; fatoração customizada; R integral e tamanho |
| DHM | D1 e X fixtures; igualdade independente; todos os pares pequenos; caso composto S=1 sinalizado; novos estados por sessão |
| DLP | todos os x em D1 e D2; inclusive 0, último expoente, n não quadrado; custo exato da busca e BSGS; alvo inválido, limite e cancelamento |
| Criptografia | vetor HKDF RFC 5869 (testar derivação de bits em teste isolado), AES-GCM round-trip UTF-8, chave/AAD/tag alterados rejeitados; nonces únicos, contadores e direções separados; sessões novas |
| Fronteira lógica | snapshots públicos sem privados; ataque não recebe fixture; segredo obtido via DLP e mensagem via decrypt real; estados de Eva independentes |
| Pré-computação | mesmos x, P/Q, (N−1)P em operações; cache incompatível rejeitado; incompleto descartado; sem contaminação entre repetições |
| MITM local | leitura/retransmissão com duas pernas e visões próprias; DLP não chamado; caso de segredos distintos para demonstração |
| Experimentos | fixtures congeladas; E1–E4 mesma amostra conforme protocolo; status e métricas corretos; CSV/JSON round-trip; importação inválida rejeitada |
| Interface/offline | roteiro inteiro, alternar modo/visão sem perder X; sem dados privados em Eva; cancelamento funcional; sem rede; file:// ou fallback; projetor/teclado/zoom |

Fase 4: testes unitários e integração do núcleo, sem exigir interface; pequeno smoke test local real (não resultados científicos). Fase 5: UI/worker/build e testes de integração. Fase 6: auditoria matemática, visual, offline, erros, limites e cronometragem de ensaio. Fase 7: executar E1–E4, preservar resultados brutos/manifesta, gerar gráficos e interpretar, sem dados inventados. Fase 8: entrega autônoma, relatório e ensaio. Critério global: passar testes relevantes e registrar falhas, skips e motivos; não alegar cobertura ou compatibilidade não testadas.

## 13. Sequência de execução e instruções para o Codex

Aprovação da especificação antecede alterações. Na Fase 4, implementar primeiro matemática/presets, depois DHM/crypto, depois DLP e instrumentação, finalmente contratos E1–E4 e testes. Fazer testes a cada bloco, não construir interface antes de núcleo correto. Na Fase 5, integrar Worker/controlador, depois capítulos I–V em sequência, resultados, estilos, empacotamento e smoke test. Não adicionar bibliotecas desnecessárias, funcionalidades ou arquivos redundantes. Não fazer commits, push, publicação ou alterar fora do diretório sem autorização expressa. Não alterar documentos aprovados para esconder divergências; registrar proposta de correção explicitamente. Em caso de limitação de ferramenta, reportar o teste não executado, não inventar saída. README futuro deve apresentar comandos exatos realmente disponíveis, dependências, limites, resultados dos testes e pendências. Os prompts de execução serão enviados um por vez; primeira instrução permanente está em AGENTS.md e prompt inicial no README do pacote.

## 14. Referências técnicas e pendências

- RFC 7919, apêndice A.1: https://www.rfc-editor.org/rfc/rfc7919.html#appendix-A.1
- RFC 5869, HKDF e vetores: https://www.rfc-editor.org/rfc/rfc5869
- MDN Web Crypto: https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API
- MDN deriveKey: https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey
- MDN Secure contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts
- Node test runner: https://nodejs.org/api/test.html

Decisões técnicas novas: variante de exponenciação, serialização v1, fixtures demonstrativas X, representação de chaves não extraíveis, limites de mensagem/importação/watchdog, Node/esbuild, estratégia de Worker, esquema e fallback. São propostas de engenharia subordinadas às Fases 1–2; não implicam benchmarks concluídos. Pendente: disponibilidade local de Node/npm, instalação de dependência de build, suporte efetivo file://, calibração de orçamento, testes e duração no projetor. Nenhum código foi implementado nesta fase. Nenhuma decisão de negócio bloqueante identificada.
